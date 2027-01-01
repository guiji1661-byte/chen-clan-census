import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withPermission, canEditMember, hasGlobalEditAccess } from '@/lib/auth/middleware';
import { logAudit } from '@/lib/audit';

// POST /api/submissions/[id]/review — 核准或退回自主回報
export const POST = withPermission('reviewSubmissions', async (request: NextRequest, session) => {
  try {
    const segments = new URL(request.url).pathname.split('/');
    const id = segments[segments.length - 2];

    const body = await request.json().catch(() => ({}));
    const action = String((body as { action?: unknown }).action || '').toUpperCase();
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
    if (!isGlobal) {
      if (submission.member && !canEditMember(session.user, submission.member)) {
        return NextResponse.json({ error: '您僅能審核所負責縣市內的回報' }, { status: 403 });
      }
      if (!submission.member && submission.city && !canEditMember(session.user, { city: submission.city, district: submission.district })) {
        return NextResponse.json({ error: '您僅能審核所負責縣市內的回報' }, { status: 403 });
      }
    }

    if (action === 'REJECT') {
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

    // APPROVE
    if (submission.member) {
      const existing = submission.member;
      const nextCity = submission.city || existing.city;
      const nextDistrict = submission.district ?? existing.district;
      const nextAddress = submission.newAddress || existing.address;
      const nextFullAddress = [
        existing.postalCode,
        nextCity,
        nextDistrict,
        existing.village,
        nextAddress,
      ]
        .filter(Boolean)
        .join('');

      const noteParts: string[] = [];
      if (existing.surveyNote) noteParts.push(existing.surveyNote);
      if (submission.note) noteParts.push(`[自主回報] ${submission.note}`);
      const nextSurveyNote = noteParts.length > 0 ? noteParts.join('\n') : null;

      await prisma.$transaction([
        prisma.member.update({
          where: { id: existing.id },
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
            surveyStatus: submission.surveyStatus,
            surveyNote: nextSurveyNote,
            surveyedById: session.user.id,
            surveyedAt: new Date(),
            version: { increment: 1 },
          },
        }),
        prisma.selfReportSubmission.update({
          where: { id },
          data: {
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
        details: { submissionId: id, memberId: existing.id, mode: 'UPDATE_EXISTING' },
      });

      return NextResponse.json({ ok: true, mode: 'UPDATE_EXISTING', memberId: existing.id });
    }

    // Unmatched submission -> create new member if city + address exist
    if (!submission.city || !submission.newAddress) {
      return NextResponse.json(
        { error: '此未配對回報缺少縣市或地址，無法自動建立新宗親，請手動建檔後再點退回' },
        { status: 400 }
      );
    }

    const fullAddress = [submission.city, submission.district, submission.newAddress]
      .filter(Boolean)
      .join('');

    const reportCode = crypto.randomBytes(4).toString('hex');

    const [newMember] = await prisma.$transaction([
      prisma.member.create({
        data: {
          name: submission.submittedName,
          city: submission.city,
          district: submission.district,
          address: submission.newAddress,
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
      }),
      prisma.selfReportSubmission.update({
        where: { id },
        data: {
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
      details: { submissionId: id, memberId: newMember.id, mode: 'CREATE_NEW' },
    });

    return NextResponse.json({ ok: true, mode: 'CREATE_NEW', memberId: newMember.id });
  } catch (error) {
    console.error('Submission review error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
