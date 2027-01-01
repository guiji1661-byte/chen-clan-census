import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withManager } from '@/lib/auth/middleware';
import { hashPassword } from '@/lib/auth/password';
import { logAudit } from '@/lib/audit';

function dedupeAssignments(assignments: unknown): { city: string; district: string | null }[] {
  if (!Array.isArray(assignments)) return [];
  const seen = new Set<string>();
  const result: { city: string; district: string | null }[] = [];

  for (const item of assignments) {
    if (!item || typeof item !== 'object') continue;
    const city = String((item as { city?: unknown }).city || '').trim();
    const rawDistrict = (item as { district?: unknown }).district;
    const district = rawDistrict ? String(rawDistrict).trim() : null;
    if (!city) continue;
    const key = `${city}||${district || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({ city, district });
  }

  return result;
}

// GET /api/admin/users — 取得使用者清單
// ADMIN: 全部使用者（含普查總幹事清單供下拉選擇）
// MANAGER（普查總幹事）: 僅能檢視自己管理的普查人員
export const GET = withManager(async (_request, session) => {
  const isManager = session.user.role === 'MANAGER';

  const users = await prisma.user.findMany({
    where: isManager
      ? { role: 'VOLUNTEER', managerId: session.user.id }
      : undefined,
    select: {
      id: true,
      username: true,
      displayName: true,
      role: true,
      status: true,
      managerId: true,
      manager: {
        select: {
          id: true,
          displayName: true,
          assignments: {
            select: {
              id: true,
              city: true,
              district: true,
            },
          },
        },
      },
      _count: {
        select: { volunteers: true },
      },
      lastLoginAt: true,
      createdAt: true,
      assignments: {
        select: {
          id: true,
          city: true,
          district: true,
        },
      },
    },
    orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
  });

  // 同時回傳普查總幹事清單（供 ADMIN 在表單中指定所屬總幹事）
  const managers = isManager
    ? [
        {
          id: session.user.id,
          displayName: session.user.displayName,
          assignments: session.user.assignments.map((a) => ({
            id: a.id,
            city: a.city,
            district: a.district,
          })),
        },
      ]
    : await prisma.user.findMany({
        where: { role: 'MANAGER' },
        select: {
          id: true,
          displayName: true,
          assignments: {
            select: {
              id: true,
              city: true,
              district: true,
            },
          },
        },
        orderBy: { displayName: 'asc' },
      });

  return NextResponse.json({ users, managers });
});

// POST /api/admin/users — 建立新使用者
export const POST = withManager(async (request: NextRequest, session) => {
  try {
    const isManagerCaller = session.user.role === 'MANAGER';
    const body = await request.json();
    const { username, password, displayName, role, managerId, assignments } = body;

    // 驗證必填欄位
    if (!username || !password || !displayName) {
      return NextResponse.json(
        { error: '帳號、密碼和顯示名稱為必填' },
        { status: 400 }
      );
    }

    const normalizedUsername = String(username).toLowerCase().trim();
    if (normalizedUsername.length < 3 || normalizedUsername.length > 30) {
      return NextResponse.json(
        { error: '帳號長度須為 3-30 個字元' },
        { status: 400 }
      );
    }

    if (String(password).length < 6) {
      return NextResponse.json(
        { error: '密碼至少需要 6 個字元' },
        { status: 400 }
      );
    }

    // 角色決定：普查總幹事僅能建立自己轄下的普查人員
    const validRoles = ['ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER', 'VOLUNTEER'];
    const targetRole = isManagerCaller ? 'VOLUNTEER' : (role || 'VOLUNTEER');
    if (!validRoles.includes(targetRole)) {
      return NextResponse.json({ error: '無效的角色' }, { status: 400 });
    }

    // 決定所屬普查總幹事
    let resolvedManagerId: string | null = null;
    if (targetRole === 'VOLUNTEER') {
      if (isManagerCaller) {
        resolvedManagerId = session.user.id;
      } else if (managerId) {
        const mgr = await prisma.user.findUnique({
          where: { id: String(managerId) },
          select: { id: true, role: true },
        });
        if (!mgr || mgr.role !== 'MANAGER') {
          return NextResponse.json(
            { error: '指定的所屬普查總幹事無效' },
            { status: 400 }
          );
        }
        resolvedManagerId = mgr.id;
      }
    }

    // 檢查帳號是否已存在
    const existing = await prisma.user.findUnique({
      where: { username: normalizedUsername },
    });
    if (existing) {
      return NextResponse.json({ error: '此帳號已存在' }, { status: 409 });
    }

    const cleanAssignments = dedupeAssignments(assignments);

    // 建立使用者
    const passwordHash = await hashPassword(String(password));
    const user = await prisma.user.create({
      data: {
        username: normalizedUsername,
        passwordHash,
        displayName: String(displayName).trim(),
        role: targetRole,
        managerId: resolvedManagerId,
        mustChangePassword: true,
        assignments: cleanAssignments.length > 0
          ? { create: cleanAssignments }
          : undefined,
      },
      include: {
        assignments: true,
        manager: {
          select: {
            id: true,
            displayName: true,
            assignments: {
              select: { id: true, city: true, district: true },
            },
          },
        },
      },
    });

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'USER_CREATED',
      userId: session.user.id,
      details: {
        targetUserId: user.id,
        targetUsername: user.username,
        role: user.role,
        managerId: user.managerId,
      },
      ip,
    });

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        role: user.role,
        status: user.status,
        managerId: user.managerId,
        manager: user.manager,
        assignments: user.assignments,
      },
    }, { status: 201 });
  } catch (error) {
    console.error('Create user error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
