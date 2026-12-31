import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { notifications } from '@mantine/notifications';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { fail, ok, sentRequests, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import type { SettingsData } from '../../logic/contracts';
import { DEFAULT_DELIVERY_NOTES } from '../../logic/delivery';
import { circleShape, readDeliveryArea } from '../../logic/deliveryArea';
import { buildShopTheme, DEFAULT_ACCENT } from '../../logic/theme';
import { saveSessionToken } from '../auth/session';
import { saveQueue } from '../sync/saveQueue';
import { PickupDeliveryScreen } from './PickupDeliveryScreen';

const TOWN = { lat: 39.74, lng: -104.99 };
const FAR = { lat: 41, lng: -104.99 };

// The real map has its own test; here it only says where its middle is.
vi.mock('./AreaMap', async () => {
  const { useEffect } = await import('react');
  return {
    default: function FakeMap({ onMove }: { onMove: (center: typeof TOWN) => void }) {
      useEffect(() => onMove({ lat: 39.74, lng: -104.99 }), [onMove]);
      return <div>map</div>;
    },
  };
});

const SHOP = `AKfycb${'a'.repeat(60)}`;
const theme = buildShopTheme(DEFAULT_ACCENT);
const settings = (values: Record<string, string> = {}): SettingsData => ({ settings: values, accentColor: DEFAULT_ACCENT, accentInvalid: false, theme });
const areaJson = JSON.stringify({ areas: [circleShape(TOWN, 5)], holes: [] });

const renderScreen = (options: Parameters<typeof renderWithProviders>[1] = {}) =>
  renderWithProviders(
    <MemoryRouter initialEntries={['/admin/more/pickup-delivery']}>
      <Routes>
        <Route element={<Outlet context={{ shopId: SHOP }} />}>
          <Route path="/admin/more/pickup-delivery" element={<PickupDeliveryScreen />} />
        </Route>
      </Routes>
    </MemoryRouter>,
    options,
  );
const saved = (shop: ReturnType<typeof stubShop>) =>
  (sentRequests(shop).find((r) => r.action === 'settings.save')?.payload as { values: Record<string, string> } | undefined)?.values;
const saveButton = () => screen.getByRole('button', { name: 'Save pickup and delivery' });

beforeEach(() => {
  notifications.clean();
  saveSessionToken(SHOP, SESSION_TOKEN);
});
afterEach(() => {
  saveQueue.clear(SHOP);
  vi.unstubAllGlobals();
});

describe('PickupDeliveryScreen (DELIVERY-01)', () => {
  it.each(['light', 'dark'] as const)('sets up pickup and delivery from nothing in %s mode', async (colorScheme) => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()), 'delivery.findAddress': ok({ points: [TOWN] }) });
    renderScreen({ colorScheme, accent: '#2255aa' });
    await userEvent.type(await screen.findByRole('textbox', { name: 'Pickup address' }), '12 Oak St, Denver, CO 80202');
    expect(screen.getByText(/never on your website/)).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: /^Pickup instructions/ }), 'Please knock.');
    await userEvent.type(screen.getByRole('textbox', { name: 'Delivery fee' }), '5');
    await userEvent.type(screen.getByRole('textbox', { name: 'Delivery limit' }), '8');

    await userEvent.click(screen.getByRole('switch', { name: /^Offer delivery/ }));
    await userEvent.click(saveButton());
    expect(await screen.findByText('Draw your delivery area before turning on delivery.')).toBeInTheDocument();
    expect(saved(shop)).toBeUndefined();

    await userEvent.click(screen.getByRole('button', { name: 'Draw a circle around my pickup address' }));
    expect(await screen.findByText(/The whole shape is chosen/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Add “No delivery here”' }));
    await userEvent.click(saveButton());

    await waitFor(() => expect(saved(shop)).toBeDefined());
    const { delivery_area_json, ...rest } = saved(shop)!;
    expect(rest).toEqual({
      default_pickup_address: '12 Oak St, Denver, CO 80202',
      pickup_instructions: 'Please knock.',
      delivery_on: 'TRUE',
      delivery_fee: '5',
      delivery_limit: '8',
    });
    const area = readDeliveryArea(delivery_area_json);
    expect([area.areas.length, area.holes.length]).toEqual([1, 1]);
  }, 30_000);

  it('changes a shape with buttons alone, and tests an address against the unsaved area', async () => {
    let points = [TOWN];
    const shop = stubShop({
      'settings.get': ok(settings({ delivery_on: 'TRUE', delivery_area_json: areaJson })),
      'settings.save': ok(settings()),
      'delivery.findAddress': () => ok({ points }),
    });
    renderScreen();
    await userEvent.type(await screen.findByRole('textbox', { name: 'Test an address' }), '1 Main St, Denver, CO{Enter}');
    expect(await screen.findByText(/^Inside your delivery area/)).toBeInTheDocument();
    points = [FAR];
    await userEvent.click(screen.getByRole('button', { name: 'Test address' }));
    expect(await screen.findByText(/^Outside your delivery area/)).toBeInTheDocument();
    points = [];
    await userEvent.click(screen.getByRole('button', { name: 'Test address' }));
    expect(await screen.findByText(/^We couldn’t find that address/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Next corner' }));
    expect(screen.getByText(/^Corner 1 of 16 is chosen/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move north' }));
    await userEvent.click(screen.getByRole('button', { name: 'Add a corner after this one' }));
    expect(screen.getByText(/^Corner 2 of 17 is chosen/)).toBeInTheDocument();
    await userEvent.click(saveButton());
    await waitFor(() => expect(saved(shop)).toBeDefined());
    expect(Object.keys(saved(shop)!)).toEqual(['delivery_area_json']);
    const [shape] = readDeliveryArea(saved(shop)!.delivery_area_json).areas;
    expect(shape).toHaveLength(17);
    expect(shape![0]!.lat).toBeGreaterThan(circleShape(TOWN, 5)[0]!.lat);
  }, 30_000);

  it('changes the delivery notes, and brings the original ones back', async () => {
    const shop = stubShop({ 'settings.get': ok(settings()), 'settings.save': ok(settings()) });
    renderScreen();
    expect(await screen.findByRole('textbox', { name: 'Note 1' })).toHaveValue(DEFAULT_DELIVERY_NOTES[0]!.text);
    expect(screen.getByRole('button', { name: 'Use the original notes' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove note 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Use the original notes' }));
    expect(screen.getByRole('textbox', { name: 'Note 1' })).toHaveValue(DEFAULT_DELIVERY_NOTES[0]!.text);
    await userEvent.click(screen.getByRole('button', { name: 'Add a note' }));
    const last = DEFAULT_DELIVERY_NOTES.length + 1;
    await userEvent.click(saveButton());
    expect(await screen.findByText('Write the note, or remove it.')).toBeInTheDocument();
    await userEvent.type(screen.getByRole('textbox', { name: `Note ${last}` }), 'We text when we’re close.');
    await userEvent.click(saveButton());
    await waitFor(() => expect(saved(shop)).toBeDefined());
    expect(JSON.parse(saved(shop)!.delivery_notes_json!)).toEqual([...DEFAULT_DELIVERY_NOTES, { text: 'We text when we’re close.' }]);
  }, 20_000);

  it('says so when the settings can’t load, with a way to try again', async () => {
    stubShop({ 'settings.get': fail('SERVER_ERROR', 'The shop had a problem.') });
    renderScreen();
    expect(await screen.findByText('Couldn’t load your pickup and delivery settings', {}, { timeout: 8000 })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  }, 10_000);
});
