import { lazy, Suspense, useState, type ComponentType, type ReactNode } from 'react';
import type { MantineColorScheme } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import type { NotificationsProps } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PersistQueryClientProvider, type Persister } from '@tanstack/react-query-persist-client';
import type { ShopTheme } from './logic/contracts';
import { OtherTabSaves } from './components/OtherTabSaves';
import { CACHE_BUSTER, CACHE_MAX_AGE, shouldSaveQuery } from './queryPersister';
import { ShopThemeProvider } from './theme/ShopThemeProvider';
import classes from './theme/components.module.css';

/**
 * The toast area loads just after the first screen, so no first load carries it (BLOG-21). Toasts shown before it
 * arrives wait in the store. If the piece can't load (offline after an update), the app still works without toasts.
 */
const Notifications = lazy<ComponentType<NotificationsProps>>(() =>
  import('./components/ToastArea').then(
    (module) => ({ default: module.Notifications }),
    () => ({ default: () => null }),
  ),
);

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // gcTime matches the saved cache's age, or saved data would be dropped before it is used offline.
      queries: { staleTime: 30_000, gcTime: CACHE_MAX_AGE, retry: 1, refetchOnWindowFocus: true },
      mutations: { retry: 0 },
    },
  });
}

interface AppProvidersProps {
  children: ReactNode;
  shopTheme?: ShopTheme;
  shopId?: string;
  forceColorScheme?: Exclude<MantineColorScheme, 'auto'>;
  queryClient?: QueryClient;
  /** Saves the cache on this device for offline reading. The site passes one; tests usually don't. */
  persister?: Persister;
}

/** Every provider the app needs, in the order plan Section 14.1 requires. Tests render through this too.
 * `ModalsProvider` lives in the admin shell, so customer pages don't download it (D-027). */
export function AppProviders({ children, shopTheme, shopId, forceColorScheme, queryClient, persister }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());
  const content = (
    <ShopThemeProvider shopTheme={shopTheme} shopId={shopId} forceColorScheme={forceColorScheme}>
      <DatesProvider settings={{ firstDayOfWeek: 0 }}>
        <Suspense fallback={null}>
          <Notifications position="bottom-center" classNames={{ root: classes.notifications }} />
        </Suspense>
        {shopId && <OtherTabSaves />}
        {children}
      </DatesProvider>
    </ShopThemeProvider>
  );
  if (!persister) return <QueryClientProvider client={client}>{content}</QueryClientProvider>;
  return (
    <PersistQueryClientProvider
      client={client}
      persistOptions={{
        persister,
        maxAge: CACHE_MAX_AGE,
        buster: CACHE_BUSTER,
        dehydrateOptions: { shouldDehydrateQuery: shouldSaveQuery },
      }}
    >
      {content}
    </PersistQueryClientProvider>
  );
}
