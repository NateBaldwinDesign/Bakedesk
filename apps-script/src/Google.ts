/**
 * The only file that touches Google services (plan Section 0A, import boundaries).
 * esbuild bundles this as the script's entry; tools/build-script.ts adds the top-level
 * `doGet` and `doPost` functions Apps Script looks for.
 */
import { handleGet, handleRequest, SCRIPT_VERSION, ShopError, type ShopEnv } from './Main';
import type { SessionRecord } from './Auth';
import type { ApiResponse } from '../../src/logic/contracts';
import { buildShopTheme, DEFAULT_ACCENT } from '../../src/logic/theme';
import { TABS } from '../../src/logic/schema';
import { cellText } from '../../src/logic/sheetCells';
import { describeSetup, runSetup } from './Setup';
import { runBackup } from './Backups';
import { runAutoComplete, runReminders } from './Reminders';
import { syncCalendarQuietly } from './Calendar';
import { routeKey } from '../../src/logic/route';
import { lookupUrl, readLookup } from '../../src/logic/addressLookup';
import { deployDispatchUrl, GITHUB_KEY, GITHUB_KEY_PROPERTY, githubRepoName } from '../../src/logic/siteDeploy';
import { importRecipeBatch as runRecipeImport } from './RecipeImport';
import { firestoreCheckReport, planPublish, type FirestoreAnswer } from './PublishedMenu';
import { firestoreDatabase, isFirebaseProjectId, publishedMenuUrl, SHOP_DATA_PATH } from '../../src/logic/publishedMenu';
import { restChangedSince, restDocStore, type ChangedSince, type RestSend } from './FirestoreRest';
import { changesDocPath, type DocStore } from './FirestoreTabs';
import { installRules, rulesFailureMessage } from './FirestoreRules';
import { tidyDevices } from './Devices';
import { adoptOldFiles as copyOldFiles, describeAdopt } from './AdoptFiles';
import { copyRecipesFromDocs as copyRecipesIn, describeCopyRecipes } from './Recipes';
import { checkShopFiles, describeFileCheck } from './FileCheck';
import { copyTabs, describeCopy, MIRRORED_TABS, pendingTabs, recordChanges } from './Mirror';
import { needsRecordSync, syncOrderRecords } from './OrderRecords';
import { differingTabs, forgetState, RECORD_TABS, recordTabRows, recordTabs, tabRowsHash, withRecordLock, type RecordTabs, type TabRows } from './RecordTabs';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { copiedVersions, differingMainTabs, FIRESTORE_MAIN_TABS, shopTabs, staleSheetTabs, type ShopTabs, type WholeTab } from './ShopTabs';
import { sheetSafe } from './Auth';
import { getStorefront } from './Storefront';
import { publishDuePosts } from './Blog';

const SESSION_COLUMNS = TABS.Sessions;

function shopBook(): GoogleAppsScript.Spreadsheet {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book) {
    throw new ShopError('SERVER', 'The shop script must be opened from its Google Sheet (Extensions, then Apps Script).');
  }
  return book;
}

function sessionsSheet(): GoogleAppsScript.Sheet {
  const book = shopBook();
  const sheet = book.getSheetByName('Sessions') ?? book.insertSheet('Sessions');
  if (sheet.getLastRow() === 0) sheet.getRange(1, 1, 1, SESSION_COLUMNS.length).setValues([[...SESSION_COLUMNS]]);
  return sheet;
}

function existingTab(tab: string): GoogleAppsScript.Sheet {
  const sheet = shopBook().getSheetByName(tab);
  if (!sheet) throw new ShopError('SERVER', `The ${tab} tab is missing from the shop's Sheet. Run setup again.`);
  return sheet;
}

const headerRow = (sheet: GoogleAppsScript.Sheet): string[] => {
  const width = sheet.getLastColumn();
  return width === 0 ? [] : sheet.getRange(1, 1, 1, width).getValues()[0]?.map((cell) => String(cell).trim()) ?? [];
};

// Plain text, so the Sheet never turns dates, times or numbers into something else.
const writeText = (sheet: GoogleAppsScript.Sheet, row: number, column: number, values: string[][]) => {
  const width = values[0]?.length ?? 0;
  if (values.length === 0 || width === 0) return;
  sheet.getRange(row, column, values.length, width).setNumberFormat('@').setValues(values);
};

const sheetTabs: ShopEnv['tabs'] = {
  headers: (tab) => {
    const sheet = shopBook().getSheetByName(tab);
    return sheet ? headerRow(sheet) : null;
  },
  create: (tab, headers) => {
    const sheet = shopBook().insertSheet(tab);
    writeText(sheet, 1, 1, [[...headers]]);
    sheet.setFrozenRows(1);
  },
  createReport: (tab, cells) => {
    const sheet = shopBook().insertSheet(tab);
    const width = cells[0]?.length ?? 0;
    if (cells.length === 0 || width === 0) return;
    sheet.getRange(1, 1, cells.length, width).setValues(cells.map((row) => [...row]));
  },
  addColumns: (tab, headers) => {
    const sheet = existingTab(tab);
    writeText(sheet, 1, sheet.getLastColumn() + 1, [[...headers]]);
    sheet.setFrozenRows(1);
  },
  readRows: (tab) => {
    const sheet = shopBook().getSheetByName(tab);
    if (!sheet || sheet.getLastRow() < 2) return [];
    const headers = headerRow(sheet);
    const timezone = shopBook().getSpreadsheetTimeZone();
    const text = (value: unknown) => cellText(value, (date) => Utilities.formatDate(date, timezone, 'yyyy-MM-dd HH:mm'));
    return sheet
      .getRange(2, 1, sheet.getLastRow() - 1, headers.length)
      .getValues()
      .map((row) => Object.fromEntries(headers.map((name, i) => [name, text(row[i])])));
  },
  appendRows: (tab, rows) => {
    const sheet = existingTab(tab);
    const headers = headerRow(sheet);
    writeText(sheet, sheet.getLastRow() + 1, 1, rows.map((row) => headers.map((name) => row[name] ?? '')));
  },
  deleteRow: (tab, index) => {
    existingTab(tab).deleteRow(index + 2);
  },
  updateCells: (tab, index, values) => {
    const sheet = existingTab(tab);
    const headers = headerRow(sheet);
    for (const [name, value] of Object.entries(values)) {
      const column = headers.indexOf(name);
      if (column < 0) throw new ShopError('SERVER', `The ${tab} tab is missing the column ${name}. Run setup to add it back.`);
      writeText(sheet, index + 2, column + 1, [[value]]);
    }
  },
};

/** Rewrites every row below the header of an order tab from the records (FB-08 step 4). */
function replaceSheetRows({ tab, headers, rows }: TabRows): void {
  const sheet = existingTab(tab);
  const last = sheet.getLastRow();
  if (last > 1) sheet.getRange(2, 1, last - 1, Math.max(1, sheet.getLastColumn())).clearContent();
  writeText(sheet, 2, 1, rows.map((row) => headers.map((name) => row[name] ?? '')));
}

