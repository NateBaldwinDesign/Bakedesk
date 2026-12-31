import { describe, expect, it } from 'vitest';
import type { ModeRoles } from './contracts';
import {
  DEFAULT_EMAIL_SIGNOFF,
  build,
  dropOrderEmail,
  emailChoices,
  emailLookFrom,
  invoiceEmail,
  paymentEmail,
  paymentNotReceivedEmail,
  thankYouEmail,
  updatedInvoiceEmail,
  previewEmail,
  reminderEmail,
  requestReceivedEmail,
  testOrderLook,
  TEST_ORDER_NOTE,
  type EmailLook,
} from './email';

/** Every role a distinct, recognizable color: light roles start #1…, dark roles #2…. */
function roles(prefix: '1' | '2'): ModeRoles {
  const names = [
    'background', 'raised', 'floating', 'text', 'textSubtle', 'textHeading', 'textDisabled', 'border', 'borderStrong',
    'accent', 'accentHover', 'accentActive', 'textOnAccent', 'accentTint', 'accentTintHover', 'accentText',
    'error', 'errorBackground', 'errorBorder', 'textOnError', 'success', 'successBackground', 'successBorder', 'textOnSuccess',
    'warning', 'warningBackground', 'warningBorder', 'textOnWarning', 'info', 'infoBackground', 'infoBorder', 'textOnInfo',
  ] as const;
  return Object.fromEntries(names.map((name, i) => [name, `#${prefix}${String(i).padStart(5, '0')}`])) as unknown as ModeRoles;
}
const light = roles('1');
const dark = roles('2');
const theme = { light, dark };
const LOGO_ID = 'a'.repeat(30);

const settings = {
  business_name: 'Crumb & Co',
  contact_email: 'hello@crumb.example',
  contact_phone: '555 0100',
  social_links_json: JSON.stringify([{ label: 'Instagram', url: 'https://instagram.com/crumb' }, { label: 'Bad', url: 'javascript:alert(1)' }]),
  logo_file_id: LOGO_ID,
};
const look: EmailLook = emailLookFrom(theme, settings);
const LINK = `https://baker.github.io/Bakedesk/#/i/${'T'.repeat(32)}`;

describe('emailChoices', () => {
  it('defaults to a soft band, accent buttons and “Thank you”', () => {
    expect(emailChoices({})).toEqual({ headerColor: 'soft', buttonColor: 'accent', headerStyle: 'band', headerLogo: '', headerLogoHeight: 96, headerLogoAlign: 'left', signoff: DEFAULT_EMAIL_SIGNOFF, background: 'page' });
    expect(DEFAULT_EMAIL_SIGNOFF).toBe('Thank you');
  });

  it('keeps a blank sign-off blank and ignores unknown choices', () => {
    const choices = emailChoices({ email_signoff: '  ', email_header_color: 'purple', email_button_color: 'contrast', email_header_style: 'plain' });
    expect(choices).toEqual({ headerColor: 'soft', buttonColor: 'contrast', headerStyle: 'plain', headerLogo: '', headerLogoHeight: 96, headerLogoAlign: 'left', signoff: '', background: 'page' });
  });

  it.each(['', '31', '193', '96.5', 'Infinity', '96px', '"><img src=x>'])('uses safe defaults for invalid saved logo height "%s" and alignment', (height) => {
    expect(emailChoices({ email_header_logo_height: height, email_header_logo_align: 'right' })).toMatchObject({
      headerLogoHeight: 96, headerLogoAlign: 'left',
    });
  });
});

