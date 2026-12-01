/** Which order-form questions to ask, shared by the request form, the order editor and the shop script (P5-T02). */
import type { FormQuestion } from './orderContracts';

export interface QuestionGood {
  goodId: string;
  categoryId: string;
}

/** Shop-wide questions, plus those for a good or category that is in the order, in their original order. */
export function questionsFor<Q extends FormQuestion>(questions: readonly Q[], goods: readonly QuestionGood[]): Q[] {
  return questions.filter((question) => {
    switch (question.scope) {
      case 'all':
        return true;
      case 'good':
        return goods.some((good) => question.scopeIds.includes(good.goodId));
      case 'category':
        return goods.some((good) => good.categoryId !== '' && question.scopeIds.includes(good.categoryId));
    }
  });
}
