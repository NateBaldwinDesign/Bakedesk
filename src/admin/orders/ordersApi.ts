/** The Orders list and order detail, through the shop script (plan Section 8). */
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import {
  editorDataSchema,
  orderDetailSchema,
  ordersDeleteTestsDataSchema,
  ordersListDataSchema,
  ordersSaveDataSchema,
  type EmailResult,
  type OrdersSavePayload,
  type OrderView,
} from '../../logic/orderContracts';
import { adminCall } from '../auth/authApi';
import { useShopChanges } from '../local/useShopChanges';

export const ordersKey = (shopId: string) => ['orders', shopId];

/** New requests show up without a refresh; without Firebase on this device the list asks the script this often. */
export const ORDERS_POLL_MS = 60_000;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

/** Which orders a list holds: every drop (undefined), orders without a drop (null), or one drop (NAV-DROPS-01). */
export type DropFilter = string | null | undefined;
const dropKey = (dropId: DropFilter) => (dropId === undefined ? 'all-drops' : (dropId ?? 'no-drop'));

/** One Orders list; shared by the list screen and background loading (D-073). */
export const ordersListQuery = (shopId: string, view: OrderView, search: string, dropId?: DropFilter) =>
  queryOptions({
    queryKey: [...ordersKey(shopId), 'list', view, search, dropKey(dropId)],
    queryFn: async ({ signal }) =>
      (
        await adminCall(shopId, 'orders.list', {
          schema: ordersListDataSchema,
          payload: dropId === undefined ? { view, search } : { view, search, dropId },
          signal,
        })
      ).data,
    retry: worthRetrying,
  });

export function useOrders(shopId: string, view: OrderView, search: string, dropId?: DropFilter, enabled = true) {
  const queryClient = useQueryClient();
  // With Firebase on this device, a 15-second check of what changed replaces the minute-long script poll (FB-06).
  const watching = useShopChanges(shopId, enabled, () => void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) }));
  return useQuery({
    ...ordersListQuery(shopId, view, search, dropId),
    enabled,
    refetchInterval: watching ? false : ORDERS_POLL_MS,
    // Keeps the last list on screen while another segment or search loads.
    placeholderData: keepPreviousData,
  });
}

export function useOrder(shopId: string, orderId: string, enabled = true) {
  return useQuery({
    enabled,
    queryKey: [...ordersKey(shopId), 'detail', orderId],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'orders.get', { schema: orderDetailSchema, payload: { orderId }, signal })).data,
    retry: worthRetrying,
  });
}

/** Goods, adjustments, questions, customers and the shop's rules for adding or editing an order. */
export function useEditorData(shopId: string, orderId: string) {
  return useQuery({
    queryKey: [...ordersKey(shopId), 'editor', orderId],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'orders.editorData', { schema: editorDataSchema, payload: { orderId }, signal })).data,
    retry: worthRetrying,
  });
}

export async function saveOrder(shopId: string, payload: OrdersSavePayload) {
  return (await adminCall(shopId, 'orders.save', { schema: ordersSaveDataSchema, payload })).data;
}

/** What to add to the notice about the customer email. Older shop scripts don't say, which reads as 'off'. */
export function emailNote(result: EmailResult | undefined, what: string): string {
  switch (result) {
    case undefined:
    case 'off':
      return '';
    case 'sent':
      return ` Emailed ${what} to the customer.`;
    case 'noAddress':
      return ' No email on file, so nothing was emailed.';
    case 'limit':
      return ' Gmail’s daily email limit is reached, so nothing was emailed. Try Text the link instead.';
    case 'failed':
      return ' The email didn’t go out. Try Text the link instead.';
  }
}

/** The site's home address (not the current page), so the shop script can put links in emails (D-136). */
export const siteUrl = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

/** Deletes every test order with its items and payments (TEST-01). */
export const deleteTestOrders = async (shopId: string) =>
  (await adminCall(shopId, 'orders.deleteTests', { schema: ordersDeleteTestsDataSchema })).data;
