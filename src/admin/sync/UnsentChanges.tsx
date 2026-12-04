/**
 * The save list in the admin header (D-134): "Saving 2…", "3 unsent" while offline, or "1 didn't save".
 * Tapping it lists the changes; one that didn't save can be tried again or dismissed. Leaving the app with
 * changes still waiting asks first. The list itself loads only when needed, to keep the first load small.
 */
import { lazy, Suspense, useEffect } from 'react';
import type { QueueStatus } from './saveQueue';
import { useUnsentChanges } from './useInstantSave';

const UnsentChangesPopover = lazy(() =>
  import('./UnsentChangesPopover').then((module) => ({ default: module.UnsentChangesPopover })),
);

/** The short words on the header button, or nothing when there's nothing to tell. */
export function unsentSummary({ phase, pending, failed }: QueueStatus): string {
  if (failed.length > 0) return `${failed.length} didn’t save`;
  if (pending.length === 0) return '';
  switch (phase) {
    case 'offline':
      return `${pending.length} unsent`;
    case 'paused':
      return 'Sign in to save';
    case 'elsewhere':
    case 'idle':
    case 'sending':
    case 'retrying':
      return `Saving ${pending.length}…`;
  }
}

export function UnsentChanges({ shopId }: { shopId: string }) {
  const status = useUnsentChanges(shopId);
  const waiting = status.pending.length > 0;

  useEffect(() => {
    if (!waiting) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [waiting]);

  const summary = unsentSummary(status);
  if (!summary) return null;
  return (
    <Suspense fallback={null}>
      <UnsentChangesPopover shopId={shopId} status={status} summary={summary} />
    </Suspense>
  );
}
