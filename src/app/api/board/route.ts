import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth, getEffectiveEditableAssignments } from '@/lib/auth/middleware';
import { getDemoBoardMessages, isDemoUser } from '@/lib/demo-data';

function toUserBrief(u: {
  id: string;
  displayName: string;
  role: string;
  assignments?: { city: string; district: string | null }[];
  manager?: { assignments: { city: string; district: string | null }[] } | null;
}) {
  const areaLabels =
    u.role === 'MANAGER' || u.role === 'VOLUNTEER'
      ? getEffectiveEditableAssignments({
          role: u.role,
          assignments: u.assignments || [],
          manager: u.manager || null,
        }).map((a) => (a.district ? `${a.city}${a.district}` : a.city))
      : [];
  return {
    id: u.id,
    displayName: u.displayName,
    role: u.role,
    areaLabels,
  };
}

const VALID_CATEGORIES = ['NOTICE', 'SUPPORT', 'QUESTION', 'SHARE'] as const;
type BoardCategoryValue = (typeof VALID_CATEGORIES)[number];

// GET /api/board — 取得首頁留言白板清單（公開 + 指定給我／我發出的；管理員可看全部）
export const GET = withAuth(async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const category = (searchParams.get('category') || '').toUpperCase();
    const filter = searchParams.get('filter') || '';

    if (isDemoUser(session.user)) {
      return NextResponse.json({ messages: getDemoBoardMessages({ category, filter }) });
    }
    const isAnyAdmin =
      session.user.role === 'SUPER_ADMIN' || session.user.role === 'ADMIN';

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const andConditions: Record<string, any>[] = [];

    if (filter === 'toMe') {
      andConditions.push({ recipientId: session.user.id });
    } else if (!isAnyAdmin) {
      andConditions.push({
        OR: [
          { recipientId: null },
          { authorId: session.user.id },
          { recipientId: session.user.id },
        ],
      });
    }

    if (category && VALID_CATEGORIES.includes(category as BoardCategoryValue)) {
      andConditions.push({ category: category as BoardCategoryValue });
    }
    if (filter === 'unresolved') {
      andConditions.push({ resolved: false });
    }

    const rawMessages = await prisma.boardMessage.findMany({
      where: andConditions.length > 0 ? { AND: andConditions } : undefined,
      orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }],
      take: 60,
      include: {
        author: {
          select: {
            id: true,
            displayName: true,
            role: true,
            assignments: { select: { city: true, district: true } },
            manager: { select: { assignments: { select: { city: true, district: true } } } },
          },
        },
        recipient: {
          select: {
            id: true,
            displayName: true,
            role: true,
            assignments: { select: { city: true, district: true } },
            manager: { select: { assignments: { select: { city: true, district: true } } } },
          },
        },
      },
    });

    const messages = rawMessages.map((m) => ({
      ...m,
      author: toUserBrief(m.author),
      recipient: m.recipient ? toUserBrief(m.recipient) : null,
    }));

    return NextResponse.json({ messages });
  } catch (error) {
    console.error('Board GET error:', error);
    return NextResponse.json({ error: '無法載入留言' }, { status: 500 });
  }
});

// POST /api/board — 新增留言（支援公開或指定特定人員）
export const POST = withAuth(async (request: NextRequest, session) => {
  try {
    if (session.user.username === 'demo') {
      return NextResponse.json({ error: '體驗帳號僅供唯讀瀏覽，無法張貼留言' }, { status: 403 });
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: '請填寫留言內容' }, { status: 400 });
    }

    const rawContent = String((body as { content?: unknown }).content || '').trim();
    const rawCategory = String((body as { category?: unknown }).category || 'SHARE').toUpperCase();
    const rawRecipientId = String((body as { recipientId?: unknown }).recipientId || '').trim();
    const wantsPin = Boolean((body as { pinned?: unknown }).pinned);

    if (!rawContent) {
      return NextResponse.json({ error: '請填寫留言內容' }, { status: 400 });
    }
    if (rawContent.length > 500) {
      return NextResponse.json({ error: '單則留言最多 500 個字元' }, { status: 400 });
    }

    let recipientId: string | null = null;
    if (rawRecipientId) {
      const target = await prisma.user.findUnique({
        where: { id: rawRecipientId },
        select: { id: true, status: true },
      });
      if (!target || target.status !== 'ACTIVE') {
        return NextResponse.json({ error: '指定的對象不存在或已停用' }, { status: 400 });
      }
      recipientId = target.id;
    }

    const category: BoardCategoryValue = VALID_CATEGORIES.includes(rawCategory as BoardCategoryValue)
      ? (rawCategory as BoardCategoryValue)
      : 'SHARE';

    const canPin = ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER'].includes(
      session.user.role
    );

    const created = await prisma.boardMessage.create({
      data: {
        authorId: session.user.id,
        recipientId,
        category,
        content: rawContent,
        // 指定私訊不可置頂公告
        pinned: !recipientId && canPin ? wantsPin : false,
      },
      include: {
        author: {
          select: {
            id: true,
            displayName: true,
            role: true,
            assignments: { select: { city: true, district: true } },
            manager: { select: { assignments: { select: { city: true, district: true } } } },
          },
        },
        recipient: {
          select: {
            id: true,
            displayName: true,
            role: true,
            assignments: { select: { city: true, district: true } },
            manager: { select: { assignments: { select: { city: true, district: true } } } },
          },
        },
      },
    });

    const message = {
      ...created,
      author: toUserBrief(created.author),
      recipient: created.recipient ? toUserBrief(created.recipient) : null,
    };

    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    console.error('Board POST error:', error);
    return NextResponse.json({ error: '留言送出失敗' }, { status: 500 });
  }
});
