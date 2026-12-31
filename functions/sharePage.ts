/**
 * The part every share preview function shares (SITE-03, LANDING-01): it reads the published menu copy (the same public
 * Firestore document customers read) and writes a preview into the app's page. On any problem it sends the plain page.
 * This file has no `onRequest` handler, so Cloudflare doesn't make an address for it.
 */
import { publishedMenuUrl, readPublishedMenu } from '../src/logic/publishedMenu';
import { firebaseProjectIn, withSharePreview, type SharePreview } from '../src/logic/sharePreview';

/** Cloudflare keeps the menu copy for this many seconds, so link previews hardly touch Firestore. */
const MENU_CACHE_SECONDS = 300;

async function publishedMenuJson(projectId: string): Promise<string | null> {
  const init: RequestInit & { cf: { cacheTtl: number; cacheEverything: boolean } } = {
    cf: { cacheTtl: MENU_CACHE_SECONDS, cacheEverything: true },
  };
  const reply = await fetch(publishedMenuUrl(projectId), init);
  if (!reply.ok) return null;
  return readPublishedMenu(await reply.json())?.dataJson ?? null;
}

export async function pageWithPreview(page: Response, previewOf: (menuJson: string) => SharePreview | null): Promise<Response> {
  if (!page.ok || !page.headers.get('content-type')?.includes('text/html')) return page;
  try {
    const html = await page.clone().text();
    const projectId = firebaseProjectIn(html);
    if (!projectId) return page;
    const menuJson = await publishedMenuJson(projectId);
    const preview = menuJson && previewOf(menuJson);
    if (!preview) return page;
    const headers = new Headers(page.headers);
    headers.delete('content-length');
    headers.delete('etag');
    return new Response(withSharePreview(html, preview), { status: page.status, headers });
  } catch {
    return page;
  }
}
