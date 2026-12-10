import { afterEach, describe, expect, it, vi } from 'vitest';
import { actionKind } from '../../logic/actionKinds';
import { memoryDocStore, signedInShop } from '../../../apps-script/src/testEnv';
import { copyTabs, MIRRORED_TABS } from '../../../apps-script/src/Mirror';
import { SHOP_DATA_PATH } from '../../logic/publishedMenu';
import { LOCAL_READ_ACTIONS } from './localGate';
import { editorDataSchema } from '../../logic/orderContracts';

afterEach(() => {
  vi.doUnmock('../../logic/theme');
  vi.resetModules();
});

/** The device's handlers as the site builds them: with the engine-free stand-in for theme.ts. */
async function deviceHandlers() {
  vi.resetModules();
  vi.doMock('../../logic/theme', () => import('./themeStandIn'));
  return import('./localReads');
}

async function seededShop() {
  const shop = await signedInShop();
  const { env, call } = shop;
  call('categories.save', { category: { name: 'Cookies' } });
  call('tags.save', { tag: { name: 'Gluten free' } });
  call('faq.save', { faq: { question: 'Do you deliver?', answer: 'On Fridays.' } });
  call('goods.save', { good: { name: 'Chocolate Chip', price: 2400 } });
  env.tabs.appendRows('Orders', [
    { order_id: 'ord_a', order_number: '2026-0001', status: 'Confirmed', customer_name: 'Ada', due_date: '2026-12-10', total: '24.00', amount_paid: '10.00' },
    { order_id: 'ord_b', order_number: '2026-0002', status: 'request', customer_name: 'Grace', due_date: '2026-12-12', total: '12.00' },
  ]);
  env.tabs.appendRows('OrderItems', [{ order_id: 'ord_a', line_no: '1', good_name: 'Chocolate Chip', qty: '1', unit_price: '24.00' }]);
  env.tabs.appendRows('Messages', [{ message_id: 'm1', name: 'Ada', message: 'A cake please', archived: 'TRUE' }]);
  env.tabs.appendRows('Reviews', [{ review_id: 'r1', name: 'Bea', stars: '5', review: 'Great bread', archived: 'TRUE' }]);
  const store = memoryDocStore();
  copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
  return { ...shop, store };
}

const PAYLOADS: Record<string, unknown> = {
  'schedule.get': { month: '2026-12' },
  'orders.list': { view: 'all' },
  'orders.get': { orderId: 'ord_a' },
  'orders.editorData': { orderId: 'ord_a' },
  'reports.orders': { from: '2026-12-01', to: '2026-12-31' },
};

describe('device reads (FB-05)', () => {
  it('retains saved options and photo metadata in the device order editor response', async () => {
    const { env, call, store } = await seededShop();
    const goodId = env.tabs.readRows('Goods')[0]!.good_id!;
    expect(call('goods.save', { good: { goodId, name: 'Chocolate Chip', price: 2400, options: ['Round', 'Square'] } }).ok).toBe(true);
    const imageUrl = `https://drive.google.com/thumbnail?id=${'a'.repeat(30)}&sz=w1000`;
    env.tabs.updateCells('Goods', 0, { image_url: imageUrl });
    copyTabs(env.tabs, store, SHOP_DATA_PATH, MIRRORED_TABS, env.sha256Hex);
    const { browserEnv, runLocalRead } = await deviceHandlers();
    const editor = editorDataSchema.parse(runLocalRead('orders.editorData', {}, browserEnv(store, () => env.now())));
    expect(editor.goods[0]).toMatchObject({ goodId, options: ['Round', 'Square'], imageUrl, kind: 'good' });
  });

  it('lists the same actions in the gate and the handlers, all of them admin reads', async () => {
    const { LOCAL_HANDLERS } = await import('./localReads');
    expect([...LOCAL_READ_ACTIONS].sort()).toEqual(Object.keys(LOCAL_HANDLERS).sort());
    for (const action of LOCAL_READ_ACTIONS) expect(actionKind(action)).toBe('read');
  });

  it.each([...LOCAL_READ_ACTIONS])('answers %s exactly as the shop script does, without the color engine', async (action) => {
    const { env, call, store } = await seededShop();
    const reply = call(action, PAYLOADS[action]);
    if (!reply.ok) throw new Error(reply.error.message);
    const { browserEnv, runLocalRead } = await deviceHandlers();
    expect(runLocalRead(action, PAYLOADS[action], browserEnv(store, () => env.now()))).toEqual(reply.data);
  });

  it('reads real rows from the copy, not an empty shop', async () => {
    const { env, store } = await seededShop();
    const { browserEnv, runLocalRead } = await deviceHandlers();
    const device = browserEnv(store, () => env.now());
    expect(runLocalRead('orders.list', { view: 'all' }, device)).toMatchObject({ orders: [expect.anything(), expect.anything()] });
    expect(runLocalRead('goods.list', undefined, device)).toMatchObject({ goods: [expect.objectContaining({ name: 'Chocolate Chip' })] });
  });

  it('leaves to the script anything that is not a listed read, or that needs Google', async () => {
    const { env, store } = await seededShop();
    const { browserEnv, runLocalRead, ScriptOnly } = await deviceHandlers();
    const device = browserEnv(store, () => env.now());
    expect(() => runLocalRead('settings.get', undefined, device)).toThrow(ScriptOnly);
    expect(() => runLocalRead('toString', undefined, device)).toThrow(ScriptOnly);
    expect(() => device.ownerEmail()).toThrow(ScriptOnly);
  });

  it('builds no theme on the device', async () => {
    const { buildShopTheme } = await import('./themeStandIn');
    const { ScriptOnly } = await import('./scriptOnly');
    expect(() => buildShopTheme()).toThrow(ScriptOnly);
  });
});
