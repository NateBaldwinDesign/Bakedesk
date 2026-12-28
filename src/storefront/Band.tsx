import type { ReactNode } from 'react';
import { Separator } from './decor';
import classes from './Storefront.module.css';

/**
 * A full-width stripe of the page (D-076). Its background can fill the screen; its content stays within the
 * storefront's inner width. `raised` gives it the slightly different surface tone used to set it apart. `separator`
 * opens it with the wheat separator, spaced evenly above and below (SF-C2-01).
 */
export function Band({
  children,
  raised = false,
  separator = false,
  component = 'div',
}: {
  children: ReactNode;
  raised?: boolean;
  separator?: boolean;
  component?: 'div' | 'footer';
}) {
  const Tag = component;
  return (
    <Tag className={classes.band} data-raised={raised || undefined} data-separator={separator || undefined}>
      <div className={classes.inner}>
        {separator && <Separator />}
        {children}
      </div>
    </Tag>
  );
}
