import type { CSSProperties, ReactNode } from 'react';
import { Separator } from './decor';
import classes from './Storefront.module.css';

/**
 * A full-width stripe of the page (D-076). Its background can fill the screen; its content stays within the
 * storefront's inner width. `raised` gives it the slightly different surface tone used to set it apart. `pageHeading`
 * is the tinted, tighter band that opens a page, like a blog post's heading. `separator`
 * opens it with the wheat separator, spaced evenly above and below (SF-C2-01). `categoryHeading` is the same tight
 * band for a blog category, on the page's background; with `darkAccent` it sits on a dark accent shade and its words
 * use the dark-mode colors, which the caller passes in `style` (BLOG-17).
 */
export function Band({
  children,
  raised = false,
  pageHeading = false,
  separator = false,
  categoryHeading = false,
  darkAccent = false,
  style,
  component = 'div',
}: {
  children: ReactNode;
  raised?: boolean;
  pageHeading?: boolean;
  separator?: boolean;
  categoryHeading?: boolean;
  darkAccent?: boolean;
  style?: CSSProperties;
  component?: 'div' | 'footer' | 'header';
}) {
  const Tag = component;
  return (
    <Tag
      className={classes.band}
      data-raised={raised || undefined}
      data-page-heading={pageHeading || undefined}
      data-category-heading={categoryHeading || undefined}
      data-dark-accent={darkAccent || undefined}
      data-mantine-color-scheme={darkAccent ? 'dark' : undefined}
      data-separator={separator || undefined}
      style={style}
    >
      <div className={classes.inner}>
        {separator && <Separator />}
        {children}
      </div>
    </Tag>
  );
}
