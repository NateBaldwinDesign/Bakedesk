/** The drop photo: the picture behind the drop's hero at the top of the storefront, saved in the baker's Drive (DR-01). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Image, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import type { DropsListData } from '../../logic/dropContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { dropsKey, removeDropPhoto, uploadDropPhoto } from './dropsApi';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

export function DropPhoto({ shopId, dropId, name, photoUrl }: { shopId: string; dropId: string; name: string; photoUrl: string }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const done = (list: DropsListData, message: string) => {
    queryClient.setQueryData(dropsKey(shopId), list);
    notifications.show({ color: STATUS_COLOR.success, message });
  };
  const upload = useMutation({
    mutationFn: async (file: File) => uploadDropPhoto(shopId, { dropId, image: await shrinkPhoto(file) }),
    onSuccess: (list) => done(list, 'Photo saved'),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => removeDropPhoto(shopId, dropId),
    onSuccess: (list) => done(list, 'Photo removed'),
  });
  const busy = upload.isPending || remove.isPending;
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
            {photoUrl ? (
              <Image src={photoUrl} alt={`Photo for ${name || 'the drop'}`} radius="sm" h={200} fit="cover" />
            ) : (
              <Text size="sm" c="dimmed">
                No photo yet.
              </Text>
            )}
          </Box>
          <Group gap="xs">
            <FileButton resetRef={reset} accept="image/*" disabled={!online || busy} onChange={(file) => file && upload.mutate(file)}>
              {(props) => (
                <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
                  {photoUrl ? 'Replace photo' : 'Add photo'}
                </Button>
              )}
            </FileButton>
            {photoUrl && (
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
