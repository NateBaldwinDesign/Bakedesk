/**
 * Where a paid pickup order is collected (DELIVERY-01). The address is usually the baker's home, so it and the pickup
 * instructions go only to customers whose pickup order is paid in full and not finished yet, never to the storefront.
 */
export const PICKUP_INSTRUCTIONS_MAX = 500;

/** The pickup part of an email or order page. */
export interface PickupPlace {
  address: string;
  instructions: string;
}

/** The drop's own instructions, even blank ones, replace the shop's. */
export function pickupInstructionsFor(
  shopInstructions: string | undefined,
  drop: { ownPickupInstructions?: boolean | undefined; pickupInstructions?: string | undefined } | null | undefined,
): string {
  const text = drop?.ownPickupInstructions === true ? drop.pickupInstructions : shopInstructions;
  return (text ?? '').trim();
}

/** The one rule for who may see the pickup address: a pickup order, verified paid in full, not complete or canceled. */
export const showsPickupPlace = (order: { status: string; delivery: boolean }): boolean => !order.delivery && order.status === 'Paid';

/** What an unpaid pickup customer reads instead of the address. */
export const ADDRESS_AFTER_PAYMENT = 'We’ll send the pickup address once your payment is confirmed.';

/** Google Maps with the address filled in; blank for no address. */
export const mapsLink = (address: string): string =>
  address.trim() === '' ? '' : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address.replace(/\s+/g, ' ').trim())}`;
