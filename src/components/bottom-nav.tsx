'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, Users, PlusCircle, Settings } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import styles from './bottom-nav.module.css';

interface BottomNavProps {
  userRole: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  managerOrAdmin?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { href: '/', label: '首頁', icon: LayoutDashboard },
  { href: '/members', label: '名單', icon: Users },
  { href: '/members/new', label: '新增', icon: PlusCircle },
  { href: '/admin', label: '管理', icon: Settings, managerOrAdmin: true },
];

export function BottomNav({ userRole }: BottomNavProps) {
  const pathname = usePathname();
  const canManageUsers = userRole === 'ADMIN' || userRole === 'MANAGER';

  return (
    <nav className={styles.nav} aria-label="底部導覽">
      {NAV_ITEMS.map((item) => {
        if (item.managerOrAdmin && !canManageUsers) return null;

        const isActive =
          item.href === '/'
            ? pathname === '/'
            : pathname.startsWith(item.href);

        const Icon = item.icon;
        const label = item.managerOrAdmin && userRole === 'MANAGER' ? '人員' : item.label;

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
