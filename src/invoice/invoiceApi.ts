import { queryOptions } from '@tanstack/react-query';
import { callShop } from '../api/client';
import { invoiceDataSchema } from '../logic/invoiceContracts';

export const invoiceKey = (shopId: string, token: string) => ['invoice', shopId, token];

export async function loadInvoice(shopId: string, token: string, signal: AbortSignal) {
  return (await callShop(shopId, 'invoice.get', { schema: invoiceDataSchema, payload: { token }, signal })).data;
}

export function invoiceQueryOptions(shopId: string, token: string) {
  return queryOptions({
    queryKey: invoiceKey(shopId, token),
    queryFn: ({ signal }) => loadInvoice(shopId, token, signal),
    staleTime: 30_000,
  });
}
