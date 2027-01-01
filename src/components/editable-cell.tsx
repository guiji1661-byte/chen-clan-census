'use client';

import { useState, useRef, useEffect } from 'react';
import styles from './editable-cell.module.css';

interface EditableCellProps {
  value: string;
  onChange: (value: string) => void;
  onTab?: () => void;
  onEnter?: () => void;
  placeholder?: string;
  type?: 'text' | 'tel';
  ariaLabel?: string;
}

export function EditableCell({
  value,
  onChange,
  onTab,
  onEnter,
  placeholder = '',
  type = 'text',
  ariaLabel,
}: EditableCellProps) {
  const [editing, setEditing] = useState(false);
  const [localValue, setLocalValue] = useState(value);
  const inputRef = useRef<HTMLInputElement>(null);
  const cellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setLocalValue(value);
  }, [value]);

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [editing]);

  const commit = (restoreFocus = false) => {
    setEditing(false);
    if (localValue !== value) {
      onChange(localValue);
    }
    if (restoreFocus) {
      requestAnimationFrame(() => cellRef.current?.focus());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      commit(false);
      onTab?.();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      // IME 安全：中文/日文/韓文輸入法按 Enter 確認選字時不要 commit
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) {
        return;
      }
      commit(true);
      onEnter?.();
    } else if (e.key === 'Escape') {
      setLocalValue(value);
      setEditing(false);
      requestAnimationFrame(() => cellRef.current?.focus());
    }
  };

  const handleCellKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setEditing(true);
    }
  };

  if (editing) {
    return (
      <div className={styles.cellEditing}>
        <input
          ref={inputRef}
          type={type}
          className={styles.input}
          value={localValue}
          aria-label={ariaLabel || placeholder || '編輯欄位'}
          onChange={(e) => setLocalValue(e.target.value)}
          onBlur={() => commit(false)}
          onKeyDown={handleKeyDown}
        />
      </div>
    );
  }

  return (
    <div
      ref={cellRef}
      role="button"
      tabIndex={0}
      aria-label={`${ariaLabel || placeholder || '欄位'}：${value || '未填寫'}，點擊或按 Enter 編輯`}
      className={styles.cell}
      onClick={() => setEditing(true)}
      onKeyDown={handleCellKeyDown}
    >
      {value || <span className={styles.placeholder}>{placeholder || '—'}</span>}
    </div>
  );
}
