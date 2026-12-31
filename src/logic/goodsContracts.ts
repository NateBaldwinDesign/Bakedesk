/**
 * Requests and replies for the Goods screen (plan Sections 6 and 7, P3-T01): `goods.list`, `goods.save`,
 * the photo and recipe actions, `goods.reorder`, `goods.setFeatured` and `goods.bulkUpdate`.
 */
import { z } from 'zod';
import { goodSchema } from './model';
import { base64Length, JPEG_BASE64 } from './drive';
import { goodPhotoListSchema, photoUrlSchema, photoUrlsSchema } from './goodPhotos';
import { goodOptionsSchema } from './goodOptions';
import { MAX_RECIPE_TEXT } from './recipe';
import { recipeMinutesSchema } from './postRecipe';
import { MAX_PHOTO_BYTES } from './contracts';

export const GOOD_STATUSES = ['Active', 'Hidden', 'Archived'] as const;
/**
 * A box is a good made of other goods at set quantities (BOX-01). An add-on is an extra a customer can
 * choose on the goods and boxes that offer it; it is never sold on its own (ADDON-01).
 */
export const GOOD_KINDS = ['good', 'box', 'addon'] as const;
/** The most add-ons one good or box can offer. */
export const MAX_ADDON_OPTIONS = 10;
export type GoodKind = (typeof GOOD_KINDS)[number];
export type GoodStatus = (typeof GOOD_STATUSES)[number];

/** A good as the Goods screen shows and edits it: everything the order logic needs, plus the catalog details. */
export const goodRecordSchema = goodSchema.extend({
  kind: z.enum(GOOD_KINDS),
  description: z.string(),
  allergens: z.string(),
  internalNotes: z.string(),
  instantInvoice: z.boolean(),
  allowInspirationPhotos: z.boolean(),
  /** Missing on older scripts means customers cannot leave an item note. */
  allowCustomerNotes: z.boolean().optional(),
  /** Can't be left at the door, like a cake or cookie boxes (DELIVERY-01). Missing on older scripts means it can. */
  handToCustomer: z.boolean().optional(),
  featured: z.boolean(),
  sort: z.number().int(),
  /** The cover photo, synchronized with the first gallery photo or pasted into an older Sheet row. */
  imageUrl: z.string(),
  /** The photo's Drive file ID; blank when there is no photo or only a pasted link. */
  imageFileId: z.string(),
  /** Ordered photos; absent on older scripts/rows. First is the cover. */
  images: goodPhotoListSchema.optional(),
  /** The recipe Google Doc in the baker's Drive; blank until "Make recipe Doc". */
  recipeDocId: z.string(),
  recipeUrl: z.string(),
  /** The recipe's steps (one per line, "## " lines are headings) and notes, kept in BakeDesk (FB-11). Missing on older scripts. */
  recipeMethod: z.string().optional(),
  recipeNotes: z.string().optional(),
  /** How much one batch of the recipe makes, for example 2 loaves. */
  yieldQty: z.number().nullable(),
  yieldUnit: z.string(),
  /** How long the recipe takes to prepare and to bake, in minutes, for a blog post's recipe card (RECIPE-LINK-01). Missing on older scripts. */
  prepMinutes: z.number().nullable().optional(),
  bakeMinutes: z.number().nullable().optional(),
  /** The baker's tags on this good, like Gluten free. */
  tagIds: z.array(z.string()),
  /** Show the recipe's ingredient names (never amounts) on the storefront. */
  showIngredients: z.boolean(),
  /** The add-ons this good or box offers, in the baker's order. Always empty on an add-on. */
  addOnIds: z.array(z.string()),
  /** An add-on every customer gets free with each one ordered; they can't take it off (ADDON-02). Only on add-ons. */
  alwaysIncluded: z.boolean().optional(),
});
export type GoodRecord = z.infer<typeof goodRecordSchema>;

/** One row of the RecipeIngredients tab. */
export const ingredientSchema = z.object({
  goodId: z.string(),
  lineNo: z.number().int(),
  ingredient: z.string(),
  qty: z.number().nullable(),
  unit: z.string(),
  note: z.string(),
});
export type Ingredient = z.infer<typeof ingredientSchema>;

