/**
 * The few Apps Script globals the shop script uses. Declared by hand to avoid another dependency;
 * add members here as new Google services are used (plan Section 0, rule 2).
 */
declare namespace GoogleAppsScript {
  interface DirectionFinder {
    setOrigin(address: string): DirectionFinder;
    setDestination(address: string): DirectionFinder;
    addWaypoint(address: string): DirectionFinder;
    setOptimizeWaypoints(optimize: boolean): DirectionFinder;
    setMode(mode: string): DirectionFinder;
    getDirections(): { status?: string; routes?: { waypoint_order?: number[] }[] };
  }

  namespace Events {
    interface DoPost {
      postData?: { contents: string; type: string };
      parameter?: Record<string, string>;
    }
    interface DoGet {
      parameter?: Record<string, string>;
    }
  }
  interface TextOutput {
    setMimeType(mimeType: unknown): TextOutput;
  }
  interface Range {
    getValues(): unknown[][];
    setValues(values: unknown[][]): Range;
    setNumberFormat(format: string): Range;
    clearContent(): Range;
  }
  interface Sheet {
    getLastRow(): number;
    getLastColumn(): number;
    setFrozenRows(rows: number): void;
    deleteRow(rowPosition: number): Sheet;
    getRange(row: number, column: number, rows: number, columns: number): Range;
    clearContents(): Sheet;
    protect(): Protection;
    getProtections(type: unknown): Protection[];
  }
  interface Protection {
    setWarningOnly(warningOnly: boolean): Protection;
    setDescription(description: string): Protection;
    getDescription(): string;
    remove(): void;
  }
  interface CalendarEvent {
    getId(): string;
    getTag(key: string): string | null;
    setTag(key: string, value: string): CalendarEvent;
    setTransparency(transparency: unknown): CalendarEvent;
    deleteEvent(): void;
  }
  interface CalendarEventOptions {
    description?: string;
    location?: string;
  }
  interface Calendar {
    getId(): string;
    isOwnedByMe(): boolean;
    getEvents(startTime: Date, endTime: Date): CalendarEvent[];
    getEventById(iCalId: string): CalendarEvent | null;
    createEvent(title: string, startTime: Date, endTime: Date, options?: CalendarEventOptions): CalendarEvent;
    createAllDayEvent(title: string, startDate: Date, endDate: Date, options?: CalendarEventOptions): CalendarEvent;
  }
  interface Spreadsheet {
    getId(): string;
    getName(): string;
    getSheetByName(name: string): Sheet | null;
    insertSheet(name: string): Sheet;
    getSpreadsheetTimeZone(): string;
  }
}

/** The OAuth client ID, written in by `npm run build:script` (tools/build-script.ts). */
declare const __GOOGLE_CLIENT_ID__: string;
/** `owner/name` of the site's GitHub repository, built in by tools/build-script.ts (BLOG-06). */
declare const __GITHUB_REPO__: string;

/** SHA-256 of the default theme's JSON as Node builds it, for the `checkTheme` spike (P0-S7). */
declare const __THEME_CHECK_HASH__: string;

declare const Logger: {
  log(message: string): void;
};

declare const ContentService: {
  MimeType: { JSON: unknown };
  createTextOutput(content: string): GoogleAppsScript.TextOutput;
};

declare const PropertiesService: {
  getScriptProperties(): { getProperty(key: string): string | null; setProperty(key: string, value: string): void; deleteProperty(key: string): void };
};

declare const SpreadsheetApp: {
  getActiveSpreadsheet(): GoogleAppsScript.Spreadsheet | null;
  ProtectionType: { SHEET: unknown };
};

declare const Session: {
  getEffectiveUser(): { getEmail(): string };
  getScriptTimeZone(): string;
};

declare const MailApp: {
  getRemainingDailyQuota(): number;
  sendEmail(message: { to: string; subject: string; htmlBody: string; body: string; name: string; replyTo?: string }): void;
};

declare const UrlFetchApp: {
  fetch(
    url: string,
    options: { muteHttpExceptions: boolean; headers?: Record<string, string>; method?: 'get' | 'post' | 'patch'; contentType?: string; payload?: string },
  ): { getResponseCode(): number; getContentText(): string; getBlob(): DriveBlob };
};

/** File contents as Apps Script hands them around. */
interface DriveBlob {
  setName(name: string): DriveBlob;
}

declare const Utilities: {
  getUuid(): string;
  base64Decode(encoded: string): number[];
  newBlob(data: number[] | string, contentType: string, name: string): unknown;
  DigestAlgorithm: { SHA_256: unknown };
  Charset: { UTF_8: unknown };
  computeDigest(algorithm: unknown, value: string, charset?: unknown): number[];
  formatDate(date: Date, timeZone: string, format: string): string;
  parseDate(date: string, timeZone: string, format: string): Date;
};

/** Google Calendar (CAL-01), with the full `calendar` permission. Only Google.ts uses it. */
declare const CalendarApp: {
  getDefaultCalendar(): GoogleAppsScript.Calendar;
  getCalendarById(id: string): GoogleAppsScript.Calendar | null;
  createCalendar(name: string, options?: { timeZone?: string }): GoogleAppsScript.Calendar;
  EventTransparency: { OPAQUE: unknown; TRANSPARENT: unknown };
};

interface TimeTriggerBuilder {
  onWeekDay(day: unknown): TimeTriggerBuilder;
  everyDays(days: number): TimeTriggerBuilder;
  atHour(hour: number): TimeTriggerBuilder;
  everyMinutes(minutes: number): TimeTriggerBuilder;
  everyDays(days: number): TimeTriggerBuilder;
  inTimezone(timezone: string): TimeTriggerBuilder;
  create(): unknown;
}

/** Google Maps directions, built into Apps Script (CAL-02). Only the parts BakeDesk uses. */
declare const Maps: {
  newDirectionFinder(): GoogleAppsScript.DirectionFinder;
  DirectionFinder: { Mode: { DRIVING: string } };
};

declare const ScriptApp: {
  getOAuthToken(): string;
  getProjectTriggers(): { getHandlerFunction(): string }[];
  newTrigger(functionName: string): { timeBased(): TimeTriggerBuilder };
  WeekDay: { SUNDAY: unknown };
};

/** The advanced Sheets service (Sheets API v4), turned on in appsscript.json. Only makes backup Sheets (P6-T02). */
declare const Sheets: {
  Spreadsheets: { create(resource: Record<string, unknown>): { spreadsheetId: string } };
};

declare const LockService: {
  getScriptLock(): { tryLock(timeoutMs: number): boolean; releaseLock(): void };
};

declare const CacheService: {
  getScriptCache(): {
    get(key: string): string | null;
    put(key: string, value: string, seconds: number): void;
    remove(key: string): void;
  };
};

/** The advanced Drive service (Drive API v3), turned on in appsscript.json. Used with the `drive.file` permission. */
declare const Drive: {
  Files: {
    get(fileId: string, options: { fields: string }): { id: string; mimeType: string; trashed: boolean; name?: string; ownedByMe?: boolean; parents?: string[] };
    copy(resource: { name: string; parents: string[] }, fileId: string, options: { fields: string }): { id: string };
    create(resource: Record<string, unknown>, media: unknown, options: { fields: string }): { id: string };
    update(resource: Record<string, unknown>, fileId: string, media?: unknown, options?: Record<string, string>): unknown;
    list(options: { pageSize: number; fields: string; q?: string }): { files?: { id: string; name: string; createdTime: string }[] };
  };
  Permissions: {
    create(resource: { role: string; type: string; allowFileDiscovery: boolean }, fileId: string): unknown;
  };
};
