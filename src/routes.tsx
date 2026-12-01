import { Button, Center, Loader } from '@mantine/core';
import { createHashRouter, Link, Navigate, Outlet, type RouteObject } from 'react-router';
import { ScreenPlaceholder } from './components/ScreenPlaceholder';
import { StandalonePage } from './components/StandalonePage';

function Loading() {
  return (
    <Center p="xl">
      <Loader aria-label="Loading" />
    </Center>
  );
}

/** Shown when a screen fails to load, for example a stale chunk right after an update. */
function RouteError() {
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Something went wrong" order={1}>Reload the app to try again.</ScreenPlaceholder>
      <Button mt="md" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </StandalonePage>
  );
}

function NotFound() {
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Page not found" order={1}>That link does not match any page.</ScreenPlaceholder>
      <Button mt="md" component={Link} to="/" variant="light">
        Go to the shop
      </Button>
    </StandalonePage>
  );
}

/** The storefront is the home page; admin and invoice load as separate chunks (plan Sections 2 and 3). */
export const routes: RouteObject[] = [
  {
    Component: Outlet,
    HydrateFallback: Loading,
    ErrorBoundary: RouteError,
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('./storefront/StorefrontScreen')).StorefrontScreen }),
      },
      { path: 'request', lazy: async () => ({ Component: (await import('./storefront/RequestScreen')).RequestScreen }) },
      {
        path: 'admin',
        lazy: async () => ({ Component: (await import('./admin/shell/AdminShell')).AdminShell }),
        children: [
          { index: true, element: <Navigate to="orders" replace /> },
          { path: 'orders', lazy: async () => ({ Component: (await import('./admin/orders/OrdersScreen')).OrdersScreen }) },
          { path: 'orders/new', lazy: async () => ({ Component: (await import('./admin/orders/OrderEditorScreen')).OrderEditorScreen }) },
          {
            path: 'orders/:orderId/edit',
            lazy: async () => ({ Component: (await import('./admin/orders/OrderEditorScreen')).OrderEditorScreen }),
          },
          {
            path: 'orders/:orderId',
            lazy: async () => ({ Component: (await import('./admin/orders/OrderDetailScreen')).OrderDetailScreen }),
          },
          { path: 'schedule', lazy: async () => ({ Component: (await import('./admin/schedule/ScheduleScreen')).ScheduleScreen }) },
          { path: 'goods', lazy: async () => ({ Component: (await import('./admin/goods/GoodsScreen')).GoodsScreen }) },
          {
            path: 'goods/photo-check',
            lazy: async () => ({ Component: (await import('./admin/goods/PhotoCheckScreen')).PhotoCheckScreen }),
          },
          { path: 'goods/new', lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }) },
          {
            path: 'goods/:goodId',
            lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }),
          },
          { path: 'print', lazy: async () => ({ Component: (await import('./admin/print/PrintScreen')).PrintScreen }) },
          { path: 'more', lazy: async () => ({ Component: (await import('./admin/settings/MoreScreen')).MoreScreen }) },
          {
            path: 'more/storefront',
            lazy: async () => ({ Component: (await import('./admin/settings/StorefrontContentScreen')).StorefrontContentScreen }),
          },
          {
            path: 'more/payments',
            lazy: async () => ({ Component: (await import('./admin/settings/PaymentMethodsScreen')).PaymentMethodsScreen }),
          },
          {
            path: 'more/alerts',
            lazy: async () => ({ Component: (await import('./admin/settings/AlertsScreen')).AlertsScreen }),
          },
          {
            path: 'more/backups',
            lazy: async () => ({ Component: (await import('./admin/settings/BackupScreen')).BackupScreen }),
          },
          {
            path: 'more/appearance',
            lazy: async () => ({ Component: (await import('./admin/settings/AppearanceScreen')).AppearanceScreen }),
          },
        ],
      },
      {
        path: 'i/:token',
        lazy: async () => ({ Component: (await import('./invoice/InvoiceScreen')).InvoiceScreen }),
      },
      { path: '*', Component: NotFound },
    ],
  },
];

/** Hash routing, because GitHub Pages cannot rewrite paths to index.html. */
export const createAppRouter = () => createHashRouter(routes);