describe('emailLookFrom', () => {
  it('paints the page behind the card in the chosen background', () => {
    expect(look.light.page).toBe(light.background);
    expect(look.dark.page).toBe(dark.background);
    const soft = emailLookFrom(theme, { email_background: 'soft' });
    expect([soft.light.page, soft.dark.page]).toEqual([light.accentTint, dark.accentTint]);
    const accent = emailLookFrom(theme, { email_background: 'accent' });
    expect([accent.light.page, accent.dark.page]).toEqual([light.accent, dark.accent]);
  });

  it('uses a custom background as typed in light mode and a dark blend of it in dark mode', () => {
    const custom = emailLookFrom({ light, dark: { ...dark, background: '#000000' } }, { email_background: '#C8E0F0' });
    expect(custom.light.page).toBe('#C8E0F0');
    // A fifth of the custom color over the dark page color.
    expect(custom.dark.page).toBe('#282d30');
    expect(emailChoices({ email_background: '#C8E0F0' }).background).toBe('#C8E0F0');
    expect(emailChoices({ email_background: 'red' }).background).toBe('page');
    expect(emailChoices({ email_background: '#abc' }).background).toBe('page');
  });

  it('takes both modes’ colors from the shop theme for each swatch', () => {
    expect(look.light.headerBg).toBe(light.accentTint);
    expect(look.light.headerText).toBe(light.accentText);
    expect(look.dark.headerBg).toBe(dark.accentTint);
    expect(look.light.buttonBg).toBe(light.accent);
    expect(look.dark.buttonText).toBe(dark.textOnAccent);
    const strong = emailLookFrom(theme, { email_header_color: 'accent', email_button_color: 'contrast' });
    expect(strong.light.headerBg).toBe(light.accent);
    expect(strong.light.buttonBg).toBe(light.text);
    expect(strong.dark.buttonText).toBe(dark.background);
  });

  it('keeps only safe contact details and https social links', () => {
    expect(look.logoUrl).toContain(LOGO_ID);
    expect(look.contactEmail).toBe('hello@crumb.example');
    expect(look.socialLinks).toEqual([{ label: 'Instagram', url: 'https://instagram.com/crumb' }]);
    expect(emailLookFrom(theme, { contact_email: 'not an email', social_links_json: '{oops' })).toMatchObject({ contactEmail: '', replyTo: '', socialLinks: [] });
  });

  it('falls back to “Your shop” when there is no shop name', () => {
    expect(emailLookFrom(theme, {}).shopName).toBe('Your shop');
  });
});