/** One row of the BoxContents tab: `qty` of a good in every box (BOX-01). */
export const boxLineSchema = z.object({
  boxId: z.string(),
  lineNo: z.number().int(),
  goodId: z.string(),
  qty: z.number().int().min(1),
});
export type BoxLine = z.infer<typeof boxLineSchema>;

export const goodsDataSchema = z.object({
  /** Only scripts with the new photo actions advertise support. */
  photoGallery: z.boolean().optional(),
  // Scripts older than 0.35.0 send goods without tags; read them as none.
  goods: z.array(
    goodRecordSchema.extend({
      kind: z.enum(GOOD_KINDS).default('good'),
      tagIds: z.array(z.string()).default([]),
      showIngredients: z.boolean().default(false),
      addOnIds: z.array(z.string()).default([]),
    }),
  ),
  /** Every good's ingredients, in line order. */
  ingredients: z.array(ingredientSchema),
  /** What is in every box, in line order. Scripts older than 0.59.0 send none. */
  boxContents: z.array(boxLineSchema).default([]),
  categories: z.array(z.object({ categoryId: z.string(), name: z.string() })),
  /** Tags that are turned on, in the baker's order. */
  tags: z.array(z.object({ tagId: z.string(), name: z.string() })).default([]),
});
export type GoodsData = z.infer<typeof goodsDataSchema>;

const MAX_CENTS = 1_000_000;
const quantity = z.number().int().min(0).max(10_000).nullable().default(null);
const longText = (limit: number) =>
  z.string().trim().max(limit, `Keep it under ${limit.toLocaleString('en-US')} characters.`).default('');

/**
 * Leave out `goodId` to add a good, or send a new ID with `isNew`; include an existing one to change it.
 * New goods go to the end of the storefront.
 */
export const goodsSavePayload = z.object({
  good: z.object({
    goodId: z.string().trim().min(1).optional(),
    /** Adding a good with an ID the admin made (D-215). Sent again after a lost answer, it changes that same good. */
    isNew: z.boolean().optional(),
    /** Only read when adding; a good can't become a box later. */
    kind: z.enum(GOOD_KINDS).default('good'),
    name: z.string().trim().min(1, 'Add a name.').max(80, 'Keep the name under 80 characters.'),
    description: longText(2000),
    categoryId: z.string().trim().default(''),
    tagIds: z.array(z.string().trim().min(1)).max(20, 'A good can have up to 20 tags.').default([]),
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
    /** One required choice at the good's price. Left out preserves the saved options. */
    options: goodOptionsSchema.optional(),
    availableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24.')).max(60).default([]),
    availableWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    stockMode: z.enum(['none', 'total', 'per_date']).default('none'),
    stock: quantity,
    instantInvoice: z.boolean().default(false),
    allowInspirationPhotos: z.boolean().default(false),
    allowCustomerNotes: z.boolean().default(false),
    /** Left out keeps the Sheet's value. */
    handToCustomer: z.boolean().optional(),
    showIngredients: z.boolean().default(false),
    /** Left out keeps the Sheet's value. */
    featured: z.boolean().optional(),
    /** The add-ons a good or box offers, in order. Left out keeps the Sheet's value. */
    addOnIds: z
      .array(z.string().trim().min(1))
      .max(MAX_ADDON_OPTIONS, `A good can offer up to ${MAX_ADDON_OPTIONS} add-ons.`)
      .refine((ids) => new Set(ids).size === ids.length, 'Each add-on can be added once.')
      .optional(),
    /** An add-on only: a free gift that comes with every one ordered (ADDON-02). Saved at $0. */
    alwaysIncluded: z.boolean().optional(),
  }),
});
export type GoodsSaveInput = z.input<typeof goodsSavePayload>['good'];

export const goodsSaveDataSchema = goodsDataSchema.extend({ goodId: z.string() });

/** The storefront goods (sellable and Active) in their new order; the rest keep their order after them. */
export const goodsReorderPayload = z.object({ goodIds: z.array(z.string().trim().min(1)).max(500) });

export const goodsSetFeaturedPayload = z.object({ goodId: z.string().trim().min(1), featured: z.boolean() });
/** Deletes an archived good or box for good (GOODS-DELETE-01). */
export const goodsDeletePayload = z.object({ goodId: z.string().trim().min(1) });
export type GoodsSaveData = z.infer<typeof goodsSaveDataSchema>;

