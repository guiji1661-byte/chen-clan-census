'use client';

import { useState, useEffect, useRef } from 'react';
import { X, Upload, Download, FileSpreadsheet, CheckCircle2, AlertCircle } from 'lucide-react';
import styles from './import-excel-modal.module.css';

interface PreviewResult {
  mode: 'preview';
  fileName: string;
  totalDetected: number;
  validCount: number;
  willImportCount: number;
  duplicateCount: number;
  invalidCount: number;
  unauthorizedCount: number;
  unauthorizedCities: string[];
  skippedSheets: string[];
  cityBreakdown: { city: string; count: number }[];
  sample: {
    name: string;
    city: string;
    district: string | null;
    fullAddress: string;
    phone: string | null;
  }[];
}

interface CommitResult {
  mode: 'commit';
  importedCount: number;
  duplicateCount: number;
  invalidCount: number;
  unauthorizedCount: number;
  unauthorizedCities: string[];
}

interface ImportExcelModalProps {
  onClose: () => void;
  onImported: () => void;
}

export function ImportExcelModal({ onClose, onImported }: ImportExcelModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [result, setResult] = useState<CommitResult | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const runPreview = async (selectedFile: File, skipDup: boolean) => {
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const form = new FormData();
      form.append('file', selectedFile);
      form.append('mode', 'preview');
      form.append('skipDuplicates', String(skipDup));
      const res = await fetch('/api/members/import', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '預覽失敗');
      setPreview(data);
    } catch (err) {
      setPreview(null);
      setError(err instanceof Error ? err.message : '解析檔案失敗');
    } finally {
      setLoading(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0];
    if (!picked) return;
    setFile(picked);
    runPreview(picked, skipDuplicates);
  };

  const handleToggleSkipDuplicates = (checked: boolean) => {
    setSkipDuplicates(checked);
    if (file) runPreview(file, checked);
  };

  const handleCommit = async () => {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('mode', 'commit');
      form.append('skipDuplicates', String(skipDuplicates));
      const res = await fetch('/api/members/import', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || '匯入失敗');
      setResult(data);
      setPreview(null);
      onImported();
    } catch (err) {
      setError(err instanceof Error ? err.message : '匯入失敗');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="import-modal-title">
        <div className={styles.header}>
          <h2 id="import-modal-title" className={styles.title}>
            <FileSpreadsheet size={20} aria-hidden="true" /> 匯入 Excel 名單
          </h2>
          <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="關閉視窗">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.body}>
          <div className={styles.templateRow}>
            <span className={styles.helperText}>
              支援「本系統匯出檔 / 範本」或「分縣市工作表（如宗親聯繫名單_行政區劃分派.xlsx）」，僅會新增資料，不會刪除既有紀錄。
            </span>
            <button
              type="button"
              className={styles.templateBtn}
              onClick={() => window.location.assign('/api/members/export?template=1')}
            >
              <Download size={16} aria-hidden="true" /> 下載匯入範本
            </button>
          </div>

          {!result && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className={styles.hiddenInput}
                onChange={handleFileChange}
              />
              <button
                type="button"
                className={styles.dropZone}
                onClick={() => fileInputRef.current?.click()}
                disabled={loading}
              >
                <Upload size={24} aria-hidden="true" />
                <span>{file ? `已選擇：${file.name}（點擊更換）` : '點擊選擇 .xlsx 檔案（上限 10 MB）'}</span>
              </button>

              <label className={styles.checkboxRow}>
                <input
                  type="checkbox"
                  checked={skipDuplicates}
                  onChange={(e) => handleToggleSkipDuplicates(e.target.checked)}
                  disabled={loading}
                />
                <span>自動略過重複資料（同縣市 + 姓名 + 完整地址相同者）</span>
              </label>
            </>
          )}

          {loading && <p className={styles.loadingText}>處理中，請稍候...</p>}

          {error && (
            <div className={styles.errorBox} role="alert">
              <AlertCircle size={18} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {preview && (
            <div className={styles.previewBox}>
              <div className={styles.statsGrid}>
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>讀取筆數</span>
                  <strong className={styles.statValue}>{preview.totalDetected.toLocaleString()}</strong>
                </div>
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>即將匯入</span>
                  <strong className={styles.statValuePrimary}>{preview.willImportCount.toLocaleString()}</strong>
                </div>
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>略過重複</span>
                  <strong className={styles.statValue}>{preview.duplicateCount.toLocaleString()}</strong>
                </div>
                <div className={styles.statItem}>
                  <span className={styles.statLabel}>無法匯入</span>
                  <strong className={styles.statValue}>
                    {(preview.invalidCount + preview.unauthorizedCount).toLocaleString()}
                  </strong>
                </div>
              </div>

              {preview.unauthorizedCount > 0 && (
                <div className={styles.warnBox}>
                  已略過 {preview.unauthorizedCount} 筆非您負責縣市的資料（{preview.unauthorizedCities.join('、')}）。
                </div>
              )}

              {preview.cityBreakdown.length > 0 && (
                <div className={styles.sectionMini}>
                  <div className={styles.sectionMiniTitle}>縣市分布</div>
                  <div className={styles.cityChips}>
                    {preview.cityBreakdown.map((c) => (
                      <span key={c.city} className={styles.cityChip}>
                        {c.city}：{c.count}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {preview.sample.length > 0 && (
                <div className={styles.sectionMini}>
                  <div className={styles.sectionMiniTitle}>前 {preview.sample.length} 筆預覽</div>
                  <ul className={styles.sampleList}>
                    {preview.sample.map((s, idx) => (
                      <li key={idx}>
                        <strong>{s.name}</strong> — {s.city}{s.district || ''} {s.fullAddress}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {result && (
            <div className={styles.successBox} role="status">
              <CheckCircle2 size={24} aria-hidden="true" />
              <div>
                <div className={styles.successTitle}>匯入完成！</div>
                <div className={styles.successDetail}>
                  成功新增 <strong>{result.importedCount.toLocaleString()}</strong> 筆
                  {result.duplicateCount > 0 && `，略過重複 ${result.duplicateCount.toLocaleString()} 筆`}
                  {result.unauthorizedCount > 0 && `，非負責縣市略過 ${result.unauthorizedCount.toLocaleString()} 筆`}
                  {result.invalidCount > 0 && `，缺漏欄位略過 ${result.invalidCount.toLocaleString()} 筆`}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={styles.footer}>
          <button type="button" className={styles.cancelBtn} onClick={onClose}>
            {result ? '關閉' : '取消'}
          </button>
          {preview && !result && (
            <button
              type="button"
              className={styles.submitBtn}
              onClick={handleCommit}
              disabled={loading || preview.willImportCount === 0}
            >
              確認匯入 {preview.willImportCount.toLocaleString()} 筆
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
