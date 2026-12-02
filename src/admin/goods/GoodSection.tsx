import type { ReactNode } from 'react';
import { Card, Stack, Title } from '@mantine/core';
import classes from './GoodEditor.module.css';

/** A titled card on the good editor's Sale settings and Recipe tabs. */
export function GoodSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card withBorder component="section" aria-label={title} p={{ base: 'md', sm: 'lg' }}>
      <Stack gap="md">
        <Title order={2} size="h3" className={classes.sectionTitle}>
          {title}
        </Title>
        {children}
      </Stack>
    </Card>
  );
}
