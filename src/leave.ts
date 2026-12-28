/** Opens another site in place of this page, leaving no back step to it (SITE-04). Kept apart so tests can watch it. */
export function leaveFor(url: string): void {
  window.location.replace(url);
}
