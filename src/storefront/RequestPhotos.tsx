/** Up to 3 inspiration photos on the request form, shrunk on the phone before sending (plan Sections 5.4 and 10.1). */
import { useState } from 'react';
import { Alert, Button, CloseButton, FileButton, Group, Image, SimpleGrid, Stack, Text } from '@mantine/core';
import { IconPhoto } from '@tabler/icons-react';
import { PhotoError, shrinkPhoto } from '../components/photo';
import { base64Length } from '../logic/drive';
import { REQUEST_PHOTOS } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import classes from './Storefront.module.css';

const TOO_MANY = `You can add up to ${REQUEST_PHOTOS.max} photos.`;
const TOO_BIG = 'That photo is too big, even after shrinking. Please try another one.';

export function RequestPhotos({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (files: File[]) => {
    setProblem(null);
    setBusy(true);
    const room = REQUEST_PHOTOS.max - photos.length;
    const added: string[] = [];
    let found: string | null = files.length > room ? TOO_MANY : null;
    for (const file of files.slice(0, room)) {
      try {
        const photo = await shrinkPhoto(file, REQUEST_PHOTOS.maxSide);
        if (photo.length > base64Length(REQUEST_PHOTOS.maxBytes)) found = TOO_BIG;
        else added.push(photo);
      } catch (error) {
        found = error instanceof PhotoError ? error.message : 'That photo couldn’t be added. Please try another one.';
      }
    }
    onChange([...photos, ...added]);
    setProblem(found);
    setBusy(false);
  };

  return (
    <Stack gap="xs" component="section" aria-label="Inspiration photos">
      <Text fw={500}>Inspiration photos (optional)</Text>
      <Text size="sm" c="dimmed">
        Share up to {REQUEST_PHOTOS.max} pictures of ideas you like. Only the baker sees them.
      </Text>
      {photos.length > 0 && (
        <SimpleGrid cols={3} spacing="xs">
          {photos.map((photo, index) => (
            <div key={`${index}-${photo.slice(-16)}`} className={classes.photoTile}>
              <Image src={`data:image/jpeg;base64,${photo}`} alt={`Your photo ${index + 1}`} h={96} radius="sm" fit="cover" />
              <CloseButton
                className={classes.photoRemove}
                variant="filled"
                size="lg"
                aria-label={`Remove photo ${index + 1}`}
                onClick={() => {
                  setProblem(null);
                  onChange(photos.filter((_, other) => other !== index));
                }}
              />
            </div>
          ))}
        </SimpleGrid>
      )}
      {photos.length < REQUEST_PHOTOS.max && (
        <Group>
          <FileButton onChange={(files) => void add(files)} accept="image/*" multiple>
            {(props) => (
              <Button variant="default" loading={busy} leftSection={<IconPhoto aria-hidden size={20} />} {...props}>
                Add photos
              </Button>
            )}
          </FileButton>
        </Group>
      )}
      {problem && (
        <Alert color={STATUS_COLOR.error} role="status">
          {problem}
        </Alert>
      )}
    </Stack>
  );
}
