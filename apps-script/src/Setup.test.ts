import { describe, expect, it } from 'vitest';
import { sessionDataSchema, setupReportSchema, type ApiResponse } from '../../src/logic/contracts';
import { SCHEMA_VERSION, TAB_NAMES, TABS } from '../../src/logic/schema';
import { SHEET_REPORT_TABS, sheetReportCells } from '../../src/logic/sheetReports';
import { handleRequest } from './Main';
import { describeSetup, runSetup } from './Setup';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { makeTestEnv, type TestEnv } from './testEnv';

const call = (env: TestEnv, action: string, token?: string): ApiResponse =>
  handleRequest(JSON.stringify({ action, token }), env);

const settingsByKey = (env: TestEnv) =>
  new Map(env.tabs.readRows('Settings').map((row) => [row.key, row]));

describe('runSetup', () => {
  it.each(['Messages', 'Reviews'] as const)('adds the archive column to %s without rewriting existing records or extra columns', (tab) => {
    const env = makeTestEnv();
    runSetup(env, '0.92.1');
    const headers: string[] = [...TABS[tab]].filter((header) => header !== 'archived').reverse();
    headers.push('my notes');
    const cells = headers.map((header) => header.endsWith('_id') ? 'existing' : 'keep');
    env.sheet.set(tab, { headers: [...headers], rows: [[...cells]] });
    expect(runSetup(env, '0.93.0').addedColumns).toContain(`${tab}: archived`);
    expect(env.sheet.get(tab)).toEqual({ headers: [...headers, 'archived'], rows: [[...cells, '']] });
    const before = JSON.stringify([...env.sheet]);
    runSetup(env, '0.93.0');
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it('adds the ordered photo column without rewriting cover photos or existing column order', () => {
    const env = makeTestEnv();
    runSetup(env, '0.91.2');
    const headers: string[] = [...TABS.Goods].filter((header) => header !== 'images_json').reverse();
    headers.push('my notes');
    const cells = headers.map((header) => header === 'good_id' ? 'g1' : header === 'image_url' ? 'https://example.com/cover.jpg' : 'keep');
    env.sheet.set('Goods', { headers: [...headers], rows: [[...cells]] });
    expect(runSetup(env, '0.92.0').addedColumns).toContain('Goods: images_json');
    expect(env.sheet.get('Goods')).toEqual({ headers: [...headers, 'images_json'], rows: [[...cells, '']] });
    const before = JSON.stringify([...env.sheet]);
    runSetup(env, '0.92.0');
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });
  it('adds every tab with its headers and the default Settings, then marks the shop set up', () => {
    const env = makeTestEnv();
    const report = runSetup(env, '0.3.0');
    expect(report.createdTabs).toEqual([...TAB_NAMES, ...SHEET_REPORT_TABS]);
    for (const tab of TAB_NAMES) expect(env.sheet.get(tab)?.headers).toEqual(TABS[tab]);
    const settings = settingsByKey(env);
    expect(settings.get('accent_color')).toEqual({ key: 'accent_color', value: '#A4462A', public: 'TRUE' });
    expect(settings.get('business_name')?.value).toBe('');
    expect(settings.get('timezone')?.value).toBe('America/Denver');
    expect(settings.get('order_counter')?.public).toBe('FALSE');
    expect(env.setupComplete()).toBe(true);
  });

  it('saves a page address for older drops without one, keeping saved ones (SITE-02)', () => {
    const env = makeTestEnv();
    runSetup(env, '0.107.1');
    env.tabs.appendRows('Drops', [
      { drop_id: 'drop_a', name: 'Holiday Drop', pickup_date: '2026-12-19', opens_on: '2026-12-01', closes_on: '2026-12-15', goods_json: '[]', slug: '' },
      { drop_id: 'drop_b', name: 'Fall pies', pickup_date: '2026-10-01', opens_on: '2026-09-01', closes_on: '2026-09-30', goods_json: '[]', slug: 'pies' },
    ]);
    runSetup(env, '0.108.0');
    expect(env.tabs.readRows('Drops').map((row) => row.slug)).toEqual(['holiday-drop-2026', 'pies']);
  });

  it('makes an older Sheet’s pickup address private and removes old order page copies once (DELIVERY-01)', () => {
    const env = makeTestEnv();
    runSetup(env, '0.129.0');
    const at = (key: string) => env.tabs.readRows('Settings').findIndex((row) => row.key === key);
    env.tabs.updateCells('Settings', at('default_pickup_address'), { value: '1 Main St', public: 'TRUE' });
    env.tabs.updateCells('Settings', at('schema_version'), { value: '24' });
    const token = 'Abc123'.repeat(5);
    env.tabs.appendRows('Orders', [{ order_id: 'o1', invoice_token: token }]);
    const deleted: string[] = [];
    env.firestore = () => ({ commit: (writes: { kind: string; path: string }[]) => writes.forEach((write) => write.kind === 'delete' && deleted.push(write.path)) }) as never;
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
    runSetup(env, '0.130.0');
    expect(settingsByKey(env).get('default_pickup_address')).toMatchObject({ value: '1 Main St', public: 'FALSE' });
    expect(deleted.filter((path) => path.includes(token))).toHaveLength(1);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    const before = JSON.stringify([...env.sheet]);
    runSetup(env, '0.130.0');
    expect(JSON.stringify([...env.sheet])).toBe(before);
    expect(deleted.filter((path) => path.includes(token))).toHaveLength(1);
  });

  it('changes nothing the second time', () => {
    const env = makeTestEnv();
    runSetup(env, '0.3.0');
    const before = JSON.stringify([...env.sheet]);
    expect(runSetup(env, '0.3.0')).toEqual({ createdTabs: [], addedColumns: [], addedSettings: [], removedSettings: [] });
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it('adds customer notes without rewriting existing goods or rearranging their columns', () => {
    const env = makeTestEnv();
    runSetup(env, '0.89.0');
    const headers: string[] = [...TABS.Goods].filter((header) => header !== 'allow_customer_notes').reverse();
    headers.push('my notes');
    const cells = headers.map((header) => header === 'good_id' ? 'g1' : header === 'name' ? 'Cookies' : header === 'my notes' ? 'Keep me' : '');
    env.sheet.set('Goods', { headers: [...headers], rows: [[...cells]] });
    expect(runSetup(env, '0.90.0').addedColumns).toContain('Goods: allow_customer_notes');
    expect(env.sheet.get('Goods')).toEqual({ headers: [...headers, 'allow_customer_notes'], rows: [[...cells, '']] });
    const before = JSON.stringify([...env.sheet]);
    runSetup(env, '0.90.0');
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it('adds gallery captions without changing existing photos, extra columns or column order', () => {
    const env = makeTestEnv();
    runSetup(env, '0.73.0');
    const headers = ['sort', 'good_id', 'gallery_id', 'image_file_id', 'created_at', 'updated_at', 'my notes'];
    const cells = ['1', 'g1', 'gal1', 'photo1', 'before', 'before', 'keep'];
    env.sheet.set('Gallery', { headers: [...headers], rows: [[...cells]] });
    const report = runSetup(env, '0.75.0');
    expect(report.addedColumns).toContain('Gallery: caption');
    expect(env.sheet.get('Gallery')?.headers).toEqual([...headers, 'caption']);
    expect(env.sheet.get('Gallery')?.rows[0]).toEqual([...cells, '']);
    const before = JSON.stringify([...env.sheet]);
    runSetup(env, '0.75.0');
    expect(JSON.stringify([...env.sheet])).toBe(before);
  });

  it("keeps the baker's values, column order and extra columns, adding only what is missing", () => {
    const env = makeTestEnv();
    env.sheet.set('Settings', { headers: ['public', 'key', 'value', 'my notes'], rows: [['FALSE', 'accent_color', '#123456', 'mine']] });
    env.sheet.set('Faq', { headers: ['answer', 'question'], rows: [['Yes', 'Do you deliver?']] });
    env.sheet.set('Sessions', { headers: [...TABS.Sessions], rows: [['hash', 'iPhone', 'a', 'b', 'c']] });

    const report = runSetup(env, '0.3.0');

    expect(report.createdTabs).not.toContain('Faq');
    expect(report.addedColumns).toEqual(['Faq: faq_id', 'Faq: sort', 'Faq: active', 'Faq: created_at', 'Faq: updated_at']);
    expect(report.addedSettings).not.toContain('accent_color');
    expect(env.sheet.get('Settings')?.rows[0]).toEqual(['FALSE', 'accent_color', '#123456', 'mine']);
    expect(env.sheet.get('Faq')?.rows[0]).toEqual(['Yes', 'Do you deliver?', '', '', '', '', '']);
    expect(env.sheet.get('Sessions')?.rows).toEqual([['hash', 'iPhone', 'a', 'b', 'c']]);
  });

  it('adds the report tabs with their formulas, and leaves an existing one alone', () => {
    const env = makeTestEnv();
    env.sheet.set('Report: Bake List', { headers: ['My own version'], rows: [] });
    const report = runSetup(env, '0.3.0');
    expect(report.createdTabs).toContain('Report: Open Orders');
    expect(report.createdTabs).not.toContain('Report: Bake List');
    const [first, ...rest] = sheetReportCells('Report: Open Orders', { Orders: TABS.Orders, OrderItems: TABS.OrderItems, Payments: TABS.Payments });
    expect(env.sheet.get('Report: Open Orders')).toEqual({ headers: first, rows: rest });
    expect(env.sheet.get('Report: Bake List')).toEqual({ headers: ['My own version'], rows: [] });
  });

  it('takes out the old ntfy and Telegram rows and marks the Sheet as the new version (D-069, D-113)', () => {
    const env = makeTestEnv();
    runSetup(env, '0.3.0');
    const rows = env.sheet.get('Settings')?.rows ?? [];
    const keyAt = env.sheet.get('Settings')?.headers.indexOf('key') ?? 0;
    const valueAt = env.sheet.get('Settings')?.headers.indexOf('value') ?? 1;
    const set = (key: string, value: string) => {
      const row = rows.find((cells) => cells[keyAt] === key);
      if (row) row[valueAt] = value;
      else rows.push(Object.assign(['', '', ''], { [keyAt]: key, [valueAt]: value }));
    };
    set('ntfy_topic', 'bakedesk-abc');
    set('ntfy_token', 'tk_secret');
    set('push_provider', 'telegram');
    set('telegram_token', '123456789:AAHsecret');
    set('telegram_chat_id', '7001');
    set('schema_version', '1');

    const report = runSetup(env, '0.3.0');

    expect(report.removedSettings).toEqual(['ntfy_topic', 'ntfy_token', 'push_provider', 'telegram_token', 'telegram_chat_id']);
    const settings = settingsByKey(env);
    expect(settings.has('ntfy_topic')).toBe(false);
    expect(settings.has('ntfy_token')).toBe(false);
    expect(settings.has('push_provider')).toBe(false);
    expect(settings.has('telegram_token')).toBe(false);
    expect(settings.get('schema_version')?.value).toBe(String(SCHEMA_VERSION));
    expect(describeSetup(report)).toContain('Took out 5 old settings.');
  });

  it('fills in allergens once for goods that already have recipes, only adding (ALLERGEN-01)', () => {
    const env = makeTestEnv();
    runSetup(env, '0.3.0');
    env.tabs.appendRows('Goods', [
      { good_id: 'good_a', name: 'Cookies', allergens: 'Soy' },
      { good_id: 'good_b', name: 'Bread', allergens: '' },
    ]);
    env.tabs.appendRows('RecipeIngredients', [
      { good_id: 'good_a', line_no: '1', ingredient: 'Butter' },
      { good_id: 'good_a', line_no: '2', ingredient: 'Pecans' },
    ]);
    const versionAt = env.tabs.readRows('Settings').findIndex((row) => row.key === 'schema_version');
    env.tabs.updateCells('Settings', versionAt, { value: '10' });

    runSetup(env, '0.3.0');
    const allergens = () => env.tabs.readRows('Goods').map((row) => row.allergens);
    expect(allergens()).toEqual(['Soy, Milk, Tree nuts (pecans)', '']);

    env.tabs.updateCells('Goods', 0, { allergens: '' });
    runSetup(env, '0.3.0');
    expect(allergens()).toEqual(['', '']);
  });

  it('describes what it did in plain words', () => {
    expect(describeSetup({ createdTabs: ['Goods'], addedColumns: [], addedSettings: ['tagline'], removedSettings: [] })).toBe(
      'Setup done. Added tabs: Goods. Added 1 settings.',
    );
    expect(describeSetup({ createdTabs: [], addedColumns: [], addedSettings: [], removedSettings: [] })).toContain('nothing changed');
  });
});

describe('setup.run', () => {
  it('needs the owner to be signed in', () => {
    const env = makeTestEnv();
    expect(call(env, 'setup.run')).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
    expect(env.sheet.size).toBe(0);
  });

  it('sets up the Sheet for a signed-in owner and reports what it added', () => {
    const env = makeTestEnv();
    const login = handleRequest(JSON.stringify({ action: 'auth.login', payload: { idToken: 'header.payload.signature-from-google' } }), env);
    const { token } = sessionDataSchema.parse(login.ok && login.data);
    const reply = call(env, 'setup.run', token);
    expect(reply.ok).toBe(true);
    expect(setupReportSchema.parse(reply.ok && reply.data).createdTabs).toContain('Goods');
    expect(call(env, 'ping')).toMatchObject({ data: { setupComplete: true } });
  });
});
