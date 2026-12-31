import { Button, Group, Text } from '@mantine/core';
import { lazy, Suspense, useEffect, useState } from 'react';
import { z } from 'zod';
import { createBrowserRouter, Link, Navigate, Outlet, useLocation, useRouteError, type RouteObject } from 'react-router';
import { orderTokenFromHash, upgradeHashAddress } from './legacyAddress';
import { captureTestLink } from './storefront/testMode';
import { ScreenPlaceholder } from './components/ScreenPlaceholder';
import { RouteProgress } from './components/RouteProgress';
import { StandalonePage } from './components/StandalonePage';
import { BakeryLoader, StorefrontLoader } from './components/BakeryLoader';
import { pageTitle } from './siteBrand';
import { loadGoogleTag } from './analytics';
import { isBlogPath, isLandingHost, landingRedirect } from './landing';
import { leaveFor } from './leave';
import { SITE } from './siteConfig';
import { isMissingAppPiece, missingPieceUrl, shouldReloadForMissingPiece } from './pwa/missingPiece';
import { refreshAppFile } from './api/client';
import { readSessionJson, writeSessionJson } from './storage';

function Loading() {
  const { pathname, hash } = useLocation();
  if ((pathname === '/' && orderTokenFromHash(hash) === null) || pathname === '/farmstand' || pathname === '/landing' || pathname.startsWith('/drops/')) return <StorefrontLoader />;
  return <BakeryLoader fullScreen name="Loading" />;
}

const onLandingHost = () => isLandingHost(window.location.hostname, SITE);

/** Somewhere to go other than the broken screen, since Reload reopens the same one. */
function wayOut(pathname: string): { to: string; label: string } {
  if (!pathname.startsWith('/admin')) return { to: '/', label: 'Go to the shop' };
  if (onLandingHost()) return { to: '/admin', label: 'Go to Posts' };
  if (pathname.startsWith('/admin/more')) return { to: '/admin/drops', label: 'Go to Drops' };
  return { to: '/admin/more', label: 'Go to More' };
}

const RELOAD_KEY = 'missingPieceReloadAt';

/** Shown when a screen fails to load or draw. The error text helps the owner report what broke. */
export function RouteError() {
  const error = useRouteError();
  const { pathname } = useLocation();
  const detail = error instanceof Error ? error.message : typeof error === 'string' ? error : '';
  // A page opened before a site update can miss a piece of the old app; one quiet reload fetches the new one.
  const [reloading] = useState(() => shouldReloadForMissingPiece(detail, readSessionJson(RELOAD_KEY, z.number()), Date.now()));
  const reload = async () => {
    const url = missingPieceUrl(detail, window.location.origin);
    // Safari doesn't name the missing file; a short pause gives a just-updated site time to finish arriving (LOAD-02).
    if (url) await refreshAppFile(url);
    else if (isMissingAppPiece(detail)) await new Promise((resolve) => setTimeout(resolve, 3000));
    window.location.reload();
  };
  useEffect(() => {
    if (!reloading) return;
    writeSessionJson(RELOAD_KEY, Date.now());
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, when the screen opens
  }, [reloading]);
  const out = wayOut(pathname);
  if (reloading) return <BakeryLoader fullScreen name="Loading the latest version" />;
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Something went wrong" order={1}>Reload the app to try again.</ScreenPlaceholder>
      {detail !== '' && (
        <Text size="sm" c="dimmed" mt="sm" style={{ overflowWrap: 'anywhere' }}>
          Details: {detail}
        </Text>
      )}
      <Group mt="md">
        <Button onClick={() => void reload()}>Reload</Button>
        <Button component={Link} to={out.to} variant="light">
          {out.label}
        </Button>
      </Group>
    </StandalonePage>
  );
}

/** Sends an old admin address to where its page lives now, keeping the address's details (NAV-DROPS-01, ADMIN-ORDERS-02). */
function MovedTo({ to, add = {} }: { to: string; add?: Record<string, string> }) {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  Object.entries(add).forEach(([key, value]) => params.set(key, value));
  const query = params.toString();
  return <Navigate to={query === '' ? to : `${to}?${query}`} replace />;
}

function NotFound() {
  const { pathname } = useLocation();
  if (isBlogPath(pathname)) {
    return (
      <StandalonePage>
        <ScreenPlaceholder title="Post not found" order={1}>
          This post isn’t on the blog. If it was just published, it shows up a few minutes after the blog updates.
        </ScreenPlaceholder>
        <Button mt="md" component="a" href="/blog/" variant="light">
          Go to the blog
        </Button>
      </StandalonePage>
    );
  }
  return (
    <StandalonePage>
      <ScreenPlaceholder title="Page not found" order={1}>That link does not match any page.</ScreenPlaceholder>
      <Button mt="md" component={Link} to="/" variant="light">
        Go to the shop
      </Button>
    </StandalonePage>
  );
}

