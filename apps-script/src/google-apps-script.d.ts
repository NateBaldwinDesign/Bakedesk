/**
 * The few Apps Script globals the shop script uses. Declared by hand to avoid another dependency;
 * add members here as new Google services are used (plan Section 0, rule 2).
 */
declare namespace GoogleAppsScript {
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
  }
  interface Spreadsheet {
    getName(): string;
    getSheetByName(name: string): Sheet | null;
    insertSheet(name: string): Sheet;
    getSpreadsheetTimeZone(): string;
  }
}

/** The OAuth client ID, written in by `npm run build:script` (tools/build-script.ts). */
declare const __GOOGLE_CLIENT_ID__: string;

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
  getScriptProperties(): { getProperty(key: string): string | null; setProperty(key: string, value: string): void };
};

declare const SpreadsheetApp: {
  getActiveSpreadsheet(): GoogleAppsScript.Spreadsheet | null;
};

declare const Session: {
  getEffectiveUser(): { getEmail(): string };
};

declare const MailApp: {
  getRemainingDailyQuota(): number;
  sendEmail(message: { to: string; subject: string; htmlBody: string; body: string; name: string; replyTo?: string }): void;
};

declare const UrlFetchApp: {
  fetch(
    url: string,
    options: { muteHttpExceptions: boolean; headers?: Record<string, string>; method?: 'get' | 'post'; contentType?: string; payload?: string },
  ): { getResponseCode(): number; getContentText(): string };
};

declare const Utilities: {
  getUuid(): string;
  base64Decode(encoded: string): number[];
  newBlob(data: number[] | string, contentType: string, name: string): unknown;
  DigestAlgorithm: { SHA_256: unknown };
  Charset: { UTF_8: unknown };
  computeDigest(algorithm: unknown, value: string, charset?: unknown): number[];
  formatDate(date: Date, timeZone: string, format: string): string;
};

interface TimeTriggerBuilder {
  onWeekDay(day: unknown): TimeTriggerBuilder;
  everyDays(days: number): TimeTriggerBuilder;
  atHour(hour: number): TimeTriggerBuilder;
  everyDays(days: number): TimeTriggerBuilder;
  inTimezone(timezone: string): TimeTriggerBuilder;
  create(): unknown;
}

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
    get(fileId: string, options: { fields: string }): { id: string; mimeType: string; trashed: boolean };
    create(resource: Record<string, unknown>, media: unknown, options: { fields: string }): { id: string };
    update(resource: Record<string, unknown>, fileId: string, media?: unknown, options?: Record<string, string>): unknown;
    list(options: { pageSize: number; fields: string; q?: string }): { files?: { id: string; name: string; createdTime: string }[] };
  };
  Permissions: {
    create(resource: { role: string; type: string; allowFileDiscovery: boolean }, fileId: string): unknown;
  };
};
