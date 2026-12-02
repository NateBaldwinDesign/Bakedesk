/** The Orders list and order detail, through the shop script (plan Section 8). */
import { useSyncExternalStore } from 'react';
import { keepPreviousData, queryOptions, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import {
  editorDataSchema,
  orderDetailSchema,
  ordersAddPaymentDataSchema,
  ordersListDataSchema,
  ordersMarkRemindedDataSchema,
  ordersSaveDataSchema,
  orderStatusDataSchema,
  type OrdersAddPaymentPayload,
  type EmailResult,
  type OrdersPaymentNotReceivedPayload,
  type OrdersSendInvoicePayload,
  type OrdersListData,
  type OrdersSavePayload,
  type OrderView,
} from '../../logic/orderContracts';
import type { OrderStatus } from '../../logic/model';
import { adminCall } from '../auth/authApi';

export const ordersKey = (shopId: string) => ['orders', shopId];

/** New requests show up without a refresh; the list asks again this often while open. */
export const ORDERS_POLL_MS = 60_000;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

/** The newest count of waiting requests from any Orders list already loaded, without asking the shop again. */
export function useLatestRequestCount(shopId: string): number | undefined {
  const queryClient = useQueryClient();
  const cache = queryClient.getQueryCache();
  return useSyncExternalStore(
    (onChange) => cache.subscribe(onChange),
    () => {
      const lists = cache.findAll({ queryKey: [...ordersKey(shopId), 'list'] }).filter((query) => query.state.data);
      const newest = lists.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0];
      return (newest?.state.data as OrdersListData | undefined)?.requestCount;
    },
  );
}

/** One Orders list; shared by the list screen and background loading (D-073). */
export const ordersListQuery = (shopId: string, view: OrderView, search: string) =>
  queryOptions({
    queryKey: [...ordersKey(shopId), 'list', view, search],
    queryFn: async ({ signal }) =>
      (await adminCall(shopId, 'orders.list', { schema: ordersListDataSchema, payload: { view, search }, signal })).data,
    retry: worthRetrying,
  });

export function useOrders(shopId: string, view: OrderView, search: string) {
  return useQuery({
    ...ordersListQuery(shopId, view, search),
    refetchInterval: ORDERS_POLL_MS,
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

export async function addPayment(shopId: string, payload: OrdersAddPaymentPayload) {
  return (await adminCall(shopId, 'orders.addPayment', { schema: ordersAddPaymentDataSchema, payload })).data;
}

export async function deletePayment(shopId: string, orderId: string, paymentId: string) {
  return (await adminCall(shopId, 'orders.deletePayment', { schema: orderStatusDataSchema, payload: { orderId, paymentId } })).data;
}

export async function setOrderStatus(shopId: string, orderId: string, status: OrderStatus) {
  return (await adminCall(shopId, 'orders.setStatus', { schema: orderStatusDataSchema, payload: { orderId, status } })).data;
}

export async function sendInvoice(shopId: string, payload: OrdersSendInvoicePayload) {
  return (await adminCall(shopId, 'orders.sendInvoice', { schema: orderStatusDataSchema, payload })).data;
}

export async function paymentNotReceived(shopId: string, payload: OrdersPaymentNotReceivedPayload) {
  return (await adminCall(shopId, 'orders.paymentNotReceived', { schema: orderStatusDataSchema, payload })).data;
}

export async function markReminded(shopId: string, orderId: string) {
  return (await adminCall(shopId, 'orders.markReminded', { schema: ordersMarkRemindedDataSchema, payload: { orderId } })).data;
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

/** The site's own address, so the shop script can put the order link in emails. */
export const siteUrl = () => `${window.location.origin}${window.location.pathname}`;
