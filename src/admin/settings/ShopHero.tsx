/**
 * The hero image on Storefront content: the wide photo across the top of the storefront, saved in the baker's Drive
 * (SF-02). An open drop shows its own hero in its place (DR-01).
 */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Image, Stack, Text, Title } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { heroUrl, removeHero, settingsKey, uploadHero } from './settingsApi';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

export function ShopHero({ shopId, data }: { shopId: string; data: SettingsData }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const onSuccess = (saved: SettingsData, message: string) => {
    queryClient.setQueryData(settingsKey(shopId), saved);
    notifications.show({ color: STATUS_COLOR.success, message });
  };
  const upload = useMutation({
    mutationFn: async (file: File) => uploadHero(shopId, { image: await shrinkPhoto(file) }),
    onSuccess: (saved) => onSuccess(saved, 'Hero image saved'),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => removeHero(shopId),
    onSuccess: (saved) => onSuccess(saved, 'Hero image removed'),
  });
  const url = heroUrl(data.settings);
  const busy = upload.isPending || remove.isPending;
  const failed = upload.isError ? upload.error : remove.isError ? remove.error : null;

  return (
    <Stack gap="sm" component="section" aria-label="Hero image">
      <Title order={3} size="h4">
        Hero image
      </Title>
      <Text size="sm" c="dimmed">
        A wide photo across the top of your storefront. While a drop is open, the drop’s own hero shows instead. A
        landscape photo works best.
      </Text>
      <Box pos="relative">
        <ContentBusy visible={busy} label={remove.isPending ? 'Removing the hero image' : 'Uploading the hero image'} />
        {url ? (
          <Image src={url} alt="Your hero image" radius="sm" h={180} fit="cover" />
        ) : (
          <Text size="sm" c="dimmed">
            No hero image yet.
          </Text>
        )}
      </Box>
      <Group gap="xs">
        <FileButton resetRef={reset} accept="image/*" disabled={!online || busy} onChange={(file) => file && upload.mutate(file)}>
          {(props) => (
            <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
              {url ? 'Replace hero image' : 'Add hero image'}
            </Button>
          )}
        </FileButton>
        {url && (
          <Button variant="subtle" color={STATUS_COLOR.error} disabled={!online || busy} onClick={() => remove.mutate()}>
            Remove hero image
          </Button>
        )}
      </Group>
      {failed && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t change the hero image">
          <Text size="sm">{errorText(failed)}</Text>
        </Alert>
      )}
    </Stack>
  );
}
