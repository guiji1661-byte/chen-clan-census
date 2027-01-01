import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSessionFromCookie } from '@/lib/auth/session';
import { getEffectivePermissions } from '@/lib/auth/permissions';
import { getSiteSettings } from '@/lib/settings';
import { APP_VERSION } from '@/lib/version';
import { Header } from '@/components/header';
import { BottomNav } from '@/components/bottom-nav';
import styles from './layout.module.css';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: settings.siteTitle,
    description: settings.siteSubtitle || settings.siteTitle,
  };
}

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

  const [permissions, settings] = await Promise.all([
    Promise.resolve(getEffectivePermissions(session.user)),
    getSiteSettings(),
  ]);

  const isSuperAdmin = session.user.role === 'SUPER_ADMIN';
  const isDemo = session.user.username === 'demo';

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
        siteTitle={settings.siteTitle}
        siteSubtitle={settings.siteSubtitle}
        siteTitleShort={settings.siteTitleShort}
        siteLogo={settings.siteLogo}
      />
      {isDemo && (
        <div className={styles.demoBanner} role="status">
          目前為「<strong>體驗帳號</strong>」唯讀瀏覽模式：可檢視圖表、名單、操作說明與預覽列印，無法修改、刪除或張貼留言。
        </div>
      )}
      <main className={styles.mainContent}>{children}</main>
      <footer className={styles.footer}>
        <Link href="/guide" className={styles.footerGuideLink}>
          操作說明
        </Link>
        <span className={styles.footerSep} aria-hidden="true">·</span>
        {isSuperAdmin ? (
          <Link href="/admin?tab=system" className={styles.versionLink}>
            版本 {APP_VERSION} · 編修紀錄與系統設定
          </Link>
        ) : (
          <span className={styles.versionText}>版本 {APP_VERSION}</span>
        )}
      </footer>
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
