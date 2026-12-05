/**
 * The few farmstand rules the storefront needs as soon as it loads (FS-03, D-155), kept apart from `farmstand.ts` so
 * the page doesn't download the baker's editing rules. `farmstand.ts` exports these too.
 */

export const FARMSTAND_STATUSES = ['available', 'sold_out', 'coming_soon'] as const;
export type FarmstandStatus = (typeof FARMSTAND_STATUSES)[number];

/** Open while `now` is before the saved open-until time; blank means closed. */
export function isFarmstandOpen(openUntil: string, now: Date): boolean {
  const until = Date.parse(openUntil);
  return Number.isFinite(until) && until > now.getTime();
}

/** The words in the storefront's top banner (BANNER-02). */
export const farmstandBannerText = (open: boolean): string =>
  open ? 'Farmstand is currently open!' : 'Farmstand is closed, come back soon!';
