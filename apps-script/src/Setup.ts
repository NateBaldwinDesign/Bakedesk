/**
 * `setup` (plan Section 4): adds any missing tab, column and Settings row to the shop's Sheet.
 * Safe to run any number of times: it never clears, moves or changes what is already there.
 */
import type { SetupReport } from '../../src/logic/contracts';
import { defaultSettings, missingColumns, RETIRED_SETTINGS, SCHEMA_VERSION, TAB_NAMES, TABS } from '../../src/logic/schema';
import { SHEET_REPORT_TABS, sheetReportCells } from '../../src/logic/sheetReports';
import { sheetSafe } from './Auth';
import type { ShopEnv } from './Env';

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
    const headers = { Orders: env.tabs.headers('Orders') ?? TABS.Orders, OrderItems: env.tabs.headers('OrderItems') ?? TABS.OrderItems };
    for (const tab of SHEET_REPORT_TABS) {
      if (env.tabs.headers(tab) !== null) continue;
      env.tabs.createReport(tab, sheetReportCells(tab, headers));
      report.createdTabs.push(tab);
    }

    const haveKeys = new Set(env.tabs.readRows('Settings').map((row) => (row.key ?? '').trim()));
    const newRows = defaultSettings({ businessName: env.shopName(), timezone: env.timezone(), scriptVersion })
      .filter((setting) => !haveKeys.has(setting.key))
      .map((setting) => ({ key: setting.key, value: sheetSafe(setting.value), public: setting.public ? 'TRUE' : 'FALSE' }));
    if (newRows.length > 0) env.tabs.appendRows('Settings', newRows);
    report.addedSettings = newRows.map((row) => row.key);

    report.removedSettings = migrateSettings(env);

    env.markSetupComplete();
    return report;
  });
}

/**
 * Brings an older Sheet's Settings up to SCHEMA_VERSION. Version 2 (D-069): ntfy gave way to Telegram, so its rows
 * go (the owner agreed) and an "ntfy" phone alert choice becomes "none". Returns the keys it took out.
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
    if (key === 'push_provider' && (row.value ?? '').trim() === 'ntfy') env.tabs.updateCells('Settings', index, { value: 'none' });
    if (key === 'schema_version' && Number(row.value) < SCHEMA_VERSION) env.tabs.updateCells('Settings', index, { value: String(SCHEMA_VERSION) });
  });
  return removed;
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
