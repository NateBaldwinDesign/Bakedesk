import { describe, expect, it } from 'vitest';
import { DEFAULT_THANK_YOU, fillThankYou, firstName, orderItemsText, thankYouProblem } from './thankYouTemplate';

describe('thank-you wording (DELIVERY-01)', () => {
  it.each([
    [[], 'your order'],
    [['Sourdough'], 'Sourdough'],
    [['Sourdough', ' Sourdough '], 'Sourdough'],
    [['Sourdough', 'Brownies'], 'Sourdough and Brownies'],
    [['A', 'B', 'C'], 'A, B and C'],
    [['Sourdough', 'Cinnamon Rolls', 'C', 'D', 'E'], 'Sourdough, Cinnamon Rolls and 3 more'],
  ])('lists %j', (names, text) => expect(orderItemsText(names)).toBe(text));

  it('fills in known names once, leaving a customer’s own braces alone', () => {
    const facts = { customerFirstName: '{shopName}', orderItems: 'Pie', shopName: 'Crumb & Co' };
    expect(fillThankYou('{customerFirstName}: {orderItems} from {shopName}', facts)).toBe('{shopName}: Pie from Crumb & Co');
  });

  it('refuses unknown fill-ins and lone braces, and accepts the original wording', () => {
    expect(thankYouProblem('Hi {name}')).toContain('{name}');
    expect(thankYouProblem('Hi {customerFirstName')).toContain('without its partner');
    expect(thankYouProblem(DEFAULT_THANK_YOU.subject + DEFAULT_THANK_YOU.message)).toBeNull();
  });

  it('uses the first name, or neighbor for a blank one', () => {
    expect([firstName(' Ada  Baker '), firstName(' ')]).toEqual(['Ada', 'neighbor']);
  });
});
