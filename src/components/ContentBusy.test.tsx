import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { renderWithProviders } from '../../tests/renderWithProviders';
import { ContentBusy } from './ContentBusy';
import classes from './ContentBusy.module.css';

describe('ContentBusy', () => {
  it.each(['light', 'dark'] as const)('covers the whole content area while saving (%s mode)', (colorScheme) => {
    renderWithProviders(<ContentBusy visible label="Saving the order" />, { colorScheme });
    const status = screen.getByRole('status', { name: 'Saving the order' });
    expect(status.closest(`.${classes.root}`)).not.toBeNull();
  });

  it('shows nothing when not saving', () => {
    renderWithProviders(<ContentBusy visible={false} />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});