/** The most goods one bulk edit changes (GOODS-BULK-01). */
export const MAX_BULK_GOODS = 500;
export const MAX_GOOD_TAGS = 20;

const tagIdList = z.array(z.string().trim().min(1)).max(MAX_GOOD_TAGS);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24.');

/**
 * What a bulk edit changes. Every part is optional: anything left out stays as it is on each good.
 * Min, max and step are separate so one can change without the others.
 */
export const goodsBulkChangesSchema = z
  .object({
    tags: z
      .discriminatedUnion('mode', [
        z.object({ mode: z.literal('addRemove'), add: tagIdList.default([]), remove: tagIdList.default([]) }),
        z.object({ mode: z.literal('replace'), tagIds: tagIdList }),
      ])
      .optional(),
    categoryId: z.string().trim().optional(),
    sellable: z.boolean().optional(),
    featured: z.boolean().optional(),
    status: z.enum(GOOD_STATUSES).optional(),
    minQty: z.number().int().min(0).max(10_000).optional(),
    maxQty: z.number().int().min(0).max(10_000).optional(),
    qtyStep: z.number().int().min(1).max(1000).optional(),
    stock: z
      .object({ stockMode: z.enum(['none', 'total', 'per_date']), stock: z.number().int().min(0).max(10_000).nullable().default(null) })
      .refine((value) => value.stockMode === 'none' || value.stock !== null, 'Add how many you can make, or turn off the stock limit.')
      .optional(),
    offerOn: z
      .discriminatedUnion('when', [
        z.object({ when: z.literal('any') }),
        z.object({ when: z.literal('weekdays'), weekdays: z.array(z.number().int().min(0).max(6)).min(1, 'Pick at least one day of the week.').max(7) }),
        z.object({ when: z.literal('dates'), dates: z.array(isoDate).min(1, 'Add at least one date.').max(60) }),
      ])
      .optional(),
    price: z
      .object({
        priceType: z.enum(['fixed', 'variable', 'none']),
        price: z.number().int().min(0).max(MAX_CENTS).nullable().default(null),
        /** Left out keeps each good's unit. */
        unitLabel: z.string().trim().max(30, 'Keep the unit under 30 characters.').optional(),
      })
      .refine((value) => value.priceType !== 'fixed' || value.price !== null, 'Add a price, or choose "Price set per order".')
      .optional(),
    allergens: z.string().trim().max(300, 'Keep it under 300 characters.').optional(),
    allowInspirationPhotos: z.boolean().optional(),
    showIngredients: z.boolean().optional(),
  })
  .refine((changes) => Object.values(changes).some((value) => value !== undefined), 'Choose something to change.');
export type GoodsBulkChanges = z.infer<typeof goodsBulkChangesSchema>;
export type GoodsBulkChangesInput = z.input<typeof goodsBulkChangesSchema>;

export const goodsBulkUpdatePayload = z.object({
  goodIds: z
    .array(z.string().trim().min(1))
    .min(1, 'Select at least one good.')
    .max(MAX_BULK_GOODS, `Change up to ${MAX_BULK_GOODS} goods at a time.`),
  changes: goodsBulkChangesSchema,
});

export const goodsBulkUpdateDataSchema = goodsDataSchema.extend({
  /** Goods that were changed. */
  changed: z.array(z.string()),
  /** Goods left as they were, with the reason in plain words. */
  skipped: z.array(z.object({ goodId: z.string(), name: z.string(), reason: z.string() })),
});
export type GoodsBulkUpdateData = z.infer<typeof goodsBulkUpdateDataSchema>;

export { MAX_PHOTO_BYTES };

/** A JPEG photo for one saved good, as base64 without the `data:` prefix. JPEG base64 always starts with `/9j/`. */
export const goodsUploadImagePayload = z.object({
  goodId: z.string().trim().min(1),
  image: z
    .string()
    .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
    .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
});
export type GoodsUploadImageInput = z.infer<typeof goodsUploadImagePayload>;

