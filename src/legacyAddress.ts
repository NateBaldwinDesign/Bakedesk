import { adminPaths } from './logic/siteLinks';

const GOOD_PAGES = new Set(['new', 'photo-check', 'bulk']);

/** Where an old app path (from the `#/` days) lives now. Paths that didn't change come back as they were. */
export function upgradePath(address: string): string {
  const url = new URL(address, 'https://bakedesk.invalid');
  const parts = url.pathname.split('/').filter((part) => part !== '').map(decodeURIComponent);
  const rest = url.searchParams;
  const withRest = (path: string) => {
    const [base = '', query = ''] = path.split('?');
    const params = new URLSearchParams(query);
    rest.forEach((value, key) => {
      if (!params.has(key)) params.append(key, value);
    });
    const search = params.toString();
    return search === '' ? base : `${base}?${search}`;
  };
  const [first, second, third, fourth, fifth] = parts;

  if (first === 'good' && second !== undefined && third === undefined) return withRest(`/?good=${encodeURIComponent(second)}`);
  if (first !== 'admin') return withRest(url.pathname);
  if ((second === 'more' || second === 'schedule') && third === 'drops' && fifth === undefined) {
    if (fourth === undefined) return withRest('/admin/schedule/drops');
    return withRest(fourth === 'new' ? '/admin/schedule/drops/new' : adminPaths.drop(fourth));
  }
  if (second === 'orders' && third !== undefined && third !== 'new') {
    if (fourth === 'edit' && fifth === undefined) return withRest(adminPaths.orderEdit(third));
    if (fourth === undefined) return withRest(adminPaths.order(third));
  }
  if (second === 'goods' && third !== undefined && !GOOD_PAGES.has(third) && fourth === undefined) return withRest(adminPaths.good(third));
  return withRest(url.pathname);
}

/**
 * The clean address for an old `#/...` link (bookmarks, sent alerts, calendar events, the installed app), or null when
 * there is nothing to change. `#/i/CODE` stays as it is: the customer's private code never leaves the browser (D-136).
 */
export function upgradeHashAddress(hash: string): string | null {
  if (!hash.startsWith('#/') || orderTokenFromHash(hash) !== null) return null;
  return upgradePath(hash.slice(1));
}

/** The private order code in a `#/i/CODE` address, or null. */
export function orderTokenFromHash(hash: string): string | null {
  const match = /^#\/i\/([^/?#]+)/.exec(hash);
  return match?.[1] ?? null;
}
