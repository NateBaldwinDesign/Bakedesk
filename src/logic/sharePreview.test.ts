import { describe, expect, it } from 'vitest';
import { dropSharePreview, firebaseProjectIn, landingSharePreview, withSharePreview } from './sharePreview';
import { LANDING_WORDS } from './landingWords';

const ORIGIN = 'https://shop.annathanfarms.com';
const drop = (over: Record<string, unknown>) => ({
  dropId: 'd1', slug: 'holiday-drop-2026', name: 'Holiday Drop', state: 'open', message: 'Pies and rolls for the table.',
  opensOn: '2026-12-01', closesOn: '2026-12-15', pickupDate: '2026-12-19', goods: [],
  photoUrl: 'https://drive.google.com/thumbnail?id=abc&sz=w1000', ...over,
});
const menu = (over: Record<string, unknown> = {}) =>
  JSON.stringify({ shop: { name: 'Annathan Farms', coverUrl: 'https://drive.google.com/thumbnail?id=cover' }, drops: [], pastDrops: [], ...over });

describe('dropSharePreview (SITE-03)', () => {
  it('describes an open drop with its message, order-by date and pickup date', () => {
    expect(dropSharePreview(menu({ drops: [drop({})] }), 'holiday-drop-2026', ORIGIN)).toEqual({
      title: 'Holiday Drop · Annathan Farms',
      description: 'Pies and rolls for the table. Order by Tuesday, December 15. Pickup Saturday, December 19.',
      imageUrl: 'https://drive.google.com/thumbnail?id=abc&sz=w1000',
      pageUrl: 'https://shop.annathanfarms.com/drops/holiday-drop-2026',
      siteName: 'Annathan Farms',
    });
  });

  it('tells when orders open for an upcoming drop', () => {
    const preview = dropSharePreview(menu({ drops: [drop({ state: 'upcoming', message: '' })] }), 'holiday-drop-2026', ORIGIN);
    expect(preview?.description).toBe('Orders open Tuesday, December 1. Pickup Saturday, December 19.');
  });

  it('says an ended drop has ended, using an old short copy and the shop cover when it has no photo', () => {
    const old = { slug: 'holiday-drop-2026', name: 'Holiday Drop', pickupDate: '2026-12-19', photoUrl: '' };
    const preview = dropSharePreview(menu({ pastDrops: [old] }), 'holiday-drop-2026', ORIGIN);
    expect(preview?.description).toBe('This drop has ended. Pickup was Saturday, December 19.');
    expect(preview?.imageUrl).toBe('https://drive.google.com/thumbnail?id=cover');
  });

  it('skips a photo that is not a plain https address', () => {
    const shop = { name: 'Annathan Farms', coverUrl: 'javascript:alert(1)' };
    const preview = dropSharePreview(menu({ shop, drops: [drop({ photoUrl: 'http://x.test/a.jpg' })] }), 'holiday-drop-2026', ORIGIN);
    expect(preview?.imageUrl).toBe('');
  });

  it('shortens a long message', () => {
    const preview = dropSharePreview(menu({ drops: [drop({ message: 'word '.repeat(80) })] }), 'holiday-drop-2026', ORIGIN);
    expect(preview?.description.length).toBe(200);
    expect(preview?.description.endsWith('…')).toBe(true);
  });

  it('gives nothing for an unknown address or a copy it cannot read', () => {
    expect(dropSharePreview(menu({ drops: [drop({})] }), 'spring', ORIGIN)).toBeNull();
    expect(dropSharePreview('not json', 'holiday-drop-2026', ORIGIN)).toBeNull();
    expect(dropSharePreview('{"shop":{}}', 'holiday-drop-2026', ORIGIN)).toBeNull();
  });
});

describe('landingSharePreview (LANDING-01)', () => {
  const LANDING = 'https://annathanfarms.com';

  it('uses the landing page’s own words and photo', () => {
    const shop = { name: 'Annathan Farms', coverUrl: 'https://x.test/cover', landingText: 'Notes from\nthe farm.', landingPhotoUrl: 'https://x.test/wide' };
    expect(landingSharePreview(menu({ shop }), LANDING)).toEqual({
      title: 'Annathan Farms',
      description: 'Notes from the farm.',
      imageUrl: 'https://x.test/wide',
      pageUrl: 'https://annathanfarms.com/',
      siteName: 'Annathan Farms',
    });
  });

  it('falls back to the built-in words and the shop’s cover, as with an older shop script', () => {
    const preview = landingSharePreview(menu(), LANDING);
    expect(preview?.description).toBe(LANDING_WORDS);
    expect(preview?.imageUrl).toBe('https://drive.google.com/thumbnail?id=cover');
    expect(landingSharePreview('not json', LANDING)).toBeNull();
  });
});

describe('withSharePreview (SITE-03)', () => {
  const page = [
    '<html><head>',
    '<meta name="description" content="Order from BakeDesk." />',
    '<meta name="bd-firebase-project" content="bakedesk-374e2" />',
    '<title>BakeDesk</title>',
    '</head><body></body></html>',
  ].join('\n');
  const preview = {
    title: 'Pies & "Rolls" <script>',
    description: 'Fresh.',
    imageUrl: 'https://drive.google.com/thumbnail?id=abc&sz=w1000',
    pageUrl: 'https://shop.annathanfarms.com/drops/pies',
    siteName: 'Annathan Farms',
  };

  it('writes the title, description and share tags, escaping the baker’s words', () => {
    const html = withSharePreview(page, preview);
    expect(html).toContain('<title>Pies &amp; &quot;Rolls&quot; &lt;script&gt;</title>');
    expect(html).toContain('<meta name="description" content="Fresh." />');
    expect(html).not.toContain('Order from BakeDesk.');
    expect(html).toContain('<meta property="og:title" content="Pies &amp; &quot;Rolls&quot; &lt;script&gt;" />');
    expect(html).toContain('<meta property="og:image" content="https://drive.google.com/thumbnail?id=abc&amp;sz=w1000" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).not.toContain('<script>');
  });

  it('leaves out the picture tag when there is no picture', () => {
    const html = withSharePreview(page, { ...preview, imageUrl: '' });
    expect(html).not.toContain('og:image');
    expect(html).toContain('<meta name="twitter:card" content="summary" />');
  });

  it('reads the Firebase project the page names', () => {
    expect(firebaseProjectIn(page)).toBe('bakedesk-374e2');
    expect(firebaseProjectIn('<html></html>')).toBe('');
  });
});
