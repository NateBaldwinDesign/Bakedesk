/**
 * How Sheet cells are read and written (plan Section 4 conventions). The baker may type into the Sheet
 * by hand, so readers accept common variations ("$12", "yes", "9:00") and explain anything they can't use.
 */
import { z } from 'zod';

const blank = (text: string) => text.trim() === '';

/** Text, trimmed. */
export const textCell = z.string().transform((text) => text.trim());

/** TRUE or FALSE; also yes/no, y/n and 1/0 in any case. A blank cell is FALSE. */
export const boolCell = z.string().transform((text, ctx) => {
  const word = text.trim().toLowerCase();
  if (['true', 'yes', 'y', '1'].includes(word)) return true;
  if (['false', 'no', 'n', '0', ''].includes(word)) return false;
  ctx.addIssue({ code: 'custom', message: `"${text}" should be TRUE or FALSE` });
  return z.NEVER;
});

/** Dollars in the Sheet ("12.50", "$1,200", "12"), integer cents in code. A blank cell is null. */
export const moneyCell = z.string().transform((text, ctx) => {
  if (blank(text)) return null;
  const match = /^(-)?\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) {
    ctx.addIssue({ code: 'custom', message: `"${text}" should be an amount like 12.50` });
    return z.NEVER;
  }
  const [, minus, whole = '0', fraction = ''] = match;
  const cents = Number(whole.replace(/,/g, '')) * 100 + Number(fraction.padEnd(2, '0'));
  return minus ? -cents : cents;
});

/** A whole number ("3", "1,000"). A blank cell is null. */
export const intCell = z.string().transform((text, ctx) => {
  if (blank(text)) return null;
  const cleaned = text.trim().replace(/,/g, '');
  if (!/^-?\d+$/.test(cleaned)) {
    ctx.addIssue({ code: 'custom', message: `"${text}" should be a whole number` });
    return z.NEVER;
  }
  return Number(cleaned);
});

/** A decimal amount ("2.5", "1,000", ".5"). A blank cell is null. */
export const decimalCell = z.string().transform((text, ctx) => {
  if (blank(text)) return null;
  const cleaned = text.trim().replace(/,/g, '');
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(cleaned)) {
    ctx.addIssue({ code: 'custom', message: `"${text}" should be a number like 2.5` });
    return z.NEVER;
  }
  return Number(cleaned);
});

const isRealDate = (year: number, month: number, day: number) => {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
};

/** A calendar date as YYYY-MM-DD. A blank cell is null. */
export const dateCell = z.string().transform((text, ctx) => {
  if (blank(text)) return null;
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text.trim());
  if (!match || !isRealDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
    ctx.addIssue({ code: 'custom', message: `"${text}" should be a date like 2026-12-24` });
    return z.NEVER;
  }
  return `${match[1]}-${match[2]?.padStart(2, '0')}-${match[3]?.padStart(2, '0')}`;
});

/** A time of day as HH:MM (24-hour); "9:00" becomes "09:00". A blank cell is null. */
export const timeCell = z.string().transform((text, ctx) => {
  if (blank(text)) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
  if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) {
    ctx.addIssue({ code: 'custom', message: `"${text}" should be a time like 14:30` });
    return z.NEVER;
  }
  return `${match[1]?.padStart(2, '0')}:${match[2]}`;
});

/** Compact JSON checked against `schema`; a blank cell gives `fallback`. */
export const jsonCell = <T>(schema: z.ZodType<T>, fallback: T) =>
  z.string().transform((text, ctx): T => {
    if (blank(text)) return fallback;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'is not valid JSON' });
      return z.NEVER;
    }
    const result = schema.safeParse(parsed);
    if (!result.success) {
      ctx.addIssue({ code: 'custom', message: 'has JSON in the wrong shape' });
      return z.NEVER;
    }
    return result.data;
  });

/** Integer cents as the dollars the Sheet stores, for example 1250 → "12.50". */
export const centsToDollars = (cents: number) => {
  const sign = cents < 0 ? '-' : '';
  const abs = Math.abs(Math.round(cents));
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, '0')}`;
};

export type CellValue = string | number | boolean | null;

/** Text for one cell. Booleans become TRUE/FALSE; text that would become a formula gets an apostrophe. */
export function toCell(value: CellValue): string {
  if (value === null) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'number') return String(value);
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

/**
 * Sheets turns typed dates and times into date values. The script formats them as "yyyy-MM-dd HH:mm" in
 * the shop's timezone; this keeps only the part that means something: a time typed alone sits on
 * Google's base day, 1899-12-30, and a date typed alone sits at midnight.
 */
export function sheetDateText(formatted: string): string {
  if (formatted.startsWith('1899-12-30 ')) return formatted.slice(11);
  if (formatted.endsWith(' 00:00')) return formatted.slice(0, -6);
  return formatted;
}

/**
 * A raw Sheet value as the text the readers expect. Booleans become TRUE/FALSE and date values go
 * through `formatDate` ("yyyy-MM-dd HH:mm" in the shop's timezone) and then `sheetDateText`.
 */
export function cellText(value: unknown, formatDate: (date: Date) => string): string {
  if (value === null || value === undefined) return '';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  // Not `instanceof`: Apps Script dates may come from another realm.
  if (Object.prototype.toString.call(value) === '[object Date]') return sheetDateText(formatDate(value as Date));
  return String(value);
}

/** One message for the Log tab, naming the row and each bad cell. */
export function describeIssues(tab: string, sheetRow: number, issues: readonly z.core.$ZodIssue[]): string {
  const cells = issues.map((issue) => `${String(issue.path[0] ?? 'row')} ${issue.message}`);
  return `${tab} row ${sheetRow} was skipped: ${cells.join('; ')}.`;
}
