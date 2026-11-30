import { ScreenPlaceholder } from '../../components/ScreenPlaceholder';

/** Phase 1 shows an empty list; the real list arrives in Phase 3 (plan Section 8). */
export function OrdersScreen() {
  return (
    <ScreenPlaceholder title="Orders">
      No orders yet. New requests from your storefront will show up here.
    </ScreenPlaceholder>
  );
}
