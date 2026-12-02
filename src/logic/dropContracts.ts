/**
 * Drops (BK-02, D-082): a set of goods the baker sells for one pickup day, ordered only while the drop is open and
 * paid straight away instead of being reviewed as a request.
 */
import { z } from 'zod';

const dateText = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-19.');
const limit = z.number().int().positive().max(10_000).nullable();

/** A good in a drop. Blank limits fall back to the good's own; `qty` is how many the drop has in all. */
export const dropItemSchema = z.object({
  goodId: z.string().trim().min(1).max(64),
  minQty: limit,
  maxQty: limit,
  qty: limit,
});
export type DropItem = z.infer<typeof dropItemSchema>;

export const DROP_LIMITS = { name: 80, message: 500, goods: 30 } as const;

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
});
export type Drop = z.infer<typeof dropSchema>;

/** drops.list: every drop, newest pickup first, with how many of each good its orders hold. */
export const dropsListDataSchema = z.object({
  drops: z.array(dropSchema.extend({ ordered: z.record(z.string(), z.number().int().nonnegative()) })),
  today: dateText,
});
export type DropsListData = z.infer<typeof dropsListDataSchema>;

/** drops.save: a new drop has a blank ID. */
export const dropsSavePayload = z.object({
  dropId: z.string().max(64),
  name: z.string().trim().min(1, 'Give the drop a name.').max(DROP_LIMITS.name),
  message: z.string().trim().max(DROP_LIMITS.message),
  pickupDate: dateText,
  opensOn: dateText,
  closesOn: dateText,
  goods: z.array(dropItemSchema).min(1, 'Add at least one good.').max(DROP_LIMITS.goods),
  ended: z.boolean(),
});
export type DropsSaveInput = z.infer<typeof dropsSavePayload>;
