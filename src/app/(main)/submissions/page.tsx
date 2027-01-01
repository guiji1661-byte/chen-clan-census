'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import QRCode from 'qrcode';
import { Check, X, QrCode, Copy, ExternalLink, Lock, Printer, GitMerge, AlertTriangle } from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import styles from './page.module.css';

const STATUS_LABELS: Record<string, string> = {
  PENDING: '待普查',
  CONFIRMED: '地址正確',
  UPDATED: '資料更新',
  NOT_FOUND: '查無此人',
  WRONG_ADDRESS: '地址有誤',
  MOVED: '已遷移',
  DECEASED: '已故',
  NEW: '新增宗親',
};

const TAB_LABELS = [
  { key: 'PENDING', label: '待審核' },
  { key: 'APPROVED', label: '已核准' },
  { key: 'REJECTED', label: '已退回' },
] as const;

type TabKey = (typeof TAB_LABELS)[number]['key'];

interface LinkedMember {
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

interface CandidateMember {
  id: string;
  serialNumber: number | null;
  name: string;
  city: string;
  district: string | null;
  village: string | null;
  fullAddress: string;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  surveyStatus: string;
  sameCity: boolean;
  canMerge: boolean;
}

interface SubmissionItem {
  id: string;
  memberId: string | null;
  reportCode: string | null;
  submittedName: string;
  city: string | null;
  district: string | null;
  newAddress: string | null;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  surveyStatus: string;
  note: string | null;
  status: string;
  reviewNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
  canReview: boolean;
  member: LinkedMember | null;
  candidates?: CandidateMember[];
  reviewedBy: { id: string; displayName: string } | null;
}

interface Counts {
  PENDING: number;
  APPROVED: number;
  REJECTED: number;
}

export default function SubmissionsPage() {
  const [tab, setTab] = useState<TabKey>('PENDING');
  const [items, setItems] = useState<SubmissionItem[]>([]);
  const [counts, setCounts] = useState<Counts>({ PENDING: 0, APPROVED: 0, REJECTED: 0 });
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [pendingAction, setPendingAction] = useState<{
    item: SubmissionItem;
    action: 'APPROVE' | 'REJECT';
    mergeCandidate?: CandidateMember;
  } | null>(null);

  // General event QR code modal
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [generalUrl, setGeneralUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const fetchSubmissions = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/submissions?status=${tab}`);
      if (res.status === 403) {
        window.location.href = '/';
        return;
      }
      if (res.ok) {
        const data = await res.json();
        setItems(data.submissions || []);
        if (data.counts) setCounts(data.counts);
      }
    } catch (err) {
      console.error('Failed to fetch submissions:', err);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    fetchSubmissions();
  }, [fetchSubmissions]);

  const openGeneralQr = async () => {
    const url = `${window.location.origin}/report`;
    setGeneralUrl(url);
    try {
      const dataUrl = await QRCode.toDataURL(url, { width: 320, margin: 2 });
      setQrDataUrl(dataUrl);
      setQrOpen(true);
    } catch {
      setNotice({ type: 'error', text: '產生 QR Code 失敗' });
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(generalUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice({ type: 'error', text: '無法自動複製，請手動選取網址' });
    }
  };

  const executeReview = async () => {
    if (!pendingAction) return;
    const { item, action, mergeCandidate } = pendingAction;
    setPendingAction(null);
    setBusyId(item.id);
    setNotice(null);

    try {
      const res = await fetch(`/api/submissions/${item.id}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action,
          ...(mergeCandidate ? { mergeMemberId: mergeCandidate.id } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '審核失敗');
      }

      setNotice({
        type: 'success',
        text:
          action === 'APPROVE'
            ? data.mode === 'CREATE_NEW'
              ? `已核准並新增宗親「${item.submittedName}」`
              : data.mode === 'MERGE_EXISTING'
                ? `已合併更新至原名冊「${mergeCandidate?.name || item.submittedName}」`
                : `已核准並更新「${item.member?.name || item.submittedName}」資料`
            : `已退回「${item.submittedName}」的回報`,
      });
      fetchSubmissions();
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : '審核失敗',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className={styles.page}>
      <div className={styles.header}>
        <div>
          <h1 className={styles.title}>自主回報審核</h1>
          <p className={styles.subtitle}>
            宗親掃描 QR Code 或填寫公開回報表單後，會先暫存在此待確認後再寫入正式名冊。
          </p>
        </div>
        <div className={styles.headerActions}>
          <button type="button" className={styles.qrBtn} onClick={openGeneralQr}>
            <QrCode size={18} aria-hidden="true" />
            活動通用 QR Code
          </button>
          <a href="/report" target="_blank" rel="noopener noreferrer" className={styles.linkBtn}>
            <ExternalLink size={16} aria-hidden="true" />
            預覽回報頁
          </a>
        </div>
      </div>

      {notice && (
        <div
          className={notice.type === 'success' ? styles.noticeSuccess : styles.noticeError}
          role={notice.type === 'error' ? 'alert' : 'status'}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className={styles.noticeClose}
            onClick={() => setNotice(null)}
            aria-label="關閉訊息"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className={styles.tabs} role="tablist" aria-label="審核狀態篩選">
        {TAB_LABELS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            className={tab === t.key ? styles.tabActive : styles.tab}
            onClick={() => setTab(t.key)}
          >
            {t.label}
            <span className={styles.tabCount}>{counts[t.key]}</span>
          </button>
        ))}
      </div>

      {loading ? (
        <p className={styles.emptyState}>載入中...</p>
      ) : items.length === 0 ? (
        <div className={styles.emptyState}>
          目前沒有{TAB_LABELS.find((t) => t.key === tab)?.label}的回報資料。
        </div>
      ) : (
        <div className={styles.list}>
          {items.map((item) => (
            <article key={item.id} className={styles.card}>
              <div className={styles.cardTop}>
                <div className={styles.cardTitleGroup}>
                  <span className={item.member ? styles.matchBadge : styles.unmatchedBadge}>
                    {item.member ? '已配對原名冊' : '未配對／新填寫'}
                  </span>
                  <strong className={styles.cardName}>
                    {item.member ? item.member.name : item.submittedName}
                  </strong>
                  <span className={styles.statusTag}>
                    {STATUS_LABELS[item.surveyStatus] || item.surveyStatus}
                  </span>
                </div>
                <span className={styles.timestamp}>
                  {new Date(item.createdAt).toLocaleString('zh-TW')}
                </span>
              </div>

              <div className={styles.compareGrid}>
                {item.member && (
                  <div className={styles.compareCol}>
                    <div className={styles.colTitle}>原名冊資料</div>
                    <div className={styles.kvRow}>
                      <span>地區/地址：</span>
                      <span>{item.member.fullAddress}</span>
                    </div>
                    <div className={styles.kvRow}>
                      <span>電話：</span>
                      <span>{item.member.phone || '—'}</span>
                    </div>
                    <div className={styles.kvRow}>
                      <span>二代聯絡人：</span>
                      <span>
                        {item.member.contactName
                          ? `${item.member.contactName}${item.member.contactRelation ? `（${item.member.contactRelation}）` : ''} ${item.member.contactPhone || ''}`
                          : '—'}
                      </span>
                    </div>
                    {item.member.altAddress && (
                      <div className={styles.kvRow}>
                        <span>{item.member.altAddressLabel || '備用地址'}：</span>
                        <span>{item.member.altAddress}</span>
                      </div>
                    )}
                    <div className={styles.linkRow}>
                      <Link href={`/members/${item.member.id}`} className={styles.memberLink}>
                        查看宗親詳細資料 →
                      </Link>
                    </div>
                  </div>
                )}

                <div className={styles.compareColHighlight}>
                  <div className={styles.colTitle}>宗親回報內容</div>
                  {(item.city || item.district || item.newAddress) && (
                    <div className={styles.kvRow}>
                      <span>新/修正地址：</span>
                      <span>
                        {item.city || ''}{item.district || ''}{item.newAddress || '（未填寫）'}
                      </span>
                    </div>
                  )}
                  {item.phone && (
                    <div className={styles.kvRow}>
                      <span>電話：</span>
                      <strong>{item.phone}</strong>
                    </div>
                  )}
                  {(item.contactName || item.contactPhone) && (
                    <div className={styles.kvRow}>
                      <span>二代聯絡人：</span>
                      <strong>
                        {item.contactName || '—'}
                        {item.contactRelation ? `（${item.contactRelation}）` : ''}
                        {item.contactPhone ? ` ${item.contactPhone}` : ''}
                      </strong>
                    </div>
                  )}
                  {item.altAddress && (
                    <div className={styles.kvRow}>
                      <span>{item.altAddressLabel || '備用地址'}：</span>
                      <strong>{item.altAddress}</strong>
                    </div>
                  )}
                  {item.note && (
                    <div className={styles.kvRow}>
                      <span>備註：</span>
                      <span>{item.note}</span>
                    </div>
                  )}
                </div>
              </div>

              {tab === 'PENDING' && !item.member && item.candidates && item.candidates.length > 0 && (
                <div className={styles.candidateBox}>
                  <div className={styles.candidateHeader}>
                    <AlertTriangle size={16} aria-hidden="true" />
                    <span>
                      偵測到名冊中有 <strong>{item.candidates.length}</strong> 筆同名／相同聯絡人紀錄，避免重複建檔請核對：
                    </span>
                  </div>
                  <div className={styles.candidateList}>
                    {item.candidates.map((cand) => (
                      <div key={cand.id} className={styles.candidateRow}>
                        <div className={styles.candidateInfo}>
                          <div className={styles.candidateTitle}>
                            {cand.serialNumber != null && (
                              <span className={styles.serialPill}>#{cand.serialNumber}</span>
                            )}
                            <strong>{cand.name}</strong>
                            {cand.sameCity && (
                              <span className={styles.sameCityBadge}>同縣市</span>
                            )}
                            <span className={styles.statusTag}>
                              {STATUS_LABELS[cand.surveyStatus] || cand.surveyStatus}
                            </span>
                          </div>
                          <div className={styles.candidateMeta}>
                            {cand.fullAddress}
                            {cand.phone ? ` · 電話：${cand.phone}` : ''}
                            {cand.contactName ? ` · 聯絡人：${cand.contactName}` : ''}
                          </div>
                          <Link href={`/members/${cand.id}`} className={styles.memberLink}>
                            查看此筆原資料 →
                          </Link>
                        </div>
                        {cand.canMerge ? (
                          <button
                            type="button"
                            className={styles.mergeBtn}
                            disabled={busyId === item.id}
                            onClick={() =>
                              setPendingAction({
                                item,
                                action: 'APPROVE',
                                mergeCandidate: cand,
                              })
                            }
                          >
                            <GitMerge size={16} aria-hidden="true" />
                            合併更新至此筆
                          </button>
                        ) : (
                          <span className={styles.readonlyNote}>
                            <Lock size={14} aria-hidden="true" /> 非負責區
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {tab === 'PENDING' ? (
                <div className={styles.cardFooter}>
                  {item.canReview ? (
                    <>
                      <button
                        type="button"
                        className={styles.approveBtn}
                        disabled={busyId === item.id}
                        onClick={() => setPendingAction({ item, action: 'APPROVE' })}
                      >
                        <Check size={18} aria-hidden="true" />
                        {item.member ? '核准並更新名冊' : '仍新增為新宗親'}
                      </button>
                      <button
                        type="button"
                        className={styles.rejectBtn}
                        disabled={busyId === item.id}
                        onClick={() => setPendingAction({ item, action: 'REJECT' })}
                      >
                        <X size={18} aria-hidden="true" />
                        退回
                      </button>
                    </>
                  ) : (
                    <span className={styles.readonlyNote}>
                      <Lock size={14} aria-hidden="true" /> 非您負責縣市，僅供檢視
                    </span>
                  )}
                </div>
              ) : (
                <div className={styles.cardFooter}>
                  <span className={styles.reviewedMeta}>
                    審核人員：{item.reviewedBy?.displayName || '—'}
                    {item.reviewedAt ? ` · ${new Date(item.reviewedAt).toLocaleString('zh-TW')}` : ''}
                  </span>
                  {item.member && (
                    <Link href={`/members/${item.member.id}`} className={styles.memberLink}>
                      查看對應宗親資料 →
                    </Link>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}

      {qrOpen && (
        <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && setQrOpen(false)}>
          <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="general-qr-title">
            <div className={styles.modalHeader}>
              <h2 id="general-qr-title" className={styles.modalTitle}>活動現場通用回報 QR Code</h2>
              <button type="button" className={styles.closeBtn} onClick={() => setQrOpen(false)} aria-label="關閉">
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <div className={styles.modalBody}>
              <p className={styles.qrDesc}>
                可貼在祭祖現場簽到桌、轉傳 LINE 宗親群組，或放進公告中，讓宗親直接掃碼補填電話與聯絡人。
              </p>
              {qrDataUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img src={qrDataUrl} alt="通用回報 QR Code" className={styles.qrImg} />
              )}
              <div className={styles.urlBox}>
                <span>{generalUrl}</span>
                <button type="button" className={styles.copyBtn} onClick={handleCopy}>
                  <Copy size={16} aria-hidden="true" />
                  {copied ? '已複製' : '複製'}
                </button>
              </div>
              <button type="button" className={styles.printQrBtn} onClick={() => window.print()}>
                <Printer size={18} aria-hidden="true" />
                列印此 QR Code
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!pendingAction}
        title={
          pendingAction?.action === 'APPROVE'
            ? pendingAction.mergeCandidate
              ? '確認合併更新至原名冊？'
              : '確認核准回報？'
            : '確認退回回報？'
        }
        message={
          pendingAction?.action === 'APPROVE'
            ? pendingAction.mergeCandidate
              ? `將把「${pendingAction.item.submittedName}」回報的有填寫欄位，合併更新至原名冊「${pendingAction.mergeCandidate.name}」（${pendingAction.mergeCandidate.fullAddress}），並不會建立重複資料。`
              : pendingAction.item.member
                ? `將以宗親回報內容更新「${pendingAction.item.member.name}」的名冊資料，並記錄此次普查審核。`
                : `將依據回報內容新增「${pendingAction.item.submittedName}」至正式名冊。`
            : `確定要退回「${pendingAction?.item.submittedName}」的回報資料嗎？`
        }
        confirmLabel={
          pendingAction?.action === 'APPROVE'
            ? pendingAction.mergeCandidate
              ? '確認合併更新'
              : '確認核准'
            : '確認退回'
        }
        cancelLabel="取消"
        variant={pendingAction?.action === 'REJECT' ? 'danger' : 'default'}
        onConfirm={executeReview}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
}
