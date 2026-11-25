import { useState } from 'react';
import { RouterProvider } from 'react-router';
import { useShops } from './api/shops';
import { AppProviders } from './AppProviders';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { createAppRouter } from './routes';

type AppRouter = ReturnType<typeof createAppRouter>;

/** The app root. Tests pass a memory router; the site uses hash routing. */
export function App({ router }: { router?: AppRouter }) {
  const [appRouter] = useState(() => router ?? createAppRouter());
  const { activeId } = useShops();
  return (
    <AppProviders shopId={activeId ?? undefined}>
      <RouterProvider router={appRouter} />
      <UpdatePrompt />
    </AppProviders>
  );
}
