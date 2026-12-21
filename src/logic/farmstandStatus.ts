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

/** Why the baker closed the farmstand outside its usual hours (FS-NOTICE-01): weather or an event. */
export const NOTICE_REASONS = ['wind', 'rain', 'storm', 'snow', 'weather', 'event', 'away', 'other'] as const;
export type NoticeReason = (typeof NOTICE_REASONS)[number];

/** The icons a closed notice can show. Each reason but Other has its own; Other lets the baker pick. */
export const NOTICE_ICONS = [
  'wind',
  'rain',
  'storm',
  'snow',
  'weather',
  'event',
  'away',
  'heat',
  'sick',
  'home',
  'tools',
  'heart',
  'alert',
] as const;
export type NoticeIcon = (typeof NOTICE_ICONS)[number];

export const NOTICE_REASON_LABEL: Record<NoticeReason, string> = {
  wind: 'Too windy',
  rain: 'Rain',
  storm: 'Storms',
  snow: 'Snow or ice',
  weather: 'Weather',
  event: 'An event',
  away: 'We’re away',
  other: 'Other',
};

/** The reason's own icon, or the baker's pick for Other (a warning sign if that is missing). */
export function noticeIconFor(reason: NoticeReason, icon: string): NoticeIcon {
  if (reason !== 'other') return reason;
  return (NOTICE_ICONS as readonly string[]).includes(icon) ? (icon as NoticeIcon) : 'alert';
}

export interface FarmstandNotice {
  reason: NoticeReason;
  icon: NoticeIcon;
  message: string;
  /** ISO time the notice ends by itself: the end of its last day in the shop's time zone. */
  until: string;
}

const dayKey = (at: Date, timeZone?: string) =>
  new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', ...(timeZone ? { timeZone } : {}) }).format(at);

/** "today", "tomorrow", "Wed" this week, or "Wed, Dec 30" further out; by this device's clock unless a zone is given. */
export function noticeDayText(until: string, now: Date, timeZone?: string): string {
  const end = new Date(Date.parse(until));
  if (!Number.isFinite(end.getTime())) return 'today';
  const last = dayKey(end, timeZone);
  if (last <= dayKey(now, timeZone)) return 'today';
  if (last === dayKey(new Date(now.getTime() + 86_400_000), timeZone)) return 'tomorrow';
  const soon = end.getTime() - now.getTime() < 6 * 86_400_000;
  const options: Intl.DateTimeFormatOptions = soon ? { weekday: 'short' } : { weekday: 'short', month: 'short', day: 'numeric' };
  return new Intl.DateTimeFormat('en-US', { ...options, ...(timeZone ? { timeZone } : {}) }).format(end);
}

/** "Closed today" or "Closed through Wed". */
export const noticeClosedText = (until: string, now: Date, timeZone?: string): string => {
  const day = noticeDayText(until, now, timeZone);
  return day === 'today' ? 'Closed today' : `Closed through ${day}`;
};

/** The banner words while a closed notice is on, like "Farmstand closed today: too windy". */
export function farmstandNoticeBannerText(notice: Pick<FarmstandNotice, 'reason' | 'until'>, now: Date, timeZone?: string): string {
  const day = noticeDayText(notice.until, now, timeZone);
  const closed = `Farmstand closed ${day === 'today' ? 'today' : `through ${day}`}`;
  if (notice.reason === 'other') return closed;
  const reason = NOTICE_REASON_LABEL[notice.reason];
  return `${closed}: ${reason.charAt(0).toLowerCase()}${reason.slice(1)}`;
}
