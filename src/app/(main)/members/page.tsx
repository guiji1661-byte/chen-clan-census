'use client';

import { useState, useEffect, useCallback, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, Download, Upload, Printer, Lock } from 'lucide-react';
import { InlineEditTable, InlineMember } from '@/components/inline-edit-table';
import { ImportExcelModal } from '@/components/import-excel-modal';
import { SANDBOX_EVENT, getSandboxCities, querySandboxMembers } from '@/lib/demo-sandbox';
import type { PermissionMap } from '@/lib/auth/permissions';
import styles from './page.module.css';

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

const STATUS_OPTIONS = [
  { value: '', label: '全部狀態' },
  { value: 'PENDING', label: '待普查' },
  { value: 'CONFIRMED', label: '已確認' },
  { value: 'UPDATED', label: '已更新' },
  { value: 'NOT_FOUND', label: '查無此人' },
  { value: 'WRONG_ADDRESS', label: '地址有誤' },
  { value: 'MOVED', label: '已遷移' },
  { value: 'DECEASED', label: '已故' },
  { value: 'NEW', label: '新增' },
];

const SPECIAL_OPTIONS = [
  { value: '', label: '全部名單' },
  { value: 'leaders', label: '核心幹部 / 窗口' },
  { value: 'multiAddr', label: '疑似雙地址' },
  { value: 'duplicates', label: '完全重複筆數' },
  { value: 'hasContact', label: '已有二代聯絡人' },
  { value: 'hasAltAddr', label: '已有備用地址' },
];

const LIST_SORT_OPTIONS = [
  { value: 'default', label: '預設排序' },
  { value: 'route', label: '同里門牌路線' },
  { value: 'postal', label: '郵遞區號順序' },
];

interface Member {
  id: string;
  serialNumber: number | null;
  name: string;
  postalCode: string | null;
  city: string;
  district: string | null;
  village: string | null;
  address: string;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  surveyStatus: string;
  version: number;
  canEdit?: boolean;
}

interface ApiResponse {
  members: Member[];
  total: number;
  page: number;
  totalPages: number;
}

interface CityInfo {
  name: string;
  count: number;
  geoOrder: number;
}

type CitySortMode = 'count' | 'northToSouth' | 'southToNorth';

const SORT_LABELS: Record<CitySortMode, string> = {
  count: '依筆數',
  northToSouth: '由北到南',
  southToNorth: '由南到北',
};

interface UserInfo {
  username?: string;
  role: string;
  hasGlobalEdit?: boolean;
  permissions?: PermissionMap;
  editableAssignments?: { city: string; district: string | null }[];
}

function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia(query);
    setMatches(mq.matches);
    const handler = (e: MediaQueryListEvent) => setMatches(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, [query]);

  return matches;
}

function MembersPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  const initialCity = searchParams.get('city') || '';
  const initialScope = searchParams.get('scope') || '';

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(search);
  const [city, setCity] = useState(initialCity);
  const [scope, setScope] = useState(initialScope);
  const [status, setStatus] = useState(searchParams.get('status') || '');
  const [special, setSpecial] = useState(searchParams.get('special') || '');
  const [listSort, setListSort] = useState(searchParams.get('sort') || 'default');
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1);
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [cities, setCities] = useState<CityInfo[]>([]);
  const [citySortMode, setCitySortMode] = useState<CitySortMode>('count');
  const [userInfo, setUserInfo] = useState<UserInfo | null>(null);
  const [userLoaded, setUserLoaded] = useState(false);
  const [importOpen, setImportOpen] = useState(false);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    debounceRef.current = setTimeout(() => {
      setDebouncedSearch(search);
      setPage(1);
    }, 300);
    return () => clearTimeout(debounceRef.current);
  }, [search]);

  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((data: { user: UserInfo }) => {
        const u = data.user;
        setUserInfo(u);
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
      .finally(() => setUserLoaded(true));
  }, [initialCity, initialScope]);

  const isDemo = userInfo?.username === 'demo';
  const isEditor = userInfo?.role === 'EDITOR';
  const isRestrictedRole = !isDemo && (userInfo?.role === 'MANAGER' || userInfo?.role === 'VOLUNTEER');
  const canExport = !isDemo && (userInfo?.permissions?.exportExcel ?? false);
  const canImport = !isDemo && (userInfo?.permissions?.importExcel ?? false);
  const canPrint = userInfo?.permissions?.printMailing ?? false;
  const pageLimit = isEditor ? 50 : 20;

  const fetchMembers = useCallback(async () => {
    if (!userLoaded) return;
    if (isDemo) {
      setData(
        querySandboxMembers({
          search: debouncedSearch,
          city,
          status,
          special,
          sort: listSort,
          page,
          limit: pageLimit,
        })
      );
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (city) params.set('city', city);
      else if (scope === 'assigned') params.set('scope', 'assigned');
      if (status) params.set('status', status);
      if (special) params.set('special', special);
      if (listSort && listSort !== 'default') params.set('sort', listSort);
      params.set('page', String(page));
      params.set('limit', String(pageLimit));

      const res = await fetch(`/api/members?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (err) {
      console.error('Failed to fetch members:', err);
    } finally {
      setLoading(false);
    }
  }, [userLoaded, isDemo, debouncedSearch, city, scope, status, special, listSort, page, pageLimit]);

  const fetchCities = useCallback(() => {
    if (!userLoaded) return;
    if (isDemo) {
      setCities(getSandboxCities());
      return;
    }
    fetch('/api/members/cities')
      .then((r) => r.json())
      .then((data: { cities: CityInfo[] }) => {
        setCities(data.cities || []);
      })
      .catch(() => {});
  }, [userLoaded, isDemo]);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  useEffect(() => {
    fetchCities();
  }, [fetchCities]);

  useEffect(() => {
    if (!isDemo) return;
    const sync = () => {
      fetchMembers();
      fetchCities();
    };
    window.addEventListener(SANDBOX_EVENT, sync);
    return () => window.removeEventListener(SANDBOX_EVENT, sync);
  }, [isDemo, fetchMembers, fetchCities]);

  const sortedCities = cities.toSorted((a, b) => {
    if (citySortMode === 'count') return b.count - a.count;
    if (citySortMode === 'northToSouth') return a.geoOrder - b.geoOrder;
    return b.geoOrder - a.geoOrder;
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
  };

  const statusClass = (s: string) => {
    const key = `status${s}` as keyof typeof styles;
    return styles[key] || styles.statusPENDING;
  };

  const exportParams = new URLSearchParams();
  if (debouncedSearch) exportParams.set('search', debouncedSearch);
  if (city) exportParams.set('city', city);
  if (status) exportParams.set('status', status);
  const exportUrl = `/api/members/export${exportParams.toString() ? `?${exportParams.toString()}` : ''}`;

  const printParams = new URLSearchParams();
  if (city) printParams.set('city', city);
  else if (scope === 'assigned') printParams.set('scope', 'assigned');
  if (status) printParams.set('status', status);
  const printHref = `/print${printParams.toString() ? `?${printParams.toString()}` : ''}`;

  const members = data?.members || [];
  const totalPages = data?.totalPages || 1;
  const total = data?.total || 0;
  const showInlineEdit = isEditor && isDesktop;

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <h1 className={styles.pageTitle}>宗親名單</h1>
        <div className={styles.headerActions}>
          {canPrint && (
            <Link href={printHref} className={styles.toolBtn}>
              <Printer size={16} aria-hidden="true" /> 列印 / 標籤
            </Link>
          )}
          {canExport && (
            <button
              type="button"
              className={styles.toolBtn}
              onClick={() => window.location.assign(exportUrl)}
            >
              <Download size={16} aria-hidden="true" /> 匯出 Excel
            </button>
          )}
          {canImport && (
            <button
              type="button"
              className={styles.toolBtnPrimary}
              onClick={() => setImportOpen(true)}
            >
              <Upload size={16} aria-hidden="true" /> 匯入 Excel
            </button>
          )}
        </div>
      </div>

      <form className={styles.filterBar} onSubmit={handleSearch} role="search" aria-label="篩選宗親名單">
        <input
          type="text"
          className={styles.searchInput}
          placeholder="搜尋姓名、聯絡人、郵遞區號、地址或電話..."
          aria-label="搜尋宗親姓名、聯絡人、郵遞區號、地址或電話"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className={styles.filterSelect}
          aria-label="篩選縣市"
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
            setPage(1);
          }}
        >
          {isRestrictedRole && (
            <option value="__ASSIGNED__">我負責的縣市</option>
          )}
          <option value="">全部縣市</option>
          {sortedCities.map((c) => (
            <option key={c.name} value={c.name}>{c.name}（{c.count}）</option>
          ))}
        </select>
        <select
          className={styles.sortSelect}
          aria-label="縣市排序方式"
          value={citySortMode}
          onChange={(e) => setCitySortMode(e.target.value as CitySortMode)}
          title="縣市排序方式"
        >
          {(Object.entries(SORT_LABELS) as [CitySortMode, string][]).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
        <select
          className={styles.filterSelect}
          aria-label="篩選普查狀態"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1); }}
        >
          {STATUS_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          className={styles.filterSelect}
          aria-label="聚落與品質篩選"
          value={special}
          onChange={(e) => { setSpecial(e.target.value); setPage(1); }}
        >
          {SPECIAL_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
        <select
          className={styles.filterSelect}
          aria-label="名單排序方式"
          value={listSort}
          onChange={(e) => { setListSort(e.target.value); setPage(1); }}
        >
          {LIST_SORT_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value}>{opt.label}</option>
          ))}
        </select>
      </form>

      {loading ? (
        <p className={styles.emptyState}>載入中...</p>
      ) : members.length === 0 ? (
        <p className={styles.emptyState}>找不到符合條件的宗親</p>
      ) : showInlineEdit ? (
        <>
          <InlineEditTable
            members={members as InlineMember[]}
            onRefresh={fetchMembers}
          />
          {totalPages > 1 && (
            <div className={styles.pagination}>
              <button
                className={page <= 1 ? styles.pageBtnDisabled : styles.pageBtn}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                aria-label="上一頁"
              >
                <ChevronLeft size={18} />
              </button>
              <span className={styles.pageInfo}>
                共 {total.toLocaleString()} 筆　{page} / {totalPages} 頁
              </span>
              <button
                className={page >= totalPages ? styles.pageBtnDisabled : styles.pageBtn}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                aria-label="下一頁"
              >
                <ChevronRight size={18} />
              </button>
            </div>
          )}
        </>
      ) : (
        <>
          {/* Desktop Table */}
          <div className={styles.tableWrapper}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>序號</th>
                  <th>姓名</th>
                  <th>郵遞區號</th>
                  <th>縣市</th>
                  <th>區/鎮/鄉/市</th>
                  <th>里/村</th>
                  <th>地址</th>
                  <th>狀態</th>
                  {isRestrictedRole && <th>權限</th>}
                </tr>
              </thead>
              <tbody>
                {members.map((m) => (
                  <tr
                    key={m.id}
                    tabIndex={0}
                    role="link"
                    aria-label={`檢視 ${m.name} 詳細資料`}
                    onClick={() => router.push(`/members/${m.id}`)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        router.push(`/members/${m.id}`);
                      }
                    }}
                  >
                    <td className={styles.nowrapCell}>{m.serialNumber ?? '—'}</td>
                    <td className={styles.nowrapCell}>
                      <strong>{m.name}</strong>
                      {m.contactName && (
                        <div className={styles.contactHint}>
                          聯絡：{m.contactName}
                          {m.contactRelation ? `（${m.contactRelation}）` : ''}
                        </div>
                      )}
                    </td>
                    <td className={styles.nowrapCell}>{m.postalCode || '—'}</td>
                    <td className={styles.nowrapCell}>{m.city}</td>
                    <td className={styles.nowrapCell}>{m.district || '—'}</td>
                    <td className={styles.nowrapCell}>{m.village || '—'}</td>
                    <td>
                      {m.address}
                      {m.altAddress && (
                        <div className={styles.contactHint}>
                          {m.altAddressLabel || '備用地址'}：{m.altAddress}
                        </div>
                      )}
                    </td>
                    <td className={styles.nowrapCell}>
                      <span className={statusClass(m.surveyStatus)}>
                        {STATUS_LABELS[m.surveyStatus] || m.surveyStatus}
                      </span>
                    </td>
                    {isRestrictedRole && (
                      <td className={styles.nowrapCell}>
                        {m.canEdit ? (
                          <span className={styles.permEditable}>可編修</span>
                        ) : (
                          <span className={styles.permReadonly}>
                            <Lock size={12} aria-hidden="true" /> 僅檢視
                          </span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile Card List */}
          <div className={styles.cardList}>
            {members.map((m) => (
              <Link key={m.id} href={`/members/${m.id}`} className={styles.card}>
                <div className={styles.cardInfo}>
                  <span className={styles.cardName}>
                    {m.name}
                    {isRestrictedRole && !m.canEdit && (
                      <span className={styles.permReadonlyInline}>
                        <Lock size={12} aria-hidden="true" /> 僅檢視
                      </span>
                    )}
                  </span>
                  <span className={styles.cardAddress}>
                    {m.postalCode ? `${m.postalCode} ` : ''}{m.city}{m.district || ''}{m.village || ''} {m.address}
                    {m.altAddress && (
                      <> · {m.altAddressLabel || '備用地址'}：{m.altAddress}</>
                    )}
                    {m.contactName && (
                      <> · 聯絡人：{m.contactName}{m.contactRelation ? `（${m.contactRelation}）` : ''}</>
                    )}
                  </span>
                </div>
                <span className={statusClass(m.surveyStatus)}>
                  {STATUS_LABELS[m.surveyStatus] || m.surveyStatus}
                </span>
              </Link>
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <nav className={styles.pagination} aria-label="分頁導覽">
              <button
                className={page <= 1 ? styles.pageBtnDisabled : styles.pageBtn}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                aria-label="上一頁"
              >
                <ChevronLeft size={18} aria-hidden="true" />
              </button>
              <span className={styles.pageInfo} role="status" aria-live="polite">
                共 {total.toLocaleString()} 筆　{page} / {totalPages} 頁
              </span>
              <button
                className={page >= totalPages ? styles.pageBtnDisabled : styles.pageBtn}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                aria-label="下一頁"
              >
                <ChevronRight size={18} aria-hidden="true" />
              </button>
            </nav>
          )}
        </>
      )}

      {importOpen && (
        <ImportExcelModal
          onClose={() => setImportOpen(false)}
          onImported={() => {
            fetchMembers();
            fetchCities();
          }}
        />
      )}
    </div>
  );
}

export default function MembersPage() {
  return (
    <Suspense fallback={<div className={styles.page}><p className={styles.emptyState}>載入中...</p></div>}>
      <MembersPageContent />
    </Suspense>
  );
}
