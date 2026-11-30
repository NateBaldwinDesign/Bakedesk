import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { readSessionToken, saveSessionToken } from '../auth/session';
import { codeLifetimeSeconds, DevicesSection, formatCountdown } from './DevicesSection';

const SHOP = `AKfycb${'a'.repeat(60)}`;

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => vi.unstubAllGlobals());

describe('DevicesSection', () => {
  it('shows a one-time pairing code, sent with this device’s session', async () => {
    const shop = stubShop({ 'auth.pairCreate': ok({ code: 'ABCDEFGH', expiresAt: '2026-11-30T12:05:00.000Z' }) });
    renderWithProviders(<DevicesSection shopId={SHOP} />, { colorScheme: 'dark' });
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByText('ABCD-EFGH')).toBeInTheDocument();
    expect(screen.getByText('Works once. Runs out in 5:00.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy code' })).toBeInTheDocument();
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'auth.pairCreate', token: SESSION_TOKEN });
  });

  it('says so when a code cannot be made', async () => {
    stubShop({ 'auth.pairCreate': fail('SERVER', 'Broken') });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('The shop had a problem.');
  });

  it('asks before signing out, and Stay signed in keeps the session', async () => {
    const shop = stubShop({ 'auth.logout': ok({}) });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Stay signed in' }));
    expect(readSessionToken(SHOP)).toBe(SESSION_TOKEN);
    expect(shop).not.toHaveBeenCalled();
  });

  it('signs this device out', async () => {
    const shop = stubShop({ 'auth.logout': ok({}) });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(readSessionToken(SHOP)).toBeNull());
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'auth.logout', token: SESSION_TOKEN });
  });

  it('signs out even when the shop cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))));
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Sign out of this device' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(readSessionToken(SHOP)).toBeNull());
  });

  it('counts down from the shop clock and says when a code has run out', () => {
    expect(codeLifetimeSeconds('2026-11-30T12:05:00.000Z', '2026-11-30T12:00:00Z')).toBe(300);
    expect(codeLifetimeSeconds('2026-11-30T12:00:00.000Z', '2026-11-30T12:01:00Z')).toBe(0);
    expect(formatCountdown(245)).toBe('4:05');
  });

  it('replaces an expired code with a note to make a new one', async () => {
    stubShop({ 'auth.pairCreate': ok({ code: 'ABCDEFGH', expiresAt: '2026-11-30T12:00:00.000Z' }) });
    renderWithProviders(<DevicesSection shopId={SHOP} />);
    await userEvent.click(screen.getByRole('button', { name: 'Pair a device' }));
    expect(await screen.findByText('This code has run out. Make a new code.')).toBeInTheDocument();
    expect(screen.queryByText('ABCD-EFGH')).not.toBeInTheDocument();
  });
});
