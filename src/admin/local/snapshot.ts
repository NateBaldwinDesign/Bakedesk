/**
 * This device's copy of the shop's tabs from Firestore (FB-05, D-169). Each read first fetches `meta/changes`
 * (one document), then loads only the tabs whose change number moved. A tab is kept only when its document and
 * every page were read at the same save, the same check the script makes.
 */
import { MAX_TRIES, changesDocPath, pageDocPath, readTabDoc, tabDocPath, type DocStore, type StoredDoc } from '../../../apps-script/src/FirestoreTabs';
import { MIRRORED_TABS } from '../../../apps-script/src/Mirror';
import { ScriptOnly } from './scriptOnly';

/** Reads documents by path below the database root; null for a missing one. */
export type FetchDocs = (paths: readonly string[]) => Promise<(StoredDoc | null)[]>;

interface TabEntry {
  version: number;
  /** The tab document and its pages by path; empty when the tab document is missing. */
  docs: ReadonlyMap<string, StoredDoc>;
}

export interface SnapshotCache {
  tabs: Map<string, TabEntry>;
  /** Loads under way, by `tab@version`, so screens opening together share them. */
  loading: Map<string, Promise<TabEntry>>;
}

export const emptySnapshotCache = (): SnapshotCache => ({ tabs: new Map(), loading: new Map() });

const BUSY = 'The shop data kept changing while it was read.';

/** Loads the named tabs, retrying any that changed between reads. */
async function loadTabs(root: string, wanted: ReadonlyMap<string, number>, fetchDocs: FetchDocs): Promise<Map<string, TabEntry>> {
  const done = new Map<string, TabEntry>();
  let pending = [...wanted.keys()];
  for (let tries = 0; tries < MAX_TRIES && pending.length > 0; tries += 1) {
    const first = (await fetchDocs(pending.map((tab) => tabDocPath(root, tab)))).map(readTabDoc);
    const paths = pending.flatMap((tab, i) => {
      const found = first[i];
      return found ? [tabDocPath(root, tab), ...found.doc.pages.map((id) => pageDocPath(root, tab, id))] : [];
    });
    const second = paths.length > 0 ? await fetchDocs(paths) : [];
    const byPath = new Map(paths.map((path, i) => [path, second[i] ?? null]));
    const again: string[] = [];
    pending.forEach((tab, i) => {
      const found = first[i];
      if (!found) {
        done.set(tab, { version: wanted.get(tab) ?? 0, docs: new Map() });
        return;
      }
      const tabDoc = byPath.get(tabDocPath(root, tab));
      const pages = found.doc.pages.map((id) => [pageDocPath(root, tab, id), byPath.get(pageDocPath(root, tab, id)) ?? null] as const);
      if (!tabDoc || tabDoc.updateTime !== found.updateTime || pages.some(([, page]) => page === null)) {
        again.push(tab);
        return;
      }
      const docs = new Map<string, StoredDoc>([[tabDocPath(root, tab), tabDoc]]);
      for (const [path, page] of pages) if (page) docs.set(path, page);
      done.set(tab, { version: found.doc.version, docs });
    });
    pending = again;
  }
  if (pending.length > 0) throw new Error(BUSY);
  return done;
}

/** Each copied tab's change number from `meta/changes`. */
function readVersions(found: StoredDoc | null | undefined): Map<string, number> {
  if (!found) throw new ScriptOnly('The shop has not copied its data to Firebase yet.');
  const versions = new Map<string, number>();
  for (const tab of MIRRORED_TABS) {
    const version = found.data[tab];
    if (typeof version === 'number' && Number.isInteger(version)) versions.set(tab, version);
  }
  return versions;
}

/** A snapshot of the copied tabs, and whether the order and payment records are the main copy yet (FB-08 step 4). */
export type Snapshot = DocStore & { recordsMain: boolean };

/**
 * A read-only DocStore holding every copied tab as of now. Tabs Firestore doesn't have yet, and Sessions and Log,
 * throw `ScriptOnly`, so a handler never mistakes "not copied" for "empty".
 */
export async function readSnapshot(cache: SnapshotCache, root: string, fetchDocs: FetchDocs): Promise<Snapshot> {
  const changes = (await fetchDocs([changesDocPath(root)]))[0];
  const versions = readVersions(changes);
  const waits: Promise<unknown>[] = [];
  const toLoad = new Map<string, number>();
  for (const [tab, version] of versions) {
    if ((cache.tabs.get(tab)?.version ?? -1) >= version) continue;
    const already = cache.loading.get(`${tab}@${version}`);
    if (already) waits.push(already);
    else toLoad.set(tab, version);
  }
  if (toLoad.size > 0) {
    const batch = loadTabs(root, toLoad, fetchDocs);
    for (const [tab, version] of toLoad) {
      const key = `${tab}@${version}`;
      const one = batch.then((loaded) => {
        const entry = loaded.get(tab);
        if (!entry) throw new Error(BUSY);
        if ((cache.tabs.get(tab)?.version ?? -1) < entry.version) cache.tabs.set(tab, entry);
        return entry;
      });
      one.then(
        () => cache.loading.delete(key),
        () => cache.loading.delete(key),
      );
      cache.loading.set(key, one);
      waits.push(one);
    }
  }
  await Promise.all(waits);

  const docs = new Map<string, StoredDoc>();
  for (const tab of versions.keys()) for (const [path, doc] of cache.tabs.get(tab)?.docs ?? []) docs.set(path, doc);
  const tabsRoot = `${root}/tabs/`;
  const tabOf = (path: string) => (path.startsWith(tabsRoot) ? path.slice(tabsRoot.length).split('/')[0] ?? '' : '');
  return {
    recordsMain: changes?.data.recordsMain === 1,
    get: (paths) =>
      paths.map((path) => {
        if (!versions.has(tabOf(path))) throw new ScriptOnly();
        return docs.get(path) ?? null;
      }),
    commit: () => {
      throw new ScriptOnly();
    },
  };
}
