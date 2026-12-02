/** A good's photo at the top of the good editor: add or replace it, saved in the baker's Drive (plan Section 7, P3-T01 part 2). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { DrivePhoto } from '../../components/DrivePhoto';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto } from '@tabler/icons-react';
import { Link } from 'react-router';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import { DRIVE_FILE_ID, driveFileUrl } from '../../logic/drive';
import type { GoodRecord } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { storeGoods, uploadGoodPhoto } from './goodsApi';
import { ContentBusy } from '../../components/ContentBusy';
import { showSaved } from '../../components/savedToast';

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
      storeGoods(queryClient, shopId, result);
      showSaved('Photo saved');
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
        <ContentBusy visible={upload.isPending} label="Uploading the photo" />
        {good.imageUrl ? (
          <DrivePhoto src={good.imageUrl} alt={`Photo of ${good.name}`} radius="sm" h={200} fit="cover" />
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
            <Button variant="default" size="compact-sm" leftSection={<IconPhoto aria-hidden size={16} />} {...props}>
              {good.imageUrl ? 'Replace photo' : 'Add photo'}
            </Button>
          )}
        </FileButton>
        {fileId && (
          <Button component="a" href={driveFileUrl(fileId)} target="_blank" rel="noreferrer" variant="subtle" size="compact-sm">
            Open in Drive
          </Button>
        )}
        {fileId && (
          <Button component={Link} to="/admin/goods/photo-check" variant="subtle" size="compact-sm">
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
