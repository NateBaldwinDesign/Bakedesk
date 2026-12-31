/** What the shop script's handlers need from Google, so tests can pass in-memory versions. */
import type { CalendarEvent, SavedEvent } from '../../src/logic/calendar';
import type { ErrorCode } from '../../src/logic/contracts';
import type { SessionRecord } from './Auth';
import type { DocStore } from './FirestoreTabs';

/** One email from the baker's Gmail (plan Section 10.4). */
export interface OutgoingEmail {
  to: string;
  subject: string;
  htmlBody: string;
  /** The plain-text version, for mail apps that don't show HTML. */
  body: string;
  /** The sender name, the shop's name. */
  name: string;
  /** Empty means replies go to the Gmail account itself. */
  replyTo: string;
}

/** One tab of a backup Sheet: the header row first. */
export interface BackupTab {
  title: string;
  rows: readonly (readonly string[])[];
}

export interface ShopEnv {
  setupComplete(): boolean;
  now(): Date;
  /** The Google account that owns the shop (the script runs as this account). */
  ownerEmail(): string;
  /** The OAuth client ID baked in by `npm run build:script`; empty when it was missing. */
  googleClientId(): string;
  /** Google's token-info answer for an ID token, or null when Google rejects it. */
  fetchTokenInfo(idToken: string): unknown;
  /** Cryptographically random bytes (0 to 255). */
  randomBytes(count: number): number[];
  sha256Hex(text: string): string;
  /** Runs `work` while holding the script lock, so two requests never write at once. */
  withLock<T>(work: () => T): T;
  sessions: { read(): SessionRecord[]; write(records: SessionRecord[]): void };
  /** The Sheet's timezone, for example America/Denver. */
  timezone(): string;
  /** Marks the shop as set up, so ping reports setupComplete. */
  markSetupComplete(): void;
  /** Tabs in the shop's Sheet, by name. Values are text. */
  tabs: {
    /** The header row, or null when the tab doesn't exist. */
    headers(tab: string): string[] | null;
    create(tab: string, headers: readonly string[]): void;
    /** Makes a report tab from rows of cells; cells starting with "=" become formulas (plan Section 9.4). */
    createReport(tab: string, cells: readonly (readonly string[])[]): void;
    /** Adds header cells after the last used column. */
    addColumns(tab: string, headers: readonly string[]): void;
    /** Every row below the header, keyed by header name. */
    readRows(tab: string): Record<string, string>[];
    /** Adds rows below the last one; keys that aren't headers are ignored. */
    appendRows(tab: string, rows: readonly Record<string, string>[]): void;
    /** Writes only the named cells of one row; `index` counts rows below the header from 0. */
    updateCells(tab: string, index: number, values: Readonly<Record<string, string>>): void;
    /** Removes one row; `index` counts rows below the header from 0. */
    deleteRow(tab: string, index: number): void;
  };
  cache: {
    get(key: string): string | null;
    put(key: string, value: string, seconds: number): void;
    remove(key: string): void;
  };
  /**
   * The baker's Drive, limited to files and folders BakeDesk created (the `drive.file` permission, D-041).
   * IDs come from Settings; nothing here searches Drive by name.
   */
  drive: {
    /** True when the folder exists, isn't in the trash and BakeDesk may use it. */
    folderUsable(folderId: string): boolean;
    /** Makes a folder inside `parentId`, or at the top of My Drive when it is null. Returns its ID. */
    createFolder(name: string, parentId: string | null): string;
    /** Gives a folder BakeDesk made a new name. */
    renameFolder(folderId: string, name: string): void;
    /** Saves a JPEG or PNG (base64) in the folder, shared as "anyone with the link can view". Returns the file ID. */
    saveImage(folderId: string, name: string, base64: string, mimeType?: 'image/jpeg' | 'image/png'): string;
    /** True when the file exists, isn't in the trash and BakeDesk may use it. */
    fileUsable(fileId: string): boolean;
    /** True when the file is a usable file directly inside the folder (BLOG-07). */
    fileInFolder(fileId: string, folderId: string): boolean;
    /** Makes a private Google Doc in the folder from HTML (Drive converts it). Returns the Doc ID. */
    createDoc(folderId: string, name: string, html: string): string;
    /** Replaces everything in a Google Doc with this HTML (Drive converts it); the Doc keeps its ID and link. */
    replaceDoc(fileId: string, html: string): void;
    /** A Google Doc exported as HTML. */
    exportHtml(fileId: string): string;
    /** Makes a private Google Sheet in the folder, one tab per entry, every cell as plain text. Returns its ID. */
    createSheet(folderId: string, name: string, tabs: readonly BackupTab[]): string;
    /** The files BakeDesk made in the folder that aren't in the trash. */
    listFiles(folderId: string): { id: string; name: string; createdTime: string }[];
    /** Moves a file to the Drive trash, where the baker can still restore it for 30 days. */
    trash(fileId: string): void;
    /** True when the account the script runs as owns the file or folder (ACCOUNT-MOVE-01). False when it can't be read. */
    ownedByMe(fileId: string): boolean;
    /** Copies a file into the folder, owned by this account, optionally renamed and shared by link. Returns the copy's ID. */
    copyFile(fileId: string, folderId: string, name: string | null, linkShared: boolean): string;
  };
  /** Sends from the baker's Gmail (`MailApp`), which allows about 100 recipients a day on a free account. */
  mail: {
    remainingQuota(): number;
    send(email: OutgoingEmail): void;
  };
  /**
   * The baker's Google Calendar (CAL-01). BakeDesk marks each event it makes with its key and
   * fingerprint, and only ever lists or removes events that carry that mark.
   */
  calendar: {
    /** The baker's main calendar. */
    mainId(): string;
    /** Makes a new calendar in the baker's account, in `timezone`. Returns its ID. */
    create(name: string, timezone: string): string;
    /** True when the calendar exists and the baker can add to it. */
    usable(calendarId: string): boolean;
    /** BakeDesk's events that touch `from` to `to` (YYYY-MM-DD, inclusive) in `timezone`. */
    listEvents(calendarId: string, from: string, to: string, timezone: string): SavedEvent[];
    /** Adds the event; times are in `timezone`. */
    addEvent(calendarId: string, event: CalendarEvent, timezone: string): void;
    removeEvent(calendarId: string, eventId: string): void;
  };
  /** Google Maps (CAL-02). */
  maps: {
    /**
     * Google's shortest driving order through `addresses`, starting and ending at `home`, as each stop's place in
     * `addresses`. May reuse a recent answer for the same route. Throws when Google can't find one.
     */
    bestOrder(home: string, addresses: readonly string[]): number[];
  };
  /** Where a street address is (DELIVERY-01): every match, none when it isn't found, or null when the lookup can't be reached. */
  lookupAddress(address: string): { lat: number; lng: number }[] | null;
  /** Records an unexpected error where only the owner can read it (Apps Script, Executions). */
  logError(line: string): void;
  /** The baker's own Firestore, reached with the script's access (FB-04), or null when Firebase isn't set up. */
  firestore(): DocStore | null;
  /**
   * Asks GitHub to rebuild the site (BLOG-06): 'started', or 'off' when no GitHub key is saved. Throws when GitHub
   * says no, like an expired key.
   */
  startSiteDeploy(): 'started' | 'off';
}

export class ShopError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
