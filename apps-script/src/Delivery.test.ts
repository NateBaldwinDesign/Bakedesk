import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { storefrontDataSchema, orderSubmitDataSchema, type OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { editorDataSchema, orderDetailSchema, ordersSaveDataSchema } from '../../src/logic/orderContracts';
import { LOOKUPS_PER_DAY, LOOKUPS_PER_MINUTE } from './Delivery';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop, TEST_DROP_ROW, type TestEnv } from './testEnv';

const AREA = JSON.stringify({ areas: [[{ lat: 40, lng: -105 }, { lat: 40, lng: -104 }, { lat: 41, lng: -104 }, { lat: 41, lng: -105 }]], holes: [] });
const IN = { lat: 40.5, lng: -104.5 };
const OUT = { lat: 42, lng: -104.5 };
const HOME = '99 Secret Home Lane';
const TO = '1 Main St, Denver, CO 80202';

const setSetting = (env: TestEnv, key: string, value: string) => {
  const index = env.tabs.readRows('Settings').findIndex((row) => row.key === key);
  if (index < 0) throw new Error(`No setting ${key}`);
  env.tabs.updateCells('Settings', index, { value });
};
const setDrop = (env: TestEnv, cells: Record<string, string>) => env.tabs.updateCells('Drops', 0, cells);

async function shop() {
  const { env, call } = await signedInShop();
  const settings = { storefront_requests: 'TRUE', delivery_on: 'TRUE', delivery_area_json: AREA, delivery_fee: '5', default_pickup_address: HOME, pickup_instructions: 'Use the porch cabinet' };
  for (const [key, value] of Object.entries(settings)) setSetting(env, key, value);
  env.tabs.appendRows('Goods', [{ good_id: 'g1', name: 'Cookies', price: '3', sort: '1' }, { good_id: 'g2', name: 'Cream Pie', price: '10', sort: '2', hand_to_customer: 'TRUE' }, { good_id: 'g3', name: 'Scones', price: '3', sort: '3' }]);
  env.tabs.appendRows('Drops', [{ ...TEST_DROP_ROW, goods_json: JSON.stringify(['g1', 'g2'].map((goodId) => ({ goodId, minQty: null, maxQty: null, qty: null }))) }]);
  env.addressPoints = [IN];
  const send = (action: string, payload: unknown) => handleRequest(JSON.stringify({ action, payload }), env);
  const check = (changes: Record<string, unknown> = {}) => send('delivery.check', { address: TO, ...changes });
  const submit = (changes: Partial<OrderSubmitInput> = {}) =>
    send('order.submit', {
      customer: { name: 'Ada', email: `${Math.random().toString(36).slice(2)}@example.com`, phone: '' },
      dueDate: '2026-12-05', fulfillment: 'delivery', address: TO, lines: [{ goodId: changes.dropId ? 'g1' : 'g3', qty: 2, note: '' }], answers: [], notes: '',
      termsAccepted: false, photos: [], website: '', elapsedMs: 20_000, deliveryFee: 500, deliveryNotesAccepted: true, ...changes,
    });
  const store = () => {
    env.cache.remove(STOREFRONT_CACHE_KEY);
    const reply = send('storefront.get', {});
    if (!reply.ok) throw new Error(reply.error.message);
    return { text: JSON.stringify(reply), data: storefrontDataSchema.parse(reply.data) };
  };
  return { env, call, check, submit, store, orders: () => env.tabs.readRows('Orders') };
}
const result = (value: string) => ({ ok: true, data: { result: value } });
const conflict = (text: string) => ({ ok: false, error: { code: 'CONFLICT', message: expect.stringContaining(text) } });
const onDrop = { dropId: 'drop_test', dueDate: '2026-12-10' };