describe('build', () => {
  const email = invoiceEmail(look, { customerName: 'Ada <b>Lovelace</b>', orderNumber: '2026-0006', total: 3000, amountDue: 1500, dueDate: '2026-12-19', link: LINK });

  it.each(['logo', 'header', 'header2'] as const)('uses the chosen %s as the heading with escaped shop-name alt text', (headerLogo) => {
    const files = { logo_file_id: LOGO_ID, header_logo_file_id: 'b'.repeat(30), header_logo_2_file_id: 'c'.repeat(30) };
    const ids = { logo: files.logo_file_id, header: files.header_logo_file_id, header2: files.header_logo_2_file_id };
    for (const headerStyle of ['band', 'plain']) {
      const branded = emailLookFrom(theme, { ...settings, ...files, email_header_logo: headerLogo, email_header_style: headerStyle });
      const sample = previewEmail(branded, 'invoice');
      const header = sample.htmlBody.split('<tr><td class="bd-pad bd-text"')[0];
      expect(header).toContain(`<img src="https://drive.google.com/thumbnail?id=${ids[headerLogo]}&amp;sz=w1000" alt="Crumb &amp; Co"`);
      expect(header).not.toContain('<p style="margin:0;font-family:');
      expect(header).toContain('max-width:100%');
      expect(header).toContain('height:96px');
      expect(sample.htmlBody).toContain(`id=${LOGO_ID}&amp;sz=w1000`);
      expect(sample.subject).toContain('Crumb & Co:');
      expect(sample.body).toContain('Crumb & Co');
      expect(previewEmail(branded, 'alert').htmlBody).toContain(`id=${ids[headerLogo]}&amp;sz=w1000`);
    }
  });

  it.each(['band', 'plain'])('resizes and aligns only the heading logo in the %s style', (style) => {
    for (const height of [32, 144, 192]) {
      for (const align of ['left', 'center']) {
        const branded = emailLookFrom(theme, {
          ...settings, email_header_logo: 'logo', email_header_style: style,
          email_header_logo_height: String(height), email_header_logo_align: align,
        });
        for (const sample of ['invoice', 'alert'] as const) {
          const out = previewEmail(branded, sample);
          const header = out.htmlBody.split('<tr><td class="bd-pad bd-text"')[0];
          expect(header).toContain(`height="${height}"`);
          expect(header).toContain(`height:${height}px`);
          expect(header).toContain('width:auto;max-width:100%');
          expect(header).toContain('object-fit:contain');
          expect(header).toContain(`align="${align}"`);
          expect(header).toContain(`margin:${align === 'center' ? '0 auto' : '0'}`);
          expect(header).toContain('alt="Crumb &amp; Co"');
          expect(out.htmlBody).toContain('width="64" height="64"');
          expect(out.htmlBody).toContain('text-align:left');
        }
      }
    }
  });

  it('keeps the text fallback left-aligned even when a missing logo was centered', () => {
    const branded = emailLookFrom(theme, {
      business_name: 'Crumb', email_header_logo: 'header',
      email_header_logo_height: '144', email_header_logo_align: 'center',
    });
    const header = previewEmail(branded, 'invoice').htmlBody.split('<tr><td class="bd-pad bd-text"')[0];
    expect(header).not.toContain('align="center" class="bd-pad bd-header"');
    expect(header).not.toContain('height="144"');
    expect(header).toContain('Crumb</p>');
  });

  it.each(['', 'not-a-file-id', 'https://example.com/logo.png'])('shows the shop name when the selected logo is missing or invalid (%s)', (fileId) => {
    const branded = emailLookFrom(theme, { ...settings, email_header_logo: 'header', header_logo_file_id: fileId });
    const header = previewEmail(branded, 'invoice').htmlBody.split('<tr><td class="bd-pad bd-text"')[0];
    expect(header).not.toContain('<img');
    expect(header).toContain('Crumb &amp; Co</p>');
    expect(emailChoices({ email_header_logo: 'unknown' }).headerLogo).toBe('');
  });

  it('starts every subject with the shop name', () => {
    expect(email.subject).toBe('Crumb & Co: Invoice 2026-0006');
    expect(build(look, 'Hello\r\nBcc: x@y.z', { greeting: '', intro: 'x', rows: [], button: '', link: '' }).subject).toBe('Crumb & Co: Hello Bcc: x@y.z');
  });

  it('puts the shop name at the top and the logo, contact details and social links in the footer', () => {
    const html = email.htmlBody;
    const name = html.indexOf('Crumb &amp; Co');
    const logo = html.indexOf(`<img src="https://`);
    expect(name).toBeGreaterThan(-1);
    expect(logo).toBeGreaterThan(name);
    expect(html).toContain('alt="Crumb &amp; Co"');
    expect(html).toContain('href="mailto:hello@crumb.example"');
    expect(html).toContain('href="tel:5550100"');
    expect(html).toContain('href="https://instagram.com/crumb"');
    expect(html).toContain('Questions? Just reply to this email.');
    expect(html).toContain('Thank you');
  });

  it('uses the app’s fonts and a dark version for email apps that support it', () => {
    const html = email.htmlBody;
    expect(html).toContain('<meta name="color-scheme" content="light dark">');
    expect(html).toContain('Caladea');
    expect(html).toContain('Source Sans 3');
    expect(html).toContain('@media (prefers-color-scheme: dark)');
    expect(html).toContain(`background-color:${dark.background} !important`);
    expect(html).toContain(`background-color:${light.accentTint}`);
  });

  it('escapes everything the baker or customer typed', () => {
    const html = email.htmlBody;
    expect(html).toContain('Ada &lt;b&gt;Lovelace&lt;/b&gt;');
    expect(html).not.toContain('<b>Lovelace');
    const sneaky = emailLookFrom(theme, { business_name: '<script>x</script>', email_signoff: '"><img src=x>' });
    const out = build(sneaky, 'Hi', { greeting: '', intro: 'x', rows: [], button: '', link: '', signoff: sneaky.signoff }).htmlBody;
    expect(out).not.toContain('<script>x');
    expect(out).not.toContain('"><img src=x>');
  });

  it('leaves out the footer pieces that are blank', () => {
    const bare = emailLookFrom(theme, { business_name: 'Crumb', email_signoff: '' });
    const html = invoiceEmail(bare, { customerName: 'Ada', orderNumber: '1', total: 100, amountDue: 0, dueDate: null, link: LINK }).htmlBody;
    expect(html).not.toContain('<img');
    expect(html).not.toContain('mailto:');
    expect(html).not.toContain('Thank you');
  });

  it('shows the name in color without a band in the plain header style', () => {
    const plain = emailLookFrom(theme, { business_name: 'Crumb', email_header_style: 'plain' });
    const html = build(plain, 'Hi', { greeting: '', intro: 'x', rows: [], button: '', link: '' }).htmlBody;
    expect(html).not.toContain(`background-color:${light.accentTint}`);
    expect(html).toContain(`color:${light.accentText}`);
  });

  it('writes a plain-text version with the same facts', () => {
    expect(email.body).toContain('Total: $30.00');
    expect(email.body).toContain('Due now: $15.00');
    expect(email.body).toContain(`View and pay: ${LINK}`);
    expect(email.body).toContain('Thank you');
    expect(email.body).toContain('hello@crumb.example');
  });
});

