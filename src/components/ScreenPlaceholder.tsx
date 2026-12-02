import type { ReactNode } from 'react';
import { Stack, Text, Title } from '@mantine/core';

interface ScreenPlaceholderProps {
  title: string;
  children: ReactNode;
  /** Every page's title is its one H1; 2 only when the placeholder sits under another page title. */
  order?: 1 | 2;
}

/** A titled screen with a short note, used until the real screen is built. */
export function ScreenPlaceholder({ title, children, order = 1 }: ScreenPlaceholderProps) {
  return (
    <Stack gap="xs">
      <Title order={order} size={order === 1 ? 'h1' : 'h2'}>
        {title}
      </Title>
      <Text c="dimmed">{children}</Text>
    </Stack>
  );
}
