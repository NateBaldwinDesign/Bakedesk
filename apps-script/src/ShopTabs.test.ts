import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { changesDocPath, firestoreTabs } from './FirestoreTabs';
import { copyTabs } from './Mirror';
import { copiedVersions, differingMainTabs, FIRESTORE_MAIN_TABS, shopTabs, staleSheetTabs, tabCacheKey } from './ShopTabs';
import { memoryDocStore, signedInShop, TEST_DROP_ROW, type TestEnv } from './testEnv';

const ROOT = 'shops/main';
const hash = (text: string) => `h${text.length}:${text.slice(0, 40)}`;

const okData = (reply: ApiResponse) => {
  if (!reply.ok) throw new Error(reply.error.message);
  return reply.data as Record<string, unknown>;
};

/** A signed-in shop whose everyday tabs were copied to Firestore and switched over, the way Google.ts does it. */
async function firestoreShop() {
  const shop = await signedInShop();
  shop.env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
  const sheet = shop.env.tabs;
  const store = memoryDocStore();
  const report = copyTabs(sheet, store, ROOT, FIRESTORE_MAIN_TABS, hash, { check: true });
  expect(report.mismatched).toEqual([]);
  const lock = shop.env.withLock;
  const run = () => shopTabs({ sheet, store, root: ROOT, cache: shop.env.cache });
  let main = run();
  const nextRun = () => {
    main = run();
    shop.env.tabs = main.tabs;
    shop.env.withLock = (work) => lock(() => {
      main.refresh();
      return work();
    });
    return main;
  };
  nextRun();
  return { ...shop, sheet, store, nextRun, main: () => main };
}

/** The same admin work in any shop: a settings change, a tag, two goods and an edit. */
function dayOfAdminWork(call: (action: string, payload?: unknown) => ApiResponse) {
  okData(call('settings.save', { values: { business_name: 'Annathan Farms' } }));
  okData(call('tags.save', { tag: { name: 'Vegan', active: true } }));
  const box = okData(call('goods.save', { good: { name: 'Holiday box', kind: 'box', price: 3000 } }));
  const bread = okData(call('goods.save', { good: { name: 'Bread', priceType: 'variable' } }));
  okData(call('goods.save', { good: { goodId: bread.goodId, name: 'Sourdough bread', priceType: 'variable' } }));
  return { box, goods: okData(call('goods.list', {})), settings: okData(call('settings.get', {})) };
}

const everyTab = (tabs: TestEnv['tabs']) => Object.fromEntries(FIRESTORE_MAIN_TABS.map((tab) => [tab, tabs.readRows(tab)]));

describe('shopTabs (FB-09)', () => {
  it('gives handlers the same rows and answers as the Sheet would, and leaves the Sheet alone', async () => {
    const plain = await signedInShop();
    plain.env.tabs.appendRows('Drops', [TEST_DROP_ROW]);
    const shop = await firestoreShop();
    const sheetBefore = everyTab(shop.sheet);

    expect(dayOfAdminWork(shop.call)).toEqual(dayOfAdminWork(plain.call));
    expect(everyTab(shop.env.tabs)).toEqual(everyTab(plain.env.tabs));
    expect(everyTab(shop.sheet)).toEqual(sheetBefore);
    shop.nextRun();
    expect(everyTab(shop.env.tabs)).toEqual(everyTab(plain.env.tabs));
  });

  it('still sends sign-in sessions and the log to the Sheet', async () => {
    const shop = await firestoreShop();
    shop.env.tabs.appendRows('Log', [{ at: 'now' }]);
    expect(shop.sheet.readRows('Log').length).toBeGreaterThan(0);
    expect(shop.store.docs.has(`${ROOT}/tabs/Log`)).toBe(false);
  });

  it('costs one Firestore read a request once the tabs are cached', async () => {
    const shop = await firestoreShop();
    const warm = shop.nextRun();
    for (const tab of ['Goods', 'Settings', 'Drops']) warm.tabs.readRows(tab);
    const run = shop.nextRun();
    shop.store.reads = 0;
    run.tabs.readRows('Goods');
    run.tabs.readRows('Settings');
    run.tabs.headers('Drops');
    expect(shop.store.reads).toBe(1);
  });

  it('reads a tab again after this run saves it', async () => {
    const shop = await firestoreShop();
    const run = shop.nextRun();
    expect(run.tabs.readRows('BlockedDates')).toEqual([]);
    run.tabs.appendRows('BlockedDates', [{ date: '2026-12-25', reason: 'Christmas' }]);
    expect(run.tabs.readRows('BlockedDates')).toHaveLength(1);
    expect(shop.nextRun().tabs.readRows('BlockedDates')).toHaveLength(1);
  });

  it('sees a save from another run once the lock is taken', async () => {
    const shop = await firestoreShop();
    const run = shop.nextRun();
    expect(run.tabs.readRows('BlockedDates')).toEqual([]);
    firestoreTabs(shop.store, ROOT).appendRows('BlockedDates', [{ date: '2026-12-31' }]);
    expect(run.tabs.readRows('BlockedDates')).toEqual([]);
    run.refresh();
    expect(run.tabs.readRows('BlockedDates').map((row) => row.date)).toEqual(['2026-12-31']);
  });

  it('ignores a cached copy that is broken or out of date', async () => {
    const shop = await firestoreShop();
    shop.nextRun().tabs.readRows('Goods');
    const version = Number(shop.store.docs.get(changesDocPath(ROOT))?.data.Goods);
    shop.env.cache.put(`${tabCacheKey('Goods', version)}_0`, '{not json', 60);
    expect(shop.nextRun().tabs.readRows('Goods')).toEqual(shop.sheet.readRows('Goods'));
  });

  it('adds new tabs and columns to Firestore when setup runs after the switch', async () => {
    const shop = await firestoreShop();
    shop.env.tabs.addColumns('Faq', ['extra_note']);
    expect(shop.env.tabs.headers('Faq')).toContain('extra_note');
    expect(shop.sheet.headers('Faq')).not.toContain('extra_note');
    expect(differingMainTabs(shop.sheet, shop.main())).toEqual(['Faq']);
  });
});

describe('Sheet backup bookkeeping', () => {
  it('lists only the tabs whose change number moved on', () => {
    const current = { Goods: 3, Settings: 7, Drops: 2 };
    expect(staleSheetTabs(current, null, ['Goods', 'Settings', 'Drops', 'Faq'])).toEqual(['Goods', 'Settings', 'Drops']);
    expect(staleSheetTabs(current, '{"Goods":3,"Settings":6,"Drops":2}', ['Goods', 'Settings', 'Drops'])).toEqual(['Settings']);
    expect(staleSheetTabs(current, 'not json', ['Goods'])).toEqual(['Goods']);
  });

  it('remembers what was copied without forgetting other tabs', () => {
    const saved = copiedVersions({ Goods: 4, Settings: 8 }, '{"Drops":2,"Goods":3}', ['Goods']);
    expect(JSON.parse(saved)).toEqual({ Drops: 2, Goods: 4 });
  });
});
