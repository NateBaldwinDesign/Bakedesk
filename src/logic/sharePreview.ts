/**
 * Share previews for drop pages (SITE-03, D-225) and the landing page (LANDING-01). Instagram, Facebook and text messages read a page's `og:` tags
 * without running JavaScript, so a Cloudflare Pages Function fills them in from the published menu copy.
 * Shared by that function and its tests; nothing here touches the network.
 */
import { z } from 'zod';
import { LANDING_WORDS } from './landingWords';

/** Just the parts of the published menu a preview needs, read loosely so a newer or older copy still works. */
const previewDropSchema = z.object({
  slug: z.string().optional(),
  name: z.string(),
  state: z.enum(['upcoming', 'open', 'closed']).catch('closed'),
  message: z.string().catch(''),
  opensOn: z.string().catch(''),
  closesOn: z.string().catch(''),
  pickupDate: z.string().catch(''),
  photoUrl: z.string().catch(''),
});
const previewMenuSchema = z.object({
  shop: z.object({
    name: z.string(),
    coverUrl: z.string().catch(''),
    landingText: z.string().catch(''),
    landingPhotoUrl: z.string().catch(''),
  }),
  drops: z.array(previewDropSchema).catch([]),
  pastDrops: z.array(previewDropSchema).catch([]),
});

export interface SharePreview {
  title: string;
  description: string;
  imageUrl: string;
  pageUrl: string;
  siteName: string;
}

const DESCRIPTION_MAX = 200;

/** "Saturday, December 19" for a `YYYY-MM-DD` date, or '' when it isn't one. */
function longDate(date: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return '';
  const day = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(day.getTime())) return '';
  return day.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });
}

function datesLine(drop: z.infer<typeof previewDropSchema>): string {
  const pickup = longDate(drop.pickupDate);
  const parts: string[] = [];
  switch (drop.state) {
    case 'open': {
      const by = longDate(drop.closesOn);
      if (by) parts.push(`Order by ${by}.`);
      if (pickup) parts.push(`Pickup ${pickup}.`);
      break;
    }
    case 'upcoming': {
      const opens = longDate(drop.opensOn);
      if (opens) parts.push(`Orders open ${opens}.`);
      if (pickup) parts.push(`Pickup ${pickup}.`);
      break;
    }
    case 'closed':
      parts.push(pickup ? `This drop has ended. Pickup was ${pickup}.` : 'This drop has ended.');
      break;
  }
  return parts.join(' ');
}

function shorten(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  return flat.length <= DESCRIPTION_MAX ? flat : `${flat.slice(0, DESCRIPTION_MAX - 1).trimEnd()}…`;
}

const isWebAddress = (url: string) => /^https:\/\/[^\s"'<>]+$/.test(url);

/** The menu copy, or null when it can't be read. */
function readMenu(menuJson: string): z.infer<typeof previewMenuSchema> | null {
  try {
    return previewMenuSchema.safeParse(JSON.parse(menuJson)).data ?? null;
  } catch {
    return null;
  }
}

/** The preview for the landing page, or null when the menu copy can't be read. `origin` is the landing address. */
export function landingSharePreview(menuJson: string, origin: string): SharePreview | null {
  const menu = readMenu(menuJson);
  if (!menu) return null;
  const { shop } = menu;
  return {
    title: shop.name,
    description: shorten(shop.landingText) || LANDING_WORDS,
    imageUrl: [shop.landingPhotoUrl, shop.coverUrl].find(isWebAddress) ?? '',
    pageUrl: `${origin}/`,
    siteName: shop.name,
  };
}

/**
 * The preview for `/drops/{slug}`, or null when the menu copy can't be read or has no drop with that address.
 * `origin` is the site's own address, like `https://shop.annathanfarms.com`.
 */
export function dropSharePreview(menuJson: string, slug: string, origin: string): SharePreview | null {
  const menu = readMenu(menuJson);
  if (!menu) return null;
  const { shop, drops, pastDrops } = menu;
  const drop = [...drops, ...pastDrops].find((candidate) => candidate.slug === slug);
  if (!drop) return null;
  const message = drop.state === 'closed' ? '' : drop.message;
  const description = shorten([message, datesLine(drop)].filter(Boolean).join(' ')) || `Order from ${shop.name}.`;
  const image = [drop.photoUrl, shop.coverUrl].find(isWebAddress) ?? '';
  return {
    title: `${drop.name} · ${shop.name}`,
    description,
    imageUrl: image,
    pageUrl: `${origin}/drops/${encodeURIComponent(slug)}`,
    siteName: shop.name,
  };
}

const escapeHtml = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** The app's page with the preview's title, description and `og:`/`twitter:` tags written in. */
export function withSharePreview(html: string, preview: SharePreview): string {
  const meta = (key: 'property' | 'name', name: string, content: string) =>
    `<meta ${key}="${name}" content="${escapeHtml(content)}" />`;
  const tags = [
    meta('property', 'og:type', 'website'),
    meta('property', 'og:site_name', preview.siteName),
    meta('property', 'og:title', preview.title),
    meta('property', 'og:description', preview.description),
    meta('property', 'og:url', preview.pageUrl),
    ...(preview.imageUrl ? [meta('property', 'og:image', preview.imageUrl)] : []),
    meta('name', 'twitter:card', preview.imageUrl ? 'summary_large_image' : 'summary'),
  ].join('\n    ');
  return html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(preview.title)}</title>`)
    .replace(/<meta name="description" content="[^"]*" \/>/, () => meta('name', 'description', preview.description))
    .replace('</head>', () => `    ${tags}\n  </head>`);
}

/** The Firebase project the built page names in `<meta name="bd-firebase-project">`, or '' when it names none. */
export function firebaseProjectIn(html: string): string {
  return /<meta name="bd-firebase-project" content="([a-z0-9-]*)"/.exec(html)?.[1] ?? '';
}
