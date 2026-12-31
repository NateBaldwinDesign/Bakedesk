/**
 * The landing page's share preview (LANDING-01): Cloudflare Pages runs this only for `/`. The landing address and the
 * shop share one build, whose page is titled for the shop; on the landing address this writes in the landing page's
 * own title, words and photo. The shop's home page goes through untouched.
 */
import { isLandingHost } from '../src/landing';
import { landingSharePreview } from '../src/logic/sharePreview';
import { SITE } from '../src/siteConfig';
import { pageWithPreview } from './sharePage';

interface HomePageContext {
  request: Request;
  next: () => Promise<Response>;
}

export async function onRequestGet({ request, next }: HomePageContext): Promise<Response> {
  const page = await next();
  const { hostname, origin } = new URL(request.url);
  if (!isLandingHost(hostname, SITE)) return page;
  return pageWithPreview(page, (menuJson) => landingSharePreview(menuJson, origin));
}
