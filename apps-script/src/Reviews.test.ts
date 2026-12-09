import { describe, expect, it } from 'vitest';
import type { ApiResponse } from '../../src/logic/contracts';
import { reviewsListDataSchema, type ReviewSubmitInput } from '../../src/logic/reviewContracts';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

async function shop() {
  const { env, call } = await signedInShop();
  const saved = call('alerts.save', { emailOn: true, siteUrl: 'https://baker.example/Bakedesk/' });
  if (!saved.ok) throw new Error(saved.error.message);
  env.mailbox.length = 0;
  const submit = (changes: Partial<ReviewSubmitInput> = {}) =>
    handleRequest(
      JSON.stringify({ action: 'review.submit', payload: { stars: 5, name: 'Ada', review: 'Best bread in town', website: '', elapsedMs: 20_000, ...changes } }),
      env,
    );
  const list = () => reviewsListDataSchema.parse((call('reviews.list') as { data: unknown }).data).reviews;
  const storefront = () => {
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get', payload: {} }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    return storefrontDataSchema.parse(reply.data);
  };
  return { env, call, submit, list, storefront };
}

describe('review.submit (SF-R10)', () => {
  it('saves the review hidden, escapes formulas and emails the baker', async () => {
    const { env, submit, list } = await shop();
    expect(submit({ stars: 4, review: '=IMPORTXML("x")' })).toMatchObject({ ok: true, data: { sent: true } });
    expect(list()).toEqual([expect.objectContaining({ stars: 4, name: 'Ada', shown: false })]);
    expect(env.tabs.readRows('Reviews')[0]?.review).toBe('\'=IMPORTXML("x")');
    expect(env.mailbox.at(-1)?.subject).toBe('Your shop: Ada left you a review');
  });

  it('sends no email when email alerts are off', async () => {
    const { env, call, submit } = await shop();
    call('alerts.save', { emailOn: false, siteUrl: '' });
    env.mailbox.length = 0;
    expect(submit().ok).toBe(true);
    expect(env.mailbox).toHaveLength(0);
  });

  it('drops spam quietly and refuses bad stars, a second review within a minute and a full day', async () => {
    const { env, submit, list } = await shop();
    expect(submit({ website: 'http://spam' }).ok).toBe(true);
    expect(submit({ elapsedMs: 100 }).ok).toBe(true);
    expect(list()).toHaveLength(0);
    expect(errorOf(submit({ stars: 6 }))?.code).toBe('BAD_REQUEST');
    expect(submit().ok).toBe(true);
    expect(errorOf(submit({ name: 'ADA' }))?.code).toBe('RATE_LIMITED');
    const now = env.clock.now.toISOString();
    env.tabs.appendRows('Reviews', Array.from({ length: 20 }, (_, i) => ({ review_id: `r${i}`, stars: '5', name: 'X', review: 'hi', created_at: now })));
    expect(errorOf(submit({ name: 'Bea' }))?.message).toContain('a lot of reviews today');
  });

  it('refuses reviews when the baker has turned them off', async () => {
    const { call, submit } = await shop();
    const settings = call('settings.save', { values: { reviews_on: 'FALSE' } });
    if (!settings.ok) throw new Error(settings.error.message);
    expect(errorOf(submit())?.message).toContain('isn’t taking reviews');
  });
});

