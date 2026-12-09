import { describe, expect, it } from 'vitest';
import { publicReviews, reviewSubmitPayload, sortReviews, type Review } from './reviewContracts';

const review = (reviewId: string, stars: number, createdAt: string, shown = true): Review => ({
  reviewId,
  stars,
  name: `Name ${reviewId}`,
  review: `Lovely ${reviewId}`,
  shown,
  createdAt,
});

describe('sortReviews and publicReviews (SF-R10)', () => {
  const reviews = [
    review('a', 3, '2026-01-01T00:00:00Z'),
    review('b', 5, '2026-01-01T00:00:00Z'),
    review('c', 5, '2026-02-01T00:00:00Z'),
    review('d', 1, '2026-03-01T00:00:00Z', false),
  ];

  it('puts the most stars first, then the newest', () => {
    expect(sortReviews(reviews).map((row) => row.reviewId)).toEqual(['c', 'b', 'a', 'd']);
  });

  it('shows only picked reviews, at most 6, without ids or dates', () => {
    expect(publicReviews(reviews)).toEqual([
      { name: 'Name c', stars: 5, review: 'Lovely c' },
      { name: 'Name b', stars: 5, review: 'Lovely b' },
      { name: 'Name a', stars: 3, review: 'Lovely a' },
    ]);
    const many = Array.from({ length: 8 }, (_, n) => review(`r${n}`, 4, '2026-01-01T00:00:00Z'));
    expect(publicReviews(many)).toHaveLength(6);
  });

  it('never publishes an archived review, even if its shown cell was left on', () => {
    expect(publicReviews([{ ...review('archived', 5, '2026-01-01T00:00:00Z'), archived: true }])).toEqual([]);
  });
});

describe('reviewSubmitPayload', () => {
  const base = { stars: 5, name: 'Ada', review: 'So good', website: '', elapsedMs: 9000 };

  it('takes whole stars from 1 to 5 and needs a name and review', () => {
    expect(reviewSubmitPayload.safeParse(base).success).toBe(true);
    for (const stars of [0, 6, 4.5]) expect(reviewSubmitPayload.safeParse({ ...base, stars }).success).toBe(false);
    expect(reviewSubmitPayload.safeParse({ ...base, name: ' ' }).success).toBe(false);
    expect(reviewSubmitPayload.safeParse({ ...base, review: '' }).success).toBe(false);
    expect(reviewSubmitPayload.safeParse({ ...base, review: 'x'.repeat(1001) }).success).toBe(false);
  });
});
