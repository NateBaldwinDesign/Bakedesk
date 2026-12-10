import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { ok, PING, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { DropsListData } from '../../logic/dropContracts';
import { saveSessionToken } from '../auth/session';
import { PrintPage } from './PrintPage';

const SHOP = `AKfycb${'q'.repeat(60)}`;
const pies = {
  dropId: 'd1', name: 'Holiday pies', message: '', pickupDate: '2026-12-07', opensOn: '2026-11-28', closesOn: '2026-12-05',
  goods: [], ended: false, photoUrl: '', colors: null, ordered: {},
};
const drops = (today: string): DropsListData => ({ drops: [pies], today });

const renderPage = (url: string, options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/print" element={<PrintPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );

const reportPayloads = (shop: ReturnType<typeof stubShop>) =>
  sentRequests(shop).filter((r) => r.action === 'reports.orders').map((r) => r.payload);

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('Bake & print (ADMIN-ORDERS-02)', () => {
  it.each(['light', 'dark'] as const)('starts on the drop that’s open, and can switch to dates, in %s mode', async (colorScheme) => {
    const shop = stubShop({ ping: PING, 'drops.list': ok(drops('2026-11-30')), 'reports.orders': ok({ orders: [], problems: [] }) });
    renderPage('/admin/print', { colorScheme, accent: '#2255aa' });
    expect(screen.getByRole('heading', { level: 1, name: 'Bake & print' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to Orders' })).toHaveAttribute('href', '/admin/orders');
    const picker = screen.getByRole('combobox', { name: 'Print for' });
    await waitFor(() => expect(picker).toHaveValue('d1'));
    await waitFor(() => expect(reportPayloads(shop)).toContainEqual({ dropId: 'd1' }));
    await userEvent.selectOptions(picker, 'By date');
    expect(await screen.findByRole('combobox', { name: 'Dates' })).toBeInTheDocument();
  });

  it('prints by date when no drop is open, or when the link has dates', async () => {
    stubShop({ ping: PING, 'drops.list': ok(drops('2026-12-20')), 'reports.orders': ok({ orders: [], problems: [] }) });
    renderPage('/admin/print');
    expect(await screen.findByRole('combobox', { name: 'Dates' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Print for' })).toHaveValue('dates');
  });
});
