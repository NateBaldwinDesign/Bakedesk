import type { ReactNode } from 'react';
import { Stack, Text, Title } from '@mantine/core';

interface ScreenPlaceholderProps {
  title: string;
  children: ReactNode;
  /** 1 on standalone pages, which have no other page heading; 2 inside the admin frame. */
  order?: 1 | 2;
}

/** A titled screen with a short note, used until the real screen is built. */
export function ScreenPlaceholder({ title, children, order = 2 }: ScreenPlaceholderProps) {
  return (
    <Stack gap="xs">
      <Title order={order} size={order === 1 ? 'h1' : 'h2'}>
        {title}
      </Title>
      <Text c="dimmed">{children}</Text>
    </Stack>
  );
}
