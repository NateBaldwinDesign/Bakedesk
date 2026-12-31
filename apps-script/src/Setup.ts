/**
 * `setup` (plan Section 4): adds any missing tab, column and Settings row to the shop's Sheet.
 * Safe to run any number of times: it never clears, moves or changes what is already there.
 */
import type { SetupReport } from '../../src/logic/contracts';
import { defaultSettings, missingColumns, RETIRED_SETTINGS, SCHEMA_VERSION, TAB_NAMES, TABS } from '../../src/logic/schema';
import { SHEET_REPORT_TABS, sheetReportCells } from '../../src/logic/sheetReports';
import { sheetSafe } from './Auth';
import type { ShopEnv } from './Env';
import { mergeAllergens } from '../../src/logic/allergens';
import { updateRow } from './Table';
import { readDrops } from './Drops';
import { seedBlogCategories } from './Blog';
import { forgetInvoiceCopies } from './Invoice';
import { clearStorefrontCache } from './Settings';

/** The Sheet layout that first had auto allergens (ALLERGEN-01); older Sheets get them filled in once. */
const AUTO_ALLERGENS_VERSION = 11;
/** The Sheet version that made the pickup address private (DELIVERY-01). */
const PRIVATE_ADDRESS_VERSION = 25;

export function runSetup(env: ShopEnv, scriptVersion: string): SetupReport {
  return env.withLock(() => {
    const report: SetupReport = { createdTabs: [], addedColumns: [], addedSettings: [], removedSettings: [] };

    for (const tab of TAB_NAMES) {
      const existing = env.tabs.headers(tab);
      if (existing === null) {
        env.tabs.create(tab, TABS[tab]);
        report.createdTabs.push(tab);
        continue;
      }
      const missing = missingColumns(existing, TABS[tab]);
      if (missing.length > 0) {
        env.tabs.addColumns(tab, missing);
        report.addedColumns.push(...missing.map((column) => `${tab}: ${column}`));
      }
    }

    // Report tabs are only added when missing: the baker may change them, or delete one to get a fresh copy.
    const headers = { Orders: env.tabs.headers('Orders') ?? TABS.Orders, OrderItems: env.tabs.headers('OrderItems') ?? TABS.OrderItems, Payments: env.tabs.headers('Payments') ?? TABS.Payments };
    for (const tab of SHEET_REPORT_TABS) {
      if (env.tabs.headers(tab) !== null) continue;
      env.tabs.createReport(tab, sheetReportCells(tab, headers));
      report.createdTabs.push(tab);
    }

    const haveKeys = new Set(env.tabs.readRows('Settings').map((row) => (row.key ?? '').trim()));
    const newRows = defaultSettings({ businessName: '', timezone: env.timezone(), scriptVersion })
      .filter((setting) => !haveKeys.has(setting.key))
      .map((setting) => ({ key: setting.key, value: sheetSafe(setting.value), public: setting.public ? 'TRUE' : 'FALSE' }));
    if (newRows.length > 0) env.tabs.appendRows('Settings', newRows);
    report.addedSettings = newRows.map((row) => row.key);

    const version = Number(env.tabs.readRows('Settings').find((row) => (row.key ?? '').trim() === 'schema_version')?.value ?? 0);
    if (!(version >= AUTO_ALLERGENS_VERSION)) fillAllergens(env);
    report.removedSettings = migrateSettings(env);
    if (!(version >= PRIVATE_ADDRESS_VERSION)) {
      forgetInvoiceCopies(env);
      clearStorefrontCache(env);
    }
    fillDropSlugs(env);
    if (report.createdTabs.includes('BlogCategories')) seedBlogCategories(env);

    env.markSetupComplete();
    return report;
  });
}

/**
 * Brings an older Sheet's Settings up to SCHEMA_VERSION. Version 2 (D-069): ntfy gave way to Telegram, so its rows
 * went (the owner agreed). Version 7 (D-113): Telegram phone alerts were removed at the owner's request, so the bot's
 * rows go too. Returns the keys it took out.
 */
function migrateSettings(env: ShopEnv): string[] {
  const removed: string[] = [];
  const retired = new Set<string>(RETIRED_SETTINGS);
  const rows = env.tabs.readRows('Settings');
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const key = (rows[index]?.key ?? '').trim();
    if (!retired.has(key)) continue;
    env.tabs.deleteRow('Settings', index);
    removed.unshift(key);
  }
  const after = env.tabs.readRows('Settings');
  after.forEach((row, index) => {
    const key = (row.key ?? '').trim();
    if (key === 'schema_version' && Number(row.value) < SCHEMA_VERSION) env.tabs.updateCells('Settings', index, { value: String(SCHEMA_VERSION) });
    // The pickup address is the baker's home, so older Sheets stop marking it public (DELIVERY-01).
    if (key === 'default_pickup_address' && (row.public ?? '').trim().toUpperCase() !== 'FALSE') env.tabs.updateCells('Settings', index, { public: 'FALSE' });
  });
  return removed;
}

/** Saves a short name for each drop that has none yet (SITE-02), so older drops' page addresses stay put. */
function fillDropSlugs(env: ShopEnv): void {
  const blank = new Set(env.tabs.readRows('Drops').filter((row) => (row.slug ?? '').trim() === '').map((row) => (row.drop_id ?? '').trim()));
  if (blank.size === 0) return;
  for (const drop of readDrops(env, 'setup')) {
    if (blank.has(drop.dropId)) updateRow(env, 'Drops', 'drop_id', drop.dropId, { slug: drop.slug });
  }
}

/** One time: adds the allergens each good's recipe has to its Allergens text. Never takes anything out. */
function fillAllergens(env: ShopEnv): void {
  const names = new Map<string, string[]>();
  for (const row of env.tabs.readRows('RecipeIngredients')) {
    const goodId = (row.good_id ?? '').trim();
    names.set(goodId, [...(names.get(goodId) ?? []), row.ingredient ?? '']);
  }
  for (const row of env.tabs.readRows('Goods')) {
    const goodId = (row.good_id ?? '').trim();
    const ingredients = names.get(goodId);
    if (!goodId || !ingredients) continue;
    const allergens = mergeAllergens(row.allergens ?? '', ingredients, ingredients);
    if (allergens !== (row.allergens ?? '')) updateRow(env, 'Goods', 'good_id', goodId, { allergens });
  }
}

/** A plain-English summary for the Apps Script log. */
export function describeSetup(report: SetupReport): string {
  const parts = [
    report.createdTabs.length ? `Added tabs: ${report.createdTabs.join(', ')}.` : '',
    report.addedColumns.length ? `Added columns: ${report.addedColumns.join(', ')}.` : '',
    report.addedSettings.length ? `Added ${report.addedSettings.length} settings.` : '',
    report.removedSettings.length ? `Took out ${report.removedSettings.length} old settings.` : '',
  ].filter(Boolean);
  return parts.length ? `Setup done. ${parts.join(' ')}` : 'Setup done. Your Sheet already had everything, so nothing changed.';
}
