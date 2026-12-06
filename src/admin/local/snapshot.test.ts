import { describe, expect, it } from 'vitest';
import { copyTabToFirestore, firestoreTabs } from '../../../apps-script/src/FirestoreTabs';
import { makeTestEnv, memoryDocStore } from '../../../apps-script/src/testEnv';
import { ScriptOnly } from './scriptOnly';
import { emptySnapshotCache, readSnapshot, type FetchDocs } from './snapshot';

const ROOT = 'shops/main';
const sha = makeTestEnv().sha256Hex;
const headers = ['order_id', 'customer_name'];

function copied(rows: string[][]) {
  const store = memoryDocStore();
  copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows }, sha);
  const asked: string[][] = [];
  const fetchDocs: FetchDocs = async (paths) => {
    asked.push([...paths]);
    return store.get(paths);
  };
  return { store, asked, fetchDocs };
}

describe('readSnapshot (FB-05)', () => {
  it('reads a copied tab, then only the change list until the tab changes again', async () => {
    const { store, asked, fetchDocs } = copied([['a', 'Ada']]);
    const cache = emptySnapshotCache();
    const first = firestoreTabs(await readSnapshot(cache, ROOT, fetchDocs), ROOT);
    expect(first.readRows('Orders')).toEqual([{ order_id: 'a', customer_name: 'Ada' }]);

    asked.length = 0;
    await readSnapshot(cache, ROOT, fetchDocs);
    expect(asked).toEqual([[`${ROOT}/meta/changes`]]);

    copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: [['a', 'Ada'], ['b', 'Grace']] }, sha);
    const second = firestoreTabs(await readSnapshot(cache, ROOT, fetchDocs), ROOT);
    expect(second.readRows('Orders').map((row) => row.customer_name)).toEqual(['Ada', 'Grace']);
  });

  it('reads again when the tab changes between its two reads', async () => {
    const { store, fetchDocs } = copied([['a', 'Ada']]);
    let calls = 0;
    const racing: FetchDocs = async (paths) => {
      calls += 1;
      if (calls === 3) copyTabToFirestore(store, ROOT, { tab: 'Orders', headers, rows: [['a', 'Ada Lovelace']] }, sha);
      return fetchDocs(paths);
    };
    const tabs = firestoreTabs(await readSnapshot(emptySnapshotCache(), ROOT, racing), ROOT);
    expect(tabs.readRows('Orders')[0]?.customer_name).toBe('Ada Lovelace');
  });

  it('leaves to the script a shop that was never copied, tabs that were not copied, and every save', async () => {
    await expect(readSnapshot(emptySnapshotCache(), ROOT, async (paths) => paths.map(() => null))).rejects.toBeInstanceOf(ScriptOnly);
    const { fetchDocs } = copied([['a', 'Ada']]);
    const snapshot = await readSnapshot(emptySnapshotCache(), ROOT, fetchDocs);
    expect(() => firestoreTabs(snapshot, ROOT).readRows('Goods')).toThrow(ScriptOnly);
    expect(() => snapshot.commit([])).toThrow(ScriptOnly);
  });
});
