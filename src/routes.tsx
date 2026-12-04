import { Button, Group, Text } from '@mantine/core';
import { createHashRouter, Link, Navigate, Outlet, useLocation, useParams, useRouteError, useSearchParams, type RouteObject } from 'react-router';
import { ScreenPlaceholder } from './components/ScreenPlaceholder';
import { RouteProgress } from './components/RouteProgress';
import { StandalonePage } from './components/StandalonePage';
import { BakeryLoader } from './components/BakeryLoader';

function Loading() {
  return <BakeryLoader fullScreen name="Loading" />;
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

/** Goods used to have their own page; old links now open the good's side panel on the storefront (SF-R09). */
export function OldGoodLink() {
  const { goodId = '' } = useParams();
  const [params] = useSearchParams();
  const next = new URLSearchParams({ good: goodId });
  const drop = params.get('drop');
  if (drop) next.set('drop', drop);
  return <Navigate to={{ pathname: '/', search: `?${next.toString()}` }} replace />;
}

/** Drops moved from Settings to Schedule (SC-01); old links and bookmarks still land on the same drop. */
export function OldDropLink() {
  const { dropId } = useParams();
  return <Navigate to={dropId ? `/admin/schedule/drops/${encodeURIComponent(dropId)}` : '/admin/schedule/drops'} replace />;
}

function RootLayout() {
  return (
    <>
      <RouteProgress />
      <Outlet />
    </>
  );
}

/** The storefront is the home page; admin and invoice load as separate chunks (plan Sections 2 and 3). */
export const routes: RouteObject[] = [
  {
    Component: RootLayout,
    HydrateFallback: Loading,
    ErrorBoundary: RouteError,
    children: [
      {
        index: true,
        lazy: async () => ({ Component: (await import('./storefront/StorefrontScreen')).StorefrontScreen }),
      },
      { path: 'good/:goodId', Component: OldGoodLink },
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
          { path: 'schedule/drops', lazy: async () => ({ Component: (await import('./admin/drops/DropsScreen')).DropsScreen }) },
          {
            path: 'schedule/drops/:dropId',
            lazy: async () => ({ Component: (await import('./admin/drops/DropEditorScreen')).DropEditorScreen }),
          },
          { path: 'goods', lazy: async () => ({ Component: (await import('./admin/goods/GoodsScreen')).GoodsScreen }) },
          {
            path: 'goods/photo-check',
            lazy: async () => ({ Component: (await import('./admin/goods/PhotoCheckScreen')).PhotoCheckScreen }),
          },
          { path: 'goods/bulk', lazy: async () => ({ Component: (await import('./admin/goods/BulkEditScreen')).BulkEditScreen }) },
          { path: 'goods/new', lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }) },
          {
            path: 'goods/:goodId',
            lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }),
          },
          { path: 'print', lazy: async () => ({ Component: (await import('./admin/print/PrintScreen')).PrintScreen }) },
          { path: 'more', lazy: async () => ({ Component: (await import('./admin/settings/MoreScreen')).MoreScreen }) },
          { path: 'more/messages', lazy: async () => ({ Component: (await import('./admin/messages/MessagesScreen')).MessagesScreen }) },
          { path: 'more/reviews', lazy: async () => ({ Component: (await import('./admin/reviews/ReviewsScreen')).ReviewsScreen }) },
          { path: 'more/drops', Component: OldDropLink },
          { path: 'more/drops/:dropId', Component: OldDropLink },
          {
            path: 'more/storefront',
            lazy: async () => ({ Component: (await import('./admin/settings/StorefrontContentScreen')).StorefrontContentScreen }),
          },
          {
            path: 'more/brand',
            lazy: async () => ({ Component: (await import('./admin/settings/BrandScreen')).BrandScreen }),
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
            path: 'more/calendar',
            lazy: async () => ({ Component: (await import('./admin/settings/CalendarScreen')).CalendarScreen }),
          },
          {
            path: 'more/emails',
            lazy: async () => ({ Component: (await import('./admin/settings/EmailsScreen')).EmailsScreen }),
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
