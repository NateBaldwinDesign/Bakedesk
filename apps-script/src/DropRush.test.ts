/**
 * Phase 1b spike: what a drop-day rush costs (the script allows at most 60 customer orders a day) when the shop's tabs live in Firestore (FB-02 pages).
 * Runs the real `order.submit` against the in-memory Firestore and measures saves, bytes and clashes.
 * The findings are written up in D-216; these tests keep them true.
 */
import { describe, expect, it } from 'vitest';
import type { OrderSubmitInput } from '../../src/logic/storefrontContracts';
import { TABS, type TabName } from '../../src/logic/schema';
import { copyTabToFirestore, firestoreTabs, utf8Bytes, type DocWrite } from './FirestoreTabs';
import { handleRequest } from './Main';
import { memoryDocStore, signedInShop } from './testEnv';

const ROOT = 'shops/main';

const order = (n: number): OrderSubmitInput => ({
  customer: { name: `Customer ${n}`, email: `customer${n}@example.com`, phone: `555-555-${String(n).padStart(4, '0')}` },
  dueDate: '2026-12-05',
  fulfillment: 'pickup',
  address: '',
  lines: [{ goodId: 'g1', qty: 2, note: '' }, { goodId: 'g2', qty: 1, note: 'Gift wrap please' }],
  answers: [],
  notes: 'Thank you so much, see you Saturday!',
  termsAccepted: false,
  photos: [],
  website: '',
  elapsedMs: 20_000,
});

/** A signed-in shop with two goods, moved from the Sheet stand-in onto the in-memory Firestore. */
async function firestoreShop() {
  const { env } = await signedInShop();
  const settings = env.tabs.readRows('Settings');
  const set = (key: string, value: string) => env.tabs.updateCells('Settings', settings.findIndex((row) => row.key === key), { value });
  set('storefront_requests', 'TRUE');
  set('max_orders_per_day', '1000');
  env.tabs.appendRows('Goods', [
    { good_id: 'g1', name: 'Cookies', price: '3', sort: '1' },
    { good_id: 'g2', name: 'Pie', price: '24', sort: '2', allow_customer_notes: 'TRUE' },
  ]);
  const store = memoryDocStore();
  for (const tab of Object.keys(TABS) as TabName[]) {
    const headers = env.tabs.headers(tab);
    if (!headers) continue;
    const rows = env.tabs.readRows(tab).map((row) => headers.map((name) => row[name] ?? ''));
    copyTabToFirestore(store, ROOT, { tab, headers, rows }, (text) => String(text.length));
  }
  env.tabs = firestoreTabs(store, ROOT);
  const submit = (n: number) => handleRequest(JSON.stringify({ action: 'order.submit', payload: order(n) }), env);
  return { env, store, submit };
}

const bytesOf = (writes: readonly DocWrite[]) =>
  writes.reduce((sum, write) => sum + (write.kind === 'set' ? utf8Bytes(JSON.stringify(write.data)) : 0), 0);

/** Saves, documents written and bytes sent for one customer order, after `before` orders already exist. */
async function costOfOneOrder(before: number) {
  const { store, submit } = await firestoreShop();
  for (let n = 0; n < before; n += 1) expect(submit(n).ok).toBe(true);
  const commitsBefore = store.commits.length;
  store.reads = 0;
  expect(submit(before).ok).toBe(true);
  const commits = store.commits.slice(commitsBefore);
  return { saves: commits.length, docs: commits.flat().length, bytes: bytesOf(commits.flat()), reads: store.reads };
}

describe('drop rush on Firestore pages (Phase 1b spike)', () => {
  it('one customer order takes several separate saves, so a crash midway can leave half an order', async () => {
    const cost = await costOfOneOrder(0);
    // Orders, OrderItems, Customers, the Settings order counter and more are each their own save (6 today).
    expect(cost.saves).toBeGreaterThanOrEqual(4);
    expect(cost.docs).toBeLessThan(30);
  });

  it('each order rewrites whole pages, so its size grows with the number of orders already on the page', async () => {
    const early = await costOfOneOrder(0);
    const busy = await costOfOneOrder(55);
    // About 7 KB for the first order of the day; about 96 KB once 55 orders are on the page.
    expect(busy.bytes).toBeGreaterThan(early.bytes * 10);
    // Still far below Firestore's 1 MiB document limit: size is not the problem, clashes are.
    expect(busy.bytes).toBeLessThan(200_000);
    // About 90 documents read per order: 60 orders (the daily cap) is about 5,400 of the free 50,000 reads.
    expect(busy.reads).toBeLessThan(150);
  });

  it('a phone saving Orders while the script saves an order makes the script retry, and a steady stream makes it give up', async () => {
    const { env, store, submit } = await firestoreShop();
    expect(submit(0).ok).toBe(true);
    const otherWriter = () => env.tabs.updateCells('Orders', 0, { internal_notes: `note ${store.commits.length}` });

    store.beforeCommit = otherWriter;
    expect(submit(1).ok).toBe(true);

    let clashes = 0;
    let inOther = false;
    const original = store.commit;
    store.commit = (writes) => {
      if (!inOther && writes.some((write) => write.path === `${ROOT}/tabs/Orders` && write.kind === 'set' && write.precondition)) {
        clashes += 1;
        inOther = true;
        otherWriter();
        inOther = false;
      }
      return original(writes);
    };
    const reply = submit(2);
    expect(reply.ok).toBe(false);
    expect(clashes).toBe(4);
  });
});
