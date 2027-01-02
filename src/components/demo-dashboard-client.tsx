'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { CityProgressChart } from '@/components/city-progress-chart';
import { SANDBOX_EVENT, getSandboxDashboard } from '@/lib/demo-sandbox';
import styles from '@/app/(main)/page.module.css';

const STATUS_LABELS: Record<string, string> = {
  PENDING: '待普查',
  CONFIRMED: '已確認',
  UPDATED: '已更新',
  NOT_FOUND: '查無此人',
  WRONG_ADDRESS: '地址有誤',
  MOVED: '已遷移',
  DECEASED: '已故',
  NEW: '新增',
};

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛才';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

export function DemoDashboardClient({
  initialData,
  children,
}: {
  initialData: ReturnType<typeof getSandboxDashboard>;
  children?: React.ReactNode;
}) {
  const [data, setData] = useState(initialData);

  useEffect(() => {
    const sync = () => setData(getSandboxDashboard());
    sync();
    window.addEventListener(SANDBOX_EVENT, sync);
    return () => window.removeEventListener(SANDBOX_EVENT, sync);
  }, []);

  return (
    <>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>模擬總筆數</span>
          <span className={styles.statValuePrimary}>{data.totalMembers.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>已普查（練習即時更新）</span>
          <span className={styles.statValueSuccess}>{data.surveyed.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>未普查（練習即時更新）</span>
          <span className={styles.statValueWarning}>{data.pending.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>新增（模擬）</span>
          <span className={styles.statValueInfo}>{data.newCount.toLocaleString()}</span>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>練習操作快捷入口</h2>
        <div className={styles.quickActions}>
          <Link href="/members" className={styles.quickActionBtn}>
            <strong>瀏覽／編修模擬名單</strong>
            <span>{data.totalMembers} 筆可自由練習</span>
          </Link>
          <Link href="/members/new" className={styles.quickActionBtn}>
            <strong>練習新增宗親</strong>
            <span>僅存本機瀏覽器</span>
          </Link>
          <Link href="/print?mode=route" className={styles.quickActionBtn}>
            <strong>預覽紙本訪查路線表</strong>
            <span>大字／特大字列印版面</span>
          </Link>
          <Link href="/print" className={styles.quickActionBtn}>
            <strong>預覽郵寄地址標籤</strong>
            <span>WL-9226（26 格）</span>
          </Link>
          <Link href="/guide" className={styles.quickActionBtn}>
            <strong>開啟圖文操作說明</strong>
            <span>完整使用流程教學</span>
          </Link>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>待普查練習名單（點進去試按狀態）</h2>
        {data.pendingSample.length > 0 ? (
          <div className={styles.quickActions}>
            {data.pendingSample.map((m) => (
              <Link
                key={m.id}
                href={`/members/${m.id}`}
                className={styles.quickActionBtn}
              >
                <strong>{m.name}</strong>
                <span>{m.city}{m.district}</span>
              </Link>
            ))}
            <Link href="/members?status=PENDING" className={styles.quickActionBtn}>
              查看全部待普查模擬名單 →
            </Link>
          </div>
        ) : (
          <p className={styles.emptyState}>太棒了！所有模擬名單都已練習完成（可點上方「重設練習資料」重新開始）。</p>
        )}
      </div>

      {children}

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>各縣市分布與進度（模擬資料）</h2>
        <CityProgressChart data={data.byCity} />
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>最近普查活動（模擬資料）</h2>
        <ul className={styles.activityList}>
          {data.recentActivity.map((item) => (
            <li key={item.id} className={styles.activityItem}>
              <span className={styles.activityName}>{item.name}</span>
              <span className={styles.activityDetail}>
                {STATUS_LABELS[item.surveyStatus] || item.surveyStatus}
                {item.surveyedBy && ` — ${item.surveyedBy.displayName}`}
              </span>
              <span className={styles.activityTime}>{timeAgo(item.surveyedAt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
