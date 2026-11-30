/** Dates the baker reads, from YYYY-MM-DD text. Formatted in UTC so the phone's own time zone can't shift the day. */
const at = (date: string) => new Date(`${date}T00:00:00Z`);

/** "Thursday, December 24". */
export const longDate = (date: string) =>
  at(date).toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });

/** "December 2026" for a month like 2026-12. */
export const monthTitle = (month: string) =>
  at(`${month}-01`).toLocaleDateString('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' });
