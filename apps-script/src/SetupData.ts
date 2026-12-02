/** Setup data the baker edits in More: categories, FAQ, adjustments and blocked dates (plan Section 6; D-033). */
import { z } from 'zod';
import {
  adjustmentSavePayload,
  blockedSavePayload,
  categoriesReorderPayload,
  categorySavePayload,
  faqReorderPayload,
  faqSavePayload,
  tagSavePayload,
  tagsReorderPayload,
  type AdjustmentRecord,
  type AdjustmentsData,
  type BlockedData,
  type CategoriesData,
  type CategoryRecord,
  type CheckUpdateData,
  type FaqData,
  type FaqRecord,
  type TagRecord,
  type TagsData,
} from '../../src/logic/setupContracts';
import { defaultSettings, missingColumns, SCHEMA_VERSION, TAB_NAMES, TABS } from '../../src/logic/schema';
import { boolCell, centsToDollars, dateCell, intCell, moneyCell, textCell, toCell } from '../../src/logic/sheetCells';
import { ShopError, type ShopEnv } from './Env';
import { clearStorefrontCache, readSettings } from './Settings';
import { appendRow, logLine, logSkipped, newId, parsePayload, readTable, updateRow } from './Table';

const stamp = (env: ShopEnv) => env.now().toISOString();
const sameText = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/* ---------- Categories ---------- */

const categoryRow = z.object({
  category_id: textCell,
  name: textCell,
  description: textCell,
  sort: intCell,
  active: boolCell,
});

