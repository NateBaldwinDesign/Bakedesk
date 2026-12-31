import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { SCHEMA_VERSION } from '../../src/logic/schema';
import {
  adjustmentsDataSchema,
  blockedDataSchema,
  categoriesDataSchema,
  checkUpdateDataSchema,
  emailsTodayDataSchema,
  faqDataSchema,
  tagsDataSchema,
} from '../../src/logic/setupContracts';
import { ADMIN_ACTION_NAMES, handleRequest, PUBLIC_ACTION_NAMES, SCRIPT_VERSION } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { makeTestEnv, signedInShop } from './testEnv';

const errorCode = (reply: ApiResponse) => (reply.ok ? null : reply.error.code);
const errorText = (reply: ApiResponse) => (reply.ok ? '' : reply.error.message);

describe('admin actions (P2-T03)', () => {
  it('lists only the actions anyone may call as public', () => {
    expect(PUBLIC_ACTION_NAMES.sort()).toEqual([
      'auth.login',
      'auth.pairRedeem',
      'delivery.check',
      'invoice.cancel',
      'invoice.get',
      'invoice.markSent',
      'message.send',
      'order.submit',
      'ping',
      'review.submit',
      'storefront.get',
    ]);
  });

  it('refuses every admin action without a session, and with a made-up one', () => {
    const env = makeTestEnv();
    for (const action of ADMIN_ACTION_NAMES) {
      expect(errorCode(handleRequest(JSON.stringify({ action }), env)), action).toBe('UNAUTHORIZED');
      expect(errorCode(handleRequest(JSON.stringify({ action, token: 'x'.repeat(43) }), env)), action).toBe('UNAUTHORIZED');
    }
  });
});

describe('categories', () => {
  it('adds, changes and lists categories in sort order', async () => {
    const { env, call } = await signedInShop();
    const added = categoriesDataSchema.parse((call('categories.save', { category: { name: ' Cookies ' } }) as { data: unknown }).data);
    expect(added.categories).toEqual([expect.objectContaining({ name: 'Cookies', description: '', sort: 1, active: true })]);
    const cookieId = added.categories[0]!.categoryId;
    expect(cookieId).toMatch(/^cat_[a-z0-9]{10}$/);

    call('categories.save', { category: { name: 'Breads', sort: 0 } });
    call('categories.save', { category: { categoryId: cookieId, name: 'Cookies', description: 'By the dozen', active: false } });
    const list = categoriesDataSchema.parse((call('categories.list') as { data: unknown }).data);
    expect(list.categories.map((c) => [c.name, c.sort, c.active])).toEqual([['Breads', 0, true], ['Cookies', 1, false]]);
    expect(env.tabs.readRows('Categories')[0]).toMatchObject({ description: 'By the dozen', active: 'FALSE' });
  });

  it('refuses a blank name, a repeated name and an unknown ID', async () => {
    const { call } = await signedInShop();
    call('categories.save', { category: { name: 'Pies' } });
    expect(errorCode(call('categories.save', { category: { name: '  ' } }))).toBe('BAD_REQUEST');
    expect(errorText(call('categories.save', { category: { name: 'pies' } }))).toContain('already a category called pies');
    expect(errorCode(call('categories.save', { category: { categoryId: 'cat_missing', name: 'Tarts' } }))).toBe('NOT_FOUND');
  });

  it('blocks Sheet formulas and clears the storefront cache', async () => {
    const { env, call } = await signedInShop();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    call('categories.save', { category: { name: '=IMPORTXML("x")' } });
    expect(env.tabs.readRows('Categories')[0]?.name).toBe(`'=IMPORTXML("x")`);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
  });
});

describe('category order (BK-07)', () => {
  it('reorders categories and refuses a list that leaves one out', async () => {
    const { env, call } = await signedInShop();
    for (const name of ['Breads', 'Pies', 'Cookies']) call('categories.save', { category: { name } });
    const ids = categoriesDataSchema.parse((call('categories.list') as { data: unknown }).data).categories.map((c) => c.categoryId);
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const moved = categoriesDataSchema.parse((call('categories.reorder', { categoryIds: [ids[2], ids[0], ids[1]] }) as { data: unknown }).data);
    expect(moved.categories.map((c) => [c.name, c.sort])).toEqual([['Cookies', 1], ['Breads', 2], ['Pies', 3]]);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
    expect(errorCode(call('categories.reorder', { categoryIds: [ids[0], ids[1]] }))).toBe('CONFLICT');
  });
});