describe('customer email templates', () => {
  it('keeps the saved payment deadline on invoices and avoids asking for a fresh overdue payment', () => {
    const facts = { customerName: 'Ada', orderNumber: '7', total: 5200, amountDue: 5200, dueDate: '2026-12-19', paymentDueDate: '2026-12-16', link: LINK };
    for (const email of [invoiceEmail(look, facts), updatedInvoiceEmail(look, { ...facts, changes: [['Added', '1 loaf']] })]) {
      expect(email.body).toContain('Payment must be received by Wednesday, December 16');
      expect(email.body).toContain('Unpaid orders will be canceled and cannot be fulfilled.');
      expect(email.body).toContain('Due now: $52.00');
    }
    for (const email of [
      invoiceEmail(look, { ...facts, paymentOverdue: true }),
      updatedInvoiceEmail(look, { ...facts, changes: [], paymentOverdue: true }),
      paymentNotReceivedEmail(look, { ...facts, paymentOverdue: true }),
    ]) {
      expect(email.body).toContain('Please contact us before sending a new payment');
      expect(email.body).not.toContain('View and pay');
    }
  });

  it('names the payment and reminder emails after the shop', () => {
    expect(paymentEmail(look, { customerName: 'A', orderNumber: '7', amount: 1, paid: 1, balance: 0, link: LINK }).subject).toBe('Crumb & Co: Payment received 7');
    const facts = { customerName: 'A', orderNumber: '7', dueDate: '2026-12-19', delivery: false, balance: 500, link: LINK };
    expect(reminderEmail(look, { ...facts, pickup: true }).subject).toBe('Crumb & Co: Your order 7 is tomorrow');
    expect(reminderEmail(look, { ...facts, pickup: false }).subject).toBe('Crumb & Co: Payment due 7');
  });

  it('puts the pickup time in the automatic reminder (DROP-PICKUP-01)', () => {
    const facts = { customerName: 'A', orderNumber: '7', dueDate: '2026-12-19', delivery: false, pickup: true, balance: null, link: LINK };
    const email = reminderEmail(look, { ...facts, pickupFrom: '14:00', pickupUntil: '16:00' });
    expect(email.body).toContain('ready for pickup tomorrow, Saturday, December 19 between 2:00 PM and 4:00 PM.');
    expect(email.body).toContain('Pickup time: 2:00 PM to 4:00 PM');
    expect(reminderEmail(look, facts).body).not.toContain('Pickup time');
  });

  describe('drop emails (DROP-PICKUP-01)', () => {
    const facts = {
      customerName: 'Ada', orderNumber: '7', dueDate: '2026-12-19', today: '2026-12-19', delivery: false,
      pickupFrom: '14:00', pickupUntil: '16:00', message: '', link: LINK,
    };

    it('says today, tomorrow or the day, whichever is true', () => {
      expect(dropOrderEmail(look, 'reminder', facts).subject).toBe('Crumb & Co: Your order 7 is today');
      expect(dropOrderEmail(look, 'reminder', { ...facts, today: '2026-12-18' }).body).toContain('tomorrow, Saturday, December 19 between');
      const early = dropOrderEmail(look, 'reminder', { ...facts, today: '2026-12-10' });
      expect(early.subject).toBe('Crumb & Co: Your order 7 is on Saturday, December 19');
      expect(early.body).not.toContain('tomorrow');
    });

    it('says the order is ready and when to come', () => {
      const email = dropOrderEmail(look, 'ready', facts);
      expect(email.subject).toBe('Crumb & Co: Your order 7 is ready for pickup');
      expect(email.body).toContain('Please pick it up today, Saturday, December 19 between 2:00 PM and 4:00 PM.');
      expect(dropOrderEmail(look, 'ready', { ...facts, delivery: true, pickupFrom: '', pickupUntil: '' }).body).toContain('We’ll bring it to you today');
    });

    it('adds the baker’s words after the saved details, escaped, with line breaks kept', () => {
      const email = dropOrderEmail(look, 'ready', { ...facts, message: 'Knock <twice>.\nThen wait.' });
      expect(email.htmlBody).toContain('Knock &lt;twice&gt;.<br>Then wait.');
      expect(email.body).toContain('4:00 PM.\n\nKnock <twice>.\nThen wait.');
      const own = dropOrderEmail(look, 'message', { ...facts, message: 'Use the cabinet outside.' });
      expect(own.subject).toBe('Crumb & Co: About your order 7');
      expect(own.body).toContain('Use the cabinet outside.');
      expect(own.body).toContain('Pickup time: 2:00 PM to 4:00 PM');
    });
  });

  it('lists what changed in the updated invoice, then the new total and what is due (OR-04)', () => {
    const changes: [string, string][] = [['Date', 'Saturday, December 5 → Sunday, December 6'], ['Added', '6 × Bagel']];
    const email = updatedInvoiceEmail(look, { customerName: 'Ada', orderNumber: '7', changes, total: 5200, amountDue: 2600, link: LINK });
    expect(email.subject).toBe('Crumb & Co: Updated invoice 7');
    expect(email.body).toContain('We updated your order 7. Here’s what changed:');
    expect(email.body).toContain('Date: Saturday, December 5 → Sunday, December 6');
    expect(email.body).toContain('Added: 6 × Bagel');
    expect(email.body).toContain('New total: $52.00');
    expect(email.body).toContain('Due now: $26.00');
    expect(email.htmlBody).toContain('View and pay');
    const paid = updatedInvoiceEmail(look, { customerName: 'Ada', orderNumber: '7', changes, total: 5200, amountDue: 0, link: LINK });
    expect(paid.body).not.toContain('Due now');
    expect(paid.htmlBody).toContain('View your order');
  });

  it('tells the customer a payment they reported hasn’t arrived, and what is still due', () => {
    const email = paymentNotReceivedEmail(look, { customerName: 'Ada', orderNumber: '7', amountDue: 1500, link: LINK });
    expect(email.subject).toBe('Crumb & Co: Payment not received yet 7');
    expect(email.body).toContain('Thanks for letting us know you sent a payment for order 7. It hasn’t arrived yet.');
    expect(email.body).toContain('Still due: $15.00');
    expect(email.htmlBody).toContain('View and pay');
    expect(paymentNotReceivedEmail(look, { customerName: 'Ada', orderNumber: '7', amountDue: null, link: LINK }).body).not.toContain('Still due');
  });
});

