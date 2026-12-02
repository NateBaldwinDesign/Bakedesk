import { useEffect, useState, type ReactNode } from 'react';
import { Divider, Drawer, ScrollArea } from '@mantine/core';
import classes from './SidePanel.module.css';

/**
 * A large panel that slides in from the right, floating 16 px from the screen's edges over a blurred page (SF-R09).
 * The title and the footer's actions (like Add to order or Submit order) stay put; only the middle scrolls.
 */
export function SidePanel({
  opened,
  onClose,
  title,
  footer,
  children,
}: {
  opened: boolean;
  onClose: () => void;
  title: ReactNode;
  /** Actions that must stay in reach however long the content is. */
  footer?: ReactNode;
  children: ReactNode;
}) {
  const shown = useShownAfterMount();
  return (
    <Drawer
      opened={opened && shown}
      onClose={onClose}
      position="right"
      size="lg"
      offset={16}
      overlayProps={{ blur: 4 }}
      title={title}
      closeButtonProps={{ 'aria-label': 'Close' }}
      classNames={{ content: classes.content, header: classes.header, title: classes.title, body: classes.body }}
    >
      <ScrollArea type="auto" className={classes.scroll}>
        <div className={classes.inner}>{children}</div>
      </ScrollArea>
      {footer && (
        <div data-panel-footer>
          <Divider />
          <div className={classes.footer}>{footer}</div>
        </div>
      )}
    </Drawer>
  );
}

/**
 * False on the first frame, then true. The good panel and the cart mount already open, and Mantine only plays the
 * slide-in when `opened` turns from false to true, so this gives them their entry animation.
 */
function useShownAfterMount() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return shown;
}
