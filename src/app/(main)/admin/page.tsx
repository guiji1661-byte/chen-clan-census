'use client';

import { useState, useEffect, useCallback } from 'react';
import { UserPlus, Pencil, KeyRound, UserX, UserCheck, X } from 'lucide-react';
import { UserFormModal, ManagerOption, UserFormData } from '@/components/user-form-modal';
import { ConfirmDialog } from '@/components/confirm-dialog';
import styles from './page.module.css';

const ROLE_LABELS: Record<string, string> = {
  ADMIN: '管理員',
  CHAIRMAN: '董事長',
  EDITOR: '編輯人員',
  MANAGER: '普查總幹事',
  VOLUNTEER: '普查人員',
};

interface UserData extends UserFormData {
  _count?: { volunteers: number };
}

interface CurrentUserInfo {
  id: string;
  role: string;
  displayName: string;
  assignments: { city: string; district: string | null }[];
}

interface PendingConfirm {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'default' | 'danger';
  onConfirm: () => Promise<void>;
}

function formatEditableAreas(user: UserData): string {
  if (user.role === 'ADMIN' || user.role === 'CHAIRMAN' || user.role === 'EDITOR') {
    return '全部縣市';
  }

  const fmt = (a: { city: string; district: string | null }) =>
    a.district ? `${a.city}${a.district}` : a.city;

  if (user.role === 'MANAGER') {
    return user.assignments.length > 0
      ? user.assignments.map(fmt).join('、')
      : '尚未設定';
  }

  const inherited = user.manager?.assignments?.map(fmt) || [];
  const inheritedSet = new Set(inherited);
  const extra = user.assignments.map(fmt).filter((label) => !inheritedSet.has(label));

  const parts: string[] = [];
  if (inherited.length > 0) parts.push(`${inherited.join('、')}（繼承）`);
  if (extra.length > 0) parts.push(`${extra.join('、')}（額外）`);
  return parts.length > 0 ? parts.join('、') : '尚未設定';
}