describe('requestReceivedEmail (REQ-EMAIL-01)', () => {
  const facts = { customerName: 'Ada', orderNumber: '2026-0007', dueDate: '2026-12-19', items: [{ qty: 2, text: 'Sourdough loaf' }], total: 4200, link: LINK };

  it('gives immediate payment instructions without claiming payment is verified', () => {
    const email = requestReceivedEmail(look, { ...facts, paymentDueDate: '2026-12-16' });
    expect(email.subject).toBe('Crumb & Co: Order received 2026-0007');
    expect(email.body).toContain('Hi Ada,');
    expect(email.body).toContain(
      'Thank you for your order! We got order 2026-0007 and can’t wait to get it ready for you. To hold your spot, please pay the full amount with the Pay now button below.\n\n' +
        'Your order is confirmed once we’ve checked your payment. Please pay by Wednesday, December 16. Unpaid orders will be canceled, and we won’t be able to fill them.',
    );
    expect(email.htmlBody).toContain('the Pay now button below.</p><p style="margin:0 0 32px">Your order is confirmed once');
    expect(email.body).toContain('For: Saturday, December 19');
    expect(email.body).toContain('Item: 2 × Sourdough loaf');
    expect(email.body).toContain('Total: $42.00');
    expect(email.htmlBody).toContain('Pay now');
  });

  it('says the price comes later when something isn’t priced, and has no button without a site address', () => {
    const email = requestReceivedEmail(look, { ...facts, total: null, link: '' });
    expect(email.body).toContain('Total: We’ll confirm the price');
    expect(email.body).toContain('We’ll let you know the final price soon, and then you can pay.');
    expect(email.htmlBody).not.toContain('View your order');
    expect(requestReceivedEmail(look, { ...facts, link: '' }).body).toContain('please pay the full amount.\n\n');
  });

  it('lists an add-on just under its good with a +', () => {
    const email = requestReceivedEmail(look, { ...facts, items: [{ qty: 3, text: 'Cookie box' }, { qty: 3, text: 'Gift box', addOn: true }] });
    expect(email.body).toContain('Item: 3 × Cookie box\nAdd-on: + 3 × Gift box');
  });

  it('marks a test order', () => {
    const email = requestReceivedEmail(testOrderLook(look), facts);
    expect(email.subject).toBe('Crumb & Co: Test order: Order received 2026-0007');
    expect(email.body.startsWith(TEST_ORDER_NOTE)).toBe(true);
  });
});

