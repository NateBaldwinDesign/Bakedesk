/**
 * Requests and replies for the setup-data actions (plan Section 6): categories, FAQ, adjustments, blocked dates,
 * `settings.save` and `system.checkUpdate`. Kept apart from contracts.ts so pages that don't use them
 * don't download them (D-033).
 */
import { z } from 'zod';
import { logoMaskSchema } from './headerLogo';
import { base64Length, JPEG_BASE64, PNG_BASE64 } from './drive';
import { MAX_PHOTO_BYTES } from './goodsContracts';

const name = z.string().trim().min(1, 'Add a name.').max(80, 'Keep the name under 80 characters.');
const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-24.');

export const categorySchema = z.object({
  categoryId: z.string(),
  name: z.string(),
  description: z.string(),
  sort: z.number().int(),
  active: z.boolean(),
});
export type CategoryRecord = z.infer<typeof categorySchema>;
export const categoriesDataSchema = z.object({ categories: z.array(categorySchema) });
export type CategoriesData = z.infer<typeof categoriesDataSchema>;

/** Leave out `categoryId` to add a category; include it to change one. */
export const categorySavePayload = z.object({
  category: z.object({
    categoryId: z.string().trim().min(1).optional(),
    name,
    description: z.string().trim().max(500, 'Keep the description under 500 characters.').default(''),
    sort: z.number().int().min(0).optional(),
    active: z.boolean().default(true),
  }),
});

/** Every category's ID, in the new order. */
export const categoriesReorderPayload = z.object({ categoryIds: z.array(z.string().trim().min(1)).max(200) });

/** A tag the baker puts on goods, like Gluten free, so customers can filter the menu. */
export const tagSchema = z.object({
  tagId: z.string(),
  name: z.string(),
  sort: z.number().int(),
  active: z.boolean(),
});
export type TagRecord = z.infer<typeof tagSchema>;
export const tagsDataSchema = z.object({ tags: z.array(tagSchema) });
export type TagsData = z.infer<typeof tagsDataSchema>;

/** Leave out `tagId` to add a tag; include it to change one. New tags go to the end. */
export const tagSavePayload = z.object({
  tag: z.object({
    tagId: z.string().trim().min(1).optional(),
    name: z.string().trim().min(1, 'Add a name.').max(40, 'Keep the name under 40 characters.'),
    active: z.boolean().default(true),
  }),
});

/** Every tag's ID, in the new order. */
export const tagsReorderPayload = z.object({ tagIds: z.array(z.string().trim().min(1)).max(200) });

export const faqSchema = z.object({
  faqId: z.string(),
  question: z.string(),
  answer: z.string(),
  sort: z.number().int(),
  active: z.boolean(),
});
export type FaqRecord = z.infer<typeof faqSchema>;
export const faqDataSchema = z.object({ faq: z.array(faqSchema) });
export type FaqData = z.infer<typeof faqDataSchema>;

/** Leave out `faqId` to add a question; include it to change one. New questions go to the end. */
export const faqSavePayload = z.object({
  faq: z.object({
    faqId: z.string().trim().min(1).optional(),
    question: z.string().trim().min(1, 'Add the question.').max(200, 'Keep the question under 200 characters.'),
    answer: z.string().trim().min(1, 'Add the answer.').max(2000, 'Keep the answer under 2,000 characters.'),
    active: z.boolean().default(true),
  }),
});

/** Every question's ID, in the new order. */
export const faqReorderPayload = z.object({ faqIds: z.array(z.string().trim().min(1)).max(200) });

export const adjustmentSchema = z.object({
  adjId: z.string(),
  name: z.string(),
  kind: z.enum(['tax', 'fee', 'discount']),
  mode: z.enum(['flat', 'percent']),
  /** Cents when flat; a percent such as 8.25 when percent. */
  amount: z.number().nonnegative(),
  taxable: z.boolean(),
  couponCode: z.string(),
  active: z.boolean(),
  autoApply: z.boolean(),
});
export type AdjustmentRecord = z.infer<typeof adjustmentSchema>;
export const adjustmentsDataSchema = z.object({ adjustments: z.array(adjustmentSchema) });
export type AdjustmentsData = z.infer<typeof adjustmentsDataSchema>;

