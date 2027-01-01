import Link from 'next/link';
import { HelpCircle } from 'lucide-react';
import { FontSizeSwitcher } from './font-size-switcher';
import { LogoutButton } from './logout-button';
import styles from './header.module.css';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '系統管理員',
  ADMIN: '管理員',
  CHAIRMAN: '董事長',
  EDITOR: '編輯人員',
  MANAGER: '普查總幹事',
  VOLUNTEER: '普查人員',
};

interface HeaderProps {
  user: {
    displayName: string;
    role: string;
    editableLabels?: string[];
    permissions?: {
      createMembers?: boolean;
      reviewSubmissions?: boolean;
      manageVolunteers?: boolean;
    };
  };
  siteTitle?: string;
  siteSubtitle?: string;
  siteTitleShort?: string;
  siteLogo?: string | null;
}

export function Header({
  user,
  siteTitle = '宗親普查系統',
  siteSubtitle = '',
  siteTitleShort = '普查系統',
  siteLogo = null,
}: HeaderProps) {
  const canCreate = user.permissions?.createMembers ?? true;
  const canReview = user.permissions?.reviewSubmissions ?? false;
  const canManageUsers =
    user.role === 'SUPER_ADMIN' ||
    ((user.role === 'ADMIN' || user.role === 'MANAGER') && (user.permissions?.manageVolunteers ?? true));

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <Link
          href="/"
          className={siteLogo ? styles.brandLinkWithLogo : styles.brandLink}
          aria-label={`${siteTitle}，回到首頁`}
          title="回到首頁"
        >
          {siteLogo && (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={siteLogo} alt="" className={styles.brandLogo} aria-hidden="true" />
          )}
          <span className={styles.brandText}>
            <span className={styles.title}>{siteTitle}</span>
            <span className={styles.titleShort}>{siteTitleShort}</span>
            {siteSubtitle && (
              <span className={styles.subtitle}>{siteSubtitle}</span>
            )}
          </span>
        </Link>
      </div>

      <div className={styles.right}>
        <nav className={styles.desktopNav} aria-label="主要導覽">
          <Link href="/" className={styles.navLink}>首頁</Link>
          <Link href="/members" className={styles.navLink}>名單</Link>
          {canCreate && (
            <Link href="/members/new" className={styles.navLink}>新增</Link>
          )}
          {canReview && (
            <Link href="/submissions" className={styles.navLink}>審核</Link>
          )}
          {canManageUsers && (
            <Link href="/admin" className={styles.navLink}>
              {user.role === 'MANAGER' ? '人員' : '管理'}
            </Link>
          )}
          <Link href="/guide" className={styles.navLink}>
            <HelpCircle size={17} aria-hidden="true" />
            說明
          </Link>
          <LogoutButton className={styles.navLink} />
        </nav>

        <div className={styles.userInfo}>
          <span className={styles.userName}>{user.displayName}</span>
          <span className={styles.roleBadge}>
            {ROLE_LABELS[user.role] || user.role}
          </span>
          {user.editableLabels && user.editableLabels.length > 0 && (
            <span
              className={styles.areaBadge}
              title={`負責區域：${user.editableLabels.join('、')}`}
            >
              {user.editableLabels.length === 1
                ? user.editableLabels[0]
                : `${user.editableLabels[0]} +${user.editableLabels.length - 1}`}
            </span>
          )}
        </div>

        <FontSizeSwitcher />
      </div>
    </header>
  );
}
