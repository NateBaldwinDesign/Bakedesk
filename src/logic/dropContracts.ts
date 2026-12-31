/**
 * Drops (BK-02, D-082): a set of goods the baker sells for one pickup day, ordered only while the drop is open and
 * reviewed as a request before the baker sends the full-amount invoice (D-175).
 */
import { heroIconsSchema } from './heroIcons';
import { z } from 'zod';
import { hexColorSchema } from './contracts';
import { base64Length, JPEG_BASE64 } from './drive';
import { DELIVERY_LIMITS, DROP_DELIVERY_CHOICES } from './delivery';
import { isDropSlug } from './drops';
import { MAX_PHOTO_BYTES } from './goodsContracts';
import { PICKUP_INSTRUCTIONS_MAX } from './pickupPlace';

const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-19.');
/** A 24-hour time like 14:30, or blank for none. */
const timeOrBlank = z.string().regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d)?$/, 'Use a time like 14:30.');
const limit = z.number().int().positive().max(10_000).nullable();

/**
 * A good in a drop. Blank limits fall back to the good's own; `qty` is how many the drop has in all. `featured` puts it
 * in the drop's own Featured items while the drop is open (DR-01).
 */
export const dropItemSchema = z.object({
  goodId: z.string().trim().min(1).max(64),
  minQty: limit,
  maxQty: limit,
  qty: limit,
  featured: z.boolean().default(false),
});
export type DropItem = z.infer<typeof dropItemSchema>;

export const DROP_LIMITS = { name: 80, message: 500, goods: 30 } as const;

/**
 * A drop's own colors (DR-02): the same choices as Appearance. Customer pages use them while the drop is open, and
 * the storefront's top strip uses them before it opens. Null means the shop's colors.
 */
export const dropColorsSchema = z.object({
  accent: hexColorSchema,
  tint: z.union([hexColorSchema, z.literal('none')]),
  exactLight: z.boolean(),
  exactDark: z.boolean(),
  /** Storefront section labels while the drop's colors show; `none` keeps the subtle text color. */
  secondary: z.union([hexColorSchema, z.literal('none')]).default('none'),
});
export type DropColors = z.infer<typeof dropColorsSchema>;

export const dropSchema = z.object({
  dropId: z.string(),
  name: z.string(),
  /** Shown above the drop's goods on the storefront while it's open. */
  message: z.string(),
  pickupDate: dateText,
  opensOn: dateText,
  closesOn: dateText,
  goods: z.array(dropItemSchema),
  ended: z.boolean(),
  /** The drop photo behind its hero on the storefront (DR-01), or ''. */
  photoUrl: z.string().default(''),
  colors: dropColorsSchema.nullable().default(null),
  /** The drop's own hero icons, or null for the shop's (SF-HEROICONS-01). */
  heroIcons: heroIconsSchema.nullish(),
  /** A test drop (TEST-01): customers never see it; it opens only through the test link. */
  test: z.boolean().optional(),
  /** Hides the storefront's farmstand section while this drop is open (SF-DROP-FARMSTAND-01). */
  hideFarmstand: z.boolean().optional(),
  /** The short name in the drop page's address, `/drops/{slug}` (SITE-02). Saved once, so shared links keep working. */
  slug: z.string().optional(),
  /** The pickup time, or its start when `pickupUntil` is set; blank for none (DROP-PICKUP-01). */
  pickupFrom: timeOrBlank.optional(),
  pickupUntil: timeOrBlank.optional(),
  /** The drop's own pickup instructions replace the shop's when on, even blank ones (DELIVERY-01). Admin only. */
  ownPickupInstructions: z.boolean().optional(),
  pickupInstructions: z.string().optional(),
  /** Delivery for this drop: the shop's setting, on, or off. A null fee (cents) or limit uses the shop's (DELIVERY-01). */
  delivery: z.enum(DROP_DELIVERY_CHOICES).optional(),
  deliveryFee: z.number().int().nonnegative().max(DELIVERY_LIMITS.fee).nullable().optional(),
  deliveryLimit: z.number().int().positive().max(DELIVERY_LIMITS.perDay).nullable().optional(),
  deliveryFrom: timeOrBlank.optional(),
  deliveryUntil: timeOrBlank.optional(),
});
export type Drop = z.infer<typeof dropSchema>;

