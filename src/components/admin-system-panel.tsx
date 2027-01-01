'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { Save, RefreshCw, History, Settings2 } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '@/lib/version';
import styles from './admin-system-panel.module.css';

const ACTION_LABELS: Record<string, string> = {
  SYSTEM_SETTINGS_UPDATED: '更新系統標題設定',
  USER_CREATED: '新增帳號',
  USER_UPDATED: '編修帳號／權限',
  USER_DELETED: '刪除帳號',
  PASSWORD_RESET_BY_ADMIN: '重設密碼',
  MEMBER_CREATED: '新增宗親',
  MEMBER_UPDATED: '編修宗親資料',
  MEMBER_DELETED: '刪除宗親',
  SURVEY_UPDATED: '更新普查狀態',
  SURVEY_RESET: '重設為待普查',
  SUBMISSION_APPROVED: '核准自主回報',
  SUBMISSION_REJECTED: '退回自主回報',
  EXCEL_IMPORTED: '匯入 Excel',
  EXCEL_EXPORTED: '匯出 Excel',
};

interface AuditItem {
  id: string;
  action: string;
  details: Record<string, unknown> | null;
  createdAt: string;
  user: {
    id: string;
    username: string;
    displayName: string;
    role: string;
  } | null;
}

function summarizeDetails(details: Record<string, unknown> | null): string {
  if (!details) return '';
  const parts: string[] = [];
  if (typeof details.name === 'string') parts.push(`姓名：${details.name}`);
  if (typeof details.targetUsername === 'string') parts.push(`帳號：${details.targetUsername}`);
  if (typeof details.previousStatus === 'string' && typeof details.surveyStatus === 'string') {
    parts.push(`${details.previousStatus} → ${details.surveyStatus}`);
  } else if (typeof details.surveyStatus === 'string') {
    parts.push(`狀態：${details.surveyStatus}`);
  }
  if (typeof details.siteTitle === 'string') parts.push(`主標：${details.siteTitle}`);
  if (typeof details.siteSubtitle === 'string') parts.push(`次標：${details.siteSubtitle || '（留空）'}`);
  if (typeof details.city === 'string') parts.push(`縣市：${details.city}`);
  return parts.join(' · ');
}

