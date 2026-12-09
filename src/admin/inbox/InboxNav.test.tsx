import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { InboxNav } from './InboxNav';

describe('InboxNav', () => {
  it.each(['light', 'dark'] as const)('switches between Messages and Reviews in %s mode', async (colorScheme) => {
    renderWithProviders(
      <MemoryRouter initialEntries={['/admin/inbox']}>
        <Routes>
          <Route path="/admin/inbox" element={<InboxNav current="Messages" />} />
          <Route path="/admin/inbox/reviews" element={<InboxNav current="Reviews" />} />
          <Route path="/admin/inbox/archived" element={<InboxNav current="Archived" />} />
        </Routes>
      </MemoryRouter>,
      { colorScheme, accent: '#2255aa' },
    );
    const group = screen.getByRole('radiogroup', { name: 'Inbox pages' });
    expect(group).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Messages' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Reviews' }));
    expect(await screen.findByRole('radio', { name: 'Reviews' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Archived' }));
    expect(await screen.findByRole('radio', { name: 'Archived' })).toBeChecked();
  });
});
