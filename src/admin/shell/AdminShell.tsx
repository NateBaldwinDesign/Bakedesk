import { lazy, Suspense, useEffect } from 'react';
import { AppShell, Button, Image, Text, UnstyledButton } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import {
  IconBread,
  IconBuildingStore,
  IconCalendarEvent,
  IconInbox,
  IconReceipt,
  IconSettings,
  IconWorld,
} from '@tabler/icons-react';
import { Link, Outlet, useLocation, useOutletContext } from 'react-router';
import { ApiError, ping } from '../../api/client';
import { GOOGLE_CLIENT_ID, SHOP_ID } from '../../config';
import { checkSession } from '../auth/authApi';
import { useSessionToken } from '../auth/session';
import { useFirebaseDevice } from '../auth/firebaseDevice';
import { NotSetUp } from '../../components/NotSetUp';
import { OfflineBanner } from '../../components/OfflineBanner';
import { StandalonePage } from '../../components/StandalonePage';
import { saveShopTheme } from '../../theme/ShopThemeProvider';
import { logoUrl, useShopSettings } from '../settings/settingsApi';
import { useShopIcon } from '../../components/useShopIcon';
import { InstallBanner } from './InstallBanner';
import { useIsWideScreen } from './useIsWideScreen';
import { useScrollToTop } from './useScrollToTop';
import { usePrefetchAdminData } from './usePrefetchAdminData';
import { isTabActive, useTabBadges } from './tabBadges';
import classes from './AdminShell.module.css';
import { LiveUpdates } from './LiveUpdates';
import { UnsentChanges } from '../sync/UnsentChanges';
import { BakeryLoader } from '../../components/BakeryLoader';
import { NavigationBadge } from '../../components/NavigationBadge';

// Signed-in bakers never see it, so it loads only when needed (admin bundle budget, plan Section 11).
const SignInScreen = lazy(() => import('../auth/SignInScreen').then((module) => ({ default: module.SignInScreen })));
// Only wide screens need it, and it keeps Mantine's NavLink out of the admin's first load (D-043).
// `modals.*` calls reach the provider through window events, so it can sit beside the admin and load after it.
const AdminModals = lazy(() => import('./AdminModals').then((module) => ({ default: module.AdminModals })));
const SideNav = lazy(() => import('./SideNav').then((module) => ({ default: module.SideNav })));
// Waits for Settings anyway, so it loads alongside them (FS-02).
const FarmstandSwitch = lazy(() =>
  import('../farmstand/FarmstandSwitch').then((module) => ({ default: module.FarmstandSwitch })),
);

/** The main pages, Orders first (NAV-DROPS-01, ADMIN-ORDERS-02). */
export const ADMIN_TABS = [
  { to: '/admin/orders', label: 'Orders', Icon: IconReceipt },
  { to: '/admin/drops', label: 'Drops', Icon: IconCalendarEvent },
  { to: '/admin/farmstand', label: 'Farmstand', Icon: IconBuildingStore },
  { to: '/admin/goods', label: 'Goods', Icon: IconBread },
  { to: '/admin/inbox', label: 'Inbox', Icon: IconInbox },
  { to: '/admin/more', label: 'Settings', Icon: IconSettings },
] as const;

/** The floating pill of tabs on phones, with counts on Orders and Inbox. */
function PhoneTabs({ shopId }: { shopId: string }) {
  const { pathname } = useLocation();
  const badges = useTabBadges(shopId);
  return (
    <nav aria-label="Main" className={classes.tabs}>
      {ADMIN_TABS.map((tab) => {
        const badge = badges[tab.to];
        return (
          <UnstyledButton
            key={tab.to}
            component={Link}
            to={tab.to}
            aria-current={isTabActive(tab.to, pathname) ? 'page' : undefined}
            className={classes.tab}
          >
            <span className={classes.tabIcon}>
              <tab.Icon aria-hidden size={24} stroke={1.75} />
              {badge && (
                <NavigationBadge size="xs" className={classes.tabBadge} count={badge.count} label={badge.label} />
              )}
            </span>
            <span>{tab.label}</span>
          </UnstyledButton>
        );
      })}
    </nav>
  );
}

/**
 * The admin frame: shop name on top and the five main pages (plan Section 8), clear of the iPhone notch and home bar.
 * Phones get a floating pill of tabs at the bottom; tablets and wider screens get a side navigation with no
 * background of its own, and the page floats in a rounded panel beside it (D-072).
 */
export function AdminShell() {
  useScrollToTop();
  if (!SHOP_ID) {
    return (
      <StandalonePage>
        <NotSetUp audience="baker" />
      </StandalonePage>
    );
  }
  return <AdminGate shopId={SHOP_ID} />;
}

