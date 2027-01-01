import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth } from '@/lib/auth/middleware';

const PIN_ROLES = ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER'];
const RESOLVE_ROLES = ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER'];
const DELETE_ROLES = ['SUPER_ADMIN', 'ADMIN'];

// PATCH /api/board/[id] — 更新置頂／已處理狀態／內容
export const PATCH = withAuth(async (request: NextRequest, session) => {
  try {
    if (session.user.username === 'demo') {
      return NextResponse.json({ error: '體驗帳號僅供唯讀瀏覽，無法異動留言' }, { status: 403 });
    }

    const id = new URL(request.url).pathname.split('/').pop()!;
    const existing = await prisma.boardMessage.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '找不到此則留言' }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const { pinned, resolved, content } = body as {
      pinned?: unknown;
      resolved?: unknown;
      content?: unknown;
    };

    const role = session.user.role;
    const isAuthor = existing.authorId === session.user.id;
    const isRecipient = existing.recipientId === session.user.id;
    const isAnyAdmin = DELETE_ROLES.includes(role);

    if (existing.recipientId && !isAuthor && !isRecipient && !isAnyAdmin) {
      return NextResponse.json({ error: '無權限存取此則指定留言' }, { status: 403 });
    }

    const updateData: { pinned?: boolean; resolved?: boolean; content?: string } = {};

    if (pinned !== undefined) {
      if (existing.recipientId) {
        return NextResponse.json({ error: '指定留言不可設為置頂公告' }, { status: 400 });
      }
      if (!PIN_ROLES.includes(role)) {
        return NextResponse.json({ error: '僅主管／管理員可置頂留言' }, { status: 403 });
      }
      updateData.pinned = Boolean(pinned);
    }

    if (resolved !== undefined) {
      if (!isAuthor && !isRecipient && !RESOLVE_ROLES.includes(role)) {
        return NextResponse.json({ error: '僅原作者、指定對象或主管／管理員可標記處理狀態' }, { status: 403 });
      }
      updateData.resolved = Boolean(resolved);
    }

    if (content !== undefined) {
      if (!isAuthor && !DELETE_ROLES.includes(role)) {
        return NextResponse.json({ error: '僅原作者或管理員可編修留言' }, { status: 403 });
      }
      const trimmed = String(content).trim();
      if (!trimmed || trimmed.length > 500) {
        return NextResponse.json({ error: '留言內容須為 1–500 個字元' }, { status: 400 });
      }
      updateData.content = trimmed;
    }

    const message = await prisma.boardMessage.update({
      where: { id },
      data: updateData,
      include: {
        author: {
          select: {
            id: true,
            displayName: true,
            role: true,
          },
        },
        recipient: {
          select: {
            id: true,
            displayName: true,
            role: true,
          },
        },
      },
    });

    return NextResponse.json({ message });
  } catch (error) {
    console.error('Board PATCH error:', error);
    return NextResponse.json({ error: '更新失敗' }, { status: 500 });
  }
});

// DELETE /api/board/[id] — 刪除留言（原作者 或 系統管理員／管理員）
export const DELETE = withAuth(async (request: NextRequest, session) => {
  try {
    if (session.user.username === 'demo') {
      return NextResponse.json({ error: '體驗帳號僅供唯讀瀏覽，無法刪除留言' }, { status: 403 });
    }

    const id = new URL(request.url).pathname.split('/').pop()!;
    const existing = await prisma.boardMessage.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '找不到此則留言' }, { status: 404 });
    }

    const isAuthor = existing.authorId === session.user.id;
    const isAdmin = DELETE_ROLES.includes(session.user.role);
    if (!isAuthor && !isAdmin) {
      return NextResponse.json({ error: '僅原作者或管理員可刪除此則留言' }, { status: 403 });
    }

    await prisma.boardMessage.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Board DELETE error:', error);
    return NextResponse.json({ error: '刪除失敗' }, { status: 500 });
  }
});
