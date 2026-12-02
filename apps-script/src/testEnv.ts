/** An in-memory ShopEnv for tests: a fake clock, a fake Google token check and predictable randomness. */
import { createHash } from 'node:crypto';
import type { SessionRecord } from './Auth';
import type { BackupTab, OutgoingEmail, ShopEnv } from './Env';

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
  /** The fake Telegram bot: the token it answers to, what people sent it, and what it sent (oldest first). */
  bot: { token: string; username: string; updates: unknown[]; sent: Record<string, unknown>[] };
}

export const BOT_TOKEN = `123456789:AAH${'x1Y_'.repeat(8)}`;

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
}

export function makeTestEnv(overrides: Partial<ShopEnv> = {}): TestEnv {
  let seed = 0;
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
    bot: { token: BOT_TOKEN, username: 'crumb_alerts_bot', updates: [], sent: [] },
    tokenInfo: {
      aud: CLIENT_ID,
      iss: 'https://accounts.google.com',
      exp: String(Date.parse('2026-11-30T13:00:00Z') / 1000),
      email: OWNER,
      email_verified: 'true',
    },
    shopName: () => 'Crumb & Co',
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
      saveImage: (folderId, name) => addDriveItem(env, { name, parentId: folderId, folder: false, trashed: false, linkShared: true }),
      fileUsable: (fileId) => {
        const item = env.files.get(fileId);
        return item !== undefined && !item.folder && !item.trashed;
      },
      createDoc: (folderId, name, html) =>
        addDriveItem(env, { name, parentId: folderId, folder: false, trashed: false, linkShared: false, content: html }),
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
    },
    mail: {
      remainingQuota: () => env.mailQuota,
      send: (email) => {
        env.mailbox.push(email);
        env.mailQuota -= 1;
      },
    },
    telegram: (botToken, method, params) => {
      if (botToken !== env.bot.token) throw new Error('Telegram answered 401: Unauthorized.');
      switch (method) {
        case 'getMe':
          return { id: 99, is_bot: true, first_name: 'Crumb alerts', username: env.bot.username };
        case 'getUpdates':
          return env.bot.updates;
        case 'sendMessage':
          env.bot.sent.push({ ...params });
          return { message_id: env.bot.sent.length };
      }
    },
    logError: () => undefined,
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