describe('delivery.check (DELIVERY-01)', () => {
  it('answers with one word for every lookup result, and nothing about the area or the home', async () => {
    const { env, check } = await shop();
    for (const [points, word] of [[[IN], 'inside'], [[OUT], 'outside'], [[], 'notFound'], [[IN, OUT], 'notFound'], [null, 'unavailable']] as const) {
      env.addressPoints = points === null ? null : [...points];
      const reply = check({ address: `${word} ${String(points?.length)} Main St` });
      expect(reply).toMatchObject(result(word));
      expect(reply.ok && Object.keys(reply.data as object)).toEqual(['result']);
    }
  });

  it('remembers an answer under a scrambled key and forgets it when the area changes', async () => {
    const { env, check } = await shop();
    check();
    check({ address: TO.toUpperCase() });
    expect(env.addressLookups).toHaveLength(1);
    setSetting(env, 'delivery_area_json', AREA.replaceAll('41', '40.2'));
    expect(check()).toMatchObject(result('outside'));
    expect(env.addressLookups).toHaveLength(2);
  });

  it('never remembers a failed lookup', async () => {
    const { env, check } = await shop();
    env.addressPoints = null;
    check();
    env.addressPoints = [IN];
    expect(check()).toMatchObject(result('inside'));
  });

  it('stops looking up past the limits, while pickup keeps working', async () => {
    const { env, check, submit } = await shop();
    for (let i = 0; i < LOOKUPS_PER_MINUTE; i += 1) expect(check({ address: `${i} Main St` })).toMatchObject(result('inside'));
    expect(check({ address: '999 Main St' })).toMatchObject(result('unavailable'));
    expect(submit({ fulfillment: 'pickup' })).toMatchObject({ ok: true });
    env.clock.now = new Date(env.clock.now.getTime() + 61_000);
    expect(check({ address: '999 Main St' })).toMatchObject(result('inside'));
    env.cache.put(`dlv:d:${env.clock.now.toISOString().slice(0, 10)}`, String(LOOKUPS_PER_DAY), 60);
    env.clock.now = new Date(env.clock.now.getTime() + 61_000);
    expect(check({ address: '1000 Main St' })).toMatchObject(result('unavailable'));
  });

  it('looks nothing up for bots, bad payloads, unknown drops, or when delivery is off', async () => {
    const { env, check } = await shop();
    expect(check({ website: 'spam' })).toMatchObject(result('unavailable'));
    expect(check({ dropId: 'nope' })).toMatchObject(result('unavailable'));
    expect(check({ address: 'x' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(check({ address: 'x'.repeat(201) })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    setSetting(env, 'delivery_on', 'FALSE');
    expect(check()).toMatchObject(result('unavailable'));
    setSetting(env, 'delivery_on', 'TRUE');
    setSetting(env, 'delivery_area_json', '');
    expect(check()).toMatchObject(result('unavailable'));
    expect(env.addressLookups).toHaveLength(0);
  });

  it('follows the drop’s own choice, and says when the drop is full', async () => {
    const { env, check, submit } = await shop();
    setDrop(env, { delivery: 'none' });
    expect(check({ dropId: 'drop_test' })).toMatchObject(result('unavailable'));
    setSetting(env, 'delivery_on', 'FALSE');
    setDrop(env, { delivery: 'offer', delivery_limit: '1' });
    expect(check({ dropId: 'drop_test' })).toMatchObject(result('inside'));
    expect(submit(onDrop)).toMatchObject({ ok: true });
    expect(check({ dropId: 'drop_test' })).toMatchObject(result('full'));
  });
});

describe('delivery.findAddress (DELIVERY-01)', () => {
  it('is for the signed-in baker only', async () => {
    const { env, call } = await shop();
    expect(handleRequest(JSON.stringify({ action: 'delivery.findAddress', payload: { address: TO } }), env)).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
    expect(env.addressLookups).toHaveLength(0);
    expect(call('delivery.findAddress', { address: TO })).toMatchObject({ ok: true, data: { points: [IN] } });
    env.addressPoints = null;
    expect(call('delivery.findAddress', { address: TO })).toMatchObject({ ok: true, data: { points: null } });
  });
});

describe('sending a delivery order (DELIVERY-01)', () => {
  it('saves the address, the fee as its own line, and when the notes were accepted', async () => {
    const { submit, orders } = await shop();
    const reply = submit();
    expect(orderSubmitDataSchema.parse(reply.ok && reply.data).total).toBe(1100);
    expect(orders()[0]).toMatchObject({ fulfillment: 'delivery', address: TO, delivery_fee: '5.00', total: '11.00' });
    expect(orders()[0]?.delivery_notes_accepted_at).not.toBe('');
  });

  it('leaves pickup orders without an address or fee, whatever the browser sends', async () => {
    const { submit, orders } = await shop();
    expect(submit({ fulfillment: 'pickup' })).toMatchObject({ ok: true });
    expect(orders()[0]).toMatchObject({ fulfillment: 'pickup', address: '', total: '6.00' });
    expect(orders()[0]?.delivery_fee ?? '').toBe('');
    expect(orders()[0]?.delivery_notes_accepted_at ?? '').toBe('');
  });

  it('checks everything again and saves nothing when a check fails', async () => {
    const { env, submit, orders } = await shop();
    expect(submit({ address: '' })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('address') } });
    expect(submit({ deliveryNotesAccepted: false })).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST', message: expect.stringContaining('notes') } });
    expect(submit({ deliveryFee: 0 })).toMatchObject(conflict('$5.00'));
    expect(submit({ deliveryFee: undefined })).toMatchObject(conflict('$5.00'));
    env.addressPoints = [OUT];
    expect(submit({ address: '2 Far St, Denver' })).toMatchObject(conflict('don’t deliver there'));
    env.addressPoints = null;
    expect(submit({ address: '3 Down St, Denver' })).toMatchObject(conflict('pickup'));
    setSetting(env, 'delivery_on', 'FALSE');
    expect(submit()).toMatchObject(conflict('pickup'));
    expect(orders()).toHaveLength(0);
  });

  it('gives the last spot to one order, per drop and per day, and frees it on cancel', async () => {
    const { env, submit, store } = await shop();
    setSetting(env, 'delivery_limit', '1');
    expect(submit().ok).toBe(true);
    expect(store().data.ordering?.deliveryFullDates).toEqual(['2026-12-05']);
    expect(submit()).toMatchObject(conflict('filled up'));
    expect(submit({ dueDate: '2026-12-06' }).ok).toBe(true);
    expect(submit(onDrop).ok).toBe(true);
    expect(submit(onDrop)).toMatchObject(conflict('filled up'));
    env.tabs.updateCells('Orders', 0, { status: 'Canceled' });
    expect(submit().ok).toBe(true);
  });

  it('uses the drop’s fee, where 0 is free', async () => {
    const { env, submit, orders } = await shop();
    setDrop(env, { delivery_fee: '0' });
    expect(submit(onDrop)).toMatchObject(conflict('free'));
    expect(submit({ ...onDrop, deliveryFee: 0 }).ok).toBe(true);
    expect(orders()[0]).toMatchObject({ total: '6.00' });
  });
});

describe('what customers can see (DELIVERY-01)', () => {
  it('sends the fee, notes and drop delivery time, never the area, address or instructions', async () => {
    const { env, store } = await shop();
    setDrop(env, { delivery_from: '14:00', delivery_until: '16:00', own_pickup_instructions: 'TRUE', pickup_instructions: 'Ring the side bell' });
    const { text, data } = store();
    expect(data.ordering).toMatchObject({ deliveryOn: true, deliveryFee: 500, deliveryNotes: expect.arrayContaining([{ text: expect.stringContaining('best estimate') }]) });
    expect(data.drops?.[0]?.delivery).toEqual({ fee: 500, full: false, from: '14:00', until: '16:00' });
    for (const secret of [HOME, 'porch cabinet', 'side bell', '-104', 'delivery_area']) expect(text).not.toContain(secret);
  });

  it('offers no delivery until an area is saved', async () => {
    const { env, store } = await shop();
    setSetting(env, 'delivery_area_json', '');
    expect(store().data.ordering?.deliveryOn).toBe(false);
    expect(store().data.drops?.[0]?.delivery).toBeUndefined();
  });
});

describe('the baker’s own delivery orders (DELIVERY-01)', () => {
  const order = { dropId: 'drop_test', customer: { name: 'Ada', email: '', phone: '' }, dueDate: '2026-12-10', fulfillment: 'delivery', address: TO, lines: [{ goodId: 'g2', qty: 1 }], deliveryFee: 700 };
  const saved = (reply: ApiResponse) => ordersSaveDataSchema.parse(reply.ok ? reply.data : reply.error);

  it('saves, keeps and removes the fee, and flags goods to hand over', async () => {
    const { call } = await shop();
    const id = saved(call('orders.save', order)).orderId;
    const detail = () => orderDetailSchema.parse((call('orders.get', { orderId: id }) as { data: unknown }).data);
    expect(detail()).toMatchObject({ total: 1700, deliveryFee: 700, handOver: true });
    // An older app never sends the fee, so it stays as it was.
    call('orders.save', { ...order, orderId: id, deliveryFee: undefined });
    expect(detail()).toMatchObject({ total: 1700, deliveryFee: 700 });
    call('orders.save', { ...order, orderId: id, deliveryFee: null });
    expect(detail()).toMatchObject({ total: 1000, deliveryFee: null });
    call('orders.save', { ...order, orderId: id, fulfillment: 'pickup' });
    expect(detail()).toMatchObject({ total: 1000, deliveryFee: null, handOver: false });
  });

  it('only warns about an address outside the area or a full drop', async () => {
    const { env, call } = await shop();
    setDrop(env, { delivery_limit: '1' });
    expect(saved(call('orders.save', order)).saved).toBe(true);
    env.addressPoints = [OUT];
    const first = call('orders.save', { ...order, address: '2 Far St, Denver' });
    expect(JSON.stringify(first)).toContain('outside your delivery area');
    expect(JSON.stringify(first)).toContain('all of its deliveries (1)');
    expect(call('orders.save', { ...order, override: true }).ok).toBe(true);
  });

  it('tells the order form the usual fees', async () => {
    const { env, call } = await shop();
    setDrop(env, { delivery_fee: '2.50' });
    expect(editorDataSchema.parse((call('orders.editorData') as { data: unknown }).data).deliveryFees).toEqual({ shop: 500, drops: { drop_test: 250 } });
  });
});
