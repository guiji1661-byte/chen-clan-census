'use client';

import { useEffect, useId, useRef } from 'react';
import { AlertTriangle } from 'lucide-react';
import styles from './confirm-dialog.module.css';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = '確認',
  cancelLabel = '取消',
  variant = 'default',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOutsideRef = useRef(false);
  const onCancelRef = useRef(onCancel);
  onCancelRef.current = onCancel;

  // 同步原生 <dialog> 開關狀態（使用 showModal() 提供原生焦點鎖定、top layer、Esc 與手機返回鍵關閉）
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close('programmatic');
    }
  }, [open]);

  // 監聽原生 close 事件並重設 returnValue；於不支援 closedby 的瀏覽器（如 Safari）補上點擊背景關閉
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      const reason = dialog.returnValue;
      dialog.returnValue = '';
      if (reason !== 'programmatic' && reason !== 'confirm') {
        onCancelRef.current();
      }
    };

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const supportsClosedBy = 'closedBy' in HTMLDialogElement.prototype;
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && isOutside(e)) {
        dialog.close('backdrop');
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('close', handleClose);
    if (!supportsClosedBy) {
      dialog.addEventListener('pointerdown', handlePointerDown);
      dialog.addEventListener('pointerup', handlePointerUp);
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      if (!supportsClosedBy) {
        dialog.removeEventListener('pointerdown', handlePointerDown);
        dialog.removeEventListener('pointerup', handlePointerUp);
      }
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={styles.dialog}
      aria-labelledby={titleId}
      aria-describedby={descId}
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className={styles.header}>
        <AlertTriangle
          size={24}
          className={variant === 'danger' ? styles.iconDanger : styles.icon}
          aria-hidden="true"
        />
        <h3 id={titleId} className={styles.title}>{title}</h3>
      </div>
      <div className={styles.body}>
        <p id={descId} className={styles.message}>{message}</p>
      </div>
      <div className={styles.footer}>
        <button
          type="button"
          className={styles.cancelBtn}
          autoFocus
          onClick={() => dialogRef.current?.close('cancel')}
        >
          {cancelLabel}
        </button>
        <button
          type="button"
          className={variant === 'danger' ? styles.confirmBtnDanger : styles.confirmBtn}
          onClick={() => {
            dialogRef.current?.close('confirm');
            onConfirm();
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
