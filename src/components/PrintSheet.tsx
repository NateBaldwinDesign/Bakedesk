/**
 * Opening the phone's print sheet, and saying so when it doesn't open (PRINT-FIX-01). iOS 27.0 to 27.2 ignore
 * `window.print()` in apps added to the Home Screen (WebKit bug 327504): no sheet, no error, no `beforeprint`.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Text } from '@mantine/core';
import { STATUS_COLOR } from '../theme/shopTheme';

/** How long the print sheet gets to open before the app says it didn't. */
export const PRINT_CHECK_MS = 1500;

const isHomeScreenApp = () =>
  window.matchMedia?.('(display-mode: standalone)').matches === true ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/** `print()` opens the print sheet; `blocked` turns on when the Home Screen app's sheet never opened. */
export function usePrintSheet() {
  const [blocked, setBlocked] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const print = useCallback(() => {
    let opened = false;
    const onOpen = () => {
      opened = true;
    };
    window.addEventListener('beforeprint', onOpen, { once: true });
    setBlocked(false);
    window.clearTimeout(timer.current);
    window.print();
    timer.current = window.setTimeout(() => {
      window.removeEventListener('beforeprint', onOpen);
      if (!opened && isHomeScreenApp()) setBlocked(true);
    }, PRINT_CHECK_MS);
  }, []);

  const dismiss = useCallback(() => setBlocked(false), []);
  return { print, blocked, dismiss };
}

/** What to do when the print sheet didn't open. `extra` names another way out, like Download CSV. */
export function PrintSheetHelp({ onClose, extra }: { onClose: () => void; extra?: string }) {
  return (
    <Alert
      className="bd-no-print"
      color={STATUS_COLOR.warning}
      title="Your iPhone didn’t open the print sheet"
      withCloseButton
      closeButtonLabel="Close"
      onClose={onClose}
    >
      <Text size="sm">
        This is an Apple bug in iOS 27.0 to 27.2 for apps on the Home Screen. Update your iPhone to iOS 27.3 or later in
        Settings › General › Software Update. Until then, open this page in Safari and print from there{extra ? `, or ${extra}` : ''}.
      </Text>
    </Alert>
  );
}
