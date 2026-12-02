import { Button, Center, Group, Loader, Text } from '@mantine/core';
import { createHashRouter, Link, Navigate, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { ScreenPlaceholder } from './components/ScreenPlaceholder';
import { StandalonePage } from './components/StandalonePage';

function Loading() {
  return (
    <Center p="xl">
      <Loader aria-label="Loading" />
    </Center>
  );
}

/** Somewhere to go other than the broken screen, since Reload reopens the same one. */
function wayOut(pathname: string): { to: string; label: string } {
  if (!pathname.startsWith('/admin')) return { to: '/', label: 'Go to the shop' };
  if (pathname.startsWith('/admin/more')) return { to: '/admin/orders', label: 'Go to Orders' };
  return { to: '/admin/more', label: 'Go to More' };
}

/** Shown when a screen fails to load or draw. The error text helps the owner report what broke. */
export function RouteError() {
  const error = useRouteError();
  const { pathname } = useLocation();
  const detail = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  const out = wayOut(pathname);
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Something went wrong" order={1}>Reload the app to try again.</ScreenPlaceholder>
      {detail !== '' && (
        <Text size="sm" c="dimmed" mt="sm" style={{ overflowWrap: 'anywhere' }}>
          Details: {detail}
        </Text>
      )}
      <Group mt="md">
        <Button onClick={() => window.location.reload()}>Reload</Button>
        <Button component={Link} to={out.to} variant="light">
          {out.label}
        </Button>
      </Group>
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
      { path: 'good/:goodId', lazy: async () => ({ Component: (await import('./storefront/GoodScreen')).GoodScreen }) },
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
          { path: 'more/messages', lazy: async () => ({ Component: (await import('./admin/messages/MessagesScreen')).MessagesScreen }) },
          { path: 'more/drops', lazy: async () => ({ Component: (await import('./admin/drops/DropsScreen')).DropsScreen }) },
          {
            path: 'more/drops/:dropId',
            lazy: async () => ({ Component: (await import('./admin/drops/DropEditorScreen')).DropEditorScreen }),
          },
          {
            path: 'more/storefront',
            lazy: async () => ({ Component: (await import('./admin/settings/StorefrontContentScreen')).StorefrontContentScreen }),
          },
          {
            path: 'more/categories',
            lazy: async () => ({ Component: (await import('./admin/settings/CategoriesScreen')).CategoriesScreen }),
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
