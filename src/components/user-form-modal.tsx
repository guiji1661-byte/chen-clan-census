'use client';

import { useState, useEffect, useMemo } from 'react';
import { X } from 'lucide-react';
import {
  PERMISSION_DEFINITIONS,
  ROLE_DEFAULT_PERMISSIONS,
  PermissionKey,
  PermissionMap,
} from '@/lib/auth/permissions';
import styles from './user-form-modal.module.css';

const CITIES = [
  '基隆市', '台北市', '新北市', '桃園市', '新竹市', '新竹縣',
  '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣', '嘉義市',
  '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣',
  '台東縣', '澎湖縣', '金門縣', '連江縣',
];

const ROLES = [
  { value: 'VOLUNTEER', label: '普查人員' },
  { value: 'MANAGER', label: '普查總幹事' },
  { value: 'EDITOR', label: '編輯人員' },
  { value: 'CHAIRMAN', label: '董事長' },
  { value: 'ADMIN', label: '管理員' },
  { value: 'SUPER_ADMIN', label: '系統管理員' },
];

export interface ManagerOption {
  id: string;
  displayName: string;
  assignments: { city: string; district: string | null }[];
}

export interface UserFormData {
  id: string;
  username: string;
  displayName: string;
  role: string;
  status: string;
  managerId?: string | null;
  permissions?: Partial<PermissionMap> | null;
  effectivePermissions?: PermissionMap;
  manager?: ManagerOption | null;
  assignments: { city: string; district: string | null }[];
}

interface UserFormModalProps {
  user: UserFormData | null;
  managers: ManagerOption[];
  currentUserRole: string;
  currentUserId: string;
  callerPermissions?: PermissionMap;
  onClose: () => void;
  onSave: () => void;
}