function readCategories(env: ShopEnv): CategoryRecord[] {
  const read = readTable(env, 'Categories', categoryRow);
  logSkipped(env, 'categories.list', read);
  return read.rows
    .filter((row) => row.category_id !== '')
    .map((row) => ({ categoryId: row.category_id, name: row.name, description: row.description, sort: row.sort ?? 0, active: row.active }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export const listCategories = (env: ShopEnv): CategoriesData => ({ categories: readCategories(env) });

export function saveCategory(payload: unknown, env: ShopEnv): CategoriesData {
  const { category } = parsePayload(categorySavePayload, payload);
  env.withLock(() => {
    const existing = readCategories(env);
    if (category.categoryId && !existing.some((c) => c.categoryId === category.categoryId)) {
      throw new ShopError('NOT_FOUND', 'That category is no longer in the Sheet. Refresh and try again.');
    }
    if (existing.some((c) => c.categoryId !== category.categoryId && sameText(c.name, category.name))) {
      throw new ShopError('BAD_REQUEST', `There is already a category called ${category.name}.`);
    }
    const values = { name: category.name, description: category.description, active: category.active, updated_at: stamp(env) };
    if (category.categoryId) {
      updateRow(env, 'Categories', 'category_id', category.categoryId, {
        ...values,
        ...(category.sort === undefined ? {} : { sort: category.sort }),
      });
    } else {
      const sort = category.sort ?? existing.reduce((max, c) => Math.max(max, c.sort + 1), 1);
      appendRow(env, 'Categories', { ...values, category_id: newId(env, 'cat'), sort, created_at: stamp(env) });
    }
  });
  clearStorefrontCache(env);
  return listCategories(env);
}

/**
 * A new order must list exactly the rows there are now, so a change made on another device isn't lost.
 */
function checkNewOrder(existing: string[], ids: string[], what: string): void {
  if (new Set(ids).size !== ids.length) throw new ShopError('BAD_REQUEST', `A ${what} appears twice in the new order.`);
  if (existing.length !== ids.length || !existing.every((id) => ids.includes(id))) {
    throw new ShopError('CONFLICT', `Your ${what}s have changed since you opened this screen. Refresh and try again.`);
  }
}

export function reorderCategories(payload: unknown, env: ShopEnv): CategoriesData {
  const { categoryIds } = parsePayload(categoriesReorderPayload, payload);
  env.withLock(() => {
    checkNewOrder(readCategories(env).map((c) => c.categoryId), categoryIds, 'category');
    categoryIds.forEach((id, index) => updateRow(env, 'Categories', 'category_id', id, { sort: index + 1, updated_at: stamp(env) }));
  });
  clearStorefrontCache(env);
  return listCategories(env);
}

/* ---------- Tags ---------- */

const tagRow = z.object({ tag_id: textCell, name: textCell, sort: intCell, active: boolCell });

function readTags(env: ShopEnv): TagRecord[] {
  const read = readTable(env, 'Tags', tagRow);
  logSkipped(env, 'tags.list', read);
  return read.rows
    .filter((row) => row.tag_id !== '')
    .map((row) => ({ tagId: row.tag_id, name: row.name, sort: row.sort ?? 0, active: row.active }))
    .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

export const listTags = (env: ShopEnv): TagsData => ({ tags: readTags(env) });

export function saveTag(payload: unknown, env: ShopEnv): TagsData {
  const { tag } = parsePayload(tagSavePayload, payload);
  env.withLock(() => {
    const existing = readTags(env);
    if (tag.tagId && !existing.some((t) => t.tagId === tag.tagId)) {
      throw new ShopError('NOT_FOUND', 'That tag is no longer in the Sheet. Refresh and try again.');
    }
    if (existing.some((t) => t.tagId !== tag.tagId && sameText(t.name, tag.name))) {
      throw new ShopError('BAD_REQUEST', `There is already a tag called ${tag.name}.`);
    }
    const values = { name: tag.name, active: tag.active, updated_at: stamp(env) };
    if (tag.tagId) {
      updateRow(env, 'Tags', 'tag_id', tag.tagId, values);
    } else {
      const sort = existing.reduce((max, t) => Math.max(max, t.sort + 1), 1);
      appendRow(env, 'Tags', { ...values, tag_id: newId(env, 'tag'), sort, created_at: stamp(env) });
    }
  });
  clearStorefrontCache(env);
  return listTags(env);
}

export function reorderTags(payload: unknown, env: ShopEnv): TagsData {
  const { tagIds } = parsePayload(tagsReorderPayload, payload);
  env.withLock(() => {
    checkNewOrder(readTags(env).map((t) => t.tagId), tagIds, 'tag');
    tagIds.forEach((id, index) => updateRow(env, 'Tags', 'tag_id', id, { sort: index + 1, updated_at: stamp(env) }));
  });
  clearStorefrontCache(env);
  return listTags(env);
}

/* ---------- FAQ ---------- */

const faqRow = z.object({ faq_id: textCell, question: textCell, answer: textCell, sort: intCell, active: boolCell });

function readFaq(env: ShopEnv): FaqRecord[] {
  const read = readTable(env, 'Faq', faqRow);
  logSkipped(env, 'faq.list', read);
  return read.rows
    .filter((row) => row.faq_id !== '')
    .map((row) => ({ faqId: row.faq_id, question: row.question, answer: row.answer, sort: row.sort ?? 0, active: row.active }))
    .sort((a, b) => a.sort - b.sort);
}

export const listFaq = (env: ShopEnv): FaqData => ({ faq: readFaq(env) });

export function saveFaq(payload: unknown, env: ShopEnv): FaqData {
  const { faq } = parsePayload(faqSavePayload, payload);
  env.withLock(() => {
    const existing = readFaq(env);
    const values = { question: faq.question, answer: faq.answer, active: faq.active, updated_at: stamp(env) };
    if (faq.faqId) {
      if (!existing.some((f) => f.faqId === faq.faqId)) {
        throw new ShopError('NOT_FOUND', 'That question is no longer in the Sheet. Refresh and try again.');
      }
      updateRow(env, 'Faq', 'faq_id', faq.faqId, values);
    } else {
      const sort = existing.reduce((max, f) => Math.max(max, f.sort + 1), 1);
      appendRow(env, 'Faq', { ...values, faq_id: newId(env, 'faq'), sort, created_at: stamp(env) });
    }
  });
  clearStorefrontCache(env);
  return listFaq(env);
}

export function reorderFaq(payload: unknown, env: ShopEnv): FaqData {
  const { faqIds } = parsePayload(faqReorderPayload, payload);
  if (new Set(faqIds).size !== faqIds.length) throw new ShopError('BAD_REQUEST', 'A question appears twice in the new order.');
  env.withLock(() => {
    const existing = readFaq(env).map((f) => f.faqId);
    if (existing.length !== faqIds.length || !existing.every((id) => faqIds.includes(id))) {
      throw new ShopError('CONFLICT', 'The questions have changed since you opened this screen. Refresh and try again.');
    }
    faqIds.forEach((id, index) => {
      updateRow(env, 'Faq', 'faq_id', id, { sort: index + 1, updated_at: stamp(env) });
    });
  });
  clearStorefrontCache(env);
  return listFaq(env);
}

/* ---------- Adjustments ---------- */

const adjustmentRow = z.object({
  adj_id: textCell,
  name: textCell,
  kind: z.enum(['tax', 'fee', 'discount']),
  mode: z.enum(['flat', 'percent']),
  amount: textCell,
  taxable: boolCell,
  coupon_code: textCell,
  active: boolCell,
  auto_apply: boolCell,
});

function amountFromSheet(mode: 'flat' | 'percent', text: string): number | null {
  if (mode === 'flat') {
    const parsed = moneyCell.safeParse(text);
    return parsed.success ? parsed.data : null;
  }
  const value = Number(text.trim().replace(/%$/, ''));
  return text.trim() !== '' && Number.isFinite(value) ? value : null;
}

function readAdjustments(env: ShopEnv): AdjustmentRecord[] {
  const read = readTable(env, 'Adjustments', adjustmentRow);
  logSkipped(env, 'adjustments.list', read);
  return read.rows
    .filter((row) => row.adj_id !== '')
    .flatMap((row) => {
      const amount = amountFromSheet(row.mode, row.amount);
      if (amount === null || amount < 0) {
        logLine(env, 'warn', 'adjustments.list', `Adjustments: "${row.name}" has an amount BakeDesk can't read ("${row.amount}"), so it was skipped.`);
        return [];
      }
      return [{
        adjId: row.adj_id,
        name: row.name,
        kind: row.kind,
        mode: row.mode,
        amount,
        taxable: row.kind === 'fee' && row.taxable,
        couponCode: row.coupon_code.toUpperCase(),
        active: row.active,
        autoApply: row.auto_apply,
      }];
    });
}

export const listAdjustments = (env: ShopEnv): AdjustmentsData => ({ adjustments: readAdjustments(env) });

type AdjustmentInput = z.infer<typeof adjustmentSavePayload>['adjustment'];

function checkAdjustment(input: AdjustmentInput, others: AdjustmentRecord[]): void {
  const refuse = (message: string) => {
    throw new ShopError('BAD_REQUEST', message);
  };
  if (input.mode === 'percent') {
    if (input.amount > 100) refuse('A percent must be between 0 and 100.');
    if (Math.round(input.amount * 1000) !== input.amount * 1000) refuse('Use at most 3 decimal places for a percent, like 8.875.');
  } else if (!Number.isInteger(input.amount) || input.amount > 1_000_000) {
    refuse('A flat amount must be a whole number of cents, up to $10,000.');
  }
  if (input.couponCode !== '') {
    if (input.kind !== 'discount') refuse('Only discounts can have a coupon code.');
    if (!/^[A-Z0-9-]{3,20}$/.test(input.couponCode)) refuse('A coupon code uses 3 to 20 letters, numbers and dashes.');
    if (input.autoApply) refuse('A discount either applies to every order or needs a coupon code, not both.');
    const clash = others.find((other) => other.couponCode === input.couponCode);
    if (clash) refuse(`${clash.name} already uses the code ${input.couponCode}.`);
  }
}

export function saveAdjustment(payload: unknown, env: ShopEnv): AdjustmentsData {
  const { adjustment } = parsePayload(adjustmentSavePayload, payload);
  env.withLock(() => {
    const existing = readAdjustments(env);
    if (adjustment.adjId && !existing.some((a) => a.adjId === adjustment.adjId)) {
      throw new ShopError('NOT_FOUND', 'That adjustment is no longer in the Sheet. Refresh and try again.');
    }
    checkAdjustment(adjustment, existing.filter((a) => a.adjId !== adjustment.adjId));
    const values = {
      name: adjustment.name,
      kind: adjustment.kind,
      mode: adjustment.mode,
      amount: adjustment.mode === 'flat' ? centsToDollars(adjustment.amount) : String(adjustment.amount),
      taxable: adjustment.kind === 'fee' && adjustment.taxable,
      coupon_code: adjustment.couponCode,
      active: adjustment.active,
      auto_apply: adjustment.autoApply,
      updated_at: stamp(env),
    };
    if (adjustment.adjId) updateRow(env, 'Adjustments', 'adj_id', adjustment.adjId, values);
    else appendRow(env, 'Adjustments', { ...values, adj_id: newId(env, 'adj'), created_at: stamp(env) });
  });
  clearStorefrontCache(env);
  return listAdjustments(env);
}

/* ---------- Blocked dates ---------- */

const blockedRow = z.object({ date: dateCell, reason: textCell });

function readBlocked(env: ShopEnv) {
  const read = readTable(env, 'BlockedDates', blockedRow);
  logSkipped(env, 'blocked.list', read);
  return read.rows.flatMap((row) => (row.date ? [{ date: row.date, reason: row.reason }] : []));
}

export const listBlocked = (env: ShopEnv): BlockedData => ({
  blockedDates: readBlocked(env).sort((a, b) => a.date.localeCompare(b.date)),
});

export function saveBlocked(payload: unknown, env: ShopEnv): BlockedData {
  const input = parsePayload(blockedSavePayload, payload);
  if (!dateCell.safeParse(input.date).success) {
    throw new ShopError('BAD_REQUEST', `${input.date} is not a real date.`);
  }
  env.withLock(() => {
    // Row positions come from the raw rows, so a blank or damaged row above doesn't shift them.
    const rows = env.tabs.readRows('BlockedDates');
    const index = rows.findIndex((row) => dateCell.safeParse(row.date ?? '').data === input.date);
    if (input.remove) {
      if (index >= 0) env.tabs.deleteRow('BlockedDates', index);
    } else if (index >= 0) {
      env.tabs.updateCells('BlockedDates', index, { reason: toCell(input.reason) });
    } else {
      appendRow(env, 'BlockedDates', { date: input.date, reason: input.reason });
    }
  });
  clearStorefrontCache(env);
  return listBlocked(env);
}

/* ---------- System ---------- */

export function checkUpdate(env: ShopEnv, scriptVersion: string): CheckUpdateData {
  const tabMissingSomething = TAB_NAMES.some((tab) => {
    const headers = env.tabs.headers(tab);
    return headers === null || missingColumns(headers, TABS[tab]).length > 0;
  });
  const settings = tabMissingSomething ? {} : readSettings(env);
  const wantedKeys = defaultSettings({ businessName: '', timezone: '', scriptVersion }).map((row) => row.key);
  return {
    scriptVersion,
    schemaVersion: SCHEMA_VERSION,
    sheetSchemaVersion: settings.schema_version ?? '',
    sheetNeedsSetup: tabMissingSomething || wantedKeys.some((key) => !(key in settings)),
  };
}
