import { screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { MoreScreen } from './MoreScreen';

vi.mock('../shell/AdminShell', () => ({ useAdminContext: () => ({ shopId: 'shop-1' }) }));
vi.mock('./DevicesSection', () => ({ DevicesSection: () => <p>Devices</p> }));
vi.mock('./CheckForUpdates', () => ({ CheckForUpdates: () => null }));

describe('Settings screen', () => {
  it.each(['light', 'dark'] as const)('links to every settings area with a short description in %s mode', (colorScheme) => {
    renderWithProviders(
      <MemoryRouter>
        <MoreScreen />
      </MemoryRouter>,
      { colorScheme, accent: '#2255aa' },
    );
    expect(screen.getByRole('heading', { name: 'Settings' })).toBeInTheDocument();
    const links: Array<[string, string]> = [
      ['Drops', '/admin/more/drops'],
      ['Storefront content', '/admin/more/storefront'],
      ['Categories and tags', '/admin/more/categories'],
      ['Payment methods', '/admin/more/payments'],
      ['Alerts', '/admin/more/alerts'],
      ['Backups', '/admin/more/backups'],
      ['Appearance', '/admin/more/appearance'],
    ];
    for (const [name, href] of links) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(screen.getByRole('link', { name: 'Payment methods' })).toHaveAccessibleDescription('How customers pay you');
  });
});
