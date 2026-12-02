/** Customers' messages to order (BK-03), read and ticked off through the shop script. */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { messagesListDataSchema } from '../../logic/messageContracts';
import { adminCall } from '../auth/authApi';

export const messagesKey = (shopId: string) => ['messages', shopId] as const;

const worthRetrying = (failures: number, error: unknown) =>
  !(error instanceof ApiError && (error.code === 'NOT_FOUND' || error.code === 'UNAUTHORIZED')) && failures < 1;

export const messagesQuery = (shopId: string) =>
  queryOptions({
    queryKey: messagesKey(shopId),
    queryFn: async ({ signal }) => (await adminCall(shopId, 'messages.list', { schema: messagesListDataSchema, signal })).data,
    retry: worthRetrying,
  });

export function useMessages(shopId: string) {
  return useQuery(messagesQuery(shopId));
}

/** Replies with the whole list. */
export const answerMessage = async (shopId: string, messageId: string, answered: boolean) =>
  (await adminCall(shopId, 'messages.answer', { schema: messagesListDataSchema, payload: { messageId, answered } })).data;