describe('reviews.list, reviews.show and reviews.delete (SF-R10)', () => {
  const seed = (env: Awaited<ReturnType<typeof shop>>['env'], count: number) =>
    env.tabs.appendRows(
      'Reviews',
      Array.from({ length: count }, (_, i) => ({ review_id: `r${i}`, stars: String((i % 5) + 1), name: `N${i}`, review: `Text ${i}`, shown: 'FALSE', created_at: `2026-01-0${(i % 9) + 1}T00:00:00Z` })),
    );

  it('lists best stars first and shows picked reviews on the storefront', async () => {
    const { env, call, list, storefront } = await shop();
    seed(env, 3);
    expect(list().map((row) => row.stars)).toEqual([3, 2, 1]);
    env.cache.put(STOREFRONT_CACHE_KEY, 'old', 60);
    expect(call('reviews.show', { reviewId: 'r1', shown: true }).ok).toBe(true);
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    const data = storefront();
    expect(data.shop.reviewsOn).toBe(true);
    expect(data.reviews).toEqual([{ name: 'N1', stars: 2, review: 'Text 1' }]);
  });

  it('refuses a 7th shown review and a missing one', async () => {
    const { env, call } = await shop();
    seed(env, 7);
    for (let i = 0; i < 6; i++) expect(call('reviews.show', { reviewId: `r${i}`, shown: true }).ok).toBe(true);
    expect(errorOf(call('reviews.show', { reviewId: 'r6', shown: true }))?.code).toBe('CONFLICT');
    expect(call('reviews.show', { reviewId: 'r0', shown: false }).ok).toBe(true);
    expect(call('reviews.show', { reviewId: 'r6', shown: true }).ok).toBe(true);
    expect(errorOf(call('reviews.show', { reviewId: 'nope', shown: true }))?.code).toBe('NOT_FOUND');
  });

  it('deletes a review, and hides reviews from the storefront when they are off', async () => {
    const { env, call, list, storefront } = await shop();
    seed(env, 2);
    call('reviews.show', { reviewId: 'r0', shown: true });
    call('reviews.archive', { reviewId: 'r1', archived: true });
    expect(call('reviews.delete', { reviewId: 'r1' }).ok).toBe(true);
    expect(list().map((row) => row.reviewId)).toEqual(['r0']);
    expect(errorOf(call('reviews.delete', { reviewId: 'r1' }))?.code).toBe('NOT_FOUND');
    call('settings.save', { values: { reviews_on: 'FALSE' } });
    expect(storefront()).toMatchObject({ shop: { reviewsOn: false }, reviews: [] });
  });

  it('needs the baker to be signed in', async () => {
    const { env } = await shop();
    expect(errorOf(handleRequest(JSON.stringify({ action: 'reviews.list', payload: {} }), env))?.code).toBe('UNAUTHORIZED');
  });

  it('archives a shown review, clears the storefront, restores it hidden and refuses deletion until archived', async () => {
    const { call, submit, list, storefront } = await shop();
    submit();
    const reviewId = list()[0]?.reviewId;
    expect(list()[0]).toMatchObject({ archived: false });
    expect(errorOf(call('reviews.delete', { reviewId }))?.code).toBe('CONFLICT');
    expect(call('reviews.show', { reviewId, shown: true }).ok).toBe(true);
    expect(storefront().reviews).toHaveLength(1);
    expect(call('reviews.archive', { reviewId, archived: true }).ok).toBe(true);
    expect(list()[0]).toMatchObject({ archived: true, shown: false, review: 'Best bread in town' });
    expect(storefront().reviews).toEqual([]);
    expect(errorOf(call('reviews.show', { reviewId, shown: true }))?.code).toBe('CONFLICT');
    expect(call('reviews.archive', { reviewId, archived: false }).ok).toBe(true);
    expect(list()[0]).toMatchObject({ archived: false, shown: false });
    expect(storefront().reviews).toEqual([]);
    expect(errorOf(call('reviews.delete', { reviewId }))?.code).toBe('CONFLICT');
    expect(call('reviews.archive', { reviewId, archived: true }).ok).toBe(true);
    expect(call('reviews.delete', { reviewId }).ok).toBe(true);
    expect(list()).toEqual([]);
    expect(errorOf(call('reviews.archive', { reviewId, archived: true }))?.code).toBe('NOT_FOUND');
  });

  it.each(['reviews.archive', 'reviews.delete'])('validates %s and requires a valid admin session', async (action) => {
    const { env, call } = await shop();
    for (const token of [undefined, 'wrong']) {
      expect(errorOf(handleRequest(JSON.stringify({ action, token, payload: { reviewId: 'r1', archived: true } }), env))?.code).toBe('UNAUTHORIZED');
    }
    expect(errorOf(call(action, {}))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call(action, { reviewId: 'x'.repeat(65), archived: true }))?.code).toBe('BAD_REQUEST');
    if (action === 'reviews.archive') expect(errorOf(call(action, { reviewId: 'r1', archived: 'yes' }))?.code).toBe('BAD_REQUEST');
  });
});
