import { useState, useSyncExternalStore } from 'react';
import { RouterProvider } from 'react-router';
import { AppProviders } from './AppProviders';
import { SHOP_ID } from './config';
import { createQueryPersister } from './queryPersister';
import { UpdatePrompt } from './pwa/UpdatePrompt';
import { createAppRouter } from './routes';

type AppRouter = ReturnType<typeof createAppRouter>;

/** The app root. Tests pass a memory router; the site uses clean addresses (D-136). */
export function App({ router }: { router?: AppRouter }) {
  const [appRouter] = useState(() => router ?? createAppRouter());
  const [persister] = useState(() => createQueryPersister());
  return (
    <AppProviders shopId={SHOP_ID ?? undefined} persister={persister}>
      <RouterProvider router={appRouter} />
      <AppUpdates router={appRouter} />
    </AppProviders>
  );
}

/** Keeps the update rules in step with the page on screen, without redrawing the whole app on each move. */
function AppUpdates({ router }: { router: AppRouter }) {
  const { pathname, hash } = useSyncExternalStore(router.subscribe, () => router.state.location);
  return <UpdatePrompt screen={pathname} hash={hash} />;
}
