import { describe, expect, it } from 'vitest';
import { act, fireEvent, screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { StoreHeader } from './StoreHeader';

describe('StoreHeader', () => {
  it.each(['light', 'dark'] as const)('shows its shadow only once the page scrolls (%s)', (colorScheme) => {
    renderWithProviders(<StoreHeader name="Crumb & Co" logoUrl="" links={[]} />, { colorScheme });
    const header = screen.getByRole('banner');
    expect(header).not.toHaveAttribute('data-scrolled');
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 120, configurable: true });
      fireEvent.scroll(window);
    });
    expect(header).toHaveAttribute('data-scrolled');
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
      fireEvent.scroll(window);
    });
    expect(header).not.toHaveAttribute('data-scrolled');
  });
});
