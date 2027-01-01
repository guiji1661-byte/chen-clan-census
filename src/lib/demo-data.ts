// 完全獨立的模擬體驗資料（100% 虛構，絕不讀取真實宗親名冊、真實留言或真實人員資料）

export interface DemoMember {
  id: string;
  serialNumber: number;
  name: string;
  postalCode: string;
  city: string;
  district: string;
  village: string;
  address: string;
  fullAddress: string;
  altAddressLabel: string | null;
  altAddress: string | null;
  phone: string | null;
  contactName: string | null;
  contactRelation: string | null;
  contactPhone: string | null;
  note: string | null;
  reportCode: string | null;
  surveyStatus: string;
  surveyNote: string | null;
  surveyedAt: string | null;
  surveyedById: string | null;
  surveyedBy: { id: string; displayName: string } | null;
  version: number;
  canEdit: false;
}

export function isDemoUser(user: { username?: string | null } | null | undefined): boolean {
  return user?.username === 'demo';
}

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

const DEMO_SURVEYOR = { id: 'demo-staff-1', displayName: '示範普查員甲' };
const DEMO_MANAGER = { id: 'demo-staff-2', displayName: '示範總幹事' };

const hoursAgoIso = (hours: number) =>
  new Date(Date.now() - hours * 3600 * 1000).toISOString();

const RAW_DEMO_MEMBERS: Array<
  Omit<DemoMember, 'fullAddress' | 'reportCode' | 'version' | 'canEdit'>
