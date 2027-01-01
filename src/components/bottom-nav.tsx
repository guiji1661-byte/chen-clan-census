'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, PlusCircle, ClipboardCheck, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import styles from './bottom-nav.module.css';

interface BottomNavProps {
  userRole: string;
  permissions?: {
    createMembers?: boolean;
    reviewSubmissions?: boolean;
    manageVolunteers?: boolean;
  };
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  requires?: 'create' | 'review' | 'manage';
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: '首頁', icon: LayoutDashboard },
  { href: '/members', label: '名單', icon: Users },
  { href: '/members/new', label: '新增', icon: PlusCircle, requires: 'create' },
  { href: '/submissions', label: '審核', icon: ClipboardCheck, requires: 'review' },
  { href: '/admin', label: '管理', icon: Settings, requires: 'manage' },
];

export function BottomNav({ userRole, permissions }: BottomNavProps) {
  const pathname = usePathname();
  const canCreate = permissions?.createMembers ?? true;
  const canReview = permissions?.reviewSubmissions ?? false;
  const canManageUsers =
    userRole === 'SUPER_ADMIN' ||
    ((userRole === 'ADMIN' || userRole === 'MANAGER') && (permissions?.manageVolunteers ?? true));

  return (
    <nav className={styles.nav} aria-label="底部導覽">
      {NAV_ITEMS.map((item) => {
        if (item.requires === 'create' && !canCreate) return null;
        if (item.requires === 'review' && !canReview) return null;
        if (item.requires === 'manage' && !canManageUsers) return null;

        const isActive =
          item.href === '/'
            ? pathname === '/'
            : item.href === '/members'
              ? pathname === '/members' || (pathname.startsWith('/members/') && !pathname.startsWith('/members/new'))
              : pathname.startsWith(item.href);

        const Icon = item.icon;
        const label = item.requires === 'manage' && userRole === 'MANAGER' ? '人員' : item.label;

        return (
          <Link
            key={item.href}
            href={item.href}
            className={isActive ? styles.navItemActive : styles.navItem}
            aria-current={isActive ? 'page' : undefined}
          >
            <Icon className={styles.icon} size={22} aria-hidden="true" />
            <span className={styles.label}>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
