import { queryOptions } from '@tanstack/react-query';
import { callShop, fetchInvoiceCopy } from '../api/client';
import { FIREBASE_PROJECT_ID } from '../config';
import { invoiceDataSchema } from '../logic/invoiceContracts';

export const invoiceKey = (shopId: string, token: string) => ['invoice', shopId, token];

/** `checkout` marks the call made right after ordering, so the shop doesn't count it as the customer opening the invoice. */
export async function loadInvoice(shopId: string, token: string, signal: AbortSignal, checkout = false) {
  const payload = checkout ? { token, checkout } : { token };
  return (await callShop(shopId, 'invoice.get', { schema: invoiceDataSchema, payload, signal })).data;
}

export function invoiceQueryOptions(shopId: string, token: string) {
  return queryOptions({
    queryKey: invoiceKey(shopId, token),
    queryFn: ({ signal }) => loadInvoice(shopId, token, signal),
    staleTime: 30_000,
  });
}

/** The saved copy of the page (FB-07), shown while the shop script checks it. Off when the shop has no Firebase project. */
export function invoiceCopyQueryOptions(shopId: string, token: string, projectId: string | null = FIREBASE_PROJECT_ID) {
  return queryOptions({
    queryKey: ['invoiceCopy', shopId, token],
    queryFn: ({ signal }) => (projectId ? fetchInvoiceCopy(projectId, token, invoiceDataSchema, { signal }) : null),
    enabled: projectId !== null,
    staleTime: Infinity,
    retry: false,
  });
}
