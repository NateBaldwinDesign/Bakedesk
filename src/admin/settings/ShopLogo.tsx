/** The shop logo on Brand: add, replace or remove it, saved in the baker's Drive (SF-01). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Stack, Text, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { DrivePhoto } from '../../components/DrivePhoto';
import { useOnline } from '../../components/OfflineBanner';
import { LOGO_ACCEPT, PhotoError, prepareLogo } from '../../components/photo';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { logoUrl, removeLogo, settingsKey, uploadLogo } from './settingsApi';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

export function ShopLogo({ shopId, data }: { shopId: string; data: SettingsData }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const onSuccess = (saved: SettingsData, message: string) => {
    queryClient.setQueryData(settingsKey(shopId), saved);
    showSaved(message);
  };
  const upload = useMutation({
    mutationFn: async (file: File) => uploadLogo(shopId, { image: await prepareLogo(file) }),
    onSuccess: (saved) => onSuccess(saved, 'Logo saved'),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => removeLogo(shopId),
    onSuccess: (saved) => onSuccess(saved, 'Logo removed'),
  });
  const url = logoUrl(data.settings);
  const busy = upload.isPending || remove.isPending;
  const failed = upload.isError ? upload.error : remove.isError ? remove.error : null;

  return (
    <Stack gap="sm" component="section" aria-label="Logo">
      <Title order={2} size="h4">
        Logo
      </Title>
      <Text size="sm" c="dimmed">
        Shows beside your shop name, on invoices, and as the icon in the browser tab and on an iPhone Home Screen. A square
        JPEG, PNG or SVG works best.
      </Text>
      <Box pos="relative" w="fit-content">
        <ContentBusy visible={busy} label={remove.isPending ? 'Removing the logo' : 'Uploading the logo'} />
        {url ? (
          <DrivePhoto src={url} alt="Your logo" w={96} h={96} fit="contain" radius="md" />
        ) : (
          <Text size="sm" c="dimmed">
            No logo yet.
          </Text>
        )}
      </Box>
      <Group gap="xs">
        <FileButton resetRef={reset} accept={LOGO_ACCEPT} disabled={!online || busy} onChange={(file) => file && upload.mutate(file)}>
          {(props) => (
            <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
              {url ? 'Replace logo' : 'Add logo'}
            </Button>
          )}
        </FileButton>
        {url && (
          <Button variant="subtle" color={STATUS_COLOR.error} disabled={!online || busy} onClick={() => remove.mutate()}>
            Remove logo
          </Button>
        )}
      </Group>
      {failed && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t change the logo">
          <Text size="sm">{errorText(failed)}</Text>
        </Alert>
      )}
    </Stack>
  );
}
