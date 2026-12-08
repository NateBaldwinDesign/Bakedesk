import { describe, expect, it } from 'vitest';
import { ADMIN_ACTION_NAMES } from './Main';
import { CONFLICT_GUARDS } from './Conflicts';
import { signedInShop } from './testEnv';

describe('the conflict check', () => {
  it('guards only real admin actions', () => {
    for (const action of Object.keys(CONFLICT_GUARDS)) expect(ADMIN_ACTION_NAMES).toContain(action);
  });

  async function shopWithTag() {
    const shop = await signedInShop();
    const created = shop.call('tags.save', { tag: { name: 'Vegan', active: true } });
    if (!created.ok) throw new Error('Could not add a tag.');
    const tagId = shop.env.tabs.readRows('Tags').find((row) => row.name === 'Vegan')?.tag_id ?? '';
    return { ...shop, tagId };
  }

  it('refuses a change when the item changed after the app read it', async () => {
    const { env, tagId, token } = await shopWithTag();
    const { handleRequest } = await import('./Main');
    const index = env.tabs.readRows('Tags').findIndex((row) => row.tag_id === tagId);
    env.tabs.updateCells('Tags', index, { updated_at: '2030-01-01T00:00:00.000Z', name: 'Vegan friendly' });
    const reply = handleRequest(
      JSON.stringify({ action: 'tags.save', token, seenAt: '2029-12-31T00:00:00.000Z', payload: { tag: { tagId, name: 'Plant based', active: true } } }),
      env,
    );
    expect(reply.ok).toBe(false);
    if (!reply.ok) expect(reply.error.code).toBe('CONFLICT');
    expect(env.tabs.readRows('Tags')[index]?.name).toBe('Vegan friendly');
  });

  it('lets the change through when the app has seen the latest version', async () => {
    const { env, tagId, token } = await shopWithTag();
    const { handleRequest } = await import('./Main');
    const reply = handleRequest(
      JSON.stringify({ action: 'tags.save', token, seenAt: '2099-01-01T00:00:00.000Z', payload: { tag: { tagId, name: 'Plant based', active: true } } }),
      env,
    );
    expect(reply.ok).toBe(true);
  });

  it('skips the check with no seenAt, for new items and for an unreadable stamp', async () => {
    const { env, tagId, token } = await shopWithTag();
    const { handleRequest } = await import('./Main');
    const save = (body: object) => handleRequest(JSON.stringify({ action: 'tags.save', token, ...body }), env);
    expect(save({ payload: { tag: { tagId, name: 'A', active: true } } }).ok).toBe(true);
    expect(save({ seenAt: '2000-01-01T00:00:00.000Z', payload: { tag: { name: 'Nut free', active: true } } }).ok).toBe(true);
    expect(save({ seenAt: 'not a date', payload: { tag: { tagId, name: 'B', active: true } } }).ok).toBe(true);
    const index = env.tabs.readRows('Tags').findIndex((row) => row.tag_id === tagId);
    env.tabs.updateCells('Tags', index, { updated_at: 'typed by hand' });
    expect(save({ seenAt: '2000-01-01T00:00:00.000Z', payload: { tag: { tagId, name: 'C', active: true } } }).ok).toBe(true);
  });

  it.each(['orders.sendInvoice', 'orders.paymentNotReceived'])(
    'refuses a %s retry after the first try saved, so the customer gets one email (D-188)',
    async (action) => {
      const { env, token } = await signedInShop();
      env.tabs.appendRows('Orders', [
        {
          order_id: 'o1',
          order_number: '2026-0001',
          status: 'Request',
          customer_name: 'Ada',
          customer_email: 'ada@example.com',
          total: '30.00',
          customer_marked_paid_at: '2026-11-29T10:00:00Z',
          updated_at: '2026-11-29T10:00:00Z',
        },
      ]);
      const { handleRequest } = await import('./Main');
      const send = () =>
        handleRequest(
          JSON.stringify({ action, token, seenAt: '2026-11-30T00:00:00.000Z', payload: { orderId: 'o1', email: true, siteUrl: 'https://x.example/' } }),
          env,
        );
      expect(send().ok).toBe(true);
      const retry = send();
      expect(!retry.ok && retry.error.code).toBe('CONFLICT');
      expect(env.mailbox).toHaveLength(1);
    },
  );

  it('asks for sign-in before saying anything about the item', async () => {
    const { env, tagId } = await shopWithTag();
    const { handleRequest } = await import('./Main');
    const reply = handleRequest(
      JSON.stringify({ action: 'tags.save', seenAt: '2000-01-01T00:00:00.000Z', payload: { tag: { tagId, name: 'X', active: true } } }),
      env,
    );
    expect(!reply.ok && reply.error.code).toBe('UNAUTHORIZED');
  });
});
