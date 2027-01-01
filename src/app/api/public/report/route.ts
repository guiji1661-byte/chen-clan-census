import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { isSameOrigin } from '@/lib/auth/middleware';
import { checkPersistentRateLimit } from '@/lib/auth/rate-limit';
import { logAudit } from '@/lib/audit';

const ALLOWED_STATUSES = [
  'CONFIRMED',
  'UPDATED',
  'MOVED',
  'WRONG_ADDRESS',
  'DECEASED',
  'NEW',
] as const;

type AllowedStatus = (typeof ALLOWED_STATUSES)[number];

function maskName(name: string): string {
  const chars = Array.from(name.trim());
  if (chars.length <= 1) return name;
  if (chars.length === 2) return `${chars[0]}○`;
  return `${chars[0]}${'○'.repeat(chars.length - 2)}${chars[chars.length - 1]}`;
}

function maskAddress(city: string, district: string | null, village: string | null): string {
  return `${city}${district || ''}${village || ''}***`;
}

function cleanStr(val: unknown, maxLen = 200): string | null {
  if (typeof val !== 'string') return null;
  const trimmed = val.trim();
  if (!trimmed) return null;
  return trimmed.slice(0, maxLen);
}

// GET /api/public/report?code=XXXXXXXX — 公開取得遮罩後的核對資訊
export async function GET(request: NextRequest) {
  try {
    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const { searchParams } = new URL(request.url);
    const code = (searchParams.get('code') || '').trim().toLowerCase();

    if (!code) {
      return NextResponse.json({ matched: false });
    }

    if (!/^[a-z0-9]{4,16}$/.test(code)) {
      return NextResponse.json({ error: '專屬代碼格式不正確' }, { status: 400 });
    }

    const missLimit = await checkPersistentRateLimit({
      action: 'PUBLIC_REPORT_LOOKUP_MISS',
      ip,
      maxAttempts: 30,
      windowSeconds: 600,
    });
    if (!missLimit.allowed) {
      return NextResponse.json(
        { error: '查詢過於頻繁，請稍後再試' },
        { status: 429 }
      );
    }

    const member = await prisma.member.findUnique({
      where: { reportCode: code },
      select: {
        reportCode: true,
        name: true,
        city: true,
        district: true,
        village: true,
        phone: true,
        contactName: true,
      },
    });

    if (!member) {
      await logAudit({
        action: 'PUBLIC_REPORT_LOOKUP_MISS',
        details: { codeLength: code.length },
        ip,
      });
      return NextResponse.json({ error: '找不到對應的回報代碼，請改填一般回報表單' }, { status: 404 });
    }

    return NextResponse.json({
      matched: true,
      code: member.reportCode,
      maskedName: maskName(member.name),
      city: member.city,
      district: member.district,
      maskedAddress: maskAddress(member.city, member.district, member.village),
      hasPhone: Boolean(member.phone),
      hasContact: Boolean(member.contactName),
    });
  } catch (error) {
    console.error('Public report GET error:', error);
    return NextResponse.json({ error: '系統暫時無法查詢，請稍後再試' }, { status: 500 });
  }
}

