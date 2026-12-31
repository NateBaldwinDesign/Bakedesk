import { afterEach, describe, expect, it, vi } from 'vitest';
import { SITE } from '../src/siteConfig';
import { onRequestGet } from './index';

const PAGE = [
  '<html><head>',
  '<meta name="description" content="Order from BakeDesk." />',
  '<meta name="bd-firebase-project" content="bakedesk-374e2" />',
  '<title>Shop Annathan Farms</title>',
  '</head><body></body></html>',
].join('\n');
const MENU = { shop: { name: 'Annathan Farms', coverUrl: '', landingText: 'Notes from the farm.' } };

const visit = (origin: string) =>
  onRequestGet({
    request: new Request(`${origin}/`),
    next: () => Promise.resolve(new Response(PAGE, { headers: { 'content-type': 'text/html; charset=utf-8' } })),
  });

describe('landing page share preview (LANDING-01)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const landing = `https://${SITE.landingHosts[0]}`;

  it('titles the landing address for itself and leaves the shop’s home page alone', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(Response.json({
      fields: { data: { stringValue: JSON.stringify(MENU) }, publishedAt: { stringValue: '2026-12-27T00:00:00Z' } },
    })));
    vi.stubGlobal('fetch', fetchMock);
    expect(await (await visit(SITE.shopOrigin)).text()).toBe(PAGE);
    expect(fetchMock).not.toHaveBeenCalled();

    const html = await (await visit(landing)).text();
    expect(html).toContain('<title>Annathan Farms</title>');
    expect(html).toContain('<meta property="og:description" content="Notes from the farm." />');
    expect(html).toContain(`<meta property="og:url" content="${landing}/" />`);
  });

  it('sends the plain page when the menu copy can’t be read', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    expect(await (await visit(landing)).text()).toBe(PAGE);
  });
});
