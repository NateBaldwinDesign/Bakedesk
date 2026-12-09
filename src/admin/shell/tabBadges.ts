/**
 * Counts for the main tabs, read from lists already loaded so the shell asks the shop for nothing (NAV-DROPS-01).
 * The keys match `ordersKey` and `messagesKey`; only types are imported, so the shell's first load stays small.
 */
import { useSyncExternalStore } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { MessagesListData } from '../../logic/messageContracts';
import type { OrdersListData } from '../../logic/orderContracts';

export interface TabBadge {
  count: number;
  label: string;
}

/** The newest data among loaded queries starting with `key`, or undefined. */
function useNewest<T>(key: readonly string[]): T | undefined {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    (onChange) => cache.subscribe(onChange),
    () => {
      const loaded = cache.findAll({ queryKey: key }).filter((query) => query.state.data !== undefined);
      return loaded.sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)[0]?.state.data as T | undefined;
    },
  );
}

/** Drops: new requests in any drop. Inbox: messages not yet answered. */
export function useTabBadges(shopId: string): Partial<Record<string, TabBadge>> {
  const requests = useNewest<OrdersListData>(['orders', shopId, 'list'])?.requestCount ?? 0;
  const messages = useNewest<MessagesListData>(['messages', shopId]);
  const unanswered = messages?.messages.filter((message) => !message.answered && !message.archived).length ?? 0;
  return {
    '/admin/drops': requests > 0 ? { count: requests, label: `${requests} new` } : undefined,
    '/admin/inbox': unanswered > 0 ? { count: unanswered, label: `${unanswered} unanswered` } : undefined,
  };
}

/** Whether a main tab is the current one. Drops covers each drop and each order, which live inside drops. */
export function isTabActive(to: string, pathname: string): boolean {
  if (to === '/admin/drops') return pathname.startsWith('/admin/drop') || pathname.startsWith('/admin/order');
  return pathname === to || pathname.startsWith(`${to}/`);
}
