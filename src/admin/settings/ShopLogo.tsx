/** The shop logo on Brand, and the optional storefront header logo: add, replace or remove each, saved in the baker's Drive (SF-01, SF-HEADER-01). */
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
import {
  headerLogo2Url,
  headerLogoUrl,
  logoUrl,
  removeHeaderLogo,
  removeHeaderLogo2,
  removeLogo,
  settingsKey,
  uploadHeaderLogo,
  uploadHeaderLogo2,
  uploadLogo,
} from './settingsApi';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

const KINDS = {
  main: {
    title: 'Logo',
    name: 'logo',
    help: 'Shows beside your shop name, on invoices, and as the icon in the browser tab and on an iPhone Home Screen. A square JPEG, PNG or SVG works best.',
    url: logoUrl,
    upload: uploadLogo,
    remove: removeLogo,
    size: { w: 96, h: 96 },
  },
  header: {
    title: 'Header logo',
    name: 'header logo',
    help: 'Optional. A logo just for the top of your storefront, like a wide one with your shop name in it. Pick which logo shows there in light and dark mode under Storefront content.',
    url: headerLogoUrl,
    upload: uploadHeaderLogo,
    remove: removeHeaderLogo,
    size: { w: 192, h: 64 },
  },
  header2: {
    title: 'Second header logo',
    name: 'second header logo',
    help: 'Optional. Another header logo, for example a light version that stands out in dark mode.',
    url: headerLogo2Url,
    upload: uploadHeaderLogo2,
    remove: removeHeaderLogo2,
    size: { w: 192, h: 64 },
  },
} as const;

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

export function ShopLogo({ shopId, data, kind = 'main' }: { shopId: string; data: SettingsData; kind?: keyof typeof KINDS }) {
  const copy = KINDS[kind];
  const Name = capitalize(copy.name);
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const onSuccess = (saved: SettingsData, message: string) => {
    queryClient.setQueryData(settingsKey(shopId), saved);
    showSaved(message);
  };
  const upload = useMutation({
    mutationFn: async (file: File) => copy.upload(shopId, { image: await prepareLogo(file) }),
    onSuccess: (saved) => onSuccess(saved, `${Name} saved`),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => copy.remove(shopId),
    onSuccess: (saved) => onSuccess(saved, `${Name} removed`),
  });
  const url = copy.url(data.settings);
  const busy = upload.isPending || remove.isPending;
  const failed = upload.isError ? upload.error : remove.isError ? remove.error : null;

  return (
    <Stack gap="sm" component="section" aria-label={copy.title}>
      <Title order={2} size="h4">
        {copy.title}
      </Title>
      <Text size="sm" c="dimmed">
        {copy.help}
      </Text>
      <Box pos="relative" w="fit-content">
        <ContentBusy visible={busy} label={remove.isPending ? `Removing the ${copy.name}` : `Uploading the ${copy.name}`} />
        {url ? (
          <DrivePhoto src={url} alt={`Your ${copy.name}`} {...copy.size} fit="contain" radius="md" />
        ) : (
          <Text size="sm" c="dimmed">
            No {copy.name} yet.
          </Text>
        )}
      </Box>
      <Group gap="xs">
        <FileButton resetRef={reset} accept={LOGO_ACCEPT} disabled={!online || busy} onChange={(file) => file && upload.mutate(file)}>
          {(props) => (
            <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
              {url ? `Replace ${copy.name}` : `Add ${copy.name}`}
            </Button>
          )}
        </FileButton>
        {url && (
          <Button variant="subtle" color={STATUS_COLOR.error} disabled={!online || busy} onClick={() => remove.mutate()}>
            Remove {copy.name}
          </Button>
        )}
      </Group>
      {failed && (
        <Alert color={STATUS_COLOR.error} title={`Couldn’t change the ${copy.name}`}>
          <Text size="sm">{errorText(failed)}</Text>
        </Alert>
      )}
    </Stack>
  );
}
