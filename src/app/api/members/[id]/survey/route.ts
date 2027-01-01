import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth, canEditMember } from '@/lib/auth/middleware';
import { logAudit } from '@/lib/audit';
import { isDemoUser } from '@/lib/demo-data';

// POST /api/members/[id]/survey — 更新普查狀態（僅限可編修的縣市）
export const POST = withAuth(async (request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ error: '體驗帳號僅供瀏覽模擬資料，無法更新普查狀態' }, { status: 403 });
    }
    const url = new URL(request.url);
    // URL: /api/members/[id]/survey → extract [id]
    const segments = url.pathname.split('/');
    const surveyIdx = segments.indexOf('survey');
    const id = segments[surveyIdx - 1];

    const existing = await prisma.member.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '找不到此宗親' }, { status: 404 });
    }

    if (!canEditMember(session.user, existing)) {
      return NextResponse.json({ error: '您僅能編修所負責縣市內的名單' }, { status: 403 });
    }

    const body = await request.json();
    const { surveyStatus, surveyNote } = body;

    if (!surveyStatus) {
      return NextResponse.json(
        { error: '請提供普查狀態' },
        { status: 400 }
      );
    }

    const validStatuses = ['PENDING', 'CONFIRMED', 'UPDATED', 'NOT_FOUND', 'WRONG_ADDRESS', 'MOVED', 'DECEASED', 'NEW'];
    if (!validStatuses.includes(surveyStatus)) {
      return NextResponse.json(
        { error: '無效的普查狀態' },
        { status: 400 }
      );
    }

    const isResetToPending = surveyStatus === 'PENDING';

    const member = await prisma.member.update({
      where: { id },
      data: {
        surveyStatus,
        surveyNote: surveyNote ?? null,
        surveyedById: isResetToPending ? null : session.user.id,
        surveyedAt: isResetToPending ? null : new Date(),
        version: { increment: 1 },
      },
      include: {
        surveyedBy: {
          select: { id: true, displayName: true },
        },
      },
    });

    await logAudit({
      action: isResetToPending ? 'SURVEY_RESET' : 'SURVEY_UPDATED',
      userId: session.user.id,
      details: {
        memberId: member.id,
        name: member.name,
        previousStatus: existing.surveyStatus,
        surveyStatus,
        surveyNote: surveyNote || null,
      },
    });

    return NextResponse.json({ member, canEdit: true });
  } catch (error) {
    console.error('Survey POST error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
