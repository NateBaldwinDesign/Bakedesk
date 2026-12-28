/**
 * Share previews for drop pages (SITE-03, D-225): Cloudflare Pages runs this only for `/drops/{slug}`. It takes the
 * app's page, reads the published menu copy (the same public Firestore document customers read) and writes the
 * drop's title, description and photo into the page's share tags. On any problem it sends the plain page.
 */
import { publishedMenuUrl, readPublishedMenu } from '../../src/logic/publishedMenu';
import { dropSharePreview, firebaseProjectIn, withSharePreview } from '../../src/logic/sharePreview';

/** The few parts of Cloudflare's Pages Function context this uses. */
interface DropPageContext {
  request: Request;
  params: Record<string, string | string[] | undefined>;
  next: () => Promise<Response>;
}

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

export async function onRequestGet(context: DropPageContext): Promise<Response> {
  const page = await context.next();
  const slug = context.params.slug;
  if (!page.ok || typeof slug !== 'string' || !page.headers.get('content-type')?.includes('text/html')) return page;
  try {
    const html = await page.clone().text();
    const projectId = firebaseProjectIn(html);
    if (!projectId) return page;
    const menuJson = await publishedMenuJson(projectId);
    const preview = menuJson && dropSharePreview(menuJson, slug, new URL(context.request.url).origin);
    if (!preview) return page;
    const headers = new Headers(page.headers);
    headers.delete('content-length');
    headers.delete('etag');
    return new Response(withSharePreview(html, preview), { status: page.status, headers });
  } catch {
    return page;
  }
}
