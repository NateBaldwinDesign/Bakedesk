import { describe, expect, it } from 'vitest';
import { settingsDataSchema } from '../../src/logic/contracts';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

async function shop() {
  const { env, call } = await signedInShop();
  env.tabs.appendRows('Goods', [
    { good_id: 'g1', name: 'Sourdough', price: '9', sort: '1' },
    { good_id: 'g2', name: 'Jam', price: '6', sort: '2', sellable: 'FALSE' },
    { good_id: 'g3', name: 'Old Pie', price: '20', sort: '3', status: 'Archived' },
    { good_id: 'g4', name: 'Custom Cake', price_type: 'variable', sort: '4' },
    { good_id: 'g5', name: 'Eggs', price: '5', sort: '5' },
  ]);
  const visit = () => {
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    return storefrontDataSchema.parse(reply.data);
  };
  const setting = (key: string) => env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
  const save = (values: Record<string, string | boolean>) => call('settings.save', { values });
  return { env, call, visit, setting, save };
}

const items = (list: unknown[]) => JSON.stringify(list);

describe('farmstand.setOpen (FS-01)', () => {
  it('needs the owner to be signed in', async () => {
    const { env } = await shop();
    const reply = handleRequest(JSON.stringify({ action: 'farmstand.setOpen', payload: { open: true } }), env);
    expect(reply).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('opens until today’s usual closing time in the shop’s time zone, and closes again', async () => {
    const { env, call, setting, save } = await shop();
    // 5:00 AM in Denver on November 30.
    const opened = call('farmstand.setOpen', { open: true });
    expect(opened.ok).toBe(true);
    expect(setting('farmstand_open_until')).toBe('2026-12-01T01:00:00.000Z');
    expect(settingsDataSchema.parse(opened.ok && opened.data).settings.farmstand_open_until).toBe('2026-12-01T01:00:00.000Z');

    expect(save({ farmstand_close_time: '16:30' }).ok).toBe(true);
    env.cache.put(STOREFRONT_CACHE_KEY, '{}', 60);
    expect(call('farmstand.setOpen', { open: true }).ok).toBe(true);
    expect(setting('farmstand_open_until')).toBe('2026-11-30T23:30:00.000Z');
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();

    expect(call('farmstand.setOpen', { open: false }).ok).toBe(true);
    expect(setting('farmstand_open_until')).toBe('');
  });

  it('stays open until 11:59 PM when opened after closing time', async () => {
    const { env, call, setting } = await shop();
    // 7:00 PM in Denver.
    env.clock.now = new Date('2026-12-01T02:00:00Z');
    expect(call('farmstand.setOpen', { open: true }).ok).toBe(true);
    expect(setting('farmstand_open_until')).toBe('2026-12-01T06:59:59.000Z');
  });

  it('refuses a payload without open, and never takes a time from the app', async () => {
    const { call, setting, save } = await shop();
    expect(call('farmstand.setOpen', {}).ok).toBe(false);
    const sneaky = save({ farmstand_open_until: '2099-01-01T00:00:00Z' });
    expect(sneaky.ok ? 'saved' : sneaky.error.message).toContain('farmstand_open_until is set by BakeDesk itself');
    expect(setting('farmstand_open_until')).toBe('');
  });
});

describe('farmstand settings (FS-01)', () => {
  it('saves the goods list, closing time and location', async () => {
    const { save, setting } = await shop();
    const list = [
      { goodId: 'g5', status: 'available', qty: 12 },
      { goodId: 'g2', status: 'coming_soon', qty: null },
    ];
    const reply = save({ farmstand_goods_json: items(list), farmstand_close_time: '17:30', farmstand_location: '  =12 Oak Lane ' });
    expect(reply.ok).toBe(true);
    expect(JSON.parse(setting('farmstand_goods_json'))).toEqual(list);
    expect(setting('farmstand_close_time')).toBe('17:30');
    expect(setting('farmstand_location')).toBe("'=12 Oak Lane");
  });

  it('refuses bad times, unreadable lists, repeats, counts out of range and goods it can’t show', async () => {
    const { save } = await shop();
    const message = (values: Record<string, string>) => {
      const reply = save(values);
      return reply.ok ? 'saved' : reply.error.message;
    };
    expect(message({ farmstand_close_time: '6pm' })).toContain('pick a time like 6:00 PM');
    expect(message({ farmstand_goods_json: 'nope' })).toContain('isn’t a list of goods');
    expect(message({ farmstand_goods_json: items([{ goodId: 'g1', status: 'open', qty: null }]) })).toContain('Available, Sold out or Coming soon');
    expect(message({ farmstand_goods_json: items([{ goodId: 'g1', status: 'available', qty: 1000 }]) })).toContain('from 0 to 999');
    expect(
      message({
        farmstand_goods_json: items([
          { goodId: 'g1', status: 'available', qty: null },
          { goodId: 'g1', status: 'sold_out', qty: null },
        ]),
      }),
    ).toContain('only be on the farmstand once');
    expect(
      message({
        farmstand_goods_json: items([
          { goodId: 'g3', status: 'available', qty: null },
          { goodId: 'g4', status: 'available', qty: null },
          { goodId: 'gone', status: 'available', qty: null },
        ]),
      }),
    ).toBe('The farmstand can only show Active goods with a set price. Check: Old Pie, Custom Cake, a good that no longer exists.');
    expect(message({ farmstand_location: 'x'.repeat(121) })).toContain('120 characters');
  });
});

describe('the farmstand on the storefront (FS-01)', () => {
  it('sends the baker’s goods in order with their status and count, and only what customers may see', async () => {
    const { call, visit, save } = await shop();
    expect(visit().farmstand).toBeNull();
    const list = [
      { goodId: 'g5', status: 'available', qty: 12 },
      { goodId: 'g2', status: 'sold_out', qty: null },
      { goodId: 'g1', status: 'coming_soon', qty: null },
    ];
    expect(save({ farmstand_goods_json: items(list), farmstand_location: 'End of Oak Lane' }).ok).toBe(true);
    expect(call('farmstand.setOpen', { open: true }).ok).toBe(true);
    const farmstand = visit().farmstand;
    expect(farmstand).toMatchObject({ openUntil: '2026-12-01T01:00:00.000Z', location: 'End of Oak Lane', photoUrl: '' });
    expect(farmstand?.items.map((item) => [item.good.name, item.status, item.qty, item.good.price])).toEqual([
      ['Eggs', 'available', 12, 500],
      ['Jam', 'sold_out', null, 600],
      ['Sourdough', 'coming_soon', null, 900],
    ]);
    expect(JSON.stringify(visit())).not.toContain('18:00');
  });

  it('skips goods that stopped being Active with a set price, and is null when nothing is left or the section is off', async () => {
    const { env, visit, save } = await shop();
    expect(save({ farmstand_goods_json: items([{ goodId: 'g1', status: 'available', qty: null }, { goodId: 'g5', status: 'available', qty: null }]) }).ok).toBe(true);
    const rows = env.tabs.readRows('Goods');
    env.tabs.updateCells('Goods', rows.findIndex((row) => row.good_id === 'g1'), { status: 'Hidden' });
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().farmstand?.items.map((item) => item.good.name)).toEqual(['Eggs']);

    expect(save({ section_farmstand_on: false }).ok).toBe(true);
    expect(visit().farmstand).toBeNull();
    expect(save({ section_farmstand_on: true }).ok).toBe(true);
    env.tabs.updateCells('Goods', rows.findIndex((row) => row.good_id === 'g5'), { status: 'Archived' });
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().farmstand).toBeNull();
  });
});

