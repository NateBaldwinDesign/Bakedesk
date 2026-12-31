/** Dates the baker reads, from YYYY-MM-DD text. Formatted in UTC so the phone's own time zone can't shift the day. */
const at = (date: string) => new Date(`${date}T00:00:00Z`);

/** "Thursday, December 24". */
export const longDate = (date: string) =>
  at(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });

/** "December 2026" for a month like 2026-12. */
export const monthTitle = (month: string) =>
  at(`${month}-01`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });

/** "Thu, Dec 24" for the order cards. */
export const shortDate = (date: string) =>
  at(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' });

export { clockTime } from '../../logic/pickupTimes';

/** Today on this device as YYYY-MM-DD, for date fields that start on today. */
export const todayDate = (now = new Date()) =>
  `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
