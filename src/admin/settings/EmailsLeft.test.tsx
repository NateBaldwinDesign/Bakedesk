import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { saveSessionToken } from '../auth/session';
import { EmailsLeftLine, LowEmailsAlert } from './EmailsLeft';

const SHOP = `AKfycb${'b'.repeat(60)}`;

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('customer emails left today', () => {
  it.each(['light', 'dark'] as const)('shows the count on the Emails screen (%s)', async (colorScheme) => {
    stubShop({ 'emails.today': ok({ left: 87 }) });
    renderWithProviders(<EmailsLeftLine shopId={SHOP} />, { colorScheme });
    expect(await screen.findByText('87 customer emails left today. Gmail allows about 100 a day.')).toBeInTheDocument();
  });

  it.each(['light', 'dark'] as const)('warns on Orders only when 20 or fewer are left (%s)', async (colorScheme) => {
    stubShop({ 'emails.today': ok({ left: 1 }) });
    renderWithProviders(<LowEmailsAlert shopId={SHOP} />, { colorScheme, accent: '#2A6CA4' });
    expect(await screen.findByText('Only 1 customer email left today')).toBeInTheDocument();
    expect(screen.getByText(/won’t go out until tomorrow/)).toBeInTheDocument();
  });

  it('stays quiet when plenty are left', async () => {
    const shop = stubShop({ 'emails.today': ok({ left: 21 }) });
    renderWithProviders(<LowEmailsAlert shopId={SHOP} />);
    await waitFor(() => expect(sentRequests(shop).some((r) => r.action === 'emails.today')).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says plainly when none are left', async () => {
    stubShop({ 'emails.today': ok({ left: 0 }) });
    renderWithProviders(<LowEmailsAlert shopId={SHOP} />);
    expect(await screen.findByText('No customer emails left today')).toBeInTheDocument();
  });

  it('hides quietly when the shop script is too old to tell', async () => {
    const shop = stubShop({ 'emails.today': fail('NOT_FOUND', 'Unknown action') });
    const { container } = renderWithProviders(<EmailsLeftLine shopId={SHOP} />);
    await waitFor(() => expect(sentRequests(shop).length).toBeGreaterThan(0));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(container).not.toHaveTextContent('left today');
  });
});
