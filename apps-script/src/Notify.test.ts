import { describe, expect, it } from 'vitest';
import { emailsTestDataSchema } from '../../src/logic/alertContracts';
import type { ApiResponse } from '../../src/logic/contracts';
import { emailLook } from './Notify';
import { readSettings } from './Settings';
import { OWNER, signedInShop } from './testEnv';

const errorOf = (reply: ApiResponse) => (reply.ok ? null : reply.error);

describe('email settings (EM-01)', () => {
  it.each(['', 'logo', 'header', 'header2'])('saves the email heading choice "%s" without changing storefront branding', async (choice) => {
    const { env, call } = await signedInShop();
    const before = readSettings(env);
    expect(call('settings.save', { values: { email_header_logo: choice } }).ok).toBe(true);
    expect(readSettings(env)).toMatchObject({ email_header_logo: choice, header_logo: before.header_logo });
    expect(errorOf(call('settings.save', { values: { email_header_logo: 'https://example.com/logo.png' } }))?.code).toBe('BAD_REQUEST');
  });

  it('uses the saved header logo in the actual test email', async () => {
    const { env, call } = await signedInShop();
    const fileId = 'b'.repeat(30);
    const sheet = env.sheet.get('Settings')!;
    const keyIndex = sheet.headers.indexOf('key');
    const valueIndex = sheet.headers.indexOf('value');
    sheet.rows.find((row) => row[keyIndex] === 'header_logo_file_id')![valueIndex] = fileId;
    expect(call('settings.save', { values: {
      business_name: 'Crumb & Co', email_header_logo: 'header',
      email_header_logo_height: '144', email_header_logo_align: 'center',
    } }).ok).toBe(true);
    expect(call('emails.test').ok).toBe(true);
    expect(env.mailbox.at(-1)?.htmlBody).toContain(`id=${fileId}&amp;sz=w1000" alt="Crumb &amp; Co"`);
    expect(env.mailbox.at(-1)?.htmlBody).toContain('height="144"');
    expect(env.mailbox.at(-1)?.htmlBody).toContain('align="center" class="bd-pad bd-header"');
  });

  it.each([32, 96, 192])('saves a logo height of %i and both supported positions', async (height) => {
    const { env, call } = await signedInShop();
    for (const align of ['left', 'center']) {
      expect(call('settings.save', { values: { email_header_logo_height: height, email_header_logo_align: align } }).ok).toBe(true);
      expect(readSettings(env)).toMatchObject({ email_header_logo_height: String(height), email_header_logo_align: align });
    }
  });

  it.each(['31', '193', '96.5', '', '96px', '"><img src=x>'])('refuses invalid logo heights (%s) without saving either field', async (height) => {
    const { env, call } = await signedInShop();
    const before = readSettings(env);
    expect(errorOf(call('settings.save', { values: { email_header_logo_height: height, email_header_logo_align: 'center' } }))?.code).toBe('BAD_REQUEST');
    expect(readSettings(env)).toEqual(before);
  });

  it('refuses an unsupported logo position', async () => {
    const { call } = await signedInShop();
    expect(errorOf(call('settings.save', { values: { email_header_logo_align: 'right' } }))?.code).toBe('BAD_REQUEST');
  });

  it('starts new shops with a soft band, accent buttons and “Thank you”', async () => {
    const { env } = await signedInShop();
    const settings = readSettings(env);
    expect(settings).toMatchObject({ email_header_color: 'soft', email_button_color: 'accent', email_header_style: 'band', email_header_logo: '', email_header_logo_height: '96', email_header_logo_align: 'left', email_signoff: 'Thank you', email_background: 'page' });
  });

  it('saves the baker’s choices and uses them in emails', async () => {
    const { env, call } = await signedInShop();
    const saved = call('settings.save', {
      values: { business_name: 'Crumb', email_header_color: 'accent', email_button_color: 'contrast', email_header_style: 'plain', email_signoff: 'Warmly,\nAnna', email_background: ' #c8e0f0 ' },
    });
    expect(saved.ok).toBe(true);
    const settings = readSettings(env);
    expect(settings.email_signoff).toBe('Warmly, Anna');
    expect(settings.email_background).toBe('#C8E0F0');
    const look = emailLook(env, settings);
    expect(look).toMatchObject({ shopName: 'Crumb', headerStyle: 'plain', signoff: 'Warmly, Anna' });
    expect(look.light.page).toBe('#C8E0F0');
  });

  it('refuses choices that aren’t on the list and sign-offs that are too long', async () => {
    const { call } = await signedInShop();
    expect(errorOf(call('settings.save', { values: { email_header_color: 'purple' } }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('settings.save', { values: { email_signoff: 'x'.repeat(81) } }))?.code).toBe('BAD_REQUEST');
    expect(errorOf(call('settings.save', { values: { email_background: 'blue' } }))?.code).toBe('BAD_REQUEST');
  });
});

describe('emails.test (EM-01)', () => {
  it('sends the owner a sample invoice in the shop’s email design', async () => {
    const { env, call } = await signedInShop();
    call('settings.save', { values: { business_name: 'Crumb & Co' } });
    const reply = call('emails.test');
    expect(reply.ok && emailsTestDataSchema.parse(reply.data)).toEqual({ email: 'sent' });
    const email = env.mailbox.at(-1);
    expect(email?.to).toBe(OWNER);
    expect(email?.subject).toBe('Crumb & Co: Invoice 2026-0006 (test)');
    expect(email?.htmlBody).toContain('prefers-color-scheme: dark');
    expect(email?.htmlBody).toContain('Thank you');
  });

  it('says when Gmail’s daily limit is reached', async () => {
    const { env, call } = await signedInShop();
    env.mailQuota = 0;
    const reply = call('emails.test');
    expect(reply.ok && reply.data).toEqual({ email: 'limit' });
    expect(env.mailbox).toHaveLength(0);
  });

  it('needs the owner to be signed in', async () => {
    const { env } = await signedInShop();
    const { handleRequest } = await import('./Main');
    expect(errorOf(handleRequest(JSON.stringify({ action: 'emails.test' }), env))?.code).toBe('UNAUTHORIZED');
    expect(errorOf(handleRequest(JSON.stringify({ action: 'settings.save', payload: { values: { email_header_logo: 'header' } } }), env))?.code).toBe('UNAUTHORIZED');
    expect(env.mailbox).toHaveLength(0);
  });
});
