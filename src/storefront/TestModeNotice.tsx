/** The strip that says the page is in test mode, or that the test link no longer works (TEST-01). */
import { Alert, Button, Stack, Text } from '@mantine/core';
import { useNavigate } from 'react-router';
import { STATUS_COLOR } from '../theme/shopTheme';
import { leaveTestMode, useTestMode } from './testMode';

export function TestModeNotice({ testMode }: { testMode: boolean }) {
  const { expired } = useTestMode();
  const navigate = useNavigate();
  if (testMode) {
    return (
      <Alert color={STATUS_COLOR.warning} title="Test mode" role="status">
        <Stack gap="sm" align="flex-start">
          <Text size="sm">Test drops show here, and orders you place are marked Test. Customers can’t see any of this.</Text>
          <Button
            variant="default"
            size="compact-sm"
            onClick={() => {
              leaveTestMode();
              void navigate('/', { replace: true });
            }}
          >
            Leave test mode
          </Button>
        </Stack>
      </Alert>
    );
  }
  if (expired) {
    return (
      <Alert color={STATUS_COLOR.info} title="This test link no longer works" role="status">
        You’re seeing the shop as customers do. Copy the current test link from Drops in BakeDesk.
      </Alert>
    );
  }
  return null;
}
