'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import { ArrowLeft, Printer, Tag, Map as MapIcon } from 'lucide-react';
import styles from './page.module.css';

interface PrintMember {
  id: string;
  serialNumber: number | null;
  name: string;
  postalCode: string | null;
  city: string;
  district: string | null;
  village: string | null;
  address: string;
  fullAddress: string;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  surveyStatus: string;
  reportCode: string | null;
}

interface CityInfo {
  name: string;
  count: number;
}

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

function PrintPageContent() {
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<'labels' | 'route'>('labels');
  const [city, setCity] = useState(searchParams.get('city') || '');
  const [district, setDistrict] = useState(searchParams.get('district') || '');
  const [status, setStatus] = useState(searchParams.get('status') || 'VALID_MAILING');
  const [sort, setSort] = useState<'postal' | 'route'>('postal');
  const [excludeDuplicates, setExcludeDuplicates] = useState(true);
  const [preferContact, setPreferContact] = useState(true);
  const [includeQr, setIncludeQr] = useState(true);
  const [labelCols, setLabelCols] = useState<'2' | '3'>('2');

  const [cities, setCities] = useState<CityInfo[]>([]);
  const [members, setMembers] = useState<PrintMember[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generatingQr, setGeneratingQr] = useState(false);

  useEffect(() => {
    fetch('/api/members/cities')
      .then((r) => r.json())
      .then((data: { cities: CityInfo[] }) => setCities(data.cities || []))
      .catch(() => {});
  }, []);

  const fetchList = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city) params.set('city', city);
      if (district.trim()) params.set('district', district.trim());
      if (status) params.set('status', status);
      params.set('sort', sort);
      params.set('limit', '2000');

      const res = await fetch(`/api/members?${params.toString()}`);
      if (res.status === 403) {
        window.location.href = '/';
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setMembers(data.members || []);
      }
    } catch (err) {
      console.error('Failed to load print members:', err);
    } finally {
      setLoading(false);
    }
  }, [city, district, status, sort]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  const filteredMembers = useMemo(() => {
    if (!excludeDuplicates) return members;
    const seen = new Set<string>();
    return members.filter((m) => {
      const key = `${m.city}||${m.name}||${m.fullAddress}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [members, excludeDuplicates]);

  // Generate QR codes offline only when labels mode + includeQr enabled (cap at 500 for smooth UX)
  useEffect(() => {
    if (mode !== 'labels' || !includeQr || filteredMembers.length === 0) {
      return;
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const missing = filteredMembers.slice(0, 500).filter((m) => m.reportCode && !qrMap[m.reportCode]);
    if (missing.length === 0) return;

    let cancelled = false;
    setGeneratingQr(true);

    (async () => {
      const next: Record<string, string> = {};
      for (let i = 0; i < missing.length; i += 25) {
        const batch = missing.slice(i, i + 25);
        await Promise.all(
          batch.map(async (m) => {
            if (!m.reportCode) return;
            try {
              next[m.reportCode] = await QRCode.toDataURL(`${origin}/report?code=${m.reportCode}`, {
                width: 112,
                margin: 1,
              });
            } catch {
              // ignore single QR error
            }
          })
        );
      }
      if (!cancelled) {
        setQrMap((prev) => ({ ...prev, ...next }));
        setGeneratingQr(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, includeQr, filteredMembers, qrMap]);

  const displayCount = mode === 'labels' && includeQr ? Math.min(filteredMembers.length, 500) : filteredMembers.length;
  const qrCapped = mode === 'labels' && includeQr && filteredMembers.length > 500;

  return (
    <div className={styles.page}>
      <div className={styles.controlsBar}>
        <div className={styles.topRow}>
          <Link href="/members" className={styles.backLink}>
            <ArrowLeft size={18} aria-hidden="true" /> 返回名單
          </Link>
          <div className={styles.modeSwitch}>
            <button
              type="button"
              className={mode === 'labels' ? styles.modeBtnActive : styles.modeBtn}
              onClick={() => { setMode('labels'); setSort('postal'); }}
            >
              <Tag size={16} aria-hidden="true" /> A4 郵寄地址標籤
            </button>
            <button
              type="button"
              className={mode === 'route' ? styles.modeBtnActive : styles.modeBtn}
              onClick={() => { setMode('route'); setSort('route'); }}
            >
              <MapIcon size={16} aria-hidden="true" /> 紙本訪查路線表
            </button>
          </div>
          <button type="button" className={styles.printBtn} onClick={() => window.print()}>
            <Printer size={18} aria-hidden="true" />
            列印 / 另存 PDF
          </button>
        </div>

        <div className={styles.filterRow}>
          <select
            className={styles.select}
            value={city}
            onChange={(e) => setCity(e.target.value)}
            aria-label="選擇縣市"
          >
            <option value="">全部縣市</option>
            {cities.map((c) => (
              <option key={c.name} value={c.name}>{c.name}（{c.count}）</option>
            ))}
          </select>

          <input
            type="text"
            className={styles.input}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            placeholder="篩選區/鎮/鄉（選填）"
            aria-label="篩選區鎮鄉"
          />

          <select
            className={styles.select}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="篩選狀態"
          >
            <option value="VALID_MAILING">僅有效郵寄（排除查無/已故）</option>
            <option value="">全部狀態</option>
            <option value="PENDING">僅待普查</option>
            <option value="CONFIRMED">僅已確認</option>
            <option value="UPDATED">僅已更新</option>
          </select>

          {mode === 'labels' && (
            <select
              className={styles.select}
              value={labelCols}
              onChange={(e) => setLabelCols(e.target.value as '2' | '3')}
              aria-label="每排欄數"
            >
              <option value="2">每排 2 欄（大字＋QR）</option>
              <option value="3">每排 3 欄（緊湊郵寄）</option>
            </select>
          )}
        </div>

        <div className={styles.checkRow}>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={excludeDuplicates}
              onChange={(e) => setExcludeDuplicates(e.target.checked)}
            />
            自動排除完全重複筆數
          </label>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={preferContact}
              onChange={(e) => setPreferContact(e.target.checked)}
            />
            有二代聯絡人時加註「代轉／收」
          </label>
          {mode === 'labels' && (
            <label className={styles.checkLabel}>
              <input
                type="checkbox"
                checked={includeQr}
                onChange={(e) => setIncludeQr(e.target.checked)}
              />
              附專屬自主回報 QR Code
            </label>
          )}
          <span className={styles.countInfo}>
            預計列印：<strong>{displayCount}</strong> 筆
            {members.length !== filteredMembers.length && `（已排除重複 ${members.length - filteredMembers.length} 筆）`}
            {generatingQr && ' · 產生 QR Code 中...'}
          </span>
        </div>

        {qrCapped && (
          <div className={styles.warnHint}>
            為維持列印流暢，附 QR Code 模式單次最多顯示前 500 筆；請先選擇「縣市」或輸入「區/鎮/鄉」分批列印。
          </div>
        )}
      </div>

      {loading ? (
        <p className={styles.loadingMsg}>讀取名冊中...</p>
      ) : filteredMembers.length === 0 ? (
        <p className={styles.loadingMsg}>沒有符合條件的資料可列印。</p>
      ) : mode === 'labels' ? (
        <div className={labelCols === '3' ? styles.labelGrid3 : styles.labelGrid2}>
          {filteredMembers.slice(0, includeQr ? 500 : 2000).map((m) => (
            <div key={m.id} className={styles.labelCard}>
              <div className={styles.labelText}>
                <div className={styles.labelPostal}>
                  {m.postalCode || '□□□'}
                  {m.serialNumber ? <span className={styles.labelSerial}> #{m.serialNumber}</span> : null}
                </div>
                <div className={styles.labelAddr}>
                  {m.city}{m.district || ''}{m.village || ''} {m.address}
                </div>
                <div className={styles.labelRecipient}>
                  {m.name} 宗親 台啟
                </div>
                {preferContact && m.contactName && (
                  <div className={styles.labelContact}>
                    （可由 {m.contactName}{m.contactRelation ? `／${m.contactRelation}` : ''} 代轉收）
                  </div>
                )}
              </div>
              {includeQr && m.reportCode && qrMap[m.reportCode] && (
                <div className={styles.labelQr}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={qrMap[m.reportCode]} alt={`回報碼 ${m.reportCode}`} />
                  <span>掃碼補電話</span>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.routeSheet}>
          <div className={styles.routeHeader}>
            <h2>宗親普查紙本訪查路線表</h2>
            <p>
              篩選範圍：{city || '全部縣市'}{district ? ` · ${district}` : ''} · 共 {filteredMembers.length} 筆（依同區同里門牌排序）
            </p>
          </div>
          <table className={styles.routeTable}>
            <thead>
              <tr>
                <th>序</th>
                <th>郵區</th>
                <th>區／里</th>
                <th>姓名（聯絡人）</th>
                <th>地址</th>
                <th>電話／新電話填寫欄</th>
                <th>狀況勾選</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map((m, idx) => (
                <tr key={m.id}>
                  <td className={styles.colNum}>{idx + 1}</td>
                  <td className={styles.colPostal}>{m.postalCode || '—'}</td>
                  <td className={styles.colArea}>{m.district || ''}{m.village ? `\n${m.village}` : ''}</td>
                  <td className={styles.colName}>
                    <strong>{m.name}</strong>
                    {m.contactName && (
                      <div className={styles.subText}>聯絡：{m.contactName}</div>
                    )}
                    <div className={styles.subText}>{STATUS_LABELS[m.surveyStatus] || m.surveyStatus}</div>
                  </td>
                  <td className={styles.colAddr}>
                    {m.address}
                    {m.altAddress && (
                      <div className={styles.subText}>{m.altAddressLabel || '備用'}：{m.altAddress}</div>
                    )}
                  </td>
                  <td className={styles.colPhone}>{m.phone || m.contactPhone || ''}</td>
                  <td className={styles.colCheck}>
                    □正確 □遷出<br />□已故 □查無
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense fallback={<div className={styles.page}><p className={styles.loadingMsg}>載入列印工具中...</p></div>}>
      <PrintPageContent />
    </Suspense>
  );
}
