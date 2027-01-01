import type { Metadata } from 'next';
import { Landmark } from 'lucide-react';
import { getSiteSettings } from '@/lib/settings';
import { APP_VERSION } from '@/lib/version';
import LoginForm from './login-form';
import styles from './login.module.css';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings();
  return {
    title: `登入 · ${settings.siteTitle}`,
  };
}

export default async function LoginPage() {
  const settings = await getSiteSettings();

  return (
    <main className={styles.container}>
      <div className={styles.card}>
        <div className={styles.header}>
          {settings.siteLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={settings.siteLogo}
              alt={settings.siteTitle}
              className={styles.logoImg}
            />
          ) : (
            <div className={styles.logo}>
              <Landmark size={30} strokeWidth={1.8} aria-hidden="true" />
            </div>
          )}
          <h1 className={styles.title}>{settings.siteTitle}</h1>
          {settings.siteSubtitle && (
            <p className={styles.subtitle}>{settings.siteSubtitle}</p>
          )}
        </div>
        <LoginForm demoEnabled={settings.demoEnabled} />
        <p
          style={{
            textAlign: 'center',
            marginTop: 'var(--spacing-md)',
            fontSize: 'clamp(11px, calc(var(--font-size-base) * 0.7), 13px)',
            color: 'var(--color-text-muted)',
          }}
        >
          版本 {APP_VERSION}
        </p>
      </div>
    </main>
  );
}
