import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withPermission, canEditMember, hasGlobalEditAccess } from '@/lib/auth/middleware';
import { logAudit } from '@/lib/audit';

// POST /api/submissions/[id]/review — 核准（更新配對／合併指定候選／新增）或退回自主回報
export const POST = withPermission('reviewSubmissions', async (request: NextRequest, session) => {
  try {
    const segments = new URL(request.url).pathname.split('/');
    const id = segments[segments.length - 2];

    const body = await request.json().catch(() => ({}));
    const action = String((body as { action?: unknown }).action || '').toUpperCase();
    const mergeMemberId =
      typeof (body as { mergeMemberId?: unknown }).mergeMemberId === 'string'
        ? (body as { mergeMemberId: string }).mergeMemberId.trim() || null
        : null;
    const reviewNote =
      typeof (body as { reviewNote?: unknown }).reviewNote === 'string'
        ? (body as { reviewNote: string }).reviewNote.trim().slice(0, 500) || null
        : null;

    if (action !== 'APPROVE' && action !== 'REJECT') {
      return NextResponse.json({ error: '無效的審核動作' }, { status: 400 });
    }

    const submission = await prisma.selfReportSubmission.findUnique({
      where: { id },
      include: { member: true },
    });

    if (!submission) {
      return NextResponse.json({ error: '找不到此筆回報' }, { status: 404 });
    }

    if (submission.status !== 'PENDING') {
      return NextResponse.json({ error: '此筆回報已審核過' }, { status: 409 });
    }

    const isGlobal = hasGlobalEditAccess(session.user.role);

    if (action === 'REJECT') {
      if (!isGlobal) {
        if (submission.member && !canEditMember(session.user, submission.member)) {
          return NextResponse.json({ error: '您僅能審核所負責縣市內的回報' }, { status: 403 });
        }
        if (
          !submission.member &&
          submission.city &&
          !canEditMember(session.user, { city: submission.city, district: submission.district })
        ) {
          return NextResponse.json({ error: '您僅能審核所負責縣市內的回報' }, { status: 403 });
        }
      }

      const updated = await prisma.selfReportSubmission.update({
        where: { id },
        data: {
          status: 'REJECTED',
          reviewedById: session.user.id,
          reviewedAt: new Date(),
          reviewNote,
        },
      });

      await logAudit({
        action: 'SUBMISSION_REJECTED',
        userId: session.user.id,
        details: { submissionId: id, memberId: submission.memberId, reviewNote },
      });

      return NextResponse.json({ submission: updated });
    }

    // APPROVE — 已配對原名冊 OR 審核人指定合併至候選舊紀錄
    const targetMember =
      submission.member ||
      (mergeMemberId
        ? await prisma.member.findUnique({ where: { id: mergeMemberId } })
        : null);

    if (mergeMemberId && !targetMember) {
      return NextResponse.json({ error: '找不到指定的合併對象宗親' }, { status: 404 });
    }

    if (targetMember) {
      if (!isGlobal && !canEditMember(session.user, targetMember)) {
        return NextResponse.json({ error: '您僅能更新所負責縣市內的宗親資料' }, { status: 403 });
      }

      const nextCity = submission.city || targetMember.city;
      const nextDistrict = submission.district ?? targetMember.district;
      const nextAddress = submission.newAddress || targetMember.address;
      const nextFullAddress = [
        targetMember.postalCode,
        nextCity,
        nextDistrict,
        targetMember.village,
        nextAddress,
      ]
        .filter(Boolean)
        .join('');

      const noteParts: string[] = [];
      if (targetMember.surveyNote) noteParts.push(targetMember.surveyNote);
      if (submission.note) noteParts.push(`[自主回報] ${submission.note}`);
      const nextSurveyNote = noteParts.length > 0 ? noteParts.join('\n') : null;

      // 若是未配對回報合併進既有成員，原狀態若為 NEW 則改為 UPDATED
      const nextStatus =
        !submission.member && submission.surveyStatus === 'NEW'
          ? 'UPDATED'
          : submission.surveyStatus;

      const mode = submission.member ? 'UPDATE_EXISTING' : 'MERGE_EXISTING';

      await prisma.$transaction([
        prisma.member.update({
          where: { id: targetMember.id },
          data: {
            city: nextCity,
            district: nextDistrict,
            address: nextAddress,
            fullAddress: nextFullAddress,
            ...(submission.altAddress && { altAddress: submission.altAddress }),
            ...(submission.altAddressLabel && { altAddressLabel: submission.altAddressLabel }),
            ...(submission.phone && { phone: submission.phone }),
            ...(submission.contactName && { contactName: submission.contactName }),
            ...(submission.contactRelation && { contactRelation: submission.contactRelation }),
            ...(submission.contactPhone && { contactPhone: submission.contactPhone }),
            surveyStatus: nextStatus,
            surveyNote: nextSurveyNote,
            surveyedById: session.user.id,
            surveyedAt: new Date(),
            version: { increment: 1 },
          },
        }),
        prisma.selfReportSubmission.update({
          where: { id },
          data: {
            memberId: targetMember.id,
            status: 'APPROVED',
            reviewedById: session.user.id,
            reviewedAt: new Date(),
            reviewNote,
          },
        }),
      ]);

      await logAudit({
        action: 'SUBMISSION_APPROVED',
        userId: session.user.id,
        details: {
          submissionId: id,
          memberId: targetMember.id,
          name: targetMember.name,
          mode,
        },
      });

      return NextResponse.json({ ok: true, mode, memberId: targetMember.id });
    }

    // Unmatched submission -> create new member if city + address exist
    if (
      !isGlobal &&
      submission.city &&
      !canEditMember(session.user, { city: submission.city, district: submission.district })
    ) {
      return NextResponse.json({ error: '您僅能新增所負責縣市內的宗親資料' }, { status: 403 });
    }

    if (!submission.city || !submission.newAddress) {
      return NextResponse.json(
        { error: '此未配對回報缺少縣市或地址，無法自動建立新宗親，請改用「合併更新至此筆」或手動建檔後再點退回' },
        { status: 400 }
      );
    }

    const fullAddress = [submission.city, submission.district, submission.newAddress]
      .filter(Boolean)
      .join('');

    const reportCode = crypto.randomBytes(6).toString('hex');

    const newMember = await prisma.$transaction(async (tx) => {
      const created = await tx.member.create({
        data: {
          name: submission.submittedName,
          city: submission.city!,
          district: submission.district,
          address: submission.newAddress!,
          fullAddress,
          altAddressLabel: submission.altAddressLabel,
          altAddress: submission.altAddress,
          phone: submission.phone,
          contactName: submission.contactName,
          contactRelation: submission.contactRelation,
          contactPhone: submission.contactPhone,
          surveyStatus: 'NEW',
          surveyNote: submission.note ? `[自主回報新增] ${submission.note}` : '[自主回報新增]',
          surveyedById: session.user.id,
          surveyedAt: new Date(),
          reportCode,
        },
      });

      await tx.selfReportSubmission.update({
        where: { id },
        data: {
          memberId: created.id,
          status: 'APPROVED',
          reviewedById: session.user.id,
          reviewedAt: new Date(),
          reviewNote,
        },
      });

      return created;
    });

    await logAudit({
      action: 'SUBMISSION_APPROVED',
      userId: session.user.id,
      details: {
        submissionId: id,
        memberId: newMember.id,
        name: newMember.name,
        mode: 'CREATE_NEW',
      },
    });

    return NextResponse.json({ ok: true, mode: 'CREATE_NEW', memberId: newMember.id });
  } catch (error) {
    console.error('Submission review error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
