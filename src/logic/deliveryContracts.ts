/** Address checks for delivery (DELIVERY-01): `delivery.check` for customers and `delivery.findAddress` for the baker. */
import { z } from 'zod';
import { DELIVERY_LIMITS } from './delivery';

const addressField = z.string().trim().min(5, 'Enter the full address.').max(DELIVERY_LIMITS.address, 'That address is too long.');

export const deliveryCheckPayload = z.object({
  address: addressField,
  /** The drop being ordered, if any, so its own delivery choice and limit count. */
  dropId: z.string().trim().max(64).default(''),
  /** The hidden field only bots fill in. */
  website: z.string().max(200).default(''),
  testCode: z.string().max(64).optional(),
});
export type DeliveryCheckInput = z.input<typeof deliveryCheckPayload>;

export const DELIVERY_RESULTS = ['inside', 'outside', 'notFound', 'unavailable', 'full'] as const;
export type DeliveryResult = (typeof DELIVERY_RESULTS)[number];
export const deliveryCheckDataSchema = z.object({ result: z.enum(DELIVERY_RESULTS) });
export type DeliveryCheckData = z.infer<typeof deliveryCheckDataSchema>;

export const deliveryFindAddressPayload = z.object({ address: addressField });
/** Every place the lookup found. Null means the lookup couldn't be reached. */
export const deliveryFindAddressDataSchema = z.object({ points: z.array(z.object({ lat: z.number(), lng: z.number() })).nullable() });
export type DeliveryFindAddressData = z.infer<typeof deliveryFindAddressDataSchema>;
