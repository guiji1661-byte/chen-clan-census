import { NextResponse } from 'next/server';
import {
  withAuth,
  getEffectiveEditableAssignments,
  hasGlobalEditAccess,
} from '@/lib/auth/middleware';
import { getEffectivePermissions } from '@/lib/auth/permissions';

export const GET = withAuth(async (_request, session) => {
  const { user } = session;
  return NextResponse.json({
    user: {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      managerId: user.managerId,
      manager: user.manager
        ? {
            id: user.manager.id,
            displayName: user.manager.displayName,
            assignments: user.manager.assignments,
          }
        : null,
      assignments: user.assignments,
      editableAssignments: getEffectiveEditableAssignments(user),
      hasGlobalEdit: hasGlobalEditAccess(user.role),
      permissions: getEffectivePermissions(user),
    },
  });
});
