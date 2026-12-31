/**
 * The thank-you email's words (DELIVERY-01). The baker edits them in More, Emails; fill-ins like `{orderItems}` are
 * replaced for each order. The words are plain text everywhere, never HTML.
 */
export const THANK_YOU_LIMITS = { subject: 120, message: 1500 } as const;

export const THANK_YOU_FILL_INS = [
  { name: 'customerFirstName', label: 'First name' },
  { name: 'orderItems', label: 'What they ordered' },
  { name: 'shopName', label: 'Shop name' },
] as const;
export type ThankYouFillIn = (typeof THANK_YOU_FILL_INS)[number]['name'];

export const DEFAULT_THANK_YOU = {
  subject: 'Thank you, {customerFirstName}!',
  message:
    'Thank you for your order, {customerFirstName}! I hope you enjoyed {orderItems}. If you have a minute, I’d love to hear what you thought. Your review helps other neighbors find us, and it makes my day.',
} as const;

const FILL_IN = /\{([^{}]*)\}/g;
const isFillIn = (name: string): name is ThankYouFillIn => THANK_YOU_FILL_INS.some((known) => known.name === name);

/** Why the text can't be saved, or null. A mistyped fill-in would reach the customer as it is. */
export function thankYouProblem(text: string): string | null {
  const unknown = [...text.matchAll(FILL_IN)].map((match) => match[1] ?? '').find((name) => !isFillIn(name));
  if (unknown !== undefined) {
    return `BakeDesk doesn’t know {${unknown}}. Use ${THANK_YOU_FILL_INS.map(({ name }) => `{${name}}`).join(', ')}.`;
  }
  return /[{}]/.test(text.replace(FILL_IN, '')) ? 'There’s a { or } without its partner. Use the buttons to add a fill-in.' : null;
}

export function fillThankYou(text: string, facts: Record<ThankYouFillIn, string>): string {
  return text.replace(FILL_IN, (whole, name: string) => (isFillIn(name) ? facts[name] : whole));
}

export const firstName = (customerName: string): string => customerName.trim().split(/\s+/)[0] || 'neighbor';

const NAMED_ITEMS = 3;

/** "Sourdough", "Sourdough and Brownies", or "Sourdough, Cinnamon Rolls and 3 more" for a long order. */
export function orderItemsText(names: readonly string[]): string {
  const unique = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  if (unique.length === 0) return 'your order';
  if (unique.length === 1) return unique[0] ?? '';
  const shown = unique.length > NAMED_ITEMS ? unique.slice(0, NAMED_ITEMS - 1) : unique.slice(0, -1);
  const last = unique.length > NAMED_ITEMS ? `${unique.length - shown.length} more` : unique[unique.length - 1];
  return `${shown.join(', ')} and ${last}`;
}
