import { prisma } from '@/lib/db/client';

export const DEFAULT_SITE_TITLE = '宗親普查系統';
export const DEFAULT_SITE_SUBTITLE = '祭祖名單普查管理';
export const DEFAULT_SITE_TITLE_SHORT = '普查系統';

export const SETTING_KEYS = {
  SITE_TITLE: 'site_title',
  SITE_SUBTITLE: 'site_subtitle',
  SITE_TITLE_SHORT: 'site_title_short',
  SITE_LOGO: 'site_logo',
  DEMO_ENABLED: 'demo_enabled',
} as const;

export interface SiteSettings {
  siteTitle: string;
  siteSubtitle: string;
  siteTitleShort: string;
  siteLogo: string | null;
  demoEnabled: boolean;
}

export function isValidLogoDataUrl(val: string): boolean {
  return (
    val.length <= 350_000 &&
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(val)
  );
}

export async function getSiteSettings(): Promise<SiteSettings> {
  try {
    const rows = await prisma.systemSetting.findMany({
      where: {
        key: {
          in: [
            SETTING_KEYS.SITE_TITLE,
            SETTING_KEYS.SITE_SUBTITLE,
            SETTING_KEYS.SITE_TITLE_SHORT,
            SETTING_KEYS.SITE_LOGO,
            SETTING_KEYS.DEMO_ENABLED,
          ],
        },
      },
      select: { key: true, value: true },
    });

    const map = new Map(rows.map((r) => [r.key, r.value]));
    const siteTitle = map.get(SETTING_KEYS.SITE_TITLE)?.trim() || DEFAULT_SITE_TITLE;
    const siteSubtitle = map.has(SETTING_KEYS.SITE_SUBTITLE)
      ? (map.get(SETTING_KEYS.SITE_SUBTITLE) || '').trim()
      : DEFAULT_SITE_SUBTITLE;
    const siteTitleShort =
      map.get(SETTING_KEYS.SITE_TITLE_SHORT)?.trim() || DEFAULT_SITE_TITLE_SHORT;
    const rawLogo = map.get(SETTING_KEYS.SITE_LOGO)?.trim() || '';
    const siteLogo = rawLogo && isValidLogoDataUrl(rawLogo) ? rawLogo : null;
    const rawDemo = map.get(SETTING_KEYS.DEMO_ENABLED)?.trim().toLowerCase();
    const demoEnabled = rawDemo !== 'false';

    return { siteTitle, siteSubtitle, siteTitleShort, siteLogo, demoEnabled };
  } catch (error) {
    console.error('Failed to load site settings:', error);
    return {
      siteTitle: DEFAULT_SITE_TITLE,
      siteSubtitle: DEFAULT_SITE_SUBTITLE,
      siteTitleShort: DEFAULT_SITE_TITLE_SHORT,
      siteLogo: null,
      demoEnabled: true,
    };
  }
}
