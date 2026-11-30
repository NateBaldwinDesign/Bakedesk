import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { saveSessionToken } from '../auth/session';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { SetupChecklist, setupSteps } from './SetupChecklist';

const SHOP = 'AKfycbx-test_shop1234567890';
const ping = (setupComplete: boolean) => ok({ shopName: 'Crumb & Co', scriptVersion: '0.2.0', setupComplete });

beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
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
    expect(items[3]).toHaveTextContent('Shop Sheet set upTo do. Tap Set up my Sheet');
    expect(items[4]).toHaveTextContent('Coming in a later update');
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

  it('sets up the Sheet with this device’s session, then hides once the shop says it is done', async () => {
    let done = false;
    const shop = stubShop({
      ping: () => ping(done),
      'setup.run': () => {
        done = true;
        return ok({ createdTabs: ['Goods'], addedColumns: [], addedSettings: ['tagline'] });
      },
    });
    renderWithProviders(<SetupChecklist shopId={SHOP} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Set up my Sheet' }));
    await vi.waitFor(() => expect(screen.queryByText('Getting your shop ready')).not.toBeInTheDocument());
    expect(sentRequests(shop)).toContainEqual(expect.objectContaining({ action: 'setup.run', token: SESSION_TOKEN }));
  });

  it('asks for the newest script when the shop script is too old to set up', async () => {
    stubShop({ ping: ping(false), 'setup.run': fail('NOT_FOUND', 'Unknown action') });
    renderWithProviders(<SetupChecklist shopId={SHOP} />, { colorScheme: 'dark' });
    await userEvent.click(await screen.findByRole('button', { name: 'Set up my Sheet' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Your shop script is older than this app.');
  });
});
