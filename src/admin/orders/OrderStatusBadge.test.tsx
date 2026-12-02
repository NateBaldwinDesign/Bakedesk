import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { ORDER_STATUSES } from '../../logic/model';
import { OrderStatusBadge, statusStyle } from './OrderStatusBadge';

describe('OrderStatusBadge (D-082)', () => {
  it('gives every stage its own look and never borrows the accent', () => {
    const looks = ORDER_STATUSES.map((status) => statusStyle(status));
    expect(new Set(looks.map((look) => `${look.color}/${look.variant}`)).size).toBe(ORDER_STATUSES.length);
    expect(looks.map((look) => look.color)).not.toContain('accent');
  });

  it('never fills a badge with gray, which has no readable text color in dark mode', () => {
    const looks = ORDER_STATUSES.map((status) => statusStyle(status));
    expect(looks.filter((look) => look.color === 'neutral' && look.variant === 'filled')).toEqual([]);
  });

  it.each(['light', 'dark'] as const)('shows the status in words in %s mode', (colorScheme) => {
    renderWithProviders(<OrderStatusBadge status="Pending Deposit" />, { colorScheme, accent: '#2255aa' });
    expect(screen.getByText('Pending Deposit')).toBeInTheDocument();
  });
});
