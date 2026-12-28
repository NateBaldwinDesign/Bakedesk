import { createHash } from 'node:crypto';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';
import { SCRIPT_VERSION } from '../apps-script/src/Main';
import { bundleShopScript, readGithubRepo, repoFromRemote } from './build-script';
import { recipeBatchFixture } from '../tests/fixtures/recipeImport';
import { TABS } from '../src/logic/schema';

/** Runs the bundle the way Apps Script does: one global scope with Google's services in it. */
function loadInFakeAppsScript(code: string, overrides: Record<string, unknown> = {}) {
  const properties: Record<string, string> = { shop_name: 'Crumb & Co' };
  const cached: Record<string, string> = {};
  const sandbox: Record<string, unknown> = {
    ContentService: {
      MimeType: { JSON: 'application/json' },
      createTextOutput: (content: string) => ({ content, setMimeType: function (this: object) { return this; } }),
    },
    PropertiesService: {
      getScriptProperties: () => ({
        getProperty: (key: string) => properties[key] ?? null,
        setProperty: (key: string, value: string) => { properties[key] = value; },
      }),
    },
    SpreadsheetApp: { getActiveSpreadsheet: () => null },
    CacheService: { getScriptCache: () => ({ put: (k: string, v: string) => { cached[k] = v; }, get: (k: string) => cached[k] ?? null }) },
    Utilities: {
      DigestAlgorithm: { SHA_256: 'sha256' },
      Charset: { UTF_8: 'utf8' },
      getUuid: () => crypto.randomUUID(),
      base64Decode: (value: string) => [...Buffer.from(value, 'base64')],
      newBlob: (data: number[], mimeType: string, name: string) => ({ data, mimeType, name }),
      formatDate: (date: Date) => date.toISOString().slice(0, 16).replace('T', ' '),
      computeDigest: (_algorithm: unknown, value: string) => [...createHash('sha256').update(value, 'utf8').digest()].map((b) => (b > 127 ? b - 256 : b)),
    },
    Logger: { log: () => undefined },
    console: { error: () => undefined },
    ...overrides,
  };
  runInNewContext(code, sandbox);
  return sandbox as {
    doGet: (e: unknown) => { content: string };
    doPost: (e: unknown) => { content: string };
    checkTheme: () => string;
    showProblems: () => string;
    setup: () => string;
    importRecipeBatch: (payload: unknown) => unknown;
  };
}

