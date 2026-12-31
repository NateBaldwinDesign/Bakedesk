import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ok, SESSION_TOKEN, stubShop } from '../../../tests/fakeShop';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { saveSessionToken } from '../auth/session';
import { DeliveryRoute } from './DeliveryRoute';

const SHOP = `AKfycb${'f'.repeat(60)}`;
beforeEach(() => saveSessionToken(SHOP, SESSION_TOKEN));
afterEach(() => vi.unstubAllGlobals());

it.each(['light', 'dark'] as const)('marks only the stops to hand over in person, and says where the pickup address goes (%s)', async (colorScheme) => {
  const stop = { orderId: 'o1', orderNumber: '1', customerName: 'Ada', dueTime: null, address: '1 Elm Rd' };
  stubShop({
    'route.get': ok({ date: '2026-12-10', home: '', stops: [{ ...stop, handOver: true }, { ...stop, orderId: 'o2', customerName: 'Ben' }], links: [], sorted: false }),
  });
  renderWithProviders(<DeliveryRoute shopId={SHOP} date="2026-12-10" />, { colorScheme, accent: '#2255aa' });
  await userEvent.click(screen.getByRole('button', { name: 'Plan delivery route' }));
  const [ada, ben] = within(await screen.findByRole('list', { name: 'Stops in order' })).getAllByRole('listitem');
  expect(ada).toHaveTextContent('Hand to the customer in person');
  expect(ben).not.toHaveTextContent('Hand to the customer in person');
  expect(screen.getByText(/^Add a pickup address in Settings, Ordering rules/)).toBeInTheDocument();
});