const StorefrontScreen = lazy(async () => ({ default: (await import('./storefront/StorefrontScreen')).StorefrontScreen }));
const InvoiceScreen = lazy(async () => ({ default: (await import('./invoice/InvoiceScreen')).InvoiceScreen }));

/**
 * The home page is the storefront, or a customer's order page when the address ends in `#/i/CODE` (D-136). On the
 * landing address (annathanfarms.com) it is the landing page (SITE-04).
 */
export function HomeScreen() {
  const token = orderTokenFromHash(useLocation().hash);
  const page = isLandingHost(window.location.hostname, SITE) ? 'landing' : 'home';
  return <Suspense fallback={<Loading />}>{token === null ? <StorefrontScreen page={page} /> : <InvoiceScreen token={token} />}</Suspense>;
}

/** Keeps the browser tab title in step with the page: the shop's on customer pages, the admin's on admin pages. */
export function RootLayout() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = pageTitle(pathname, onLandingHost());
    if (!pathname.startsWith('/admin')) loadGoogleTag();
  }, [pathname]);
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
      { index: true, Component: HomeScreen },
      {
        path: 'farmstand',
        element: (
          <Suspense fallback={<Loading />}>
            <StorefrontScreen page="farmstand" />
          </Suspense>
        ),
      },
      {
        // A preview of the landing page on the shop's own address, before annathanfarms.com points here (SITE-04).
        path: 'landing',
        element: (
          <Suspense fallback={<Loading />}>
            <StorefrontScreen page="landing" />
          </Suspense>
        ),
      },
      {
        // Only on Cloudflare Pages, which serves the app for any address; GitHub Pages has no copy for it (SITE-02, D-224).
        path: 'drops/:slug',
        element: (
          <Suspense fallback={<Loading />}>
            <StorefrontScreen page="drop" />
          </Suspense>
        ),
      },
      { path: 'request', lazy: async () => ({ Component: (await import('./storefront/RequestScreen')).RequestScreen }) },
      {
        path: 'admin',
        lazy: async () => ({ Component: (await import('./admin/shell/AdminShell')).AdminShell }),
        children: [
          { index: true, element: <Navigate to="orders" replace /> },
          { path: 'orders', lazy: async () => ({ Component: (await import('./admin/orders/OrdersScreen')).OrdersScreen }) },
          { path: 'print', lazy: async () => ({ Component: (await import('./admin/print/PrintPage')).PrintPage }) },
          { path: 'drops', lazy: async () => ({ Component: (await import('./admin/drops/DropsScreen')).DropsScreen }) },
          {
            path: 'drops/new',
            lazy: async () => ({ Component: (await import('./admin/drops/DropEditorScreen')).DropEditorScreen }),
          },
          { path: 'drop', lazy: async () => ({ Component: (await import('./admin/drops/DropScreen')).DropScreen }) },
          { path: 'inbox', lazy: async () => ({ Component: (await import('./admin/messages/MessagesScreen')).MessagesScreen }) },
          { path: 'inbox/reviews', lazy: async () => ({ Component: (await import('./admin/reviews/ReviewsScreen')).ReviewsScreen }) },
          { path: 'inbox/archived', lazy: async () => ({ Component: (await import('./admin/inbox/ArchivedScreen')).ArchivedScreen }) },
          // Old addresses from alert emails, calendar events and bookmarks (NAV-DROPS-01).
          { path: 'drops/none', element: <MovedTo to="/admin/orders" add={{ drop: 'none' }} /> },
          { path: 'schedule', element: <MovedTo to="/admin/drops" /> },
          { path: 'schedule/drops', element: <MovedTo to="/admin/drops" /> },
          { path: 'schedule/drops/new', element: <MovedTo to="/admin/drops/new" /> },
          { path: 'schedule/drop', element: <MovedTo to="/admin/drop" add={{ tab: 'details' }} /> },
          { path: 'more/messages', element: <MovedTo to="/admin/inbox" /> },
          { path: 'more/reviews', element: <MovedTo to="/admin/inbox/reviews" /> },
          { path: 'orders/new', lazy: async () => ({ Component: (await import('./admin/orders/OrderEditorScreen')).OrderEditorScreen }) },
          { path: 'farmstand', lazy: async () => ({ Component: (await import('./admin/farmstand/FarmstandScreen')).FarmstandScreen }) },
          {
            path: 'order/edit',
            lazy: async () => ({ Component: (await import('./admin/orders/OrderEditorScreen')).OrderEditorScreen }),
          },
          {
            path: 'order',
            lazy: async () => ({ Component: (await import('./admin/orders/OrderDetailScreen')).OrderDetailScreen }),
          },
          { path: 'goods', lazy: async () => ({ Component: (await import('./admin/goods/GoodsScreen')).GoodsScreen }) },
          {
            path: 'goods/photo-check',
            lazy: async () => ({ Component: (await import('./admin/goods/PhotoCheckScreen')).PhotoCheckScreen }),
          },
          { path: 'goods/bulk', lazy: async () => ({ Component: (await import('./admin/goods/BulkEditScreen')).BulkEditScreen }) },
          { path: 'goods/new', lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }) },
          {
            path: 'good',
            lazy: async () => ({ Component: (await import('./admin/goods/GoodEditorScreen')).GoodEditorScreen }),
          },
          { path: 'more', lazy: async () => ({ Component: (await import('./admin/settings/MoreScreen')).MoreScreen }) },
          {
            path: 'more/ordering',
            lazy: async () => ({ Component: (await import('./admin/settings/OrderingRulesScreen')).OrderingRulesScreen }),
          },
          {
            path: 'more/pickup-delivery',
            lazy: async () => ({ Component: (await import('./admin/settings/PickupDeliveryScreen')).PickupDeliveryScreen }),
          },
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
            path: 'more/ingredients',
            lazy: async () => ({ Component: (await import('./admin/settings/IngredientsScreen')).IngredientsScreen }),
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
      { path: '*', Component: NotFound },
    ],
  },
];

