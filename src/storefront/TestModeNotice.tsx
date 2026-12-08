/** The strip that says the page is in test mode, or that the test link no longer works (TEST-01). */
import { Alert, Button, Stack, Text } from '@mantine/core';
import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { STATUS_COLOR } from '../theme/shopTheme';
import { leaveTestMode, useTestMode } from './testMode';

export function TestModeNotice({ testMode }: { testMode: boolean }) {
  const { code, expired } = useTestMode();
  const navigate = useNavigate();
  const location = useLocation();
  // Pages reached by a plain link lose the code; put it back so the address shows this is a test page (TEST-02).
  useEffect(() => {
    if (!testMode || code === null) return;
    const params = new URLSearchParams(location.search);
    if (params.get('test') === code) return;
    params.set('test', code);
    void navigate({ pathname: location.pathname, search: `?${params.toString()}`, hash: location.hash }, { replace: true, state: location.state, preventScrollReset: true });
  }, [testMode, code, location, navigate]);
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
