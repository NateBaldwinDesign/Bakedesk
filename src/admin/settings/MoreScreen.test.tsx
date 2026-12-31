import { screen, within } from '@testing-library/react';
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
      ['Brand', '/admin/more/brand'],
      ['Storefront content', '/admin/more/storefront'],
      ['Ordering rules', '/admin/more/ordering'],
      ['Pickup and delivery', '/admin/more/pickup-delivery'],
      ['Categories and tags', '/admin/more/categories'],
      ['Ingredients', '/admin/more/ingredients'],
      ['Payment methods', '/admin/more/payments'],
      ['Alerts', '/admin/more/alerts'],
      ['Google Calendar', '/admin/more/calendar'],
      ['Backups', '/admin/more/backups'],
      ['Appearance', '/admin/more/appearance'],
    ];
    for (const [name, href] of links) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
    }
    expect(screen.getByRole('link', { name: 'Payment methods' })).toHaveAccessibleDescription('How customers pay you');
    // Drops are their own tab, and Messages and Reviews live in Inbox (NAV-DROPS-01).
    expect(screen.queryByRole('link', { name: 'Drops' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Messages' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Reviews' })).not.toBeInTheDocument();
  });

  it('groups the links under Messaging, Storefront, Ordering and Admin', () => {
    renderWithProviders(
      <MemoryRouter>
        <MoreScreen />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Settings' })).toBeInTheDocument();
    const groups: Record<string, string[]> = {
      Messaging: ['Alerts', 'Emails'],
      Storefront: ['Brand', 'Storefront content', 'Categories and tags', 'Ingredients', 'Appearance', 'Payment methods'],
      Ordering: ['Ordering rules', 'Pickup and delivery'],
      Admin: ['Google Calendar', 'Backups'],
    };
    for (const [heading, names] of Object.entries(groups)) {
      expect(screen.getByRole('heading', { level: 2, name: heading })).toBeInTheDocument();
      const section = screen.getByRole('region', { name: heading });
      expect(within(section).getAllByRole('link')).toHaveLength(names.length);
      for (const name of names) expect(within(section).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(screen.queryByRole('heading', { level: 2, name: 'Selling' })).not.toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Admin' })).getByText('Devices')).toBeInTheDocument();
  });
});
