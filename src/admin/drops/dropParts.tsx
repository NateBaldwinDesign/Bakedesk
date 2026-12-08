/** Small pieces the Drops list, drop page and drop editor share, kept apart so each page loads only what it shows. */
import { Button } from '@mantine/core';
import { IconChevronLeft } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import type { DropState } from '../../logic/drops';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { needsScriptUpdate } from './dropsApi';

export function BackToDrops() {
  return (
    <Button component={Link} to="/admin/drops" variant="subtle" leftSection={<IconChevronLeft aria-hidden size={20} />} mih={44} px="xs" style={{ alignSelf: 'flex-start' }}>
      Back to Drops
    </Button>
  );
}

export const STATE_BADGE: Record<DropState, { label: string; color?: string; variant: 'light' | 'outline' }> = {
  open: { label: 'Open', color: STATUS_COLOR.success, variant: 'light' },
  upcoming: { label: 'Upcoming', variant: 'light' },
  closed: { label: 'Closed', color: 'neutral', variant: 'outline' },
};

export function dropsErrorText(error: unknown): string {
  if (needsScriptUpdate(error)) return 'Update your shop script to the newest version to use drops. The setup guide shows how.';
  // The script explains which drop clashes or which good is taken (DR-01).
  if (error instanceof ApiError && error.code === 'CONFLICT') return error.message;
  return friendlyError(error);
}
