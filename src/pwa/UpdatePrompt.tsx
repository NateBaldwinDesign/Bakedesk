import { useEffect } from 'react';
import { Button, Group, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP_NAME } from '../config';

const NOTICE_ID = 'app-update';

/** Shows an 'Update available' toast when a new version is ready (plan Section 11, update mode 'prompt'). */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW();

  useEffect(() => {
    if (!needRefresh) return;
    notifications.show({
      id: NOTICE_ID,
      title: 'Update available',
      message: (
        <Group justify="space-between" wrap="nowrap">
          <Text size="sm">A new version of {APP_NAME} is ready.</Text>
          <Button size="xs" onClick={() => updateServiceWorker(true)}>
            Reload
          </Button>
        </Group>
      ),
      autoClose: false,
    });
  }, [needRefresh, updateServiceWorker]);

  return null;
}