/** Leave out `adjId` to add an adjustment; include it to change one. */
export const adjustmentSavePayload = z.object({
  adjustment: z.object({
    adjId: z.string().trim().min(1).optional(),
    name,
    kind: z.enum(['tax', 'fee', 'discount']),
    mode: z.enum(['flat', 'percent']),
    amount: z.number().positive('The amount must be more than zero.'),
    taxable: z.boolean().default(false),
    couponCode: z.string().trim().toUpperCase().default(''),
    active: z.boolean().default(true),
    autoApply: z.boolean().default(false),
  }),
});

export const blockedDateSchema = z.object({ date: z.string(), reason: z.string() });
export type BlockedDate = z.infer<typeof blockedDateSchema>;
export const blockedDataSchema = z.object({ blockedDates: z.array(blockedDateSchema) });
export type BlockedData = z.infer<typeof blockedDataSchema>;

/** Blocks a date (or changes its reason); `remove: true` opens it again. */
export const blockedSavePayload = z.object({
  date: dateText,
  reason: z.string().trim().max(200, 'Keep the reason under 200 characters.').default(''),
  remove: z.boolean().default(false),
});

/** Settings to change, by Settings key, in the Sheet's own text form (amounts in dollars like 25.00). */
export const settingsSavePayload = z.object({
  values: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])),
});

/** The shop logo is small; the app shrinks it before sending. */
export const MAX_LOGO_BYTES = 1024 * 1024;

/** A new shop logo. PNG keeps see-through backgrounds; the app turns SVG logos into PNG first. */
export const settingsUploadLogoPayload = z.object({
  image: z
    .string()
    .max(base64Length(MAX_LOGO_BYTES), 'That logo is too big. Try a smaller one.')
    .refine((image) => JPEG_BASE64.test(image) || PNG_BASE64.test(image), 'The logo must be a JPEG, PNG or SVG image.'),
  /** For an SVG logo, a small see-through PNG of its shape, so the header can show it in one color (SF-HEADER-03). */
  mask: logoMaskSchema.optional(),
});
export type SettingsUploadLogoInput = z.infer<typeof settingsUploadLogoPayload>;

/** The storefront hero image (SF-02), saved as `cover_file_id`. The app shrinks it to a JPEG before sending. */
export const settingsUploadHeroPayload = z.object({
  image: z
    .string()
    .max(base64Length(MAX_PHOTO_BYTES), 'That photo is too big. Try a smaller one.')
    .regex(JPEG_BASE64, 'The photo must be a JPEG image.'),
});
export type SettingsUploadHeroInput = z.infer<typeof settingsUploadHeroPayload>;

/** The photo beside Our story (SF-R06), saved as `about_image_file_id`. Same rules as the hero image. */
export const settingsUploadAboutPhotoPayload = settingsUploadHeroPayload;

export const checkUpdateDataSchema = z.object({
  scriptVersion: z.string(),
  /** The Sheet layout this script expects, and the one the Sheet's Settings says it has. */
  schemaVersion: z.number().int(),
  sheetSchemaVersion: z.string(),
  /** True when a tab, column or Settings row is missing, so running setup would add it. */
  sheetNeedsSetup: z.boolean(),
});
export type CheckUpdateData = z.infer<typeof checkUpdateDataSchema>;

/** How many more customer emails Gmail allows today (about 100 a day on a regular Gmail account). */
export const emailsTodayDataSchema = z.object({ left: z.number().int().min(0) });
export type EmailsTodayData = z.infer<typeof emailsTodayDataSchema>;
