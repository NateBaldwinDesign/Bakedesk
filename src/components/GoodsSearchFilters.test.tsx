import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { GoodsSearchFilters } from './GoodsSearchFilters';
import type { MenuFilter } from '../storefront/menu';

const options = {
  categories: [{ value: 'cookies', label: 'Cookies' }, { value: 'pies', label: 'Pies' }],
  tags: [{ value: 'vegan', label: 'Vegan' }, { value: 'gf', label: 'Gluten free' }],
};

function Controls({ empty = false, long = false }: { empty?: boolean; long?: boolean }) {
  const [value, onChange] = useState<MenuFilter>({ categoryIds: [], tagIds: [], query: '' });
  const data = long ? { ...options, categories: [{ value: 'long', label: 'Very long category '.repeat(15).trim() }] } : options;
  return <GoodsSearchFilters section="the menu" value={value} onChange={onChange} options={empty ? { categories: [], tags: [] } : data} count={3} />;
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

describe('GoodsSearchFilters', () => {
  it.each(['light', 'dark'] as const)('uses labeled multi-selects and clear actions in %s mode', async (colorScheme) => {
    renderWithProviders(<Controls />, { colorScheme, accent: '#2255aa' });
    expect(screen.getByRole('combobox', { name: 'Categories' }).tagName).toBe('BUTTON');
    await userEvent.click(screen.getByRole('combobox', { name: 'Categories' }));
    await userEvent.click(await screen.findByRole('option', { name: 'Cookies' }));
    expect(screen.getByRole('combobox', { name: 'Categories' }).tagName).toBe('INPUT');
    await userEvent.click(screen.getByRole('option', { name: 'Pies' }));
    expect(screen.getByRole('option', { name: 'Cookies' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('option', { name: 'Pies' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Escape}');
    await userEvent.type(screen.getByRole('searchbox'), 'apple');
    await userEvent.click(screen.getByRole('button', { name: 'Clear search' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it.each([false, true])('keeps mobile selections when reopening and returns focus on Escape (reduced motion: %s)', async (reducedMotion) => {
    const original = window.matchMedia;
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      ...original(query),
      matches: query.startsWith('(max-width:') || (reducedMotion && query === '(prefers-reduced-motion: reduce)'),
    })));
    renderWithProviders(<Controls />);
    expect(screen.queryByRole('combobox', { name: 'Categories' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Filter the menu' }));
    const popover = await screen.findByRole('dialog', { name: 'Filter the menu' });
    await waitFor(() => expect(popover).toBeVisible());
    const trigger = screen.getByRole('button', { name: 'Filter the menu' });
    await userEvent.click(within(popover).getByRole('combobox', { name: 'Tags' }));
    await userEvent.click(within(popover).getByRole('option', { name: 'Vegan' }));
    expect(popover).toBeInTheDocument();
    expect(trigger).toHaveAccessibleName('Filter the menu (1 selected)');
    await userEvent.keyboard('{Escape}');
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    await waitFor(() => expect(trigger).toHaveFocus());
    expect(trigger).toBeInTheDocument();
    await userEvent.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const reopened = await screen.findByRole('dialog', { name: 'Filter the menu (1 selected)' });
    await waitFor(() => expect(reopened).toBeVisible());
    await userEvent.click(within(reopened).getByRole('combobox', { name: 'Tags' }));
    expect(await within(reopened).findByRole('option', { name: 'Vegan' })).toHaveAttribute('aria-selected', 'true');
  });

  it('omits empty pickers while retaining search', () => {
    renderWithProviders(<Controls empty />);
    expect(screen.getByRole('searchbox')).toBeInTheDocument();
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Filter the menu/ })).not.toBeInTheDocument();
  });

  it('supports long category labels and keyboard selection', async () => {
    renderWithProviders(<Controls long />);
    const categories = screen.getByRole('combobox', { name: 'Categories' });
    await userEvent.click(categories);
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('option', { name: 'Very long category '.repeat(15).trim() })).toHaveAttribute('aria-selected', 'true');
    await userEvent.keyboard('{Escape}');
    await userEvent.click(screen.getByRole('button', { name: 'Clear categories' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });

  it('loads and opens the requested picker from the keyboard', async () => {
    renderWithProviders(<Controls />);
    screen.getByRole('combobox', { name: 'Tags' }).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(await screen.findByRole('option', { name: 'Vegan' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tags' })).toHaveFocus();
    await userEvent.keyboard('{ArrowDown}{Enter}');
    expect(screen.getByRole('option', { name: 'Vegan' })).toHaveAttribute('aria-selected', 'true');
  });

  it('retains selections and the clear action when the phone popover becomes the desktop row', async () => {
    const original = window.matchMedia;
    let change: ((event: MediaQueryListEvent) => void) | undefined;
    vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
      ...original(query),
      matches: query.startsWith('(max-width:'),
      addEventListener: (_event: string, listener: (event: MediaQueryListEvent) => void) => {
        if (query.startsWith('(max-width:')) change = listener;
      },
    })));
    renderWithProviders(<Controls />);
    await userEvent.click(screen.getByRole('button', { name: 'Filter the menu' }));
    const popover = await screen.findByRole('dialog', { name: 'Filter the menu' });
    await waitFor(() => expect(popover).toBeVisible());
    await userEvent.click(within(popover).getByRole('combobox', { name: 'Tags' }));
    await userEvent.click(within(popover).getByRole('option', { name: 'Vegan' }));
    act(() => change?.(Object.assign(new Event('change'), { matches: false, media: '' })));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Tags' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Clear filters' }));
    expect(screen.queryByRole('button', { name: 'Clear filters' })).not.toBeInTheDocument();
  });
});
