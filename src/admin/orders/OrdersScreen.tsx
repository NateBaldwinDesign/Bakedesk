import { lazy, Suspense } from 'react';
import { Text } from '@mantine/core';

// Loads just after the admin shell, so the admin's first load stays within budget (D-037).
const OrdersTab = lazy(async () => ({ default: (await import('./OrdersList')).OrdersTab }));

/** The Orders tab, the admin's home (ADMIN-ORDERS-02). */
export function OrdersScreen() {
  return (
    <Suspense fallback={<Text c="dimmed">Loading orders…</Text>}>
      <OrdersTab />
    </Suspense>
  );
}
