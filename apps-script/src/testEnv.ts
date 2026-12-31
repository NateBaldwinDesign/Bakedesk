/** An in-memory ShopEnv for tests: a fake clock, a fake Google token check and predictable randomness. */
import { createHash } from 'node:crypto';
import type { SessionRecord } from './Auth';
import type { CalendarEvent } from '../../src/logic/calendar';
import type { BackupTab, OutgoingEmail, ShopEnv } from './Env';
import type { ChangedDoc, ChangedSince } from './FirestoreRest';
import type { DocStore, DocWrite, StoredDoc } from './FirestoreTabs';

export const CLIENT_ID = '1234567890-abc123.apps.googleusercontent.com';
export const OWNER = 'baker@example.com';

export interface TestEnv extends ShopEnv {
  clock: { now: Date };
  rows: SessionRecord[];
  store: Map<string, string>;
  tokenInfo: Record<string, unknown> | null;
  writes: number;
  locked: boolean;
  setupDone: boolean;
  /** The fake Sheet: each tab's header row and the rows below it. */
  sheet: Map<string, { headers: string[]; rows: string[][] }>;
  /** The fake Drive: every folder and file BakeDesk made, by ID. */
  files: Map<string, DriveItem>;
  /** Emails sent, oldest first. */
  mailbox: OutgoingEmail[];
  mailQuota: number;
  /** The fake Google Calendar: each calendar's name and events, by ID. Events with no key aren't BakeDesk's. */
  calendars: Map<string, { name: string; timezone: string; events: Map<string, FakeCalendarEvent> }>;
  /** Every route Google Maps was asked to sort. */
  routeLookups: Array<{ home: string; addresses: readonly string[] }>;
  /** False makes the fake Google Maps fail. It answers with the stops in reverse. */
  mapsWorks: boolean;
  /** What the address lookup answers; null makes it unreachable. */
  addressPoints: { lat: number; lng: number }[] | null;
  /** Every address looked up. */
  addressLookups: string[];
}

export interface FakeCalendarEvent {
  event: CalendarEvent;
  /** The BakeDesk mark; blank for the baker's own events. */
  key: string;
  timezone: string;
}

/** The baker's main calendar has her email as its ID. */
export const MAIN_CALENDAR = OWNER;

const eventDays = (event: CalendarEvent) =>
  event.timing.kind === 'allDay' ? { start: event.timing.start, end: event.timing.end } : { start: event.timing.date, end: event.timing.date };

export interface DriveItem {
  name: string;
  parentId: string | null;
  folder: boolean;
  trashed: boolean;
  linkShared: boolean;
  /** What a Doc holds, as HTML. */
  content?: string;
  /** What a backup Sheet holds. */
  sheet?: BackupTab[];
  createdTime?: string;
  /** Made under another Google account (ACCOUNT-MOVE-01): readable, but not this account's. */
  otherOwner?: boolean;
}

