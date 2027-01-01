export const PERMISSION_DEFINITIONS = [
  { key: 'viewAllMembers', label: '檢視全國', description: '可檢視全部縣市名單' },
  { key: 'editAssignedMembers', label: '編修負責區', description: '可編修與普查所負責縣市名單' },
  { key: 'createMembers', label: '新增宗親', description: '可在負責縣市內新增宗親資料' },
  { key: 'deleteMembers', label: '刪除宗親', description: '可永久刪除宗親紀錄' },
  { key: 'importExcel', label: '匯入 Excel', description: '可透過 Excel 批次匯入名單' },
  { key: 'exportExcel', label: '匯出 Excel', description: '可將名單匯出為 Excel 檔案' },
  { key: 'printMailing', label: '列印標籤', description: '可列印郵寄地址標籤與紙本訪查表' },
  { key: 'reviewSubmissions', label: '審核回報', description: '可審核宗親掃碼自主回報資料' },
  { key: 'manageVolunteers', label: '管理人員', description: '可增刪與編修轄下普查人員' },
] as const;

export type PermissionKey = (typeof PERMISSION_DEFINITIONS)[number]['key'];
export type PermissionMap = Record<PermissionKey, boolean>;
export type PermissionOverrides = Partial<PermissionMap>;

export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSION_DEFINITIONS.map((d) => d.key);

export const ROLE_DEFAULT_PERMISSIONS: Record<string, PermissionMap> = {
  SUPER_ADMIN: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: true,
    deleteMembers: true,
    importExcel: true,
    exportExcel: true,
    printMailing: true,
    reviewSubmissions: true,
    manageVolunteers: true,
  },
  ADMIN: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: true,
    deleteMembers: true,
    importExcel: true,
    exportExcel: true,
    printMailing: true,
    reviewSubmissions: true,
    manageVolunteers: true,
  },
  CHAIRMAN: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: false,
    deleteMembers: false,
    importExcel: false,
    exportExcel: true,
    printMailing: true,
    reviewSubmissions: true,
    manageVolunteers: false,
  },
  EDITOR: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: true,
    deleteMembers: true,
    importExcel: true,
    exportExcel: true,
    printMailing: true,
    reviewSubmissions: true,
    manageVolunteers: false,
  },
  MANAGER: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: true,
    deleteMembers: false,
    importExcel: true,
    exportExcel: true,
    printMailing: true,
    reviewSubmissions: true,
    manageVolunteers: true,
  },
  VOLUNTEER: {
    viewAllMembers: true,
    editAssignedMembers: true,
    createMembers: true,
    deleteMembers: false,
    importExcel: false,
    exportExcel: false,
    printMailing: false,
    reviewSubmissions: false,
    manageVolunteers: false,
  },
};

export function sanitizePermissionOverrides(input: unknown): PermissionOverrides | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const overrides: PermissionOverrides = {};
  const record = input as Record<string, unknown>;
  for (const key of ALL_PERMISSION_KEYS) {
    if (typeof record[key] === 'boolean') {
      overrides[key] = record[key] as boolean;
    }
  }
  return overrides;
}

export function getEffectivePermissions(user: {
  role: string;
  permissions?: unknown;
}): PermissionMap {
  if (user.role === 'SUPER_ADMIN') {
    return { ...ROLE_DEFAULT_PERMISSIONS.SUPER_ADMIN };
  }
  const base = ROLE_DEFAULT_PERMISSIONS[user.role] || ROLE_DEFAULT_PERMISSIONS.VOLUNTEER;
  const overrides = sanitizePermissionOverrides(user.permissions) || {};
  return {
    ...base,
    ...overrides,
  };
}

export function hasPermission(
  user: { role: string; permissions?: unknown },
  key: PermissionKey
): boolean {
  return getEffectivePermissions(user)[key] === true;
}
