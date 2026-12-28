/**
 * The post's cover photo: shown at the top of the post and when it's shared (BLOG-05). Choosing a photo saves it in
 * the Blog folder straight away, even for a new post; Save or Publish then puts it on the post (BLOG-07).
 */
import { useRef } from 'react';
import { Alert, Box, Button, FileButton, Group, Stack, Text } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { IconPhoto, IconTrash } from '@tabler/icons-react';
import { ContentBusy } from '../components/ContentBusy';
import { DrivePhoto } from '../components/DrivePhoto';
import { useOnline } from '../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../components/photo';
import { STATUS_COLOR } from '../theme/shopTheme';
import { blogErrorText, uploadPostPhoto } from './blogAdminApi';

const errorText = (error: unknown) => (error instanceof PhotoError ? error.message : blogErrorText(error));

export interface CoverValue {
  fileId: string;
  url: string;
}

export function PostCover({
  shopId,
  value,
  alt,
  onChange,
  label = 'Cover photo',
  description = 'Shown at the top of the post, in the blog’s list and when someone shares the link.',
}: {
  shopId: string;
  value: CoverValue;
  alt: string;
  onChange: (cover: CoverValue) => void;
  label?: string;
  description?: string;
}) {
  const online = useOnline();
  const reset = useRef<() => void>(null);
  const upload = useMutation({
    mutationFn: async (file: File) => uploadPostPhoto(shopId, await shrinkPhoto(file)),
    onSuccess: ({ fileId, url }) => onChange({ fileId, url }),
    onSettled: () => reset.current?.(),
  });

  return (
    <Stack gap="xs" component="section" aria-label={label}>
      <Text fw={500} size="sm">
        {label}
      </Text>
      <Text size="sm" c="dimmed">
        {description}
      </Text>
      {value.url && (
        <Box pos="relative" maw={480}>
          <DrivePhoto src={value.url} alt={alt || label} radius="md" />
          <ContentBusy visible={upload.isPending} />
        </Box>
      )}
      <Group gap="xs">
        <FileButton resetRef={reset} accept="image/*" onChange={(file) => file && upload.mutate(file)} disabled={!online || upload.isPending}>
          {(props) => (
            <Button {...props} variant="default" size="compact-sm" leftSection={<IconPhoto aria-hidden size={16} />} loading={upload.isPending}>
              {value.url ? 'Replace photo' : 'Add photo'}
            </Button>
          )}
        </FileButton>
        {value.url && (
          <Button
            variant="subtle"
            size="compact-sm"
            color={STATUS_COLOR.error}
            leftSection={<IconTrash aria-hidden size={16} />}
            onClick={() => onChange({ fileId: '', url: '' })}
            disabled={upload.isPending}
          >
            Remove photo
          </Button>
        )}
      </Group>
      {upload.isError && (
        <Alert color={STATUS_COLOR.error} title={`Couldn’t add the ${label.toLowerCase()}`}>
          <Text size="sm">{errorText(upload.error)}</Text>
        </Alert>
      )}
    </Stack>
  );
}
