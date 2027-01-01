import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth } from '@/lib/auth/middleware';
import { getDemoBoardRecipients, isDemoUser } from '@/lib/demo-data';

// GET /api/board/recipients — 取得可指定留言對象的啟用中人員精簡清單
export const GET = withAuth(async (_request, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ recipients: getDemoBoardRecipients() });
    }
    const users = await prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        id: { not: session.user.id },
      },
      orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
      select: {
        id: true,
        displayName: true,
        role: true,
      },
    });

    return NextResponse.json({ recipients: users });
  } catch (error) {
    console.error('Board recipients GET error:', error);
    return NextResponse.json({ error: '無法載入人員清單' }, { status: 500 });
  }
});
