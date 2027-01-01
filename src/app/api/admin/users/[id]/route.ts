import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAdmin, withManager } from '@/lib/auth/middleware';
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

// GET /api/admin/users/[id] — 取得單一使用者
export const GET = withManager(async (request: NextRequest, session) => {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const id = segments[segments.length - 1];

  const user = await prisma.user.findUnique({
    where: { id },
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
            select: { id: true, city: true, district: true },
          },
        },
      },
      fontSize: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      assignments: {
        select: { id: true, city: true, district: true },
      },
    },
  });

  if (!user) {
    return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
  }

  if (
    session.user.role === 'MANAGER' &&
    (user.role !== 'VOLUNTEER' || user.managerId !== session.user.id)
  ) {
    return NextResponse.json({ error: '權限不足' }, { status: 403 });
  }

  return NextResponse.json({ user });
});

// PATCH /api/admin/users/[id] — 更新使用者
export const PATCH = withManager(async (request: NextRequest, session) => {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const id = segments[segments.length - 1];
  const isManagerCaller = session.user.role === 'MANAGER';

  try {
    const body = await request.json();
    const { displayName, role, status, managerId, assignments } = body;

    const existingUser = await prisma.user.findUnique({ where: { id } });
    if (!existingUser) {
      return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
    }

    // 普查總幹事僅能管理自己轄下的普查人員
    if (
      isManagerCaller &&
      (existingUser.role !== 'VOLUNTEER' || existingUser.managerId !== session.user.id)
    ) {
      return NextResponse.json({ error: '您僅能管理自己負責的普查人員' }, { status: 403 });
    }

    // 防止停用自己
    if (status === 'INACTIVE' && id === session.user.id) {
      return NextResponse.json({ error: '無法停用自己的帳號' }, { status: 400 });
    }

    const updateData: Record<string, unknown> = {};
    if (displayName !== undefined) updateData.displayName = String(displayName).trim();
    if (status !== undefined) {
      if (status !== 'ACTIVE' && status !== 'INACTIVE') {
        return NextResponse.json({ error: '無效的狀態' }, { status: 400 });
      }
      updateData.status = status;
    }

    if (!isManagerCaller) {
      const nextRole = role ?? existingUser.role;
      if (role !== undefined) {
        const validRoles = ['ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER', 'VOLUNTEER'];
        if (!validRoles.includes(role)) {
          return NextResponse.json({ error: '無效的角色' }, { status: 400 });
        }
        updateData.role = role;
      }

      if (nextRole !== 'VOLUNTEER') {
        updateData.managerId = null;
      } else if (managerId !== undefined) {
        if (!managerId) {
          updateData.managerId = null;
        } else {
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
          updateData.managerId = mgr.id;
        }
      }
    }

    await prisma.user.update({
      where: { id },
      data: updateData,
    });

    // 更新區域分配
    if (assignments !== undefined) {
      const cleanAssignments = dedupeAssignments(assignments);
      await prisma.userAssignment.deleteMany({ where: { userId: id } });
      if (cleanAssignments.length > 0) {
        await prisma.userAssignment.createMany({
          data: cleanAssignments.map((a) => ({
            userId: id,
            city: a.city,
            district: a.district,
          })),
        });
      }
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'USER_UPDATED',
      userId: session.user.id,
      details: {
        targetUserId: id,
        changes: {
          displayName,
          role: isManagerCaller ? undefined : role,
          status,
          managerId: isManagerCaller ? undefined : managerId,
          assignmentsUpdated: assignments !== undefined,
        },
      },
      ip,
    });

    const result = await prisma.user.findUnique({
      where: { id },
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
              select: { id: true, city: true, district: true },
            },
          },
        },
        assignments: {
          select: { id: true, city: true, district: true },
        },
      },
    });

    return NextResponse.json({ user: result });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});

// DELETE /api/admin/users/[id] — 刪除使用者（僅限管理員）
export const DELETE = withAdmin(async (request: NextRequest, session) => {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const id = segments[segments.length - 1];

  if (id === session.user.id) {
    return NextResponse.json({ error: '無法刪除自己的帳號' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { id } });
  if (!user) {
    return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
  }

  await prisma.user.delete({ where: { id } });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  await logAudit({
    action: 'USER_DELETED',
    userId: session.user.id,
    details: {
      targetUserId: id,
      targetUsername: user.username,
    },
    ip,
  });

  return NextResponse.json({ success: true });
});