export const goodsRemoveImagePayload = z.object({
  goodId: z.string().trim().min(1),
  url: photoUrlSchema,
  expected: photoUrlsSchema,
});
export const goodsReorderImagesPayload = z.object({
  goodId: z.string().trim().min(1),
  urls: photoUrlsSchema,
  expected: photoUrlsSchema,
});

export const MAX_BOX_LINES = 20;

/** Replaces what is in a box. Each good appears once, with how many of it go in every box. */
export const goodsSaveBoxPayload = z.object({
  goodId: z.string().trim().min(1),
  contents: z
    .array(
      z.object({
        goodId: z.string().trim().min(1, 'Choose a good.'),
        qty: z.number().int('Use a whole number.').min(1, 'Put at least 1 in the box.').max(1000),
      }),
    )
    .max(MAX_BOX_LINES, `A box can hold up to ${MAX_BOX_LINES} different goods.`),
});
export type GoodsSaveBoxInput = z.input<typeof goodsSaveBoxPayload>;

export const MAX_INGREDIENTS = 60;

/** Replaces a good's ingredient list and yield. Amounts are plain numbers so the app can scale them. */
export const goodsSaveIngredientsPayload = z.object({
  goodId: z.string().trim().min(1),
  yieldQty: z.number().positive('The yield must be more than 0.').max(100_000).nullable().default(null),
  yieldUnit: z.string().trim().max(30, 'Keep the yield unit under 30 characters.').default(''),
  /** Left out keeps what's saved, so an older admin never clears them (RECIPE-LINK-01). */
  prepMinutes: recipeMinutesSchema.optional(),
  bakeMinutes: recipeMinutesSchema.optional(),
  ingredients: z
    .array(
      z.object({
        ingredient: z.string().trim().min(1, 'Name each ingredient.').max(80, 'Keep ingredient names under 80 characters.'),
        qty: z.number().min(0).max(1_000_000).nullable().default(null),
        unit: z.string().trim().max(20, 'Keep units under 20 characters.').default(''),
        note: z.string().trim().max(200, 'Keep notes under 200 characters.').default(''),
      }),
    )
    .max(MAX_INGREDIENTS, `A recipe can have up to ${MAX_INGREDIENTS} ingredients.`),
});
export type GoodsSaveIngredientsInput = z.input<typeof goodsSaveIngredientsPayload>;

/** Renames an ingredient in every recipe that uses it, ignoring capitals and spaces (INGREDIENTS-01). */
export const goodsRenameIngredientPayload = z.object({
  from: z.string().trim().min(1, 'Name the ingredient to change.').max(80),
  to: z.string().trim().min(1, 'Name the new ingredient.').max(80, 'Keep ingredient names under 80 characters.'),
});
export type GoodsRenameIngredientInput = z.input<typeof goodsRenameIngredientPayload>;
/** The whole goods list, plus how many goods changed. */
export const goodsRenameIngredientDataSchema = goodsDataSchema.extend({ changedGoods: z.number().int().min(0) });
export type GoodsRenameIngredientData = z.infer<typeof goodsRenameIngredientDataSchema>;

/** `goods.createRecipeDoc` and `goods.recipePreview` both name one saved good. */
export const goodsRecipePayload = z.object({ goodId: z.string().trim().min(1) });

const recipeText = (label: string) =>
  z.string().trim().max(MAX_RECIPE_TEXT, `Keep the ${label} under ${MAX_RECIPE_TEXT.toLocaleString('en-US')} characters.`).default('');

/** Saves a good's method and notes in BakeDesk (FB-11). */
export const goodsSaveRecipeTextPayload = z.object({
  goodId: z.string().trim().min(1),
  method: recipeText('method'),
  notes: recipeText('notes'),
});
export type GoodsSaveRecipeTextInput = z.input<typeof goodsSaveRecipeTextPayload>;

/** The method and notes read out of a good's recipe Doc, for the baker to check before saving (FB-11). */

/** The recipe Doc as Google exports it. Only `RecipePreview` shows it, after DOMPurify. */
export const recipePreviewDataSchema = z.object({ html: z.string() });
export type RecipePreviewData = z.infer<typeof recipePreviewDataSchema>;

/** The largest exported Doc the script passes on; bigger ones open in Google Docs instead. */
export const MAX_RECIPE_HTML = 500_000;
