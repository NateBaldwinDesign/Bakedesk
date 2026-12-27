import { describe, expect, it } from 'vitest';
import { copyTabToFirestore, firestoreTabs } from './FirestoreTabs';
import { copyTabs, describeCopy, MIRRORED_TABS, pendingTabs, recordChanges } from './Mirror';
import { makeTestEnv, memoryDocStore } from './testEnv';

const ROOT = 'shops/main';
const small = { maxRows: 2, maxBytes: 10_000 };
const sha = makeTestEnv().sha256Hex;
const headers = ['id', 'name'];
const rowsOf = (count: number) => Array.from({ length: count }, (_, i) => [String(i), `n${i}`]);

describe('copyTabToFirestore', () => {
  it('copies a new tab so it reads back the same, and bumps the change number', () => {
    const store = memoryDocStore();
    expect(copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(5) }, sha, small)).toBe(true);
    const tabs = firestoreTabs(store, ROOT, small);
    expect(tabs.headers('Orders')).toEqual(headers);
    expect(tabs.readRows('Orders').map((row) => row.name)).toEqual(['n0', 'n1', 'n2', 'n3', 'n4']);
    expect(store.docs.get(`${ROOT}/meta/changes`)?.data.Orders).toBe(1);
  });

  it('skips an unchanged tab without writing', () => {
    const store = memoryDocStore();
    copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(3) }, sha, small);
    const commits = store.commits.length;
    expect(copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(3) }, sha, small)).toBe(false);
    expect(store.commits.length).toBe(commits);
  });

  it('removes pages it no longer needs and keeps change numbers rising', () => {
    const store = memoryDocStore();
    copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(6) }, sha, small);
    copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(1) }, sha, small);
    expect([...store.docs.keys()].filter((path) => path.includes('/pages/'))).toEqual([`${ROOT}/tabs/Orders/pages/1`]);
    expect(store.docs.get(`${ROOT}/meta/changes`)?.data.Orders).toBe(2);
  });

  it('copies again after a normal save, and normal saves work on a copied tab', () => {
    const store = memoryDocStore();
    const tabs = firestoreTabs(store, ROOT, small);
    copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(3) }, sha, small);
    tabs.appendRows('Orders', [{ id: '9', name: 'late' }]);
    expect(tabs.readRows('Orders')).toHaveLength(4);
    expect(copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(3) }, sha, small)).toBe(true);
    expect(tabs.readRows('Orders')).toHaveLength(3);
    expect(store.docs.get(`${ROOT}/meta/changes`)?.data.Orders).toBe(3);
  });

  it('tries again when another save gets in first', () => {
    const store = memoryDocStore();
    const tabs = firestoreTabs(store, ROOT, small);
    tabs.create('Orders', headers);
    store.beforeCommit = () => tabs.appendRows('Orders', [{ id: 'x', name: 'other' }]);
    expect(copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: rowsOf(2) }, sha, small)).toBe(true);
    expect(tabs.readRows('Orders').map((row) => row.name)).toEqual(['n0', 'n1']);
  });
});

describe('recordChanges', () => {
  it('notes writes to copied tabs only', () => {
    const changed = new Set<string>();
    const tabs = recordChanges(makeTestEnv().tabs, changed);
    tabs.create('Orders', headers);
    tabs.create('Log', ['at']);
    tabs.create('Sessions', ['id']);
    tabs.readRows('Goods');
    expect([...changed]).toEqual(['Orders']);
    changed.clear();
    tabs.appendRows('Orders', [{ id: '1' }]);
    tabs.updateCells('Orders', 0, { name: 'a' });
    tabs.deleteRow('Orders', 0);
    expect([...changed]).toEqual(['Orders']);
  });

  it('never copies private sign-in records or the log', () => {
    expect(MIRRORED_TABS).not.toContain('Sessions');
    expect(MIRRORED_TABS).not.toContain('Log');
    expect(MIRRORED_TABS).toContain('Orders');
  });
});

describe('pendingTabs', () => {
  it('joins missed and changed tabs once each, dropping ones never copied', () => {
    expect(pendingTabs(null, [])).toEqual([]);
    expect(pendingTabs('Orders, Log,Nope', ['Goods', 'Orders', 'Sessions'])).toEqual(['Goods', 'Orders']);
  });
});

describe('copyTabs', () => {
  it('copies, skips unchanged and missing tabs, and checks the copy', () => {
    const sheet = makeTestEnv().tabs;
    sheet.create('Orders', headers);
    sheet.appendRows('Orders', [{ id: '1', name: '=SUM(A1)' }, { id: '2', name: 'Bo' }]);
    sheet.create('Log', ['at']);
    const store = memoryDocStore();
    const first = copyTabs(sheet, store, ROOT, ['Orders', 'Goods', 'Log'], sha, { check: true, limits: small });
    expect(first).toEqual({ copied: ['Orders'], unchanged: [], missing: ['Goods'], mismatched: [], records: null });
    expect(firestoreTabs(store, ROOT).readRows('Orders')).toEqual(sheet.readRows('Orders'));
    expect(copyTabs(sheet, store, ROOT, ['Orders'], sha).unchanged).toEqual(['Orders']);
    expect(describeCopy(first)).toContain('Not in the Sheet yet (run setup): Goods');
  });

  it('also brings the order and payment records up to date when asked (FB-08)', () => {
    const sheet = makeTestEnv().tabs;
    sheet.create('Orders', ['order_id', 'status']);
    sheet.create('OrderItems', ['order_id', 'good_name']);
    sheet.create('Payments', ['payment_id', 'amount']);
    sheet.create('Settings', ['key', 'value']);
    sheet.appendRows('Orders', [{ order_id: 'ord_a', status: 'Open' }]);
    const store = memoryDocStore();
    const report = copyTabs(sheet, store, ROOT, ['Orders'], sha, { syncRecords: true });
    expect(report.records).toEqual({ saved: 1, removed: 0, skipped: [] });
    expect(describeCopy(report)).toContain('Order and payment records: 1 saved, 0 marked removed');
    expect(copyTabs(sheet, store, ROOT, ['Orders'], sha).records).toBeNull();
  });
});
