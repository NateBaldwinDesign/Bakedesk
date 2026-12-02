/** The storefront News banner (BK-04, D-077): on, with text, and today within its optional show-from and show-until dates. */
export interface BannerSettings {
  on: boolean;
  text: string;
  /** YYYY-MM-DD or blank. */
  from: string;
  /** YYYY-MM-DD or blank; the banner still shows on this day. */
  until: string;
}

/** The banner text to show today, or blank. */
export function bannerShowing(banner: BannerSettings, today: string): string {
  const text = banner.text.trim();
  if (!banner.on || text === '') return '';
  if (banner.from !== '' && today < banner.from) return '';
  if (banner.until !== '' && today > banner.until) return '';
  return text;
}
