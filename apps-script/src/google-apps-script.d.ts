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
}

declare const ContentService: {
  MimeType: { JSON: unknown };
  createTextOutput(content: string): GoogleAppsScript.TextOutput;
};

declare const PropertiesService: {
  getScriptProperties(): { getProperty(key: string): string | null };
};

declare const SpreadsheetApp: {
  getActiveSpreadsheet(): { getName(): string } | null;
};