/** drops.list: every drop, newest pickup first, with how many of each good its orders hold. */
export const dropsListDataSchema = z.object({
  drops: z.array(
    dropSchema.extend({
      ordered: z.record(z.string(), z.number().int().nonnegative()),
      /** Total sales in cents: recorded payments on the drop's orders, less refunds (DROP-SALES-01). Missing from older shop scripts. */
      sales: z.number().int().optional(),
    }),
  ),
  today: dateText,
});
export type DropsListData = z.infer<typeof dropsListDataSchema>;

/** drops.save: a new drop has a blank ID, or an ID the admin made with `isNew` (D-215); a resend changes that drop. */
export const dropsSavePayload = z.object({
  dropId: z.string().max(64),
  isNew: z.boolean().optional(),
  name: z.string().trim().min(1, 'Give the drop a name.').max(DROP_LIMITS.name),
  message: z.string().trim().max(DROP_LIMITS.message),
  pickupDate: dateText,
  opensOn: dateText,
  closesOn: dateText,
  goods: z.array(dropItemSchema).min(1, 'Add at least one good.').max(DROP_LIMITS.goods),
  ended: z.boolean(),
  colors: dropColorsSchema.nullable().default(null),
  heroIcons: heroIconsSchema.nullish(),
  test: z.boolean().optional(),
  hideFarmstand: z.boolean().optional(),
  /** Missing (an older app) keeps the saved times (DROP-PICKUP-01). */
  pickupFrom: timeOrBlank.optional(),
  pickupUntil: timeOrBlank.optional(),
  /** The drop's own pickup instructions replace the shop's when on, even blank ones (DELIVERY-01). Admin only. */
  ownPickupInstructions: z.boolean().optional(),
  pickupInstructions: z.string().trim().max(PICKUP_INSTRUCTIONS_MAX, 'Keep pickup instructions to 500 characters or fewer.').optional(),
  /** Delivery for this drop: the shop's setting, on, or off. A null fee (cents) or limit uses the shop's (DELIVERY-01). */
  delivery: z.enum(DROP_DELIVERY_CHOICES).optional(),
  deliveryFee: z.number().int().nonnegative().max(DELIVERY_LIMITS.fee, 'Use a delivery fee of $500 or less.').nullable().optional(),
  deliveryLimit: z.number().int().positive().max(DELIVERY_LIMITS.perDay, 'Use a delivery limit of 500 or fewer.').nullable().optional(),
  deliveryFrom: timeOrBlank.optional(),
  deliveryUntil: timeOrBlank.optional(),
  /** The drop page's short name (SITE-02); blank or missing keeps the saved one, or makes one from the name. */
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .refine((slug) => slug === '' || isDropSlug(slug), 'Use only letters, numbers and dashes in the page address, like holiday-pies-2026.')
    .optional(),
});
export type DropsSaveInput = z.input<typeof dropsSavePayload>;

/** drops.uploadPhoto: a JPEG for the drop's hero, as base64 without the `data:` prefix (DR-01). */
export const dropsUploadPhotoPayload = z.object({
  dropId: z.string().trim().min(1),
  image: z
    .string()
    .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
    .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
});
export type DropsUploadPhotoInput = z.infer<typeof dropsUploadPhotoPayload>;

export const dropsRemovePhotoPayload = z.object({ dropId: z.string().trim().min(1) });
/** `drops.delete` (DROP-DELETE-01). */
export const dropsDeletePayload = z.object({ dropId: z.string().trim().min(1) });
