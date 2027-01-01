import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withAuth, canEditMember, hasDeleteAccess } from '@/lib/auth/middleware';
import { logAudit } from '@/lib/audit';
import { getDemoMemberById, isDemoUser } from '@/lib/demo-data';

// GET /api/members/[id] — 取得單筆宗親（所有登入角色皆可檢視）
export const GET = withAuth(async (request: NextRequest, session) => {
  try {
    const url = new URL(request.url);
    const id = url.pathname.split('/').pop()!;

    if (isDemoUser(session.user)) {
      const demoMember = getDemoMemberById(id);
      if (!demoMember) {
        return NextResponse.json({ error: '找不到此模擬宗親' }, { status: 404 });
      }
      return NextResponse.json({ member: demoMember, canEdit: false });
    }

    const member = await prisma.member.findUnique({
      where: { id },
      include: {
        surveyedBy: {
          select: { id: true, displayName: true },
        },
      },
    });

    if (!member) {
      return NextResponse.json({ error: '找不到此宗親' }, { status: 404 });
    }

    return NextResponse.json({
      member,
      canEdit: canEditMember(session.user, member),
    });
  } catch (error) {
    console.error('Member GET error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});

// PATCH /api/members/[id] — 更新宗親資料（僅限可編修的縣市）
export const PATCH = withAuth(async (request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ error: '體驗帳號僅供瀏覽模擬資料，無法修改宗親' }, { status: 403 });
    }
    const url = new URL(request.url);
    const id = url.pathname.split('/').pop()!;

    const existing = await prisma.member.findUnique({ where: { id } });
    if (!existing) {
      return NextResponse.json({ error: '找不到此宗親' }, { status: 404 });
    }

    if (!canEditMember(session.user, existing)) {
      return NextResponse.json({ error: '您僅能編修所負責縣市內的名單' }, { status: 403 });
    }

    const body = await request.json();
    const {
      name, city, district, village, address,
      altAddressLabel, altAddress,
      postalCode, phone, contactName, contactRelation, contactPhone,
      note, serialNumber,
    } = body;

    // 重新組合完整地址
    const updatedCity = city !== undefined ? String(city).trim() : existing.city;
    const updatedDistrict = district !== undefined ? (district ? String(district).trim() : null) : existing.district;

    if (!canEditMember(session.user, { city: updatedCity, district: updatedDistrict })) {
      return NextResponse.json({ error: '不可將名單移至非您負責的縣市' }, { status: 403 });
    }

    const updatedVillage = village !== undefined ? village : existing.village;
    const updatedAddress = address ?? existing.address;
    const updatedPostalCode = postalCode !== undefined ? postalCode : existing.postalCode;

    const fullAddress = [updatedPostalCode, updatedCity, updatedDistrict, updatedVillage, updatedAddress]
      .filter(Boolean)
      .join('');

    const member = await prisma.member.update({
      where: { id },
      data: {
        ...(name !== undefined && { name: name.trim() }),
        ...(city !== undefined && { city: updatedCity }),
        ...(district !== undefined && { district: updatedDistrict }),
        ...(village !== undefined && { village: village?.trim() || null }),
        ...(address !== undefined && { address: address.trim() }),
        ...(altAddressLabel !== undefined && { altAddressLabel: altAddressLabel?.trim() || null }),
        ...(altAddress !== undefined && { altAddress: altAddress?.trim() || null }),
        ...(postalCode !== undefined && { postalCode: postalCode?.trim() || null }),
        ...(phone !== undefined && { phone: phone?.trim() || null }),
        ...(contactName !== undefined && { contactName: contactName?.trim() || null }),
        ...(contactRelation !== undefined && { contactRelation: contactRelation?.trim() || null }),
        ...(contactPhone !== undefined && { contactPhone: contactPhone?.trim() || null }),
        ...(note !== undefined && { note: note?.trim() || null }),
        ...(serialNumber !== undefined && { serialNumber: serialNumber ? parseInt(serialNumber, 10) : null }),
        fullAddress,
        version: { increment: 1 },
      },
      include: {
        surveyedBy: {
          select: { id: true, displayName: true },
        },
      },
    });

    await logAudit({
      action: 'MEMBER_UPDATED',
      userId: session.user.id,
      details: { memberId: member.id, name: member.name },
    });

    return NextResponse.json({ member, canEdit: true });
  } catch (error) {
    console.error('Member PATCH error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});

// DELETE /api/members/[id] — 刪除宗親
export const DELETE = withAuth(async (request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user)) {
      return NextResponse.json({ error: '體驗帳號僅供瀏覽模擬資料，無法刪除宗親' }, { status: 403 });
    }
    if (!hasDeleteAccess(session.user.role, session.user.permissions)) {
      return NextResponse.json({ error: '您目前沒有刪除宗親的權限' }, { status: 403 });
    }

    const url = new URL(request.url);
    const id = url.pathname.split('/').pop()!;

    const member = await prisma.member.findUnique({ where: { id } });
    if (!member) {
      return NextResponse.json({ error: '找不到此宗親' }, { status: 404 });
    }

    if (!canEditMember(session.user, member)) {
      return NextResponse.json({ error: '您僅能刪除所負責縣市內的名單' }, { status: 403 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'MEMBER_DELETED',
      userId: session.user.id,
      details: {
        memberId: member.id,
        name: member.name,
        city: member.city,
        district: member.district,
      },
      ip,
    });

    await prisma.member.delete({ where: { id } });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Member DELETE error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
