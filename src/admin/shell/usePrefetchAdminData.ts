/**
 * Background loading (D-073): once the admin has shown its first data, quietly load each main screen's list and code,
 * one at a time while the device is idle, so moving between screens shows data straight away.
 * Only the main lists load; single orders and recipes still load when opened.
 * After the lists, the code of every other admin screen downloads too, with no shop calls (D-117).
 * The screen code and fetch settings are imported here on demand, so the first page stays small.
 */
import { useEffect } from 'react';
import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useOnline } from '../../components/OfflineBanner';
import { whenIdle } from '../../components/whenIdle';

type Step = (queryClient: QueryClient, shopId: string) => Promise<unknown>;

export const PREFETCH_STEPS: Step[] = [
  async (queryClient, shopId) => {
    // Fills the Orders tab's count of new requests.
    const [{ ordersListQuery }] = await Promise.all([import('../orders/ordersApi'), import('../orders/OrdersList')]);
    await queryClient.prefetchQuery(ordersListQuery(shopId, 'requests', ''));
  },
  async (queryClient, shopId) => {
    const [{ dropsQuery }] = await Promise.all([
      import('../drops/dropsApi'),
      import('../drops/DropsScreen'),
      import('../drops/DropScreen'),
    ]);
    await queryClient.prefetchQuery(dropsQuery(shopId));
  },
  async (queryClient, shopId) => {
    const [{ goodsQuery }] = await Promise.all([import('../goods/goodsApi'), import('../goods/GoodsScreen')]);
    await queryClient.prefetchQuery(goodsQuery(shopId));
  },
  async (queryClient, shopId) => {
    // Fills the Inbox tab's count of unanswered messages.
    const [{ messagesQuery }] = await Promise.all([import('../messages/messagesApi'), import('../messages/MessagesScreen')]);
    await queryClient.prefetchQuery(messagesQuery(shopId));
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

/**
 * Every other admin screen's code, so a first tap opens it without waiting for a download.
 * Appearance is left out: it carries the color engine, which loads only on that screen.
 */
export const SCREEN_CODE: Array<() => Promise<unknown>> = [
  () => import('../print/PrintScreen'),
  () => import('../print/PrintPage'),
  () => import('../orders/OrdersScreen'),
  () => import('../orders/OrderDetailScreen'),
  () => import('../orders/OrderEditorScreen'),
  () => import('../goods/GoodEditorScreen'),
  () => import('../goods/PhotoCheckScreen'),
  () => import('../goods/BulkEditScreen'),
  () => import('../farmstand/FarmstandScreen'),
  () => import('../drops/DropsScreen'),
  () => import('../drops/DropEditorScreen'),
  () => import('../reviews/ReviewsScreen'),
  () => import('../inbox/ArchivedScreen'),
  () => import('../settings/BrandScreen'),
  () => import('../settings/CategoriesScreen'),
  () => import('../settings/IngredientsScreen'),
  () => import('../settings/PaymentMethodsScreen'),
  () => import('../settings/PickupDeliveryScreen'),
  () => import('../settings/AlertsScreen'),
  () => import('../settings/EmailsScreen'),
  () => import('../settings/BackupScreen'),
  () => import('../settings/CalendarScreen'),
  () => import('../settings/OrderingRulesScreen'),
];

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
  for (const load of SCREEN_CODE) {
    if (stopped()) return;
    await load().catch(() => undefined);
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
