'use client';

import { useState, useEffect, useCallback } from 'react';
import {
  MessageSquarePlus,
  Pin,
  CheckCircle2,
  Trash2,
  Send,
  RotateCcw,
  Lock,
  Globe,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { getDemoBoardRecipients } from '@/lib/demo-data';
import {
  SANDBOX_EVENT,
  addSandboxBoardMessage,
  deleteSandboxBoardMessage,
  getSandboxBoard,
  updateSandboxBoardMessage,
} from '@/lib/demo-sandbox';
import styles from './message-board.module.css';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '系統管理員',
  ADMIN: '管理員',
  CHAIRMAN: '董事長',
  EDITOR: '編輯人員',
  MANAGER: '普查總幹事',
  VOLUNTEER: '普查人員',
};

const CATEGORIES = [
  { key: 'SHARE', label: '一般留言', badgeClass: 'catSHARE' },
  { key: 'SUPPORT', label: '需要支援', badgeClass: 'catSUPPORT' },
  { key: 'NOTICE', label: '交辦／公告', badgeClass: 'catNOTICE' },
  { key: 'QUESTION', label: '問題討論', badgeClass: 'catQUESTION' },
] as const;

type CategoryKey = (typeof CATEGORIES)[number]['key'];

const FILTERS = [
  { key: 'ALL', label: '全部' },
  { key: 'TO_ME', label: '給我的' },
  { key: 'SUPPORT', label: '需要支援' },
  { key: 'NOTICE', label: '交辦／公告' },
  { key: 'UNRESOLVED', label: '待處理' },
] as const;

type FilterKey = (typeof FILTERS)[number]['key'];

interface UserBrief {
  id: string;
  displayName: string;
  role: string;
  areaLabels?: string[];
}

function formatRoleWithAreas(u: UserBrief): string {
  const roleLabel = ROLE_LABELS[u.role] || u.role;
  if (u.areaLabels && u.areaLabels.length > 0) {
    return `${roleLabel} · ${u.areaLabels.join('、')}`;
  }
  return roleLabel;
}

interface BoardMessageItem {
  id: string;
  category: CategoryKey;
  content: string;
  pinned: boolean;
  resolved: boolean;
  createdAt: string;
  author: UserBrief;
  recipient: UserBrief | null;
}

interface MessageBoardProps {
  currentUserId: string;
  currentUserRole: string;
  isReadOnly?: boolean;
  isSandbox?: boolean;
}

