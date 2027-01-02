// 本機練習沙盒（完全存於瀏覽器 localStorage，絕不寫入真實資料庫，每位普查員互不干擾）

import {
  DEMO_MEMBERS,
  DemoBoardMessage,
  DemoMember,
  getDemoBoardMessages,
} from '@/lib/demo-data';

const STORAGE_KEY = 'chen_clan_demo_sandbox_v1';
export const SANDBOX_EVENT = 'demo-sandbox-changed';

const NORTH_TO_SOUTH_ORDER: Record<string, number> = {
  基隆市: 1,
  台北市: 2,
  臺北市: 2,
  新北市: 3,
  桃園市: 4,
  新竹市: 5,
  新竹縣: 6,
  苗栗縣: 7,
  台中市: 8,
  臺中市: 8,
  彰化縣: 9,
  南投縣: 10,
  雲林縣: 11,
  嘉義市: 12,
  嘉義縣: 13,
  台南市: 14,
  臺南市: 14,
  高雄市: 15,
  屏東縣: 16,
  宜蘭縣: 17,
  花蓮縣: 18,
  台東縣: 19,
  臺東縣: 19,
  澎湖縣: 20,
  金門縣: 21,
  連江縣: 22,
};

const LEADER_KEYWORDS = [
  '董事長', '常務董事', '董事', '監事', '理事長', '管理長', '總幹事',
  '管理人', '里長', '主任委員', '主委', '議員', '縣長', '宗親會', '基金會', '祭祀公業',
  '幹部', '窗口',
];

const DEMO_ACTOR = { id: 'demo-visitor', displayName: '體驗訪客（練習）', role: 'VOLUNTEER' };

interface SandboxState {
  members: DemoMember[];
  boardMessages: DemoBoardMessage[];
  modified: boolean;
}

function createInitialState(): SandboxState {
  return {
    members: DEMO_MEMBERS.map((m) => ({ ...m })),
    boardMessages: getDemoBoardMessages({}).map((msg) => ({ ...msg })),
    modified: false,
  };
}

function readState(): SandboxState {
  if (typeof window === 'undefined') return createInitialState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<SandboxState>;
    if (!Array.isArray(parsed.members) || !Array.isArray(parsed.boardMessages)) {
      return createInitialState();
    }
    return {
      members: parsed.members,
      boardMessages: parsed.boardMessages,
      modified: Boolean(parsed.modified),
    };
  } catch {
    return createInitialState();
  }
}

function writeState(next: SandboxState) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  window.dispatchEvent(new CustomEvent(SANDBOX_EVENT));
}

export function resetSandbox() {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent(SANDBOX_EVENT));
}

export function isSandboxModified(): boolean {
  return readState().modified;
}

// ─── Members ─────────────────────────────────────────────

