'use client';

import { Printer } from 'lucide-react';
import styles from './guide.module.css';

export function PrintGuideButton() {
  return (
    <button
      type="button"
      className={styles.printBtn}
      onClick={() => window.print()}
    >
      <Printer size={18} aria-hidden="true" />
      列印操作手冊
    </button>
  );
}
