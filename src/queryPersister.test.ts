import { afterEach, describe, expect, it, vi } from 'vitest';
import { QueryClient } from '@tanstack/react-query';
import { createQueryPersister, shouldSaveQuery } from './queryPersister';

const client = { timestamp: 1, buster: 'v1', clientState: { queries: [], mutations: [] } };

afterEach(() => vi.useRealTimers());

describe('query persister', () => {
  it('saves after a short wait and reads it back', async () => {
    vi.useFakeTimers();
    const persister = createQueryPersister(1000);
    await persister.persistClient({ ...client, timestamp: 1 });
    await persister.persistClient({ ...client, timestamp: 2 });
    expect(await persister.restoreClient()).toBeUndefined();

    vi.advanceTimersByTime(1000);
    expect(await persister.restoreClient()).toEqual({ ...client, timestamp: 2 });

    await persister.removeClient();
    expect(await persister.restoreClient()).toBeUndefined();
  });

  it('ignores a damaged saved cache', async () => {
    window.localStorage.setItem('bakedesk:query-cache', '{not json');
    expect(await createQueryPersister().restoreClient()).toBeUndefined();
  });

  it('saves finished queries but never the session check, and leaves the storefront to its own copy', async () => {
    const queryClient = new QueryClient();
    queryClient.setQueryData(['ping', 'shop'], { shopName: 'Crumb & Co' });
    queryClient.setQueryData(['session', 'shop', 'secret-token'], { expiresAt: 'later' });
    queryClient.setQueryData(['storefront', 'shop'], { shop: {} });
    const saved = queryClient
      .getQueryCache()
      .getAll()
      .filter(shouldSaveQuery)
      .map((query) => query.queryKey[0]);
    expect(saved).toEqual(['ping']);
  });
});
