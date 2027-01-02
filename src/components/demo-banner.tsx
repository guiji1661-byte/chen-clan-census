'use client';

import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { SANDBOX_EVENT, isSandboxModified, resetSandbox } from '@/lib/demo-sandbox';
import styles from './demo-banner.module.css';

export function DemoBanner() {
  const [modified, setModified] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    const sync = () => setModified(isSandboxModified());
    sync();
    window.addEventListener(SANDBOX_EVENT, sync);
    return () => window.removeEventListener(SANDBOX_EVENT, sync);
  }, []);

  const handleConfirmReset = () => {
    setConfirmOpen(false);
    resetSandbox();
    setResetDone(true);
    setTimeout(() => setResetDone(false), 2500);
  };

  return (
    <div className={styles.banner} role="status">
      <div className={styles.inner}>
        <span className={styles.text}>
          目前為「<strong>體驗練習沙盒</strong>」：可自由實作<strong>新增、編修、更新普查狀態、恢復原狀態與留言</strong>，所有操作僅存在您的瀏覽器本機，<strong>不會影響真實宗親資料</strong>。
          {resetDone && <strong className={styles.resetHint}> · 已還原初始模擬資料！</strong>}
        </span>
        <button
          type="button"
          className={styles.resetBtn}
          onClick={() => setConfirmOpen(true)}
          title="將本機練習資料還原回初始 20 筆模擬名單與示範留言"
        >
          <RotateCcw size={14} aria-hidden="true" />
          {modified ? '重設練習資料' : '還原初始資料'}
        </button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="重設本機練習資料？"
        message="確定要清除您在此瀏覽器中的所有練習異動，還原回初始 20 筆模擬宗親名單與 3 則示範留言嗎？（不會影響正式資料庫）"
        confirmLabel="確認重設"
        cancelLabel="繼續練習"
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
