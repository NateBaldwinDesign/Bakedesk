/**
 * The blog admin on annathanfarms.com/admin (BLOG-05, D-232): its own small app for writing posts, separate from the
 * shop admin. It uses the same Google sign-in, but this address keeps its own sign-in.
 */
import { lazy, Suspense, useEffect } from 'react';
import { AppShell, Button, Group, Text } from '@mantine/core';
import { useQuery } from '@tanstack/react-query';
import { IconWorld } from '@tabler/icons-react';
import { Outlet, useOutletContext } from 'react-router';
import { ApiError, ping } from '../api/client';
import { GOOGLE_CLIENT_ID, SHOP_ID } from '../config';
import { checkSession } from '../admin/auth/authApi';
import { useSessionToken } from '../admin/auth/session';
import { useShopSettings } from '../admin/settings/settingsApi';
import { useScrollToTop } from '../admin/shell/useScrollToTop';
import { NotSetUp } from '../components/NotSetUp';
import { OfflineBanner } from '../components/OfflineBanner';
import { StandalonePage } from '../components/StandalonePage';
import { BakeryLoader } from '../components/BakeryLoader';
import { saveShopTheme } from '../theme/ShopThemeProvider';
import { pointAtBlogAdminManifest } from './blogAdminApp';
import classes from './BlogAdminShell.module.css';

const SignInScreen = lazy(() => import('../admin/auth/SignInScreen').then((module) => ({ default: module.SignInScreen })));
const AdminModals = lazy(() => import('../admin/shell/AdminModals').then((module) => ({ default: module.AdminModals })));

export interface BlogAdminContext {
  shopId: string;
}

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

function BlogAdminFrame({ shopId, token }: { shopId: string; token: string }) {
  // A refused token is cleared by adminCall, which brings back the sign-in screen. Offline, the frame stays.
  useQuery({
    queryKey: ['session', shopId, token],
    queryFn: ({ signal }) => checkSession(shopId, signal),
    retry: (failures, error) => !(error instanceof ApiError && error.code === 'UNAUTHORIZED') && failures < 1,
    staleTime: 5 * 60_000,
  });
  const shop = useQuery({ queryKey: ['ping', shopId], queryFn: ({ signal }) => ping(shopId, { signal }), staleTime: 5 * 60_000 });
  const savedTheme = useShopSettings(shopId).data?.theme;
  useEffect(() => {
    if (savedTheme) saveShopTheme(shopId, savedTheme);
  }, [shopId, savedTheme]);
  const shopName = shop.data?.data.shopName || 'Your shop';

  return (
    <AppShell header={{ height: 'calc(3.5rem + env(safe-area-inset-top))' }} padding="md" withBorder={false} className={classes.shell}>
      <AppShell.Header className={classes.header}>
        <Group justify="space-between" wrap="nowrap" h="100%" gap="sm">
          <Text ff="heading" fw={700} fz="var(--mantine-h4-font-size)" className={classes.title}>
            {shopName} Blog
          </Text>
          <Button component="a" href="/blog/" variant="subtle" size="compact-md" mih={44} leftSection={<IconWorld aria-hidden size={20} stroke={1.75} />}>
            View blog
          </Button>
        </Group>
      </AppShell.Header>
      <AppShell.Main className={classes.main}>
        <div className={classes.content}>
          <OfflineBanner />
          <Outlet context={{ shopId } satisfies BlogAdminContext} />
        </div>
      </AppShell.Main>
    </AppShell>
  );
}
