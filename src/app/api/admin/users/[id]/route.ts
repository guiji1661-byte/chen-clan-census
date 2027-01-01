import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { prisma } from '@/lib/db/client';
import { withManager } from '@/lib/auth/middleware';
import {
  ALL_PERMISSION_KEYS,
  getEffectivePermissions,
  sanitizePermissionOverrides,
} from '@/lib/auth/permissions';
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

function clampPermissionsForCaller(
  rawPermissions: unknown,
  caller: { role: string; permissions?: unknown }
) {
  const overrides = sanitizePermissionOverrides(rawPermissions);
  if (!overrides) return null;
  if (caller.role === 'SUPER_ADMIN') return overrides;

  const isManager = caller.role === 'MANAGER';
  const callerEffective = getEffectivePermissions(caller);
  const clamped: Record<string, boolean> = {};
  for (const key of ALL_PERMISSION_KEYS) {
    if (overrides[key] === undefined) continue;
    if (isManager && (key === 'manageVolunteers' || key === 'deleteMembers')) {
      clamped[key] = false;
    } else if (overrides[key] === true && !callerEffective[key]) {
      clamped[key] = false;
    } else {
      clamped[key] = Boolean(overrides[key]);
    }
  }
  return clamped;
}

// GET /api/admin/users/[id]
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
      permissions: true,
      manager: {
        select: {
          id: true,
          displayName: true,
          assignments: { select: { id: true, city: true, district: true } },
        },
      },
      fontSize: true,
      mustChangePassword: true,
      lastLoginAt: true,
      createdAt: true,
      updatedAt: true,
      assignments: { select: { id: true, city: true, district: true } },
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

  return NextResponse.json({
    user: {
      ...user,
      effectivePermissions: getEffectivePermissions(user),
    },
  });
});

// PATCH /api/admin/users/[id]
export const PATCH = withManager(async (request: NextRequest, session) => {
  const url = new URL(request.url);
  const segments = url.pathname.split('/');
  const id = segments[segments.length - 1];
  const isManagerCaller = session.user.role === 'MANAGER';

  try {
    const body = await request.json();
    const { displayName, role, status, managerId, assignments, permissions } = body;

    const existingUser = await prisma.user.findUnique({ where: { id } });
    if (!existingUser) {
      return NextResponse.json({ error: '使用者不存在' }, { status: 404 });
    }

    if (
      isManagerCaller &&
      (existingUser.role !== 'VOLUNTEER' || existingUser.managerId !== session.user.id)
    ) {
      return NextResponse.json({ error: '您僅能管理自己負責的普查人員' }, { status: 403 });
    }

    if (existingUser.role === 'SUPER_ADMIN' && session.user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: '僅限系統管理員可異動系統管理員帳號' }, { status: 403 });
    }

    if (status === 'INACTIVE' && id === session.user.id) {
      return NextResponse.json({ error: '無法停用自己的帳號' }, { status: 400 });
    }

    const updateData: Prisma.UserUpdateInput = {};
    if (displayName !== undefined) updateData.displayName = String(displayName).trim();
    if (status !== undefined) {
      if (status !== 'ACTIVE' && status !== 'INACTIVE') {
        return NextResponse.json({ error: '無效的狀態' }, { status: 400 });
      }
      updateData.status = status;
    }

    if (permissions !== undefined) {
      if (existingUser.role === 'SUPER_ADMIN') {
        updateData.permissions = Prisma.JsonNull;
      } else if (permissions === null && session.user.role === 'SUPER_ADMIN') {
        updateData.permissions = Prisma.JsonNull;
      } else {
        const nextPerms = clampPermissionsForCaller(permissions, session.user);
        if (nextPerms) {
          const prev = sanitizePermissionOverrides(existingUser.permissions) || {};
          updateData.permissions = { ...prev, ...nextPerms };
        }
      }
    }

    if (!isManagerCaller) {
      const nextRole = role ?? existingUser.role;
      if (role !== undefined) {
        const validRoles = ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER', 'VOLUNTEER'];
        if (!validRoles.includes(role)) {
          return NextResponse.json({ error: '無效的角色' }, { status: 400 });
        }
        if (role === 'SUPER_ADMIN' && session.user.role !== 'SUPER_ADMIN') {
          return NextResponse.json({ error: '僅限系統管理員可指派系統管理員角色' }, { status: 403 });
        }
        if (existingUser.role === 'SUPER_ADMIN' && role !== 'SUPER_ADMIN') {
          const superAdminCount = await prisma.user.count({
            where: { role: 'SUPER_ADMIN', status: 'ACTIVE' },
          });
          if (superAdminCount <= 1) {
            return NextResponse.json(
              { error: '系統至少需要保留一位啟用中的系統管理員' },
              { status: 400 }
            );
          }
        }
        updateData.role = role;
      }

      if (nextRole !== 'VOLUNTEER') {
        updateData.manager = { disconnect: true };
      } else if (managerId !== undefined) {
        if (!managerId) {
          updateData.manager = { disconnect: true };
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
          updateData.manager = { connect: { id: mgr.id } };
        }
      }
    }

    await prisma.user.update({
      where: { id },
      data: updateData,
    });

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
          permissionsUpdated: permissions !== undefined,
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
        permissions: true,
        manager: {
          select: {
            id: true,
            displayName: true,
            assignments: { select: { id: true, city: true, district: true } },
          },
        },
        assignments: { select: { id: true, city: true, district: true } },
      },
    });

    return NextResponse.json({
      user: result
        ? { ...result, effectivePermissions: getEffectivePermissions(result) }
        : null,
    });
  } catch (error) {
    console.error('Update user error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});

// DELETE /api/admin/users/[id] — 管理員可刪任何帳號（除自己）；普查總幹事僅可刪轄下普查人員
export const DELETE = withManager(async (request: NextRequest, session) => {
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

  if (
    session.user.role === 'MANAGER' &&
    (user.role !== 'VOLUNTEER' || user.managerId !== session.user.id)
  ) {
    return NextResponse.json({ error: '您僅能刪除自己負責的普查人員' }, { status: 403 });
  }

  if (user.role === 'SUPER_ADMIN' && session.user.role !== 'SUPER_ADMIN') {
    return NextResponse.json({ error: '僅限系統管理員可刪除系統管理員帳號' }, { status: 403 });
  }

  await prisma.user.delete({ where: { id } });

  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  await logAudit({
    action: 'USER_DELETED',
    userId: session.user.id,
    details: {
      targetUserId: id,
      targetUsername: user.username,
      targetRole: user.role,
    },
    ip,
  });

  return NextResponse.json({ success: true });
});
