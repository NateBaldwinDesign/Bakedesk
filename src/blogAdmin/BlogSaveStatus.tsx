/**
 * Brand and Appearance save each change as it's made (BLOG-16). This keeps those saves going in the blog admin, as
 * the shop admin does: it sends waiting changes when the app opens and when the device is back online, and the
 * header says when a change is waiting or didn't save.
 */
import { useEffect } from 'react';
import { Group, Loader, Text } from '@mantine/core';
import { useIsMutating, useQueryClient } from '@tanstack/react-query';
import { blogSaveKey } from './blogAdminApi';
import { saveQueue } from '../admin/sync/saveQueue';
import { UnsentChanges } from '../admin/sync/UnsentChanges';

export function BlogSaveStatus({ shopId }: { shopId: string }) {
  const client = useQueryClient();
  useEffect(() => {
    // Reload from the Sheet: it confirms the changes, or puts back what was there when one didn't save.
    const stopSettled = saveQueue.onSettled((settledShop) => {
      if (settledShop === shopId) void client.invalidateQueries();
    });
    const resume = () => saveQueue.resume(shopId);
    resume();
    window.addEventListener('online', resume);
    return () => {
      stopSettled();
      window.removeEventListener('online', resume);
    };
  }, [client, shopId]);
  return (
    <>
      <SavingNow shopId={shopId} />
      <UnsentChanges shopId={shopId} />
    </>
  );
}

/**
 * "Saving…" while any post, page or setting is still saving, on every screen (SAVE-APP-01). Closing the app before
 * it's done asks first, since the save may not reach the shop.
 */
export function SavingNow({ shopId }: { shopId: string }) {
  const saving = useIsMutating({ mutationKey: blogSaveKey(shopId) }) > 0;
  useEffect(() => {
    if (!saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [saving]);
  if (!saving) return null;
  return (
    <Group gap={6} wrap="nowrap" mih={44} role="status">
      <Loader size="xs" color="neutral" aria-hidden />
      <Text size="sm" c="dimmed">
        Saving…
      </Text>
    </Group>
  );
}