describe('pickup place in emails (DELIVERY-01)', () => {
  const place = { address: '1 Main St <b>', instructions: 'In the cabinet.\nGate 42' };
  const paid = { customerName: 'A', orderNumber: '7', amount: 500, paid: 500, balance: 0, link: LINK, dueDate: '2026-12-19', pickupFrom: '14:00', pickupPlace: place };

  it('gives a fully paid customer the time, address, map link and instructions', () => {
    const email = paymentEmail(look, paid);
    for (const text of ['Saturday, December 19', '2:00 PM', '1 Main St', 'In the cabinet.', 'Gate 42', 'google.com/maps']) {
      expect(email.body).toContain(text);
      expect(email.htmlBody).toContain(text);
    }
    expect(email.htmlBody).toContain('1 Main St &lt;b&gt;');
  });

  it('leaves the address out of a part payment', () => {
    const email = paymentEmail(look, { ...paid, balance: 100 });
    expect(email.body + email.htmlBody).not.toMatch(/Main St|cabinet/);
  });

  it('adds it to reminders and drop emails, or asks a delivery customer to be home', () => {
    const facts = { customerName: 'A', orderNumber: '7', dueDate: '2026-12-19', link: LINK };
    const reminder = reminderEmail(look, { ...facts, delivery: false, pickup: true, balance: null, pickupPlace: place });
    expect(reminder.body).toContain('1 Main St');
    const drop = dropOrderEmail(look, 'ready', { ...facts, today: '2026-12-19', delivery: true, message: 'See you!', handOver: true });
    expect(drop.body).toContain('need to be handed to someone');
    expect(drop.body).toContain('See you!');
  });
});

describe('thankYouEmail (DELIVERY-01)', () => {
  const words = { subject: 'Thank you, {customerFirstName}!', message: 'Hope you enjoyed {orderItems}, from {shopName}. <script>' };
  const facts = { customerName: 'Ada Baker', items: ['Pie <b>'], reviewLink: 'https://baker.example/#/?review=1', tipLink: LINK };

  it('fills in the baker’s words as plain text, with the review first and a quiet tip link', () => {
    const email = thankYouEmail(look, words, facts);
    expect(email.subject).toBe('Crumb & Co: Thank you, Ada!');
    expect(email.htmlBody).toContain('Pie &lt;b&gt;');
    expect(email.htmlBody).not.toContain('<script>');
    expect(email.htmlBody.indexOf('Leave a review')).toBeLessThan(email.htmlBody.indexOf('Send your baker a tip'));
    expect(email.body).toContain('https://baker.example/#/?review=1');
  });

  it('leaves out the review button and tip when there’s nowhere to send them', () => {
    const email = thankYouEmail(look, words, { ...facts, reviewLink: '', tipLink: '' });
    expect(email.htmlBody + email.body).not.toMatch(/Leave a review|tip/);
  });
});

describe('previewEmail', () => {
  it('builds sample emails for the Emails page', () => {
    expect(previewEmail(look, 'invoice').htmlBody).toContain('View and pay');
    expect(previewEmail(look, 'alert').htmlBody).toContain('Open the order');
    expect(previewEmail(look, 'alert').htmlBody).not.toContain('Thank you');
  });
});

describe('test order note (TEST-01)', () => {
  const facts = { customerName: 'Ada', orderNumber: '2026-0007', total: 3000, amountDue: 3000, dueDate: '2026-12-19', link: LINK };

  it('marks a test order’s email in the subject, the HTML and the plain text', () => {
    const email = invoiceEmail(testOrderLook(look), facts);
    expect(email.subject).toBe('Crumb & Co: Test order: Invoice 2026-0007');
    expect(email.htmlBody).toContain(TEST_ORDER_NOTE);
    expect(email.body.startsWith(TEST_ORDER_NOTE)).toBe(true);
  });

  it('leaves real orders’ emails unchanged', () => {
    const email = invoiceEmail(look, facts);
    expect(email.subject).toBe('Crumb & Co: Invoice 2026-0007');
    expect(email.htmlBody).not.toContain(TEST_ORDER_NOTE);
    expect(email.body).not.toContain(TEST_ORDER_NOTE);
  });
});
