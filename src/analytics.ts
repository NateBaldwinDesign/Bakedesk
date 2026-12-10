/**
 * Google Tag Manager on customer pages only (D-206). Events go to `window.dataLayer`, where GTM picks them up and
 * sends them to Google Analytics. Never pass customer details (names, contacts, addresses, notes, invoice links):
 * only goods, amounts, counts and choices.
 */
export const GOOGLE_TAG_ID = 'GTM-WMMJW5J6';
export const GOOGLE_TAG_SRC = `https://www.googletagmanager.com/gtm.js?id=${GOOGLE_TAG_ID}`;
export const GOOGLE_TAG_INIT_ID = 'bd-google-tag-init';
const CURRENCY = 'USD';

declare global {
  interface Window {
    dataLayer?: unknown[];
  }
}

function dataLayer(): unknown[] {
  window.dataLayer ??= [];
  return window.dataLayer;
}

/**
 * Adds the owner's Google tag once. It's never removed: Google's code can't be unloaded, so links between customer
 * pages and the admin are full page loads instead.
 */
export function loadGoogleTag(): void {
  if (document.getElementById(GOOGLE_TAG_INIT_ID)) return;
  const init = document.createElement('script');
  init.id = GOOGLE_TAG_INIT_ID;
  init.text = `
window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('js', new Date());
`;
  document.head.appendChild(init);
  // The standard container start, so GTM's page view triggers fire.
  dataLayer().push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const loader = document.createElement('script');
  loader.async = true;
  loader.src = GOOGLE_TAG_SRC;
  document.head.appendChild(loader);
}

type Param = string | number | boolean | undefined;

/** Sends one custom event, like `social_click`. */
export function track(event: string, params: Record<string, Param> = {}): void {
  dataLayer().push({ event, ...params });
}

/** A good as Google Analytics' ecommerce reports expect it. Prices are in dollars. */
export interface AnalyticsItem {
  item_id: string;
  item_name: string;
  item_variant?: string;
  price?: number;
  quantity: number;
}

/** Cents to dollars, which Google Analytics expects. */
export const dollars = (cents: number) => cents / 100;

/** A cart line (or a chosen good) as an analytics item. A price the baker sets is left out. */
export function analyticsItem(line: { good: { goodId: string; name: string }; qty: number; unitPrice: number | null; option?: string }): AnalyticsItem {
  return {
    item_id: line.good.goodId,
    item_name: line.good.name,
    ...(line.option ? { item_variant: line.option } : {}),
    ...(line.unitPrice === null ? {} : { price: dollars(line.unitPrice) }),
    quantity: line.qty,
  };
}

/** Sends a standard ecommerce event (`view_item`, `add_to_cart`, `purchase`...), clearing the last one first. */
export function trackEcommerce(
  event: string,
  details: { items: AnalyticsItem[]; valueCents?: number; transactionId?: string },
  params: Record<string, Param> = {},
): void {
  const ecommerce = {
    currency: CURRENCY,
    ...(details.valueCents === undefined ? {} : { value: dollars(details.valueCents) }),
    ...(details.transactionId ? { transaction_id: details.transactionId } : {}),
    items: details.items,
  };
  dataLayer().push({ ecommerce: null });
  dataLayer().push({ event, ...params, ecommerce });
}
