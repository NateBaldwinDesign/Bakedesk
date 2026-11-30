import { screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ok, stubShop } from '../../../tests/fakeShop';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { SetupChecklist, setupSteps } from './SetupChecklist';

const SHOP = 'AKfycbx-test_shop1234567890';
const ping = (setupComplete: boolean) => ok({ shopName: 'Crumb & Co', scriptVersion: '0.2.0', setupComplete });

afterEach(() => {
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, 'standalone', { value: undefined, configurable: true });
});

describe('SetupChecklist', () => {
  it.each(['light', 'dark'] as const)('lists each step with its status in words (%s)', async (colorScheme) => {
    stubShop({ ping: ping(false) });
    renderWithProviders(<SetupChecklist shopId={SHOP} />, { colorScheme });
    const card = await screen.findByRole('region', { name: 'Getting your shop ready' });
    const items = within(card).getAllByRole('listitem');
    expect(items).toHaveLength(7);
    expect(items[0]).toHaveTextContent('Shop linked to this siteDone');
    expect(items[2]).toHaveTextContent('To do. In Safari, tap Share, then Add to Home Screen.');
    expect(items[3]).toHaveTextContent('Coming in a later update');
  });

  it('marks the Home Screen step done inside the Home Screen app', () => {
    Object.defineProperty(navigator, 'standalone', { value: true, configurable: true });
    expect(setupSteps(true)[2]).toEqual({ label: 'Home Screen app', state: 'done', note: undefined });
  });

  it('hides once the shop says setup is complete', async () => {
    const shop = stubShop({ ping: ping(true) });
    renderWithProviders(<SetupChecklist shopId={SHOP} />);
    await vi.waitFor(() => expect(shop).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(screen.queryByText('Getting your shop ready')).not.toBeInTheDocument();
  });
});
