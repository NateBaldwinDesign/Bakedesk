import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequestGet } from './[slug]';

const PAGE = [
  '<html><head>',
  '<meta name="description" content="Order from BakeDesk." />',
  '<meta name="bd-firebase-project" content="bakedesk-374e2" />',
  '<title>BakeDesk</title>',
  '</head><body></body></html>',
].join('\n');
const MENU = {
  shop: { name: 'Annathan Farms', coverUrl: '' },
  drops: [{ slug: 'holiday', name: 'Holiday Drop', state: 'open', message: 'Pies.', opensOn: '', closesOn: '', pickupDate: '', photoUrl: '' }],
};
const firestoreReply = (menu: unknown) =>
  Response.json({ fields: { data: { stringValue: JSON.stringify(menu) }, publishedAt: { stringValue: '2026-12-27T00:00:00Z' } } });

const visit = (slug: string | string[], page = PAGE) =>
  onRequestGet({
    request: new Request(`https://shop.annathanfarms.com/drops/${String(slug)}`),
    params: { slug },
    next: () => Promise.resolve(new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } })),
  });

describe('drop page share previews (SITE-03)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('writes the drop into the page, reading only the published menu copy', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(firestoreReply(MENU)));
    vi.stubGlobal('fetch', fetchMock);
    const html = await (await visit('holiday')).text();
    expect(html).toContain('<meta property="og:title" content="Holiday Drop · Annathan Farms" />');
    expect(html).toContain('<meta property="og:url" content="https://shop.annathanfarms.com/drops/holiday" />');
    expect(fetchMock).toHaveBeenCalledWith(
      'https://firestore.googleapis.com/v1/projects/bakedesk-374e2/databases/(default)/documents/storefront/current',
      expect.objectContaining({ cf: { cacheTtl: 300, cacheEverything: true } }),
    );
  });

  it('sends the plain page when the drop is unknown, Firestore fails or the page names no project', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(firestoreReply(MENU))));
    expect(await (await visit('spring')).text()).toBe(PAGE);

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    expect(await (await visit('holiday')).text()).toBe(PAGE);

    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const noProject = PAGE.replace('bakedesk-374e2', '');
    expect(await (await visit('holiday', noProject)).text()).toBe(noProject);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
