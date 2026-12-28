/** The post's cover photo: shown at the top of the post and when it's shared (BLOG-05). */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPhoto, IconTrash } from '@tabler/icons-react';
import { ContentBusy } from '../components/ContentBusy';
import { DrivePhoto } from '../components/DrivePhoto';
import { useOnline } from '../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../components/photo';
import { showSaved } from '../components/savedToast';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, removeCover, uploadCover } from './blogAdminApi';
import { withSiteUpdate } from './postForm';

const errorText = (error: unknown) => (error instanceof PhotoError ? error.message : blogErrorText(error));

export function PostCover({ shopId, postId, coverUrl, alt }: { shopId: string; postId: string; coverUrl: string; alt: string }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const reset = useRef<() => void>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => uploadCover(queryClient, shopId, postId, await shrinkPhoto(file)),
    onSuccess: (list) => showSaved(withSiteUpdate('Cover photo saved', list.siteUpdate)),
    onSettled: () => reset.current?.(),
  });
  const remove = useMutation({
    mutationFn: () => removeCover(queryClient, shopId, postId),
    onSuccess: (list) => showSaved(withSiteUpdate('Cover photo removed', list.siteUpdate)),
  });
  const busy = upload.isPending || remove.isPending;
  const failed = upload.error ?? remove.error;

  return (
    <Stack gap="xs" component="section" aria-label="Cover photo">
      <Text fw={500} size="sm">
        Cover photo
      </Text>
      {postId === '' ? (
        <Text size="sm" c="dimmed">
          Save the post first, then you can add a cover photo.
        </Text>
      ) : (
        <>
          <Text size="sm" c="dimmed">
            Shown at the top of the post, in the blog’s list and when someone shares the link.
          </Text>
          {coverUrl && (
            <Box pos="relative" maw={480}>
              <DrivePhoto src={coverUrl} alt={alt || 'Cover photo'} radius="md" />
              <ContentBusy visible={busy} />
            </Box>
          )}
          <Group gap="xs">
            <FileButton resetRef={reset} accept="image/*" onChange={(file) => file && upload.mutate(file)} disabled={!online || busy}>
              {(props) => (
                <Button {...props} variant="default" size="compact-sm" leftSection={<IconPhoto aria-hidden size={16} />} loading={upload.isPending}>
                  {coverUrl ? 'Replace photo' : 'Add photo'}
                </Button>
              )}
            </FileButton>
            {coverUrl && (
              <Button
                variant="subtle"
                size="compact-sm"
                color={STATUS_COLOR.error}
                leftSection={<IconTrash aria-hidden size={16} />}
                onClick={() => remove.mutate()}
                disabled={!online || busy}
                loading={remove.isPending}
              >
                Remove photo
              </Button>
            )}
          </Group>
          {failed && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t change the cover photo">
              <Text size="sm">{errorText(failed)}</Text>
            </Alert>
          )}
        </>
      )}
    </Stack>
  );
}
