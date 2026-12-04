import { describe, expect, it } from 'vitest';
import { defaultSettings, missingColumns, TAB_NAMES, TABS } from './schema';

const context = { businessName: 'Crumb & Co', timezone: 'America/Denver', scriptVersion: '0.3.0' };

describe('schema', () => {
  it('lists every tab from plan Section 4, with no repeated column in any tab', () => {
    expect(TAB_NAMES).toEqual([
      'Settings', 'Categories', 'Tags', 'Goods', 'Faq', 'RecipeIngredients', 'BoxContents', 'FormQuestions', 'BlockedDates',
      'Adjustments', 'Messages', 'Gallery', 'Reviews', 'Drops', 'Customers', 'Orders', 'OrderItems', 'Payments', 'Sessions', 'Log',
    ]);
    for (const tab of TAB_NAMES) expect(new Set(TABS[tab]).size).toBe(TABS[tab].length);
  });

  it('keeps the Sessions columns in the order the shop script writes them', () => {
    expect(TABS.Sessions).toEqual(['token_hash', 'device_label', 'created_at', 'last_used_at', 'expires_at']);
  });

  it('defaults to the rust red accent and fills the name and timezone from the Sheet', () => {
    const byKey = new Map(defaultSettings(context).map((s) => [s.key, s]));
    expect(byKey.get('accent_color')).toEqual({ key: 'accent_color', value: '#A4462A', public: true });
    expect(byKey.get('business_name')?.value).toBe('Crumb & Co');
    expect(byKey.get('timezone')?.value).toBe('America/Denver');
    expect(byKey.get('script_version')?.value).toBe('0.3.0');
    expect(byKey.get('contact_email')).toEqual({ key: 'contact_email', value: '', public: true });
  });

  it('keeps private settings off the storefront', () => {
    const publicKeys = defaultSettings(context).filter((s) => s.public).map((s) => s.key);
    for (const key of ['order_counter', 'site_url', 'backup_last_at', 'notify_email_on', 'drive_root_id', 'venmo_handle', 'schema_version', 'admin_emails']) {
      expect(publicKeys).not.toContain(key);
    }
  });

  it('adds a blank, private admin_emails row for extra sign-in accounts', () => {
    expect(defaultSettings(context).find((s) => s.key === 'admin_emails')).toEqual({ key: 'admin_emails', value: '', public: false });
  });

  it('finds missing columns by name, ignoring order, extra columns and stray spaces', () => {
    expect(missingColumns([' b ', 'extra', 'a'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd']);
    expect(missingColumns([], ['a'])).toEqual(['a']);
  });
});
