import { useState, type ReactNode } from 'react';
import type { MantineColorScheme } from '@mantine/core';
import { DatesProvider } from '@mantine/dates';
import { ModalsProvider } from '@mantine/modals';
import { Notifications } from '@mantine/notifications';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ShopTheme } from './logic/contracts';
import { ShopThemeProvider } from './theme/ShopThemeProvider';
import classes from './theme/components.module.css';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: true },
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
}

/** Every provider the app needs, in the order plan Section 14.1 requires. Tests render through this too. */
export function AppProviders({ children, shopTheme, shopId, forceColorScheme, queryClient }: AppProvidersProps) {
  const [client] = useState(() => queryClient ?? createQueryClient());
  return (
    <QueryClientProvider client={client}>
      <ShopThemeProvider shopTheme={shopTheme} shopId={shopId} forceColorScheme={forceColorScheme}>
        <DatesProvider settings={{ firstDayOfWeek: 0 }}>
          <ModalsProvider>
            <Notifications position="bottom-center" classNames={{ root: classes.notifications }} />
            {children}
          </ModalsProvider>
        </DatesProvider>
      </ShopThemeProvider>
    </QueryClientProvider>
  );
}
