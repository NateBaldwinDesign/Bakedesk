/**
 * How the site's addresses fit together (SITE-04, D-226), from `site.config.json` in the project folder. A missing or
 * misspelled setting fails the tests, so a bad edit never ships.
 */
import { z } from 'zod';
import raw from '../site.config.json';

export const siteConfigSchema = z
  .object({
    /** Where the shop lives. Landing page links and moved addresses go here. */
    shopOrigin: z.string().regex(/^https:\/\/[a-z0-9.-]+$/, 'Use https:// and the host only, with no slash at the end'),
    /** Hosts that show the landing page at `/` instead of the shop. */
    landingHosts: z.array(z.string().regex(/^[a-z0-9.-]+$/)),
    /** While a drop is open, the landing page sends visitors straight to the shop. */
    redirectToOpenDrop: z.boolean(),
    /** How many goods the landing page's menu preview shows. */
    landingMenuPreview: z.number().int().min(1).max(24),
  })
  .strict();

export type SiteConfig = z.infer<typeof siteConfigSchema>;

export const SITE: SiteConfig = siteConfigSchema.parse(raw);
