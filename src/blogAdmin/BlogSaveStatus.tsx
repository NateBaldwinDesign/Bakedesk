/**
 * Brand and Appearance save each change as it's made (BLOG-16). This keeps those saves going in the blog admin, as
 * the shop admin does: it sends waiting changes when the app opens and when the device is back online, and the
 * header says when a change is waiting or didn't save.
 */
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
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
  return <UnsentChanges shopId={shopId} />;
}