// POST /api/public/report — 公開送出宗親自主回報（進入待審核佇列）
export async function POST(request: NextRequest) {
  try {
    if (!isSameOrigin(request)) {
      return NextResponse.json({ error: '非法來源' }, { status: 403 });
    }

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const submitLimit = await checkPersistentRateLimit({
      action: 'PUBLIC_REPORT_SUBMIT',
      ip,
      maxAttempts: 10,
      windowSeconds: 600,
    });
    if (!submitLimit.allowed) {
      return NextResponse.json(
        { error: '短時間內送出回報次數過多，請稍後再試' },
        { status: 429 }
      );
    }

    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: '請填寫有效的回報資料' }, { status: 400 });
    }

    // Honeypot 防簡易機器人欄位（正常瀏覽器不會填入）
    const honeypot = cleanStr((body as Record<string, unknown>).website, 100);
    if (honeypot) {
      return NextResponse.json(
        {
          ok: true,
          id: 'ignored',
          matched: false,
          message: '感謝您的回報！資料已送出，將由宗親會人員審核後更新名冊。',
        },
        { status: 201 }
      );
    }

    const rawCode = cleanStr((body as Record<string, unknown>).reportCode, 16);
    const normalizedCode = rawCode ? rawCode.toLowerCase() : null;

    let matchedMember: { id: string; name: string; city: string; district: string | null } | null = null;
    if (normalizedCode) {
      matchedMember = await prisma.member.findUnique({
        where: { reportCode: normalizedCode },
        select: { id: true, name: true, city: true, district: true },
      });

      if (matchedMember) {
        const recentCount = await prisma.selfReportSubmission.count({
          where: {
            memberId: matchedMember.id,
            status: 'PENDING',
            createdAt: { gte: new Date(Date.now() - 10 * 60 * 1000) },
          },
        });
        if (recentCount >= 5) {
          return NextResponse.json(
            { error: '此代碼短時間內已送出多筆回報，請稍候管理人員審核' },
            { status: 429 }
          );
        }
      }
    }

    const submittedName = cleanStr((body as Record<string, unknown>).submittedName, 100) || matchedMember?.name || null;
    if (!submittedName) {
      return NextResponse.json({ error: '請填寫宗親姓名' }, { status: 400 });
    }

    const city = cleanStr((body as Record<string, unknown>).city, 30) || matchedMember?.city || null;
    const district = cleanStr((body as Record<string, unknown>).district, 30) || (matchedMember && city === matchedMember.city ? matchedMember.district : null);
    const newAddress = cleanStr((body as Record<string, unknown>).newAddress, 250);
    const altAddressLabel = cleanStr((body as Record<string, unknown>).altAddressLabel, 40);
    const altAddress = cleanStr((body as Record<string, unknown>).altAddress, 250);
    const phone = cleanStr((body as Record<string, unknown>).phone, 40);
    const contactName = cleanStr((body as Record<string, unknown>).contactName, 60);
    const contactRelation = cleanStr((body as Record<string, unknown>).contactRelation, 40);
    const contactPhone = cleanStr((body as Record<string, unknown>).contactPhone, 40);
    const note = cleanStr((body as Record<string, unknown>).note, 1000);

    const rawStatus = cleanStr((body as Record<string, unknown>).surveyStatus, 30);
    const surveyStatus: AllowedStatus =
      rawStatus && ALLOWED_STATUSES.includes(rawStatus as AllowedStatus)
        ? (rawStatus as AllowedStatus)
        : matchedMember
          ? 'CONFIRMED'
          : 'NEW';

    if (!matchedMember && !phone && !contactPhone && !newAddress && !note) {
      return NextResponse.json(
        { error: '請至少填寫電話、地址或備註其中一項，方便我們與您聯繫' },
        { status: 400 }
      );
    }

    if (matchedMember && surveyStatus === 'CONFIRMED' && !phone && !contactPhone && !contactName && !newAddress && !altAddress && !note) {
      // Allow pure "地址正確" confirmation even without extra fields
    } else if (matchedMember && surveyStatus === 'UPDATED' && !phone && !contactPhone && !contactName && !newAddress && !altAddress && !note) {
      return NextResponse.json(
        { error: '選擇更新資料時，請填寫至少一項更新內容' },
        { status: 400 }
      );
    }

    const submission = await prisma.selfReportSubmission.create({
      data: {
        memberId: matchedMember?.id || null,
        reportCode: normalizedCode,
        submittedName,
        city,
        district,
        newAddress,
        altAddressLabel,
        altAddress,
        phone,
        contactName,
        contactRelation,
        contactPhone,
        surveyStatus,
        note,
        status: 'PENDING',
      },
      select: { id: true, createdAt: true },
    });

    await logAudit({
      action: 'PUBLIC_REPORT_SUBMIT',
      details: { submissionId: submission.id, matched: Boolean(matchedMember) },
      ip,
    });

    return NextResponse.json(
      {
        ok: true,
        id: submission.id,
        matched: Boolean(matchedMember),
        message: '感謝您的回報！資料已送出，將由宗親會人員審核後更新名冊。',
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Public report POST error:', error);
    return NextResponse.json({ error: '送出失敗，請稍後再試' }, { status: 500 });
  }
}
