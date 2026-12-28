import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { readSessionToken } from './session';
import { SignInScreen } from './SignInScreen';

const google = vi.hoisted(() => ({ onIdToken: null as ((idToken: string) => void) | null, fails: false }));
vi.mock('./googleIdentity', () => ({
  renderGoogleButton: vi.fn(async (_parent: HTMLElement, _clientId: string, _scheme: string, onIdToken: (t: string) => void) => {
    if (google.fails) throw new Error('blocked');
    google.onIdToken = onIdToken;
  }),
}));

const SHOP = `AKfycb${'a'.repeat(60)}`;
const CLIENT = '1234567890-abc123.apps.googleusercontent.com';
const SESSION = ok({ token: SESSION_TOKEN, expiresAt: '2026-12-30T12:00:00.000Z' });

const show = (googleClientId: string | null = CLIENT, colorScheme: 'light' | 'dark' = 'light') =>
  renderWithProviders(
    <MemoryRouter>
      <SignInScreen shopId={SHOP} googleClientId={googleClientId} />
    </MemoryRouter>,
    { colorScheme },
  );

beforeEach(() => {
  google.onIdToken = null;
  google.fails = false;
});
afterEach(() => vi.unstubAllGlobals());

const openPairing = () => userEvent.click(screen.getByRole('button', { name: /Use a pairing code/ }));

describe('SignInScreen', () => {
  it('tells the baker to click the Google button, even when it already shows their name', () => {
    show();
    expect(screen.getByText(/Click the Google button below to sign in/)).toBeInTheDocument();
    expect(screen.getByText(/the shop’s Google account or one added in its Sheet/)).toBeInTheDocument();
  });

  it('names the blog admin and leads back to the blog there (BLOG-05)', () => {
    renderWithProviders(
      <MemoryRouter>
        <SignInScreen shopId={SHOP} googleClientId={CLIENT} admin="blog" />
      </MemoryRouter>,
    );
    expect(screen.getByRole('heading', { name: 'Blog sign-in' })).toBeInTheDocument();
    expect(screen.getByText(/write and publish blog posts/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to the blog' })).toHaveAttribute('href', '/blog');
    expect(screen.queryByText('Back to the storefront')).not.toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('signs the owner in with Google and keeps the session (%s mode)', async (scheme) => {
    const shop = stubShop({ 'auth.login': SESSION });
    show(CLIENT, scheme);
    expect(screen.getByRole('heading', { name: 'Baker sign-in' })).toBeInTheDocument();
    await waitFor(() => expect(google.onIdToken).not.toBeNull());

    google.onIdToken?.('google-id-token');
    await waitFor(() => expect(readSessionToken(SHOP)).toBe(SESSION_TOKEN));
    expect(sentRequests(shop)).toEqual([
      { action: 'auth.login', payload: { idToken: 'google-id-token', deviceLabel: 'Browser' } },
    ]);
  });

  it('shows the shop’s reason when another Google account tries to sign in', async () => {
    stubShop({ 'auth.login': fail('FORBIDDEN', 'Only the shop owner can sign in here.') });
    show();
    await waitFor(() => expect(google.onIdToken).not.toBeNull());
    google.onIdToken?.('stranger-token');
    expect(await screen.findByRole('alert')).toHaveTextContent('Only the shop owner can sign in here.');
    expect(readSessionToken(SHOP)).toBeNull();
  });

  it('signs in with a pairing code typed with a dash and lower-case letters', async () => {
    const shop = stubShop({ 'auth.pairRedeem': SESSION });
    show();
    await openPairing();
    await userEvent.type(screen.getByLabelText('Pairing code'), 'abcd-efgh');
    await userEvent.click(screen.getByRole('button', { name: 'Use code' }));
    await waitFor(() => expect(readSessionToken(SHOP)).toBe(SESSION_TOKEN));
    expect(sentRequests(shop)[0]).toMatchObject({ action: 'auth.pairRedeem', payload: { code: 'abcd-efgh' } });
  });

  it('checks the code length before calling the shop', async () => {
    const shop = stubShop({});
    show();
    await openPairing();
    await userEvent.type(screen.getByLabelText('Pairing code'), 'ABC');
    await userEvent.click(screen.getByRole('button', { name: 'Use code' }));
    expect(await screen.findByText('Enter the 8-character code from your signed-in device.')).toBeInTheDocument();
    expect(shop).not.toHaveBeenCalled();
  });

  it('keeps the pairing code tucked away in a browser', () => {
    show();
    expect(screen.queryByRole('textbox', { name: 'Pairing code' })).not.toBeInTheDocument();
  });

  it('shows the pairing code straight away in the Home Screen app', () => {
    vi.stubGlobal('navigator', { ...navigator, standalone: true });
    show();
    expect(screen.getByRole('textbox', { name: 'Pairing code' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Use a pairing code/ })).not.toBeInTheDocument();
  });

  it('offers only pairing when the site has no Google client ID', () => {
    show(null);
    expect(screen.getByText(/Google sign-in isn’t set up for this site yet/)).toBeInTheDocument();
    expect(screen.getByLabelText('Pairing code')).toBeInTheDocument();
  });

  it('explains when the Google button cannot load', async () => {
    google.fails = true;
    show();
    expect(await screen.findByText(/The Google button didn’t load/)).toBeInTheDocument();
  });

  it('links back to the storefront', () => {
    show();
    expect(screen.getByRole('link', { name: 'Back to the storefront' })).toHaveAttribute('href', '/');
  });
});
