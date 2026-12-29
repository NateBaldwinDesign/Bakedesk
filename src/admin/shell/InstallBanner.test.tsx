import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { InstallBanner } from './InstallBanner';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
const DESKTOP_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

function pretend({ userAgent, standalone = false }: { userAgent: string; standalone?: boolean }) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });
}

const banner = () => screen.queryByRole('heading', { name: /Add .* to your Home Screen/ });

afterEach(() => {
  vi.restoreAllMocks();
  Object.defineProperty(navigator, 'standalone', { value: undefined, configurable: true });
});

describe('InstallBanner', () => {
  it('names the app it is for, like the blog admin', () => {
    pretend({ userAgent: IPHONE_SAFARI });
    renderWithProviders(<InstallBanner appName="Annathan Farms Blog" />);
    expect(screen.getByRole('heading', { name: 'Add Annathan Farms Blog to your Home Screen' })).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('tells iPhone Safari users how to install (%s mode)', (colorScheme) => {
    pretend({ userAgent: IPHONE_SAFARI });
    renderWithProviders(<InstallBanner />, { colorScheme });
    expect(banner()).toBeInTheDocument();
    expect(screen.getByText(/Tap Share, then Add to Home Screen/)).toBeInTheDocument();
    expect(screen.getByText(/Pair a device/)).toBeInTheDocument();
  });

  it('is hidden inside the Home Screen app', () => {
    pretend({ userAgent: IPHONE_SAFARI, standalone: true });
    renderWithProviders(<InstallBanner />);
    expect(banner()).not.toBeInTheDocument();
  });

  it('is hidden on computers, where Add to Home Screen does not exist', () => {
    pretend({ userAgent: DESKTOP_CHROME });
    renderWithProviders(<InstallBanner />);
    expect(banner()).not.toBeInTheDocument();
  });

  it('stays hidden after the baker closes it', async () => {
    pretend({ userAgent: IPHONE_SAFARI });
    const first = renderWithProviders(<InstallBanner />);
    await userEvent.click(screen.getByRole('button', { name: 'Got it' }));
    expect(banner()).not.toBeInTheDocument();
    first.unmount();

    renderWithProviders(<InstallBanner />);
    expect(banner()).not.toBeInTheDocument();
  });
});
