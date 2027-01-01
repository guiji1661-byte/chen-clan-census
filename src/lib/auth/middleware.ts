import { NextRequest, NextResponse } from 'next/server';
import { getSessionToken, validateSession } from './session';
import { PermissionKey, hasPermission } from './permissions';

export interface AreaAssignment {
  city: string;
  district: string | null;
}

export interface SessionUserData {
  id: string;
  username: string;
  displayName: string;
  role: string;
  status: string;
  managerId: string | null;
  permissions?: unknown;
  assignments: {
    id: string;
    userId: string;
    city: string;
    district: string | null;
  }[];
  manager?: {
    id: string;
    displayName: string;
    assignments: {
      id: string;
      userId: string;
      city: string;
      district: string | null;
    }[];
  } | null;
}

type SessionUser = {
  user: SessionUserData;
};

type AuthHandler = (
  request: NextRequest,
  session: SessionUser
) => Promise<NextResponse>;

export function isSameOrigin(request: NextRequest): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return true;
  const origin = request.headers.get('origin');
  const host = request.headers.get('host');
  if (!origin || !host) return true;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}

function validateOrigin(request: NextRequest): boolean {
  return isSameOrigin(request);
}

export function withAuth(handler: AuthHandler) {
  return async (request: NextRequest) => {
    if (!validateOrigin(request)) {
      return NextResponse.json({ error: '非法來源' }, { status: 403 });
    }

    const token = getSessionToken(request);
    if (!token) {
      return NextResponse.json({ error: '未登入' }, { status: 401 });
    }

    const session = await validateSession(token);
    if (!session || session.user.status !== 'ACTIVE') {
      return NextResponse.json({ error: '登入已過期' }, { status: 401 });
    }

    return handler(request, session);
  };
}

/** 僅限系統管理員（SUPER_ADMIN） */
export function withSuperAdmin(handler: AuthHandler) {
  return withAuth(async (request, session) => {
    if (session.user.role !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: '僅限系統管理員存取' }, { status: 403 });
    }
    return handler(request, session);
  });
}

/** 系統管理員 或 管理員 */
export function withAdmin(handler: AuthHandler) {
  return withAuth(async (request, session) => {
    if (session.user.role !== 'SUPER_ADMIN' && session.user.role !== 'ADMIN') {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }
    return handler(request, session);
  });
}

/** 系統管理員、或具 manageVolunteers 權限的管理員 / 普查總幹事 */
export function withManager(handler: AuthHandler) {
  return withAuth(async (request, session) => {
    const role = session.user.role;
    const allowed =
      role === 'SUPER_ADMIN' ||
      ((role === 'ADMIN' || role === 'MANAGER') && hasPermission(session.user, 'manageVolunteers'));
    if (!allowed) {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }
    return handler(request, session);
  });
}

/** 需要指定矩陣權限 */
export function withPermission(key: PermissionKey, handler: AuthHandler) {
  return withAuth(async (request, session) => {
    if (!hasPermission(session.user, key)) {
      return NextResponse.json({ error: '您目前沒有執行此操作的權限' }, { status: 403 });
    }
    return handler(request, session);
  });
}

/**
 * 判斷是否有全局檢視權限（可看所有區域資料）
 */
export function hasGlobalView(role: string): boolean {
  return ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER', 'VOLUNTEER'].includes(role);
}

/**
 * 判斷是否可編修全部縣市（不受區域限制）
 */
export function hasGlobalEditAccess(role: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'CHAIRMAN' || role === 'EDITOR';
}

/**
 * 取得使用者實際可編修的區域清單（含普查人員繼承自普查總幹事的縣市）
 */
export function getEffectiveEditableAssignments(user: {
  role: string;
  assignments: AreaAssignment[];
  manager?: { assignments: AreaAssignment[] } | null;
}): AreaAssignment[] {
  const combined: AreaAssignment[] = [];
  const seen = new Set<string>();

  const pushUnique = (a: AreaAssignment) => {
    const key = `${a.city}||${a.district || ''}`;
    if (seen.has(key)) return;
    seen.add(key);
    combined.push({ city: a.city, district: a.district || null });
  };

  if (user.role === 'VOLUNTEER' && user.manager?.assignments) {
    for (const a of user.manager.assignments) {
      pushUnique(a);
    }
  }

  for (const a of user.assignments) {
    pushUnique(a);
  }

  return combined;
}

/**
 * 判斷使用者是否可編修指定縣市/區域的宗親資料（含矩陣權限檢查）
 */
export function canEditMember(
  user: {
    role: string;
    permissions?: unknown;
    assignments: AreaAssignment[];
    manager?: { assignments: AreaAssignment[] } | null;
  },
  member: { city: string; district: string | null }
): boolean {
  if (!hasPermission(user, 'editAssignedMembers')) return false;
  if (hasGlobalEditAccess(user.role)) return true;

  const editable = getEffectiveEditableAssignments(user);
  return editable.some((a) => {
    if (a.city !== member.city) return false;
    if (a.district && a.district !== member.district) return false;
    return true;
  });
}

export function hasInlineEditAccess(role: string): boolean {
  return role === 'EDITOR';
}

export function hasDeleteAccess(role: string, permissions?: unknown): boolean {
  return hasPermission({ role, permissions }, 'deleteMembers');
}

export function hasAdminAccess(role: string): boolean {
  return role === 'SUPER_ADMIN' || role === 'ADMIN';
}

/** 系統管理員、管理員 或 編輯員 */
export function withEditor(handler: AuthHandler) {
  return withAuth(async (request, session) => {
    if (
      session.user.role !== 'SUPER_ADMIN' &&
      session.user.role !== 'ADMIN' &&
      session.user.role !== 'EDITOR'
    ) {
      return NextResponse.json({ error: '權限不足' }, { status: 403 });
    }
    return handler(request, session);
  });
}

export function requireAuth(handler: AuthHandler) {
  return withAuth(handler);
}
