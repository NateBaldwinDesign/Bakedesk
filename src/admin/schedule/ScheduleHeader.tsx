/** The top of Schedule's two pages, Calendar and Drops (SC-01). */
import type { ReactNode } from 'react';
import { Group, SegmentedControl, Stack, Title } from '@mantine/core';
import { useNavigate } from 'react-router';
import { useIsWideScreen } from '../shell/useIsWideScreen';

export const SCHEDULE_PAGES = [
  { value: 'calendar', label: 'Calendar', to: '/admin/schedule' },
  { value: 'drops', label: 'Drops', to: '/admin/schedule/drops' },
] as const;
export type SchedulePage = (typeof SCHEDULE_PAGES)[number]['value'];

const WIDE_TITLES: Record<SchedulePage, string> = { calendar: 'Schedule', drops: 'Drops' };

/**
 * The page title, its main action and, on phones, a switch between Calendar and Drops. Wider screens pick the page
 * from the side navigation instead (D-043).
 */
export function ScheduleHeader({ page, actions }: { page: SchedulePage; actions?: ReactNode }) {
  const isWide = useIsWideScreen();
  const navigate = useNavigate();
  return (
    <Stack gap="md">
      <Group justify="space-between" wrap="nowrap">
        <Title order={1}>{isWide ? WIDE_TITLES[page] : 'Schedule'}</Title>
        {actions}
      </Group>
      {!isWide && (
        <SegmentedControl
          fullWidth
          aria-label="Schedule pages"
          data={SCHEDULE_PAGES.map(({ value, label }) => ({ value, label }))}
          value={page}
          onChange={(value) => void navigate(SCHEDULE_PAGES.find((entry) => entry.value === value)?.to ?? '/admin/schedule')}
        />
      )}
    </Stack>
  );
}