export function makeTestEnv(overrides: Partial<ShopEnv> = {}): TestEnv {
  let seed = 0;
  let eventCounter = 0;
  const env: TestEnv = {
    clock: { now: new Date('2026-11-30T12:00:00Z') },
    rows: [],
    store: new Map(),
    writes: 0,
    locked: false,
    setupDone: false,
    sheet: new Map(),
    files: new Map(),
    mailbox: [],
    mailQuota: 100,
    addressPoints: [],
    addressLookups: [],
    calendars: new Map([[MAIN_CALENDAR, { name: 'Baker', timezone: 'America/Denver', events: new Map() }]]),
    routeLookups: [],
    mapsWorks: true,
    tokenInfo: {
      aud: CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: String(Date.parse('2026-11-30T13:00:00Z') / 1000),
      email: OWNER,
      email_verified: 'true',
    },
    setupComplete: () => env.setupDone,
    timezone: () => 'America/Denver',
    markSetupComplete: () => {
      env.setupDone = true;
    },
    now: () => env.clock.now,
    ownerEmail: () => OWNER,
    googleClientId: () => CLIENT_ID,
    fetchTokenInfo: () => env.tokenInfo,
    randomBytes: (count) => Array.from({ length: count }, () => (seed = (seed * 37 + 11) % 256)),
    sha256Hex: (text) => createHash('sha256').update(text).digest('hex'),
    withLock: (work) => {
      if (env.locked) throw new Error('The script lock is not re-entrant; do not nest withLock.');
      env.locked = true;
      try {
        return work();
      } finally {
        env.locked = false;
      }
    },
    sessions: {
      read: () => env.rows.map((row) => ({ ...row })),
      write: (records) => {
        env.writes += 1;
        env.rows = records.map((row) => ({ ...row }));
      },
    },
    tabs: {
      headers: (tab) => (env.sheet.has(tab) ? [...(env.sheet.get(tab)?.headers ?? [])] : null),
      create: (tab, headers) => {
        if (env.sheet.has(tab)) throw new Error(`Tab ${tab} already exists.`);
        env.sheet.set(tab, { headers: [...headers], rows: [] });
      },
      createReport: (tab, cells) => {
        if (env.sheet.has(tab)) throw new Error(`Tab ${tab} already exists.`);
        const [first = [], ...rest] = cells;
        env.sheet.set(tab, { headers: [...first], rows: rest.map((row) => [...row]) });
      },
      addColumns: (tab, headers) => {
        const found = env.sheet.get(tab);
        if (!found) throw new Error(`No tab ${tab}.`);
        found.headers.push(...headers);
        found.rows.forEach((row) => row.push(...headers.map(() => '')));
      },
      readRows: (tab) => {
        const found = env.sheet.get(tab);
        if (!found) return [];
        return found.rows.map((row) => Object.fromEntries(found.headers.map((name, i) => [name, row[i] ?? ''])));
      },
      appendRows: (tab, rows) => {
        const found = env.sheet.get(tab);
        if (!found) throw new Error(`No tab ${tab}.`);
        rows.forEach((row) => found.rows.push(found.headers.map((name) => row[name] ?? '')));
      },
      deleteRow: (tab, index) => {
        const found = env.sheet.get(tab);
        if (!found?.rows[index]) throw new Error(`No row ${index} in ${tab}.`);
        found.rows.splice(index, 1);
      },
      updateCells: (tab, index, values) => {
        const found = env.sheet.get(tab);
        const row = found?.rows[index];
        if (!found || !row) throw new Error(`No row ${index} in ${tab}.`);
        for (const [name, value] of Object.entries(values)) {
          const column = found.headers.indexOf(name);
          if (column < 0) throw new Error(`No column ${name} in ${tab}.`);
          row[column] = value;
        }
      },
    },
    cache: {
      get: (key) => env.store.get(key) ?? null,
      put: (key, value) => void env.store.set(key, value),
      remove: (key) => void env.store.delete(key),
    },
    drive: {
      folderUsable: (folderId) => {
        const item = env.files.get(folderId);
        return item !== undefined && item.folder && !item.trashed;
      },
      createFolder: (name, parentId) => addDriveItem(env, { name, parentId, folder: true, trashed: false, linkShared: false }),
      renameFolder: (folderId, name) => {
        const item = env.files.get(folderId);
        if (!item?.folder) throw new Error(`Folder not found: ${folderId}`);
        item.name = name;
      },
      saveImage: (folderId, name) => addDriveItem(env, { name, parentId: folderId, folder: false, trashed: false, linkShared: true }),
      fileUsable: (fileId) => {
        const item = env.files.get(fileId);
        return item !== undefined && !item.folder && !item.trashed;
      },
      fileInFolder: (fileId, folderId) => {
        const item = env.files.get(fileId);
        return item !== undefined && !item.folder && !item.trashed && item.parentId === folderId;
      },
      createDoc: (folderId, name, html) =>
        addDriveItem(env, { name, parentId: folderId, folder: false, trashed: false, linkShared: false, content: html }),
      replaceDoc: (fileId, html) => {
        const item = env.files.get(fileId);
        if (!item || item.trashed || item.content === undefined) throw new Error(`File not found: ${fileId}`);
        item.content = html;
      },
      exportHtml: (fileId) => {
        const item = env.files.get(fileId);
        if (!item || item.trashed || item.content === undefined) throw new Error(`File not found: ${fileId}`);
        return item.content;
      },
      createSheet: (folderId, name, tabs) =>
        addDriveItem(env, {
          name,
          parentId: folderId,
          folder: false,
          trashed: false,
          linkShared: false,
          sheet: tabs.map((tab) => ({ title: tab.title, rows: tab.rows.map((row) => [...row]) })),
        }),
      listFiles: (folderId) =>
        [...env.files.entries()]
          .filter(([, item]) => item.parentId === folderId && !item.folder && !item.trashed)
          .map(([id, item]) => ({ id, name: item.name, createdTime: item.createdTime ?? '' })),
      trash: (fileId) => {
        const item = env.files.get(fileId);
        if (!item) throw new Error(`File not found: ${fileId}`);
        item.trashed = true;
      },
      ownedByMe: (fileId) => {
        const item = env.files.get(fileId);
        return item !== undefined && !item.otherOwner;
      },
      copyFile: (fileId, folderId, name, linkShared) => {
        const item = env.files.get(fileId);
        if (!item || item.folder) throw new Error(`File not found: ${fileId}`);
        return addDriveItem(env, {
          name: name ?? item.name, parentId: folderId, folder: false, trashed: false, linkShared,
          ...(item.content === undefined ? {} : { content: item.content }),
        });
      },
    },
    mail: {
      remainingQuota: () => env.mailQuota,
      send: (email) => {
        env.mailbox.push(email);
        env.mailQuota -= 1;
      },
    },
    calendar: {
      mainId: () => MAIN_CALENDAR,
      create: (name, timezone) => {
        eventCounter += 1;
        const id = `cal_${eventCounter}@group.calendar.google.com`;
        env.calendars.set(id, { name, timezone, events: new Map() });
        return id;
      },
      usable: (calendarId) => env.calendars.has(calendarId),
      listEvents: (calendarId, from, to) => {
        const calendar = env.calendars.get(calendarId);
        if (!calendar) throw new Error(`Calendar not found: ${calendarId}`);
        return [...calendar.events]
          .filter(([, item]) => item.key !== '' && eventDays(item.event).end >= from && eventDays(item.event).start <= to)
          .map(([eventId, item]) => ({ eventId, key: item.key, fingerprint: item.event.fingerprint }));
      },
      addEvent: (calendarId, event, timezone) => {
        const calendar = env.calendars.get(calendarId);
        if (!calendar) throw new Error(`Calendar not found: ${calendarId}`);
        eventCounter += 1;
        calendar.events.set(`event_${eventCounter}`, { event, key: event.key, timezone });
      },
      removeEvent: (calendarId, eventId) => {
        env.calendars.get(calendarId)?.events.delete(eventId);
      },
    },
    maps: {
      bestOrder: (home, addresses) => {
        env.routeLookups.push({ home, addresses });
        if (!env.mapsWorks) throw new Error('NOT_FOUND');
        return addresses.map((_, index) => addresses.length - 1 - index);
      },
    },
    lookupAddress: (address) => {
      env.addressLookups.push(address);
      return env.addressPoints;
    },
    logError: () => undefined,
    firestore: () => null,
    startSiteDeploy: () => 'off',
    ...overrides,
  };
  return env;
}

