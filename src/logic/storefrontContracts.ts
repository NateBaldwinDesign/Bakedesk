/**
 * The public storefront reply (plan Section 10.1, P5-T01): `storefront.get`. Anyone can call it, so it
 * carries only what customers may see: never internal notes, recipes, payment handles or other customers.
 */
import { z } from 'zod';
import { shopThemeSchema } from './contracts';
import { goodSchema } from './model';

/** "Only N left" shows at this many or fewer. */
export const LOW_STOCK = 5;

/** A good as customers see it. `stockLeft` is set only for goods with one running total of stock. */
export const publicGoodSchema = goodSchema
  .omit({ status: true, sellable: true, stock: true, piecesPerUnit: true })
  .extend({
    description: z.string(),
    allergens: z.string(),
    imageUrl: z.string(),
    featured: z.boolean(),
    allowInspirationPhotos: z.boolean(),
    stockLeft: z.number().int().nonnegative().nullable(),
  });
export type PublicGood = z.infer<typeof publicGoodSchema>;

export const socialLinkSchema = z.object({ label: z.string(), url: z.string() });

export const storefrontDataSchema = z.object({
  shop: z.object({
    name: z.string(),
    tagline: z.string(),
    /** Blank when the announcement is off. */
    announcement: z.string(),
    paused: z.boolean(),
    currency: z.string(),
    logoUrl: z.string(),
    coverUrl: z.string(),
    aboutText: z.string(),
    aboutImageUrl: z.string(),
    policiesText: z.string(),
    contactEmail: z.string(),
    contactPhone: z.string(),
    socialLinks: z.array(socialLinkSchema),
  }),
  theme: shopThemeSchema,
  categories: z.array(z.object({ categoryId: z.string(), name: z.string(), description: z.string() })),
  goods: z.array(publicGoodSchema),
  faq: z.array(z.object({ faqId: z.string(), question: z.string(), answer: z.string() })),
});
export type StorefrontData = z.infer<typeof storefrontDataSchema>;