export function AdminSystemPanel({
  onNotice,
}: {
  onNotice: (notice: { type: 'success' | 'error'; text: string }) => void;
}) {
  const router = useRouter();
  const [siteTitle, setSiteTitle] = useState('宗親普查系統');
  const [siteSubtitle, setSiteSubtitle] = useState('祭祖名單普查管理');
  const [siteTitleShort, setSiteTitleShort] = useState('普查系統');
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [saving, setSaving] = useState(false);

  const [events, setEvents] = useState<AuditItem[]>([]);
  const [loadingAudit, setLoadingAudit] = useState(true);

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const res = await fetch('/api/admin/settings');
      if (res.ok) {
        const data = await res.json();
        setSiteTitle(data.settings?.siteTitle || '宗親普查系統');
        setSiteSubtitle(data.settings?.siteSubtitle ?? '祭祖名單普查管理');
        setSiteTitleShort(data.settings?.siteTitleShort || '普查系統');
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  const loadAudit = useCallback(async () => {
    setLoadingAudit(true);
    try {
      const res = await fetch('/api/admin/audit?limit=80');
      if (res.ok) {
        const data = await res.json();
        setEvents(data.events || []);
      }
    } catch (err) {
      console.error('Failed to load audit events:', err);
    } finally {
      setLoadingAudit(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    loadAudit();
  }, [loadSettings, loadAudit]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!siteTitle.trim()) {
      onNotice({ type: 'error', text: '請輸入系統主標題' });
      return;
    }

    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          siteTitle: siteTitle.trim(),
          siteSubtitle: siteSubtitle.trim(),
          siteTitleShort: siteTitleShort.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '儲存失敗');

      setSiteTitle(data.settings.siteTitle);
      setSiteSubtitle(data.settings.siteSubtitle);
      setSiteTitleShort(data.settings.siteTitleShort);
      onNotice({ type: 'success', text: '系統主標與次標已更新並立即生效' });
      router.refresh();
      loadAudit();
    } catch (err) {
      onNotice({
        type: 'error',
        text: err instanceof Error ? err.message : '儲存失敗',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.wrapper}>
      {/* 1. 系統標題設定 */}
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>
            <Settings2 size={18} aria-hidden="true" />
            系統標題設定
          </h2>
          <span className={styles.versionPill}>目前版本 {APP_VERSION}</span>
        </div>

        {loadingSettings ? (
          <p className={styles.mutedText}>載入設定中...</p>
        ) : (
          <form onSubmit={handleSaveSettings} className={styles.form}>
            <div className={styles.previewBox} aria-label="標題即時預覽">
              <div className={styles.previewLabel}>預覽效果（頂部導覽列／登入頁）</div>
              <div className={styles.previewTitle}>{siteTitle || '（未填主標）'}</div>
              {siteSubtitle && (
                <div className={styles.previewSubtitle}>{siteSubtitle}</div>
              )}
            </div>

            <div className={styles.fieldGrid}>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="sys-title">
                  主標題 <span className={styles.required}>*</span>
                </label>
                <input
                  id="sys-title"
                  type="text"
                  maxLength={40}
                  className={styles.input}
                  value={siteTitle}
                  onChange={(e) => setSiteTitle(e.target.value)}
                  placeholder="例如 宗親普查系統"
                  required
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="sys-subtitle">
                  次標題（選填）
                </label>
                <input
                  id="sys-subtitle"
                  type="text"
                  maxLength={60}
                  className={styles.input}
                  value={siteSubtitle}
                  onChange={(e) => setSiteSubtitle(e.target.value)}
                  placeholder="例如 祭祖名單普查管理"
                />
              </div>
              <div className={styles.field}>
                <label className={styles.label} htmlFor="sys-short">
                  手機版簡短標題（選填）
                </label>
                <input
                  id="sys-short"
                  type="text"
                  maxLength={20}
                  className={styles.input}
                  value={siteTitleShort}
                  onChange={(e) => setSiteTitleShort(e.target.value)}
                  placeholder="例如 普查系統（留空自動截取主標前 6 字）"
                />
              </div>
            </div>

            <div className={styles.actions}>
              <button type="submit" className={styles.saveBtn} disabled={saving}>
                <Save size={18} aria-hidden="true" />
                {saving ? '儲存中...' : '儲存標題設定'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. 版本更新紀錄（僅限系統管理員） */}
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>
            <History size={18} aria-hidden="true" />
            版本編修紀錄（僅系統管理員可見）
          </h2>
        </div>
        <p className={styles.mutedText}>
          其他角色（管理員、董事長、編輯、總幹事、普查人員）在頁尾僅會看到版本號「{APP_VERSION}」，無法檢視以下更新與操作紀錄。
        </p>

        <div className={styles.changelogList}>
          {CHANGELOG.map((entry) => (
            <article key={entry.version} className={styles.changelogItem}>
              <div className={styles.changelogHead}>
                <span className={styles.versionBadge}>{entry.version}</span>
                <strong>{entry.title}</strong>
                <span className={styles.dateText}>{entry.date}</span>
              </div>
              <ul className={styles.changelogBullets}>
                {entry.items.map((item, idx) => (
                  <li key={idx}>{item}</li>
                ))}
              </ul>
            </article>
          ))}
        </div>
      </section>

      {/* 3. 近期系統操作紀錄（AuditEvent） */}
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>近期系統操作紀錄（最近 80 筆）</h2>
          <button
            type="button"
            className={styles.refreshBtn}
            onClick={loadAudit}
            disabled={loadingAudit}
          >
            <RefreshCw size={15} aria-hidden="true" />
            重新整理
          </button>
        </div>

        {loadingAudit ? (
          <p className={styles.mutedText}>載入操作紀錄中...</p>
        ) : events.length === 0 ? (
          <p className={styles.mutedText}>尚無操作紀錄</p>
        ) : (
          <div className={styles.auditTableWrap}>
            <table className={styles.auditTable}>
              <thead>
                <tr>
                  <th>時間</th>
                  <th>操作人員</th>
                  <th>動作</th>
                  <th>摘要</th>
                </tr>
              </thead>
              <tbody>
                {events.map((ev) => (
                  <tr key={ev.id}>
                    <td className={styles.nowrap}>
                      {new Date(ev.createdAt).toLocaleString('zh-TW')}
                    </td>
                    <td className={styles.nowrap}>
                      {ev.user ? `${ev.user.displayName}（@${ev.user.username}）` : '系統'}
                    </td>
                    <td className={styles.nowrap}>
                      <span className={styles.actionTag}>
                        {ACTION_LABELS[ev.action] || ev.action}
                      </span>
                    </td>
                    <td className={styles.detailCell}>
                      {summarizeDetails(ev.details) || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
