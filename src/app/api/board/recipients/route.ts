import { NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth, getEffectiveEditableAssignments } from '@/lib/auth/middleware';
import { getDemoBoardRecipients, isDemoUser } from '@/lib/demo-data';

// GET /api/board/recipients — 取得可指定留言對象的啟用中人員精簡清單（含負責縣市）
export const GET = withAuth(async (_request, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ recipients: getDemoBoardRecipients() });
    }

    const users = await prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        username: { not: 'demo' },
        id: { not: session.user.id },
      },
      orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
      select: {
        id: true,
        displayName: true,
        role: true,
        assignments: { select: { city: true, district: true } },
        manager: {
          select: {
            assignments: { select: { city: true, district: true } },
          },
        },
      },
    });

    const recipients = users.map((u) => {
      const areaLabels =
        u.role === 'MANAGER' || u.role === 'VOLUNTEER'
          ? getEffectiveEditableAssignments(u).map((a) =>
              a.district ? `${a.city}${a.district}` : a.city
            )
          : [];
      return {
        id: u.id,
        displayName: u.displayName,
        role: u.role,
        areaLabels,
      };
    });

    return NextResponse.json({ recipients });
  } catch (error) {
    console.error('Board recipients GET error:', error);
    return NextResponse.json({ error: '無法載入人員清單' }, { status: 500 });
  }
});
