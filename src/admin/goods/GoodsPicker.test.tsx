import { describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { AddGoodsPicker, OneGoodPicker } from './GoodsPicker';
import type { PickerGood } from './pickerFilter';

const good = (goodId: string, name: string, overrides: Partial<PickerGood> = {}): PickerGood => ({
  goodId,
  name,
  detail: '$5.00',
  categoryId: '',
  tagIds: [],
  searchText: '',
  imageUrl: '',
  isBox: false,
  added: false,
  ...overrides,
});

const goods = [
  good('g1', 'Sourdough Loaf', { categoryId: 'bread', tagIds: ['vegan'] }),
  good('g2', 'Lemon Tart', { categoryId: 'pastry', tagIds: ['gf'], searchText: 'Milk' }),
  good('g3', 'Rye Bread', { categoryId: 'bread', added: true }),
];
const categories = [
  { categoryId: 'bread', name: 'Breads' },
  { categoryId: 'pastry', name: 'Pastries' },
];
const tags = [
  { tagId: 'vegan', name: 'Vegan' },
  { tagId: 'gf', name: 'Gluten free' },
];

const list = () => within(screen.getByRole('list', { name: 'Goods' }));

describe('AddGoodsPicker', () => {
  it.each(['light', 'dark'] as const)('narrows by search, category and tag in %s mode', async (colorScheme) => {
    const user = userEvent.setup();
    renderWithProviders(<AddGoodsPicker label="Add goods" title="Add goods to the drop" goods={goods} categories={categories} tags={tags} onAdd={vi.fn()} />, {
      colorScheme,
      accent: '#2255aa',
    });
    await user.click(screen.getByRole('button', { name: 'Add goods: Choose goods' }));
    expect(await screen.findByText('3 goods')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Search goods' }), 'milk');
    expect(list().getByText('Lemon Tart')).toBeInTheDocument();
    expect(list().queryByText('Sourdough Loaf')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await user.click(screen.getByRole('radio', { name: 'Breads' }));
    expect(screen.getByText('2 goods')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: 'Vegan' }));
    expect(screen.getByText('1 good')).toBeInTheDocument();
    expect(list().getByText('Sourdough Loaf')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await user.type(screen.getByRole('searchbox', { name: 'Search goods' }), 'cookie');
    expect(screen.getByText(/No goods match/)).toBeInTheDocument();
  });

  it('shows added goods greyed out and adds the ticked ones in order', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn();
    renderWithProviders(<AddGoodsPicker label="Add goods" title="Add goods" goods={goods} onAdd={onAdd} />);
    await user.click(screen.getByRole('button', { name: 'Add goods: Choose goods' }));

    const rye = await screen.findByRole('checkbox', { name: /Rye Bread/ });
    expect(rye).toBeChecked();
    expect(rye).toBeDisabled();
    expect(list().getByText('Added')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Add goods' })).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Lemon Tart/ }));
    await user.click(screen.getByRole('checkbox', { name: /Sourdough Loaf/ }));
    await user.click(screen.getByRole('button', { name: 'Add 2 goods' }));
    expect(onAdd).toHaveBeenCalledWith(['g2', 'g1']);
  });

  it('stops ticking once the limit is reached', async () => {
    const user = userEvent.setup();
    renderWithProviders(<AddGoodsPicker label="Add goods" title="Add goods" goods={goods} room={1} roomNote="A box holds up to 20 goods." onAdd={vi.fn()} />);
    await user.click(screen.getByRole('button', { name: 'Add goods: Choose goods' }));
    await user.click(await screen.findByRole('checkbox', { name: /Lemon Tart/ }));
    expect(screen.getByRole('checkbox', { name: /Sourdough Loaf/ })).toBeDisabled();
    expect(screen.getByText('A box holds up to 20 goods.')).toBeInTheDocument();
  });

  it('can’t open when every good is already added', () => {
    renderWithProviders(<AddGoodsPicker label="Add goods" title="Add goods" goods={[goods[2]!]} onAdd={vi.fn()} />);
    expect(screen.getByRole('button', { name: 'Add goods: No more goods to add' })).toBeDisabled();
  });
});

describe('OneGoodPicker', () => {
  it('picks one good and closes', async () => {
    const user = userEvent.setup();
    const onPick = vi.fn();
    renderWithProviders(<OneGoodPicker label="Good" title="Pick a good" goods={goods} value="" onPick={onPick} />);
    await user.click(screen.getByRole('button', { name: 'Good: Pick a good' }));
    await user.click(within(await screen.findByRole('list', { name: 'Goods' })).getByRole('button', { name: /Lemon Tart/ }));
    expect(onPick).toHaveBeenCalledWith('g2');
    await waitFor(() => expect(screen.queryByRole('list', { name: 'Goods' })).not.toBeInTheDocument());
  });
});
