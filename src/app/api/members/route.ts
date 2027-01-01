import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import {
  withAuth,
  canEditMember,
  getEffectiveEditableAssignments,
  hasGlobalEditAccess,
} from '@/lib/auth/middleware';
import { hasPermission } from '@/lib/auth/permissions';
import { logAudit } from '@/lib/audit';
import { isDemoUser, queryDemoMembers } from '@/lib/demo-data';

const LEADER_KEYWORDS = [
  '董事長', '常務董事', '董事', '監事', '理事長', '管理長', '總幹事',
  '管理人', '里長', '主任委員', '主委', '議員', '縣長', '宗親會', '基金會', '祭祀公業',
];

function buildSpecialWhere(special: string, dupKeys?: Set<string>) {
  switch (special) {
    case 'leaders':
      return {
        OR: LEADER_KEYWORDS.flatMap((kw) => [
          { name: { contains: kw } },
          { fullAddress: { contains: kw } },
        ]),
      };
    case 'hasContact':
      return { contactName: { not: null } };
    case 'hasAltAddr':
      return { altAddress: { not: null } };
    case 'multiAddr':
    case 'duplicates':
      return dupKeys ? undefined : undefined;
    default:
      return undefined;
  }
}

// GET /api/members — 列表查詢（支援特別篩選與郵遞/里村路線排序）
export const GET = withAuth(async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const city = searchParams.get('city') || '';
    const district = searchParams.get('district') || '';
    const village = searchParams.get('village') || '';
    const status = searchParams.get('status') || '';
    const scope = searchParams.get('scope') || '';
    const special = searchParams.get('special') || '';
    const sort = searchParams.get('sort') || 'default';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(2000, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    if (isDemoUser(session.user)) {
      return NextResponse.json(
        queryDemoMembers({ search, city, district, village, status, special, sort, page, limit })
      );
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = {};

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { contactName: { contains: search, mode: 'insensitive' } },
        { contactPhone: { contains: search, mode: 'insensitive' } },
        { postalCode: { contains: search, mode: 'insensitive' } },
        { district: { contains: search, mode: 'insensitive' } },
        { village: { contains: search, mode: 'insensitive' } },
        { address: { contains: search, mode: 'insensitive' } },
        { altAddress: { contains: search, mode: 'insensitive' } },
        { phone: { contains: search, mode: 'insensitive' } },
        { note: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (scope === 'assigned' && !hasGlobalEditAccess(session.user.role)) {
      const editable = getEffectiveEditableAssignments(session.user);
      if (editable.length === 0) {
        return NextResponse.json({ members: [], total: 0, page, totalPages: 1 });
      }
      where.AND = [
        ...(where.AND || []),
        {
          OR: editable.map((a) =>
            a.district
              ? { city: a.city, district: a.district }
              : { city: a.city }
          ),
        },
      ];
    }

    if (city) where.city = city;
    if (district) where.district = district;
    if (village) where.village = village;
    if (status) {
      if (status === 'VALID_MAILING') {
        where.surveyStatus = { notIn: ['NOT_FOUND', 'DECEASED'] };
      } else {
        where.surveyStatus = status;
      }
    }

    // Special DB-level filters
    if (special === 'leaders' || special === 'hasContact' || special === 'hasAltAddr') {
      const cond = buildSpecialWhere(special);
      if (cond) {
        where.AND = [...(where.AND || []), cond];
      }
    }

    // Special regex/group filters (evaluated over filtered IDs)
    if (special === 'multiAddr' || special === 'duplicates') {
      const candidates = await prisma.member.findMany({
        where,
        select: { id: true, city: true, name: true, fullAddress: true },
      });

      let matchingIds: string[] = [];
      if (special === 'multiAddr') {
        const multiRe = /(號|樓|室).*(縣|市).*(區|鎮|鄉|市)/;
        matchingIds = candidates
          .filter((c) => multiRe.test(c.fullAddress) || c.fullAddress.split('號').length >= 3)
          .map((c) => c.id);
      } else {
        const keyCounts = new Map<string, number>();
        for (const c of candidates) {
          const k = `${c.city}||${c.name}||${c.fullAddress}`;
          keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
        }
        matchingIds = candidates
          .filter((c) => (keyCounts.get(`${c.city}||${c.name}||${c.fullAddress}`) || 0) > 1)
          .map((c) => c.id);
      }

      where.id = { in: matchingIds };
    }

    const orderBy =
      sort === 'postal'
        ? [{ postalCode: 'asc' as const }, { city: 'asc' as const }, { district: 'asc' as const }, { village: 'asc' as const }, { address: 'asc' as const }]
        : sort === 'route'
          ? [{ city: 'asc' as const }, { district: 'asc' as const }, { village: 'asc' as const }, { address: 'asc' as const }]
          : [{ city: 'asc' as const }, { district: 'asc' as const }, { serialNumber: 'asc' as const }];

    const [rows, total] = await Promise.all([
      prisma.member.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          surveyedBy: { select: { id: true, displayName: true } },
        },
      }),
      prisma.member.count({ where }),
    ]);

    const members = rows.map((m) => ({
      ...m,
      canEdit: canEditMember(session.user, m),
    }));

    const totalPages = Math.ceil(total / limit);

    return NextResponse.json({ members, total, page, totalPages });
  } catch (error) {
    console.error('Members GET error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});

// POST /api/members — 新增宗親
export const POST = withAuth(async (request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ error: '體驗帳號僅供瀏覽模擬資料，無法新增宗親' }, { status: 403 });
    }
    if (!hasPermission(session.user, 'createMembers')) {
      return NextResponse.json({ error: '您目前沒有新增宗親的權限' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name, city, district, village, address, postalCode, phone,
      altAddressLabel, altAddress,
      contactName, contactRelation, contactPhone, note, serialNumber, surveyStatus,
    } = body;

    if (!name || !city || !address) {
      return NextResponse.json(
        { error: '姓名、縣市、地址為必填欄位' },
        { status: 400 }
      );
    }

    const trimmedCity = String(city).trim();
    const trimmedDistrict = district ? String(district).trim() : null;

    if (!canEditMember(session.user, { city: trimmedCity, district: trimmedDistrict })) {
      return NextResponse.json(
        { error: '您僅能在所負責的縣市內新增宗親資料' },
        { status: 403 }
      );
    }

    const validStatuses = ['PENDING', 'CONFIRMED', 'UPDATED', 'NOT_FOUND', 'WRONG_ADDRESS', 'MOVED', 'DECEASED', 'NEW'] as const;
    type SurveyStatusValue = (typeof validStatuses)[number];
    const resolvedStatus: SurveyStatusValue =
      typeof surveyStatus === 'string' && validStatuses.includes(surveyStatus as SurveyStatusValue)
        ? (surveyStatus as SurveyStatusValue)
        : 'PENDING';

    const fullAddress = [postalCode, trimmedCity, trimmedDistrict, village, address]
      .filter(Boolean)
      .join('');

    const reportCode = crypto.randomBytes(4).toString('hex');

    const member = await prisma.member.create({
      data: {
        name: name.trim(),
        city: trimmedCity,
        district: trimmedDistrict,
        village: village?.trim() || null,
        address: address.trim(),
        fullAddress,
        altAddressLabel: altAddressLabel?.trim() || null,
        altAddress: altAddress?.trim() || null,
        postalCode: postalCode?.trim() || null,
        phone: phone?.trim() || null,
        contactName: contactName?.trim() || null,
        contactRelation: contactRelation?.trim() || null,
        contactPhone: contactPhone?.trim() || null,
        note: note?.trim() || null,
        serialNumber: serialNumber ? parseInt(serialNumber, 10) : null,
        surveyStatus: resolvedStatus,
        reportCode,
      },
    });

    await logAudit({
      action: 'MEMBER_CREATED',
      userId: session.user.id,
      details: { memberId: member.id, name: member.name, city: member.city },
    });

    return NextResponse.json({ member }, { status: 201 });
  } catch (error) {
    console.error('Members POST error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
