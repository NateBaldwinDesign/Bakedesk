import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { GoodsSearchFilters } from './GoodsSearchFilters';
import type { MenuFilter } from '../storefront/menu';

const options = {
  categories: [{ value: 'cookies', label: 'Cookies' }, { value: 'pies', label: 'Pies' }, { value: '', label: 'Other goods' }],
};

function Controls({ empty = false, long = false }: { empty?: boolean; long?: boolean }) {
  const [value, onChange] = useState<MenuFilter>({ query: '' });
  const data = long ? { categories: [{ value: 'long', label: 'Very long category '.repeat(15).trim() }] } : options;
  return <GoodsSearchFilters section="the menu" value={value} onChange={onChange} options={empty ? { categories: [] } : data} count={3} />;
}

afterEach(() => vi.unstubAllGlobals());

describe('GoodsSearchFilters', () => {
  it.each([
    ['light', false],
    ['dark', false],
    ['light', true],
    ['dark', true],
  ] as const)('uses only a native single-category picker in %s mode (phone: %s)', async (colorScheme, mobile) => {
    const original = window.matchMedia;
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      ...original(query), matches: mobile && query.startsWith('(max-width:'),
    })));
    renderWithProviders(<Controls />, { colorScheme, accent: '#2255aa' });
    const picker = screen.getByRole('combobox', { name: 'Category' });
    expect(picker.tagName).toBe('SELECT');
    expect(picker).not.toHaveAttribute('multiple');
    expect(screen.getAllByRole('combobox')).toHaveLength(1);
    expect(within(picker).getAllByRole('option').map((option) => option.textContent))
      .toEqual(['All categories', 'Cookies', 'Pies', 'Other goods']);
    expect(screen.queryByRole('button', { name: /Filter the menu/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await userEvent.selectOptions(picker, 'Cookies');
    expect(picker).toHaveValue('cookies');
    await userEvent.selectOptions(picker, 'Pies');
    expect(picker).toHaveValue('pies');
    await userEvent.selectOptions(picker, 'Other goods');
    expect(within(picker).getByRole('option', { name: 'Other goods' })).toHaveProperty('selected', true);
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(within(picker).getByRole('option', { name: 'All categories' })).toHaveProperty('selected', true);
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('keeps search when selecting a category or returning to all categories', async () => {
    renderWithProviders(<Controls />);
    const search = screen.getByRole('searchbox');
    const picker = screen.getByRole('combobox', { name: 'Category' });
    await userEvent.type(search, 'vegan');
    await userEvent.selectOptions(picker, 'Cookies');
    await userEvent.selectOptions(picker, 'All categories');
    expect(search).toHaveValue('vegan');
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(search).toHaveValue('');
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('omits the picker when no categories are available', () => {
    renderWithProviders(<Controls empty />);
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Name, flavor or tag');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
  });

  it('keeps long category labels in the native option list', async () => {
    renderWithProviders(<Controls long />);
    const picker = screen.getByRole('combobox', { name: 'Category' });
    await userEvent.selectOptions(picker, 'Very long category '.repeat(15).trim());
    expect(picker).toHaveValue('long');
  });
});