describe('visible sections (VIS-01)', () => {
  it('sends every section on by default, blank rows as on, and the baker’s switches', async () => {
    const { env, visit, save } = await shop();
    const all = { upcomingDrop: true, featured: true, menu: true, about: true, gallery: true, policies: true, faq: true };
    expect(visit().shop.sections).toEqual(all);
    const rows = env.tabs.readRows('Settings');
    env.tabs.updateCells('Settings', rows.findIndex((row) => row.key === 'section_menu_on'), { value: '' });
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().shop.sections.menu).toBe(true);
    expect(
      save({
        section_upcoming_drop_on: false,
        section_featured_on: false,
        section_menu_on: false,
        section_about_on: false,
        section_gallery_on: false,
        section_policies_on: false,
        section_faq_on: false,
      }).ok,
    ).toBe(true);
    expect(visit().shop.sections).toEqual({
      upcomingDrop: false, featured: false, menu: false, about: false, gallery: false, policies: false, faq: false,
    });
    expect(save({ section_menu_on: 'maybe' }).ok).toBe(false);
  });
});

describe('farmstand.setNotice (FS-NOTICE-01)', () => {
  // The test clock: 5:00 AM in Denver on November 30.
  const today = '2026-11-30';

  it('needs the owner to be signed in', async () => {
    const { env } = await shop();
    const payload = { reason: 'wind', through: today };
    const reply = handleRequest(JSON.stringify({ action: 'farmstand.setNotice', payload }), env);
    expect(reply).toMatchObject({ ok: false, error: { code: 'UNAUTHORIZED' } });
  });

  it('closes the farmstand through the end of the chosen day and shows the notice to customers', async () => {
    const { env, call, setting, save, visit } = await shop();
    expect(save({ farmstand_goods_json: items([{ goodId: 'g1', status: 'available', qty: null }]) }).ok).toBe(true);
    expect(call('farmstand.setOpen', { open: true }).ok).toBe(true);
    env.cache.put(STOREFRONT_CACHE_KEY, '{}', 60);

    const reply = call('farmstand.setNotice', { reason: 'wind', icon: 'heart', message: '  =Gusts   to 40 mph ', through: today });
    expect(reply.ok).toBe(true);
    expect(setting('farmstand_open_until')).toBe('');
    expect(setting('farmstand_notice_until')).toBe('2026-12-01T06:59:59.000Z');
    expect(setting('farmstand_notice_icon')).toBe('wind');
    expect(setting('farmstand_notice_message')).toBe("'=Gusts to 40 mph");
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(visit().farmstand?.notice).toMatchObject({ reason: 'wind', icon: 'wind', until: '2026-12-01T06:59:59.000Z' });

    env.clock.now = new Date('2026-12-01T07:00:00Z');
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().farmstand?.notice).toBeNull();
  });

  it('keeps the baker’s icon for Other, extends, and ends early', async () => {
    const { call, setting } = await shop();
    expect(call('farmstand.setNotice', { reason: 'other', icon: 'heart', message: 'Family wedding', through: today }).ok).toBe(true);
    expect(setting('farmstand_notice_icon')).toBe('heart');
    expect(call('farmstand.setNotice', { reason: 'other', icon: 'heart', message: 'Family wedding', through: '2026-12-02' }).ok).toBe(
      true,
    );
    expect(setting('farmstand_notice_until')).toBe('2026-12-03T06:59:59.000Z');
    expect(call('farmstand.setNotice', { end: true }).ok).toBe(true);
    expect(setting('farmstand_notice_until')).toBe('');
    expect(setting('farmstand_notice_reason')).toBe('');
  });

  it('ends the notice when the farmstand opens', async () => {
    const { call, setting } = await shop();
    expect(call('farmstand.setNotice', { reason: 'rain', through: today }).ok).toBe(true);
    expect(call('farmstand.setOpen', { open: true }).ok).toBe(true);
    expect(setting('farmstand_notice_until')).toBe('');
  });

  it('refuses a past day, Other without a message, unknown reasons, and edits through settings.save', async () => {
    const { call, setting, save } = await shop();
    const message = (payload: unknown) => {
      const reply = call('farmstand.setNotice', payload);
      return reply.ok ? 'saved' : reply.error.message;
    };
    expect(message({ reason: 'wind', through: '2026-11-29' })).toContain('today or a later day');
    expect(message({ reason: 'other', through: today })).toContain('short message');
    expect(message({ reason: 'hail', through: today })).not.toBe('saved');
    const sneaky = save({ farmstand_notice_until: '2099-01-01T00:00:00Z' });
    expect(sneaky.ok ? 'saved' : sneaky.error.message).toContain('farmstand_notice_until is set by BakeDesk itself');
    expect(setting('farmstand_notice_until')).toBe('');
  });
});
