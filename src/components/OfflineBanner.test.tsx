import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { OfflineBanner } from './OfflineBanner';

const setOnline = (online: boolean) => vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(online);

afterEach(() => vi.restoreAllMocks());

describe('OfflineBanner', () => {
  it.each(['light', 'dark'] as const)('says the app is read-only while offline (%s mode)', (colorScheme) => {
    setOnline(false);
    renderWithProviders(<OfflineBanner />, { colorScheme });
    expect(screen.getByText("You're offline")).toBeInTheDocument();
    expect(screen.getByText(/sent to your Sheet when/)).toBeInTheDocument();
  });

  it('shows nothing while online', () => {
    setOnline(true);
    renderWithProviders(<OfflineBanner />);
    expect(screen.queryByText("You're offline")).not.toBeInTheDocument();
  });
});
