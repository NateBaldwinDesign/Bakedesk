import { describe, expect, it } from 'vitest';
import { invoiceEmail, orderLink, paymentEmail, type EmailLook } from './Notify';

const look: EmailLook = {
  shopName: 'Crumb & Co',
  accent: '#4f5d2f',
  textOnAccent: '#fafaf5',
  text: '#1c1d18',
  border: '#c9cabd',
  replyTo: 'hello@crumb.example',
};
const LINK = `https://baker.github.io/Bakedesk/#/i/${'T'.repeat(32)}`;

describe('customer emails (P5-T04)', () => {
  it('builds the invoice email in the shop’s colors, with the amount due and a pay button', () => {
    const email = invoiceEmail(look, {
      customerName: 'Ada <b>Lovelace</b>',
      orderNumber: '2026-0001',
      total: 3000,
      amountDue: 1500,
      dueDate: '2026-12-19',
      link: LINK,
    });
    expect(email.subject).toBe('Your invoice for order 2026-0001 from Crumb & Co');
    expect(email.htmlBody).toContain('background:#4f5d2f;color:#fafaf5');
    expect(email.htmlBody).toContain('Crumb &amp; Co');
    expect(email.htmlBody).toContain('Ada &lt;b&gt;Lovelace&lt;/b&gt;');
    expect(email.htmlBody).not.toContain('<b>Lovelace');
    expect(email.htmlBody).toContain(`href="${LINK}"`);
    expect(email.htmlBody).toContain('View and pay');
    expect(email.htmlBody).toContain('Saturday, December 19');
    expect(email.body).toContain('Total: $30.00');
    expect(email.body).toContain('Due now: $15.00');
    expect(email.body).toContain(LINK);
  });

  it('leaves out the amount due and day when there are none', () => {
    const email = invoiceEmail(look, { customerName: 'Ada', orderNumber: '7', total: 3000, amountDue: 0, dueDate: null, link: LINK });
    expect(email.body).not.toContain('Due now');
    expect(email.body).not.toContain('For ');
    expect(email.htmlBody).toContain('View your order');
  });

  it('builds the payment email with the balance, or Paid in full', () => {
    const part = paymentEmail(look, { customerName: 'Ada', orderNumber: '7', amount: 1500, paid: 1500, balance: 1500, link: LINK });
    expect(part.subject).toBe('Payment received for order 7 from Crumb & Co');
    expect(part.body).toContain('We got your payment of $15.00');
    expect(part.body).toContain('Balance due: $15.00');
    expect(part.htmlBody).toContain('View your order and receipt');
    const full = paymentEmail(look, { customerName: 'Ada', orderNumber: '7', amount: 1500, paid: 3000, balance: 0, link: LINK });
    expect(full.body).toContain('Paid in full');
  });

  it('keeps line breaks out of the subject', () => {
    const email = paymentEmail({ ...look, shopName: 'Crumb\r\nBcc: x@y.z' }, { customerName: 'A', orderNumber: '7', amount: 1, paid: 1, balance: 0, link: LINK });
    expect(email.subject).not.toMatch(/[\r\n]/);
  });

  it('builds the order link from the site address', () => {
    expect(orderLink('https://baker.github.io/Bakedesk/', 'abc')).toBe('https://baker.github.io/Bakedesk/#/i/abc');
  });
});
