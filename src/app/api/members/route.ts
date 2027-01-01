import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth, canEditMember } from '@/lib/auth/middleware';
import { logAudit } from '@/lib/audit';

// GET /api/members — 列表查詢（所有登入角色皆可檢視全部縣市名單）
export const GET = withAuth(async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const search = searchParams.get('search') || '';
    const city = searchParams.get('city') || '';
    const district = searchParams.get('district') || '';
    const status = searchParams.get('status') || '';
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const where: Record<string, any> = {};

    // 搜尋條件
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

    if (city) {
      where.city = city;
    }

    if (district) {
      where.district = district;
    }

    if (status) {
      where.surveyStatus = status;
    }

    const [rows, total] = await Promise.all([
      prisma.member.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ city: 'asc' }, { district: 'asc' }, { serialNumber: 'asc' }],
        include: {
          surveyedBy: {
            select: { id: true, displayName: true },
          },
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

// POST /api/members — 新增宗親（僅限可編修的縣市）
export const POST = withAuth(async (request: NextRequest, session) => {
  try {
    const body = await request.json();
    const {
      name, city, district, village, address, postalCode, phone,
      altAddressLabel, altAddress,
      contactName, contactRelation, contactPhone, note, serialNumber, surveyStatus,
    } = body;

    // 必填驗證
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

    // 組合完整地址
    const fullAddress = [postalCode, trimmedCity, trimmedDistrict, village, address]
      .filter(Boolean)
      .join('');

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
