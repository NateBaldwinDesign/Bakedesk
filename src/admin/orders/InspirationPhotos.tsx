/** The customer's inspiration photos on the order page; tap one to see it full screen on a phone, or in a large dialog from tablet size up (plan Section 8). */
import { useState } from 'react';
import { Image, Modal, SimpleGrid, UnstyledButton } from '@mantine/core';
import { useIsWideScreen } from '../shell/useIsWideScreen';

export function InspirationPhotos({ urls }: { urls: readonly string[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const wide = useIsWideScreen();
  const name = (index: number) => `Photo ${index + 1} of ${urls.length}`;
  return (
    <>
      <SimpleGrid cols={3} spacing="xs">
        {urls.map((url, index) => (
          <UnstyledButton key={url} onClick={() => setOpen(index)} aria-label={`Open photo ${index + 1} of ${urls.length}`}>
            <Image src={url} alt={`Inspiration photo ${index + 1}`} h={96} radius="sm" fit="cover" />
          </UnstyledButton>
        ))}
      </SimpleGrid>
      <Modal opened={open !== null} onClose={() => setOpen(null)} fullScreen={!wide} size="xl" centered title={open === null ? '' : name(open)}>
        {open !== null && <Image src={urls[open]} alt={`Inspiration photo ${open + 1}`} fit="contain" mah={wide ? '75dvh' : '85dvh'} />}
      </Modal>
    </>
  );
}
