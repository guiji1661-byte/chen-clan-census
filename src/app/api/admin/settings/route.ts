import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withSuperAdmin } from '@/lib/auth/middleware';
import { getSiteSettings, SETTING_KEYS } from '@/lib/settings';
import { logAudit } from '@/lib/audit';

// GET /api/admin/settings — 取得系統標題設定（僅限系統管理員）
export const GET = withSuperAdmin(async () => {
  const settings = await getSiteSettings();
  return NextResponse.json({ settings });
});

// PATCH /api/admin/settings — 更新系統主標／次標／短標題（僅限系統管理員）
export const PATCH = withSuperAdmin(async (request: NextRequest, session) => {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: '無效的設定資料' }, { status: 400 });
    }

    const rawTitle = String((body as { siteTitle?: unknown }).siteTitle || '').trim();
    const rawSubtitle = String((body as { siteSubtitle?: unknown }).siteSubtitle ?? '').trim();
    const rawShort = String((body as { siteTitleShort?: unknown }).siteTitleShort || '').trim();

    if (!rawTitle || rawTitle.length > 40) {
      return NextResponse.json({ error: '系統主標題必填，且最多 40 個字元' }, { status: 400 });
    }

    if (rawSubtitle.length > 60) {
      return NextResponse.json({ error: '系統次標題最多 60 個字元' }, { status: 400 });
    }

    const resolvedShort = rawShort || rawTitle.slice(0, 6);
    if (resolvedShort.length > 20) {
      return NextResponse.json({ error: '手機短標題最多 20 個字元' }, { status: 400 });
    }

    const prev = await getSiteSettings();

    await prisma.$transaction([
      prisma.systemSetting.upsert({
        where: { key: SETTING_KEYS.SITE_TITLE },
        create: { key: SETTING_KEYS.SITE_TITLE, value: rawTitle },
        update: { value: rawTitle },
      }),
      prisma.systemSetting.upsert({
        where: { key: SETTING_KEYS.SITE_SUBTITLE },
        create: { key: SETTING_KEYS.SITE_SUBTITLE, value: rawSubtitle },
        update: { value: rawSubtitle },
      }),
      prisma.systemSetting.upsert({
        where: { key: SETTING_KEYS.SITE_TITLE_SHORT },
        create: { key: SETTING_KEYS.SITE_TITLE_SHORT, value: resolvedShort },
        update: { value: resolvedShort },
      }),
    ]);

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    await logAudit({
      action: 'SYSTEM_SETTINGS_UPDATED',
      userId: session.user.id,
      details: {
        previousTitle: prev.siteTitle,
        siteTitle: rawTitle,
        previousSubtitle: prev.siteSubtitle,
        siteSubtitle: rawSubtitle,
        previousShort: prev.siteTitleShort,
        siteTitleShort: resolvedShort,
      },
      ip,
    });

    return NextResponse.json({
      settings: {
        siteTitle: rawTitle,
        siteSubtitle: rawSubtitle,
        siteTitleShort: resolvedShort,
      },
    });
  } catch (error) {
    console.error('Update system settings error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
