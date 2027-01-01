'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { Save, RefreshCw, History, Settings2, Upload, Trash2, Landmark, ShieldCheck } from 'lucide-react';
import { APP_VERSION, CHANGELOG } from '@/lib/version';
import styles from './admin-system-panel.module.css';

function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('讀取圖片失敗'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('不支援或損壞的圖片格式'));
      img.onload = () => {
        const maxDim = 256;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const ratio = Math.min(maxDim / w, maxDim / h);
          w = Math.max(1, Math.round(w * ratio));
          h = Math.max(1, Math.round(h * ratio));
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('瀏覽器不支援圖片縮放'));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // 優先輸出透明支援佳且體積小的 WebP，否則退回 PNG
        const webp = canvas.toDataURL('image/webp', 0.88);
        if (webp.startsWith('data:image/webp') && webp.length <= 300_000) {
          resolve(webp);
          return;
        }
        const png = canvas.toDataURL('image/png');
        if (png.length <= 340_000) {
          resolve(png);
          return;
        }
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const ACTION_LABELS: Record<string, string> = {
  SYSTEM_SETTINGS_UPDATED: '更新系統設定',
  DEMO_LOGIN: '體驗帳號登入',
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
  if (details.logoUpdated === true) parts.push(details.hasLogo ? '已更新 Logo' : '已移除 Logo');
  if (typeof details.demoEnabled === 'boolean') {
    parts.push(details.demoEnabled ? '開放體驗帳號登入' : '關閉體驗帳號登入');
  }
  if (typeof details.city === 'string') parts.push(`縣市：${details.city}`);
  return parts.join(' · ');
}

export function AdminSystemPanel({
  onNotice,
}: {
  onNotice: (notice: { type: 'success' | 'error'; text: string }) => void;
}) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [siteTitle, setSiteTitle] = useState('宗親普查系統');
  const [siteSubtitle, setSiteSubtitle] = useState('祭祖名單普查管理');
  const [siteTitleShort, setSiteTitleShort] = useState('普查系統');
  const [siteLogo, setSiteLogo] = useState<string | null>(null);
  const [demoEnabled, setDemoEnabled] = useState(true);
  const [togglingDemo, setTogglingDemo] = useState(false);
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
        setSiteLogo(data.settings?.siteLogo || null);
        setDemoEnabled(data.settings?.demoEnabled !== false);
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

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      onNotice({ type: 'error', text: 'Logo 僅支援 PNG、JPG 或 WebP 圖片格式' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      onNotice({ type: 'error', text: '原始圖片請小於 5 MB' });
      return;
    }

    try {
      const dataUrl = await compressImageToDataUrl(file);
      if (dataUrl.length > 350_000) {
        onNotice({ type: 'error', text: '圖片壓縮後仍超過 250 KB，請改用較簡潔的圖片' });
        return;
      }
      setSiteLogo(dataUrl);
      onNotice({ type: 'success', text: 'Logo 已載入預覽，請點下方「儲存標題與 Logo 設定」生效' });
    } catch (err) {
      onNotice({ type: 'error', text: err instanceof Error ? err.message : '圖片處理失敗' });
    }
  };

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
          siteLogo,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '儲存失敗');

      setSiteTitle(data.settings.siteTitle);
      setSiteSubtitle(data.settings.siteSubtitle);
      setSiteTitleShort(data.settings.siteTitleShort);
      setSiteLogo(data.settings.siteLogo || null);
      if (typeof data.settings.demoEnabled === 'boolean') {
        setDemoEnabled(data.settings.demoEnabled);
      }
      onNotice({ type: 'success', text: '系統標題與 Logo 已更新並立即生效' });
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

  const handleToggleDemo = async () => {
    const nextValue = !demoEnabled;
    setTogglingDemo(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ demoEnabled: nextValue }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '切換失敗');

      setDemoEnabled(Boolean(data.settings?.demoEnabled));
      onNotice({
        type: 'success',
        text: nextValue
          ? '已開放體驗帳號登入（僅顯示模擬假資料）'
          : '已關閉體驗帳號登入，並已撤銷進行中的體驗連線',
      });
      router.refresh();
      loadAudit();
    } catch (err) {
      onNotice({
        type: 'error',
        text: err instanceof Error ? err.message : '切換失敗',
      });
    } finally {
      setTogglingDemo(false);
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
            <div className={styles.previewBox} aria-label="標題與 Logo 即時預覽">
              <div className={styles.previewLabel}>預覽效果（頂部導覽列／登入頁）</div>
              <div className={styles.previewBrand}>
                {siteLogo ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img src={siteLogo} alt="Logo 預覽" className={styles.previewLogoImg} />
                ) : (
                  <div className={styles.previewLogoFallback}>
                    <Landmark size={24} aria-hidden="true" />
                  </div>
                )}
                <div>
                  <div className={styles.previewTitle}>{siteTitle || '（未填主標）'}</div>
                  {siteSubtitle && (
                    <div className={styles.previewSubtitle}>{siteSubtitle}</div>
                  )}
                </div>
              </div>
            </div>

            <div className={styles.logoUploadRow}>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className={styles.hiddenFileInput}
                onChange={handleLogoFileChange}
              />
              <button
                type="button"
                className={styles.uploadBtn}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={16} aria-hidden="true" />
                {siteLogo ? '更換 Logo' : '上傳 Logo'}
              </button>
              {siteLogo && (
                <button
                  type="button"
                  className={styles.removeLogoBtn}
                  onClick={() => setSiteLogo(null)}
                >
                  <Trash2 size={16} aria-hidden="true" />
                  移除 Logo（恢復預設圖示）
                </button>
              )}
              <span className={styles.logoHint}>
                支援 PNG / JPG / WebP（建議透明底方形），自動壓縮至 256×256 內。
              </span>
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
                {saving ? '儲存中...' : '儲存標題與 Logo 設定'}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. 體驗帳號安全開關 */}
      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2 className={styles.panelTitle}>
            <ShieldCheck size={18} aria-hidden="true" />
            體驗帳號登入控制（沙盒保護）
          </h2>
          <span
            className={demoEnabled ? styles.demoStatusOn : styles.demoStatusOff}
          >
            {demoEnabled ? '目前：已開放' : '目前：已關閉'}
          </span>
        </div>

        <p className={styles.mutedText}>
          體驗帳號（<code>demo</code>）已在後端完全隔離，<strong>只會顯示 20 筆虛構模擬宗親資料、模擬圖表與示範留言</strong>，不會讀取或外洩任何真實宗親姓名、地址、電話、QR Code 或內部人員名單。平時可關閉，展示或教育訓練時再開啟。
        </p>

        <div className={styles.demoToggleRow}>
          <div className={styles.demoToggleDesc}>
            <strong>登入頁「以體驗帳號瀏覽」按鈕</strong>
            <span>
              {demoEnabled
                ? '訪客目前可點擊體驗按鈕瀏覽模擬資料（關閉後會立即隱藏按鈕並強制登出進行中的體驗連線）。'
                : '體驗入口目前已隱藏且停用，所有 API 亦拒絕體驗登入請求。'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={demoEnabled}
            className={demoEnabled ? styles.demoBtnClose : styles.demoBtnOpen}
            onClick={handleToggleDemo}
            disabled={loadingSettings || togglingDemo}
          >
            {togglingDemo
              ? '套用中...'
              : demoEnabled
                ? '關閉體驗帳號'
                : '開放體驗帳號'}
          </button>
        </div>
      </section>

      {/* 3. 版本更新紀錄（僅限系統管理員） */}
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

      {/* 4. 近期系統操作紀錄（AuditEvent） */}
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