/** Set by switchOrdersToFirestore: Orders, OrderItems and Payments are read and saved through Firestore (D-219). */
const ORDERS_IN_FIRESTORE_PROPERTY = 'orders_in_firestore';
const SHEET_COPY_HASH_PROPERTY = 'orders_sheet_copy_hash';

const scriptCache: RecordTabsCache = {
  get: (key) => CacheService.getScriptCache().get(key),
  put: (key, value, seconds) => CacheService.getScriptCache().put(key, value, seconds),
  remove: (key) => CacheService.getScriptCache().remove(key),
};
type RecordTabsCache = Pick<ShopEnv['cache'], 'get' | 'put' | 'remove'>;

/** Every call goes to whichever tabs `pick` gives at that moment. */
const routedTabs = (pick: () => ShopEnv['tabs']): ShopEnv['tabs'] => ({
  headers: (tab) => pick().headers(tab),
  create: (tab, headers) => pick().create(tab, headers),
  createReport: (tab, cells) => pick().createReport(tab, cells),
  addColumns: (tab, headers) => pick().addColumns(tab, headers),
  readRows: (tab) => pick().readRows(tab),
  appendRows: (tab, rows) => pick().appendRows(tab, rows),
  updateCells: (tab, index, values) => pick().updateCells(tab, index, values),
  deleteRow: (tab, index) => pick().deleteRow(tab, index),
});

/** Set by switchShopToFirestore: goods, drops, Settings and the other everyday tabs live in Firestore first (D-220). */
const TABS_IN_FIRESTORE_PROPERTY = 'tabs_in_firestore';
/** The change number of each everyday tab when it was last written to the Sheet copy (JSON). */
const SHEET_COPY_VERSIONS_PROPERTY = 'tabs_sheet_copy_versions';
const BACKUP_NOTE = 'BACKUP COPY: BakeDesk keeps this tab in Firestore and rewrites it here every 10 minutes. Edits made here are replaced.';

/** This run's Firestore-first everyday tabs; undefined until first asked, null when the Sheet is still the main copy. */
let mainShopTabs: ShopTabs | null | undefined;

function makeShopTabs(projectId: string): ShopTabs {
  return shopTabs({ sheet: sheetTabs, store: shopDocStore(projectId), root: SHOP_DATA_PATH, cache: scriptCache });
}

function firestoreMain(): ShopTabs | null {
  if (mainShopTabs !== undefined) return mainShopTabs;
  if (PropertiesService.getScriptProperties().getProperty(TABS_IN_FIRESTORE_PROPERTY) !== 'yes') return (mainShopTabs = null);
  const projectId = firebaseProjectId();
  if (!projectId) {
    throw new ShopError('SERVER', 'The shop is kept in Firestore, but the FIREBASE_PROJECT_ID script property is missing. Add it back in Project Settings.');
  }
  return (mainShopTabs = makeShopTabs(projectId));
}

/** Every tab except the order tabs: Firestore first once switched (FB-09), otherwise the Sheet. */
const everydayTabs = routedTabs(() => firestoreMain()?.tabs ?? sheetTabs);

/** This run's records-backed tabs; undefined until first asked, null when the Sheet is still the main copy. */
let orderRecordTabs: RecordTabs | null | undefined;

function makeRecordTabs(projectId: string): RecordTabs {
  const { store, changedSince } = shopFirestore(projectId);
  return recordTabs({ sheet: everydayTabs, store, changedSince, root: SHOP_DATA_PATH, cache: scriptCache, now: () => new Date() });
}

function orderRecords(): RecordTabs | null {
  if (orderRecordTabs !== undefined) return orderRecordTabs;
  if (PropertiesService.getScriptProperties().getProperty(ORDERS_IN_FIRESTORE_PROPERTY) !== 'yes') return (orderRecordTabs = null);
  const projectId = firebaseProjectId();
  if (!projectId) {
    throw new ShopError('SERVER', 'Orders are kept in Firestore, but the FIREBASE_PROJECT_ID script property is missing. Add it back in Project Settings.');
  }
  return (orderRecordTabs = makeRecordTabs(projectId));
}

/** The tabs handlers use: the order records once orders are kept in Firestore, then the everyday tabs. */
const liveTabs = routedTabs(() => orderRecords()?.tabs ?? everydayTabs);

const scriptLock = <T>(work: () => T): T => {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) throw new ShopError('SERVER', 'The shop is busy saving something else. Try again in a moment.');
  try {
    return work();
  } finally {
    lock.releaseLock();
  }
};

/** The script lock, after which this run reads the everyday tabs afresh so it sees every save made by another run. */
const freshLock = <T>(work: () => T): T =>
  scriptLock(() => {
    firestoreMain()?.refresh();
    return work();
  });

const PROBLEMS_KEY = 'recent_problems';
const MAX_PROBLEMS = 5;
// Script properties hold about 9 KB each, so keep every saved problem short.
const MAX_PROBLEM_CHARS = 1500;

function readProblems(stored: string | null): string[] {
  const parsed: unknown = JSON.parse(stored ?? '[]');
  return Array.isArray(parsed) ? parsed.map(String) : [];
}

const addProblem = (entry: string, stored: string | null) =>
  JSON.stringify([entry, ...readProblems(stored)].slice(0, MAX_PROBLEMS));

function savedProblems(): string[] {
  const kept = readProblems(PropertiesService.getScriptProperties().getProperty(PROBLEMS_KEY));
  const backup = readProblems(CacheService.getScriptCache().get(PROBLEMS_KEY));
  return [...backup, ...kept].sort().reverse().slice(0, MAX_PROBLEMS);
}

/**
 * Keeps the newest problems where only the owner can read them (Google keeps no logs for web app runs).
 * If the script properties can't be written, the problem goes to the script cache (kept 6 hours) with the reason.
 */
function saveProblem(line: string): void {
  const entry = `${new Date().toISOString()} ${line}`.slice(0, MAX_PROBLEM_CHARS);
  const properties = PropertiesService.getScriptProperties();
  try {
    properties.setProperty(PROBLEMS_KEY, addProblem(entry, properties.getProperty(PROBLEMS_KEY)));
  } catch (error) {
    const cache = CacheService.getScriptCache();
    const note = `${entry}\n(Saved here because script properties failed: ${String(error)})`.slice(0, MAX_PROBLEM_CHARS);
    cache.put(PROBLEMS_KEY, addProblem(note, cache.get(PROBLEMS_KEY)), 21600);
  }
}

const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const GOOGLE_DOC_TYPE = 'application/vnd.google-apps.document';
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

