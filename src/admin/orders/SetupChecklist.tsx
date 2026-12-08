import { Alert, Button, Group, Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconCircleCheck, IconCircleDashed, IconClock } from '@tabler/icons-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, friendlyError, ping } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { isHomeScreenApp, setUpSheet } from '../auth/authApi';

type StepState = 'done' | 'todo' | 'later';

interface Step {
  label: string;
  state: StepState;
  note?: string;
}

const STATE_TEXT: Record<StepState, string> = { done: 'Done', todo: 'To do', later: 'Coming in a later update' };

function StepIcon({ state }: { state: StepState }) {
  switch (state) {
    case 'done':
      return (
        <ThemeIcon variant="light" radius="xl" aria-hidden>
          <IconCircleCheck size={18} />
        </ThemeIcon>
      );
    case 'todo':
      return (
        <ThemeIcon variant="default" radius="xl" aria-hidden>
          <IconCircleDashed size={18} />
        </ThemeIcon>
      );
    case 'later':
      return (
        <ThemeIcon variant="default" radius="xl" aria-hidden>
          <IconClock size={18} />
        </ThemeIcon>
      );
  }
}

export function setupSteps(homeScreenApp: boolean): Step[] {
  return [
    { label: 'Shop linked to this site', state: 'done' },
    { label: 'Signed in', state: 'done' },
    {
      label: 'Home Screen app',
      state: homeScreenApp ? 'done' : 'todo',
      note: homeScreenApp ? undefined : 'In Safari, tap Share, then Add to Home Screen.',
    },
    {
      label: 'Shop Sheet set up',
      state: 'todo',
      note: 'Tap Set up my Sheet to add the tabs and settings your shop needs.',
    },
    { label: 'Goods and prices', state: 'later' },
    { label: 'Ordering rules and days off', state: 'later' },
    { label: 'Colors and storefront page', state: 'later' },
  ];
}

/** An older shop script doesn't know `setup.run` and answers NOT_FOUND. */
export const setupErrorMessage = (error: unknown) =>
  error instanceof ApiError && error.code === 'NOT_FOUND'
    ? 'Your shop script is older than this app. Copy the newest script into Apps Script (see the setup guide), deploy a new version, then try again.'
    : friendlyError(error);

/** "Getting your shop ready" card, shown on Orders until the shop script says setup is complete. */
export function SetupChecklist({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const shop = useQuery({
    queryKey: ['ping', shopId],
    queryFn: ({ signal }) => ping(shopId, { signal }),
    staleTime: 5 * 60_000,
  });
  const setup = useMutation({
    mutationFn: () => setUpSheet(shopId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ping', shopId] }),
  });
  if (!shop.data || shop.data.data.setupComplete) return null;

  return (
    <Paper withBorder p="md" component="section" aria-labelledby="setup-checklist-title">
      <Title order={2} size="h4" id="setup-checklist-title" mb="sm">
        Getting your shop ready
      </Title>
      <Stack gap="sm" component="ul" m={0} p={0} style={{ listStyle: 'none' }}>
        {setupSteps(isHomeScreenApp()).map((step) => (
          <Group key={step.label} component="li" gap="sm" wrap="nowrap" align="flex-start">
            <StepIcon state={step.state} />
            <div>
              <Text fw={500}>{step.label}</Text>
              <Text size="sm" c="dimmed">
                {STATE_TEXT[step.state]}
                {step.note ? `. ${step.note}` : ''}
              </Text>
            </div>
          </Group>
        ))}
      </Stack>
      {setup.error && (
        <Alert color={STATUS_COLOR.error} title="Couldn't set up your Sheet" role="alert" mt="md">
          {setupErrorMessage(setup.error)}
        </Alert>
      )}
      <Button mt="md" fullWidth loading={setup.isPending} disabled={!online} onClick={() => setup.mutate()}>
        Set up my Sheet
      </Button>
    </Paper>
  );
}
