import { useEffect, useState } from 'react';
import { Box } from '@mantine/core';
import { useNavigation } from 'react-router';
import classes from './RouteProgress.module.css';

/** Wait this long before showing the bar, so quick page switches don't flash it. */
export const ROUTE_PROGRESS_DELAY_MS = 150;

/** A thin line across the top while the next page's code or data is still loading, so a tap always shows a response. */
export function RouteProgress() {
  const busy = useNavigation().state !== 'idle';
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!busy) return;
    const timer = setTimeout(() => setShown(true), ROUTE_PROGRESS_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setShown(false);
    };
  }, [busy]);

  return busy && shown ? <Box role="progressbar" aria-label="Loading the page" className={classes.bar} /> : null;
}
