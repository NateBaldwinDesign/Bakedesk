import type { ReactNode } from 'react';
import { Container } from '@mantine/core';
import classes from './StandalonePage.module.css';

/** A full screen without the tab bar (storefront, invoice, not set up), kept clear of the notch and home bar. */
export function StandalonePage({ children }: { children: ReactNode }) {
  return (
    <Container component="main" size="xs" className={classes.page}>
      {children}
    </Container>
  );
}
