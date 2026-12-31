/** The bar under a list while the baker selects several items (GOODS-BULK-01, BLOG-BULK-01). Its main action is `children`. */
import type { ReactNode } from 'react';
import { Button, Group, Paper, Stack, Text } from '@mantine/core';
import classes from './SelectionBar.module.css';

export function SelectionBar({
  label,
  count,
  busy = false,
  notice,
  onSelectAll,
  onClear,
  onCancel,
  children,
}: {
  /** Names the bar for screen readers, like "Selected goods". */
  label: string;
  count: number;
  /** True while the main action runs, so the selection can't change under it. */
  busy?: boolean;
  /** Something the baker must see next to the main action, like why it failed. */
  notice?: ReactNode;
  onSelectAll: () => void;
  onClear: () => void;
  onCancel: () => void;
  children: ReactNode;
}) {
  return (
    <Paper withBorder p="sm" className={classes.bar} role="region" aria-label={label}>
      <Stack gap="xs">
        {notice}
        <Group justify="space-between" gap="xs">
          <Text fw={600} aria-live="polite">
            {count} selected
          </Text>
          <Group gap="xs">
            <Button variant="subtle" size="compact-sm" disabled={busy} onClick={onSelectAll}>
              Select all shown
            </Button>
            <Button variant="subtle" size="compact-sm" disabled={busy || count === 0} onClick={onClear}>
              Clear
            </Button>
            <Button variant="default" size="compact-sm" disabled={busy} onClick={onCancel}>
              Cancel
            </Button>
            {children}
          </Group>
        </Group>
      </Stack>
    </Paper>
  );
}
