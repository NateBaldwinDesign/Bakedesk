/**
 * Share previews for drop pages (SITE-03, D-225): Cloudflare Pages runs this only for `/drops/{slug}`. It writes the
 * drop's title, description and photo into the page's share tags, or sends the plain page on any problem.
 */
import { dropSharePreview } from '../../src/logic/sharePreview';
import { pageWithPreview } from '../sharePage';

/** The few parts of Cloudflare's Pages Function context this uses. */
interface DropPageContext {
  request: Request;
  params: Record<string, string | string[] | undefined>;
  next: () => Promise<Response>;
}

export async function onRequestGet({ request, params, next }: DropPageContext): Promise<Response> {
  const page = await next();
  const { slug } = params;
  if (typeof slug !== 'string') return page;
  return pageWithPreview(page, (menuJson) => dropSharePreview(menuJson, slug, new URL(request.url).origin));
}