export function querySandboxMembers(params: {
  search?: string;
  city?: string;
  district?: string;
  village?: string;
  status?: string;
  special?: string;
  sort?: string;
  page?: number;
  limit?: number;
}) {
  const search = (params.search || '').trim().toLowerCase();
  const city = params.city || '';
  const district = (params.district || '').trim();
  const village = (params.village || '').trim();
  const status = params.status || '';
  const special = params.special || '';
  const sort = params.sort || 'default';
  const page = Math.max(1, params.page || 1);
  const limit = Math.min(2000, Math.max(1, params.limit || 20));

  let list = readState().members.map((m) => ({ ...m, canEdit: true }));

  if (search) {
    list = list.filter((m) =>
      [
        m.name,
        m.contactName,
        m.contactPhone,
        m.postalCode,
        m.city,
        m.district,
        m.village,
        m.address,
        m.altAddress,
        m.phone,
        m.note,
      ]
        .filter(Boolean)
        .some((field) => String(field).toLowerCase().includes(search))
    );
  }

  if (city) list = list.filter((m) => m.city === city);
  if (district) list = list.filter((m) => (m.district || '').includes(district));
  if (village) list = list.filter((m) => (m.village || '').includes(village));

  if (status) {
    if (status === 'VALID_MAILING') {
      list = list.filter((m) => m.surveyStatus !== 'NOT_FOUND' && m.surveyStatus !== 'DECEASED');
    } else {
      list = list.filter((m) => m.surveyStatus === status);
    }
  }

  if (special === 'leaders') {
    list = list.filter((m) =>
      LEADER_KEYWORDS.some((kw) => m.name.includes(kw) || m.fullAddress.includes(kw))
    );
  } else if (special === 'hasContact') {
    list = list.filter((m) => Boolean(m.contactName));
  } else if (special === 'hasAltAddr') {
    list = list.filter((m) => Boolean(m.altAddress));
  } else if (special === 'multiAddr') {
    const multiRe = /(號|樓|室).*(縣|市).*(區|鎮|鄉|市)/;
    list = list.filter(
      (m) => multiRe.test(m.fullAddress) || m.fullAddress.split('號').length >= 3
    );
  } else if (special === 'duplicates') {
    const counts = new Map<string, number>();
    for (const m of list) {
      const k = `${m.city}||${m.name}||${m.fullAddress}`;
      counts.set(k, (counts.get(k) || 0) + 1);
    }
    list = list.filter((m) => (counts.get(`${m.city}||${m.name}||${m.fullAddress}`) || 0) > 1);
  }

  const cmp = (a: string | null | undefined, b: string | null | undefined) =>
    (a || '').localeCompare(b || '', 'zh-Hant');

  if (sort === 'postal') {
    list.sort(
      (a, b) =>
        cmp(a.postalCode, b.postalCode) ||
        cmp(a.city, b.city) ||
        cmp(a.district, b.district) ||
        cmp(a.village, b.village) ||
        cmp(a.address, b.address)
    );
  } else if (sort === 'route') {
    list.sort(
      (a, b) =>
        cmp(a.city, b.city) ||
        cmp(a.district, b.district) ||
        cmp(a.village, b.village) ||
        cmp(a.address, b.address)
    );
  } else {
    list.sort(
      (a, b) =>
        cmp(a.city, b.city) ||
        cmp(a.district, b.district) ||
        a.serialNumber - b.serialNumber
    );
  }

  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const skip = (page - 1) * limit;
  return { members: list.slice(skip, skip + limit), total, page, totalPages };
}

export function getSandboxMemberById(id: string): (Omit<DemoMember, 'canEdit'> & { canEdit: boolean }) | null {
  const m = readState().members.find((item) => item.id === id);
  return m ? { ...m, canEdit: true } : null;
}

