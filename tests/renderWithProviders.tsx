import type { ReactElement } from 'react';
import { ModalsProvider } from '@mantine/modals';
import { render } from '@testing-library/react';
import { AppProviders, createQueryClient } from '../src/AppProviders';
import { buildShopTheme } from '../src/logic/theme';

interface Options {
  /** Build the shop theme from this accent instead of using the default olive theme. */
  accent?: string;
  colorScheme?: 'light' | 'dark';
  /** The active shop, as the site passes it; needed for a drop's own colors. */
  shopId?: string;
}

/** Renders a component inside the app's real providers (plan Section 14.1). */
export function renderWithProviders(ui: ReactElement, { accent, colorScheme = 'light', shopId }: Options = {}) {
  const queryClient = createQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  return render(
    <AppProviders
      shopTheme={accent ? buildShopTheme(accent) : undefined}
      shopId={shopId}
      forceColorScheme={colorScheme}
      queryClient={queryClient}
    >
      {/* The admin shell adds this on the site; tests of admin parts need it too. */}
      <ModalsProvider>{ui}</ModalsProvider>
    </AppProviders>,
  );
}
