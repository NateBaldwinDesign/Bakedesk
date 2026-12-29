/**
 * The blog admin on annathanfarms.com/admin (BLOG-05, D-232): its own small app for writing posts, separate from the
 * shop admin. It uses the same Google sign-in, but this address keeps its own sign-in.
 */
import { lazy, Suspense, useEffect } from 'react';
import { AppShell, Button, Image, Text, UnstyledButton } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconWorld } from '@tabler/icons-react';
import { Link, Outlet, useLocation, useOutletContext } from 'react-router';
import { ApiError, ping } from '../api/client';
import { APP_NAME, GOOGLE_CLIENT_ID, SHOP_ID } from '../config';
import { checkSession } from '../admin/auth/authApi';
import { useSessionToken } from '../admin/auth/session';
import { logoUrl, useShopSettings } from '../admin/settings/settingsApi';
import { useIsWideScreen } from '../admin/shell/useIsWideScreen';
import type { AdminContext } from '../admin/shell/adminContext';
import { useScrollToTop } from '../admin/shell/useScrollToTop';
import { NotSetUp } from '../components/NotSetUp';
import { OfflineBanner } from '../components/OfflineBanner';
import { InstallBanner } from '../admin/shell/InstallBanner';
import { StandalonePage } from '../components/StandalonePage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useShopIcon } from '../components/useShopIcon';
import { saveShopTheme } from '../theme/ShopThemeProvider';
import { blogAdminName, pointAtBlogAdminManifest } from './blogAdminApp';
import classes from '../admin/shell/AdminShell.module.css';
import { BLOG_ADMIN_TABS, isBlogTabActive } from './blogAdminTabs';

const SignInScreen = lazy(() => import('../admin/auth/SignInScreen').then((module) => ({ default: module.SignInScreen })));
// Only wide screens need it, and it keeps Mantine's NavLink out of the first load.
const BlogSideNav = lazy(() => import('./BlogSideNav').then((module) => ({ default: module.BlogSideNav })));
const BlogSaveStatus = lazy(() => import('./BlogSaveStatus').then((module) => ({ default: module.BlogSaveStatus })));
const AdminModals = lazy(() => import('../admin/shell/AdminModals').then((module) => ({ default: module.AdminModals })));

/** The same as the shop admin's, so the shop's Brand and Appearance screens work here (BLOG-16). */
export type BlogAdminContext = AdminContext;

export const useBlogAdminContext = () => useOutletContext<BlogAdminContext>();

export function BlogAdminShell() {
  useScrollToTop();
  useEffect(() => pointAtBlogAdminManifest(), []);
  if (!SHOP_ID) {
    return (
      <StandalonePage>
        <NotSetUp audience="baker" />
      </StandalonePage>
    );
  }
  return <BlogAdminGate shopId={SHOP_ID} />;
}

function BlogAdminGate({ shopId }: { shopId: string }) {
  const token = useSessionToken(shopId);
  if (!token) {
    return (
      <StandalonePage>
        <Suspense fallback={<BakeryLoader name="Loading sign-in" />}>
          <SignInScreen shopId={shopId} googleClientId={GOOGLE_CLIENT_ID} admin="blog" />
        </Suspense>
      </StandalonePage>
    );
  }
  return (
    <>
      <Suspense fallback={null}>
        <AdminModals />
      </Suspense>
      <BlogAdminFrame shopId={shopId} token={token} />
    </>
  );
}

/** The floating pill of tabs on phones, like the shop admin's. */
function PhoneTabs() {
  const { pathname } = useLocation();
  return (
    <nav aria-label="Main" className={classes.tabs}>
      {BLOG_ADMIN_TABS.map((tab) => (
        <UnstyledButton
          key={tab.to}
          component={Link}
          to={tab.to}
          aria-current={isBlogTabActive(tab.to, pathname) ? 'page' : undefined}
          className={classes.tab}
        >
          <span className={classes.tabIcon}>
            <tab.Icon aria-hidden size={24} stroke={1.75} />
          </span>
          <span>{tab.label}</span>
        </UnstyledButton>
      ))}
    </nav>
  );
}

/**
 * The same frame as the shop admin (BLOG-16): the logo and name on top, side navigation on wide screens with the page
 * in a rounded panel beside it, and a floating pill of tabs on phones.
 */
function BlogAdminFrame({ shopId, token }: { shopId: string; token: string }) {
  // A refused token is cleared by adminCall, which brings back the sign-in screen. Offline, the frame stays.
  useQuery({
    queryKey: ['session', shopId, token],
    queryFn: ({ signal }) => checkSession(shopId, signal),
    retry: (failures, error) => !(error instanceof ApiError && error.code === 'UNAUTHORIZED') && failures < 1,
    staleTime: 5 * 60_000,
  });
  const shop = useQuery({ queryKey: ['ping', shopId], queryFn: ({ signal }) => ping(shopId, { signal }), staleTime: 5 * 60_000 });
  const settings = useShopSettings(shopId);
  const savedTheme = settings.data?.theme;
  useEffect(() => {
    if (savedTheme) saveShopTheme(shopId, savedTheme);
  }, [shopId, savedTheme]);
  const logo = settings.data ? logoUrl(settings.data.settings) : '';
  useShopIcon(logo);
  const isWide = useIsWideScreen();
  const showName = isWide || !logo;
  const name = `${shop.data?.data.shopName || 'Your shop'} Blog`;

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
        {logo && (
          <Image
            src={logo}
            alt={showName ? '' : name}
            w={40}
            h={40}
            fit="contain"
            radius="sm"
            mr={showName ? undefined : 'auto'}
            className={classes.logo}
          />
        )}
        {showName && (
          <Text ff="heading" fw={700} fz="var(--mantine-h4-font-size)" className={classes.title}>
            {name}
          </Text>
        )}
        <Suspense fallback={null}>
          <BlogSaveStatus shopId={shopId} />
        </Suspense>
        {/* Just the icon on the narrowest phones, so the name keeps some room. */}
        <Button
          component="a"
          href="/blog/"
          variant="subtle"
          size="compact-md"
          mih={44}
          miw={44}
          aria-label="View blog"
          className={classes.storefrontLink}
        >
          <IconWorld aria-hidden size={20} stroke={1.75} className={classes.storefrontIcon} />
          <span className={classes.storefrontText}>View blog</span>
        </Button>
      </AppShell.Header>

      {isWide ? (
        <AppShell.Navbar aria-label="Main" className={classes.navbar}>
          <Suspense fallback={null}>
            <BlogSideNav />
          </Suspense>
        </AppShell.Navbar>
      ) : (
        <AppShell.Footer className={classes.footer}>
          <PhoneTabs />
        </AppShell.Footer>
      )}

      <AppShell.Main className={classes.main}>
        <div className={classes.panel}>
          <div className={classes.content}>
            <OfflineBanner />
            <InstallBanner appName={blogAdminName(APP_NAME)} />
            <Outlet context={{ shopId } satisfies BlogAdminContext} />
          </div>
        </div>
      </AppShell.Main>
    </AppShell>
  );
}
