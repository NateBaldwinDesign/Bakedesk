import { describe, expect, it } from 'vitest';
import { storefrontDataSchema } from '../../src/logic/storefrontContracts';
import { handleRequest } from './Main';
import { STOREFRONT_CACHE_KEY } from './Settings';
import { signedInShop } from './testEnv';

async function shop() {
  const { env, call } = await signedInShop();
  const visit = () => {
    const reply = handleRequest(JSON.stringify({ action: 'storefront.get' }), env);
    if (!reply.ok) throw new Error(reply.error.message);
    return storefrontDataSchema.parse(reply.data);
  };
  return { env, call, visit };
}

const setSetting = (env: Awaited<ReturnType<typeof shop>>['env'], key: string, value: string) => {
  const rows = env.tabs.readRows('Settings');
  const index = rows.findIndex((row) => row.key === key);
  env.tabs.updateCells('Settings', index, { value });
};

describe('storefront.get (P5-T01)', () => {
  it('publishes the per-good customer note setting and refreshes it after a save', async () => {
    const { env, call, visit } = await shop();
    env.tabs.appendRows('Goods', [
      { good_id: 'cookies', name: 'Cookies', price: '3', sort: '1' },
      { good_id: 'cake', name: 'Cake', price: '40', allow_customer_notes: 'TRUE', sort: '2' },
    ]);
    expect(visit().goods.map((good) => good.allowCustomerNotes)).toEqual([false, true]);
    expect(call('goods.save', { good: { goodId: 'cake', name: 'Cake', price: 4000, allowCustomerNotes: false } }).ok).toBe(true);
    expect(visit().goods.map((good) => good.allowCustomerNotes)).toEqual([false, false]);
  });

  it('sends the hero words, quick-fact switches and special request panel the baker saved (SF-R06)', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop).toMatchObject({
      heroEyebrow: '',
      heroText: '',
      showLeadTime: true,
      showHandoff: true,
      ctaOn: true,
      ctaTitle: '',
      ctaText: '',
      ctaButton: '',
    });
    const rowIndex = env.tabs.readRows('Settings').findIndex((row) => row.key === 'cta_on');
    env.tabs.updateCells('Settings', rowIndex, { value: '' });
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().shop.ctaOn).toBe(true);
    const reply = call('settings.save', {
      values: {
        hero_eyebrow: 'Fresh from Maple Grove',
        hero_text: 'Pies and cookies from my kitchen.',
        hero_show_lead_time: false,
        hero_show_handoff: false,
        cta_on: false,
        cta_title: 'Planning a party?',
        cta_text: 'Ask about trays.',
        cta_button: 'Ask me',
      },
    });
    expect(reply.ok).toBe(true);
    expect(visit().shop).toMatchObject({
      heroEyebrow: 'Fresh from Maple Grove',
      heroText: 'Pies and cookies from my kitchen.',
      showLeadTime: false,
      showHandoff: false,
      ctaOn: false,
      ctaTitle: 'Planning a party?',
      ctaText: 'Ask about trays.',
      ctaButton: 'Ask me',
    });
    const rows = env.tabs.readRows('Settings');
    expect(rows.find((row) => row.key === 'hero_text')?.public).toMatch(/TRUE/i);
    expect(rows.find((row) => row.key === 'hero_eyebrow')?.public).toMatch(/TRUE/i);
    expect(call('settings.save', { values: { hero_eyebrow: 'x'.repeat(61) } }).ok).toBe(false);
    expect(rows.find((row) => row.key === 'cta_on')?.public).toMatch(/TRUE/i);
  });

  it('sends the baker’s hero icons, null for blank, and refuses icons it doesn’t know (SF-HEROICONS-01)', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop.heroIcons).toBeNull();
    expect(call('settings.save', { values: { hero_icons: ' Cake, cookie,lemon ' } }).ok).toBe(true);
    expect(visit().shop.heroIcons).toEqual(['cake', 'cookie', 'lemon']);
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'hero_icons')).toMatchObject({ value: 'cake,cookie,lemon', public: expect.stringMatching(/TRUE/i) });
    const refused = call('settings.save', { values: { hero_icons: 'cake,rocket,lemon' } });
    expect(refused.ok ? 'saved' : refused.error.message).toBe('hero_icons: pick three icons from the list.');
    expect(call('settings.save', { values: { hero_icons: '' } }).ok).toBe(true);
    expect(visit().shop.heroIcons).toBeNull();
  });

  it('sends the shop location only while the baker has it turned on', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop.location).toBe('');
    expect(call('settings.save', { values: { hero_location: '  Prescott Valley, AZ ' } }).ok).toBe(true);
    expect(visit().shop.location).toBe('');
    expect(call('settings.save', { values: { hero_show_location: true } }).ok).toBe(true);
    expect(visit().shop.location).toBe('Prescott Valley, AZ');
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'hero_location')?.public).toMatch(/TRUE/i);
    expect(call('settings.save', { values: { hero_location: 'x'.repeat(61) } }).ok).toBe(false);
  });

  it('sends the business details for the footer, keeping line breaks (BRAND-DETAILS-01)', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop.businessDetails).toBe('');
    expect(call('settings.save', { values: { business_details: '  Cottage food license #12345\nCrumb & Co LLC ' } }).ok).toBe(true);
    expect(visit().shop.businessDetails).toBe('Cottage food license #12345\nCrumb & Co LLC');
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'business_details')?.public).toMatch(/TRUE/i);
    expect(call('settings.save', { values: { business_details: 'x'.repeat(501) } }).ok).toBe(false);
  });

  it('no longer sends the retired Full story link, and keeps its Setting (PAGES-01)', async () => {
    const { env, call, visit } = await shop();
    expect(call('settings.save', { values: { about_link_url: 'https://annathanfarms.com/about' } }).ok).toBe(true);
    expect(visit().shop.aboutLinkUrl).toBeUndefined();
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'about_link_url')?.value).toBe('https://annathanfarms.com/about');
  });

  it('sends the hero logo shape only while the baker has it turned on (HERO-LOGO-01)', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop.heroLogoShape).toBeNull();
    expect(call('settings.save', { values: { hero_logo_on: true } }).ok).toBe(true);
    expect(visit().shop.heroLogoShape).toBe('circle');
    expect(call('settings.save', { values: { hero_logo_shape: 'rounded' } }).ok).toBe(true);
    expect(visit().shop.heroLogoShape).toBe('rounded');
    expect(call('settings.save', { values: { hero_logo_shape: 'star' } }).ok).toBe(false);
    setSetting(env, 'hero_logo_shape', 'star');
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().shop.heroLogoShape).toBe('circle');
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'hero_logo_shape')?.public).toMatch(/TRUE/i);
    expect(call('settings.save', { values: { hero_logo_on: false } }).ok).toBe(true);
    expect(visit().shop.heroLogoShape).toBeNull();
  });

  it('sends the header logo the baker picked and whether the shop name shows beside it (SF-HEADER-01)', async () => {
    const { env, call, visit } = await shop();
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    expect(visit().shop).toMatchObject({ headerLogoUrl: '', headerNameOn: true });
    call('settings.uploadLogo', { image: PNG });
    const main = visit().shop.logoUrl;
    expect(visit().shop.headerLogoUrl).toBe(main);

    expect(call('settings.save', { values: { header_logo: 'header', header_name_on: false } }).ok).toBe(true);
    expect(visit().shop).toMatchObject({ headerLogoUrl: main, headerNameOn: false });
    call('settings.uploadHeaderLogo', { image: PNG });
    const header = visit().shop.headerLogoUrl;
    expect(header).not.toBe(main);
    expect(header).toContain(env.tabs.readRows('Settings').find((row) => row.key === 'header_logo_file_id')?.value);

    expect(call('settings.save', { values: { header_logo: 'logo' } }).ok).toBe(true);
    expect(visit().shop.headerLogoUrl).toBe(main);
    expect(call('settings.save', { values: { header_logo: 'banner' } }).ok).toBe(false);
    expect(env.tabs.readRows('Settings').find((row) => row.key === 'header_name_on')?.public).toMatch(/TRUE/i);
  });

  it('sends a separate dark mode header logo, or none when it matches light mode (SF-HEADER-02)', async () => {
    const { env, call, visit } = await shop();
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    call('settings.uploadLogo', { image: PNG });
    call('settings.uploadHeaderLogo', { image: PNG });
    call('settings.uploadHeaderLogo2', { image: PNG });
    const id = (key: string) => env.tabs.readRows('Settings').find((row) => row.key === key)?.value ?? '';
    expect(visit().shop.headerLogoDarkUrl).toBeUndefined();

    expect(call('settings.save', { values: { header_logo: 'header', header_logo_dark: 'header2' } }).ok).toBe(true);
    expect(visit().shop.headerLogoUrl).toContain(id('header_logo_file_id'));
    expect(visit().shop.headerLogoDarkUrl).toContain(id('header_logo_2_file_id'));

    expect(call('settings.save', { values: { header_logo: 'header2', header_logo_dark: 'logo' } }).ok).toBe(true);
    expect(visit().shop.headerLogoUrl).toContain(id('header_logo_2_file_id'));
    expect(visit().shop.headerLogoDarkUrl).toBe(visit().shop.logoUrl);

    expect(call('settings.save', { values: { header_logo_dark: '' } }).ok).toBe(true);
    expect(visit().shop.headerLogoDarkUrl).toBeUndefined();
    expect(call('settings.save', { values: { header_logo_dark: 'header' } }).ok).toBe(true);
    call('settings.removeHeaderLogo', {});
    expect(visit().shop.headerLogoDarkUrl).toBe(visit().shop.logoUrl);
    expect(call('settings.save', { values: { header_logo_dark: 'night' } }).ok).toBe(false);
  });

  it('sends an SVG header logo’s outline and the picked color for each mode (SF-HEADER-03)', async () => {
    const { call, visit } = await shop();
    const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    call('settings.uploadLogo', { image: PNG, mask: PNG });
    expect(call('settings.save', { values: { header_logo_color: '#a4462a' } }).ok).toBe(true);
    expect(visit().shop).toMatchObject({ headerLogoMask: PNG, headerLogoColor: '#A4462A', headerLogoDarkMask: undefined, headerLogoDarkColor: undefined });
    // Dark mode keeps the logo's own colors until the baker picks one.
    expect(visit().shop.headerLogoDarkUrl).toBe(visit().shop.headerLogoUrl);

    expect(call('settings.save', { values: { header_logo_color_dark: '#F4EDE4' } }).ok).toBe(true);
    expect(visit().shop).toMatchObject({ headerLogoDarkMask: PNG, headerLogoDarkColor: '#F4EDE4' });
    expect(call('settings.save', { values: { header_logo_color_dark: '#A4462A' } }).ok).toBe(true);
    expect(visit().shop.headerLogoDarkUrl).toBeUndefined();

    // A PNG logo has no outline, so it keeps its colors whatever is saved.
    call('settings.uploadLogo', { image: PNG });
    expect(visit().shop).toMatchObject({ headerLogoMask: undefined, headerLogoColor: undefined, headerLogoDarkUrl: undefined });
    expect(call('settings.save', { values: { header_logo_color: 'red' } }).ok).toBe(false);
  });

  it('never sends the baker’s email or phone (D-130)', async () => {
    const { env, call, visit } = await shop();
    expect(call('settings.save', { values: { contact_email: 'hello@crumb.example', contact_phone: '(555) 123-4567' } }).ok).toBe(true);
    env.cache.remove(STOREFRONT_CACHE_KEY);
    const data = visit();
    expect(data.shop).toMatchObject({ contactEmail: '', contactPhone: '' });
    expect(JSON.stringify(data)).not.toMatch(/crumb\.example|123-4567/);
  });

  it('needs no sign-in and shows only what customers may see', async () => {
    const { env, visit } = await shop();
    setSetting(env, 'tagline', 'Small-batch bakes');
    setSetting(env, 'venmo_handle', 'secret-venmo');
    setSetting(env, 'social_links_json', '[{"label":"Instagram","url":"https://instagram.com/bakes"}]');
    env.tabs.appendRows('Categories', [
      { category_id: 'c2', name: 'Pies', sort: '2', active: 'TRUE' },
      { category_id: 'c1', name: 'Cookies', description: 'By the dozen', sort: '1', active: 'TRUE' },
      { category_id: 'c3', name: 'Old', sort: '3', active: 'FALSE' },
    ]);
    env.tabs.appendRows('Goods', [
      { good_id: 'g1', name: 'Apple Pie', category_id: 'c2', price: '30', sort: '1', internal_notes: 'Use Honeycrisp', recipe_url: 'https://docs.google.com/x' },
      { good_id: 'g2', name: 'Hidden Tart', status: 'Hidden', sort: '2' },
      { good_id: 'g3', name: 'Staff Bread', sellable: 'FALSE', sort: '3' },
      { good_id: 'g4', name: 'Fudge', stock_mode: 'total', stock: '2', featured: 'TRUE', sort: '4' },
    ]);
    env.tabs.appendRows('Faq', [
      { faq_id: 'f2', question: 'Delivery?', answer: 'Nearby only.', sort: '2', active: 'TRUE' },
      { faq_id: 'f1', question: 'Gluten free?', answer: 'Not yet.', sort: '1', active: 'TRUE' },
      { faq_id: 'f3', question: 'Off', answer: 'x', sort: '3', active: 'FALSE' },
    ]);

    const data = visit();
    expect(data.shop).toMatchObject({ tagline: 'Small-batch bakes', announcement: '', paused: false });
    expect(data.shop.socialLinks).toEqual([{ label: 'Instagram', url: 'https://instagram.com/bakes' }]);
    expect(data.categories).toEqual([
      { categoryId: 'c1', name: 'Cookies', description: 'By the dozen' },
      { categoryId: 'c2', name: 'Pies', description: '' },
    ]);
    expect(data.goods.map((good) => good.name)).toEqual(['Apple Pie', 'Fudge']);
    expect(data.goods[0]).toMatchObject({ price: 3000, stockLeft: null });
    expect(data.goods[1]).toMatchObject({ featured: true, stockLeft: 2 });
    expect(data.faq.map((item) => item.faqId)).toEqual(['f1', 'f2']);
    expect(data.theme.roles.light.accent).toMatch(/^#/);

    const text = JSON.stringify(data);
    for (const secret of ['secret-venmo', 'Honeycrisp', 'docs.google.com', 'baker@example.com', 'Hidden Tart', 'Staff Bread']) {
      expect(text).not.toContain(secret);
    }
  });

  it('sends the landing page’s own words and photo, saved in the app, and limits their length (LANDING-01)', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop).toMatchObject({ landingTitle: '', landingText: '', landingPhotoUrl: '' });
    expect(call('settings.save', { values: { landing_title: ' Life on\nour farm ', landing_text: 'Notes and bakes.' } }).ok).toBe(true);
    setSetting(env, 'landing_photo_file_id', 'landing_file_0000000000');
    env.cache.remove(STOREFRONT_CACHE_KEY);
    expect(visit().shop).toMatchObject({
      landingTitle: 'Life on our farm',
      landingText: 'Notes and bakes.',
      landingPhotoUrl: expect.stringContaining('landing_file_0000000000') as string,
    });
    expect(call('settings.save', { values: { landing_title: 'x'.repeat(81) } }).ok).toBe(false);
    expect(call('settings.save', { values: { landing_photo_file_id: 'someone_elses_file' } }).ok).toBe(false);
  });

  it('sends the paused flag, and never a News banner (BANNER-02)', async () => {
    const { env, visit } = await shop();
    env.tabs.appendRows('Settings', [{ key: 'announcement_text', value: 'Closed Thanksgiving week' }, { key: 'announcement_on', value: 'TRUE' }]);
    setSetting(env, 'paused', 'TRUE');
    expect(visit().shop).toMatchObject({ announcement: '', paused: true });
  });

  it('drops social links it cannot read instead of failing', async () => {
    const { env, visit } = await shop();
    setSetting(env, 'social_links_json', 'not json');
    expect(visit().shop.socialLinks).toEqual([]);
  });

  it('keeps a copy for a minute, and app saves clear it', async () => {
    const { env, call, visit } = await shop();
    expect(visit().shop.tagline).toBe('');
    setSetting(env, 'tagline', 'Typed in the Sheet');
    expect(visit().shop.tagline).toBe('');
    call('settings.save', { values: { tagline: 'Saved in the app' } });
    expect(env.cache.get(STOREFRONT_CACHE_KEY)).toBeNull();
    expect(visit().shop.tagline).toBe('Saved in the app');
  });

  it('sends tags in use and ingredient names only for goods that show them (BK-08)', async () => {
    const { env, visit } = await shop();
    env.tabs.appendRows('Tags', [
      { tag_id: 'tag_gf', name: 'Gluten free', sort: '2', active: 'TRUE' },
      { tag_id: 'tag_vg', name: 'Vegan', sort: '1', active: 'TRUE' },
      { tag_id: 'tag_old', name: 'Old', sort: '3', active: 'FALSE' },
      { tag_id: 'tag_none', name: 'Unused', sort: '4', active: 'TRUE' },
    ]);
    env.tabs.appendRows('Goods', [
      { good_id: 'g1', name: 'Rye', sort: '1', tag_ids: 'tag_gf | tag_old', show_ingredients: 'TRUE' },
      { good_id: 'g2', name: 'Pie', sort: '2', tag_ids: 'tag_vg' },
      { good_id: 'g3', name: 'Secret', sort: '3', status: 'Hidden', tag_ids: 'tag_none' },
    ]);
    env.tabs.appendRows('RecipeIngredients', [
      { good_id: 'g1', line_no: '2', ingredient: 'Water', qty: '6789', unit: 'g', note: 'warm' },
      { good_id: 'g1', line_no: '1', ingredient: 'Rye flour', qty: '1000', unit: 'g', note: '' },
      { good_id: 'g1', line_no: '3', ingredient: 'Water', qty: '50', unit: 'g', note: '' },
      { good_id: 'g2', line_no: '1', ingredient: 'Secret spice', qty: '1', unit: 'g', note: '' },
    ]);

    const data = visit();
    expect(data.tags).toEqual([
      { tagId: 'tag_vg', name: 'Vegan' },
      { tagId: 'tag_gf', name: 'Gluten free' },
    ]);
    expect(data.goods[0]).toMatchObject({ tagIds: ['tag_gf'], ingredients: ['Rye flour', 'Water'] });
    expect(data.goods[1]).toMatchObject({ tagIds: ['tag_vg'], ingredients: [] });
    const text = JSON.stringify(data);
    for (const secret of ['Secret spice', '6789', 'warm', 'Unused']) expect(text).not.toContain(secret);
  });

  it('sends a box with its goods and their ingredients and allergens together (BOX-01)', async () => {
    const { env, visit } = await shop();
    env.tabs.appendRows('Tags', [{ tag_id: 'tag_gf', name: 'Gluten free', sort: '1', active: 'TRUE' }]);
    env.tabs.appendRows('Goods', [
      { good_id: 'c1', name: 'Chocolate chip', sort: '1', allergens: 'Wheat, Milk', description: 'Chewy', image_url: 'https://example.com/c1.jpg', show_ingredients: 'TRUE' },
      { good_id: 'c2', name: 'Snickerdoodle', sort: '2', status: 'Hidden', allergens: 'Wheat, Eggs', tag_ids: 'tag_gf' },
      { good_id: 'b1', name: 'Cookie box', sort: '3', kind: 'box', allergens: 'Sesame', show_ingredients: 'TRUE' },
    ]);
    env.tabs.appendRows('RecipeIngredients', [
      { good_id: 'c1', line_no: '1', ingredient: 'Flour', qty: '200', unit: 'g', note: '' },
      { good_id: 'c2', line_no: '1', ingredient: 'flour', qty: '250', unit: 'g', note: '' },
      { good_id: 'c2', line_no: '2', ingredient: 'Cinnamon', qty: '5', unit: 'g', note: '' },
    ]);
    env.tabs.appendRows('BoxContents', [
      { box_id: 'b1', line_no: '2', good_id: 'c2', qty: '2' },
      { box_id: 'b1', line_no: '1', good_id: 'c1', qty: '4' },
    ]);

    const data = visit();
    expect(data.goods.find((good) => good.goodId === 'b1')).toMatchObject({
      boxContents: [
        { goodId: 'c1', name: 'Chocolate chip', qty: 4, description: 'Chewy', imageUrl: 'https://example.com/c1.jpg', allergens: 'Wheat, Milk', ingredients: ['Flour'] },
        // Hidden goods in a box can be looked at inside it (BOX-03); ingredients only when Show ingredients is on.
        { goodId: 'c2', name: 'Snickerdoodle', qty: 2, tagIds: ['tag_gf'], allergens: 'Wheat, Eggs', ingredients: [] },
      ],
      ingredients: ['Flour', 'Cinnamon'],
      allergens: 'Sesame, Wheat, Milk, Eggs',
    });
    expect(data.goods.find((good) => good.goodId === 'c1')).toMatchObject({ boxContents: [] });
    expect(data.tags).toEqual([{ tagId: 'tag_gf', name: 'Gluten free' }]);
  });

  it('shows a box’s goods only inside the box, and Coming soon when the box’s dates haven’t started (BOX-02, BOX-03)', async () => {
    const { env, visit } = await shop();
    env.tabs.appendRows('Goods', [
      { good_id: 'c1', name: 'Chocolate chip', sort: '1', sellable: 'FALSE' },
      { good_id: 'c2', name: 'Snickerdoodle', sort: '2' },
      { good_id: 'c3', name: 'Secret cookie', sort: '3', sellable: 'FALSE', status: 'Hidden' },
      { good_id: 'b1', name: 'Cookie box', sort: '5', kind: 'box', price: '20', available_dates: '2026-12-20' },
    ]);
    env.tabs.appendRows('BoxContents', [
      { box_id: 'b1', line_no: '1', good_id: 'c1', qty: '4' },
      { box_id: 'b1', line_no: '2', good_id: 'c2', qty: '2' },
      { box_id: 'b1', line_no: '3', good_id: 'c3', qty: '2' },
    ]);

    const goods = visit().goods;
    expect(goods.map((good) => good.goodId)).toEqual(['c2', 'b1']);
    expect(goods.find((good) => good.goodId === 'b1')).toMatchObject({ comingSoon: true });
    expect(goods.find((good) => good.goodId === 'b1')?.boxContents.map((item) => item.goodId)).toEqual(['c1', 'c2', 'c3']);
    expect(goods.find((good) => good.goodId === 'c2')).toMatchObject({ comingSoon: false, inBoxes: ['Cookie box'] });
  });
});
