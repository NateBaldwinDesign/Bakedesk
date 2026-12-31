/**
 * Delivery rules (DELIVERY-01): whether a drop or a regular request offers it, what it costs, and the notes customers
 * agree to. The shop script decides; the browser only shows the result.
 */
import { z } from 'zod';

export const DELIVERY_LIMITS = { notes: 8, note: 300, fee: 50_000, perDay: 500, address: 200 } as const;

/** `notHome` marks the note about leaving an order at the door, which hand-over orders swap for `HAND_OVER_NOTE`. */
export const deliveryNoteSchema = z.object({ text: z.string().trim().min(1).max(DELIVERY_LIMITS.note), notHome: z.boolean().optional() });
export type DeliveryNote = z.infer<typeof deliveryNoteSchema>;
export const deliveryNotesSchema = z.array(deliveryNoteSchema).max(DELIVERY_LIMITS.notes);

export const DEFAULT_DELIVERY_NOTES: DeliveryNote[] = [
  { text: 'Delivery times are our best estimate. Traffic and ovens sometimes have their own plans!' },
  { text: 'Not home? We’ll leave your order at your door, or at the closest safe spot we can reach if a gate is locked.', notHome: true },
  { text: 'Please bring your goodies inside soon. Once they’re dropped off, we can’t protect them from heat, weather or curious critters.' },
  { text: 'Something not right? Let us know the same day and we’ll do our best to help.' },
];

/** What the baker sees on an order with a good that can't be left at the door. */
export const HAND_OVER_REMINDER = 'Hand to the customer in person';

export const HAND_OVER_NOTE = 'Your order includes chilled treats that need to be handed to someone, so please plan to be home.';
export const DELIVERY_ACCEPT_LABEL = 'Sounds good! I’ve read the delivery notes.';
/** The fee's name on orders, invoices and receipts. */
export const DELIVERY_FEE_NAME = 'Delivery';

export function readDeliveryNotes(text: string | undefined): DeliveryNote[] {
  try {
    const parsed = deliveryNotesSchema.safeParse(JSON.parse(text ?? ''));
    if (parsed.success) return parsed.data;
  } catch {
    // Blank or unreadable: the starting notes.
  }
  return DEFAULT_DELIVERY_NOTES;
}

/** The notes one order shows. A hand-over order never promises to leave food at the door. */
export function deliveryNotesFor(notes: readonly DeliveryNote[], handOver: boolean): string[] {
  if (!handOver) return notes.map((note) => note.text);
  return [HAND_OVER_NOTE, ...notes.filter((note) => note.notHome !== true).map((note) => note.text)];
}

export const DROP_DELIVERY_CHOICES = ['shop', 'offer', 'none'] as const;
export type DropDeliveryChoice = (typeof DROP_DELIVERY_CHOICES)[number];

export interface ShopDelivery {
  on: boolean;
  /** Whether a delivery area is saved. Without one, delivery is never offered. */
  hasArea: boolean;
  /** Cents; 0 is free. */
  fee: number;
  /** Deliveries per drop, or per day for regular requests; null for no limit. */
  limit: number | null;
}

export interface DeliveryOffer {
  offered: boolean;
  fee: number;
  limit: number | null;
}

/** What applies to a drop, or to a regular request when there's no drop. A drop's blank fee or limit uses the shop's. */
export function deliveryOffer(
  shop: ShopDelivery,
  drop?: { delivery?: DropDeliveryChoice | undefined; deliveryFee?: number | null | undefined; deliveryLimit?: number | null | undefined } | null,
): DeliveryOffer {
  const choice = drop?.delivery ?? 'shop';
  return {
    offered: shop.hasArea && (choice === 'offer' || (choice === 'shop' && shop.on)),
    fee: drop?.deliveryFee ?? shop.fee,
    limit: drop?.deliveryLimit ?? shop.limit,
  };
}

export const deliveryFull = (limit: number | null, booked: number): boolean => limit !== null && booked >= limit;

export interface AddressParts {
  street: string;
  city: string;
  state: string;
  zip: string;
}

/** "201 N Montezuma St, Prescott, AZ 86301" */
export const addressLine = ({ street, city, state, zip }: AddressParts): string =>
  `${street.trim()}, ${city.trim()}, ${state.trim().toUpperCase()} ${zip.trim()}`.replace(/\s+/g, ' ');

export function addressProblem({ street, city, state, zip }: AddressParts): Partial<Record<keyof AddressParts, string>> {
  return {
    ...(/\d/.test(street) && /[a-z]/i.test(street) ? {} : { street: 'Enter your street number and name.' }),
    ...(city.trim() === '' ? { city: 'Enter your city.' } : {}),
    ...(/^[a-z]{2}$/i.test(state.trim()) ? {} : { state: 'Use 2 letters, like AZ.' }),
    ...(/^\d{5}(?:-\d{4})?$/.test(zip.trim()) ? {} : { zip: 'Enter a 5-digit ZIP.' }),
  };
}

/** The address without an apartment or unit, which the lookup doesn't need. */
export const lookupText = (address: string): string =>
  address
    .replace(/[\r\n]+/g, ', ')
    .replace(/,?\s+(?:apt|apartment|unit|suite|ste)\.?\s+[\w-]+|,?\s*#\s*[\w-]+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
