/**
 * The storefront's photos saved in the baker's Drive: the hero image across the top (SF-02; an open drop shows its
 * own hero in its place, DR-01), the photo beside Our story (SF-R06), the farmstand's small round photo (FS-02)
 * and the landing page's wide photo (LANDING-01).
 */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Stack, Text, Title, type TitleOrder } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { DrivePhoto } from '../../components/DrivePhoto';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import type { SettingsData } from '../../logic/contracts';
import type { SettingsUploadHeroInput } from '../../logic/setupContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import {
  aboutPhotoUrl,
  farmstandPhotoUrl,
  heroUrl,
  landingPhotoUrl,
  removeAboutPhoto,
  removeFarmstandPhoto,
  removeHero,
  removeLandingPhoto,
  settingsKey,
  uploadAboutPhoto,
  uploadFarmstandPhoto,
  uploadHero,
  uploadLandingPhoto,
} from './settingsApi';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

interface PhotoKind {
  /** Capitalized for the heading and messages; the buttons use it as written after a verb. */
  name: string;
  noun: string;
  description: string;
  titleOrder: TitleOrder;
  url: (settings: Record<string, string>) => string;
  upload: (shopId: string, payload: SettingsUploadHeroInput) => Promise<SettingsData>;
  remove: (shopId: string) => Promise<SettingsData>;
  /** A small round photo with compact buttons, for a photo that must not compete with others. */
  small?: boolean;
}

const HERO: PhotoKind = {
  name: 'Hero image',
  noun: 'hero image',
  description:
    'A wide photo across the top of your storefront. While a drop is open, the drop’s own hero shows instead. A landscape photo works best.',
  titleOrder: 2,
  url: heroUrl,
  upload: uploadHero,
  remove: removeHero,
};

const ABOUT: PhotoKind = {
  name: 'Our story photo',
  noun: 'Our story photo',
  description: 'Shown beside your About text. A photo of you, your kitchen or your bakes works well.',
  titleOrder: 3,
  url: aboutPhotoUrl,
  upload: uploadAboutPhoto,
  remove: removeAboutPhoto,
};

const FARMSTAND: PhotoKind = {
  name: 'Farmstand photo',
  noun: 'farmstand photo',
  description: 'A small round photo beside your farmstand list, so customers know the stand when they see it. Square photos work best.',
  titleOrder: 2,
  url: farmstandPhotoUrl,
  upload: uploadFarmstandPhoto,
  remove: removeFarmstandPhoto,
  small: true,
};

const LANDING: PhotoKind = {
  name: 'Landing page photo',
  noun: 'landing page photo',
  description:
    'Fills the whole top of the landing page, behind your headline. A wide photo with a calm lower half works best. Pick a different one from your hero image.',
  titleOrder: 3,
  url: landingPhotoUrl,
  upload: uploadLandingPhoto,
  remove: removeLandingPhoto,
};

function ShopPhoto({ kind, shopId, data }: { kind: PhotoKind; shopId: string; data: SettingsData }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const onSuccess = (saved: SettingsData, message: string) => {
    queryClient.setQueryData(settingsKey(shopId), saved);
    showSaved(message);
  };
  const upload = useMutation({
    mutationFn: async (file: File) => kind.upload(shopId, { image: await shrinkPhoto(file) }),
    onSuccess: (saved) => onSuccess(saved, `${kind.name} saved`),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => kind.remove(shopId),
    onSuccess: (saved) => onSuccess(saved, `${kind.name} removed`),
  });
  const url = kind.url(data.settings);
  const busy = upload.isPending || remove.isPending;
  const failed = upload.isError ? upload.error : remove.isError ? remove.error : null;

  return (
    <Stack gap="sm" component="section" aria-label={kind.name}>
      <Title order={kind.titleOrder} size={kind.titleOrder === 2 ? 'h4' : 'h5'}>
        {kind.name}
      </Title>
      <Text size="sm" c="dimmed">
        {kind.description}
      </Text>
      <Box pos="relative">
        <ContentBusy visible={busy} label={remove.isPending ? `Removing the ${kind.noun}` : `Uploading the ${kind.noun}`} />
        {url ? (
          <DrivePhoto
            src={url}
            alt={`Your ${kind.noun}`}
            radius={kind.small ? 1000 : 'sm'}
            h={kind.small ? 80 : 180}
            w={kind.small ? 80 : undefined}
            fit="cover"
          />
        ) : (
          <Text size="sm" c="dimmed">
            No {kind.noun} yet.
          </Text>
        )}
      </Box>
      <Group gap="xs">
        <FileButton resetRef={reset} accept="image/*" disabled={!online || busy} onChange={(file) => file && upload.mutate(file)}>
          {(props) => (
            <Button
              variant="default"
              size={kind.small ? 'compact-sm' : undefined}
              leftSection={<IconPhoto aria-hidden size={kind.small ? 16 : 20} />}
              {...props}
            >
              {url ? `Replace ${kind.noun}` : `Add ${kind.noun}`}
            </Button>
          )}
        </FileButton>
        {url && (
          <Button
            variant="subtle"
            size={kind.small ? 'compact-sm' : undefined}
            color={STATUS_COLOR.error}
            disabled={!online || busy}
            onClick={() => remove.mutate()}
          >
            {`Remove ${kind.noun}`}
          </Button>
        )}
      </Group>
      {failed && (
        <Alert color={STATUS_COLOR.error} title={`Couldn’t change the ${kind.noun}`}>
          <Text size="sm">{errorText(failed)}</Text>
        </Alert>
      )}
    </Stack>
  );
}

export const ShopHero = ({ shopId, data }: { shopId: string; data: SettingsData }) => (
  <ShopPhoto kind={HERO} shopId={shopId} data={data} />
);

export const ShopAboutPhoto = ({ shopId, data }: { shopId: string; data: SettingsData }) => (
  <ShopPhoto kind={ABOUT} shopId={shopId} data={data} />
);

export const ShopFarmstandPhoto = ({ shopId, data }: { shopId: string; data: SettingsData }) => (
  <ShopPhoto kind={FARMSTAND} shopId={shopId} data={data} />
);

export const ShopLandingPhoto = ({ shopId, data }: { shopId: string; data: SettingsData }) => (
  <ShopPhoto kind={LANDING} shopId={shopId} data={data} />
);
