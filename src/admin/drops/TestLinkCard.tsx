/** The secret test link that opens test drops on any phone (TEST-01). */
import { Alert, Button, Card, CopyButton, Group, Stack, Text, Title } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { friendlyError } from '../../api/client';
import { siteLink } from '../../logic/siteLinks';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { siteUrl } from '../orders/ordersApi';
import { settingsKey, useShopSettings } from '../settings/settingsApi';
import { newTestLink } from './dropsApi';

const wrap = { overflowWrap: 'anywhere' } as const;

/** The storefront address that opens test mode with this code. */
export const testLinkFor = (site: string, code: string): string => siteLink(site, `#/?test=${encodeURIComponent(code)}`);

export function TestLinkCard({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const settings = useShopSettings(shopId);
  const make = useMutation({
    mutationFn: () => newTestLink(shopId),
    onSuccess: (data) => queryClient.setQueryData(settingsKey(shopId), data),
  });
  const code = (settings.data?.settings.test_link_code ?? '').trim();
  const link = code === '' ? '' : testLinkFor(siteUrl(), code);

  const confirmNew = () =>
    modals.openConfirmModal({
      title: 'Make a new test link?',
      children: <Text>The old test link stops working on every phone that has it.</Text>,
      labels: { confirm: 'Make a new link', cancel: 'Keep this link' },
      onConfirm: () => make.mutate(),
    });

  return (
    <Card component="section" aria-labelledby="test-link-title">
      <Stack gap="sm">
        <Title order={2} size="h4" id="test-link-title">
          Test link
        </Title>
        <Text size="sm" c="dimmed">
          Open this link on any phone to see your test drops and place test orders. Test orders send real emails, marked Test, and stay out of your
          reports and stock. Keep the link private.
        </Text>
        {settings.isPending ? (
          <Text size="sm">Loading…</Text>
        ) : link === '' ? (
          <Button variant="light" w="fit-content" loading={make.isPending} onClick={() => make.mutate()}>
            Make a test link
          </Button>
        ) : (
          <>
            <Text size="sm" ff="monospace" style={wrap}>
              {link}
            </Text>
            <Group gap="sm">
              <CopyButton value={link}>
                {({ copied, copy }) => (
                  <Button variant="light" onClick={copy}>
                    {copied ? 'Copied' : 'Copy test link'}
                  </Button>
                )}
              </CopyButton>
              <Button variant="subtle" size="compact-sm" loading={make.isPending} onClick={confirmNew}>
                Make a new link
              </Button>
            </Group>
          </>
        )}
        {make.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t make a test link">
            {friendlyError(make.error)}
          </Alert>
        )}
      </Stack>
    </Card>
  );
}