export function updateSandboxMember(
  id: string,
  patch: {
    name?: string;
    postalCode?: string | null;
    district?: string | null;
    village?: string | null;
    address?: string;
    altAddressLabel?: string | null;
    altAddress?: string | null;
    phone?: string | null;
    contactName?: string | null;
    contactRelation?: string | null;
    contactPhone?: string | null;
    note?: string | null;
    surveyStatus?: string;
    surveyNote?: string | null;
    statusChanged?: boolean;
  }
) {
  const state = readState();
  const idx = state.members.findIndex((m) => m.id === id);
  if (idx === -1) return null;

  const existing = state.members[idx];
  const nextPostal = patch.postalCode !== undefined ? (patch.postalCode?.trim() || '') : existing.postalCode;
  const nextDistrict = patch.district !== undefined ? (patch.district?.trim() || '') : existing.district;
  const nextVillage = patch.village !== undefined ? (patch.village?.trim() || '') : existing.village;
  const nextAddress = patch.address !== undefined ? patch.address.trim() : existing.address;
  const nextName = patch.name !== undefined ? patch.name.trim() : existing.name;

  const fullAddress = [nextPostal, existing.city, nextDistrict, nextVillage, nextAddress]
    .filter(Boolean)
    .join('');

  const nextStatus = patch.surveyStatus || existing.surveyStatus;
  const isResetPending = nextStatus === 'PENDING';
  const statusWasUpdated = Boolean(patch.statusChanged) || nextStatus !== existing.surveyStatus;

  const updated: DemoMember = {
    ...existing,
    name: nextName || existing.name,
    postalCode: nextPostal,
    district: nextDistrict,
    village: nextVillage,
    address: nextAddress || existing.address,
    fullAddress,
    altAddressLabel: patch.altAddressLabel !== undefined ? patch.altAddressLabel : existing.altAddressLabel,
    altAddress: patch.altAddress !== undefined ? patch.altAddress : existing.altAddress,
    phone: patch.phone !== undefined ? patch.phone : existing.phone,
    contactName: patch.contactName !== undefined ? patch.contactName : existing.contactName,
    contactRelation: patch.contactRelation !== undefined ? patch.contactRelation : existing.contactRelation,
    contactPhone: patch.contactPhone !== undefined ? patch.contactPhone : existing.contactPhone,
    note: patch.note !== undefined ? patch.note : existing.note,
    surveyStatus: nextStatus,
    surveyNote: patch.surveyNote !== undefined ? patch.surveyNote : existing.surveyNote,
    surveyedAt: statusWasUpdated
      ? isResetPending
        ? null
        : new Date().toISOString()
      : existing.surveyedAt,
    surveyedById: statusWasUpdated
      ? isResetPending
        ? null
        : DEMO_ACTOR.id
      : existing.surveyedById,
    surveyedBy: statusWasUpdated
      ? isResetPending
        ? null
        : { id: DEMO_ACTOR.id, displayName: DEMO_ACTOR.displayName }
      : existing.surveyedBy,
    version: existing.version + 1,
  };

  const nextMembers = state.members.with(idx, updated);
  writeState({ ...state, members: nextMembers, modified: true });
  return { ...updated, canEdit: true };
}

export function createSandboxMember(input: {
  name: string;
  postalCode?: string | null;
  city: string;
  district?: string | null;
  village?: string | null;
  address: string;
  altAddressLabel?: string | null;
  altAddress?: string | null;
  phone?: string | null;
  contactName?: string | null;
  contactRelation?: string | null;
  contactPhone?: string | null;
  note?: string | null;
}) {
  const state = readState();
  const maxSerial = state.members.reduce((max, m) => Math.max(max, m.serialNumber || 0), 0);
  const id = `demo-custom-${Date.now()}`;
  const postalCode = input.postalCode?.trim() || '';
  const city = input.city.trim();
  const district = input.district?.trim() || '';
  const village = input.village?.trim() || '';
  const address = input.address.trim();

  const created: DemoMember = {
    id,
    serialNumber: maxSerial + 1,
    name: input.name.trim(),
    postalCode,
    city,
    district,
    village,
    address,
    fullAddress: [postalCode, city, district, village, address].filter(Boolean).join(''),
    altAddressLabel: input.altAddressLabel?.trim() || null,
    altAddress: input.altAddress?.trim() || null,
    phone: input.phone?.trim() || null,
    contactName: input.contactName?.trim() || null,
    contactRelation: input.contactRelation?.trim() || null,
    contactPhone: input.contactPhone?.trim() || null,
    note: input.note?.trim() || '（本機練習新增）',
    reportCode: null,
    surveyStatus: 'NEW',
    surveyNote: '本機練習沙盒新增',
    surveyedAt: new Date().toISOString(),
    surveyedById: DEMO_ACTOR.id,
    surveyedBy: { id: DEMO_ACTOR.id, displayName: DEMO_ACTOR.displayName },
    version: 1,
    canEdit: false,
  };

  writeState({ ...state, members: [created, ...state.members], modified: true });
  return { ...created, canEdit: true };
}

export function deleteSandboxMember(id: string): boolean {
  const state = readState();
  const next = state.members.filter((m) => m.id !== id);
  if (next.length === state.members.length) return false;
  writeState({ ...state, members: next, modified: true });
  return true;
}

