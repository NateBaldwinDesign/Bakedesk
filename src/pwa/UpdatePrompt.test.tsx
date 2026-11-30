import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { UpdatePrompt } from './UpdatePrompt';

const sw = vi.hoisted(() => ({ needRefresh: true, update: vi.fn(async () => {}) }));
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [sw.needRefresh, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: sw.update,
  }),
}));

describe('UpdatePrompt', () => {
  it('offers a reload when a new version is ready', async () => {
    renderWithProviders(<UpdatePrompt />);
    expect(await screen.findByText('Update available')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Reload' }));
    expect(sw.update).toHaveBeenCalledWith(true);
  });
});
