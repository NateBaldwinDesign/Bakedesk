import type { ReactNode } from 'react';
import { Container } from '@mantine/core';
import classes from './StandalonePage.module.css';

/**
 * A full screen without the admin navigation (storefront, invoice, not set up), kept clear of the notch and home bar.
 * `wide` drops the reading column so the page can lay out full-width bands with their own inner width (D-076).
 */
export function StandalonePage({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
  if (wide) {
    return (
      <main className={classes.wide} data-testid="wide-page">
        {children}
      </main>
    );
  }
  return (
    <Container component="main" size="xs" className={classes.page}>
      {children}
    </Container>
  );
}
