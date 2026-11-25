import type { ReactNode } from 'react';
import { Stack, Text, Title } from '@mantine/core';

interface ScreenPlaceholderProps {
  title: string;
  children: ReactNode;
}

/** A titled screen with a short note, used until the real screen is built. */
export function ScreenPlaceholder({ title, children }: ScreenPlaceholderProps) {
  return (
    <Stack gap="xs">
      <Title order={2}>{title}</Title>
      <Text c="dimmed">{children}</Text>
    </Stack>
  );
}
