/**
 * Google AdSense on blog posts (BLOG-23, D-251). Ads stay off until the baker switches them on, and only show when both
 * IDs are saved. The IDs are checked against Google's exact shapes here, before they can ever reach a page's HTML.
 */
import { z } from 'zod';

/** Google's publisher ID: `ca-pub-` then 16 digits. */
const PUBLISHER_ID = /^ca-pub-\d{16}$/;
/** An ad unit's ID ("data-ad-slot"): only digits. */
const AD_SLOT_ID = /^\d{1,20}$/;

export const isPublisherId = (text: string): boolean => PUBLISHER_ID.test(text);
export const isAdSlotId = (text: string): boolean => AD_SLOT_ID.test(text);

/** Tidies a pasted publisher ID: no spaces, lowercase, and `pub-…` (how ads.txt writes it) gets its `ca-` back. */
export const publisherIdFrom = (text: string): string => {
  const id = text.trim().toLowerCase();
  return id.startsWith('pub-') ? `ca-${id}` : id;
};

export interface BlogAds {
  /** The baker's Ads switch. Off until Google approves the site. */
  on: boolean;
  publisherId: string;
  slotId: string;
}

export const NO_BLOG_ADS: BlogAds = { on: false, publisherId: '', slotId: '' };

export const blogAdsSchema = z.object({
  on: z.boolean().default(false),
  publisherId: z.string().default(''),
  slotId: z.string().default(''),
});

/** True only when ads may show: switched on, with both IDs in Google's shapes. */
export const adsActive = (ads: BlogAds): boolean => ads.on && isPublisherId(ads.publisherId) && isAdSlotId(ads.slotId);

/** Google's own fingerprint for its ads.txt line. */
const GOOGLE_ADS_TXT_ID = 'f08c47fec0942fa0';

/** The site's `ads.txt`: Google's one line for the publisher ID, or null without a valid one. */
export const adsTxt = (publisherId: string): string | null =>
  isPublisherId(publisherId) ? `google.com, ${publisherId.slice('ca-'.length)}, DIRECT, ${GOOGLE_ADS_TXT_ID}\n` : null;

const PUBLISHER_HINT = 'The publisher ID looks like ca-pub- and 16 numbers. Copy it from AdSense, Account > Settings > Account information.';
const SLOT_HINT = 'The ad unit ID is only numbers. Copy it from AdSense, Ads > By ad unit.';

/** `blog.saveAds`: the Settings > Ads page. Blank IDs are fine while ads are off. */
export const blogAdsSavePayload = z
  .object({
    on: z.boolean(),
    publisherId: z.string().max(40).transform(publisherIdFrom),
    slotId: z.string().max(40).transform((text) => text.trim()),
  })
  .superRefine((ads, context) => {
    if (ads.publisherId === '' && ads.on) context.addIssue({ code: 'custom', path: ['publisherId'], message: 'Add your publisher ID before turning ads on.' });
    else if (ads.publisherId !== '' && !isPublisherId(ads.publisherId)) context.addIssue({ code: 'custom', path: ['publisherId'], message: PUBLISHER_HINT });
    if (ads.slotId === '' && ads.on) context.addIssue({ code: 'custom', path: ['slotId'], message: 'Add your ad unit ID before turning ads on.' });
    else if (ads.slotId !== '' && !isAdSlotId(ads.slotId)) context.addIssue({ code: 'custom', path: ['slotId'], message: `Use only numbers. ${SLOT_HINT}` });
  });
export type BlogAdsSavePayload = z.infer<typeof blogAdsSavePayload>;
