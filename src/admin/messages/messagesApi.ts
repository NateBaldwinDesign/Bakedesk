/** Customers' messages to order (BK-03), read and ticked off through the shop script. */
import { queryOptions, useQuery } from '@tanstack/react-query';
import { ApiError } from '../../api/client';
import { messagesListDataSchema, type MessagesListData, type ShopMessage } from '../../logic/messageContracts';
import { adminCall } from '../auth/authApi';
import { patch, useInstantSave } from '../sync/useInstantSave';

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

export function useMessageArchive(shopId: string) {
  const save = useInstantSave(shopId);
  return (message: ShopMessage, archived: boolean | 'delete') => save({
    action: archived === 'delete' ? 'messages.delete' : 'messages.archive',
    payload: { messageId: message.messageId, ...(archived === 'delete' ? {} : { archived }) },
    label: `${archived === 'delete' ? 'Delete' : archived ? 'Archive' : 'Restore'} message from ${message.name}`,
    items: [`messages:${message.messageId}`],
    patches: [
      patch<MessagesListData>(messagesKey(shopId), (old) => ({
        ...old,
        messages: archived === 'delete'
          ? old.messages.filter((m) => m.messageId !== message.messageId)
          : old.messages.map((m) => m.messageId === message.messageId ? { ...m, archived } : m),
      })),
    ],
  });
}