/** Downloads a file (a Google Doc as Word) with the script's own token. */
function downloadFile(fileId: string, mimeType: string): DriveBlob {
  const id = encodeURIComponent(fileId);
  const url = mimeType === GOOGLE_DOC_TYPE
    ? `https://www.googleapis.com/drive/v3/files/${id}/export?mimeType=${encodeURIComponent(DOCX_TYPE)}`
    : `https://www.googleapis.com/drive/v3/files/${id}?alt=media`;
  const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true, headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` } });
  if (response.getResponseCode() !== 200) throw new Error(`Drive wouldn’t let the script read it (${response.getResponseCode()}).`);
  return response.getBlob();
}

/** A copy made by uploading the file again, for when Drive won't copy it directly. Docs go through Word and back. */
function uploadCopy(fileId: string, mimeType: string, name: string, folderId: string): string {
  const blob = downloadFile(fileId, mimeType).setName(name);
  return Drive.Files.create({ name, parents: [folderId], mimeType }, blob, { fields: 'id' }).id;
}

const driveFiles: ShopEnv['drive'] = {
  folderUsable: (folderId) => {
    try {
      const folder = Drive.Files.get(folderId, { fields: 'id,mimeType,trashed' });
      return folder.mimeType === FOLDER_TYPE && !folder.trashed;
    } catch {
      return false;
    }
  },
  createFolder: (name, parentId) =>
    Drive.Files.create({ name, mimeType: FOLDER_TYPE, ...(parentId ? { parents: [parentId] } : {}) }, undefined, { fields: 'id' }).id,
  renameFolder: (folderId, name) => {
    Drive.Files.update({ name }, folderId);
  },
  saveImage: (folderId, name, base64, mimeType = 'image/jpeg') => {
    const blob = Utilities.newBlob(Utilities.base64Decode(base64), mimeType, name);
    const { id } = Drive.Files.create({ name, parents: [folderId], mimeType }, blob, { fields: 'id' });
    // Link-view and unlisted: only someone with the link can see it (plan Section 7).
    Drive.Permissions.create({ role: 'reader', type: 'anyone', allowFileDiscovery: false }, id);
    return id;
  },
  fileUsable: (fileId) => {
    try {
      const file = Drive.Files.get(fileId, { fields: 'id,mimeType,trashed' });
      return file.mimeType !== FOLDER_TYPE && !file.trashed;
    } catch {
      return false;
    }
  },
  fileInFolder: (fileId, folderId) => {
    try {
      const file = Drive.Files.get(fileId, { fields: 'mimeType,trashed,parents' });
      return file.mimeType !== FOLDER_TYPE && !file.trashed && (file.parents ?? []).includes(folderId);
    } catch {
      return false;
    }
  },
  createDoc: (folderId, name, html) => {
    // Drive turns the uploaded HTML into a Google Doc. No sharing: the recipe stays private.
    const blob = Utilities.newBlob(html, 'text/html', name);
    return Drive.Files.create({ name, parents: [folderId], mimeType: 'application/vnd.google-apps.document' }, blob, { fields: 'id' }).id;
  },
  replaceDoc: (fileId, html) => {
    Drive.Files.update({ mimeType: 'application/vnd.google-apps.document' }, fileId, Utilities.newBlob(html, 'text/html', 'recipe.html'));
  },
  exportHtml: (fileId) => {
    const response = UrlFetchApp.fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}/export?mimeType=text%2Fhtml`,
      { muteHttpExceptions: true, headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` } },
    );
    if (response.getResponseCode() !== 200) {
      throw new ShopError('NOT_FOUND', 'The recipe Doc could not be opened. It may have been moved to the trash.');
    }
    return response.getContentText();
  },
  trash: (fileId) => {
    Drive.Files.update({ trashed: true }, fileId);
  },
  ownedByMe: (fileId) => {
    try {
      return Drive.Files.get(fileId, { fields: 'ownedByMe' }).ownedByMe === true;
    } catch {
      return false;
    }
  },
  copyFile: (fileId, folderId, name, linkShared) => {
    const source = Drive.Files.get(fileId, { fields: 'name,mimeType' });
    const copyName = name ?? source.name ?? 'Copy';
    const mimeType = source.mimeType ?? '';
    let id: string;
    try {
      id = Drive.Files.copy({ name: copyName, parents: [folderId] }, fileId, { fields: 'id' }).id;
    } catch {
      id = uploadCopy(fileId, mimeType, copyName, folderId);
    }
    if (linkShared) Drive.Permissions.create({ role: 'reader', type: 'anyone', allowFileDiscovery: false }, id);
    return id;
  },
  createSheet: (folderId, name, tabs) => {
    // Every cell as a plain string, so nothing in the copy turns into a formula, date or number.
    const sheets = tabs.map((tab) => ({
      properties: { title: tab.title },
      data: [{ rowData: tab.rows.map((row) => ({ values: row.map((cell) => ({ userEnteredValue: { stringValue: cell } })) })) }],
    }));
    const { spreadsheetId } = Sheets.Spreadsheets.create({ properties: { title: name }, sheets });
    const { parents = [] } = Drive.Files.get(spreadsheetId, { fields: 'parents' }) as { parents?: string[] };
    Drive.Files.update({}, spreadsheetId, null, { addParents: folderId, removeParents: parents.join(',') });
    return spreadsheetId;
  },
  listFiles: (folderId) =>
    Drive.Files.list({
      q: `'${folderId.replace(/[^A-Za-z0-9_-]/g, '')}' in parents and trashed = false`,
      pageSize: 100,
      fields: 'files(id,name,createdTime)',
    }).files ?? [],
};

const toHex = (bytes: number[]) => bytes.map((byte) => (byte & 0xff).toString(16).padStart(2, '0')).join('');

/** BakeDesk's mark on its own calendar events (CAL-01). */
const KEY_TAG = 'bakedesk_key';
const FINGERPRINT_TAG = 'bakedesk_fp';

const atTime = (date: string, time: string, timezone: string) => Utilities.parseDate(`${date} ${time}`, timezone, 'yyyy-MM-dd HH:mm');
const nextDay = (date: string) => new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10);
// CalendarApp reads all-day dates in the script's own time zone; noon there is the same day everywhere.
const allDayDate = (date: string) => atTime(date, '12:00', Session.getScriptTimeZone());

function openCalendar(calendarId: string): GoogleAppsScript.Calendar {
  const calendar = CalendarApp.getCalendarById(calendarId);
  if (!calendar) throw new Error(`Calendar not found: ${calendarId}`);
  return calendar;
}

const ROUTE_CACHE_SECONDS = 21600;

/** Asks Google Maps for the shortest driving order, remembering answers for 6 hours to save lookups. */
const googleMaps: ShopEnv['maps'] = {
  bestOrder(home, addresses) {
    const cache = CacheService.getScriptCache();
    const key = `route_${routeKey(home, addresses)}`;
    const saved = cache.get(key);
    if (saved) return JSON.parse(saved) as number[];
    let finder = Maps.newDirectionFinder().setOrigin(home).setDestination(home).setOptimizeWaypoints(true).setMode(Maps.DirectionFinder.Mode.DRIVING);
    for (const address of addresses) finder = finder.addWaypoint(address);
    const result = finder.getDirections();
    const order = result.routes?.[0]?.waypoint_order;
    if (!order) throw new Error(`no route found (${result.status ?? 'unknown'})`);
    cache.put(key, JSON.stringify(order), ROUTE_CACHE_SECONDS);
    return order;
  },
};

const googleCalendar: ShopEnv['calendar'] = {
  mainId: () => CalendarApp.getDefaultCalendar().getId(),
  create: (name, timezone) => CalendarApp.createCalendar(name, { timeZone: timezone }).getId(),
  usable: (calendarId) => CalendarApp.getCalendarById(calendarId) !== null,
  listEvents: (calendarId, from, to, timezone) =>
    openCalendar(calendarId)
      .getEvents(atTime(from, '00:00', timezone), atTime(nextDay(to), '00:00', timezone))
      .map((event) => ({ eventId: event.getId(), key: event.getTag(KEY_TAG) ?? '', fingerprint: event.getTag(FINGERPRINT_TAG) ?? '' }))
      .filter((event) => event.key !== ''),
  addEvent: (calendarId, event, timezone) => {
    const calendar = openCalendar(calendarId);
    const options = { description: event.description, location: event.location };
    const { timing } = event;
    const made =
      timing.kind === 'allDay'
        ? calendar.createAllDayEvent(event.title, allDayDate(timing.start), allDayDate(nextDay(timing.end)), options)
        : calendar.createEvent(
            event.title,
            atTime(timing.date, timing.start, timezone),
            new Date(atTime(timing.date, timing.start, timezone).getTime() + timing.minutes * 60000),
            options,
          );
    made
      .setTransparency(event.busy ? CalendarApp.EventTransparency.OPAQUE : CalendarApp.EventTransparency.TRANSPARENT)
      .setTag(KEY_TAG, event.key)
      .setTag(FINGERPRINT_TAG, event.fingerprint);
  },
  removeEvent: (calendarId, eventId) => openCalendar(calendarId).getEventById(eventId)?.deleteEvent(),
};

/** Set when a request changed what customers see, so the published copy is refreshed after it (STORE-FAST-01). */
let storefrontChanged = false;

/** Tabs written during this run, copied to Firestore when it ends (FB-03). */
const changedTabs = new Set<string>();

/**
 * Asks GitHub to run the site's deploy workflow (BLOG-06, D-233). The key stays in the script properties and is never
 * sent to a browser. The repository is built in from CI's GITHUB_REPOSITORY.
 */
function startSiteDeploy(): 'started' | 'off' {
  const key = (PropertiesService.getScriptProperties().getProperty(GITHUB_KEY_PROPERTY) ?? '').trim();
  if (!key) return 'off';
  if (!GITHUB_KEY.test(key)) throw new Error(`The ${GITHUB_KEY_PROPERTY} script property isn't a GitHub key. Paste the key again (docs/SETUP.md).`);
  const repo = githubRepoName(__GITHUB_REPO__);
  if (!repo) throw new Error('This shop script copy doesn\'t know the site\'s GitHub repository. Paste the newest copy from the site.');
  const reply = UrlFetchApp.fetch(deployDispatchUrl(repo), {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ ref: 'main' }),
    headers: { Authorization: `Bearer ${key}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' },
    muteHttpExceptions: true,
  });
  const code = reply.getResponseCode();
  if (code !== 204) throw new Error(`GitHub answered ${code} when asked to update the site. The key may have expired (docs/SETUP.md).`);
  return 'started';
}

const googleEnv: ShopEnv = {
  setupComplete: () => PropertiesService.getScriptProperties().getProperty('setup_complete') === 'true',
  timezone: () => shopBook().getSpreadsheetTimeZone(),
  markSetupComplete: () => PropertiesService.getScriptProperties().setProperty('setup_complete', 'true'),
  tabs: recordChanges(liveTabs, changedTabs),
  now: () => new Date(),
  ownerEmail: () => Session.getEffectiveUser().getEmail(),
  googleClientId: () => __GOOGLE_CLIENT_ID__,
  fetchTokenInfo: (idToken) => {
    const response = UrlFetchApp.fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`,
      { muteHttpExceptions: true },
    );
    return response.getResponseCode() === 200 ? (JSON.parse(response.getContentText()) as unknown) : null;
  },
  randomBytes: (count) => {
    const bytes: number[] = [];
    while (bytes.length < count) {
      const seed = `${Utilities.getUuid()}${Utilities.getUuid()}${Utilities.getUuid()}`;
      bytes.push(...Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, seed).map((byte) => byte & 0xff));
    }
    return bytes.slice(0, count);
  },
  sha256Hex: (text) =>
    toHex(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8)),
  withLock: (work) => {
    const records = orderRecords();
    return records ? withRecordLock(records, freshLock)(work) : freshLock(work);
  },
  sessions: {
    read: () => {
      const sheet = sessionsSheet();
      const last = sheet.getLastRow();
      if (last < 2) return [];
      return sheet
        .getRange(2, 1, last - 1, SESSION_COLUMNS.length)
        .getValues()
        .filter((row) => row[0])
        .map(([tokenHash, deviceLabel, createdAt, lastUsedAt, expiresAt]): SessionRecord => ({
          tokenHash: String(tokenHash),
          deviceLabel: String(deviceLabel),
          createdAt: String(createdAt),
          lastUsedAt: String(lastUsedAt),
          expiresAt: String(expiresAt),
        }));
    },
    write: (records) => {
      const sheet = sessionsSheet();
      const last = sheet.getLastRow();
      if (last > 1) sheet.getRange(2, 1, last - 1, SESSION_COLUMNS.length).clearContent();
      if (records.length === 0) return;
      // Plain text, so the Sheet never turns the ISO times into dates.
      sheet
        .getRange(2, 1, records.length, SESSION_COLUMNS.length)
        .setNumberFormat('@')
        .setValues(records.map((r) => [r.tokenHash, r.deviceLabel, r.createdAt, r.lastUsedAt, r.expiresAt]));
    },
  },
  cache: {
    get: (key) => CacheService.getScriptCache().get(key),
    put: (key, value, seconds) => CacheService.getScriptCache().put(key, value, seconds),
    remove: (key) => {
      if (key === STOREFRONT_CACHE_KEY) storefrontChanged = true;
      CacheService.getScriptCache().remove(key);
    },
  },
  drive: driveFiles,
  calendar: googleCalendar,
  maps: googleMaps,
  lookupAddress: (address) => {
    try {
      const response = UrlFetchApp.fetch(lookupUrl(address), { muteHttpExceptions: true });
      return response.getResponseCode() === 200 ? readLookup(response.getContentText()) : null;
    } catch {
      // Never logged: the error text holds the customer's address.
      return null;
    }
  },
  mail: {
    remainingQuota: () => MailApp.getRemainingDailyQuota(),
    send: ({ to, subject, htmlBody, body, name, replyTo }) =>
      MailApp.sendEmail({ to, subject, htmlBody, body, name, ...(replyTo ? { replyTo } : {}) }),
  },
  logError: (line) => {
    saveProblem(line);
    // eslint-disable-next-line no-console
    console.error(line);
  },
  firestore: () => {
    const projectId = firebaseProjectId();
    return projectId ? shopDocStore(projectId) : null;
  },
  startSiteDeploy,
};

