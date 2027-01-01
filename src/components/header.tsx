import Link from 'next/link';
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
    permissions?: {
      createMembers?: boolean;
      reviewSubmissions?: boolean;
      manageVolunteers?: boolean;
    };
  };
}

export function Header({ user }: HeaderProps) {
  const canCreate = user.permissions?.createMembers ?? true;
  const canReview = user.permissions?.reviewSubmissions ?? false;
  const canManageUsers =
    user.role === 'SUPER_ADMIN' ||
    ((user.role === 'ADMIN' || user.role === 'MANAGER') && (user.permissions?.manageVolunteers ?? true));

  return (
    <header className={styles.header}>
      <div className={styles.left}>
        <span className={styles.title}>宗親普查系統</span>
        <span className={styles.titleShort}>普查系統</span>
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
          <LogoutButton className={styles.navLink} />
        </nav>

        <div className={styles.userInfo}>
          <span className={styles.userName}>{user.displayName}</span>
          <span className={styles.roleBadge}>
            {ROLE_LABELS[user.role] || user.role}
          </span>
        </div>

        <FontSizeSwitcher />
      </div>
    </header>
  );
}