/** What every admin screen gets from the shell. */
export interface AdminContext {
  shopId: string;
}

export const useAdminContext = () => useOutletContext<AdminContext>();

/** Shows the sign-in screen until this device has a session token. */
function AdminGate({ shopId }: { shopId: string }) {
  const token = useSessionToken(shopId);
  if (!token) {
    return (
      <StandalonePage>
        <Suspense
          fallback={
            <BakeryLoader name="Loading sign-in" />
          }
        >
          <SignInScreen shopId={shopId} googleClientId={GOOGLE_CLIENT_ID} />
        </Suspense>
      </StandalonePage>
    );
  }
  return (
    <>
      <Suspense fallback={null}>
        <AdminModals />
      </Suspense>
      <LiveUpdates shopId={shopId} />
      <AdminFrame shopId={shopId} token={token} />
    </>
  );
}

function AdminFrame({ shopId, token }: { shopId: string; token: string }) {
  useFirebaseDevice(shopId, token);
  // A refused token is cleared by adminCall, which brings back the sign-in screen. Offline, the frame stays.
  useQuery({
    queryKey: ['session', shopId, token],
    queryFn: ({ signal }) => checkSession(shopId, signal),
    retry: (failures, error) => !(error instanceof ApiError && error.code === 'UNAUTHORIZED') && failures < 1,
    staleTime: 5 * 60_000,
  });
  const shop = useQuery({
    queryKey: ['ping', shopId],
    queryFn: ({ signal }) => ping(shopId, { signal }),
    staleTime: 5 * 60_000,
  });
  const shopName = shop.data?.data.shopName || 'Your shop';
  // The Sheet's accent color recolors the admin as soon as it arrives.
  const settings = useShopSettings(shopId);
  const savedTheme = settings.data?.theme;
  useEffect(() => {
    if (savedTheme) saveShopTheme(shopId, savedTheme);
  }, [shopId, savedTheme]);
  usePrefetchAdminData(shopId, settings.isSuccess);
  const logo = settings.data ? logoUrl(settings.data.settings) : '';
  useShopIcon(logo);
  const isWide = useIsWideScreen();
  const showShopName = isWide || !logo;
  // Nothing saved yet and the shop is being asked: the screens load underneath while the loader shows.
  const coldStart = settings.data === undefined && settings.fetchStatus === 'fetching';

  return (
    <AppShell
      header={{ height: 'calc(3.5rem + env(safe-area-inset-top))' }}
      navbar={isWide ? { width: '15rem', breakpoint: 'sm' } : undefined}
      footer={isWide ? undefined : { height: 'calc(4rem + max(0.75rem, env(safe-area-inset-bottom)))' }}
      padding="md"
      withBorder={false}
      className={classes.shell}
    >
      <AppShell.Header className={classes.header}>
        {/* The logo labels the frame on phones; each page's own title is its H1. */}
        {logo && (
          <Image
            src={logo}
            alt={showShopName ? '' : shopName}
            w={40}
            h={40}
            fit="contain"
            radius="sm"
            mr={showShopName ? undefined : 'auto'}
            className={classes.logo}
          />
        )}
        {showShopName && (
          <Text ff="heading" fw={700} fz="var(--mantine-h4-font-size)" className={classes.title}>
            {shopName}
          </Text>
        )}
        <UnsentChanges shopId={shopId} />
        <Suspense fallback={null}>
          <FarmstandSwitch shopId={shopId} wide={isWide} />
        </Suspense>
        {/* Just the icon on the narrowest phones, so the shop name keeps some room. */}
        <Button
          component={Link}
          to="/"
          reloadDocument
          variant="subtle"
          size="compact-md"
          mih={44}
          miw={44}
          aria-label="View storefront"
          className={classes.storefrontLink}
        >
          <IconWorld aria-hidden size={20} stroke={1.75} className={classes.storefrontIcon} />
          <span className={classes.storefrontText}>View storefront</span>
        </Button>
      </AppShell.Header>

      {isWide ? (
        <AppShell.Navbar aria-label="Main" className={classes.navbar}>
          <Suspense fallback={null}>
            <SideNav shopId={shopId} />
          </Suspense>
        </AppShell.Navbar>
      ) : (
        <AppShell.Footer className={classes.footer}>
          <PhoneTabs shopId={shopId} />
        </AppShell.Footer>
      )}

      <AppShell.Main className={classes.main}>
        <div className={classes.panel}>
          <div className={classes.content}>
            <div className="bd-no-print">
              <OfflineBanner />
              <InstallBanner />
            </div>
            <Outlet context={{ shopId } satisfies AdminContext} />
          </div>
        </div>
      </AppShell.Main>
      {coldStart && (
        <BakeryLoader fullScreen label="Getting your shop ready…" />
      )}
    </AppShell>
  );
}
