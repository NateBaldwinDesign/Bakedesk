/** A good's photo on the Overview tab: add or replace it, saved in the baker's Drive (plan Section 7, P3-T01 part 2). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Image, LoadingOverlay, Stack, Text } from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { DRIVE_FILE_ID, driveFileUrl } from '../../logic/drive';
import type { GoodRecord } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { goodsKey, uploadGoodPhoto } from './goodsApi';
import { PhotoError, shrinkPhoto } from './photo';

const errorText = (error: unknown) =>
  error instanceof ApiError || error instanceof PhotoError ? error.message : friendlyError(error);

export function GoodPhoto({ shopId, good }: { shopId: string; good: GoodRecord | undefined }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const upload = useMutation({
    mutationFn: async ({ goodId, file }: { goodId: string; file: File }) =>
      uploadGoodPhoto(shopId, { goodId, image: await shrinkPhoto(file) }),
    onSuccess: (result) => {
      queryClient.setQueryData(goodsKey(shopId), { goods: result.goods, categories: result.categories });
      notifications.show({ color: STATUS_COLOR.success, message: 'Photo saved' });
    },
    onSettled: () => reset.current?.(),
  });

  if (!good) {
    return (
      <Text size="sm" c="dimmed">
        Save the good first, then you can add a photo.
      </Text>
    );
  }
  const fileId = DRIVE_FILE_ID.test(good.imageFileId) ? good.imageFileId : '';

  return (
    <Stack gap="xs" component="section" aria-label="Photo">
      <Text fw={500} size="sm">
        Photo
      </Text>
      <Box pos="relative">
        <LoadingOverlay visible={upload.isPending} zIndex={2} overlayProps={{ radius: 'sm', blur: 1 }} />
        {good.imageUrl ? (
          <Image src={good.imageUrl} alt={`Photo of ${good.name}`} radius="sm" h={200} fit="cover" />
        ) : (
          <Text size="sm" c="dimmed">
            No photo yet.
          </Text>
        )}
      </Box>
      <Group gap="xs">
        <FileButton
          resetRef={reset}
          accept="image/*"
          disabled={!online || upload.isPending}
          onChange={(file) => file && upload.mutate({ goodId: good.goodId, file })}
        >
          {(props) => (
            <Button variant="default" leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
              {good.imageUrl ? 'Replace photo' : 'Add photo'}
            </Button>
          )}
        </FileButton>
        {fileId && (
          <Button component="a" href={driveFileUrl(fileId)} target="_blank" rel="noreferrer" variant="subtle">
            Open in Drive
          </Button>
        )}
        {fileId && (
          <Button component={Link} to="/admin/goods/photo-check" variant="subtle">
            Test photo links
          </Button>
        )}
      </Group>
      {upload.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save the photo">
          <Text size="sm">{errorText(upload.error)}</Text>
        </Alert>
      )}
      {!online && (
        <Text size="sm" c="dimmed">
          You’re offline. Adding a photo works again when you’re back online.
        </Text>
      )}
    </Stack>
  );
}
