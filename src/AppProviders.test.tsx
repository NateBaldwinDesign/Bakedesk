import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useIsRestoring, useQueryClient } from '@tanstack/react-query';
import { AppProviders } from './AppProviders';
import { APP_VERSION } from './config';
import { CACHE_BUSTER, createQueryPersister } from './queryPersister';

const savedOrders = (buster: string) =>
  JSON.stringify({
    timestamp: Date.now(),
    buster,
    clientState: {
      mutations: [],
      queries: [{ queryKey: ['orders'], queryHash: '["orders"]', state: { data: { orders: [] }, status: 'success', dataUpdatedAt: Date.now() } }],
    },
  });

function ReadOrders() {
  const restoring = useIsRestoring();
  const client = useQueryClient();
  if (restoring) return null;
  return <p>{client.getQueryData(['orders']) === undefined ? 'No saved orders' : 'Saved orders'}</p>;
}

const renderWithSaved = (buster: string) => {
  window.localStorage.setItem('bakedesk:query-cache', savedOrders(buster));
  render(
    <AppProviders persister={createQueryPersister()}>
      <ReadOrders />
    </AppProviders>,
  );
};

describe('saved cache', () => {
  it('restores data saved by this deploy', async () => {
    renderWithSaved(CACHE_BUSTER);
    expect(await screen.findByText('Saved orders')).toBeInTheDocument();
  });

  it('drops data saved by an earlier deploy, even when the package version is the same', async () => {
    renderWithSaved(APP_VERSION);
    expect(await screen.findByText('No saved orders')).toBeInTheDocument();
  });
});
