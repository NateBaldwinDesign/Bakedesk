/** The customer's order page (plan Section 10.2, P5-T03): what is due now, payment links and who may cancel. */
import type { OrderStatus } from './model';
import { centsToDollars } from './sheetCells';

/** The methods a customer can pay with straight from the order page, in the order they are shown. */
export const LINK_METHODS = ['venmo', 'cashapp', 'paypal', 'zelle'] as const;
export type LinkMethod = (typeof LINK_METHODS)[number];

/** The Settings key that holds each method's handle. */
export const METHOD_SETTING: Record<LinkMethod, string> = {
  venmo: 'venmo_handle',
  cashapp: 'cashapp_cashtag',
  paypal: 'paypal_handle',
  zelle: 'zelle_contact',
};

/**
 * What the customer should pay now: the rest of the deposit while it isn't fully paid, then the balance.
 * Null when there's no price yet; 0 when nothing is owed.
 */
export function amountDueNow({ total, deposit, paid }: { total: number | null; deposit: number | null; paid: number }): number | null {
  if (total === null) return null;
  const balance = Math.max(total - paid, 0);
  const depositLeft = Math.max((deposit ?? 0) - paid, 0);
  return depositLeft > 0 ? Math.min(depositLeft, balance) : balance;
}

/** Customers can cancel on their own only before anything is paid and before the order is confirmed (D-060). */
export const customerCanCancel = (status: OrderStatus, paid: number): boolean =>
  (status === 'Request' || status === 'Pending Deposit') && paid === 0;

const HANDLE = /^[A-Za-z0-9_.-]{1,60}$/;

/** "@Sweet-Crumbs", "$crumbs" or "https://paypal.me/crumbs" down to the bare handle; '' if it doesn't look like one. */
export function bareHandle(method: Exclude<LinkMethod, 'zelle'>, text: string): string {
  let handle = text.trim();
  if (method === 'paypal') handle = handle.replace(/^(https?:\/\/)?(www\.)?paypal\.me\//i, '');
  handle = handle.replace(method === 'cashapp' ? /^\$/ : /^@/, '').replace(/\/+$/, '');
  return HANDLE.test(handle) ? handle : '';
}

/** A link that opens the payment app with the amount filled in, or null when the handle isn't usable (Zelle has none). */
export function paymentLink(method: LinkMethod, handleText: string, cents: number, note: string): string | null {
  if (method === 'zelle') return null;
  const handle = bareHandle(method, handleText);
  if (handle === '') return null;
  const amount = centsToDollars(cents);
  switch (method) {
    case 'venmo':
      return `https://venmo.com/${handle}?txn=pay&amount=${amount}&note=${encodeURIComponent(note)}`;
    case 'cashapp':
      return `https://cash.app/$${handle}/${amount}`;
    case 'paypal':
      return `https://paypal.me/${handle}/${amount}`;
  }
}
