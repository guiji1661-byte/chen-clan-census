import { redirect } from 'next/navigation';
import Link from 'next/link';
import { MapPin, Users } from 'lucide-react';
import { getSessionFromCookie } from '@/lib/auth/session';
import { getEffectiveEditableAssignments } from '@/lib/auth/middleware';
import { prisma } from '@/lib/db/client';
import { getDemoDashboardData, getDemoStaffRoster, isDemoUser } from '@/lib/demo-data';
import { CityProgressChart } from '@/components/city-progress-chart';
import { MessageBoard } from '@/components/message-board';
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

function timeAgo(date: Date): string {
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return '剛才';
  if (mins < 60) return `${mins} 分鐘前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小時前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}

interface CityStats {
  city: string;
  total: number;
  surveyed: number;
}

interface RecentItem {
  id: string;
  name: string;
  surveyStatus: string;
  surveyedAt: Date | null;
  surveyedBy: { displayName: string } | null;
}

interface AdminData {
  totalMembers: number;
  surveyed: number;
  pending: number;
  newCount: number;
  byCity: CityStats[];
  recentActivity: RecentItem[];
}

interface ManagerData {
  totalMembers: number;
  surveyed: number;
  pending: number;
  mySurveyed: number;
  editableLabels: string[];
  team: {
    id: string;
    displayName: string;
    surveyed: number;
    areas: StaffAreaChip[];
  }[];
}

interface VolunteerData {
  totalAssigned: number;
  mySurveyed: number;
  editableLabels: string[];
  managerName: string | null;
  pendingList: { id: string; name: string; city: string; district: string | null; address: string }[];
}

async function getAdminDashboard(): Promise<AdminData> {
  const [totalMembers, statusCounts, cityCounts, recentActivity] = await Promise.all([
    prisma.member.count(),
    prisma.member.groupBy({
      by: ['surveyStatus'],
      _count: true,
    }),
    prisma.member.groupBy({
      by: ['city'],
      _count: true,
    }),
    prisma.member.findMany({
      where: { surveyedAt: { not: null } },
      orderBy: { surveyedAt: 'desc' },
      take: 10,
      include: { surveyedBy: { select: { displayName: true } } },
    }),
  ]);

  const cityStats = await prisma.member.groupBy({
    by: ['city'],
    where: { surveyStatus: { not: 'PENDING' } },
    _count: true,
  });

  const cityMap = new Map<string, { total: number; surveyed: number }>();
  for (const c of cityCounts) {
    cityMap.set(c.city, { total: c._count, surveyed: 0 });
  }
  for (const cs of cityStats) {
    const existing = cityMap.get(cs.city);
    if (existing) existing.surveyed = cs._count;
  }

  const statusMap: Record<string, number> = {};
  for (const s of statusCounts) {
    statusMap[s.surveyStatus] = s._count;
  }
  const surveyed = totalMembers - (statusMap['PENDING'] || 0);
  const newCount = statusMap['NEW'] || 0;

  return {
    totalMembers,
    surveyed,
    pending: statusMap['PENDING'] || 0,
    newCount,
    byCity: Array.from(cityMap.entries()).map(([city, data]) => ({
      city,
      total: data.total,
      surveyed: data.surveyed,
    })),
    recentActivity: recentActivity as RecentItem[],
  };
}

function buildAreaWhere(assignments: { city: string; district: string | null }[]) {
  if (assignments.length === 0) return null;
  return {
    OR: assignments.map((a) =>
      a.district ? { city: a.city, district: a.district } : { city: a.city }
    ),
  };
}

async function getManagerDashboard(
  managerId: string,
  assignments: { city: string; district: string | null }[]
): Promise<ManagerData> {
  const areaWhere = buildAreaWhere(assignments);
  const editableLabels = assignments.map((a) => (a.district ? `${a.city}${a.district}` : a.city));

  const [totalMembers, statusCounts, mySurveyed, teamMembers] = await Promise.all([
    areaWhere ? prisma.member.count({ where: areaWhere }) : Promise.resolve(0),
    areaWhere
      ? prisma.member.groupBy({
          by: ['surveyStatus'],
          where: areaWhere,
          _count: true,
        })
      : Promise.resolve([]),
    prisma.member.count({ where: { surveyedById: managerId } }),
    prisma.user.findMany({
      where: {
        role: 'VOLUNTEER',
        status: 'ACTIVE',
        username: { not: 'demo' },
        managerId,
      },
      include: {
        _count: {
          select: { surveyedMembers: true },
        },
        assignments: true,
      },
      orderBy: { displayName: 'asc' },
    }),
  ]);

  const statusMap: Record<string, number> = {};
  for (const s of statusCounts) {
    statusMap[s.surveyStatus] = s._count;
  }
  const surveyed = totalMembers - (statusMap['PENDING'] || 0);
  const fmt = (a: { city: string; district: string | null }) =>
    a.district ? `${a.city}${a.district}` : a.city;
  const inheritedKeys = new Set(assignments.map((a) => `${a.city}||${a.district || ''}`));
  const hasInherited = assignments.length > 0;

  return {
    totalMembers,
    surveyed,
    pending: statusMap['PENDING'] || 0,
    mySurveyed,
    editableLabels,
    team: teamMembers.map((u) => {
      const chips: StaffAreaChip[] = assignments.map((a) => ({
        city: a.city,
        district: a.district,
        label: fmt(a),
        source: 'inherited',
      }));
      for (const a of u.assignments) {
        const k = `${a.city}||${a.district || ''}`;
        if (!inheritedKeys.has(k)) {
          chips.push({
            city: a.city,
            district: a.district,
            label: fmt(a),
            source: hasInherited ? 'extra' : 'direct',
          });
        }
      }
      return {
        id: u.id,
        displayName: u.displayName,
        surveyed: u._count.surveyedMembers,
        areas: chips,
      };
    }),
  };
}

async function getVolunteerDashboard(
  userId: string,
  managerName: string | null,
  editableAssignments: { city: string; district: string | null }[]
): Promise<VolunteerData> {
  const areaWhere = buildAreaWhere(editableAssignments);
  const editableLabels = editableAssignments.map((a) =>
    a.district ? `${a.city}${a.district}` : a.city
  );

  if (!areaWhere) {
    return { totalAssigned: 0, mySurveyed: 0, editableLabels, managerName, pendingList: [] };
  }

  const [totalAssigned, mySurveyed, pendingList] = await Promise.all([
    prisma.member.count({ where: areaWhere }),
    prisma.member.count({ where: { ...areaWhere, surveyedById: userId } }),
    prisma.member.findMany({
      where: { ...areaWhere, surveyStatus: 'PENDING' },
      take: 5,
      orderBy: { name: 'asc' },
      select: { id: true, name: true, city: true, district: true, address: true },
    }),
  ]);

  return {
    totalAssigned,
    mySurveyed,
    editableLabels,
    managerName,
    pendingList,
  };
}

interface StaffAreaChip {
  city: string;
  district: string | null;
  label: string;
  source: 'direct' | 'inherited' | 'extra';
}

interface StaffRosterData {
  managers: {
    id: string;
    displayName: string;
    surveyed: number;
    volunteerCount: number;
    areas: StaffAreaChip[];
  }[];
  volunteers: {
    id: string;
    displayName: string;
    managerId: string | null;
    managerName: string | null;
    surveyed: number;
    areas: StaffAreaChip[];
  }[];
}

async function getStaffRoster(): Promise<StaffRosterData> {
  const [managersRaw, volunteersRaw] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'MANAGER', status: 'ACTIVE', username: { not: 'demo' } },
      select: {
        id: true,
        displayName: true,
        assignments: { select: { city: true, district: true } },
        _count: {
          select: {
            surveyedMembers: true,
            volunteers: { where: { status: 'ACTIVE', username: { not: 'demo' } } },
          },
        },
      },
      orderBy: { displayName: 'asc' },
    }),
    prisma.user.findMany({
      where: { role: 'VOLUNTEER', status: 'ACTIVE', username: { not: 'demo' } },
      select: {
        id: true,
        displayName: true,
        managerId: true,
        assignments: { select: { city: true, district: true } },
        manager: {
          select: {
            displayName: true,
            assignments: { select: { city: true, district: true } },
          },
        },
        _count: { select: { surveyedMembers: true } },
      },
      orderBy: { displayName: 'asc' },
    }),
  ]);

  const fmt = (a: { city: string; district: string | null }) =>
    a.district ? `${a.city}${a.district}` : a.city;

  const managers = managersRaw.map((m) => ({
    id: m.id,
    displayName: m.displayName,
    surveyed: m._count.surveyedMembers,
    volunteerCount: m._count.volunteers,
    areas: m.assignments.map((a) => ({
      city: a.city,
      district: a.district,
      label: fmt(a),
      source: 'direct' as const,
    })),
  }));

  const volunteers = volunteersRaw.map((v) => {
    const inherited = v.manager?.assignments || [];
    const hasInherited = inherited.length > 0;
    const inheritedKeys = new Set(inherited.map((a) => `${a.city}||${a.district || ''}`));
    const chips: StaffAreaChip[] = inherited.map((a) => ({
      city: a.city,
      district: a.district,
      label: fmt(a),
      source: 'inherited',
    }));
    for (const a of v.assignments) {
      const k = `${a.city}||${a.district || ''}`;
      if (!inheritedKeys.has(k)) {
        chips.push({
          city: a.city,
          district: a.district,
          label: fmt(a),
          source: hasInherited ? 'extra' : 'direct',
        });
      }
    }
    return {
      id: v.id,
      displayName: v.displayName,
      managerId: v.managerId,
      managerName: v.manager?.displayName || null,
      surveyed: v._count.surveyedMembers,
      areas: chips,
    };
  });

  return { managers, volunteers };
}

export default async function DashboardPage() {
  const session = await getSessionFromCookie();
  if (!session) redirect('/login');

  const { user } = session;
  const role = user.role as string;
  const isDemo = isDemoUser(user);
  const editableAssignments = getEffectiveEditableAssignments(user);

  return (
    <div className={styles.page}>
      <div className={styles.greeting}>
        <h1 className={styles.greetingTitle}>你好，{user.displayName}</h1>
        <p className={styles.greetingSubtitle}>
          {isDemo
            ? '體驗瀏覽總覽（全站顯示模擬示範資料，不含任何真實宗親個資）'
            : role === 'SUPER_ADMIN'
              ? '系統管理員總覽'
              : role === 'ADMIN'
                ? '管理員總覽'
                : role === 'CHAIRMAN'
                  ? '董事長總覽'
                  : role === 'EDITOR'
                    ? '編輯人員總覽'
                    : role === 'MANAGER'
                      ? '普查總幹事總覽'
                      : '我的普查進度'}
        </p>
      </div>

      {isDemo ? (
        <DemoDashboard />
      ) : (
        <>
          {(role === 'SUPER_ADMIN' || role === 'ADMIN' || role === 'CHAIRMAN' || role === 'EDITOR') && <AdminDashboard />}
          {role === 'MANAGER' && (
            <ManagerDashboard
              managerId={user.id}
              managerName={user.displayName}
              assignments={editableAssignments}
            />
          )}
          {role === 'VOLUNTEER' && (
            <VolunteerDashboard
              userId={user.id}
              managerName={user.manager?.displayName || null}
              editableAssignments={editableAssignments}
            />
          )}

          {/* 所有等級皆可瀏覽的全國各縣市分布與進度 + 開放數據 */}
          {(role === 'MANAGER' || role === 'VOLUNTEER') && <NationwideOverview />}
        </>
      )}

      {/* 全員共用：留言白板 */}
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>留言白板（交辦與支援）</h2>
        <MessageBoard
          currentUserId={user.id}
          currentUserRole={role}
          isReadOnly={isDemo}
        />
      </div>
    </div>
  );
}

function DemoDashboard() {
  const data = getDemoDashboardData();

  return (
    <>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>示範總筆數</span>
          <span className={styles.statValuePrimary}>{data.totalMembers.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>已普查（模擬）</span>
          <span className={styles.statValueSuccess}>{data.surveyed.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>未普查（模擬）</span>
          <span className={styles.statValueWarning}>{data.pending.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>新增（模擬）</span>
          <span className={styles.statValueInfo}>{data.newCount.toLocaleString()}</span>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>模擬操作快捷入口</h2>
        <div className={styles.quickActions}>
          <Link href="/members" className={styles.quickActionBtn}>
            <strong>瀏覽模擬宗親名單</strong>
            <span>{data.totalMembers} 筆虛擬範例</span>
          </Link>
          <Link href="/print?mode=route" className={styles.quickActionBtn}>
            <strong>預覽紙本訪查路線表</strong>
            <span>大字／特大字列印版面</span>
          </Link>
          <Link href="/print" className={styles.quickActionBtn}>
            <strong>預覽郵寄地址標籤</strong>
            <span>WL-9226（26 格）</span>
          </Link>
          <Link href="/guide" className={styles.quickActionBtn}>
            <strong>開啟圖文操作說明</strong>
            <span>完整使用流程教學</span>
          </Link>
        </div>
      </div>

      <StaffAssignmentsSection isDemo={true} />

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>各縣市分布與進度（模擬資料）</h2>
        <CityProgressChart data={data.byCity} />
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>最近普查活動（模擬資料）</h2>
        <ul className={styles.activityList}>
          {data.recentActivity.map((item) => (
            <li key={item.id} className={styles.activityItem}>
              <span className={styles.activityName}>{item.name}</span>
              <span className={styles.activityDetail}>
                {STATUS_LABELS[item.surveyStatus] || item.surveyStatus}
                {item.surveyedBy && ` — ${item.surveyedBy.displayName}`}
              </span>
              <span className={styles.activityTime}>{timeAgo(item.surveyedAt)}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

async function StaffAssignmentsContent({ isDemo }: { isDemo: boolean }) {
  const roster = isDemo ? getDemoStaffRoster() : await getStaffRoster();
  const hasAny = roster.managers.length > 0 || roster.volunteers.length > 0;

  if (!hasAny) {
    return <p className={styles.emptyState}>尚未設定啟用中的普查總幹事或普查人員</p>;
  }

  const managerIds = new Set(roster.managers.map((m) => m.id));
  const childrenByManager = new Map<string, StaffRosterData['volunteers']>();
  const unassignedVolunteers: StaffRosterData['volunteers'] = [];

  for (const v of roster.volunteers) {
    if (v.managerId && managerIds.has(v.managerId)) {
      const list = childrenByManager.get(v.managerId) || [];
      list.push(v);
      childrenByManager.set(v.managerId, list);
    } else {
      unassignedVolunteers.push(v);
    }
  }

  return (
    <div className={styles.rosterGroups}>
      {roster.managers.map((m) => {
        const children = childrenByManager.get(m.id) || [];
        return (
          <div key={m.id} className={styles.rosterTreeCard}>
            <div className={styles.rosterCardHead}>
              <div className={styles.rosterIdentity}>
                <strong className={styles.rosterName}>{m.displayName}</strong>
                <span className={styles.rosterRoleManager}>總幹事</span>
                <span className={styles.rosterCountPill}>帶領 {children.length} 位</span>
              </div>
              <span className={styles.rosterMeta}>已普查 {m.surveyed} 筆</span>
            </div>
            <div className={styles.areaChipRow}>
              {m.areas.length > 0 ? (
                m.areas.map((a) => (
                  <Link
                    key={`${m.id}-${a.label}`}
                    href={`/members?city=${encodeURIComponent(a.city)}`}
                    className={styles.areaChip}
                  >
                    <MapPin size={13} aria-hidden="true" />
                    {a.label}
                  </Link>
                ))
              ) : (
                <span className={styles.areaUnset}>尚未設定負責縣市</span>
              )}
            </div>

            {children.length > 0 && (
              <div className={styles.rosterChildren}>
                {children.map((v, idx) => (
                  <div key={v.id} className={styles.rosterChildRow}>
                    <span className={styles.rosterTreeGlyph} aria-hidden="true">
                      {idx === children.length - 1 ? '└─' : '├─'}
                    </span>
                    <div className={styles.rosterChildContent}>
                      <div className={styles.rosterCardHead}>
                        <div className={styles.rosterIdentity}>
                          <strong className={styles.rosterChildName}>{v.displayName}</strong>
                          <span className={styles.rosterRoleVolunteer}>普查員</span>
                        </div>
                        <span className={styles.rosterMeta}>已普查 {v.surveyed} 筆</span>
                      </div>
                      <div className={styles.areaChipRow}>
                        {v.areas.length > 0 ? (
                          v.areas.map((a) => (
                            <Link
                              key={`${v.id}-${a.label}-${a.source}`}
                              href={`/members?city=${encodeURIComponent(a.city)}`}
                              className={
                                a.source === 'extra'
                                  ? styles.areaChipExtra
                                  : styles.areaChip
                              }
                              title={
                                a.source === 'inherited'
                                  ? '繼承自所屬總幹事'
                                  : a.source === 'extra'
                                    ? '額外指派縣市'
                                    : undefined
                              }
                            >
                              <MapPin size={13} aria-hidden="true" />
                              {a.label}
                              {a.source === 'extra' && (
                                <span className={styles.areaSourceTag}>額外</span>
                              )}
                            </Link>
                          ))
                        ) : (
                          <span className={styles.areaUnset}>尚未設定負責縣市</span>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      {unassignedVolunteers.length > 0 && (
        <div className={styles.rosterGroup}>
          <h3 className={styles.rosterGroupTitle}>
            尚未指定總幹事的普查人員（{unassignedVolunteers.length} 位）
          </h3>
          <div className={styles.rosterGrid}>
            {unassignedVolunteers.map((v) => (
              <div key={v.id} className={styles.rosterCard}>
                <div className={styles.rosterCardHead}>
                  <div className={styles.rosterIdentity}>
                    <strong className={styles.rosterName}>{v.displayName}</strong>
                    <span className={styles.rosterRoleVolunteer}>普查員</span>
                  </div>
                  <span className={styles.rosterMeta}>已普查 {v.surveyed} 筆</span>
                </div>
                <div className={styles.areaChipRow}>
                  {v.areas.length > 0 ? (
                    v.areas.map((a) => (
                      <Link
                        key={`${v.id}-${a.label}-${a.source}`}
                        href={`/members?city=${encodeURIComponent(a.city)}`}
                        className={styles.areaChip}
                      >
                        <MapPin size={13} aria-hidden="true" />
                        {a.label}
                      </Link>
                    ))
                  ) : (
                    <span className={styles.areaUnset}>尚未設定負責縣市</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

async function StaffAssignmentsSection({ isDemo }: { isDemo: boolean }) {
  return (
    <div className={styles.section}>
      <h2 className={styles.sectionTitle}>
        <Users size={18} style={{ verticalAlign: 'text-bottom', marginRight: 6 }} aria-hidden="true" />
        普查總幹事與普查人員負責縣市{isDemo ? '（模擬資料）' : ''}
      </h2>
      <StaffAssignmentsContent isDemo={isDemo} />
    </div>
  );
}

async function NationwideOverview() {
  const data = await getAdminDashboard();

  return (
    <>
      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>全國總體進度</h2>
        <div className={styles.statsGrid}>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>總人數</span>
            <span className={styles.statValuePrimary}>{data.totalMembers.toLocaleString()}</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>已普查</span>
            <span className={styles.statValueSuccess}>{data.surveyed.toLocaleString()}</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>未普查</span>
            <span className={styles.statValueWarning}>{data.pending.toLocaleString()}</span>
          </div>
          <div className={styles.statCard}>
            <span className={styles.statLabel}>新增</span>
            <span className={styles.statValueInfo}>{data.newCount.toLocaleString()}</span>
          </div>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>各縣市分布與進度</h2>
        {data.byCity.length > 0 ? (
          <CityProgressChart data={data.byCity} />
        ) : (
          <p className={styles.emptyState}>尚無資料</p>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>最近普查活動</h2>
        {data.recentActivity.length > 0 ? (
          <ul className={styles.activityList}>
            {data.recentActivity.map((item) => (
              <li key={item.id} className={styles.activityItem}>
                <span className={styles.activityName}>{item.name}</span>
                <span className={styles.activityDetail}>
                  {STATUS_LABELS[item.surveyStatus] || item.surveyStatus}
                  {item.surveyedBy && ` — ${item.surveyedBy.displayName}`}
                </span>
                {item.surveyedAt && (
                  <span className={styles.activityTime}>{timeAgo(item.surveyedAt)}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.emptyState}>尚無普查活動</p>
        )}
      </div>
    </>
  );
}

async function AdminDashboard() {
  const data = await getAdminDashboard();

  return (
    <>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>總人數</span>
          <span className={styles.statValuePrimary}>{data.totalMembers.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>已普查</span>
          <span className={styles.statValueSuccess}>{data.surveyed.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>未普查</span>
          <span className={styles.statValueWarning}>{data.pending.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>新增</span>
          <span className={styles.statValueInfo}>{data.newCount.toLocaleString()}</span>
        </div>
      </div>

      <StaffAssignmentsSection isDemo={false} />

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>各縣市分布與進度</h2>
        {data.byCity.length > 0 ? (
          <CityProgressChart data={data.byCity} />
        ) : (
          <p className={styles.emptyState}>尚無資料</p>
        )}
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>最近普查活動</h2>
        {data.recentActivity.length > 0 ? (
          <ul className={styles.activityList}>
            {data.recentActivity.map((item) => (
              <li key={item.id} className={styles.activityItem}>
                <span className={styles.activityName}>{item.name}</span>
                <span className={styles.activityDetail}>
                  {STATUS_LABELS[item.surveyStatus] || item.surveyStatus}
                  {item.surveyedBy && ` — ${item.surveyedBy.displayName}`}
                </span>
                {item.surveyedAt && (
                  <span className={styles.activityTime}>{timeAgo(item.surveyedAt)}</span>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className={styles.emptyState}>尚無普查活動</p>
        )}
      </div>
    </>
  );
}

async function ManagerDashboard({
  managerId,
  managerName,
  assignments,
}: {
  managerId: string;
  managerName: string;
  assignments: { city: string; district: string | null }[];
}) {
  const data = await getManagerDashboard(managerId, assignments);
  const teamVolSurveyed = data.team.reduce((acc, m) => acc + m.surveyed, 0);
  const teamTotalSurveyed = data.mySurveyed + teamVolSurveyed;

  return (
    <>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>負責縣市人數</span>
          <span className={styles.statValuePrimary}>{data.totalMembers.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>已普查</span>
          <span className={styles.statValueSuccess}>{data.surveyed.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>未普查</span>
          <span className={styles.statValueWarning}>{data.pending.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>完成率</span>
          <span className={styles.statValueInfo}>
            {data.totalMembers > 0
              ? Math.round((data.surveyed / data.totalMembers) * 100)
              : 0}%
          </span>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>可編修縣市與列印</h2>
        <div className={styles.assignedCard}>
          <div className={styles.assignedRow}>
            <span className={styles.assignedLabel}>負責縣市：</span>
            <div className={styles.areaChipRow}>
              {assignments.length > 0 ? (
                assignments.map((a) => {
                  const label = a.district ? `${a.city}${a.district}` : a.city;
                  return (
                    <Link
                      key={label}
                      href={`/members?city=${encodeURIComponent(a.city)}`}
                      className={styles.areaChip}
                    >
                      <MapPin size={13} aria-hidden="true" />
                      {label}
                    </Link>
                  );
                })
              ) : (
                <span className={styles.areaUnset}>尚未設定（請聯繫系統管理員）</span>
              )}
            </div>
          </div>
          <p className={styles.assignedHint}>
            其他縣市名單仍可於「名單」頁檢視，但為唯讀。
          </p>
          {data.editableLabels.length > 0 && (
            <div className={styles.quickActions}>
              <Link href="/members?scope=assigned" className={styles.quickActionBtn}>
                <strong>查看負責縣市名單</strong>
                <span>{data.totalMembers.toLocaleString()} 筆</span>
              </Link>
              <Link href="/print?scope=assigned&mode=route" className={styles.quickActionBtn}>
                <strong>列印紙本訪查名單</strong>
                <span>依區里門牌排序</span>
              </Link>
              <Link href="/print?scope=assigned" className={styles.quickActionBtn}>
                <strong>列印郵寄地址標籤</strong>
                <span>WL-9226（26 格）</span>
              </Link>
            </div>
          )}
          <details className={styles.rosterDetails}>
            <summary className={styles.rosterSummary}>
              <Users size={15} aria-hidden="true" />
              查看全體總幹事與普查人員負責縣市
            </summary>
            <div className={styles.rosterDetailsBody}>
              <StaffAssignmentsContent isDemo={false} />
            </div>
          </details>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>我的團隊與個人普查進度</h2>
        <div className={styles.rosterTreeCard}>
          <div className={styles.rosterCardHead}>
            <div className={styles.rosterIdentity}>
              <strong className={styles.rosterName}>{managerName}</strong>
              <span className={styles.rosterRoleManager}>我 · 總幹事</span>
              <span className={styles.rosterCountPill}>帶領 {data.team.length} 位</span>
            </div>
            <span className={styles.rosterMeta}>
              本人已普查 <strong>{data.mySurveyed}</strong> 筆
            </span>
          </div>
          <div className={styles.areaChipRow}>
            {assignments.length > 0 ? (
              assignments.map((a) => {
                const label = a.district ? `${a.city}${a.district}` : a.city;
                return (
                  <Link
                    key={`self-${label}`}
                    href={`/members?city=${encodeURIComponent(a.city)}`}
                    className={styles.areaChip}
                  >
                    <MapPin size={13} aria-hidden="true" />
                    {label}
                  </Link>
                );
              })
            ) : (
              <span className={styles.areaUnset}>尚未設定負責縣市</span>
            )}
          </div>
          <p className={styles.assignedHint} style={{ marginTop: 4 }}>
            團隊合計已普查 <strong>{teamTotalSurveyed}</strong> 筆（本人 {data.mySurveyed} 筆 ＋ 轄下普查員 {teamVolSurveyed} 筆）
          </p>

          {data.team.length > 0 ? (
            <div className={styles.rosterChildren}>
              {data.team.map((member, idx) => (
                <div key={member.id} className={styles.rosterChildRow}>
                  <span className={styles.rosterTreeGlyph} aria-hidden="true">
                    {idx === data.team.length - 1 ? '└─' : '├─'}
                  </span>
                  <div className={styles.rosterChildContent}>
                    <div className={styles.rosterCardHead}>
                      <div className={styles.rosterIdentity}>
                        <strong className={styles.rosterChildName}>{member.displayName}</strong>
                        <span className={styles.rosterRoleVolunteer}>普查員</span>
                      </div>
                      <span className={styles.rosterMeta}>已普查 {member.surveyed} 筆</span>
                    </div>
                    <div className={styles.areaChipRow}>
                      {member.areas.length > 0 ? (
                        member.areas.map((a) => (
                          <Link
                            key={`${member.id}-${a.label}-${a.source}`}
                            href={`/members?city=${encodeURIComponent(a.city)}`}
                            className={
                              a.source === 'extra'
                                ? styles.areaChipExtra
                                : styles.areaChip
                            }
                            title={
                              a.source === 'inherited'
                                ? '繼承自您'
                                : a.source === 'extra'
                                  ? '額外指派縣市'
                                  : undefined
                            }
                          >
                            <MapPin size={13} aria-hidden="true" />
                            {a.label}
                            {a.source === 'extra' && (
                              <span className={styles.areaSourceTag}>額外</span>
                            )}
                          </Link>
                        ))
                      ) : (
                        <span className={styles.areaUnset}>尚未設定負責縣市</span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className={styles.assignedHint} style={{ marginTop: 8 }}>
              目前尚未新增歸屬您的普查人員，可點擊下方按鈕建立。
            </p>
          )}
        </div>
        <div style={{ marginTop: 'var(--spacing-md)' }}>
          <Link href="/admin" className={styles.quickActionBtn}>
            管理轄下普查人員 →
          </Link>
        </div>
      </div>
    </>
  );
}

async function VolunteerDashboard({
  userId,
  managerName,
  editableAssignments,
}: {
  userId: string;
  managerName: string | null;
  editableAssignments: { city: string; district: string | null }[];
}) {
  const data = await getVolunteerDashboard(userId, managerName, editableAssignments);

  return (
    <>
      <div className={styles.statsGrid}>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>可編修縣市人數</span>
          <span className={styles.statValuePrimary}>{data.totalAssigned.toLocaleString()}</span>
        </div>
        <div className={styles.statCard}>
          <span className={styles.statLabel}>我已普查</span>
          <span className={styles.statValueSuccess}>{data.mySurveyed.toLocaleString()}</span>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>負責縣市與列印</h2>
        <div className={styles.assignedCard}>
          <div className={styles.assignedRow}>
            <span className={styles.assignedLabel}>負責縣市：</span>
            <div className={styles.areaChipRow}>
              {editableAssignments.length > 0 ? (
                editableAssignments.map((a) => {
                  const label = a.district ? `${a.city}${a.district}` : a.city;
                  return (
                    <Link
                      key={label}
                      href={`/members?city=${encodeURIComponent(a.city)}`}
                      className={styles.areaChip}
                    >
                      <MapPin size={13} aria-hidden="true" />
                      {label}
                    </Link>
                  );
                })
              ) : (
                <span className={styles.areaUnset}>尚未設定</span>
              )}
            </div>
          </div>
          <p className={styles.assignedHint}>
            所屬普查總幹事：{data.managerName || '未指定'}（其他縣市名單仍可檢視，但為唯讀）
          </p>
          {data.editableLabels.length > 0 && (
            <div className={styles.quickActions}>
              <Link href="/members?scope=assigned" className={styles.quickActionBtn}>
                <strong>查看負責縣市名單</strong>
                <span>{data.totalAssigned.toLocaleString()} 筆</span>
              </Link>
              <Link href="/print?scope=assigned&mode=route" className={styles.quickActionBtn}>
                <strong>列印負責縣市訪查表</strong>
                <span>依區里門牌排序</span>
              </Link>
              <Link href="/print?scope=assigned" className={styles.quickActionBtn}>
                <strong>列印郵寄地址標籤</strong>
                <span>WL-9226（26 格）</span>
              </Link>
            </div>
          )}
          <details className={styles.rosterDetails}>
            <summary className={styles.rosterSummary}>
              <Users size={15} aria-hidden="true" />
              查看全體總幹事與普查人員負責縣市
            </summary>
            <div className={styles.rosterDetailsBody}>
              <StaffAssignmentsContent isDemo={false} />
            </div>
          </details>
        </div>
      </div>

      <div className={styles.section}>
        <h2 className={styles.sectionTitle}>待普查名單</h2>
        {data.pendingList.length > 0 ? (
          <div className={styles.quickActions}>
            {data.pendingList.map((member) => (
              <Link
                key={member.id}
                href={`/members/${member.id}`}
                className={styles.quickActionBtn}
              >
                <strong>{member.name}</strong>
                <span>
                  {member.city}
                  {member.district && member.district}
                </span>
              </Link>
            ))}
            <Link href="/members?scope=assigned&status=PENDING" className={styles.quickActionBtn}>
              查看負責區全部待普查 →
            </Link>
          </div>
        ) : (
          <p className={styles.emptyState}>🎉 所有宗親已完成普查！</p>
        )}
      </div>
    </>
  );
}
