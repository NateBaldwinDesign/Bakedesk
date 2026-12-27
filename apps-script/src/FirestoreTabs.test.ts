import { describe, expect, it } from 'vitest';
import { ShopError, type ShopEnv } from './Env';
import { firestoreTabs, MAX_TRIES, splitIntoPages, utf8Bytes, type DocWrite } from './FirestoreTabs';
import { commitBody, decodeFields, encodeFields, restChangedSince, restDocStore, type RestAnswer } from './FirestoreRest';
import { makeTestEnv, memoryDocStore } from './testEnv';

const ROOT = 'shops/abc';
const small = { maxRows: 3, maxBytes: 10_000 };

const contractCases: Array<[string, () => ShopEnv['tabs']]> = [
  ['the Sheet', () => makeTestEnv().tabs],
  ['Firestore', () => firestoreTabs(memoryDocStore(), ROOT, small)],
];

describe.each(contractCases)('tabs contract: %s', (_, makeTabs) => {
  const withOrders = () => {
    const tabs = makeTabs();
    tabs.create('Orders', ['id', 'name', 'status']);
    return tabs;
  };
  const names = (tabs: ShopEnv['tabs']) => tabs.readRows('Orders').map((row) => row.name);

  it('reports a missing tab and the headers of a made one', () => {
    const tabs = withOrders();
    expect(tabs.headers('Goods')).toBeNull();
    expect(tabs.readRows('Goods')).toEqual([]);
    expect(tabs.headers('Orders')).toEqual(['id', 'name', 'status']);
    expect(() => tabs.create('Orders', ['id'])).toThrow();
  });

  it('adds rows keyed by header, filling blanks and ignoring unknown keys', () => {
    const tabs = withOrders();
    tabs.appendRows('Orders', [{ id: '1', name: 'Ann', extra: 'x' }, { id: '2', name: '=SUM(A1)', status: 'paid' }]);
    tabs.appendRows('Orders', []);
    expect(tabs.readRows('Orders')).toEqual([
      { id: '1', name: 'Ann', status: '' },
      { id: '2', name: '=SUM(A1)', status: 'paid' },
    ]);
  });

  it('keeps row order across many appends', () => {
    const tabs = withOrders();
    for (let i = 0; i < 8; i += 1) tabs.appendRows('Orders', [{ id: String(i), name: `n${i}` }]);
    expect(names(tabs)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7']);
  });

  it('updates only the named cells of one row', () => {
    const tabs = withOrders();
    tabs.appendRows('Orders', ['a', 'b', 'c', 'd', 'e'].map((name, i) => ({ id: String(i), name })));
    tabs.updateCells('Orders', 3, { status: 'paid' });
    expect(tabs.readRows('Orders')[3]).toEqual({ id: '3', name: 'd', status: 'paid' });
    expect(tabs.readRows('Orders')[2]).toEqual({ id: '2', name: 'c', status: '' });
  });

  it('deletes one row and moves later rows up', () => {
    const tabs = withOrders();
    tabs.appendRows('Orders', ['a', 'b', 'c', 'd', 'e'].map((name, i) => ({ id: String(i), name })));
    tabs.deleteRow('Orders', 1);
    tabs.deleteRow('Orders', 3);
    expect(names(tabs)).toEqual(['a', 'c', 'd']);
  });

  it('adds columns that read blank on old rows and can be filled', () => {
    const tabs = withOrders();
    tabs.appendRows('Orders', [{ id: '1', name: 'Ann' }]);
    tabs.addColumns('Orders', ['notes']);
    expect(tabs.headers('Orders')).toEqual(['id', 'name', 'status', 'notes']);
    expect(tabs.readRows('Orders')[0]).toEqual({ id: '1', name: 'Ann', status: '', notes: '' });
    tabs.updateCells('Orders', 0, { notes: 'Nut free' });
    expect(tabs.readRows('Orders')[0]?.notes).toBe('Nut free');
  });

  it('makes a report tab from rows of cells', () => {
    const tabs = makeTabs();
    tabs.createReport('Report', [['day', 'total'], ['Mon', '3'], ['Tue', '5']]);
    expect(tabs.headers('Report')).toEqual(['day', 'total']);
    expect(tabs.readRows('Report')).toEqual([{ day: 'Mon', total: '3' }, { day: 'Tue', total: '5' }]);
  });

  it('refuses unknown columns, missing rows and missing tabs', () => {
    const tabs = withOrders();
    tabs.appendRows('Orders', [{ id: '1' }]);
    expect(() => tabs.updateCells('Orders', 0, { colour: 'red' })).toThrow();
    expect(() => tabs.updateCells('Orders', 1, { name: 'x' })).toThrow();
    expect(() => tabs.deleteRow('Orders', 5)).toThrow();
    expect(() => tabs.appendRows('Goods', [{ id: '1' }])).toThrow();
    expect(() => tabs.addColumns('Goods', ['x'])).toThrow();
  });
});

describe('Firestore tabs', () => {
  const setUp = (limits = small) => {
    const store = memoryDocStore();
    const tabs = firestoreTabs(store, ROOT, limits);
    tabs.create('Orders', ['id', 'name']);
    return { store, tabs };
  };
  const pageCount = (store: ReturnType<typeof memoryDocStore>) =>
    [...store.docs.keys()].filter((path) => path.startsWith(`${ROOT}/tabs/Orders/pages/`)).length;
  const touched = (writes: readonly DocWrite[]) => writes.map((write) => write.path);
  const changes = (store: ReturnType<typeof memoryDocStore>) => store.docs.get(`${ROOT}/meta/changes`)?.data;

  it('splits rows into pages and reads a whole tab in two calls', () => {
    const { store, tabs } = setUp();
    tabs.appendRows('Orders', Array.from({ length: 7 }, (_, i) => ({ id: String(i) })));
    expect(pageCount(store)).toBe(3);
    store.reads = 0;
    expect(tabs.readRows('Orders').map((row) => row.id)).toEqual(['0', '1', '2', '3', '4', '5', '6']);
    expect(store.reads).toBe(1 + 4);
  });

  it('rewrites only the page that holds a changed row', () => {
    const { store, tabs } = setUp();
    tabs.appendRows('Orders', Array.from({ length: 7 }, (_, i) => ({ id: String(i) })));
    tabs.updateCells('Orders', 4, { name: 'Bo' });
    const last = store.commits.at(-1) ?? [];
    expect(touched(last)).toEqual([`${ROOT}/tabs/Orders/pages/2`, `${ROOT}/tabs/Orders`, `${ROOT}/meta/changes`]);
    expect(tabs.readRows('Orders')[4]).toEqual({ id: '4', name: 'Bo' });
  });

  it('splits a page that grows past its byte limit, and refuses a row too big for any page', () => {
    const { store, tabs } = setUp({ maxRows: 10, maxBytes: 60 });
    tabs.appendRows('Orders', [{ id: '1', name: 'a' }, { id: '2', name: 'b' }]);
    expect(pageCount(store)).toBe(1);
    tabs.updateCells('Orders', 0, { name: 'x'.repeat(45) });
    expect(pageCount(store)).toBe(2);
    expect(tabs.readRows('Orders').map((row) => row.id)).toEqual(['1', '2']);
    expect(() => tabs.appendRows('Orders', [{ id: '3', name: 'y'.repeat(80) }])).toThrow(/too big/);
  });

  it('removes a page once its last row is deleted', () => {
    const { store, tabs } = setUp();
    tabs.appendRows('Orders', Array.from({ length: 4 }, (_, i) => ({ id: String(i) })));
    expect(pageCount(store)).toBe(2);
    tabs.deleteRow('Orders', 3);
    expect(pageCount(store)).toBe(1);
    tabs.appendRows('Orders', [{ id: '9' }]);
    expect(tabs.readRows('Orders').map((row) => row.id)).toEqual(['0', '1', '2', '9']);
  });

  it('raises the change number on every save, and not on reads', () => {
    const { store, tabs } = setUp();
    expect(changes(store)).toEqual({ Orders: 1 });
    tabs.appendRows('Orders', [{ id: '1' }]);
    tabs.updateCells('Orders', 0, { name: 'Ann' });
    tabs.readRows('Orders');
    tabs.headers('Orders');
    expect(changes(store)).toEqual({ Orders: 3 });
    tabs.create('Goods', ['id']);
    expect(changes(store)).toEqual({ Orders: 3, Goods: 1 });
  });

  it('tries again when someone else saved first, keeping both changes', () => {
    const { store, tabs } = setUp();
    tabs.appendRows('Orders', [{ id: '1' }, { id: '2' }]);
    const other = firestoreTabs(store, ROOT, small);
    store.beforeCommit = () => other.deleteRow('Orders', 0);
    tabs.updateCells('Orders', 0, { name: 'Bo' });
    expect(tabs.readRows('Orders')).toEqual([{ id: '2', name: 'Bo' }]);
    expect(changes(store)).toEqual({ Orders: 4 });
  });

  it('gives up with a plain message when every try loses the race', () => {
    const { store, tabs } = setUp();
    const other = firestoreTabs(store, ROOT, small);
    let raced = 0;
    let racing = false;
    const realCommit = store.commit;
    store.commit = (writes) => {
      if (!racing && raced < MAX_TRIES) {
        racing = true;
        raced += 1;
        other.appendRows('Orders', [{ id: `x${raced}` }]);
        racing = false;
      }
      return realCommit(writes);
    };
    expect(() => tabs.appendRows('Orders', [{ id: 'mine' }])).toThrow(new ShopError('SERVER', 'The shop is busy saving something else. Try again in a moment.'));
    expect(tabs.readRows('Orders').map((row) => row.id)).toEqual(['x1', 'x2', 'x3', 'x4']);
  });
});

describe('page sizes', () => {
  it('counts UTF-8 bytes', () => {
    expect(utf8Bytes('abc')).toBe(3);
    expect(utf8Bytes('é')).toBe(2);
    expect(utf8Bytes('€')).toBe(3);
    expect(utf8Bytes('🥐')).toBe(4);
  });

  it('starts a new page at the row limit', () => {
    expect(splitIntoPages([['a'], ['b'], ['c']], { maxRows: 2, maxBytes: 1000 }, 'T')).toEqual([[['a'], ['b']], [['c']]]);
    expect(splitIntoPages([], { maxRows: 2, maxBytes: 1000 }, 'T')).toEqual([]);
  });
});

describe('Firestore REST', () => {
  const DB = 'projects/p/databases/(default)';
  const answer = (status: number, body: unknown): RestAnswer => ({ status, text: typeof body === 'string' ? body : JSON.stringify(body) });

  it('turns documents into Firestore fields and back', () => {
    const data = { headers: ['id', 'name'], sizes: [3, 0], version: 7, rows: '[["a"]]', empty: [] as string[] };
    const fields = encodeFields(data);
    expect(fields.version).toEqual({ integerValue: '7' });
    expect(fields.empty).toEqual({ arrayValue: { values: [] } });
    expect(decodeFields(JSON.parse(JSON.stringify(fields)))).toEqual(data);
  });

  it('writes preconditions, field masks and deletes into the save request', () => {
    const body = JSON.parse(
      commitBody(DB, [
        { kind: 'set', path: 'shops/a/tabs/T', data: { version: 2 }, precondition: { updateTime: '2026-01-01T00:00:00.1Z' } },
        { kind: 'set', path: 'shops/a/meta/changes', data: { 'Order Items': 2 }, onlyFields: ['`Order Items`'] },
        { kind: 'delete', path: 'shops/a/tabs/T/pages/3' },
      ]),
    );
    expect(body.writes).toEqual([
      { update: { name: `${DB}/documents/shops/a/tabs/T`, fields: { version: { integerValue: '2' } } }, currentDocument: { updateTime: '2026-01-01T00:00:00.1Z' } },
      { update: { name: `${DB}/documents/shops/a/meta/changes`, fields: { 'Order Items': { integerValue: '2' } } }, updateMask: { fieldPaths: ['`Order Items`'] } },
      { delete: `${DB}/documents/shops/a/tabs/T/pages/3` },
    ]);
  });

  it('reads found and missing documents in the order asked', () => {
    const store = restDocStore(DB, () =>
      answer(200, [
        { missing: `${DB}/documents/x/2` },
        { found: { name: `${DB}/documents/x/1`, fields: { a: { stringValue: 'b' } }, updateTime: 'u1' } },
      ]),
    );
    expect(store.get(['x/1', 'x/2'])).toEqual([{ data: { a: 'b' }, updateTime: 'u1' }, null]);
  });

  it('treats a stale or taken document as a conflict, and other failures as errors', () => {
    const answers = [answer(400, '{"error":{"status":"FAILED_PRECONDITION"}}'), answer(409, 'ALREADY_EXISTS'), answer(500, 'oops'), answer(200, '{}')];
    const store = restDocStore(DB, () => answers.shift() ?? answer(500, ''));
    expect(store.commit([])).toBe('conflict');
    expect(store.commit([])).toBe('conflict');
    expect(() => store.commit([])).toThrow(/Firestore save failed: 500 oops/);
    expect(store.commit([])).toBe('saved');
  });

  it('finds changed records page by page, below the right parent only', () => {
    const doc = (path: string, at: string) => ({
      document: { name: `${DB}/documents/${path}`, fields: { order: { stringValue: path }, changedAt: { timestampValue: at } }, updateTime: at },
    });
    const calls: Array<{ parent?: string; query: Record<string, unknown> }> = [];
    const pages = [
      [doc('shops/a/orders/o1', 't1'), doc('shops/other/orders/o9', 't2')],
      [doc('shops/a/orders/o2', 't3')],
    ];
    const search = restChangedSince(DB, (method, body, parent) => {
      expect(method).toBe('runQuery');
      calls.push({ parent, query: (JSON.parse(body) as { structuredQuery: Record<string, unknown> }).structuredQuery });
      return answer(200, pages.shift() ?? []);
    }, 2);
    expect(search('shops/a', 'orders', 't0').map(({ id, changedAt }) => [id, changedAt])).toEqual([['o1', 't1'], ['o2', 't3']]);
    expect(calls.map((call) => call.parent)).toEqual(['shops/a', 'shops/a']);
    expect(calls[0]?.query.startAt).toBeUndefined();
    expect(calls[1]?.query.startAt).toEqual({ values: [{ timestampValue: 't2' }, { referenceValue: `${DB}/documents/shops/other/orders/o9` }], before: false });
    expect(() => search('shops/a', 'orders x', 't0')).toThrow(/isn’t allowed/);
  });
});