function addDriveItem(env: TestEnv, item: DriveItem): string {
  const id = `drive_${String(env.files.size + 1).padStart(20, '0')}`;
  env.files.set(id, { createdTime: new Date(env.clock.now.getTime() + env.files.size).toISOString(), ...item });
  return id;
}

/** A set-up shop with the owner signed in, and a helper that calls admin actions with that session. */
/** A Drops row new manual orders can belong to (NAV-DROPS-01). */
export const TEST_DROP_ROW = {
  drop_id: 'drop_test',
  name: 'Winter drop',
  pickup_date: '2026-12-10',
  opens_on: '2026-11-20',
  closes_on: '2026-12-08',
  goods_json: '[]',
};

export async function signedInShop() {
  const { handleRequest } = await import('./Main');
  const { runSetup } = await import('./Setup');
  const env = makeTestEnv();
  runSetup(env, 'test');
  const login = handleRequest(JSON.stringify({ action: 'auth.login', payload: { idToken: 'header.payload.signature-from-google' } }), env);
  if (!login.ok) throw new Error('Test sign-in failed.');
  const { token } = login.data as { token: string };
  const call = (action: string, payload?: unknown) => handleRequest(JSON.stringify({ action, token, payload }), env);
  return { env, token, call };
}

/** An in-memory Firestore for FirestoreTabs tests. `beforeCommit` runs before each save, to act as a second writer. */
export function memoryDocStore() {
  let clock = 0;
  const docs = new Map<string, StoredDoc>();
  const store: DocStore & { docs: Map<string, StoredDoc>; reads: number; commits: DocWrite[][]; beforeCommit: (() => void) | null } = {
    docs,
    reads: 0,
    commits: [],
    beforeCommit: null,
    get: (paths) => {
      store.reads += paths.length;
      return paths.map((path) => {
        const found = docs.get(path);
        return found ? { data: { ...found.data }, updateTime: found.updateTime } : null;
      });
    },
    commit: (writes) => {
      const hook = store.beforeCommit;
      store.beforeCommit = null;
      hook?.();
      const stale = writes.some((write) => {
        if (write.kind !== 'set' || !write.precondition) return false;
        const found = docs.get(write.path);
        return 'exists' in write.precondition ? found !== undefined : found?.updateTime !== write.precondition.updateTime;
      });
      if (stale) return 'conflict';
      store.commits.push([...writes]);
      const updateTime = `t${String((clock += 1)).padStart(6, '0')}`;
      for (const write of writes) {
        if (write.kind === 'delete') docs.delete(write.path);
        else {
          const at = new Date(Date.UTC(2026, 11, 1) + clock * 1000).toISOString();
          const stamps = Object.fromEntries((write.serverTime ?? []).map((field) => [field, at]));
          docs.set(write.path, { data: { ...(write.onlyFields ? docs.get(write.path)?.data : {}), ...write.data, ...stamps }, updateTime });
        }
      }
      return 'saved';
    },
  };
  return store;
}

/** The in-memory "changed since" search over a `memoryDocStore`, like Firestore's `runQuery` on `changedAt`. */
export function memoryChangedSince(store: ReturnType<typeof memoryDocStore>): ChangedSince & { searches: number } {
  const search = Object.assign(
    (parent: string, collection: string, since: string): ChangedDoc[] => {
      search.searches += 1;
      const prefix = `${parent}/${collection}/`;
      const found = [...store.docs]
        .filter(([path, doc]) => path.startsWith(prefix) && !path.slice(prefix.length).includes('/') && typeof doc.data.changedAt === 'string' && doc.data.changedAt > since)
        .map(([path, doc]) => ({ id: path.slice(prefix.length), doc: { data: { ...doc.data }, updateTime: doc.updateTime }, changedAt: String(doc.data.changedAt) }))
        .sort((a, b) => a.changedAt.localeCompare(b.changedAt) || a.id.localeCompare(b.id));
      store.reads += Math.max(1, found.length);
      return found;
    },
    { searches: 0 },
  );
  return search;
}