const reply = (envelope: ApiResponse) =>
  ContentService.createTextOutput(JSON.stringify(envelope)).setMimeType(ContentService.MimeType.JSON);

export function doPost(event: GoogleAppsScript.Events.DoPost) {
  storefrontChanged = false;
  changedTabs.clear();
  orderRecordTabs = undefined;
  mainShopTabs = undefined;
  const envelope = handleRequest(event?.postData?.contents ?? '', googleEnv);
  if (storefrontChanged) publishStorefrontQuietly();
  copyChangesQuietly();
  return reply(envelope);
}

const PUBLISHED_HASH_PROPERTY = 'published_menu_hash';

function firebaseProjectId(): string | null {
  const saved = PropertiesService.getScriptProperties().getProperty('FIREBASE_PROJECT_ID')?.trim() ?? '';
  return isFirebaseProjectId(saved) ? saved : null;
}

/** The baker's Firestore, spoken to with the script's own access (the `datastore` permission), which rules don't limit. */
function shopFirestore(projectId: string): { store: DocStore; changedSince: ChangedSince } {
  const database = firestoreDatabase(projectId);
  const send: RestSend = (method, body, parent) => {
    const where = method === 'runQuery' ? `documents/${parent ?? ''}:runQuery` : `documents:${method}`;
    const response = UrlFetchApp.fetch(`https://firestore.googleapis.com/v1/${database}/${where}`, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
      payload: body,
      muteHttpExceptions: true,
    });
    return { status: response.getResponseCode(), text: response.getContentText() };
  };
  return { store: restDocStore(database, send), changedSince: restChangedSince(database, send) };
}

