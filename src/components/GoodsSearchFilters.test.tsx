import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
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

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 200, 44));
  vi.spyOn(document.documentElement, 'clientWidth', 'get').mockReturnValue(1024);
  vi.spyOn(document.documentElement, 'clientHeight', 'get').mockReturnValue(768);
});

const phone = () => {
  const original = window.matchMedia;
  let change: ((event: MediaQueryListEvent) => void) | undefined;
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    ...original(query),
    matches: query.startsWith('(max-width:'),
    addEventListener: (_event: string, listener: (event: MediaQueryListEvent) => void) => {
      if (query.startsWith('(max-width:')) change = listener;
    },
  })));
  return () => act(() => change?.(Object.assign(new Event('change'), { matches: false, media: '' })));
};

describe('GoodsSearchFilters', () => {
  it.each(['light', 'dark'] as const)('picks one category at a time, with no tags picker, in %s mode', async (colorScheme) => {
    renderWithProviders(<Controls />, { colorScheme, accent: '#2255aa' });
    expect(screen.queryByRole('combobox', { name: /Tags/ })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' }).tagName).toBe('BUTTON');
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Cookies' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('Cookies');
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Pies' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('Pies');
    await userEvent.click(screen.getByRole('combobox', { name: 'Category' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Other goods' }));
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('Other goods');
    await userEvent.type(screen.getByRole('searchbox'), 'vegan');
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('');
  });

  it('keeps the phone choice when reopening and returns focus on Escape', async () => {
    phone();
    renderWithProviders(<Controls />);
    expect(screen.queryByRole('combobox', { name: 'Category' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Filter the menu' }));
    const popover = await screen.findByRole('dialog', { name: 'Filter the menu' });
    await waitFor(() => expect(popover).toBeVisible());
    const trigger = screen.getByRole('button', { name: 'Filter the menu' });
    await userEvent.click(within(popover).getByRole('combobox', { name: 'Category' }));
    await userEvent.click(within(popover).getByRole('option', { name: 'Pies' }));
    expect(trigger).toHaveAccessibleName('Filter the menu (1 selected)');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    await userEvent.click(trigger);
    const reopened = await screen.findByRole('dialog', { name: 'Filter the menu (1 selected)' });
    await waitFor(() => expect(reopened).toBeVisible());
    expect(within(reopened).getByRole('combobox', { name: 'Category' })).toHaveValue('Pies');
  });

  it('omits the picker while retaining search', () => {
    renderWithProviders(<Controls empty />);
    expect(screen.getByRole('searchbox')).toHaveAttribute('placeholder', 'Name, flavor or tag');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filter the menu/ })).not.toBeInTheDocument();
  });

  it('supports long category labels, keyboard selection and clearing', async () => {
    renderWithProviders(<Controls long />);
    screen.getByRole('combobox', { name: 'Category' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(await screen.findByRole('option', { name: 'Very long category '.repeat(15).trim() })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('Very long category '.repeat(15).trim());
    await userEvent.click(screen.getByRole('button', { name: 'Clear category' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('keeps the choice and the clear action when the phone popover becomes the desktop row', async () => {
    const toDesktop = phone();
    renderWithProviders(<Controls />);
    await userEvent.click(screen.getByRole('button', { name: 'Filter the menu' }));
    const popover = await screen.findByRole('dialog', { name: 'Filter the menu' });
    await waitFor(() => expect(popover).toBeVisible());
    await userEvent.click(within(popover).getByRole('combobox', { name: 'Category' }));
    await userEvent.click(within(popover).getByRole('option', { name: 'Cookies' }));
    toDesktop();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Category' })).toHaveValue('Cookies');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
});
