import { useEffect } from 'react';
import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import { useQueryClient } from '@tanstack/react-query';
import { renderWithProviders } from '../../../tests/renderWithProviders';
import { useTabBadges } from './tabBadges';

function BadgeProbe() {
  const client = useQueryClient();
  const badges = useTabBadges('shop-1');
  useEffect(() => {
    client.setQueryData(['messages', 'shop-1'], { messages: [
      { answered: false },
      { answered: false, archived: true },
      { answered: true, archived: false },
    ] });
  }, [client]);
  return <span>{badges['/admin/inbox']?.label ?? 'No new messages'}</span>;
}

describe('Inbox count', () => {
  it('counts only active unanswered messages, including messages from older scripts', async () => {
    renderWithProviders(<BadgeProbe />);
    expect(await screen.findByText('1 unanswered')).toBeInTheDocument();
  });
});
