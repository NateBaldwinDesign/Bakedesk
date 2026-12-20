import { expect } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import type { UserEvent as FullUserEvent } from '@testing-library/user-event';

/** `userEvent` itself or one from `userEvent.setup()`. */
type UserEvent = Pick<FullUserEvent, 'click'>;

/** Opens a goods picker by its field label, like "Add goods". */
export async function openGoodsPicker(user: UserEvent, label: string) {
  await user.click(screen.getByRole('button', { name: new RegExp(`^${label}:`) }));
  return within(await screen.findByRole('list', { name: 'Goods' }));
}

/** Names of the goods the open picker offers. */
export function offeredGoods() {
  return within(screen.getByRole('list', { name: 'Goods' }))
    .getAllByRole('listitem')
    .map((item) => item.querySelector('p')?.textContent ?? '');
}

/** Closes the open picker without picking anything. */
export async function closeGoodsPicker(user: UserEvent) {
  const sheet = screen.getByRole('list', { name: 'Goods' }).closest<HTMLElement>('[role="dialog"]')!;
  await user.click(within(sheet).getByRole('button', { name: 'Close' }));
  await waitFor(() => expect(screen.queryByRole('list', { name: 'Goods' })).not.toBeInTheDocument());
}

/** Ticks goods by name in an "Add goods" picker and adds them. */
export async function addGoods(user: UserEvent, names: string[], label = 'Add goods') {
  const list = await openGoodsPicker(user, label);
  for (const name of names) await user.click(list.getByRole('checkbox', { name: new RegExp(`^${escape(name)}`) }));
  await user.click(screen.getByRole('button', { name: names.length === 1 ? 'Add 1 good' : `Add ${names.length} goods` }));
  await waitFor(() => expect(screen.queryByRole('list', { name: 'Goods' })).not.toBeInTheDocument());
}

/** Picks one good by name in a single-pick picker. */
export async function pickGood(user: UserEvent, label: string, name: string) {
  const list = await openGoodsPicker(user, label);
  await user.click(list.getByRole('button', { name: new RegExp(`^${escape(name)}`) }));
  await waitFor(() => expect(screen.queryByRole('list', { name: 'Goods' })).not.toBeInTheDocument());
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