export default function AdminPage() {
  const [users, setUsers] = useState<UserData[]>([]);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserData | null>(null);
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirm | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchData = useCallback(async () => {
    try {
      const [meRes, usersRes] = await Promise.all([
        fetch('/api/me'),
        fetch('/api/admin/users'),
      ]);

      if (usersRes.status === 403) {
        window.location.href = '/';
        return;
      }

      if (meRes.ok) {
        const meData = await meRes.json();
        setCurrentUser(meData.user);
      }

      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(data.users || []);
        setManagers(data.managers || []);
      }
    } catch (err) {
      console.error('Failed to fetch users:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const isManagerView = currentUser?.role === 'MANAGER';

  const handleResetPassword = (user: UserData) => {
    setPendingConfirm({
      title: '重設使用者密碼',
      message: `確定要重設「${user.displayName}」的密碼嗎？重設後該使用者必須重新登入並修改密碼。`,
      confirmLabel: '確認重設',
      variant: 'default',
      onConfirm: async () => {
        setPendingConfirm(null);
        setNotice(null);
        try {
          const res = await fetch(`/api/admin/users/${user.id}/reset-password`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({}),
          });
          if (res.ok) {
            const data = await res.json();
            setNotice({
              type: 'success',
              text: `「${user.displayName}」密碼已重設為：${data.temporaryPassword}\n請通知使用者登入後立即修改密碼。`,
            });
          } else {
            const data = await res.json().catch(() => ({}));
            setNotice({ type: 'error', text: data.error || '重設密碼失敗' });
          }
        } catch {
          setNotice({ type: 'error', text: '重設密碼失敗' });
        }
      },
    });
  };

  const handleToggleStatus = (user: UserData) => {
    const newStatus = user.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    const action = newStatus === 'INACTIVE' ? '停用' : '啟用';
    setPendingConfirm({
      title: `${action}帳號`,
      message: `確定要${action}「${user.displayName}」（@${user.username}）嗎？`,
      confirmLabel: `確認${action}`,
      variant: newStatus === 'INACTIVE' ? 'danger' : 'default',
      onConfirm: async () => {
        setPendingConfirm(null);
        setNotice(null);
        try {
          const res = await fetch(`/api/admin/users/${user.id}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: newStatus }),
          });
          if (res.ok) {
            setNotice({ type: 'success', text: `已${action}「${user.displayName}」` });
            fetchData();
          } else {
            const data = await res.json().catch(() => ({}));
            setNotice({ type: 'error', text: data.error || `${action}失敗` });
          }
        } catch {
          setNotice({ type: 'error', text: `${action}失敗` });
        }
      },
    });
  };

  const handleEdit = (user: UserData) => {
    setEditingUser(user);
    setModalOpen(true);
  };

  const handleAdd = () => {
    setEditingUser(null);
    setModalOpen(true);
  };

  const handleModalClose = () => {
    setModalOpen(false);
    setEditingUser(null);
  };

  const handleModalSave = () => {
    setModalOpen(false);
    setEditingUser(null);
    setNotice({ type: 'success', text: '資料已儲存' });
    fetchData();
  };

  const roleBadgeClass = (role: string) => {
    const key = `role${role}` as keyof typeof styles;
    return styles[key] || styles.roleBadge;
  };

  if (loading) {
    return <div className={styles.page}><p>載入中...</p></div>;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>
        {isManagerView ? '普查人員管理' : '使用者管理'}
      </h1>

      {isManagerView && currentUser && (
        <div className={styles.scopeBanner}>
          <strong>您負責的可編修縣市：</strong>
          {currentUser.assignments.length > 0
            ? currentUser.assignments.map((a) => a.district ? `${a.city}${a.district}` : a.city).join('、')
            : '尚未設定（請聯繫系統管理員）'}
          <span className={styles.scopeNote}>
            （您新增的普查人員會自動繼承這些縣市，並可再額外增加其他縣市）
          </span>
        </div>
      )}

      {notice && (
        <div
          className={notice.type === 'success' ? styles.noticeSuccess : styles.noticeError}
          role={notice.type === 'error' ? 'alert' : 'status'}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className={styles.noticeCloseBtn}
            onClick={() => setNotice(null)}
            aria-label="關閉訊息"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className={styles.toolbar}>
        <span style={{ color: 'var(--color-text-secondary)', fontSize: 'calc(var(--font-size-base) * 0.9)' }}>
          共 {users.length} 位{isManagerView ? '普查人員' : '使用者'}
        </span>
        <button className={styles.addBtn} onClick={handleAdd} type="button">
          <UserPlus size={18} aria-hidden="true" />
          {isManagerView ? '新增普查人員' : '新增使用者'}
        </button>
      </div>

      {/* Desktop Table */}
      <div className={styles.tableWrapper}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>帳號</th>
              <th>名稱</th>
              <th>角色</th>
              {!isManagerView && <th>所屬總幹事</th>}
              <th>可編修縣市</th>
              <th>狀態</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id}>
                <td>{user.username}</td>
                <td><strong>{user.displayName}</strong></td>
                <td>
                  <span className={roleBadgeClass(user.role)}>
                    {ROLE_LABELS[user.role] || user.role}
                  </span>
                </td>
                {!isManagerView && (
                  <td>
                    {user.role === 'VOLUNTEER'
                      ? (user.manager?.displayName || '未指定')
                      : user.role === 'MANAGER' && user._count
                        ? `${user._count.volunteers} 位人員`
                        : '—'}
                  </td>
                )}
                <td>{formatEditableAreas(user)}</td>
                <td>
                  <span className={user.status === 'ACTIVE' ? styles.statusActive : styles.statusInactive}>
                    {user.status === 'ACTIVE' ? '啟用' : '停用'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 'var(--spacing-xs)' }}>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => handleEdit(user)}
                      title={`編輯 ${user.displayName}`}
                      aria-label={`編輯 ${user.displayName}`}
                    >
                      <Pencil size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtn}
                      onClick={() => handleResetPassword(user)}
                      title={`重設 ${user.displayName} 密碼`}
                      aria-label={`重設 ${user.displayName} 密碼`}
                    >
                      <KeyRound size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className={styles.actionBtnDanger}
                      onClick={() => handleToggleStatus(user)}
                      title={`${user.status === 'ACTIVE' ? '停用' : '啟用'} ${user.displayName}`}
                      aria-label={`${user.status === 'ACTIVE' ? '停用' : '啟用'} ${user.displayName}`}
                    >
                      {user.status === 'ACTIVE' ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List */}
      <div className={styles.cardList}>
        {users.map((user) => (
          <div key={user.id} className={styles.card}>
            <div className={styles.cardInfo}>
              <span className={styles.cardName}>{user.displayName}</span>
              <span className={styles.cardMeta}>
                @{user.username} ·{' '}
                <span className={roleBadgeClass(user.role)}>
                  {ROLE_LABELS[user.role] || user.role}
                </span>
                {' · '}
                <span className={user.status === 'ACTIVE' ? styles.statusActive : styles.statusInactive}>
                  {user.status === 'ACTIVE' ? '啟用' : '停用'}
                </span>
              </span>
              {!isManagerView && user.role === 'VOLUNTEER' && user.manager && (
                <span className={styles.cardMeta}>所屬總幹事：{user.manager.displayName}</span>
              )}
              <span className={styles.cardMeta}>
                可編修：{formatEditableAreas(user)}
              </span>
            </div>
            <div className={styles.cardActions}>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => handleEdit(user)}
                title={`編輯 ${user.displayName}`}
                aria-label={`編輯 ${user.displayName}`}
              >
                <Pencil size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.actionBtn}
                onClick={() => handleResetPassword(user)}
                title={`重設 ${user.displayName} 密碼`}
                aria-label={`重設 ${user.displayName} 密碼`}
              >
                <KeyRound size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className={styles.actionBtnDanger}
                onClick={() => handleToggleStatus(user)}
                title={`${user.status === 'ACTIVE' ? '停用' : '啟用'} ${user.displayName}`}
                aria-label={`${user.status === 'ACTIVE' ? '停用' : '啟用'} ${user.displayName}`}
              >
                {user.status === 'ACTIVE' ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
              </button>
            </div>
          </div>
        ))}
      </div>

      {users.length === 0 && (
        <p className={styles.emptyState}>
          {isManagerView ? '尚未新增任何普查人員，點擊上方按鈕開始建立' : '尚無使用者'}
        </p>
      )}

      {modalOpen && currentUser && (
        <UserFormModal
          user={editingUser}
          managers={managers}
          currentUserRole={currentUser.role}
          currentUserId={currentUser.id}
          onClose={handleModalClose}
          onSave={handleModalSave}
        />
      )}

      <ConfirmDialog
        open={!!pendingConfirm}
        title={pendingConfirm?.title || ''}
        message={pendingConfirm?.message || ''}
        confirmLabel={pendingConfirm?.confirmLabel || '確認'}
        cancelLabel="取消"
        variant={pendingConfirm?.variant || 'default'}
        onConfirm={() => pendingConfirm?.onConfirm()}
        onCancel={() => setPendingConfirm(null)}
      />
    </div>
  );
}
