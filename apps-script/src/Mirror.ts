// Keeps Firestore's copy of the shop's tabs in step with the Sheet (FB-03, D-167). The Sheet stays the main
// copy; Firestore is a fast copy the site will read from. Pure code: Google.ts supplies the Sheet and Firestore.
import { TABS } from '../../src/logic/schema';
import type { ShopEnv } from './Env';
import { copyTabToFirestore, firestoreTabs, type DocStore, type PageLimits, PAGE_LIMITS } from './FirestoreTabs';

/** Every tab Firestore keeps a copy of. Sessions (private sign-in records) and Log never leave the Sheet. */
export const MIRRORED_TABS: readonly string[] = Object.keys(TABS).filter((tab) => tab !== 'Sessions' && tab !== 'Log');

const isMirrored = (tab: string) => MIRRORED_TABS.includes(tab);

/** Wraps `tabs` so every write to a copied tab adds its name to `changed`. */
export function recordChanges(tabs: ShopEnv['tabs'], changed: Set<string>): ShopEnv['tabs'] {
  const note = (tab: string) => {
    if (isMirrored(tab)) changed.add(tab);
  };
  return {
    headers: (tab) => tabs.headers(tab),
    readRows: (tab) => tabs.readRows(tab),
    create: (tab, headers) => {
      tabs.create(tab, headers);
      note(tab);
    },
    createReport: (tab, cells) => {
      tabs.createReport(tab, cells);
      note(tab);
    },
    addColumns: (tab, headers) => {
      tabs.addColumns(tab, headers);
      note(tab);
    },
    appendRows: (tab, rows) => {
      tabs.appendRows(tab, rows);
      note(tab);
    },
    updateCells: (tab, index, values) => {
      tabs.updateCells(tab, index, values);
      note(tab);
    },
    deleteRow: (tab, index) => {
      tabs.deleteRow(tab, index);
      note(tab);
    },
  };
}

/** The tabs still to copy: those saved as missed (comma-separated) plus those just changed, copied tabs only. */
export function pendingTabs(saved: string | null, changed: Iterable<string>): string[] {
  const names = new Set([...(saved ?? '').split(','), ...changed].map((tab) => tab.trim()));
  return MIRRORED_TABS.filter((tab) => names.has(tab));
}

export interface CopyReport {
  copied: string[];
  unchanged: string[];
  /** Tabs that aren't in the Sheet yet (setup hasn't added them). */
  missing: string[];
  /** Tabs whose Firestore copy didn't read back the same as the Sheet. Only filled when `check` is on. */
  mismatched: string[];
}

/** Copies the named tabs from the Sheet to Firestore, skipping unchanged ones; `check` reads each back to compare. */
export function copyTabs(
  sheet: ShopEnv['tabs'],
  store: DocStore,
  root: string,
  names: Iterable<string>,
  sha256Hex: (text: string) => string,
  { check = false, limits = PAGE_LIMITS }: { check?: boolean; limits?: PageLimits } = {},
): CopyReport {
  const report: CopyReport = { copied: [], unchanged: [], missing: [], mismatched: [] };
  const copy = firestoreTabs(store, root, limits);
  for (const tab of names) {
    if (!isMirrored(tab)) continue;
    const headers = sheet.headers(tab);
    if (!headers) {
      report.missing.push(tab);
      continue;
    }
    const records = sheet.readRows(tab);
    const rows = records.map((record) => headers.map((header) => record[header] ?? ''));
    const rewrote = copyTabToFirestore(store, root, { tab, headers, rows }, sha256Hex, limits);
    (rewrote ? report.copied : report.unchanged).push(tab);
    if (check && JSON.stringify(copy.readRows(tab)) !== JSON.stringify(records)) report.mismatched.push(tab);
  }
  return report;
}

/** The plain-English summary `copyToFirestore` writes to the script log. */
export function describeCopy(report: CopyReport): string {
  const list = (tabs: string[]) => (tabs.length ? tabs.join(', ') : 'none');
  const lines = [
    `Copied: ${list(report.copied)}`,
    `Already up to date: ${list(report.unchanged)}`,
  ];
  if (report.missing.length) lines.push(`Not in the Sheet yet (run setup): ${list(report.missing)}`);
  lines.push(report.mismatched.length ? `PROBLEM: these tabs read back differently: ${list(report.mismatched)}` : 'Check: every tab reads back the same as the Sheet.');
  return lines.join('\n');
}
