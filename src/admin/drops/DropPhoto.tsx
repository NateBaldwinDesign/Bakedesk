/** The drop photo: the picture behind the drop's hero at the top of the storefront, saved in the baker's Drive (DR-01). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Image, Stack, Text } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError } from '../../components/photo';
import type { DropsListData } from '../../logic/dropContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { dropsKey, removeDropPhoto } from './dropsApi';
import { addWaitingPhoto, useWaitingPhotos, WaitingPhoto } from '../sync/waitingPhotos';
import { showSaved } from '../../components/savedToast';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

export function DropPhoto({ shopId, dropId, name, photoUrl }: { shopId: string; dropId: string; name: string; photoUrl: string }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const done = (list: DropsListData, message: string) => {
    queryClient.setQueryData(dropsKey(shopId), list);
    showSaved(message);
  };
  const waiting = useWaitingPhotos(shopId, 'drops.uploadPhoto', (payload) => payload.dropId === dropId, photoUrl).at(-1);
  const upload = useMutation({
    mutationFn: (file: File) =>
      addWaitingPhoto(shopId, file, {
        action: 'drops.uploadPhoto',
        payload: { dropId },
        label: `Add the photo for ${name || 'the drop'}`,
        items: [`drops:${dropId}`],
      }),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => removeDropPhoto(shopId, dropId),
    onSuccess: (list) => done(list, 'Photo removed'),
  });
  const busy = upload.isPending || remove.isPending;
  const hasPhoto = Boolean(photoUrl || waiting);
  const failed = upload.error ?? remove.error;

  return (
    <Stack gap="xs" component="section" aria-label="Drop photo">
      <Text fw={500} size="sm">
        Drop photo
      </Text>
      {dropId === '' ? (
        <Text size="sm" c="dimmed">
          Save the drop first, then you can add a photo.
        </Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            Shown behind the drop’s name at the top of your storefront. Without one, the drop uses your accent color.
          </Text>
          <Box pos="relative">
            <ContentBusy visible={busy} label={remove.isPending ? 'Removing the photo' : 'Uploading the photo'} />
            {waiting ? (
              <Stack gap={4}>
                <WaitingPhoto photoKey={waiting} alt={`New photo for ${name || 'the drop'}`} radius="sm" h={200} fit="cover" />
                <Text size="sm" c="dimmed">
                  {online ? 'Uploading… It stays on this phone until your Drive has it.' : 'Waiting to upload when you’re back online.'}
                </Text>
              </Stack>
            ) : photoUrl ? (
              <Image src={photoUrl} alt={`Photo for ${name || 'the drop'}`} radius="sm" h={200} fit="cover" />
            ) : (
              <Text size="sm" c="dimmed">
                No photo yet.
              </Text>
            )}
          </Box>
          <Group gap="xs">
            <FileButton resetRef={reset} accept="image/*" disabled={busy} onChange={(file) => file && upload.mutate(file)}>
              {(props) => (
                <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
                  {hasPhoto ? 'Replace photo' : 'Add photo'}
                </Button>
              )}
            </FileButton>
            {photoUrl && !waiting && (
              <Button variant="subtle" leftSection={<IconTrash aria-hidden size={20} />} disabled={!online || busy} onClick={() => remove.mutate()}>
                Remove photo
              </Button>
            )}
          </Group>
        </>
      )}
      {failed && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t change the photo">
          <Text size="sm">{errorText(failed)}</Text>
        </Alert>
      )}
    </Stack>
  );
}
