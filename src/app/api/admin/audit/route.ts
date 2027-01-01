import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withSuperAdmin } from '@/lib/auth/middleware';

// GET /api/admin/audit — 取得近期編修／操作紀錄（僅限系統管理員）
export const GET = withSuperAdmin(async (request: NextRequest) => {
  try {
    const { searchParams } = new URL(request.url);
    const limit = Math.min(200, Math.max(1, parseInt(searchParams.get('limit') || '100', 10)));
    const action = (searchParams.get('action') || '').trim();

    const events = await prisma.auditEvent.findMany({
      where: action
        ? { action }
        : { action: { notIn: ['PUBLIC_REPORT_LOOKUP_MISS'] } },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        action: true,
        details: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json({ events });
  } catch (error) {
    console.error('Audit GET error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
