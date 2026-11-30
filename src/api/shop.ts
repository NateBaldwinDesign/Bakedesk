/** Checks for the shop's web app link (plan Section 5.1). The app only ever calls `shopUrl(id)`. */

/** Apps Script deployment IDs: "AKfyc" followed by URL-safe characters. */
const SHOP_ID = /^AKfyc[A-Za-z0-9_-]{20,200}$/;
const SHOP_URL = /^https:\/\/script\.google\.com\/macros\/s\/([A-Za-z0-9_-]+)\/exec\/?(?:[?#].*)?$/;

export const isShopId = (value: string) => SHOP_ID.test(value);

/** Accepts a web app link or a bare deployment ID; returns the shop ID or null. */
export function parseShopId(input: string): string | null {
  const text = input.trim();
  const id = SHOP_URL.exec(text)?.[1] ?? text;
  return isShopId(id) ? id : null;
}

/** The only URL the app ever calls for a shop. */
export function shopUrl(shopId: string): string {
  if (!isShopId(shopId)) throw new Error('Not a valid shop ID');
  return `https://script.google.com/macros/s/${shopId}/exec`;
}
