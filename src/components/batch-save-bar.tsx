'use client';

import { Save, RotateCcw } from 'lucide-react';
import styles from './batch-save-bar.module.css';

interface BatchSaveBarProps {
  modifiedCount: number;
  onSaveAll: () => void;
  onCancelAll: () => void;
  saving?: boolean;
}

export function BatchSaveBar({
  modifiedCount,
  onSaveAll,
  onCancelAll,
  saving = false,
}: BatchSaveBarProps) {
  if (modifiedCount === 0) return null;

  return (
    <div className={styles.bar} role="region" aria-label="批次儲存工具列">
      <span className={styles.info} role="status" aria-atomic="true">
        尚有 <span className={styles.count}>{modifiedCount}</span> 筆未儲存的變更
      </span>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.saveBtn}
          onClick={onSaveAll}
          disabled={saving}
        >
          <Save size={18} aria-hidden="true" />
          <span>{saving ? '儲存中...' : '儲存全部'}</span>
        </button>
        <button
          type="button"
          className={styles.cancelBtn}
          onClick={onCancelAll}
          disabled={saving}
        >
          <RotateCcw size={18} aria-hidden="true" />
          <span>取消修改</span>
        </button>
      </div>
    </div>
  );
}
