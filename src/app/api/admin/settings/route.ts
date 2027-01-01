import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withSuperAdmin } from '@/lib/auth/middleware';
import { getSiteSettings, isValidLogoDataUrl, SETTING_KEYS } from '@/lib/settings';
import { logAudit } from '@/lib/audit';

// GET /api/admin/settings — 取得系統標題與 Logo 設定（僅限系統管理員）
export const GET = withSuperAdmin(async () => {
  const settings = await getSiteSettings();
  return NextResponse.json({ settings });
});

// PATCH /api/admin/settings — 更新系統主標／次標／短標題／Logo／體驗帳號開關（僅限系統管理員）
export const PATCH = withSuperAdmin(async (request: NextRequest, session) => {
  try {
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return NextResponse.json({ error: '無效的設定資料' }, { status: 400 });
    }

    const record = body as {
      siteTitle?: unknown;
      siteSubtitle?: unknown;
      siteTitleShort?: unknown;
      siteLogo?: unknown;
      demoEnabled?: unknown;
    };

    const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    const prev = await getSiteSettings();

    // 支援獨立切換「體驗帳號登入開關」
    if (
      record.demoEnabled !== undefined &&
      record.siteTitle === undefined &&
      record.siteSubtitle === undefined &&
      record.siteTitleShort === undefined &&
      record.siteLogo === undefined
    ) {
      if (typeof record.demoEnabled !== 'boolean') {
        return NextResponse.json({ error: '無效的體驗帳號開關值' }, { status: 400 });
      }
      const nextDemoEnabled = record.demoEnabled;

      await prisma.systemSetting.upsert({
        where: { key: SETTING_KEYS.DEMO_ENABLED },
        create: { key: SETTING_KEYS.DEMO_ENABLED, value: nextDemoEnabled ? 'true' : 'false' },
        update: { value: nextDemoEnabled ? 'true' : 'false' },
      });

      if (!nextDemoEnabled) {
        // 立即撤銷所有進行中的體驗帳號 Session
        await prisma.session.deleteMany({
          where: { user: { username: 'demo' } },
        });
      }

      await logAudit({
        action: 'SYSTEM_SETTINGS_UPDATED',
        userId: session.user.id,
        details: {
          demoEnabled: nextDemoEnabled,
          previousDemoEnabled: prev.demoEnabled,
        },
        ip,
      });

      return NextResponse.json({
        settings: {
          ...prev,
          demoEnabled: nextDemoEnabled,
        },
      });
    }

    const rawTitle = String(record.siteTitle || '').trim();
    const rawSubtitle = String(record.siteSubtitle ?? '').trim();
    const rawShort = String(record.siteTitleShort || '').trim();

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

    let nextLogo: string | null = prev.siteLogo;
    let logoUpdated = false;

    if (record.siteLogo !== undefined) {
      logoUpdated = true;
      if (record.siteLogo === null || record.siteLogo === '') {
        nextLogo = null;
      } else if (typeof record.siteLogo === 'string') {
        const trimmedLogo = record.siteLogo.trim();
        if (!isValidLogoDataUrl(trimmedLogo)) {
          return NextResponse.json(
            { error: 'Logo 格式僅支援 PNG / JPG / WebP，且壓縮後需小於 250 KB' },
            { status: 400 }
          );
        }
        nextLogo = trimmedLogo;
      } else {
        return NextResponse.json({ error: '無效的 Logo 資料' }, { status: 400 });
      }
    }

    const hasDemoUpdate = typeof record.demoEnabled === 'boolean';
    const nextDemoEnabled = hasDemoUpdate ? (record.demoEnabled as boolean) : prev.demoEnabled;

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
      ...(logoUpdated
        ? [
            prisma.systemSetting.upsert({
              where: { key: SETTING_KEYS.SITE_LOGO },
              create: { key: SETTING_KEYS.SITE_LOGO, value: nextLogo || '' },
              update: { value: nextLogo || '' },
            }),
          ]
        : []),
      ...(hasDemoUpdate
        ? [
            prisma.systemSetting.upsert({
              where: { key: SETTING_KEYS.DEMO_ENABLED },
              create: { key: SETTING_KEYS.DEMO_ENABLED, value: nextDemoEnabled ? 'true' : 'false' },
              update: { value: nextDemoEnabled ? 'true' : 'false' },
            }),
          ]
        : []),
    ]);

    if (hasDemoUpdate && !nextDemoEnabled) {
      await prisma.session.deleteMany({
        where: { user: { username: 'demo' } },
      });
    }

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
        ...(logoUpdated ? { logoUpdated: true, hasLogo: Boolean(nextLogo) } : {}),
        ...(hasDemoUpdate ? { demoEnabled: nextDemoEnabled } : {}),
      },
      ip,
    });

    return NextResponse.json({
      settings: {
        siteTitle: rawTitle,
        siteSubtitle: rawSubtitle,
        siteTitleShort: resolvedShort,
        siteLogo: nextLogo,
        demoEnabled: nextDemoEnabled,
      },
    });
  } catch (error) {
    console.error('Update system settings error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