describe('build:script', () => {
  it('adds a second photo through the bundled Google adapter without browser URL APIs', async () => {
    const token = 'synthetic-photo-session';
    const now = new Date();
    const coverId = 'c'.repeat(24);
    const addedId = 'a'.repeat(24);
    const folderId = 'f'.repeat(24);
    const tabs = new Map<string, unknown[][]>(Object.entries(TABS).map(([name, headers]) => [name, [[...headers]]]));
    const seed = (tab: string, record: Record<string, string>) => {
      const cells = tabs.get(tab)!;
      cells.push((cells[0] as string[]).map((header) => record[header] ?? ''));
    };
    seed('Sessions', {
      token_hash: createHash('sha256').update(token).digest('hex'),
      device_label: 'Test device', created_at: now.toISOString(), last_used_at: now.toISOString(),
      expires_at: new Date(now.getTime() + 60_000).toISOString(),
    });
    seed('Goods', {
      good_id: 'g1', name: 'Cookies', price: '3', photos_folder_id: folderId,
      image_file_id: coverId, image_url: `https://drive.google.com/thumbnail?id=${coverId}&sz=w1000`,
    });
    const sheet = (name: string) => {
      const cells = tabs.get(name)!;
      return {
        getLastRow: () => cells.length,
        getLastColumn: () => cells[0]!.length,
        getRange: (row: number, column: number, rows: number, columns: number) => ({
          getValues: () => cells.slice(row - 1, row - 1 + rows).map((values) => values.slice(column - 1, column - 1 + columns)),
          setNumberFormat() { return this; },
          setValues(values: unknown[][]) {
            values.forEach((valuesRow, r) => valuesRow.forEach((value, c) => { cells[row - 1 + r]![column - 1 + c] = value; }));
            return this;
          },
        }),
      };
    };
    const script = loadInFakeAppsScript(await bundleShopScript(), {
      SpreadsheetApp: { getActiveSpreadsheet: () => ({
        getSheetByName: (name: string) => tabs.has(name) ? sheet(name) : null,
        getSpreadsheetTimeZone: () => 'America/Denver',
      }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
      CacheService: { getScriptCache: () => ({ get: () => null, remove: () => undefined }) },
      Drive: {
        Files: {
          get: () => ({ mimeType: 'application/vnd.google-apps.folder', trashed: false }),
          create: () => ({ id: addedId }),
        },
        Permissions: { create: () => undefined },
      },
    });
    const reply = JSON.parse(script.doPost({ postData: { contents: JSON.stringify({
      action: 'goods.addImage', token, payload: { goodId: 'g1', image: '/9j/AAAA' },
    }) } }).content);
    expect(reply.error).toBeUndefined();
    expect(reply).toMatchObject({
      ok: true, data: { goods: [{
        imageFileId: coverId,
        images: [
          { fileId: coverId, url: `https://drive.google.com/thumbnail?id=${coverId}&sz=w1000` },
          { fileId: addedId, url: `https://drive.google.com/thumbnail?id=${addedId}&sz=w1000` },
        ],
      }] },
    });
  });

  it('knows the site repository from the git remote, so a copy built on a computer can start blog updates', async () => {
    expect(repoFromRemote('https://github.com/NateBaldwinDesign/Bakedesk.git\n')).toBe('NateBaldwinDesign/Bakedesk');
    expect(repoFromRemote('git@github.com:NateBaldwinDesign/Bakedesk.git')).toBe('NateBaldwinDesign/Bakedesk');
    expect(repoFromRemote('https://github.com/owner/repo')).toBe('owner/repo');
    expect(repoFromRemote('https://gitlab.com/owner/repo.git')).toBe('');
    expect(readGithubRepo()).toMatch(/^[^/]+\/[^/]+$/);
    expect(await bundleShopScript('', 'owner/repo')).toContain('githubRepoName("owner/repo")');
  });

  it('exports the editor importer without making it an HTTP action', async () => {
    const code = await bundleShopScript();
    expect(code).toMatch(/^function importRecipeBatch\(e\)/m);
    const sheet = {
      getId: () => 'synthetic-sheet',
      getSheetByName: (name: string) => {
        const headers = Object.entries(TABS).find(([key]) => key === name)?.[1];
        if (!headers) return null;
        return { getLastColumn: () => headers.length, getLastRow: () => 1, getRange: () => ({ getValues: () => [[...headers]] }) };
      },
    };
    const script = loadInFakeAppsScript(code, {
      SpreadsheetApp: { getActiveSpreadsheet: () => sheet },
      PropertiesService: { getScriptProperties: () => ({ getProperty: (key: string) => key === 'setup_complete' ? 'true' : null }) },
    });
    expect(() => script.importRecipeBatch({})).toThrow(/mode/);
    expect(script.importRecipeBatch({ mode: 'preview', batch: recipeBatchFixture() })).toMatchObject({
      ok: true, mode: 'preview', sheetId: 'synthetic-sheet', results: [{ key: 'test-cookie', name: 'Test cookie' }],
    });
    expect(script.importRecipeBatch({
      mode: 'preview', expectedSheetId: 'synthetic-sheet', batch: recipeBatchFixture(),
    })).toMatchObject({ ok: true, sheetId: 'synthetic-sheet' });
    expect(() => script.importRecipeBatch({
      mode: 'preview', expectedSheetId: 'other-sheet', batch: recipeBatchFixture(),
    })).toThrow(/destination/i);
    expect(() => script.importRecipeBatch({
      mode: 'recover-preview', expectedSheetId: 'synthetic-sheet', batch: recipeBatchFixture(),
      records: [{ key: 'test-cookie', goodId: 'existing-good', docId: '' }],
    })).toThrow(/whole original batch/);
    const reply = JSON.parse(script.doPost({ postData: { contents: '{"action":"importRecipeBatch"}' } }).content);
    expect(reply.ok).toBe(false);
    expect(JSON.parse(script.doPost({ postData: { contents: '{"action":"recipes.recover"}' } }).content).ok).toBe(false);
  });

  it('bundles a script whose top-level doPost and doGet answer ping', async () => {
    const code = await bundleShopScript('1234567890-abc123.apps.googleusercontent.com');
    expect(code).toContain('"1234567890-abc123.apps.googleusercontent.com"');
    expect(code).toMatch(/^function doGet\(e\)/m);
    expect(code).toMatch(/^function doPost\(e\)/m);
    expect(code).toMatch(/^function authorize\(e\)/m);

    const script = loadInFakeAppsScript(code);
    const posted = JSON.parse(script.doPost({ postData: { contents: '{"action":"ping"}', type: 'text/plain' } }).content);
    expect(posted).toMatchObject({ ok: true, data: { shopName: 'Your shop', scriptVersion: SCRIPT_VERSION } });

    const got = JSON.parse(script.doGet({ parameter: { action: 'ping' } }).content);
    expect(got).toMatchObject({ ok: true });
  });

  it('builds the same default theme inside the bundle as in Node (spike P0-S7)', async () => {
    const script = loadInFakeAppsScript(await bundleShopScript());
    expect(script.checkTheme()).toContain('Same colors as on your computer: yes');
  });

  it('answers instead of crashing when doGet or doPost is run by hand in the editor', async () => {
    const script = loadInFakeAppsScript(await bundleShopScript());
    expect(JSON.parse(script.doGet(undefined).content)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
    expect(JSON.parse(script.doPost(undefined).content)).toMatchObject({ ok: false, error: { code: 'BAD_REQUEST' } });
  });

  it('saves unexpected problems so the owner can read them with showProblems', async () => {
    const broken = { getActiveSpreadsheet: () => { throw new Error('Sheet unavailable'); } };
    const script = loadInFakeAppsScript(await bundleShopScript(), { SpreadsheetApp: broken });
    expect(script.showProblems()).toBe('No problems saved.');

    const reply = JSON.parse(
      script.doPost({ postData: { contents: '{"action":"auth.logout","token":"abc"}', type: 'text/plain' } }).content,
    );
    const reference = /reference ([A-Z0-9]{6})/.exec(reply.error.message)?.[1];
    expect(reference).toBeDefined();
    expect(script.showProblems()).toMatch(new RegExp(`${reference} auth.logout: .*Sheet unavailable`));
  });

  it('falls back to the script cache when script properties cannot be written', async () => {
    const script = loadInFakeAppsScript(await bundleShopScript(), {
      SpreadsheetApp: { getActiveSpreadsheet: () => { throw new Error('Sheet unavailable'); } },
      PropertiesService: {
        getScriptProperties: () => ({
          getProperty: () => null,
          setProperty: () => { throw new Error('No permission to save'); },
        }),
      },
    });
    script.doPost({ postData: { contents: '{"action":"auth.logout","token":"abc"}', type: 'text/plain' } });
    const report = script.showProblems();
    expect(report).toContain('Sheet unavailable');
    expect(report).toContain('script properties failed: Error: No permission to save');
  });

  it('signs the owner in twice, writing the Sessions tab with real Sheet methods only', async () => {
    const CLIENT_ID = '1234567890-abc123.apps.googleusercontent.com';
    const cells: unknown[][] = [];
    // Only methods that exist on Google's Range, so a misspelled one fails here instead of in Apps Script.
    const range = (row: number, rows: number) => ({
      getValues: () => cells.slice(row - 1, row - 1 + rows),
      setValues(values: unknown[][]) { values.forEach((v, i) => { cells[row - 1 + i] = v; }); return this; },
      setNumberFormat() { return this; },
      clearContent() { cells.splice(row - 1, rows); return this; },
    });
    const sheet = { getLastRow: () => cells.length, getRange: (row: number, _c: number, rows: number) => range(row, rows) };
    const book = { getName: () => 'Crumb & Co', getSheetByName: (name: string) => (name === 'Sessions' ? sheet : null), insertSheet: () => sheet };
    const script = loadInFakeAppsScript(await bundleShopScript(CLIENT_ID), {
      SpreadsheetApp: { getActiveSpreadsheet: () => book },
      Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
      UrlFetchApp: {
        fetch: () => ({
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            aud: CLIENT_ID, iss: 'https://accounts.google.com', exp: String(Date.now() / 1000 + 600),
            email: 'owner@example.com', email_verified: 'true',
          }),
        }),
      },
    });
    const login = { action: 'auth.login', payload: { idToken: 'x'.repeat(40), deviceLabel: 'iPhone' } };
    const post = () => JSON.parse(script.doPost({ postData: { contents: JSON.stringify(login), type: 'text/plain' } }).content);

    expect(post()).toMatchObject({ ok: true });
    expect(post()).toMatchObject({ ok: true });
    expect(cells).toHaveLength(3);
  });

  it('sets up a fresh Sheet with real Sheet methods only, and changes nothing the second time', async () => {
    // A fake spreadsheet whose sheets and ranges have only methods Google's really have.
    const tabs = new Map<string, unknown[][]>();
    const frozen = new Map<string, number>();
    const makeSheet = (name: string) => {
      const cells = tabs.get(name) ?? [];
      tabs.set(name, cells);
      return {
        getLastRow: () => cells.length,
        getLastColumn: () => Math.max(0, ...cells.map((row) => row.length)),
        setFrozenRows: (rows: number) => void frozen.set(name, rows),
        getRange: (row: number, column: number, rows: number, columns: number) => ({
          getValues: () => cells.slice(row - 1, row - 1 + rows).map((r) => r.slice(column - 1, column - 1 + columns)),
          setValues(values: unknown[][]) {
            values.forEach((v, i) => {
              const target = (cells[row - 1 + i] ??= []);
              v.forEach((cell, j) => { target[column - 1 + j] = cell; });
            });
            return this;
          },
          setNumberFormat() { return this; },
        }),
      };
    };
    const book = {
      getName: () => 'Crumb & Co',
      getSpreadsheetTimeZone: () => 'America/Denver',
      getSheetByName: (name: string) => (tabs.has(name) ? makeSheet(name) : null),
      insertSheet: (name: string) => makeSheet(name),
    };
    const triggers: { handler: string; day: string; hour: number }[] = [];
    const ScriptApp = {
      WeekDay: { SUNDAY: 'SUNDAY' },
      getProjectTriggers: () => triggers.map((t) => ({ getHandlerFunction: () => t.handler })),
      newTrigger: (handler: string) => {
        const trigger = { handler, day: '', hour: -1 };
        const builder = {
          timeBased: () => builder,
          onWeekDay: (day: string) => { trigger.day = day; return builder; },
          everyDays: (days: number) => { trigger.day = `every ${days}`; return builder; },
          atHour: (hour: number) => { trigger.hour = hour; return builder; },
          inTimezone: () => builder,
          create: () => { triggers.push(trigger); },
        };
        return builder;
      },
    };
    const CLIENT_ID = '1234567890-abc123.apps.googleusercontent.com';
    const script = loadInFakeAppsScript(await bundleShopScript(CLIENT_ID), {
      ScriptApp,
      SpreadsheetApp: { getActiveSpreadsheet: () => book },
      LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => undefined }) },
      Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
      UrlFetchApp: {
        fetch: () => ({
          getResponseCode: () => 200,
          getContentText: () => JSON.stringify({
            aud: CLIENT_ID, iss: 'https://accounts.google.com', exp: String(Date.now() / 1000 + 600),
            email: 'owner@example.com', email_verified: 'true',
          }),
        }),
      },
    });
    const post = (body: object) => JSON.parse(script.doPost({ postData: { contents: JSON.stringify(body), type: 'text/plain' } }).content);

    expect(script.setup()).toContain('Added tabs: Settings, Categories, Tags, Goods');
    expect(tabs.get('Goods')?.[0]?.[0]).toBe('good_id');
    expect(frozen.get('Goods')).toBe(1);
    expect(tabs.get('Settings')).toContainEqual(['accent_color', '#A4462A', 'TRUE']);
    expect(tabs.get('Settings')).toContainEqual(['timezone', 'America/Denver', 'TRUE']);
    // A hand-edited Sheet holds real dates and booleans, not just text.
    tabs.get('Settings')?.push(['opening_day', new Date('2026-12-01T00:00:00Z'), true]);
    const before = JSON.stringify([...tabs]);
    expect(script.setup()).toBe('Setup done. Your Sheet already had everything, so nothing changed. Weekly backups are on (Sunday nights). Customer reminders go out daily at 8 am, and orders whose date has passed are marked Complete.');
    expect(JSON.stringify([...tabs])).toBe(before);
    expect(triggers).toEqual([
      { handler: 'weeklyBackup', day: 'SUNDAY', hour: 21 },
      { handler: 'dailyReminders', day: 'every 1', hour: 8 },
    ]);
    expect(JSON.parse(script.doGet({ parameter: { action: 'ping' } }).content)).toMatchObject({ data: { setupComplete: true } });

    // settings.get reads the real Settings cells and builds the theme with Chromagentic inside the bundle.
    const { data: session } = post({ action: 'auth.login', payload: { idToken: 'x'.repeat(40), deviceLabel: 'iPhone' } });
    const settings = post({ action: 'settings.get', token: session.token });
    expect(settings).toMatchObject({ ok: true, data: { accentColor: '#A4462A', accentInvalid: false, settings: { opening_day: '2026-12-01' } } });
    expect(settings.data.theme.palettes.accentLight).toHaveLength(10);
  });
});
