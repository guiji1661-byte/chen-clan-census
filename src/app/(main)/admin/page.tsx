'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  UserPlus,
  Pencil,
  KeyRound,
  UserX,
  UserCheck,
  Trash2,
  ShieldCheck,
  Settings2,
  Users,
  RotateCcw,
  X,
} from 'lucide-react';
import { UserFormModal, ManagerOption, UserFormData } from '@/components/user-form-modal';
import { AdminSystemPanel } from '@/components/admin-system-panel';
import { ConfirmDialog } from '@/components/confirm-dialog';
import {
  PERMISSION_DEFINITIONS,
  ROLE_DEFAULT_PERMISSIONS,
  PermissionKey,
  PermissionMap,
} from '@/lib/auth/permissions';
import styles from './page.module.css';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: '系統管理員',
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
  permissions?: PermissionMap;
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
  if (
    user.role === 'SUPER_ADMIN' ||
    user.role === 'ADMIN' ||
    user.role === 'CHAIRMAN' ||
    user.role === 'EDITOR'
  ) {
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

function AdminPageContent() {
  const searchParams = useSearchParams();
  const initialTab = searchParams.get('tab');
  const [activeTab, setActiveTab] = useState<'accounts' | 'matrix' | 'system'>(
    initialTab === 'matrix' || initialTab === 'system' ? initialTab : 'accounts'
  );
  const [users, setUsers] = useState<UserData[]>([]);
  const [managers, setManagers] = useState<ManagerOption[]>([]);
  const [currentUser, setCurrentUser] = useState<CurrentUserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [savingCell, setSavingCell] = useState<string | null>(null);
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
  const isSuperAdmin = currentUser?.role === 'SUPER_ADMIN';

  // 若非系統管理員誤帶 ?tab=system，退回帳號分頁
  useEffect(() => {
    if (currentUser && currentUser.role !== 'SUPER_ADMIN' && activeTab === 'system') {
      setActiveTab('accounts');
    }
  }, [currentUser, activeTab]);

  const getEffective = (user: UserData): PermissionMap => {
    if (user.effectivePermissions) return user.effectivePermissions;
    return ROLE_DEFAULT_PERMISSIONS[user.role] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER;
  };

  const isMatrixCellLocked = (user: UserData, key: PermissionKey): boolean => {
    if (user.role === 'SUPER_ADMIN') return true;
    if (currentUser?.role !== 'SUPER_ADMIN') {
      if (isManagerView && (key === 'manageVolunteers' || key === 'deleteMembers')) return true;
      if (currentUser?.permissions && !currentUser.permissions[key]) return true;
    }
    return false;
  };

  const handleTogglePermission = async (user: UserData, key: PermissionKey) => {
    if (isMatrixCellLocked(user, key)) return;
    const cellId = `${user.id}:${key}`;
    const prevEffective = getEffective(user);
    const nextValue = !prevEffective[key];
    const nextEffective = { ...prevEffective, [key]: nextValue };

    setSavingCell(cellId);
    setNotice(null);
    // Optimistic update
    setUsers((prev) =>
      prev.map((u) => (u.id === user.id ? { ...u, effectivePermissions: nextEffective } : u))
    );

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: { [key]: nextValue } }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '更新權限失敗');

      if (data.user) {
        setUsers((prev) =>
          prev.map((u) => (u.id === user.id ? { ...u, ...data.user } : u))
        );
      }
      const label = PERMISSION_DEFINITIONS.find((d) => d.key === key)?.label || key;
      setNotice({
        type: 'success',
        text: `已${nextValue ? '開啟' : '關閉'}「${user.displayName}」的「${label}」權限`,
      });
    } catch (err) {
      // Rollback
      setUsers((prev) =>
        prev.map((u) => (u.id === user.id ? { ...u, effectivePermissions: prevEffective } : u))
      );
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : '更新權限失敗',
      });
    } finally {
      setSavingCell(null);
    }
  };

  const handleResetRowPermissions = async (user: UserData) => {
    if (user.role === 'SUPER_ADMIN') return;
    setNotice(null);
    const defaults = ROLE_DEFAULT_PERMISSIONS[user.role] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER;
    const payloadPermissions =
      currentUser?.role === 'SUPER_ADMIN'
        ? null
        : Object.fromEntries(
            PERMISSION_DEFINITIONS.filter((d) => !isMatrixCellLocked(user, d.key)).map((d) => [
              d.key,
              defaults[d.key],
            ])
          );

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions: payloadPermissions }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || '重設權限失敗');
      if (data.user) {
        setUsers((prev) => prev.map((u) => (u.id === user.id ? { ...u, ...data.user } : u)));
      }
      setNotice({ type: 'success', text: `已將「${user.displayName}」重設為角色預設權限` });
    } catch (err) {
      setNotice({ type: 'error', text: err instanceof Error ? err.message : '重設權限失敗' });
    }
  };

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

  const handleDeleteUser = (user: UserData) => {
    setPendingConfirm({
      title: '永久刪除帳號',
      message: `確定要永久刪除「${user.displayName}」（@${user.username}）嗎？\n此操作無法復原（該人員先前的普查紀錄會保留）。`,
      confirmLabel: '確認刪除',
      variant: 'danger',
      onConfirm: async () => {
        setPendingConfirm(null);
        setNotice(null);
        try {
          const res = await fetch(`/api/admin/users/${user.id}`, {
            method: 'DELETE',
          });
          if (res.ok) {
            setNotice({ type: 'success', text: `已刪除帳號「${user.displayName}」` });
            fetchData();
          } else {
            const data = await res.json().catch(() => ({}));
            setNotice({ type: 'error', text: data.error || '刪除失敗' });
          }
        } catch {
          setNotice({ type: 'error', text: '刪除失敗' });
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

  const canManageTargetUser = (user: UserData) => {
    if (!currentUser) return false;
    if (currentUser.role === 'SUPER_ADMIN') return true;
    if (user.role === 'SUPER_ADMIN') return false;
    if (currentUser.role === 'ADMIN') return true;
    if (currentUser.role === 'MANAGER') {
      return user.role === 'VOLUNTEER' && user.managerId === currentUser.id;
    }
    return false;
  };

  const canDeleteUser = (user: UserData) => {
    if (!currentUser || user.id === currentUser.id) return false;
    return canManageTargetUser(user);
  };

  if (loading) {
    return <div className={styles.page}><p>載入中...</p></div>;
  }

  return (
    <div className={styles.page}>
      <h1 className={styles.pageTitle}>
        {isManagerView ? '普查人員與權限管理' : '使用者與權限管理'}
      </h1>

      {isManagerView && currentUser && (
        <div className={styles.scopeBanner}>
          <strong>您負責的可編修縣市：</strong>
          {currentUser.assignments.length > 0
            ? currentUser.assignments.map((a) => a.district ? `${a.city}${a.district}` : a.city).join('、')
            : '尚未設定（請聯繫系統管理員）'}
          <span className={styles.scopeNote}>
            （您可新增、編修、刪除轄下普查人員，並於「權限矩陣」勾選開放功能）
          </span>
        </div>
      )}

      <div className={styles.tabs} role="tablist" aria-label="管理檢視切換">
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'accounts'}
          className={activeTab === 'accounts' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('accounts')}
        >
          <Users size={18} aria-hidden="true" />
          帳號與區域
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'matrix'}
          className={activeTab === 'matrix' ? styles.tabActive : styles.tab}
          onClick={() => setActiveTab('matrix')}
        >
          <ShieldCheck size={18} aria-hidden="true" />
          權限矩陣
        </button>
        {isSuperAdmin && (
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'system'}
            className={activeTab === 'system' ? styles.tabActive : styles.tab}
            onClick={() => setActiveTab('system')}
          >
            <Settings2 size={18} aria-hidden="true" />
            系統與版本
          </button>
        )}
      </div>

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

      {activeTab !== 'system' && (
        <div className={styles.toolbar}>
          <span className={styles.countText}>
            共 {users.length} 位{isManagerView ? '普查人員' : '使用者'}
            {activeTab === 'matrix' && ' · 點擊勾選框即刻儲存'}
          </span>
          <button className={styles.addBtn} onClick={handleAdd} type="button">
            <UserPlus size={18} aria-hidden="true" />
            {isManagerView ? '新增普查人員' : '新增使用者'}
          </button>
        </div>
      )}

      {activeTab === 'system' && isSuperAdmin ? (
        <AdminSystemPanel onNotice={setNotice} />
      ) : activeTab === 'accounts' ? (
        <>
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
                      <div className={styles.actionsRow}>
                        {canManageTargetUser(user) ? (
                          <>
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
                            {canDeleteUser(user) && (
                              <button
                                type="button"
                                className={styles.actionBtnDanger}
                                onClick={() => handleDeleteUser(user)}
                                title={`刪除 ${user.displayName}`}
                                aria-label={`刪除 ${user.displayName}`}
                              >
                                <Trash2 size={16} aria-hidden="true" />
                              </button>
                            )}
                          </>
                        ) : (
                          <span className={styles.matrixLockedHint}>受保護</span>
                        )}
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
                  {canManageTargetUser(user) ? (
                    <>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => handleEdit(user)}
                        aria-label={`編輯 ${user.displayName}`}
                      >
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.actionBtn}
                        onClick={() => handleResetPassword(user)}
                        aria-label={`重設 ${user.displayName} 密碼`}
                      >
                        <KeyRound size={16} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className={styles.actionBtnDanger}
                        onClick={() => handleToggleStatus(user)}
                        aria-label={`${user.status === 'ACTIVE' ? '停用' : '啟用'} ${user.displayName}`}
                      >
                        {user.status === 'ACTIVE' ? <UserX size={16} aria-hidden="true" /> : <UserCheck size={16} aria-hidden="true" />}
                      </button>
                      {canDeleteUser(user) && (
                        <button
                          type="button"
                          className={styles.actionBtnDanger}
                          onClick={() => handleDeleteUser(user)}
                          aria-label={`刪除 ${user.displayName}`}
                        >
                          <Trash2 size={16} aria-hidden="true" />
                        </button>
                      )}
                    </>
                  ) : (
                    <span className={styles.matrixLockedHint}>受保護</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div className={styles.matrixWrapper}>
          <table className={styles.matrixTable}>
            <thead>
              <tr>
                <th className={styles.stickyCol}>使用者</th>
                {PERMISSION_DEFINITIONS.map((def) => (
                  <th key={def.key} title={def.description} className={styles.matrixHeaderCell}>
                    {def.label}
                  </th>
                ))}
                <th className={styles.matrixHeaderCell}>重設</th>
              </tr>
            </thead>
            <tbody>
              {users.map((user) => {
                const eff = getEffective(user);
                return (
                  <tr key={user.id}>
                    <td className={styles.stickyCol}>
                      <div className={styles.matrixUser}>
                        <strong>{user.displayName}</strong>
                        <span className={styles.matrixUserMeta}>
                          @{user.username} ·{' '}
                          <span className={roleBadgeClass(user.role)}>
                            {ROLE_LABELS[user.role] || user.role}
                          </span>
                        </span>
                      </div>
                    </td>
                    {PERMISSION_DEFINITIONS.map((def) => {
                      const locked = isMatrixCellLocked(user, def.key);
                      const checked = user.role === 'SUPER_ADMIN' ? true : eff[def.key];
                      const busy = savingCell === `${user.id}:${def.key}`;
                      return (
                        <td key={def.key} className={styles.matrixCell}>
                          <input
                            type="checkbox"
                            className={styles.matrixCheckbox}
                            checked={checked}
                            disabled={locked || busy}
                            onChange={() => handleTogglePermission(user, def.key)}
                            aria-label={`${user.displayName} - ${def.label}`}
                            title={locked ? '系統鎖定或超出您自身權限' : def.description}
                          />
                        </td>
                      );
                    })}
                    <td className={styles.matrixCell}>
                      {user.role !== 'SUPER_ADMIN' ? (
                        <button
                          type="button"
                          className={styles.resetRowBtn}
                          onClick={() => handleResetRowPermissions(user)}
                          title="重設為角色預設權限"
                          aria-label={`重設 ${user.displayName} 為預設權限`}
                        >
                          <RotateCcw size={15} aria-hidden="true" />
                        </button>
                      ) : (
                        <span className={styles.matrixLockedHint}>固定</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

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
          callerPermissions={currentUser.permissions}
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

export default function AdminPage() {
  return (
    <Suspense fallback={<div className={styles.page}><p>載入中...</p></div>}>
      <AdminPageContent />
    </Suspense>
  );
}