> = [
  {
    id: 'demo-001',
    serialNumber: 1,
    name: '陳大明',
    postalCode: '726',
    city: '台南市',
    district: '學甲區',
    village: '示範里',
    address: '示範路一段10號',
    altAddressLabel: '通訊地址',
    altAddress: '701台南市東區範例街22巷5號',
    phone: '0900-000-001',
    contactName: '陳俊傑',
    contactRelation: '長子',
    contactPhone: '0900-100-001',
    note: '（體驗模擬資料）',
    surveyStatus: 'CONFIRMED',
    surveyNote: '電話已核對正確（模擬）',
    surveyedAt: hoursAgoIso(2),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-002',
    serialNumber: 2,
    name: '陳志遠',
    postalCode: '726',
    city: '台南市',
    district: '學甲區',
    village: '示範里',
    address: '示範路一段12號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）無電話，需實地或寄信訪查',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-003',
    serialNumber: 3,
    name: '陳美玲',
    postalCode: '726',
    city: '台南市',
    district: '學甲區',
    village: '範例里',
    address: '體驗大道88號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-003',
    contactName: '陳雅琪',
    contactRelation: '長女',
    contactPhone: '0900-100-003',
    note: '（體驗模擬資料）白天聯絡女兒為主',
    surveyStatus: 'UPDATED',
    surveyNote: '已補填二代聯絡人（模擬）',
    surveyedAt: hoursAgoIso(5),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-004',
    serialNumber: 4,
    name: '陳德發（示範幹部）',
    postalCode: '726',
    city: '台南市',
    district: '學甲區',
    village: '範例里',
    address: '宗祠模擬街1號',
    altAddressLabel: null,
    altAddress: null,
    phone: '06-000-0004',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）示範核心幹部／窗口篩選項目',
    surveyStatus: 'CONFIRMED',
    surveyNote: '窗口確認無誤（模擬）',
    surveyedAt: hoursAgoIso(18),
    surveyedById: DEMO_MANAGER.id,
    surveyedBy: DEMO_MANAGER,
  },
  {
    id: 'demo-005',
    serialNumber: 5,
    name: '陳建國',
    postalCode: '724',
    city: '台南市',
    district: '七股區',
    village: '模擬村',
    address: '海風體驗路35號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-006',
    serialNumber: 6,
    name: '陳淑芬',
    postalCode: '724',
    city: '台南市',
    district: '七股區',
    village: '模擬村',
    address: '海風體驗路38號 另台南市佳里區範例街9號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）示範「疑似雙地址」篩選效果',
    surveyStatus: 'WRONG_ADDRESS',
    surveyNote: '原資料含兩組地址，待分拆（模擬）',
    surveyedAt: hoursAgoIso(26),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-007',
    serialNumber: 7,
    name: '陳宗翰',
    postalCode: '722',
    city: '台南市',
    district: '佳里區',
    village: '測試里',
    address: '和平模擬路102號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-007',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-008',
    serialNumber: 8,
    name: '陳雅婷',
    postalCode: '722',
    city: '台南市',
    district: '佳里區',
    village: '測試里',
    address: '和平模擬路102號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-008',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'NEW',
    surveyNote: '模擬新登錄宗親',
    surveyedAt: hoursAgoIso(3),
    surveyedById: DEMO_MANAGER.id,
    surveyedBy: DEMO_MANAGER,
  },
  {
    id: 'demo-009',
    serialNumber: 9,
    name: '陳文龍',
    postalCode: '802',
    city: '高雄市',
    district: '苓雅區',
    village: '示範里',
    address: '港灣範例路66號3樓',
    altAddressLabel: '現居地址',
    altAddress: '813高雄市左營區測試街18號',
    phone: '0900-000-009',
    contactName: '陳思妤',
    contactRelation: '配偶',
    contactPhone: '0900-100-009',
    note: '（體驗模擬資料）',
    surveyStatus: 'CONFIRMED',
    surveyNote: '已確認遷入現址（模擬）',
    surveyedAt: hoursAgoIso(10),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-010',
    serialNumber: 10,
    name: '陳家豪',
    postalCode: '802',
    city: '高雄市',
    district: '苓雅區',
    village: '示範里',
    address: '港灣範例路70號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'MOVED',
    surveyNote: '據鄰居告知已搬家（模擬）',
    surveyedAt: hoursAgoIso(40),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-011',
    serialNumber: 11,
    name: '陳麗華',
    postalCode: '807',
    city: '高雄市',
    district: '三民區',
    village: '範例里',
    address: '博愛體驗街15巷8號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-011',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-012',
    serialNumber: 12,
    name: '陳明哲',
    postalCode: '807',
    city: '高雄市',
    district: '三民區',
    village: '範例里',
    address: '博愛體驗街15巷9號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: '陳柏宇',
    contactRelation: '長子',
    contactPhone: '0900-100-012',
    note: '（體驗模擬資料）長輩已逝，由長子聯繫',
    surveyStatus: 'DECEASED',
    surveyNote: '由長子協助代收通知（模擬）',
    surveyedAt: hoursAgoIso(52),
    surveyedById: DEMO_MANAGER.id,
    surveyedBy: DEMO_MANAGER,
  },
  {
    id: 'demo-013',
    serialNumber: 13,
    name: '陳秀蘭',
    postalCode: '220',
    city: '新北市',
    district: '板橋區',
    village: '模擬里',
    address: '文化示範路120號5樓',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-013',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'CONFIRMED',
    surveyNote: '聯繫完成（模擬）',
    surveyedAt: hoursAgoIso(14),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-014',
    serialNumber: 14,
    name: '陳俊宏',
    postalCode: '235',
    city: '新北市',
    district: '中和區',
    village: '測試里',
    address: '中山範例街42號2樓',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-015',
    serialNumber: 15,
    name: '陳重複範例',
    postalCode: '106',
    city: '台北市',
    district: '大安區',
    village: '示範里',
    address: '建國模擬路50號6樓',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）示範完全重複筆數篩選',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-016',
    serialNumber: 16,
    name: '陳重複範例',
    postalCode: '106',
    city: '台北市',
    district: '大安區',
    village: '示範里',
    address: '建國模擬路50號6樓',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）與上一筆相同，列印時可自動排除重複',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-017',
    serialNumber: 17,
    name: '陳怡君',
    postalCode: '407',
    city: '台中市',
    district: '西屯區',
    village: '範例里',
    address: '台灣體驗大道三段99號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-017',
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'UPDATED',
    surveyNote: '已更新電話（模擬）',
    surveyedAt: hoursAgoIso(8),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
  {
    id: 'demo-018',
    serialNumber: 18,
    name: '陳承恩',
    postalCode: '500',
    city: '彰化縣',
    district: '彰化市',
    village: '模擬里',
    address: '和平範例路12號',
    altAddressLabel: null,
    altAddress: null,
    phone: null,
    contactName: null,
    contactRelation: null,
    contactPhone: null,
    note: '（體驗模擬資料）',
    surveyStatus: 'NOT_FOUND',
    surveyNote: '查無此人（模擬）',
    surveyedAt: hoursAgoIso(70),
    surveyedById: DEMO_MANAGER.id,
    surveyedBy: DEMO_MANAGER,
  },
  {
    id: 'demo-019',
    serialNumber: 19,
    name: '陳冠宇',
    postalCode: '950',
    city: '台東縣',
    district: '台東市',
    village: '示範里',
    address: '中華體驗路208號',
    altAddressLabel: null,
    altAddress: null,
    phone: '0900-000-019',
    contactName: '陳詩涵',
    contactRelation: '女兒',
    contactPhone: '0900-100-019',
    note: '（體驗模擬資料）',
    surveyStatus: 'PENDING',
    surveyNote: null,
    surveyedAt: null,
    surveyedById: null,
    surveyedBy: null,
  },
  {
    id: 'demo-020',
    serialNumber: 20,
    name: '陳佩珊',
    postalCode: '900',
    city: '屏東縣',
    district: '屏東市',
    village: '測試里',
    address: '民生模擬街77號',
    altAddressLabel: '二代地址',
    altAddress: '802高雄市苓雅區示範巷3號',
    phone: null,
    contactName: '陳家安',
    contactRelation: '次子',
    contactPhone: '0900-100-020',
    note: '（體驗模擬資料）',
    surveyStatus: 'CONFIRMED',
    surveyNote: '已由次子確認無誤（模擬）',
    surveyedAt: hoursAgoIso(32),
    surveyedById: DEMO_SURVEYOR.id,
    surveyedBy: DEMO_SURVEYOR,
  },
];

export const DEMO_MEMBERS: DemoMember[] = RAW_DEMO_MEMBERS.map((m) => ({
  ...m,
  fullAddress: [m.postalCode, m.city, m.district, m.village, m.address]
    .filter(Boolean)
    .join(''),
  reportCode: null,
  version: 1,
  canEdit: false,
}));

const LEADER_KEYWORDS = [
  '董事長', '常務董事', '董事', '監事', '理事長', '管理長', '總幹事',
  '管理人', '里長', '主任委員', '主委', '議員', '縣長', '宗親會', '基金會', '祭祀公業',
  '幹部', '窗口',
];

export function queryDemoMembers(params: {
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

  let list = [...DEMO_MEMBERS];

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
  const members = list.slice(skip, skip + limit);

  return { members, total, page, totalPages };
}

export function getDemoMemberById(id: string): DemoMember | null {
  return DEMO_MEMBERS.find((m) => m.id === id) || null;
}

export function getDemoCities() {
  const counts = new Map<string, number>();
  for (const m of DEMO_MEMBERS) {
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

export function getDemoDashboardData() {
  const byStatus: Record<string, number> = {};
  const cityMap = new Map<string, { total: number; surveyed: number }>();

  for (const m of DEMO_MEMBERS) {
    byStatus[m.surveyStatus] = (byStatus[m.surveyStatus] || 0) + 1;
    const entry = cityMap.get(m.city) || { total: 0, surveyed: 0 };
    entry.total += 1;
    if (m.surveyStatus !== 'PENDING') {
      entry.surveyed += 1;
    }
    cityMap.set(m.city, entry);
  }

  const totalMembers = DEMO_MEMBERS.length;
  const pending = byStatus['PENDING'] || 0;
  const surveyed = totalMembers - pending;
  const newCount = byStatus['NEW'] || 0;

  const recentActivity = DEMO_MEMBERS.filter((m) => m.surveyedAt)
    .sort(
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
      surveyedAt: new Date(m.surveyedAt!),
      surveyedBy: m.surveyedBy,
    }));

  return {
    totalMembers,
    byStatus,
    surveyed,
    pending,
    newCount,
    byCity: Array.from(cityMap.entries()).map(([city, data]) => ({
      city,
      total: data.total,
      surveyed: data.surveyed,
    })),
    recentActivity,
  };
}

export interface DemoBoardMessage {
  id: string;
  category: 'NOTICE' | 'SUPPORT' | 'QUESTION' | 'SHARE';
  content: string;
  pinned: boolean;
  resolved: boolean;
  createdAt: string;
  author: { id: string; displayName: string; role: string; areaLabels?: string[] };
  recipient: { id: string; displayName: string; role: string; areaLabels?: string[] } | null;
}

const DEMO_BOARD_MESSAGES: DemoBoardMessage[] = [
  {
    id: 'demo-msg-1',
    category: 'NOTICE',
    content:
      '【示範公告】目前為體驗模式，所有宗親名單、統計圖表與留言內容均為模擬假資料，不會顯示任何真實宗親個資。',
    pinned: true,
    resolved: false,
    createdAt: hoursAgoIso(1),
    author: { id: 'demo-admin', displayName: '示範系統管理員', role: 'SUPER_ADMIN' },
    recipient: null,
  },
  {
    id: 'demo-msg-2',
    category: 'SUPPORT',
    content: '（模擬留言）台南市學甲區示範里第 1–5 筆預計本週寄發通知，請總幹事協助複核標籤規格。',
    pinned: false,
    resolved: false,
    createdAt: hoursAgoIso(6),
    author: { id: 'demo-staff-1', displayName: '示範普查員甲', role: 'VOLUNTEER', areaLabels: ['台南市', '嘉義縣'] },
    recipient: null,
  },
  {
    id: 'demo-msg-3',
    category: 'QUESTION',
    content: '（模擬留言）若原登記長輩已逝、由二代聯絡人接手，記得將聯絡人姓名與關係填於明細頁「二代聯絡人」欄位。',
    pinned: false,
    resolved: true,
    createdAt: hoursAgoIso(24),
    author: { id: 'demo-staff-2', displayName: '示範總幹事', role: 'MANAGER', areaLabels: ['台南市', '高雄市'] },
    recipient: null,
  },
];

export function getDemoBoardMessages(params: { category?: string; filter?: string }) {
  let list = [...DEMO_BOARD_MESSAGES];
  if (params.filter === 'toMe') {
    return [];
  }
  if (params.filter === 'unresolved') {
    list = list.filter((m) => !m.resolved);
  }
  if (params.category && ['NOTICE', 'SUPPORT', 'QUESTION', 'SHARE'].includes(params.category)) {
    list = list.filter((m) => m.category === params.category);
  }
  return list;
}

export function getDemoBoardRecipients() {
  return [
    { id: 'demo-admin', displayName: '示範系統管理員', role: 'SUPER_ADMIN', areaLabels: [] as string[] },
    { id: 'demo-staff-2', displayName: '示範總幹事', role: 'MANAGER', areaLabels: ['台南市', '高雄市'] },
    { id: 'demo-staff-1', displayName: '示範普查員甲', role: 'VOLUNTEER', areaLabels: ['台南市', '嘉義縣'] },
  ];
}

export function getDemoStaffRoster() {
  return {
    managers: [
      {
        id: 'demo-staff-2',
        displayName: '示範總幹事甲',
        surveyed: 3,
        volunteerCount: 2,
        areas: [
          { city: '台南市', district: null, label: '台南市', source: 'direct' as const },
        ],
      },
      {
        id: 'demo-staff-4',
        displayName: '示範總幹事乙',
        surveyed: 2,
        volunteerCount: 1,
        areas: [
          { city: '高雄市', district: null, label: '高雄市', source: 'direct' as const },
        ],
      },
    ],
    volunteers: [
      {
        id: 'demo-staff-1',
        displayName: '示範普查員甲',
        managerId: 'demo-staff-2',
        managerName: '示範總幹事甲',
        surveyed: 4,
        areas: [
          { city: '台南市', district: null, label: '台南市', source: 'inherited' as const },
          { city: '嘉義縣', district: null, label: '嘉義縣', source: 'extra' as const },
        ],
      },
      {
        id: 'demo-staff-3',
        displayName: '示範普查員乙',
        managerId: 'demo-staff-2',
        managerName: '示範總幹事甲',
        surveyed: 2,
        areas: [
          { city: '台南市', district: null, label: '台南市', source: 'inherited' as const },
          { city: '新北市', district: null, label: '新北市', source: 'extra' as const },
        ],
      },
      {
        id: 'demo-staff-5',
        displayName: '示範普查員丙',
        managerId: 'demo-staff-4',
        managerName: '示範總幹事乙',
        surveyed: 1,
        areas: [
          { city: '高雄市', district: null, label: '高雄市', source: 'inherited' as const },
          { city: '屏東縣', district: null, label: '屏東縣', source: 'extra' as const },
        ],
      },
      {
        id: 'demo-staff-6',
        displayName: '示範普查員丁',
        managerId: null,
        managerName: null,
        surveyed: 0,
        areas: [
          { city: '台中市', district: null, label: '台中市', source: 'direct' as const },
        ],
      },
    ],
  };
}
