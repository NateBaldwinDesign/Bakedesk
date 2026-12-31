import { describe, expect, it } from 'vitest';
import { defaultSettings, missingColumns, TAB_NAMES, TABS } from './schema';

const context = { businessName: 'Crumb & Co', timezone: 'America/Denver', scriptVersion: '0.3.0' };

describe('schema', () => {
  it('lists every tab from plan Section 4, with no repeated column in any tab', () => {
    expect(TAB_NAMES).toEqual([
      'Settings', 'Categories', 'Tags', 'Goods', 'Faq', 'BlogCategories', 'BlogAuthors', 'Posts', 'RecipeIngredients', 'BoxContents', 'FormQuestions', 'BlockedDates',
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

  it('adds the landing page rows, blank and public (LANDING-01)', () => {
    const byKey = new Map(defaultSettings(context).map((s) => [s.key, s]));
    for (const key of ['landing_title', 'landing_text', 'landing_photo_file_id']) {
      expect(byKey.get(key)).toEqual({ key, value: '', public: true });
    }
  });

  it('adds the farmstand rows and turns every storefront section on (FS-01, VIS-01)', () => {
    const byKey = new Map(defaultSettings(context).map((s) => [s.key, s]));
    for (const key of ['section_farmstand_on', 'section_upcoming_drop_on', 'section_featured_on', 'section_menu_on', 'section_about_on', 'section_gallery_on', 'section_policies_on', 'section_faq_on']) {
      expect(byKey.get(key)).toEqual({ key, value: 'TRUE', public: true });
    }
    expect(byKey.get('farmstand_close_time')).toEqual({ key: 'farmstand_close_time', value: '18:00', public: false });
    expect(byKey.get('farmstand_goods_json')).toEqual({ key: 'farmstand_goods_json', value: '[]', public: false });
    for (const key of ['farmstand_open_until', 'farmstand_location', 'farmstand_photo_file_id']) {
      expect(byKey.get(key)).toEqual({ key, value: '', public: false });
    }
  });

  it('finds missing columns by name, ignoring order, extra columns and stray spaces', () => {
    expect(missingColumns([' b ', 'extra', 'a'], ['a', 'b', 'c', 'd'])).toEqual(['c', 'd']);
    expect(missingColumns([], ['a'])).toEqual(['a']);
  });
});
