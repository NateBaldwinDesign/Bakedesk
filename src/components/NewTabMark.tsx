import { VisuallyHidden } from '@mantine/core';
import { IconExternalLink } from '@tabler/icons-react';
import classes from './NewTabMark.module.css';

/** What a link that opens the other site needs (NAV-03, D-259). */
export const NEW_TAB = { target: '_blank', rel: 'noopener' } as const;

/**
 * Goes after the words of a link that opens a new tab: an "opens another site" icon, and the same said out loud for
 * screen readers. Plain parts only, so the blog's pre-rendered pages can use it too.
 */
export function NewTabMark() {
  return (
    <>
      <IconExternalLink aria-hidden size="0.9em" stroke={2} className={classes.icon} />
      {' '}
      <VisuallyHidden>(opens in a new tab)</VisuallyHidden>
    </>
  );
}
