import { redirect } from 'next/navigation';
import { getSessionFromCookie } from '@/lib/auth/session';
import { hasPermission } from '@/lib/auth/permissions';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookie();
  if (!session) redirect('/login');

  const role = session.user.role;
  const allowed =
    role === 'SUPER_ADMIN' ||
    ((role === 'ADMIN' || role === 'MANAGER') &&
      hasPermission(session.user, 'manageVolunteers'));

  if (!allowed) {
    redirect('/');
  }

  return <>{children}</>;
}
