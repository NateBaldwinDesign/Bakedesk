import { useState } from 'react';
import { RouterProvider } from 'react-router';
import { AppProviders } from './AppProviders';
import { SHOP_ID } from './config';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { createAppRouter } from './routes';

type AppRouter = ReturnType<typeof createAppRouter>;

/** The app root. Tests pass a memory router; the site uses hash routing. */
export function App({ router }: { router?: AppRouter }) {
  const [appRouter] = useState(() => router ?? createAppRouter());
  return (
    <AppProviders shopId={SHOP_ID ?? undefined}>
      <RouterProvider router={appRouter} />
      <UpdatePrompt />
    </AppProviders>
  );
}
