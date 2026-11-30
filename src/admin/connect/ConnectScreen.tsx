import { Button, Card, Group, Stack, Text, TextInput, Title } from '@mantine/core';
import { schemaResolver, useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation } from '@tanstack/react-query';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { friendlyError, ping } from '../../api/client';
import { connectShop, disconnectShop, parseShopId, setActiveShop, useShops, type ConnectedShop } from '../../api/shops';
import { APP_NAME } from '../../config';
import { StandalonePage } from '../../components/StandalonePage';
import { STATUS_COLOR } from '../../theme/shopTheme';

const BAD_LINK = 'Paste the full web app link. It starts with https://script.google.com/macros/s/ and ends with /exec.';
const connectSchema = z.object({ link: z.string().refine((value) => parseShopId(value) !== null, BAD_LINK) });

/** Connects this device to a shop by its web app link (plan Sections 5.1 and 11). */
export function ConnectScreen() {
  const navigate = useNavigate();
  const { shops } = useShops();
  const form = useForm({ initialValues: { link: '' }, validate: schemaResolver(connectSchema, { sync: true }) });

  const connect = useMutation({
    mutationFn: (shopId: string) => ping(shopId),
    onSuccess: ({ data }, shopId) => {
      connectShop(shopId, data.shopName);
      navigate('/admin/orders');
    },
    onError: (error) => form.setFieldError('link', friendlyError(error)),
  });

  const open = (shop: ConnectedShop) => {
    setActiveShop(shop.id);
    navigate('/admin/orders');
  };

  const confirmRemove = (shop: ConnectedShop) =>
    modals.openConfirmModal({
      title: `Remove ${shop.name} from this device?`,
      children: (
        <Text size="sm">
          Nothing is deleted. The shop&apos;s orders and photos stay in its Google account, and you can connect it again
          with its link.
        </Text>
      ),
      labels: { confirm: 'Remove', cancel: 'Keep' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => disconnectShop(shop.id),
    });

  return (
    <StandalonePage>
      <Stack gap="lg">
        <Stack gap="xs">
          <Title order={1}>{APP_NAME}</Title>
          <Text>Connect this device to your shop. Your shop&apos;s data stays in your own Google account.</Text>
        </Stack>

        <form onSubmit={form.onSubmit(({ link }) => connect.mutate(parseShopId(link)!))} noValidate>
          <Stack>
            <TextInput
              label="Shop link"
              description="In your shop's Google Sheet, open Extensions, then Apps Script, then Deploy, and copy the web app link."
              placeholder="https://script.google.com/macros/s/…/exec"
              inputMode="url"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              {...form.getInputProps('link')}
            />
            <Button type="submit" loading={connect.isPending} fullWidth>
              Connect
            </Button>
          </Stack>
        </form>

        {shops.length > 0 && (
          <Stack gap="sm">
            <Title order={2} size="h3">
              Your shops
            </Title>
            {shops.map((shop) => (
              <Card key={shop.id} withBorder padding="sm">
                <Group justify="space-between" wrap="nowrap">
                  <Text fw={600} truncate>
                    {shop.name}
                  </Text>
                  <Group gap="xs" wrap="nowrap">
                    <Button variant="subtle" color={STATUS_COLOR.error} onClick={() => confirmRemove(shop)}>
                      Remove
                    </Button>
                    <Button onClick={() => open(shop)} aria-label={`Open ${shop.name}`}>
                      Open
                    </Button>
                  </Group>
                </Group>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
    </StandalonePage>
  );
}
