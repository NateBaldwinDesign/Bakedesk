import type { ReactNode } from 'react';
import { Container } from '@mantine/core';
import classes from './StandalonePage.module.css';

/** A full screen without the admin navigation (storefront, invoice, not set up), kept clear of the notch and home bar. Wider from tablet size up. */
export function StandalonePage({ children }: { children: ReactNode }) {
  return (
    <Container component="main" size="xs" className={classes.page}>
      {children}
    </Container>
  );
}
