import { redirect } from 'next/navigation';
import { getSessionFromCookie } from '@/lib/auth/session';
import { getEffectivePermissions } from '@/lib/auth/permissions';
import { Header } from '@/components/header';
import { BottomNav } from '@/components/bottom-nav';
import styles from './layout.module.css';

export default async function MainLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSessionFromCookie();
  if (!session) redirect('/login');

  if (session.user.mustChangePassword) {
    redirect('/change-password?must=1');
  }

  const permissions = getEffectivePermissions(session.user);

  return (
    <div className={styles.layoutWrapper}>
      <Header
        user={{
          displayName: session.user.displayName,
          role: session.user.role,
          permissions: {
            createMembers: permissions.createMembers,
            reviewSubmissions: permissions.reviewSubmissions,
            manageVolunteers: permissions.manageVolunteers,
          },
        }}
      />
      <main className={styles.mainContent}>{children}</main>
      <BottomNav
        userRole={session.user.role}
        permissions={{
          createMembers: permissions.createMembers,
          reviewSubmissions: permissions.reviewSubmissions,
          manageVolunteers: permissions.manageVolunteers,
        }}
      />
    </div>
  );
}
