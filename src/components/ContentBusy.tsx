import { LoadingOverlay } from '@mantine/core';
import classes from './ContentBusy.module.css';

/** Covers the whole content area, not just one part of it, while something saves or uploads (D-072). */
export function ContentBusy({ visible, label = 'Saving' }: { visible: boolean; label?: string }) {
  return (
    <LoadingOverlay
      visible={visible}
      className={classes.root}
      zIndex={150}
      overlayProps={{ blur: 2 }}
      loaderProps={{ role: 'status', 'aria-label': label }}
    />
  );
}
