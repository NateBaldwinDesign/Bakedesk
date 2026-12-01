/**
 * `setup` (plan Section 4): adds any missing tab, column and Settings row to the shop's Sheet.
 * Safe to run any number of times: it never clears, moves or changes what is already there.
 */
import type { SetupReport } from '../../src/logic/contracts';
import { defaultSettings, missingColumns, TAB_NAMES, TABS } from '../../src/logic/schema';
import { SHEET_REPORT_TABS, sheetReportCells } from '../../src/logic/sheetReports';
import { sheetSafe } from './Auth';
import type { ShopEnv } from './Env';

export function runSetup(env: ShopEnv, scriptVersion: string): SetupReport {
  return env.withLock(() => {
    const report: SetupReport = { createdTabs: [], addedColumns: [], addedSettings: [] };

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

    env.markSetupComplete();
    return report;
  });
}

/** A plain-English summary for the Apps Script log. */
export function describeSetup(report: SetupReport): string {
  const parts = [
    report.createdTabs.length ? `Added tabs: ${report.createdTabs.join(', ')}.` : '',
    report.addedColumns.length ? `Added columns: ${report.addedColumns.join(', ')}.` : '',
    report.addedSettings.length ? `Added ${report.addedSettings.length} settings.` : '',
  ].filter(Boolean);
  return parts.length ? `Setup done. ${parts.join(' ')}` : 'Setup done. Your Sheet already had everything, so nothing changed.';
}
