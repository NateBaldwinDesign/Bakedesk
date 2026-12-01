import { describe, expect, it } from 'vitest';
import type { FormQuestion } from './orderContracts';
import { questionsFor } from './questions';

const question = (questionId: string, scope: FormQuestion['scope'], scopeIds: string[] = []): FormQuestion => ({
  questionId,
  label: questionId,
  type: 'text',
  options: [],
  required: false,
  scope,
  scopeIds,
});

describe('questionsFor', () => {
  const questions = [question('every', 'all'), question('cake', 'good', ['g-cake']), question('bread', 'category', ['c-bread'])];
  const ids = (goods: { goodId: string; categoryId: string }[]) => questionsFor(questions, goods).map((q) => q.questionId);

  it('asks shop-wide questions always, and the others only when a matching good is in the request', () => {
    expect(ids([])).toEqual(['every']);
    expect(ids([{ goodId: 'g-cookie', categoryId: 'c-sweet' }])).toEqual(['every']);
    expect(ids([{ goodId: 'g-cake', categoryId: 'c-sweet' }])).toEqual(['every', 'cake']);
    expect(ids([{ goodId: 'g-rye', categoryId: 'c-bread' }, { goodId: 'g-cake', categoryId: '' }])).toEqual(['every', 'cake', 'bread']);
  });

  it('never asks a question for goods or categories when its list is empty', () => {
    expect(questionsFor([question('lost', 'good')], [{ goodId: 'g1', categoryId: 'c1' }])).toEqual([]);
  });
});
