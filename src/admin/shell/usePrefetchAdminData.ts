/**
 * Background loading (D-073): once the admin has shown its first data, quietly load each main screen's list and code,
 * one at a time while the device is idle, so moving between screens shows data straight away.
 * Only the main lists load; single orders and recipes still load when opened.
 * The screen code and fetch settings are imported here on demand, so the first page stays small.
 */
import { useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useOnline } from '../../components/OfflineBanner';

type Step = (queryClient: QueryClient, shopId: string) => Promise<unknown>;

export const PREFETCH_STEPS: Step[] = [
  async (queryClient, shopId) => {
    const [{ ordersListQuery }, { DEFAULT_ORDER_VIEW }] = await Promise.all([
      import('../orders/ordersApi'),
      import('../orders/orderViewParam'),
      import('../orders/OrdersList'),
    ]);
    await queryClient.prefetchQuery(ordersListQuery(shopId, DEFAULT_ORDER_VIEW, ''));
  },
  async (queryClient, shopId) => {
    const [{ scheduleQuery, thisMonthOnDevice }] = await Promise.all([
      import('../schedule/scheduleApi'),
      import('../schedule/ScheduleScreen'),
    ]);
    await queryClient.prefetchQuery(scheduleQuery(shopId, thisMonthOnDevice()));
  },
  async (queryClient, shopId) => {
    const [{ goodsQuery }] = await Promise.all([import('../goods/goodsApi'), import('../goods/GoodsScreen')]);
    await queryClient.prefetchQuery(goodsQuery(shopId));
  },
  async (queryClient, shopId) => {
    const [{ reportOrdersQuery }, { presetRange }, { todayDate }] = await Promise.all([
      import('../print/printApi'),
      import('../../logic/printCenter'),
      import('../../components/dates/formatDate'),
      import('../print/PrintScreen'),
    ]);
    const { from, to } = presetRange('today', todayDate());
    await queryClient.prefetchQuery(reportOrdersQuery(shopId, from, to));
  },
  async (queryClient, shopId) => {
    const [{ faqQuery }] = await Promise.all([
      import('../settings/faqApi'),
      import('../settings/MoreScreen'),
      import('../settings/StorefrontContentScreen'),
    ]);
    await queryClient.prefetchQuery(faqQuery(shopId));
  },
];

/** Runs after the browser has finished its own work; Safari has no idle callback, so it waits a moment instead. */
function whenIdle(run: () => void): () => void {
  const request = window.requestIdleCallback?.bind(window);
  const cancelRequest = window.cancelIdleCallback?.bind(window);
  if (typeof request === 'function' && typeof cancelRequest === 'function') {
    const handle = request(run, { timeout: 3000 });
    return () => cancelRequest(handle);
  }
  const handle = window.setTimeout(run, 1500);
  return () => window.clearTimeout(handle);
}

/** Loads each step in turn; a list already in the cache and still fresh is not asked for again. */
export async function prefetchAdminData(queryClient: QueryClient, shopId: string, stopped: () => boolean) {
  for (const step of PREFETCH_STEPS) {
    if (stopped()) return;
    try {
      await step(queryClient, shopId);
    } catch {
      // A screen's code failed to download (for example, the connection dropped); that screen loads normally later.
    }
  }
}

/** Starts background loading once `ready` (the first data has arrived) and the device is online. */
export function usePrefetchAdminData(shopId: string, ready: boolean) {
  const queryClient = useQueryClient();
  const online = useOnline();
  useEffect(() => {
    if (!ready || !online) return;
    let stopped = false;
    const cancel = whenIdle(() => void prefetchAdminData(queryClient, shopId, () => stopped));
    return () => {
      stopped = true;
      cancel();
    };
  }, [queryClient, shopId, ready, online]);
}
