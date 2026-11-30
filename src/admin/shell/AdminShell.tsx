import { lazy, Suspense, useEffect } from 'react';
import { AppShell, Button, Center, Loader, Title, UnstyledButton, useMantineTheme } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { ModalsProvider } from '@mantine/modals';
import { useQuery } from '@tanstack/react-query';
import { IconBread, IconCalendar, IconDots, IconPrinter, IconReceipt } from '@tabler/icons-react';
import { Link, NavLink, Outlet, useOutletContext } from 'react-router';
import { ApiError, ping } from '../../api/client';
import { GOOGLE_CLIENT_ID, SHOP_ID } from '../../config';
import { checkSession } from '../auth/authApi';
import { useSessionToken } from '../auth/session';
import { NotSetUp } from '../../components/NotSetUp';
import { OfflineBanner } from '../../components/OfflineBanner';
import { StandalonePage } from '../../components/StandalonePage';
import { saveShopTheme } from '../../theme/ShopThemeProvider';
import { useShopSettings } from '../settings/settingsApi';
import { InstallBanner } from './InstallBanner';
import classes from './AdminShell.module.css';

// Signed-in bakers never see it, so it loads only when needed (admin bundle budget, plan Section 11).
const SignInScreen = lazy(() => import('../auth/SignInScreen').then((module) => ({ default: module.SignInScreen })));

export const ADMIN_TABS = [
  { to: '/admin/orders', label: 'Orders', Icon: IconReceipt },
  { to: '/admin/schedule', label: 'Schedule', Icon: IconCalendar },
  { to: '/admin/goods', label: 'Goods', Icon: IconBread },
  { to: '/admin/print', label: 'Print', Icon: IconPrinter },
  { to: '/admin/more', label: 'More', Icon: IconDots },
] as const;

/**
 * The admin frame: shop name on top and the five main pages (plan Section 8), clear of the iPhone notch and home bar.
 * Phones get tabs at the bottom; tablets and wider screens get a side navigation.
 */
export function AdminShell() {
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
            <Center mih="50vh">
              <Loader aria-label="Loading sign-in" />
            </Center>
          }
        >
          <SignInScreen shopId={shopId} googleClientId={GOOGLE_CLIENT_ID} />
        </Suspense>
      </StandalonePage>
    );
  }
  return (
    <ModalsProvider>
      <AdminFrame shopId={shopId} token={token} />
    </ModalsProvider>
  );
}

function AdminFrame({ shopId, token }: { shopId: string; token: string }) {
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
  // Read on the first render, so the wrong navigation never flashes on screen.
  const theme = useMantineTheme();
  const isWide = useMediaQuery(`(min-width: ${theme.breakpoints.sm})`, false, { getInitialValueInEffect: false });

  return (
    <AppShell
      header={{ height: 'calc(3.5rem + env(safe-area-inset-top))' }}
      navbar={isWide ? { width: '15rem', breakpoint: 'sm' } : undefined}
      footer={isWide ? undefined : { height: 'calc(4rem + env(safe-area-inset-bottom))' }}
      padding="md"
    >
      <AppShell.Header className={classes.header}>
        <Title order={1} size="h4" className={classes.title}>
          {shopName}
        </Title>
        <Button component={Link} to="/" variant="subtle" size="compact-md" mih={44}>
          View storefront
        </Button>
      </AppShell.Header>

      {isWide ? (
        <AppShell.Navbar aria-label="Main" className={classes.navbar}>
          {ADMIN_TABS.map((tab) => (
            // A plain button rather than Mantine's NavLink keeps the admin first load under 200 KB (D-038).
            <UnstyledButton key={tab.to} component={NavLink} to={tab.to} className={classes.navLink}>
              <tab.Icon aria-hidden size={22} stroke={1.75} />
              <span>{tab.label}</span>
            </UnstyledButton>
          ))}
        </AppShell.Navbar>
      ) : (
        <AppShell.Footer className={classes.footer}>
          <nav aria-label="Main" className={classes.tabs}>
            {ADMIN_TABS.map((tab) => (
              <UnstyledButton key={tab.to} component={NavLink} to={tab.to} className={classes.tab}>
                <tab.Icon aria-hidden size={24} stroke={1.75} />
                <span>{tab.label}</span>
              </UnstyledButton>
            ))}
          </nav>
        </AppShell.Footer>
      )}

      <AppShell.Main className={classes.main}>
        <div className={classes.content}>
          <OfflineBanner />
          <InstallBanner />
          <Outlet context={{ shopId } satisfies AdminContext} />
        </div>
      </AppShell.Main>
    </AppShell>
  );
}