function formatTimeAgo(iso: string): string {
  const date = new Date(iso);
  const diff = Date.now() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛才';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  return date.toLocaleDateString('zh-TW', {
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MessageBoard({
  currentUserId,
  currentUserRole,
  isReadOnly = false,
  isSandbox = false,
}: MessageBoardProps) {
  const [messages, setMessages] = useState<BoardMessageItem[]>([]);
  const [recipients, setRecipients] = useState<UserBrief[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<FilterKey>('ALL');

  const [category, setCategory] = useState<CategoryKey>('SHARE');
  const [recipientId, setRecipientId] = useState<string>('');
  const [content, setContent] = useState('');
  const [pinned, setPinned] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<BoardMessageItem | null>(null);

  const canPin = isSandbox || ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER'].includes(currentUserRole);
  const canModerateResolve = isSandbox || ['SUPER_ADMIN', 'ADMIN', 'CHAIRMAN', 'EDITOR', 'MANAGER'].includes(currentUserRole);
  const isAnyAdmin = isSandbox || currentUserRole === 'SUPER_ADMIN' || currentUserRole === 'ADMIN';

  useEffect(() => {
    if (isSandbox) {
      setRecipients(getDemoBoardRecipients());
      return;
    }
    if (isReadOnly) return;
    fetch('/api/board/recipients')
      .then((r) => (r.ok ? r.json() : { recipients: [] }))
      .then((data: { recipients?: UserBrief[] }) => setRecipients(data.recipients || []))
      .catch(() => {});
  }, [isReadOnly, isSandbox]);

  const fetchMessages = useCallback(async () => {
    setLoading(true);
    if (isSandbox) {
      setMessages(getSandboxBoard({ filter }));
      setLoading(false);
      return;
    }
    try {
      const params = new URLSearchParams();
      if (filter === 'TO_ME') params.set('filter', 'toMe');
      if (filter === 'SUPPORT' || filter === 'NOTICE') params.set('category', filter);
      if (filter === 'UNRESOLVED') params.set('filter', 'unresolved');

      const res = await fetch(`/api/board${params.toString() ? `?${params.toString()}` : ''}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(data.messages || []);
      }
    } catch (err) {
      console.error('Failed to load board messages:', err);
    } finally {
      setLoading(false);
    }
  }, [filter, isSandbox]);

  useEffect(() => {
    fetchMessages();
  }, [fetchMessages]);

  useEffect(() => {
    if (!isSandbox) return;
    const sync = () => setMessages(getSandboxBoard({ filter }));
    window.addEventListener(SANDBOX_EVENT, sync);
    return () => window.removeEventListener(SANDBOX_EVENT, sync);
  }, [isSandbox, filter]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (!content.trim()) {
      setFeedback({ type: 'error', text: '請輸入留言內容' });
      return;
    }

    if (isSandbox) {
      const targetUser = recipientId
        ? recipients.find((u) => u.id === recipientId) || null
        : null;
      addSandboxBoardMessage({
        category,
        recipient: targetUser,
        content: content.trim(),
        pinned: !recipientId && canPin ? pinned : false,
      });
      setContent('');
      setPinned(false);
      setFeedback({
        type: 'success',
        text: recipientId ? '已送出指定留言（本機練習）' : '已張貼公開留言（本機練習）',
      });
      setTimeout(() => setFeedback(null), 2500);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/board', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          recipientId: recipientId || null,
          content: content.trim(),
          pinned: !recipientId && canPin ? pinned : false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '送出失敗');

      setContent('');
      setPinned(false);
      setFeedback({
        type: 'success',
        text: recipientId ? '已送出指定留言' : '已張貼公開留言',
      });
      setTimeout(() => setFeedback(null), 2500);
      fetchMessages();
    } catch (err) {
      setFeedback({ type: 'error', text: err instanceof Error ? err.message : '送出失敗' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTogglePin = async (msg: BoardMessageItem) => {
    if (isSandbox) {
      updateSandboxBoardMessage(msg.id, { pinned: !msg.pinned });
      return;
    }
    try {
      const res = await fetch(`/api/board/${msg.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pinned: !msg.pinned }),
      });
      if (res.ok) fetchMessages();
    } catch {
      setFeedback({ type: 'error', text: '更新置頂狀態失敗' });
    }
  };

  const handleToggleResolve = async (msg: BoardMessageItem) => {
    if (isSandbox) {
      updateSandboxBoardMessage(msg.id, { resolved: !msg.resolved });
      return;
    }
    try {
      const res = await fetch(`/api/board/${msg.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resolved: !msg.resolved }),
      });
      if (res.ok) fetchMessages();
    } catch {
      setFeedback({ type: 'error', text: '更新處理狀態失敗' });
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    setPendingDelete(null);
    if (isSandbox) {
      deleteSandboxBoardMessage(target.id);
      return;
    }
    try {
      const res = await fetch(`/api/board/${target.id}`, { method: 'DELETE' });
      if (res.ok) {
        fetchMessages();
      } else {
        const data = await res.json().catch(() => ({}));
        setFeedback({ type: 'error', text: data.error || '刪除失敗' });
      }
    } catch {
      setFeedback({ type: 'error', text: '刪除失敗' });
    }
  };

  const getCatMeta = (key: string) =>
    CATEGORIES.find((c) => c.key === key) || CATEGORIES[0];

  return (
    <div className={styles.board}>
      {!isReadOnly && (
      <form onSubmit={handleSubmit} className={styles.composer}>
        <div className={styles.composerTop}>
          <span className={styles.composerLabel}>
            <MessageSquarePlus size={18} aria-hidden="true" />
            新增留言
          </span>
          <div className={styles.catChips} role="radiogroup" aria-label="留言分類">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                role="radio"
                aria-checked={category === c.key}
                className={category === c.key ? styles.catChipActive : styles.catChip}
                onClick={() => setCategory(c.key)}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div className={styles.targetRow}>
          <label className={styles.targetLabel} htmlFor="board-recipient">
            {recipientId ? <Lock size={15} aria-hidden="true" /> : <Globe size={15} aria-hidden="true" />}
            留言對象：
          </label>
          <select
            id="board-recipient"
            className={styles.targetSelect}
            value={recipientId}
            onChange={(e) => {
              setRecipientId(e.target.value);
              if (e.target.value) setPinned(false);
            }}
          >
            <option value="">公開（所有登入人員皆可見）</option>
            {recipients.map((u) => (
              <option key={u.id} value={u.id}>
                指定給：{u.displayName}（{formatRoleWithAreas(u)}）
              </option>
            ))}
          </select>
          {recipientId && (
            <span className={styles.privateHint}>僅本人、指定對象與管理員可見</span>
          )}
        </div>

        <textarea
          className={styles.textarea}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          maxLength={500}
          placeholder="交辦事項、需要支援、查訪遇到的問題或聯絡進度都可以寫在這裡..."
          aria-label="留言內容"
        />

        <div className={styles.composerFooter}>
          <div className={styles.composerLeft}>
            {canPin && !recipientId && (
              <label className={styles.pinCheck}>
                <input
                  type="checkbox"
                  checked={pinned}
                  onChange={(e) => setPinned(e.target.checked)}
                />
                <Pin size={15} aria-hidden="true" />
                置頂公告
              </label>
            )}
            <span className={styles.charCount}>{content.length}/500</span>
          </div>
          <button type="submit" className={styles.submitBtn} disabled={submitting}>
            <Send size={16} aria-hidden="true" />
            {submitting ? '張貼中...' : recipientId ? '送出指定留言' : '張貼公開留言'}
          </button>
        </div>

        {feedback && (
          <p
            className={feedback.type === 'error' ? styles.errMsg : styles.okMsg}
            role={feedback.type === 'error' ? 'alert' : 'status'}
          >
            {feedback.text}
          </p>
        )}
      </form>
      )}

      <div className={styles.filterRow} role="tablist" aria-label="留言篩選">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            role="tab"
            aria-selected={filter === f.key}
            className={filter === f.key ? styles.filterTabActive : styles.filterTab}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {loading ? (
        <p className={styles.emptyText}>載入留言中...</p>
      ) : messages.length === 0 ? (
        <p className={styles.emptyText}>目前白板尚無留言，有事項要交待或需要支援歡迎隨時張貼！</p>
      ) : (
        <div className={styles.list}>
          {messages.map((msg) => {
            const cat = getCatMeta(msg.category);
            const isAuthor = msg.author.id === currentUserId;
            const isRecipient = msg.recipient?.id === currentUserId;
            const canResolve = isAuthor || isRecipient || canModerateResolve;
            const canDelete = isAuthor || isAnyAdmin;

            return (
              <article
                key={msg.id}
                className={`${styles.msgCard} ${msg.pinned ? styles.msgPinned : ''} ${msg.recipient ? styles.msgPrivate : ''} ${msg.resolved ? styles.msgResolved : ''}`}
              >
                <div className={styles.msgHeader}>
                  <div className={styles.msgMeta}>
                    {msg.pinned && (
                      <span className={styles.pinBadge}>
                        <Pin size={12} aria-hidden="true" /> 置頂
                      </span>
                    )}
                    {msg.recipient ? (
                      <span className={styles.privateBadge}>
                        <Lock size={12} aria-hidden="true" />
                        指定給 {msg.recipient.displayName}
                      </span>
                    ) : (
                      <span className={styles.publicBadge}>
                        <Globe size={12} aria-hidden="true" /> 公開
                      </span>
                    )}
                    <span className={styles[cat.badgeClass]}>{cat.label}</span>
                    {msg.resolved && (
                      <span className={styles.resolvedBadge}>
                        <CheckCircle2 size={12} aria-hidden="true" /> 已處理
                      </span>
                    )}
                    <strong className={styles.authorName}>{msg.author.displayName}</strong>
                    <span className={styles.authorRole}>
                      {formatRoleWithAreas(msg.author)}
                    </span>
                  </div>
                  <span className={styles.timestamp}>{formatTimeAgo(msg.createdAt)}</span>
                </div>

                <p className={styles.msgContent}>{msg.content}</p>

                {!isReadOnly && (canPin && !msg.recipient || canResolve || canDelete) && (
                <div className={styles.msgActions}>
                  {canPin && !msg.recipient && (
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => handleTogglePin(msg)}
                    >
                      <Pin size={14} aria-hidden="true" />
                      {msg.pinned ? '取消置頂' : '置頂'}
                    </button>
                  )}
                  {canResolve && (
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => handleToggleResolve(msg)}
                    >
                      {msg.resolved ? (
                        <>
                          <RotateCcw size={14} aria-hidden="true" />
                          恢復待處理
                        </>
                      ) : (
                        <>
                          <CheckCircle2 size={14} aria-hidden="true" />
                          標記已處理
                        </>
                      )}
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      className={styles.actionBtnDanger}
                      onClick={() => setPendingDelete(msg)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      刪除
                    </button>
                  )}
                </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={!!pendingDelete}
        title="刪除此則留言？"
        message={`確定要刪除「${pendingDelete?.author.displayName || ''}」的留言嗎？`}
        confirmLabel="確認刪除"
        cancelLabel="取消"
        variant="danger"
        onConfirm={handleConfirmDelete}
        onCancel={() => setPendingDelete(null)}
      />
    </div>
  );
}
