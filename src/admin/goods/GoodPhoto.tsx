import { useRef } from 'react';
import { ActionIcon, Alert, Box, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconPhoto, IconX } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import { DRIVE_FILE_ID, driveFileUrl, photoAtWidth, PHOTO_WIDTH } from '../../logic/drive';
import { MAX_GOOD_PHOTOS, photosOf } from '../../logic/goodPhotos';
import type { GoodRecord } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { removeGoodPhoto, reorderGoodPhotos, storeGoods, uploadGoodPhoto } from './goodsApi';
import { ContentBusy } from '../../components/ContentBusy';
import { DrivePhoto } from '../../components/DrivePhoto';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

type PhotoChange = { kind: 'add'; file: File } | { kind: 'remove'; url: string } | { kind: 'reorder'; urls: string[] };

export function GoodPhoto({ shopId, good, galleryEnabled }: { shopId: string; good: GoodRecord | undefined; galleryEnabled: boolean }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const images = good ? photosOf(good) : [];
  const change = useMutation({
    mutationFn: async (operation: PhotoChange) => {
      if (!good || !galleryEnabled) throw new Error('Update the shop script before managing photos.');
      const goodId = good.goodId;
      const expected = images.map((photo) => photo.url);
      switch (operation.kind) {
        case 'add': return uploadGoodPhoto(shopId, { goodId, image: await shrinkPhoto(operation.file) });
        case 'remove': return removeGoodPhoto(shopId, { goodId, url: operation.url, expected });
        case 'reorder': return reorderGoodPhotos(shopId, { goodId, urls: operation.urls, expected });
      }
    },
    onSuccess: (result, operation) => {
      storeGoods(queryClient, shopId, result);
      showSaved(operation.kind === 'add' ? 'Photo saved' : operation.kind === 'remove' ? 'Photo removed' : 'Photos reordered');
    },
    onSettled: () => reset.current?.(),
  });

  if (!good) {
    return <Text size="sm" c="dimmed">Save the good first, then you can add a photo.</Text>;
  }
  const disabled = !online || change.isPending || !galleryEnabled;
  const fileId = DRIVE_FILE_ID.test(good.imageFileId) ? good.imageFileId : '';
  const move = (index: number, step: number) => {
    const urls = images.map((photo) => photo.url);
    const current = urls[index];
    const other = urls[index + step];
    if (current === undefined || other === undefined) return;
    urls[index] = other;
    urls[index + step] = current;
    change.mutate({ kind: 'reorder', urls });
  };
  const remove = (url: string) => modals.openConfirmModal({
    title: 'Remove this photo?',
    children: <Text size="sm">It will no longer appear on this item. The file stays in Drive.</Text>,
    labels: { confirm: 'Remove photo', cancel: 'Keep photo' },
    confirmProps: { color: STATUS_COLOR.error },
    onConfirm: () => change.mutate({ kind: 'remove', url }),
  });

  return (
    <Stack gap="xs" component="section" aria-label="Photos">
      <Text fw={500} size="sm">Photos</Text>
      <Text size="sm" c="dimmed">{images.length} of {MAX_GOOD_PHOTOS} photos</Text>
      <Text size="sm" c="dimmed">The first photo is the cover.</Text>
      <Box pos="relative">
        <ContentBusy visible={change.isPending} label={change.variables?.kind === 'add' ? 'Uploading the photo' : 'Saving the photos'} />
        <Stack gap="xs">
          {images.map((photo, index) => (
            <Group key={photo.url} gap="xs" wrap="nowrap" align="start">
              <Box w={64} h={64} flex="none">
                <DrivePhoto src={photoAtWidth(photo.url, PHOTO_WIDTH.thumb)} alt={index === 0 ? `Photo of ${good.name}` : `Photo ${index + 1} of ${good.name}`} radius="sm" w={64} h={64} fit="cover" />
              </Box>
              <Stack gap={0} miw={0}>
                <Text size="sm">{index === 0 ? 'Cover' : `Photo ${index + 1}`}</Text>
                <Group gap={0} wrap="wrap">
                  <ActionIcon size={44} variant="subtle" aria-label={`Move photo ${index + 1} earlier`} disabled={disabled || index === 0} onClick={() => move(index, -1)}>
                    <IconArrowUp size={16} aria-hidden />
                  </ActionIcon>
                  <ActionIcon size={44} variant="subtle" aria-label={`Move photo ${index + 1} later`} disabled={disabled || index === images.length - 1} onClick={() => move(index, 1)}>
                    <IconArrowDown size={16} aria-hidden />
                  </ActionIcon>
                  <ActionIcon size={44} variant="subtle" aria-label={`Remove photo ${index + 1}`} disabled={disabled} onClick={() => remove(photo.url)}>
                    <IconX size={16} aria-hidden />
                  </ActionIcon>
                </Group>
              </Stack>
            </Group>
          ))}
          {images.length === 0 && <Text size="sm" c="dimmed">No photo yet.</Text>}
        </Stack>
      </Box>
      <Group gap="xs">
        <FileButton resetRef={reset} accept="image/*" disabled={disabled || images.length >= MAX_GOOD_PHOTOS} onChange={(file) => file && change.mutate({ kind: 'add', file })}>
          {(props) => <Button variant="default" size="compact-sm" leftSection={<IconPhoto aria-hidden size={16} />} {...props} disabled={disabled || images.length >= MAX_GOOD_PHOTOS}>Add photo</Button>}
        </FileButton>
        {fileId && <Button component="a" href={driveFileUrl(fileId)} target="_blank" rel="noreferrer" variant="subtle" size="compact-sm">Open in Drive</Button>}
        {fileId && <Button component={Link} to="/admin/goods/photo-check" variant="subtle" size="compact-sm">Test photo links</Button>}
      </Group>
      {!galleryEnabled && <Text size="sm" c="dimmed">Update your shop script to manage multiple photos. The setup guide shows how.</Text>}
      {change.isError && <Alert color={STATUS_COLOR.error} title="Couldn’t save the photo"><Text size="sm">{errorText(change.error)}</Text></Alert>}
      {!online && <Text size="sm" c="dimmed">You’re offline. Changing photos works again when you’re back online.</Text>}
    </Stack>
  );
}
