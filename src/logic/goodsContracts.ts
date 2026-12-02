/**
 * Requests and replies for the Goods screen (plan Sections 6 and 7, P3-T01): `goods.list`, `goods.save`,
 * `goods.uploadImage`, the recipe actions, `goods.reorder` and `goods.setFeatured`.
 */
import { z } from 'zod';
import { goodSchema, optionGroupSchema } from './model';
import { base64Length, JPEG_BASE64 } from './drive';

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
  /** Set by `goods.uploadImage`, or pasted into the Sheet by hand. */
  imageUrl: z.string(),
  /** The photo's Drive file ID; blank when there is no photo or only a pasted link. */
  imageFileId: z.string(),
  /** The recipe Google Doc in the baker's Drive; blank until "Make recipe Doc". */
  recipeDocId: z.string(),
  recipeUrl: z.string(),
  /** How much one batch of the recipe makes, for example 2 loaves. */
  yieldQty: z.number().nullable(),
  yieldUnit: z.string(),
  /** The baker's tags on this good, like Gluten free. */
  tagIds: z.array(z.string()),
  /** Show the recipe's ingredient names (never amounts) on the storefront. */
  showIngredients: z.boolean(),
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

export const goodsDataSchema = z.object({
  // Scripts older than 0.35.0 send goods without tags; read them as none.
  goods: z.array(goodRecordSchema.extend({ tagIds: z.array(z.string()).default([]), showIngredients: z.boolean().default(false) })),
  /** Every good's ingredients, in line order. */
  ingredients: z.array(ingredientSchema),
  categories: z.array(z.object({ categoryId: z.string(), name: z.string() })),
  /** Tags that are turned on, in the baker's order. */
  tags: z.array(z.object({ tagId: z.string(), name: z.string() })).default([]),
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
    options: z.array(optionGroupInput).max(10, 'A good can have up to 10 options.').default([]),
    availableDates: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24.')).max(60).default([]),
    availableWeekdays: z.array(z.number().int().min(0).max(6)).max(7).default([]),
    stockMode: z.enum(['none', 'total', 'per_date']).default('none'),
    stock: quantity,
    instantInvoice: z.boolean().default(false),
    allowInspirationPhotos: z.boolean().default(false),
    showIngredients: z.boolean().default(false),
    /** Left out keeps the Sheet's value. */
    featured: z.boolean().optional(),
  }),
});
export type GoodsSaveInput = z.input<typeof goodsSavePayload>['good'];

export const goodsSaveDataSchema = goodsDataSchema.extend({ goodId: z.string() });

/** The storefront goods (sellable and Active) in their new order; the rest keep their order after them. */
export const goodsReorderPayload = z.object({ goodIds: z.array(z.string().trim().min(1)).max(500) });

export const goodsSetFeaturedPayload = z.object({ goodId: z.string().trim().min(1), featured: z.boolean() });
export type GoodsSaveData = z.infer<typeof goodsSaveDataSchema>;

/** The largest photo the script accepts. The app shrinks photos to 1,600 px first, so most are well under 1 MB. */
export const MAX_PHOTO_BYTES = 4 * 1024 * 1024;

/** A JPEG photo for one saved good, as base64 without the `data:` prefix. JPEG base64 always starts with `/9j/`. */
export const goodsUploadImagePayload = z.object({
  goodId: z.string().trim().min(1),
  image: z
    .string()
    .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
    .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
});
export type GoodsUploadImageInput = z.infer<typeof goodsUploadImagePayload>;

export const MAX_INGREDIENTS = 60;

/** Replaces a good's ingredient list and yield. Amounts are plain numbers so the app can scale them. */
export const goodsSaveIngredientsPayload = z.object({
  goodId: z.string().trim().min(1),
  yieldQty: z.number().positive('The yield must be more than 0.').max(100_000).nullable().default(null),
  yieldUnit: z.string().trim().max(30, 'Keep the yield unit under 30 characters.').default(''),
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

/** `goods.createRecipeDoc` and `goods.recipePreview` both name one saved good. */
export const goodsRecipePayload = z.object({ goodId: z.string().trim().min(1) });

/** The recipe Doc as Google exports it. Only `RecipePreview` shows it, after DOMPurify. */
export const recipePreviewDataSchema = z.object({ html: z.string() });
export type RecipePreviewData = z.infer<typeof recipePreviewDataSchema>;

/** The largest exported Doc the script passes on; bigger ones open in Google Docs instead. */
export const MAX_RECIPE_HTML = 500_000;