const shopDocStore = (projectId: string): DocStore => shopFirestore(projectId).store;

const COPY_PENDING_PROPERTY = 'firestore_copy_pending';
const RECORDS_PENDING_PROPERTY = 'firestore_records_pending';

/**
 * Copies the tabs this run changed, plus any a past copy missed, to Firestore (FB-03). Holds the script lock
 * so the Sheet can't change mid-copy. Never throws: a failed copy is kept for the 10-minute job to retry.
 * Order and payment records (FB-08 step 2) are only noted as due here, so saves stay fast; `syncRecords`
 * (the 10-minute job) brings them up to date.
 */
function copyChangesQuietly({ syncRecords = false }: { syncRecords?: boolean } = {}): void {
  const projectId = firebaseProjectId();
  if (!projectId) return;
  const properties = PropertiesService.getScriptProperties();
  let recordsMain: boolean;
  let tabsMain: boolean;
  try {
    recordsMain = orderRecords() !== null;
    tabsMain = firestoreMain() !== null;
  } catch (error) {
    changedTabs.clear();
    googleEnv.logError(error instanceof Error ? error.message : String(error));
    return;
  }
  // Once Firestore holds the everyday tabs, their saves are already there; the Sheet copy is the 10-minute export (D-220).
  const tabs = pendingTabs(properties.getProperty(COPY_PENDING_PROPERTY), changedTabs).filter((tab) => !tabsMain || !FIRESTORE_MAIN_TABS.includes(tab));
  changedTabs.clear();
  if (tabsMain && syncRecords) exportTabsToSheetQuietly();
  // Once the records are the main copy, the Sheet must never be copied over them (D-219).
  if (!recordsMain && needsRecordSync(tabs)) properties.setProperty(RECORDS_PENDING_PROPERTY, 'yes');
  const recordsDue = !recordsMain && syncRecords && properties.getProperty(RECORDS_PENDING_PROPERTY) !== null;
  if (recordsMain && syncRecords) copyRecordsToSheetQuietly();
  if (tabs.length === 0 && !recordsDue) return;
  try {
    googleEnv.withLock(() => copyTabs(liveTabs, shopDocStore(projectId), SHOP_DATA_PATH, tabs, googleEnv.sha256Hex, { syncRecords: recordsDue }));
    properties.deleteProperty(COPY_PENDING_PROPERTY);
    if (recordsDue) properties.deleteProperty(RECORDS_PENDING_PROPERTY);
  } catch (error) {
    properties.setProperty(COPY_PENDING_PROPERTY, tabs.join(','));
    googleEnv.logError(`Copying ${tabs.join(', ')} to Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * While orders are kept in Firestore, rewrites the Sheet's Orders, OrderItems and Payments tabs from the records
 * when they changed (the 10-minute and nightly jobs). Never throws.
 */
function copyRecordsToSheetQuietly(): void {
  try {
    googleEnv.withLock(() => {
      const records = orderRecords();
      if (!records) return;
      const copies = recordTabRows(records, sheetTabs);
      const hash = tabRowsHash(copies, googleEnv.sha256Hex);
      const properties = PropertiesService.getScriptProperties();
      if (properties.getProperty(SHEET_COPY_HASH_PROPERTY) === hash) return;
      copies.forEach(replaceSheetRows);
      properties.setProperty(SHEET_COPY_HASH_PROPERTY, hash);
    });
  } catch (error) {
    googleEnv.logError(`Copying orders to the Sheet failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** Rewrites one whole tab of the Sheet (header row included) from Firestore's copy, adding the tab if it's gone. */
function writeWholeSheet(tab: string, { headers, rows }: WholeTab): void {
  const sheet = shopBook().getSheetByName(tab) ?? shopBook().insertSheet(tab);
  sheet.clearContents();
  writeText(sheet, 1, 1, [[...headers], ...rows.map((row) => headers.map((_, i) => sheetSafe(row[i] ?? '')))]);
  sheet.setFrozenRows(1);
}

/** Marks the everyday tabs as a backup copy: editing them shows a warning (it doesn't block the owner). */
function markSheetBackup(on: boolean): void {
  for (const tab of FIRESTORE_MAIN_TABS) {
    const sheet = shopBook().getSheetByName(tab);
    if (!sheet) continue;
    for (const old of sheet.getProtections(SpreadsheetApp.ProtectionType.SHEET)) if (old.getDescription() === BACKUP_NOTE) old.remove();
    if (on) sheet.protect().setWarningOnly(true).setDescription(BACKUP_NOTE);
  }
}

/** Writes the everyday tabs that changed since the last copy from Firestore to the Sheet. Returns their names. */
function exportTabsToSheet(main: ShopTabs): string[] {
  const properties = PropertiesService.getScriptProperties();
  const saved = properties.getProperty(SHEET_COPY_VERSIONS_PROPERTY);
  const versions = main.versions();
  const stale = staleSheetTabs(versions, saved);
  for (const tab of stale) {
    const found = main.whole(tab);
    if (found) writeWholeSheet(tab, found);
  }
  if (stale.length > 0) properties.setProperty(SHEET_COPY_VERSIONS_PROPERTY, copiedVersions(versions, saved, stale));
  return stale;
}

/** While the everyday tabs are kept in Firestore, refreshes their Sheet copy (the 10-minute and nightly jobs). Never throws. */
function exportTabsToSheetQuietly(): void {
  try {
    googleEnv.withLock(() => {
      const main = firestoreMain();
      if (main) exportTabsToSheet(main);
    });
  } catch (error) {
    googleEnv.logError(`Copying the shop's tabs to the Sheet failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Run once from the editor (FB-09, D-220): goods, drops, Settings and every other everyday tab are then saved in
 * Firestore first, and the Sheet becomes a backup copy refreshed every 10 minutes. Copies and checks every tab
 * first, and changes nothing if any doesn't match. Also moves orders to Firestore if switchOrdersToFirestore
 * hasn't been run yet. Undo with switchShopToSheet.
 */
export function switchShopToFirestore(): string {
  const projectId = firebaseProjectId();
  const finish = (text: string) => {
    Logger.log(text);
    return text;
  };
  if (!projectId) return finish('No FIREBASE_PROJECT_ID script property, so nothing was changed.');
  const properties = PropertiesService.getScriptProperties();
  try {
    let text = 'The shop’s tabs are already kept in Firestore.';
    if (properties.getProperty(TABS_IN_FIRESTORE_PROPERTY) !== 'yes') {
      const stopped = scriptLock(() => {
        const store = shopDocStore(projectId);
        const report = copyTabs(sheetTabs, store, SHOP_DATA_PATH, FIRESTORE_MAIN_TABS, googleEnv.sha256Hex, { check: true });
        if (report.missing.length > 0) return `These tabs aren’t in the Sheet yet: ${report.missing.join(', ')}. Run setup first. Nothing was changed.`;
        const main = makeShopTabs(projectId);
        const differ = [...new Set([...report.mismatched, ...differingMainTabs(sheetTabs, main)])];
        if (differ.length > 0) return `Stopped: Firestore’s ${differ.join(', ')} didn’t read back the same as the Sheet. Nothing was changed.`;
        properties.setProperty(TABS_IN_FIRESTORE_PROPERTY, 'yes');
        properties.setProperty(SHEET_COPY_VERSIONS_PROPERTY, copiedVersions(main.versions(), null, FIRESTORE_MAIN_TABS));
        properties.deleteProperty(COPY_PENDING_PROPERTY);
        mainShopTabs = undefined;
        markSheetBackup(true);
        return null;
      });
      if (stopped) return finish(stopped);
      text = `Done. Goods, drops, Settings and the other shop tabs (${FIRESTORE_MAIN_TABS.length} checked) are now saved in Firestore first.\nThose Sheet tabs are now a backup copy, refreshed every 10 minutes. Don't edit them by hand: edits there are replaced (the Sheet warns you if you try).`;
    }
    const orders = properties.getProperty(ORDERS_IN_FIRESTORE_PROPERTY) === 'yes' ? 'Orders and payments were already saved in Firestore first.' : switchOrdersToFirestore();
    return finish(`${text}\n${orders}\nTo go back, run switchShopToSheet (and switchOrdersToSheet for orders).`);
  } catch (error) {
    googleEnv.logError(`Switching the shop to Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/**
 * Run from the editor to undo switchShopToFirestore: writes every everyday tab from Firestore back to the Sheet,
 * checks they match, and makes the Sheet the main copy again. Orders stay where they are (see switchOrdersToSheet).
 */
export function switchShopToSheet(): string {
  const projectId = firebaseProjectId();
  const finish = (text: string) => {
    Logger.log(text);
    return text;
  };
  if (!projectId) return finish('No FIREBASE_PROJECT_ID script property, so nothing was changed.');
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(TABS_IN_FIRESTORE_PROPERTY) !== 'yes') return finish('The shop’s tabs are already kept in the Sheet. Nothing was changed.');
  try {
    return finish(
      scriptLock(() => {
        const main = makeShopTabs(projectId);
        for (const tab of FIRESTORE_MAIN_TABS) {
          const found = main.whole(tab);
          if (found) writeWholeSheet(tab, found);
        }
        const differ = differingMainTabs(sheetTabs, main);
        if (differ.length > 0) return `Stopped: the Sheet's ${differ.join(', ')} didn’t come out the same as Firestore. The shop is still kept in Firestore.`;
        properties.deleteProperty(TABS_IN_FIRESTORE_PROPERTY);
        properties.deleteProperty(SHEET_COPY_VERSIONS_PROPERTY);
        mainShopTabs = null;
        markSheetBackup(false);
        copyTabs(sheetTabs, shopDocStore(projectId), SHOP_DATA_PATH, FIRESTORE_MAIN_TABS, googleEnv.sha256Hex);
        return 'Done. The Sheet is the main copy of goods, drops, Settings and the other shop tabs again, and holds everything Firestore had.';
      }),
    );
  } catch (error) {
    googleEnv.logError(`Switching the shop back to the Sheet failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

function setRecordsMain(projectId: string, on: boolean): void {
  const saved = shopDocStore(projectId).commit([
    { kind: 'set', path: changesDocPath(SHOP_DATA_PATH), data: { recordsMain: on ? 1 : 0, records: Date.now() }, onlyFields: ['recordsMain', 'records'] },
  ]);
  if (saved !== 'saved') throw new ShopError('SERVER', 'Firestore was busy. Run this again.');
}

/**
 * Run once from the editor (FB-08 step 4, D-219): from now on orders and payments are saved in Firestore first and
 * the Sheet's order tabs become a copy, rewritten every 10 minutes. Checks every order, line and payment arrived
 * first, and changes nothing if any didn't. Undo with switchOrdersToSheet.
 */
export function switchOrdersToFirestore(): string {
  const projectId = firebaseProjectId();
  const finish = (text: string) => {
    Logger.log(text);
    return text;
  };
  if (!projectId) return finish('No FIREBASE_PROJECT_ID script property, so nothing was changed.');
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(ORDERS_IN_FIRESTORE_PROPERTY) === 'yes') return finish('Orders are already kept in Firestore. Nothing was changed.');
  try {
    return finish(
      scriptLock(() => {
        const { store } = shopFirestore(projectId);
        const sync = syncOrderRecords(sheetTabs, store, SHOP_DATA_PATH, googleEnv.sha256Hex, { check: true });
        if (!sync) return 'The order tabs aren’t set up yet. Run setup first. Nothing was changed.';
        if (sync.skipped.length > 0) return `These rows couldn’t be saved in Firestore: ${sync.skipped.join(', ')}. Nothing was changed.`;
        forgetState(scriptCache);
        const records = makeRecordTabs(projectId);
        const differ = differingTabs(sheetTabs, records);
        if (differ.length > 0) return `Stopped: Firestore’s ${differ.join(', ')} don’t match the Sheet yet. Run copyToFirestore, then try again. Nothing was changed.`;
        properties.setProperty(ORDERS_IN_FIRESTORE_PROPERTY, 'yes');
        properties.setProperty(SHEET_COPY_HASH_PROPERTY, tabRowsHash(recordTabRows(records, sheetTabs), googleEnv.sha256Hex));
        orderRecordTabs = undefined;
        setRecordsMain(projectId, true);
        const counts = RECORD_TABS.map((tab) => `${records.rows(tab).length} ${tab}`).join(', ');
        return `Done. Orders and payments are now saved in Firestore first (${counts} checked).\nThe Sheet's Orders, OrderItems and Payments tabs are now a copy, refreshed every 10 minutes. Don't edit them by hand: edits there are replaced.\nTo go back, run switchOrdersToSheet.`;
      }),
    );
  } catch (error) {
    googleEnv.logError(`Switching orders to Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/**
 * Run from the editor to undo switchOrdersToFirestore: writes every order, line and payment from Firestore back to
 * the Sheet, checks they match, and makes the Sheet the main copy again.
 */
export function switchOrdersToSheet(): string {
  const projectId = firebaseProjectId();
  const finish = (text: string) => {
    Logger.log(text);
    return text;
  };
  if (!projectId) return finish('No FIREBASE_PROJECT_ID script property, so nothing was changed.');
  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(ORDERS_IN_FIRESTORE_PROPERTY) !== 'yes') return finish('Orders are already kept in the Sheet. Nothing was changed.');
  try {
    return finish(
      scriptLock(() => {
        const { store } = shopFirestore(projectId);
        forgetState(scriptCache);
        const records = makeRecordTabs(projectId);
        recordTabRows(records, sheetTabs).forEach(replaceSheetRows);
        const differ = differingTabs(sheetTabs, records);
        if (differ.length > 0) return `Stopped: the Sheet's ${differ.join(', ')} didn’t come out the same as Firestore. Orders are still kept in Firestore.`;
        properties.deleteProperty(ORDERS_IN_FIRESTORE_PROPERTY);
        properties.deleteProperty(SHEET_COPY_HASH_PROPERTY);
        orderRecordTabs = null;
        setRecordsMain(projectId, false);
        copyTabs(sheetTabs, store, SHOP_DATA_PATH, RECORD_TABS, googleEnv.sha256Hex, { syncRecords: true, check: true });
        return 'Done. The Sheet is the main copy of orders and payments again, and holds every one Firestore had.';
      }),
    );
  } catch (error) {
    googleEnv.logError(`Switching orders back to the Sheet failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/**
 * Run from the editor once Firebase is set up, and nightly by its trigger: copies every tab to Firestore
 * (skipping unchanged ones, so edits made straight in the Sheet still arrive) and checks each copy reads back the same.
 */
export function copyToFirestore(): string {
  const projectId = firebaseProjectId();
  if (!projectId) {
    Logger.log('No FIREBASE_PROJECT_ID script property, so nothing was copied.');
    return 'No FIREBASE_PROJECT_ID script property.';
  }
  try {
    const recordsMain = orderRecords() !== null;
    const tabsMain = firestoreMain() !== null;
    if (recordsMain) copyRecordsToSheetQuietly();
    // Once Firestore holds the everyday tabs, the nightly run only refreshes their Sheet copy (D-220).
    if (tabsMain) exportTabsToSheetQuietly();
    const names = MIRRORED_TABS.filter((tab) => !tabsMain || !FIRESTORE_MAIN_TABS.includes(tab));
    const report = googleEnv.withLock(() =>
      copyTabs(liveTabs, shopDocStore(projectId), SHOP_DATA_PATH, names, googleEnv.sha256Hex, { check: true, syncRecords: !recordsMain }),
    );
    if (tabsMain) report.unchanged.push(...FIRESTORE_MAIN_TABS.map((tab) => `${tab} (kept in Firestore)`));
    PropertiesService.getScriptProperties().deleteProperty(COPY_PENDING_PROPERTY);
    PropertiesService.getScriptProperties().deleteProperty(RECORDS_PENDING_PROPERTY);
    tidyDevicesQuietly();
    const text = describeCopy(report);
    if (report.mismatched.length) googleEnv.logError(`Firestore copy check failed: ${report.mismatched.join(', ')}`);
    Logger.log(text);
    return text;
  } catch (error) {
    googleEnv.logError(`Copying to Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/** Takes devices whose session ended off the Firestore read list (FB-04). Never throws. */
function tidyDevicesQuietly(): void {
  try {
    tidyDevices(googleEnv);
  } catch (error) {
    googleEnv.logError(`Tidying the Firestore device list failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Installs the Firestore rules (FB-04, D-168) with the script's `firebase` permission, unless they're already live.
 * Never throws: setup still finishes, and the problem is saved for showProblems.
 */
function installRulesQuietly(): string {
  const projectId = firebaseProjectId();
  if (!projectId) return '';
  try {
    const result = installRules(projectId, ({ method, url, headers, body }) => {
      const response = UrlFetchApp.fetch(url, {
        method,
        contentType: 'application/json',
        headers: { ...headers, Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
        payload: body === undefined ? undefined : JSON.stringify(body),
        muteHttpExceptions: true,
      });
      let json: unknown = null;
      try {
        json = JSON.parse(response.getContentText());
      } catch {
        // Not JSON: the status code says enough.
      }
      return { status: response.getResponseCode(), json };
    });
    return result === 'installed' ? ' Installed the Firestore rules.' : ' The Firestore rules are up to date.';
  } catch (error) {
    googleEnv.logError(rulesFailureMessage(error instanceof Error ? error.message : String(error)));
    return ' Installing the Firestore rules failed; run showProblems for details.';
  }
}

/**
 * Saves the storefront to the baker's Firestore so customers see it at once (STORE-FAST-01).
 * Writes only when the menu changed. Never throws: a failed copy must not fail the save that caused it.
 */
function publishStorefrontQuietly(): string {
  const projectId = firebaseProjectId();
  if (!projectId) return 'No FIREBASE_PROJECT_ID script property, so nothing was published.';
  try {
    const properties = PropertiesService.getScriptProperties();
    const plan = planPublish(
      JSON.stringify(getStorefront(googleEnv)),
      properties.getProperty(PUBLISHED_HASH_PROPERTY),
      googleEnv.sha256Hex,
      new Date(),
    );
    switch (plan.kind) {
      case 'unchanged':
        return 'The published menu is already up to date.';
      case 'too-big':
        googleEnv.logError('The menu is too big to publish to Firestore; customers wait for the live shop instead.');
        return 'The menu is too big to publish.';
      case 'write': {
        const response = UrlFetchApp.fetch(publishedMenuUrl(projectId), {
          method: 'patch',
          contentType: 'application/json',
          headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}` },
          payload: plan.body,
          muteHttpExceptions: true,
        });
        const status = response.getResponseCode();
        if (status >= 300) {
          googleEnv.logError(`Publishing the menu to Firestore failed: ${status} ${response.getContentText().slice(0, 300)}`);
          return `Publishing failed (${status}). Run showProblems for details.`;
        }
        properties.setProperty(PUBLISHED_HASH_PROPERTY, plan.hash);
        return 'Published the menu.';
      }
    }
  } catch (error) {
    googleEnv.logError(`Publishing the menu to Firestore failed: ${error instanceof Error ? error.message : String(error)}`);
    return 'Publishing failed. Run showProblems for details.';
  }
}

/**
 * Run by the 10-minute trigger, or from the editor: publishes blog posts whose scheduled time has come (BLOG-22), then
 * catches edits made straight in the Sheet and the change of day.
 */
export function publishStorefront(): string {
  try {
    publishDuePosts(googleEnv);
  } catch (error) {
    googleEnv.logError(`Publishing scheduled blog posts failed: ${error instanceof Error ? error.message : String(error)}`);
  }
  copyChangesQuietly({ syncRecords: true });
  const report = publishStorefrontQuietly();
  Logger.log(report);
  return report;
}

/** Only called from a private file in the bound Apps Script editor, never from an HTTP action. */
export function importRecipeBatch(payload: unknown) {
  changedTabs.clear();
  const result = runRecipeImport(payload, googleEnv, shopBook().getId());
  copyChangesQuietly();
  Logger.log(JSON.stringify(result));
  return result;
}

/**
 * Run once from the Apps Script editor: running any function makes Google ask the owner to approve
 * every permission the script needs, and this one also touches each service so nothing is missed.
 */
export function authorize(): string {
  sessionsSheet();
  UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo', { muteHttpExceptions: true });
  Session.getEffectiveUser().getEmail();
  Drive.Files.list({ pageSize: 1, fields: 'files(id)' });
  MailApp.getRemainingDailyQuota();
  CalendarApp.getDefaultCalendar().getId();
  return `Permissions approved. ${installJobs()}${installRulesQuietly()}`;
}

/** Scheduled jobs (P6-T02): adds any that are missing, so running it twice changes nothing. */
function installJobs(): string {
  const have = new Set(ScriptApp.getProjectTriggers().map((trigger) => trigger.getHandlerFunction()));
  if (!have.has('weeklyBackup')) {
    ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(21).inTimezone(googleEnv.timezone()).create();
  }
  if (!have.has('dailyReminders')) {
    ScriptApp.newTrigger('dailyReminders').timeBased().everyDays(1).atHour(8).inTimezone(googleEnv.timezone()).create();
  }
  const publishing = firebaseProjectId() !== null;
  if (publishing && !have.has('publishStorefront')) {
    ScriptApp.newTrigger('publishStorefront').timeBased().everyMinutes(10).create();
  }
  if (publishing && !have.has('copyToFirestore')) {
    ScriptApp.newTrigger('copyToFirestore').timeBased().everyDays(1).atHour(2).inTimezone(googleEnv.timezone()).create();
  }
  return `Weekly backups are on (Sunday nights). Customer reminders go out daily at 8 am, and orders whose date has passed are marked Complete.${publishing ? ' The fast menu copy is checked every 10 minutes, and every tab is copied to Firestore nightly at 2 am.' : ''}`;
}

/**
 * Run by the daily trigger at 8 am: finishes past orders (BK-01), emails balance and pickup reminders (P6-T02),
 * then brings Google Calendar up to date when it's on (CAL-01).
 */
export function dailyReminders(): string {
  try {
    changedTabs.clear();
    const completed = runAutoComplete(googleEnv);
    const result = runReminders(googleEnv);
    syncCalendarQuietly(googleEnv, 'dailyReminders');
    copyChangesQuietly();
    return `Completed ${completed} past orders. Sent ${result.sent} reminders; ${result.waiting} waiting.`;
  } catch (error) {
    googleEnv.logError(`Daily reminders failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/** Run by the weekly trigger: saves a copy of the Sheet in the Backups folder. */
export function weeklyBackup(): string {
  try {
    const result = runBackup(googleEnv);
    return `Saved ${result.name}.`;
  } catch (error) {
    googleEnv.logError(`Weekly backup failed: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/**
 * Spike P0-S7, run from the Apps Script editor: does Chromagentic build the same theme here as in Node,
 * and fast enough? The answer is printed in the execution log.
 */
export function checkTheme(): string {
  const coldStart = new Date().getTime();
  const json = JSON.stringify(buildShopTheme(DEFAULT_ACCENT));
  const coldMs = new Date().getTime() - coldStart;

  const cache = CacheService.getScriptCache();
  cache.put('theme-check', json, 60);
  const cachedStart = new Date().getTime();
  JSON.parse(cache.get('theme-check') ?? '{}');
  const cachedMs = new Date().getTime() - cachedStart;

  const matches = googleEnv.sha256Hex(json) === __THEME_CHECK_HASH__;
  const report = `Theme check. Same colors as on your computer: ${matches ? 'yes' : 'NO'}. First build: ${coldMs} ms (goal: under 1000 ms). From cache: ${cachedMs} ms.`;
  Logger.log(report);
  return report;
}

/**
 * Spike STORE-FAST-01, run from the Apps Script editor: can this script write the storefront copy to the
 * baker's Firestore with its own sign-in, and can anyone read it back? The answer is printed in the execution log.
 */
export function checkFirestore(): string {
  const saved = PropertiesService.getScriptProperties().getProperty('FIREBASE_PROJECT_ID')?.trim() ?? '';
  const projectId = isFirebaseProjectId(saved) ? saved : null;
  let write: FirestoreAnswer | null = null;
  let withProject: FirestoreAnswer | null = null;
  let publicRead: FirestoreAnswer | null = null;
  if (projectId) {
    const url = publishedMenuUrl(projectId);
    const send = (headers: Record<string, string>): FirestoreAnswer => {
      const response = UrlFetchApp.fetch(url, {
        method: 'patch',
        contentType: 'application/json',
        headers: { Authorization: `Bearer ${ScriptApp.getOAuthToken()}`, ...headers },
        payload: JSON.stringify({ fields: { check: { stringValue: `BakeDesk test ${new Date().toISOString()}` } } }),
        muteHttpExceptions: true,
      });
      return { status: response.getResponseCode(), text: response.getContentText() };
    };
    write = send({});
    if (write.status >= 300) withProject = send({ 'x-goog-user-project': projectId });
    const read = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
    publicRead = { status: read.getResponseCode(), text: read.getContentText() };
  }
  const report = firestoreCheckReport(projectId, write, withProject, publicRead);
  Logger.log(report);
  return report;
}

/** Run from the Apps Script editor (or tap Set up my Sheet in the app): adds any missing tabs, columns and settings. */
export function setup(): string {
  const report = `${describeSetup(runSetup(googleEnv, SCRIPT_VERSION))} ${installJobs()}${installRulesQuietly()}`;
  Logger.log(report);
  return report;
}

/** Run from the Apps Script editor: lists which of the shop's Drive files the script can open as this account. Read-only. */
export function checkFiles(): string {
  const report = describeFileCheck(checkShopFiles(googleEnv), Session.getEffectiveUser().getEmail() || 'this account');
  Logger.log(report);
  return report;
}

/**
 * Run once from the Apps Script editor after an account move (ACCOUNT-MOVE-01): copies the shop's files that another
 * account owns into this account's folders and points the Sheet at the copies. Needs the temporary drive.readonly permission.
 */
/** Run once from the Apps Script editor (FB-11): copies each older recipe Doc's method and notes into BakeDesk. */
export function copyRecipesFromDocs(): string {
  storefrontChanged = false;
  changedTabs.clear();
  const report = describeCopyRecipes(copyRecipesIn(googleEnv));
  copyChangesQuietly();
  Logger.log(report);
  return report;
}

export function adoptOldFiles(): string {
  storefrontChanged = false;
  changedTabs.clear();
  const report = describeAdopt(copyOldFiles(googleEnv), Session.getEffectiveUser().getEmail() || 'this account');
  if (storefrontChanged) publishStorefrontQuietly();
  copyChangesQuietly();
  Logger.log(report);
  return report;
}

/** Run from the Apps Script editor: prints the newest unexpected problems (with their references) in the execution log. */
export function showProblems(): string {
  const problems = savedProblems();
  const report = problems.length ? problems.join('\n\n') : 'No problems saved.';
  Logger.log(report);
  return report;
}

export function doGet(event: GoogleAppsScript.Events.DoGet) {
  return reply(handleGet(event?.parameter?.action, googleEnv));
}