describe('tags (BK-07)', () => {
  const tagsOf = (reply: ApiResponse) => tagsDataSchema.parse((reply as { data: unknown }).data).tags;

  it('adds tags to the end, changes and hides them, reorders and lists them', async () => {
    const { env, call } = await signedInShop();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    call('tags.save', { tag: { name: ' Gluten free ' } });
    const two = tagsOf(call('tags.save', { tag: { name: 'Non-sourdough' } }));
    expect(two.map((t) => [t.name, t.sort, t.active])).toEqual([['Gluten free', 1, true], ['Non-sourdough', 2, true]]);
    expect(two[0]!.tagId).toMatch(/^tag_[a-z0-9]{10}$/);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);

    const hidden = tagsOf(call('tags.save', { tag: { tagId: two[0]!.tagId, name: 'Gluten free', active: false } }));
    expect(hidden[0]).toMatchObject({ active: false, sort: 1 });
    const moved = tagsOf(call('tags.reorder', { tagIds: [two[1]!.tagId, two[0]!.tagId] }));
    expect(moved.map((t) => t.name)).toEqual(['Non-sourdough', 'Gluten free']);
    expect(tagsOf(call('tags.list'))).toEqual(moved);
  });

  it('refuses a blank or repeated name, an unknown ID and an out-of-date order, and blocks Sheet formulas', async () => {
    const { env, call } = await signedInShop();
    call('tags.save', { tag: { name: 'Vegan' } });
    expect(errorCode(call('tags.save', { tag: { name: ' ' } }))).toBe('BAD_REQUEST');
    expect(errorText(call('tags.save', { tag: { name: 'vegan' } }))).toContain('already a tag called vegan');
    expect(errorCode(call('tags.save', { tag: { tagId: 'tag_missing', name: 'Nutty' } }))).toBe('NOT_FOUND');
    expect(errorCode(call('tags.reorder', { tagIds: [] }))).not.toBeNull();
    call('tags.save', { tag: { name: '@home' } });
    expect(env.tabs.readRows('Tags')[1]?.name).toBe("'@home");
  });
});

describe('FAQ', () => {
  const faqOf = (reply: ApiResponse) => faqDataSchema.parse((reply as { data: unknown }).data).faq;

  it('adds questions to the end, changes and hides them, and lists them in order', async () => {
    const { env, call } = await signedInShop();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    call('faq.save', { faq: { question: ' Do you deliver? ', answer: 'Pickup only.' } });
    const two = faqOf(call('faq.save', { faq: { question: 'Gluten free?', answer: 'Not yet.' } }));
    expect(two.map((f) => [f.question, f.sort, f.active])).toEqual([['Do you deliver?', 1, true], ['Gluten free?', 2, true]]);
    expect(two[0]!.faqId).toMatch(/^faq_[a-z0-9]{10}$/);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);

    const changed = faqOf(call('faq.save', { faq: { faqId: two[1]!.faqId, question: 'Gluten free?', answer: 'Ask us.', active: false } }));
    expect(changed[1]).toMatchObject({ answer: 'Ask us.', sort: 2, active: false });
    expect(faqOf(call('faq.list'))).toEqual(changed);
  });

  it('reorders questions and refuses a list that leaves one out', async () => {
    const { env, call } = await signedInShop();
    for (const question of ['A?', 'B?', 'C?']) call('faq.save', { faq: { question, answer: 'Yes.' } });
    const ids = faqOf(call('faq.list')).map((f) => f.faqId);
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    const moved = faqOf(call('faq.reorder', { faqIds: [ids[2], ids[0], ids[1]] }));
    expect(moved.map((f) => [f.question, f.sort])).toEqual([['C?', 1], ['A?', 2], ['B?', 3]]);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);
    expect(errorText(call('faq.reorder', { faqIds: [ids[0], ids[1]] }))).toContain('changed since');
    expect(errorCode(call('faq.reorder', { faqIds: [ids[0], ids[0], ids[1]] }))).toBe('BAD_REQUEST');
  });

  it('refuses a blank question or answer and an unknown ID, and blocks Sheet formulas', async () => {
    const { env, call } = await signedInShop();
    expect(errorCode(call('faq.save', { faq: { question: ' ', answer: 'Yes.' } }))).toBe('BAD_REQUEST');
    expect(errorCode(call('faq.save', { faq: { question: 'Why?', answer: '' } }))).toBe('BAD_REQUEST');
    expect(errorCode(call('faq.save', { faq: { faqId: 'faq_missing', question: 'Why?', answer: 'Because.' } }))).toBe('NOT_FOUND');
    call('faq.save', { faq: { question: '+1 for pie?', answer: '=HYPERLINK("x")' } });
    expect(env.tabs.readRows('Faq')[0]).toMatchObject({ question: "'+1 for pie?", answer: `'=HYPERLINK("x")` });
  });
});