/** On the landing address (annathanfarms.com): the landing page, and the blog admin at `/admin` (BLOG-05, D-232). */
export const landingRoutes: RouteObject[] = [
  {
    Component: RootLayout,
    HydrateFallback: Loading,
    ErrorBoundary: RouteError,
    children: [
      { index: true, Component: HomeScreen },
      {
        path: 'admin',
        lazy: async () => ({ Component: (await import('./blogAdmin/BlogAdminShell')).BlogAdminShell }),
        children: [
          { index: true, lazy: async () => ({ Component: (await import('./blogAdmin/PostsScreen')).PostsScreen }) },
          { path: 'post', lazy: async () => ({ Component: (await import('./blogAdmin/PostEditorScreen')).PostEditorScreen }) },
          { path: 'pages', lazy: async () => ({ Component: (await import('./blogAdmin/PagesScreen')).PagesScreen }) },
          { path: 'page', lazy: async () => ({ Component: (await import('./blogAdmin/PostEditorScreen')).PageEditorScreen }) },
          { path: 'categories', lazy: async () => ({ Component: (await import('./blogAdmin/CategoriesScreen')).CategoriesScreen }) },
          { path: 'settings', lazy: async () => ({ Component: (await import('./blogAdmin/SettingsScreen')).SettingsScreen }) },
          { path: 'settings/author', lazy: async () => ({ Component: (await import('./blogAdmin/AuthorScreen')).AuthorScreen }) },
          { path: 'settings/home', lazy: async () => ({ Component: (await import('./blogAdmin/HomeScreen')).HomeScreen }) },
          { path: 'settings/ads', lazy: async () => ({ Component: (await import('./blogAdmin/AdsScreen')).AdsScreen }) },
          // The shop's own Brand and Appearance screens: they change the same Settings (BLOG-16).
          { path: 'settings/brand', lazy: async () => ({ Component: (await import('./admin/settings/BrandScreen')).BrandScreen }) },
          {
            path: 'settings/appearance',
            lazy: async () => ({ Component: (await import('./admin/settings/AppearanceScreen')).AppearanceScreen }),
          },
          { path: 'author', element: <MovedTo to="/admin/settings/author" /> },
          { path: '*', Component: NotFound },
        ],
      },
      { path: '*', Component: NotFound },
    ],
  },
];

/**
 * Clean addresses (D-136). The build writes a page for each address in `routePaths.ts`, since GitHub Pages can't send
 * unknown addresses to the app. Old `#/` links are swapped for their clean form first, without a reload. On the
 * landing address, any other page moves to the shop (SITE-04).
 */
export function createAppRouter() {
  const away = landingRedirect(window.location, SITE);
  if (away !== null) leaveFor(away);
  captureTestLink();
  const next = upgradeHashAddress(window.location.hash);
  if (next !== null) window.history.replaceState(null, '', `${import.meta.env.BASE_URL.replace(/\/$/, '')}${next}`);
  return createBrowserRouter(onLandingHost() ? landingRoutes : routes, { basename: import.meta.env.BASE_URL });
}
