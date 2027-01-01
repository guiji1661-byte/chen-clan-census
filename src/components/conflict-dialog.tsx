'use client';

import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import styles from './conflict-dialog.module.css';

export interface ConflictItem {
  id: string;
  name: string;
  currentVersion: number;
}

interface ConflictDialogProps {
  conflicts: ConflictItem[];
  onReload: () => void;
  onForceOverwrite: () => void;
  onClose: () => void;
  submitting?: boolean;
}

export function ConflictDialog({
  conflicts,
  onReload,
  onForceOverwrite,
  onClose,
  submitting = false,
}: ConflictDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const reloadBtnRef = useRef<HTMLButtonElement>(null);
  const openerRef = useRef<HTMLElement | null>(null);
  const onCloseRef = useRef(onClose);
  const submittingRef = useRef(submitting);
  onCloseRef.current = onClose;
  submittingRef.current = submitting;

  const isOpen = conflicts.length > 0;

  useEffect(() => {
    if (!isOpen) return;

    openerRef.current = document.activeElement as HTMLElement | null;
    reloadBtnRef.current?.focus();

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submittingRef.current) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusable = dialogRef.current.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
        );
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      openerRef.current?.focus();
    };
  }, [isOpen]);

  if (conflicts.length === 0) return null;

  return (
    <div
      className={styles.overlay}
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className={styles.dialog}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
      >
        <div className={styles.header}>
          <AlertTriangle size={24} className={styles.warningIcon} aria-hidden="true" />
          <h3 id={titleId} className={styles.title}>資料衝突</h3>
        </div>
        <div className={styles.body}>
          <p id={descId} className={styles.message}>
            以下 {conflicts.length} 筆記錄已被他人修改，無法直接儲存。請選擇操作方式：
          </p>
          <ul className={styles.conflictList}>
            {conflicts.map((c) => (
              <li key={c.id} className={styles.conflictItem}>
                <span className={styles.conflictName}>{c.name}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.footer}>
          <button
            ref={reloadBtnRef}
            type="button"
            className={styles.reloadBtn}
            onClick={onReload}
            disabled={submitting}
          >
            重新載入
          </button>
          <button
            type="button"
            className={styles.forceBtn}
            onClick={onForceOverwrite}
            disabled={submitting}
          >
            {submitting ? '覆蓋中...' : '強制覆蓋'}
          </button>
        </div>
      </div>
    </div>
  );
}