describe('adjustments', () => {
  const tax = { name: 'Sales tax', kind: 'tax', mode: 'percent', amount: 8.25 };

  it('adds and lists adjustments, storing flat amounts as dollars', async () => {
    const { env, call } = await signedInShop();
    call('adjustments.save', { adjustment: tax });
    const reply = call('adjustments.save', { adjustment: { name: 'Delivery', kind: 'fee', mode: 'flat', amount: 1500, taxable: true } });
    const { adjustments } = adjustmentsDataSchema.parse((reply as { data: unknown }).data);
    expect(adjustments.map((a) => [a.name, a.amount, a.taxable])).toEqual([['Sales tax', 8.25, false], ['Delivery', 1500, true]]);
    expect(env.tabs.readRows('Adjustments').map((row) => row.amount)).toEqual(['8.25', '15.00']);
  });

  it('checks the amount, coupon code and taxable rules', async () => {
    const { call } = await signedInShop();
    const save = (changes: object) => call('adjustments.save', { adjustment: { ...tax, ...changes } });
    expect(errorText(save({ amount: 120 }))).toContain('between 0 and 100');
    expect(errorText(save({ amount: 8.12345 }))).toContain('3 decimal places');
    expect(errorText(save({ mode: 'flat', amount: 12.5 }))).toContain('whole number of cents');
    expect(errorText(save({ couponCode: 'TAX10' }))).toContain('Only discounts');
    expect(errorText(save({ kind: 'discount', couponCode: 'NO SPACES' }))).toContain('letters, numbers and dashes');
    expect(errorText(save({ kind: 'discount', couponCode: 'WELCOME', autoApply: true }))).toContain('either');

    const { adjustments } = adjustmentsDataSchema.parse((save({ kind: 'discount', couponCode: 'welcome', taxable: true }) as { data: unknown }).data);
    expect(adjustments[0]).toMatchObject({ couponCode: 'WELCOME', taxable: false });
    expect(errorText(save({ name: 'Other', kind: 'discount', couponCode: 'Welcome' }))).toContain('already uses the code WELCOME');
  });

  it('changes an existing adjustment and refuses an unknown ID', async () => {
    const { call } = await signedInShop();
    const first = adjustmentsDataSchema.parse((call('adjustments.save', { adjustment: tax }) as { data: unknown }).data);
    const adjId = first.adjustments[0]!.adjId;
    const changed = adjustmentsDataSchema.parse((call('adjustments.save', { adjustment: { ...tax, adjId, amount: 9, active: false } }) as { data: unknown }).data);
    expect(changed.adjustments).toEqual([expect.objectContaining({ adjId, amount: 9, active: false })]);
    expect(errorCode(call('adjustments.save', { adjustment: { ...tax, adjId: 'adj_missing' } }))).toBe('NOT_FOUND');
  });
});

describe('blocked dates', () => {
  it('blocks, re-labels and opens dates, listed in date order', async () => {
    const { env, call } = await signedInShop();
    env.store.set(STOREFRONT_CACHE_KEY, '{}');
    call('blocked.save', { date: '2026-12-25', reason: 'Christmas' });
    call('blocked.save', { date: '2026-12-24' });
    call('blocked.save', { date: '2026-12-25', reason: 'Closed' });
    const list = blockedDataSchema.parse((call('blocked.list') as { data: unknown }).data);
    expect(list.blockedDates).toEqual([{ date: '2026-12-24', reason: '' }, { date: '2026-12-25', reason: 'Closed' }]);
    expect(env.store.has(STOREFRONT_CACHE_KEY)).toBe(false);

    const opened = blockedDataSchema.parse((call('blocked.save', { date: '2026-12-24', remove: true }) as { data: unknown }).data);
    expect(opened.blockedDates).toEqual([{ date: '2026-12-25', reason: 'Closed' }]);
    expect(env.sheet.get('BlockedDates')?.rows).toHaveLength(1);
  });

  it('refuses a date that does not exist', async () => {
    const { call } = await signedInShop();
    expect(errorText(call('blocked.save', { date: '2026-02-30' }))).toContain('not a real date');
    expect(errorCode(call('blocked.save', { date: 'Dec 25' }))).toBe('BAD_REQUEST');
  });
});

describe('system.checkUpdate', () => {
  it('reports the script and Sheet versions, and whether setup has work to do', async () => {
    const { env, call } = await signedInShop();
    const fresh = checkUpdateDataSchema.parse((call('system.checkUpdate') as { data: unknown }).data);
    expect(fresh).toEqual({ scriptVersion: SCRIPT_VERSION, schemaVersion: SCHEMA_VERSION, sheetSchemaVersion: String(SCHEMA_VERSION), sheetNeedsSetup: false });

    env.sheet.delete('Faq');
    expect(checkUpdateDataSchema.parse((call('system.checkUpdate') as { data: unknown }).data).sheetNeedsSetup).toBe(true);
  });
});

describe('emails.today', () => {
  it('reports how many customer emails Gmail still allows today, to a signed-in baker only', async () => {
    const { env, call } = await signedInShop();
    env.mailQuota = 12;
    expect(emailsTodayDataSchema.parse((call('emails.today') as { data: unknown }).data)).toEqual({ left: 12 });
    env.mailQuota = -1;
    expect(emailsTodayDataSchema.parse((call('emails.today') as { data: unknown }).data)).toEqual({ left: 0 });
    expect(ADMIN_ACTION_NAMES).toContain('emails.today');
  });
});