export function getSandboxCities() {
  const counts = new Map<string, number>();
  for (const m of readState().members) {
    counts.set(m.city, (counts.get(m.city) || 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([name, count]) => ({
      name,
      count,
      geoOrder: NORTH_TO_SOUTH_ORDER[name] ?? 99,
    }))
    .sort((a, b) => b.count - a.count);
}

export function getSandboxDashboard() {
  const members = readState().members;
  const byStatus: Record<string, number> = {};
  const cityMap = new Map<string, { total: number; surveyed: number }>();

  for (const m of members) {
    byStatus[m.surveyStatus] = (byStatus[m.surveyStatus] || 0) + 1;
    const entry = cityMap.get(m.city) || { total: 0, surveyed: 0 };
    entry.total += 1;
    if (m.surveyStatus !== 'PENDING') {
      entry.surveyed += 1;
    }
    cityMap.set(m.city, entry);
  }

  const totalMembers = members.length;
  const pending = byStatus['PENDING'] || 0;
  const surveyed = totalMembers - pending;
  const newCount = byStatus['NEW'] || 0;

  const recentActivity = members
    .filter((m) => m.surveyedAt)
    .toSorted(
      (a, b) =>
        new Date(b.surveyedAt!).getTime() - new Date(a.surveyedAt!).getTime()
    )
    .slice(0, 10)
    .map((m) => ({
      id: m.id,
      name: m.name,
      city: m.city,
      district: m.district,
      surveyStatus: m.surveyStatus,
      surveyedAt: m.surveyedAt!,
      surveyedBy: m.surveyedBy,
    }));

  const pendingSample = members
    .filter((m) => m.surveyStatus === 'PENDING')
    .slice(0, 5)
    .map((m) => ({
      id: m.id,
      name: m.name,
      city: m.city,
      district: m.district,
    }));

  return {
    totalMembers,
    surveyed,
    pending,
    newCount,
    byCity: Array.from(cityMap.entries()).map(([city, data]) => ({
      city,
      total: data.total,
      surveyed: data.surveyed,
    })),
    recentActivity,
    pendingSample,
  };
}

// ─── Board Messages ──────────────────────────────────────

export function getSandboxBoard(params: { category?: string; filter?: string }) {
  let list = readState().boardMessages.toSorted((a, b) => {
    if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  if (params.filter === 'TO_ME') {
    list = list.filter((m) => m.recipient?.id === DEMO_ACTOR.id);
  } else if (params.filter === 'UNRESOLVED') {
    list = list.filter((m) => !m.resolved);
  } else if (params.filter === 'SUPPORT' || params.filter === 'NOTICE') {
    list = list.filter((m) => m.category === params.filter);
  }

  return list;
}

export function addSandboxBoardMessage(input: {
  category: 'NOTICE' | 'SUPPORT' | 'QUESTION' | 'SHARE';
  content: string;
  recipient: { id: string; displayName: string; role: string; areaLabels?: string[] } | null;
  pinned?: boolean;
}) {
  const state = readState();
  const msg: DemoBoardMessage = {
    id: `demo-msg-local-${Date.now()}`,
    category: input.category,
    content: input.content.trim(),
    pinned: !input.recipient && Boolean(input.pinned),
    resolved: false,
    createdAt: new Date().toISOString(),
    author: { ...DEMO_ACTOR },
    recipient: input.recipient,
  };
  writeState({ ...state, boardMessages: [msg, ...state.boardMessages], modified: true });
  return msg;
}

export function updateSandboxBoardMessage(
  id: string,
  patch: { pinned?: boolean; resolved?: boolean }
) {
  const state = readState();
  const idx = state.boardMessages.findIndex((m) => m.id === id);
  if (idx === -1) return null;
  const next = state.boardMessages.with(idx, {
    ...state.boardMessages[idx],
    ...(patch.pinned !== undefined && { pinned: patch.pinned }),
    ...(patch.resolved !== undefined && { resolved: patch.resolved }),
  });
  writeState({ ...state, boardMessages: next, modified: true });
  return next[idx];
}

export function deleteSandboxBoardMessage(id: string) {
  const state = readState();
  const next = state.boardMessages.filter((m) => m.id !== id);
  if (next.length === state.boardMessages.length) return false;
  writeState({ ...state, boardMessages: next, modified: true });
  return true;
}
