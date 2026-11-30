import { Group, Paper, Stack, Text, ThemeIcon, Title } from '@mantine/core';
import { IconCircleCheck, IconCircleDashed, IconClock } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { ping } from '../../api/client';
import { isHomeScreenApp } from '../auth/authApi';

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
    { label: 'Shop Sheet set up', state: 'later' },
    { label: 'Goods and prices', state: 'later' },
    { label: 'Schedule and days off', state: 'later' },
    { label: 'Colors and storefront page', state: 'later' },
  ];
}

/** "Getting your shop ready" card, shown on Orders until the shop script says setup is complete. */
export function SetupChecklist({ shopId }: { shopId: string }) {
  const shop = useQuery({
    queryKey: ['ping', shopId],
    queryFn: ({ signal }) => ping(shopId, { signal }),
    staleTime: 5 * 60_000,
  });
  if (!shop.data || shop.data.data.setupComplete) return null;

  return (
    <Paper withBorder p="md" component="section" aria-labelledby="setup-checklist-title">
      <Title order={3} size="h4" id="setup-checklist-title" mb="sm">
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
    </Paper>
  );
}
