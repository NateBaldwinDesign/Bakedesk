import { useState } from 'react';
import { Alert, Button, Group, Text } from '@mantine/core';
import { APP_NAME } from '../../config';
import { readString, writeString } from '../../storage';
import { isHomeScreenApp } from '../auth/authApi';

const DISMISSED_KEY = 'install-banner-dismissed';

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). Only these have Share > Add to Home Screen. */
export const isAppleMobile = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

/** iOS shows no install prompt, so admin routes explain the steps (plan Section 11). Never used on storefront or invoice. */
export function InstallBanner({ appName = APP_NAME }: { appName?: string }) {
  const [hidden, setHidden] = useState(
    () => isHomeScreenApp() || !isAppleMobile() || readString(DISMISSED_KEY) === 'yes',
  );
  if (hidden) return null;

  const dismiss = () => {
    writeString(DISMISSED_KEY, 'yes');
    setHidden(true);
  };

  return (
    <Alert
      variant="light"
      mb="md"
      title={
        <Text component="h2" fw={600} fz="md">
          Add {appName} to your Home Screen
        </Text>
      }
    >
      <Text fz="md">Tap Share, then Add to Home Screen.</Text>
      <Text fz="md" mt="xs">
        To sign in there, open Settings here and tap Pair a device to get a code.
      </Text>
      <Group justify="flex-end" mt="sm">
        <Button variant="subtle" onClick={dismiss}>
          Got it
        </Button>
      </Group>
    </Alert>
  );
}
