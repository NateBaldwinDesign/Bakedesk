import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { readSessionToken, saveSessionToken } from '../auth/session';
import { DevicesSection } from './DevicesSection';

const SHOP = `AKfycb${'a'.repeat(60)}`;

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => vi.unstubAllGlobals());

describe('DevicesSection', () => {
  it('shows a one-time pairing code, sent with this device’s session', async () => {
    const shop = stubShop({ 'auth.pairCreate': ok({ code: 'ABCDEFGH', expiresAt: '2026-11-30T12:05:00.000Z' }) });
    renderWithProviders(<DevicesSection shopId={SHOP} />, { colorScheme: 'dark' });
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByText('ABCD-EFGH')).toBeInTheDocument();
    expect(screen.getByText('Works once, for 5 minutes.')).toBeInTheDocument();
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'auth.pairCreate', token: SESSION_TOKEN });
  });

  it('says so when a code cannot be made', async () => {
    stubShop({ 'auth.pairCreate': fail('SERVER', 'Broken') });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The shop had a problem.');
  });

  it('signs this device out', async () => {
    const shop = stubShop({ 'auth.logout': ok({}) });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await waitFor(() => expect(readSessionToken(SHOP)).toBeNull());
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'auth.logout', token: SESSION_TOKEN });
  });

  it('signs out even when the shop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await waitFor(() => expect(readSessionToken(SHOP)).toBeNull());
  });
});
