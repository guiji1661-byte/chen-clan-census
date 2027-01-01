import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { createSession, setSessionCookie } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/permissions';
import { isSameOrigin } from '@/lib/auth/middleware';
import { checkRateLimit, checkPersistentRateLimit } from '@/lib/auth/rate-limit';
import { logAudit } from '@/lib/audit';
import { getSiteSettings } from '@/lib/settings';

// POST /api/auth/demo — 一鍵登入唯讀「體驗訪客」帳號（嚴格驗證非管理／不可編修）
export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: '非法來源' }, { status: 403 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const rateLimitResult = checkRateLimit(`demo:${ip}`, 15, 300);
    if (!rateLimitResult.allowed) {
      return NextResponse.json(
        { error: `嘗試過於頻繁，請 ${rateLimitResult.retryAfterSeconds} 秒後再試` },
        { status: 429 }
      );
    }

    const dbRateLimit = await checkPersistentRateLimit({
      action: 'DEMO_LOGIN',
      ip,
      maxAttempts: 20,
      windowSeconds: 300,
    });
    if (!dbRateLimit.allowed) {
      return NextResponse.json(
        { error: `體驗登入過於頻繁，請 ${dbRateLimit.retryAfterSeconds} 秒後再試` },
        { status: 429 }
      );
    }

    const settings = await getSiteSettings();
    if (!settings.demoEnabled) {
      return NextResponse.json(
        { error: '系統管理員目前已關閉體驗帳號登入' },
        { status: 403 }
      );
    }

    const demoUser = await prisma.user.findUnique({
      where: { username: 'demo' },
      select: {
        id: true,
        username: true,
        displayName: true,
        role: true,
        status: true,
        permissions: true,
      },
    });

    if (
      !demoUser ||
      demoUser.status !== 'ACTIVE' ||
      demoUser.role !== 'VOLUNTEER' ||
      hasPermission(demoUser, 'editAssignedMembers') ||
      hasPermission(demoUser, 'deleteMembers') ||
      hasPermission(demoUser, 'manageVolunteers')
    ) {
      return NextResponse.json({ error: '體驗帳號目前未開放' }, { status: 403 });
    }

    const session = await createSession(demoUser.id);

    await prisma.user.update({
      where: { id: demoUser.id },
      data: { lastLoginAt: new Date() },
    });

    await logAudit({
      action: 'DEMO_LOGIN',
      userId: demoUser.id,
      ip,
    });

    const response = NextResponse.json({
      user: {
        id: demoUser.id,
        username: demoUser.username,
        displayName: demoUser.displayName,
        role: demoUser.role,
      },
    });
    setSessionCookie(response, session.token);
    return response;
  } catch (error) {
    console.error('Demo login error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
}
