'use client';

import { useState, useEffect, useCallback, useMemo, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import QRCode from 'qrcode';
import { ArrowLeft, Printer, Tag, Map as MapIcon, RotateCcw, Info } from 'lucide-react';
import { SANDBOX_EVENT, getSandboxCities, querySandboxMembers } from '@/lib/demo-sandbox';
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

interface MeInfo {
  username?: string;
  role: string;
  hasGlobalEdit?: boolean;
  permissions?: { printMailing?: boolean };
  editableAssignments?: { city: string; district: string | null }[];
}

interface LabelPreset {
  id: string;
  label: string;
  cols: number;
  rows: number;
  widthMm: number;
  heightMm: number;
  baseTopMm: number;
  baseLeftMm: number;
  padYmm: number;
  padXmm: number;
  compact: boolean;
}

const LABEL_PRESETS: LabelPreset[] = [
  {
    id: 'WL-9226',
    label: '文隆 WL-9226（26 格 · 105×22.8mm）預設',
    cols: 2,
    rows: 13,
    widthMm: 105,
    heightMm: 22.8,
    baseTopMm: 0.3,
    baseLeftMm: 0,
    padYmm: 1.2,
    padXmm: 3,
    compact: true,
  },
  {
    id: 'WL-9220',
    label: '文隆 WL-9220（20 格 · 105×29.7mm）',
    cols: 2,
    rows: 10,
    widthMm: 105,
    heightMm: 29.7,
    baseTopMm: 0,
    baseLeftMm: 0,
    padYmm: 2.2,
    padXmm: 4.5,
    compact: false,
  },
  {
    id: 'WL-9218',
    label: '文隆 WL-9218（18 格 · 105×33mm）',
    cols: 2,
    rows: 9,
    widthMm: 105,
    heightMm: 33,
    baseTopMm: 0,
    baseLeftMm: 0,
    padYmm: 2.8,
    padXmm: 4.5,
    compact: false,
  },
  {
    id: 'WL-9212C',
    label: '文隆 WL-9212C（12 格 · 105×48mm）',
    cols: 2,
    rows: 6,
    widthMm: 105,
    heightMm: 48,
    baseTopMm: 4.5,
    baseLeftMm: 0,
    padYmm: 4,
    padXmm: 5.5,
    compact: false,
  },
];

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

function getOffsetStorageKey(presetId: string) {
  return `clan_print_offset_${presetId}`;
}

function buildStreetText(m: PrintMember): string {
  const addr = m.address.trim();
  if (addr.startsWith(m.city)) {
    return addr;
  }
  if (m.district && addr.startsWith(m.district)) {
    return `${m.city}${addr}`;
  }
  const villagePart =
    m.village && !addr.includes(m.village) ? m.village : '';
  return `${m.city}${m.district || ''}${villagePart}${addr}`;
}

function estimateFullWidthLen(text: string): number {
  let len = 0;
  for (const ch of text) {
    len += ch.charCodeAt(0) > 255 ? 1 : 0.55;
  }
  return len;
}

function PrintPageContent() {
  const searchParams = useSearchParams();
  const initialMode = searchParams.get('mode') === 'route' ? 'route' : 'labels';
  const initialCity = searchParams.get('city') || '';
  const initialScope = searchParams.get('scope') || '';

  const [mode, setMode] = useState<'labels' | 'route'>(initialMode);
  const [presetId, setPresetId] = useState('WL-9226');
  const [city, setCity] = useState(initialCity);
  const [scope, setScope] = useState(initialScope);
  const [district, setDistrict] = useState(searchParams.get('district') || '');
  const [status, setStatus] = useState(searchParams.get('status') || 'VALID_MAILING');
  const [sort, setSort] = useState<'postal' | 'route'>(initialMode === 'route' ? 'route' : 'postal');
  const [excludeDuplicates, setExcludeDuplicates] = useState(true);
  const [preferContact, setPreferContact] = useState(true);
  const [showSerial, setShowSerial] = useState(true);
  const [includeQr, setIncludeQr] = useState(false); // 預設不印 QR Code（另附通知文件）
  const [alignmentMode, setAlignmentMode] = useState(false);
  const [routeLargeFont, setRouteLargeFont] = useState<'large' | 'xlarge'>('large');
  const [startSlot, setStartSlot] = useState(1);
  const [offsetTopMm, setOffsetTopMm] = useState(0);
  const [offsetLeftMm, setOffsetLeftMm] = useState(0);

  const [me, setMe] = useState<MeInfo | null>(null);
  const [meLoaded, setMeLoaded] = useState(false);
  const [cities, setCities] = useState<CityInfo[]>([]);
  const [members, setMembers] = useState<PrintMember[]>([]);
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [generatingQr, setGeneratingQr] = useState(false);

  const preset = useMemo(
    () => LABEL_PRESETS.find((p) => p.id === presetId) || LABEL_PRESETS[0],
    [presetId]
  );
  const perPage = preset.cols * preset.rows;

  // 讀取本機儲存的印表機微調偏移值
  useEffect(() => {
    try {
      const raw = localStorage.getItem(getOffsetStorageKey(presetId));
      if (raw) {
        const parsed = JSON.parse(raw) as { top?: number; left?: number };
        setOffsetTopMm(typeof parsed.top === 'number' ? parsed.top : 0);
        setOffsetLeftMm(typeof parsed.left === 'number' ? parsed.left : 0);
      } else {
        setOffsetTopMm(0);
        setOffsetLeftMm(0);
      }
    } catch {
      setOffsetTopMm(0);
      setOffsetLeftMm(0);
    }
    setStartSlot(1);
  }, [presetId]);

  const updateOffset = (nextTop: number, nextLeft: number) => {
    const clampedTop = Math.max(-10, Math.min(10, Math.round(nextTop * 2) / 2));
    const clampedLeft = Math.max(-10, Math.min(10, Math.round(nextLeft * 2) / 2));
    setOffsetTopMm(clampedTop);
    setOffsetLeftMm(clampedLeft);
    try {
      localStorage.setItem(
        getOffsetStorageKey(presetId),
        JSON.stringify({ top: clampedTop, left: clampedLeft })
      );
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((data: { user: MeInfo }) => {
        const u = data.user;
        if (u?.permissions && u.permissions.printMailing === false) {
          window.location.href = '/members';
          return;
        }
        setMe(u);
        if (
          (u?.role === 'VOLUNTEER' || u?.role === 'MANAGER') &&
          u?.username !== 'demo' &&
          (u?.editableAssignments?.length || 0) > 0 &&
          !initialCity &&
          !initialScope
        ) {
          setScope('assigned');
        }
      })
      .catch(() => {})
      .finally(() => setMeLoaded(true));
  }, [initialCity, initialScope]);

  const isDemo = me?.username === 'demo';
  const isRestrictedRole = !isDemo && (me?.role === 'VOLUNTEER' || me?.role === 'MANAGER');

  useEffect(() => {
    if (!meLoaded) return;
    if (isDemo) {
      setCities(getSandboxCities());
      return;
    }
    fetch('/api/members/cities')
      .then((r) => r.json())
      .then((data: { cities: CityInfo[] }) => setCities(data.cities || []))
      .catch(() => {});
  }, [meLoaded, isDemo]);

  const fetchList = useCallback(async () => {
    if (!meLoaded) return;
    if (isDemo) {
      const res = querySandboxMembers({
        city,
        district: district.trim(),
        status,
        sort,
        limit: 2000,
      });
      setMembers(res.members);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (city) params.set('city', city);
      else if (scope === 'assigned') params.set('scope', 'assigned');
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
  }, [meLoaded, isDemo, city, scope, district, status, sort]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    if (!isDemo) return;
    const sync = () => {
      setCities(getSandboxCities());
      fetchList();
    };
    window.addEventListener(SANDBOX_EVENT, sync);
    return () => window.removeEventListener(SANDBOX_EVENT, sync);
  }, [isDemo, fetchList]);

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

  // 只有手動開啟 QR Code 時才離線產生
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
                errorCorrectionLevel: 'M',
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

  // 依「起始格」與每頁格數精準切頁
  const labelItems = useMemo(() => {
    const target = includeQr ? filteredMembers.slice(0, 500) : filteredMembers;
    const skipCount = Math.max(0, Math.min(perPage - 1, startSlot - 1));
    return [...Array<PrintMember | null>(skipCount).fill(null), ...target];
  }, [filteredMembers, includeQr, perPage, startSlot]);

  const labelPages = useMemo(() => {
    const pages: (PrintMember | null)[][] = [];
    for (let i = 0; i < labelItems.length; i += perPage) {
      const slice = labelItems.slice(i, i + perPage);
      while (slice.length < perPage) slice.push(null);
      pages.push(slice);
    }
    if (pages.length === 0 && alignmentMode) {
      pages.push(Array<PrintMember | null>(perPage).fill(null));
    }
    return pages;
  }, [labelItems, perPage, alignmentMode]);

  const displayCount = includeQr && mode === 'labels'
    ? Math.min(filteredMembers.length, 500)
    : filteredMembers.length;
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
          {mode === 'labels' && (
            <select
              className={styles.select}
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              aria-label="選擇標籤紙規格"
            >
              {LABEL_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.label}</option>
              ))}
            </select>
          )}

          <select
            className={styles.select}
            value={city || (scope === 'assigned' ? '__ASSIGNED__' : '')}
            onChange={(e) => {
              const val = e.target.value;
              if (val === '__ASSIGNED__') {
                setCity('');
                setScope('assigned');
              } else {
                setCity(val);
                setScope('');
              }
            }}
            aria-label="選擇縣市"
          >
            {isRestrictedRole && (
              <option value="__ASSIGNED__">我負責的縣市</option>
            )}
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

          {mode === 'route' && (
            <select
              className={styles.select}
              value={routeLargeFont}
              onChange={(e) => setRouteLargeFont(e.target.value as 'large' | 'xlarge')}
              aria-label="訪查表字體大小"
            >
              <option value="large">字體：大字（清晰好寫）</option>
              <option value="xlarge">字體：特大字（長輩友善）</option>
            </select>
          )}
        </div>

        {mode === 'labels' && (
          <div className={styles.calibrateRow}>
            <label className={styles.inlineField}>
              <span>從第</span>
              <input
                type="number"
                min={1}
                max={perPage}
                className={styles.numInput}
                value={startSlot}
                onChange={(e) => {
                  const val = parseInt(e.target.value || '1', 10);
                  setStartSlot(Math.max(1, Math.min(perPage, Number.isNaN(val) ? 1 : val)));
                }}
                aria-label="從第幾格開始印"
              />
              <span>格開始（1–{perPage}）</span>
            </label>

            <label className={styles.inlineField}>
              <span>上下微調</span>
              <input
                type="number"
                step={0.5}
                min={-10}
                max={10}
                className={styles.numInput}
                value={offsetTopMm}
                onChange={(e) => updateOffset(parseFloat(e.target.value || '0') || 0, offsetLeftMm)}
                aria-label="上下微調毫米"
              />
              <span>mm</span>
            </label>

            <label className={styles.inlineField}>
              <span>左右微調</span>
              <input
                type="number"
                step={0.5}
                min={-10}
                max={10}
                className={styles.numInput}
                value={offsetLeftMm}
                onChange={(e) => updateOffset(offsetTopMm, parseFloat(e.target.value || '0') || 0)}
                aria-label="左右微調毫米"
              />
              <span>mm</span>
            </label>

            {(offsetTopMm !== 0 || offsetLeftMm !== 0) && (
              <button
                type="button"
                className={styles.resetOffsetBtn}
                onClick={() => updateOffset(0, 0)}
                title="重設偏移為 0"
              >
                <RotateCcw size={14} aria-hidden="true" />
                歸零
              </button>
            )}
          </div>
        )}

        <div className={styles.checkRow}>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={excludeDuplicates}
              onChange={(e) => setExcludeDuplicates(e.target.checked)}
            />
            排除完全重複
          </label>
          <label className={styles.checkLabel}>
            <input
              type="checkbox"
              checked={preferContact}
              onChange={(e) => setPreferContact(e.target.checked)}
            />
            加註二代代轉
          </label>
          {mode === 'labels' && (
            <>
              <label className={styles.checkLabel}>
                <input
                  type="checkbox"
                  checked={showSerial}
                  onChange={(e) => setShowSerial(e.target.checked)}
                />
                顯示序號
              </label>
              <label className={styles.checkLabel}>
                <input
                  type="checkbox"
                  checked={includeQr}
                  onChange={(e) => setIncludeQr(e.target.checked)}
                />
                附 QR Code
              </label>
              <label className={styles.checkLabel}>
                <input
                  type="checkbox"
                  checked={alignmentMode}
                  onChange={(e) => setAlignmentMode(e.target.checked)}
                />
                印對位測試格線
              </label>
            </>
          )}
          <span className={styles.countInfo}>
            <strong>{displayCount}</strong> 筆
            {mode === 'labels' && ` · 共 ${labelPages.length} 張 A4`}
            {members.length !== filteredMembers.length && `（已排除重複 ${members.length - filteredMembers.length}）`}
            {generatingQr && ' · 產生 QR Code 中...'}
          </span>
        </div>

        {mode === 'labels' && (
          <div className={styles.printTip}>
            <Info size={16} aria-hidden="true" />
            <span>
              列印設定：紙張 <strong>A4</strong> · 邊界 <strong>無</strong> · 縮放 <strong>100%（取消符合紙張大小）</strong> · <strong>取消勾選「頁首與頁尾」</strong>。首次建議勾選「印對位測試格線」先印在白紙上疊對光。
            </span>
          </div>
        )}

        {qrCapped && (
          <div className={styles.warnHint}>
            為維持列印流暢，附 QR Code 模式單次最多顯示前 500 筆；請先選擇「縣市」或輸入「區/鎮/鄉」分批列印。
          </div>
        )}
      </div>

      {loading ? (
        <p className={styles.loadingMsg}>讀取名冊中...</p>
      ) : filteredMembers.length === 0 && !alignmentMode ? (
        <p className={styles.loadingMsg}>沒有符合條件的資料可列印。</p>
      ) : mode === 'labels' ? (
        <div className={styles.sheetsContainer}>
          {labelPages.map((pageItems, pageIdx) => (
            <div key={`page-${pageIdx}`} className={styles.sheetWrap}>
              <div className={styles.sheetBadge}>
                第 {pageIdx + 1} / {labelPages.length} 張 · {preset.id}（{perPage} 格 · {preset.widthMm}×{preset.heightMm}mm）
              </div>
              <div className={styles.sheetScroll}>
                <div
                  className={`${styles.sheetPage} ${alignmentMode ? styles.sheetAlignment : ''}`}
                  aria-label={`第 ${pageIdx + 1} 頁，${preset.id}`}
                >
                  <div
                    className={styles.sheetGrid}
                style={{
                  paddingTop: `${preset.baseTopMm}mm`,
                  paddingLeft: `${preset.baseLeftMm}mm`,
                  transform:
                    offsetTopMm !== 0 || offsetLeftMm !== 0
                      ? `translate(${offsetLeftMm}mm, ${offsetTopMm}mm)`
                      : undefined,
                  gridTemplateColumns: `repeat(${preset.cols}, ${preset.widthMm}mm)`,
                  gridAutoRows: `${preset.heightMm}mm`,
                }}
              >
                {pageItems.map((m, slotIdx) => {
                  const slotNumber = slotIdx + 1;
                  if (!m) {
                    return (
                      <div
                        key={`empty-${pageIdx}-${slotIdx}`}
                        className={styles.labelCellEmpty}
                        style={{
                          padding: `${preset.padYmm}mm ${preset.padXmm}mm`,
                        }}
                      >
                        {alignmentMode && (
                          <span className={styles.slotMarker}>{slotNumber}</span>
                        )}
                      </div>
                    );
                  }

                  const streetText = buildStreetText(m);
                  const visualAddrLen = estimateFullWidthLen(`${m.postalCode || ''} ${streetText}`);
                  const isLongAddr = preset.compact ? visualAddrLen > 21 : visualAddrLen > 25;
                  const cellClass = [
                    styles.labelCell,
                    preset.compact ? styles.cellCompact : styles.cellTall,
                  ].join(' ');

                  return (
                    <div
                      key={m.id}
                      className={cellClass}
                      style={{
                        padding: `${preset.padYmm}mm ${preset.padXmm}mm`,
                      }}
                    >
                      {alignmentMode && (
                        <span className={styles.slotMarker}>{slotNumber}</span>
                      )}
                      <div className={styles.labelText}>
                        <div className={isLongAddr ? styles.lineAddrLong : styles.lineAddr}>
                          <span className={styles.postalText}>{m.postalCode || '□□□'}</span>
                          <span className={styles.addrText}>{streetText}</span>
                        </div>
                        <div className={styles.lineRecipient}>
                          <span className={styles.recipientMain}>
                            <span className={styles.recipientName}>{m.name}</span>
                            <span className={styles.salutation}> 宗親 台啟</span>
                          </span>
                          <span className={styles.recipientMeta}>
                            {preferContact && m.contactName && (
                              <span className={styles.contactInline}>
                                代轉：{m.contactName}
                              </span>
                            )}
                            {showSerial && m.serialNumber != null && (
                              <span className={styles.serialTag}>#{m.serialNumber}</span>
                            )}
                          </span>
                        </div>
                      </div>
                      {includeQr && m.reportCode && qrMap[m.reportCode] && (
                        <div className={preset.compact ? styles.labelQrCompact : styles.labelQr}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={qrMap[m.reportCode]} alt={`回報碼 ${m.reportCode}`} />
                          {!preset.compact && <span>掃碼補電話</span>}
                        </div>
                      )}
                    </div>
                  );
                })}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className={`${styles.routeSheet} ${routeLargeFont === 'xlarge' ? styles.routeXLarge : styles.routeLarge}`}>
          <div className={styles.routeHeader}>
            <h2>宗親普查紙本訪查路線表</h2>
            <p>
              篩選範圍：{city || (scope === 'assigned' ? '我負責的縣市' : '全部縣市')}{district ? ` · ${district}` : ''} · 共 {filteredMembers.length} 筆（依同區同里門牌排序）
            </p>
          </div>
          <div className={styles.routeTableWrap}>
          <table className={styles.routeTable}>
            <thead>
              <tr>
                <th className={styles.colNum}>序</th>
                <th className={styles.colPostal}>郵區</th>
                <th className={styles.colArea}>區／里</th>
                <th className={styles.colName}>姓名（聯絡人）</th>
                <th className={styles.colAddr}>地址</th>
                <th className={styles.colPhone}>電話／新電話填寫欄</th>
                <th className={styles.colCheck}>狀況勾選</th>
              </tr>
            </thead>
            <tbody>
              {filteredMembers.map((m, idx) => (
                <tr key={m.id}>
                  <td className={styles.colNum}>{idx + 1}</td>
                  <td className={styles.colPostal}>{m.postalCode || '—'}</td>
                  <td className={styles.colArea}>{m.district || ''}{m.village ? `\n${m.village}` : ''}</td>
                  <td className={styles.colName}>
                    <strong className={styles.routeName}>{m.name}</strong>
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
                    <span className={styles.checkPair}>☐正確</span>{' '}
                    <span className={styles.checkPair}>☐遷出</span>
                    <br />
                    <span className={styles.checkPair}>☐已故</span>{' '}
                    <span className={styles.checkPair}>☐查無</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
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