export function UserFormModal({
  user,
  managers,
  currentUserRole,
  currentUserId,
  callerPermissions,
  onClose,
  onSave,
}: UserFormModalProps) {
  const isEdit = !!user;
  const isManagerCaller = currentUserRole === 'MANAGER';

  const [username, setUsername] = useState(user?.username || '');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [role, setRole] = useState(
    isManagerCaller ? 'VOLUNTEER' : (user?.role || 'VOLUNTEER')
  );
  const [managerId, setManagerId] = useState<string>(
    isManagerCaller
      ? currentUserId
      : (user?.managerId || '')
  );

  const [perms, setPerms] = useState<PermissionMap>(() => {
    if (user?.effectivePermissions) return { ...user.effectivePermissions };
    const initialRole = isManagerCaller ? 'VOLUNTEER' : (user?.role || 'VOLUNTEER');
    return { ...(ROLE_DEFAULT_PERMISSIONS[initialRole] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER) };
  });

  const [selectedCities, setSelectedCities] = useState<string[]>(() => {
    const initial = user?.assignments
      .filter((a) => !a.district)
      .map((a) => a.city) || [];
    return [...new Set(initial)];
  });

  const [districtAssignments, setDistrictAssignments] = useState<
    { city: string; district: string }[]
  >(() =>
    user?.assignments
      .filter((a) => !!a.district)
      .map((a) => ({ city: a.city, district: a.district! })) || []
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const selectedManager = useMemo(() => {
    if (role !== 'VOLUNTEER' || !managerId) return null;
    return managers.find((m) => m.id === managerId) || null;
  }, [role, managerId, managers]);

  const inheritedWholeCities = useMemo(() => {
    if (!selectedManager) return new Set<string>();
    return new Set(
      selectedManager.assignments.filter((a) => !a.district).map((a) => a.city)
    );
  }, [selectedManager]);

  const inheritedLabels = useMemo(() => {
    if (!selectedManager) return [];
    return selectedManager.assignments.map((a) =>
      a.district ? `${a.city}${a.district}` : a.city
    );
  }, [selectedManager]);

  const showCityCheckboxes = role === 'MANAGER' || role === 'VOLUNTEER';

  const handleRoleChange = (nextRole: string) => {
    setRole(nextRole);
    setPerms({ ...(ROLE_DEFAULT_PERMISSIONS[nextRole] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER) });
  };

  const isPermLocked = (key: PermissionKey) => {
    if (role === 'SUPER_ADMIN') return true;
    if (currentUserRole !== 'SUPER_ADMIN') {
      if (isManagerCaller && (key === 'manageVolunteers' || key === 'deleteMembers')) return true;
      if (callerPermissions && !callerPermissions[key]) return true;
    }
    return false;
  };

  const togglePerm = (key: PermissionKey) => {
    if (isPermLocked(key)) return;
    setPerms((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetPermsToRoleDefault = () => {
    setPerms({ ...(ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER) });
  };

  const toggleCity = (city: string) => {
    if (role === 'VOLUNTEER' && inheritedWholeCities.has(city)) return;
    setSelectedCities((prev) =>
      prev.includes(city) ? prev.filter((c) => c !== city) : [...prev, city]
    );
  };

  const selectAllExtraCities = () => {
    const editableCandidates = CITIES.filter(
      (c) => !(role === 'VOLUNTEER' && inheritedWholeCities.has(c))
    );
    setSelectedCities(editableCandidates);
  };

  const clearCities = () => {
    setSelectedCities([]);
  };

  const removeDistrictAssignment = (index: number) => {
    setDistrictAssignments((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async () => {
    setError('');

    if (!isEdit && !username.trim()) {
      setError('請輸入帳號');
      return;
    }
    if (!isEdit && !password) {
      setError('請輸入密碼');
      return;
    }
    if (!displayName.trim()) {
      setError('請輸入顯示名稱');
      return;
    }

    const extraCities =
      role === 'VOLUNTEER'
        ? selectedCities.filter((c) => !inheritedWholeCities.has(c))
        : selectedCities;

    const payloadAssignments = showCityCheckboxes
      ? [
          ...extraCities.map((city) => ({ city, district: null })),
          ...districtAssignments.map((a) => ({ city: a.city, district: a.district })),
        ]
      : [];

    setSaving(true);

    // 僅儲存與角色預設值不同的覆寫項目，避免未來調整角色預設時被舊值鎖死
    const roleDefaults = ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER;
    const permOverrides: Partial<PermissionMap> = {};
    for (const def of PERMISSION_DEFINITIONS) {
      if (perms[def.key] !== roleDefaults[def.key]) {
        permOverrides[def.key] = perms[def.key];
      }
    }
    const hasOverrides = Object.keys(permOverrides).length > 0;

    try {
      const payload = isEdit
        ? {
            displayName: displayName.trim(),
            ...(isManagerCaller ? {} : { role, managerId: role === 'VOLUNTEER' ? (managerId || null) : null }),
            assignments: payloadAssignments,
            permissions: role === 'SUPER_ADMIN' ? null : (hasOverrides ? permOverrides : null),
          }
        : {
            username: username.trim(),
            password,
            displayName: displayName.trim(),
            role: isManagerCaller ? 'VOLUNTEER' : role,
            managerId: role === 'VOLUNTEER' ? (isManagerCaller ? currentUserId : (managerId || null)) : null,
            assignments: payloadAssignments,
            permissions: role === 'SUPER_ADMIN' ? undefined : (hasOverrides ? permOverrides : undefined),
          };

      const res = await fetch(
        isEdit ? `/api/admin/users/${user.id}` : '/api/admin/users',
        {
          method: isEdit ? 'PATCH' : 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        }
      );

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || (isEdit ? '更新失敗' : '新增失敗'));
      }

      onSave();
    } catch (err) {
      setError(err instanceof Error ? err.message : '操作失敗');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={styles.overlay} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.modal} role="dialog" aria-modal="true" aria-labelledby="user-modal-title">
        <div className={styles.modalHeader}>
          <h2 id="user-modal-title" className={styles.modalTitle}>
            {isEdit
              ? (isManagerCaller ? '編輯普查人員' : '編輯使用者')
              : (isManagerCaller ? '新增普查人員' : '新增使用者')}
          </h2>
          <button className={styles.closeBtn} onClick={onClose} type="button" aria-label="關閉視窗">
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <div className={styles.modalBody}>
          <div className={styles.fieldGroup}>
            <div className={styles.field}>
              <label className={styles.fieldLabel}>
                帳號 <span className={styles.required}>*</span>
              </label>
              <input
                type="text"
                className={styles.fieldInput}
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={isEdit}
                placeholder="登入帳號（3-30 字元）"
                autoComplete="off"
              />
            </div>

            {!isEdit && (
              <div className={styles.field}>
                <label className={styles.fieldLabel}>
                  密碼 <span className={styles.required}>*</span>
                </label>
                <input
                  type="password"
                  className={styles.fieldInput}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="初始密碼（至少 6 碼）"
                  autoComplete="new-password"
                />
              </div>
            )}

            <div className={styles.field}>
              <label className={styles.fieldLabel}>
                顯示名稱 <span className={styles.required}>*</span>
              </label>
              <input
                type="text"
                className={styles.fieldInput}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="使用者姓名"
              />
            </div>

            {!isManagerCaller && (
              <div className={styles.field}>
                <label className={styles.fieldLabel}>角色</label>
                <select
                  className={styles.fieldSelect}
                  value={role}
                  onChange={(e) => handleRoleChange(e.target.value)}
                >
                  {ROLES.filter((r) => r.value !== 'SUPER_ADMIN' || currentUserRole === 'SUPER_ADMIN').map((r) => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
            )}

            {role === 'VOLUNTEER' && (
              <div className={styles.field}>
                <label className={styles.fieldLabel}>所屬普查總幹事</label>
                {isManagerCaller ? (
                  <div className={styles.readonlyBox}>
                    {selectedManager?.displayName || '您自己'}
                  </div>
                ) : (
                  <select
                    className={styles.fieldSelect}
                    value={managerId}
                    onChange={(e) => setManagerId(e.target.value)}
                  >
                    <option value="">不指定（僅使用下方勾選的縣市）</option>
                    {managers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.displayName}
                        {m.assignments.length > 0
                          ? `（${m.assignments.map((a) => a.district ? `${a.city}${a.district}` : a.city).join('、')}）`
                          : '（尚未勾選縣市）'}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {role === 'VOLUNTEER' && selectedManager && (
            <div className={styles.inheritedBox}>
              <div className={styles.inheritedTitle}>
                繼承自「{selectedManager.displayName}」的可編修縣市
              </div>
              {inheritedLabels.length > 0 ? (
                <div className={styles.areaRow}>
                  {inheritedLabels.map((label) => (
                    <span key={label} className={styles.inheritedTag}>
                      {label}
                    </span>
                  ))}
                </div>
              ) : (
                <p className={styles.helperText}>此總幹事尚未設定可編修縣市。</p>
              )}
            </div>
          )}

          {showCityCheckboxes && (
            <div className={styles.areaSection}>
              <div className={styles.areaHeader}>
                <div className={styles.areaSectionTitle}>
                  {role === 'MANAGER' ? '勾選可編修縣市' : '額外增加可編修縣市（選填）'}
                </div>
                <div className={styles.areaQuickActions}>
                  <button type="button" className={styles.quickBtn} onClick={selectAllExtraCities}>
                    全選
                  </button>
                  <button type="button" className={styles.quickBtn} onClick={clearCities}>
                    清除
                  </button>
                </div>
              </div>

              <p className={styles.helperText}>
                登入後仍可<strong>檢視</strong>全國名單，但僅能<strong>編修</strong>所負責的縣市（其他縣市為唯讀）。
              </p>

              <div className={styles.cityCheckGrid}>
                {CITIES.map((city) => {
                  const isInherited = role === 'VOLUNTEER' && inheritedWholeCities.has(city);
                  const isChecked = isInherited || selectedCities.includes(city);
                  return (
                    <label
                      key={city}
                      className={
                        isInherited
                          ? styles.cityCheckInherited
                          : isChecked
                            ? styles.cityCheckActive
                            : styles.cityCheck
                      }
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        disabled={isInherited}
                        onChange={() => toggleCity(city)}
                      />
                      <span>{city}</span>
                      {isInherited && <span className={styles.inheritedMini}>繼承</span>}
                    </label>
                  );
                })}
              </div>

              {districtAssignments.length > 0 && (
                <div className={styles.legacyBox}>
                  <div className={styles.helperText}>既有特定區劃權限：</div>
                  <div className={styles.areaRow}>
                    {districtAssignments.map((a, i) => (
                      <span key={`${a.city}-${a.district}`} className={styles.areaTag}>
                        {a.city}{a.district}
                        <button
                          type="button"
                          className={styles.removeAreaBtn}
                          onClick={() => removeDistrictAssignment(i)}
                          aria-label={`移除 ${a.city}${a.district}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 矩陣權限勾選 */}
          <div className={styles.areaSection}>
            <div className={styles.areaHeader}>
              <div className={styles.areaSectionTitle}>功能權限設定</div>
              {role !== 'SUPER_ADMIN' && (
                <button type="button" className={styles.quickBtn} onClick={resetPermsToRoleDefault}>
                  重設為角色預設
                </button>
              )}
            </div>
            <p className={styles.helperText}>
              {role === 'SUPER_ADMIN'
                ? '系統管理員預設擁有全部權限，無法關閉。'
                : isManagerCaller
                  ? '您可依需要勾選授予普查人員的操作權限（無法超過您自身的權限）。'
                  : '可針對此帳號微調個別功能權限，包含「管理員」角色亦可於此調整。'}
            </p>
            <div className={styles.permGrid}>
              {PERMISSION_DEFINITIONS.map((def) => {
                const locked = isPermLocked(def.key);
                const checked = role === 'SUPER_ADMIN' ? true : perms[def.key];
                return (
                  <label
                    key={def.key}
                    className={
                      locked
                        ? styles.permCheckLocked
                        : checked
                          ? styles.permCheckActive
                          : styles.permCheck
                    }
                    title={def.description}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={locked}
                      onChange={() => togglePerm(def.key)}
                    />
                    <span className={styles.permText}>
                      <strong>{def.label}</strong>
                      <small>{def.description}</small>
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {error && <p className={styles.errorMsg} role="alert">{error}</p>}
        </div>

        <div className={styles.modalFooter}>
          <button className={styles.cancelBtn} onClick={onClose} type="button">
            取消
          </button>
          <button
            className={styles.saveBtn}
            onClick={handleSubmit}
            disabled={saving}
            type="button"
          >
            {saving ? '儲存中...' : '儲存'}
          </button>
        </div>
      </div>
    </div>
  );
}
