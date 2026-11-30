/**
 * Requests and replies for the Goods screen (plan Sections 6 and 7, P3-T01 part 1): `goods.list` and `goods.save`.
 * Photos, recipes, featured goods and reordering come with later cards; `goods.save` never touches those columns.
 */
import { z } from 'zod';
import { goodSchema, optionGroupSchema } from './model';

export const GOOD_STATUSES = ['Active', 'Hidden', 'Archived'] as const;
export type GoodStatus = (typeof GOOD_STATUSES)[number];

/** A good as the Goods screen shows and edits it: everything the order logic needs, plus the catalog details. */
export const goodRecordSchema = goodSchema.extend({
  description: z.string(),
  allergens: z.string(),
  internalNotes: z.string(),
  instantInvoice: z.boolean(),
  allowInspirationPhotos: z.boolean(),
  featured: z.boolean(),
  sort: z.number().int(),
  /** Read only here; set by the photo upload in a later card, or pasted into the Sheet. */
  imageUrl: z.string(),
});
export type GoodRecord = z.infer<typeof goodRecordSchema>;

export const goodsDataSchema = z.object({
  goods: z.array(goodRecordSchema),
  categories: z.array(z.object({ categoryId: z.string(), name: z.string() })),
});
export type GoodsData = z.infer<typeof goodsDataSchema>;

const MAX_CENTS = 1_000_000;
const quantity = z.number().int().min(0).max(10_000).nullable().default(null);
const longText = (limit: number) =>
  z.string().trim().max(limit, `Keep it under ${limit.toLocaleString('en-US')} characters.`).default('');

const optionGroupInput = z.object({
  name: z.string().trim().min(1, 'Give each option a name, like Flavor.').max(40, 'Keep option names under 40 characters.'),
  required: z.boolean(),
  choices: z
    .array(
      z.object({
        label: z.string().trim().min(1, 'Give each choice a name.').max(60, 'Keep choice names under 60 characters.'),
        priceChange: z.number().int().min(-MAX_CENTS).max(MAX_CENTS),
      }),
    )
    .min(1, 'Each option needs at least one choice.')
    .max(20, 'An option can have up to 20 choices.'),
}) satisfies z.ZodType<z.infer<typeof optionGroupSchema>>;

/** Leave out `goodId` to add a good; include it to change one. New goods go to the end of the storefront. */
export const goodsSavePayload = z.object({
  good: z.object({
    goodId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1, 'Add a name.').max(80, 'Keep the name under 80 characters.'),
    description: longText(2000),
    categoryId: z.string().trim().default(''),
    allergens: longText(300),
    internalNotes: longText(2000),
    sellable: z.boolean().default(true),
    status: z.enum(GOOD_STATUSES).default('Active'),
    priceType: z.enum(['fixed', 'variable', 'none']).default('fixed'),
    /** Cents; needed when the price type is fixed. */
    price: z.number().int().min(0).max(MAX_CENTS).nullable().default(null),
    unitLabel: z.string().trim().max(30, 'Keep the unit under 30 characters.').default(''),
    piecesPerUnit: quantity,
    minQty: quantity,
    maxQty: quantity,
    qtyStep: z.number().int().min(1).max(1000).nullable().default(null),
    options: z.array(optionGroupInput).max(10, 'A good can have up to 10 options.').default([]),
    availableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24.')).max(60).default([]),
    availableWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    stockMode: z.enum(['none', 'total', 'per_date']).default('none'),
    stock: quantity,
    instantInvoice: z.boolean().default(false),
    allowInspirationPhotos: z.boolean().default(false),
  }),
});
export type GoodsSaveInput = z.input<typeof goodsSavePayload>['good'];

export const goodsSaveDataSchema = goodsDataSchema.extend({ goodId: z.string() });
export type GoodsSaveData = z.infer<typeof goodsSaveDataSchema>;
