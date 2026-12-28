/**
 * Adds or changes a Photos block (BLOG-09): pick up to three photos, crop each to the block's shape, describe them
 * and add a caption. Loaded only when opened, so the crop tool (`react-easy-crop`) stays out of the first load.
 */
import { useEffect, useState } from 'react';
import Cropper, { type Area } from 'react-easy-crop';
import { Box, Button, Chip, CloseButton, FileButton, Group, Image, Modal, Slider, Stack, Text, Textarea, TextInput } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { cropPhoto, PhotoError } from '../components/photo';
import { STATUS_COLOR } from '../theme/shopTheme';
import { MAX_BLOCK_PHOTOS, PHOTO_SHAPES, shapeAspect, type PhotoBlockAttrs, type PhotoShape } from './photoBlock';
import classes from './PostBodyEditor.module.css';

const SHAPE_LABELS: Record<PhotoShape, string> = { original: 'Original', square: 'Square', wide: 'Wide', tall: 'Tall' };

export interface PhotoBlockDialogProps {
  /** The block being changed, or none to add a new one. */
  initial?: PhotoBlockAttrs;
  /** Saves a photo and gives back its web address. */
  uploadPhoto: (image: string) => Promise<string>;
  onSave: (block: PhotoBlockAttrs) => void;
  onClose: () => void;
}

interface Cropping {
  file: File;
  url: string;
}

/** The crop step for one new photo: drag to move, zoom with the slider, in the block's shape. */
function CropStep({ cropping, shape, busy, onUse, onCancel }: { cropping: Cropping; shape: PhotoShape; busy: boolean; onUse: (area: Area) => void; onCancel: () => void }) {
  const [crop, setCrop] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [area, setArea] = useState<Area | null>(null);
  const [ownAspect, setOwnAspect] = useState(4 / 3);
  return (
    <Stack gap="md">
      <Box className={classes.cropArea}>
        <Cropper
          image={cropping.url}
          crop={crop}
          zoom={zoom}
          aspect={shapeAspect(shape) ?? ownAspect}
          onCropChange={setCrop}
          onZoomChange={setZoom}
          onCropComplete={(_shown, pixels) => setArea(pixels)}
          onMediaLoaded={(size) => setOwnAspect(size.naturalWidth / size.naturalHeight)}
        />
      </Box>
      <Text size="sm" c="dimmed">
        Drag the photo to choose what shows.
      </Text>
      <Stack gap={4}>
        <Text component="label" id="crop-zoom-label" size="sm" fw={500}>
          Zoom
        </Text>
        <Slider aria-labelledby="crop-zoom-label" min={1} max={3} step={0.05} value={zoom} onChange={setZoom} label={null} />
      </Stack>
      <Group justify="flex-end">
        <Button variant="default" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={() => area && onUse(area)} disabled={!area} loading={busy}>
          Use this photo
        </Button>
      </Group>
    </Stack>
  );
}

export default function PhotoBlockDialog({ initial, uploadPhoto, onSave, onClose }: PhotoBlockDialogProps) {
  const phone = useMediaQuery('(max-width: 36em)');
  const [photos, setPhotos] = useState(initial?.photos ?? []);
  const [caption, setCaption] = useState(initial?.caption ?? '');
  const [shape, setShape] = useState<PhotoShape>(initial?.shape ?? 'original');
  const [cropping, setCropping] = useState<Cropping | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');

  useEffect(() => () => {
    if (cropping) URL.revokeObjectURL(cropping.url);
  }, [cropping]);

  const choose = (file: File | null) => {
    if (!file) return;
    setProblem('');
    setCropping({ file, url: URL.createObjectURL(file) });
  };

  const use = async (area: Area) => {
    if (!cropping) return;
    setBusy(true);
    setProblem('');
    try {
      const src = await uploadPhoto(await cropPhoto(cropping.file, area));
      setPhotos((current) => [...current, { src, alt: '' }]);
      // A second photo makes a row, which looks best with matching shapes.
      if (photos.length === 1 && shape === 'original') setShape('square');
      setCropping(null);
    } catch (error) {
      setProblem(error instanceof PhotoError || error instanceof Error ? error.message : 'The photo couldn’t be added. Try again.');
    } finally {
      setBusy(false);
    }
  };

  const describe = (index: number, alt: string) => setPhotos((current) => current.map((photo, at) => (at === index ? { ...photo, alt } : photo)));
  const remove = (index: number) => setPhotos((current) => current.filter((_photo, at) => at !== index));
  const title = initial ? 'Change photos' : 'Add photos';

  return (
    <Modal opened onClose={busy ? () => undefined : onClose} title={title} fullScreen={phone} size="lg">
      {cropping ? (
        <CropStep cropping={cropping} shape={shape} busy={busy} onUse={(area) => void use(area)} onCancel={() => setCropping(null)} />
      ) : (
        <Stack gap="lg">
          <Text size="sm" c="dimmed">
            One photo shows full width. Two or three show side by side, for steps.
          </Text>
          <Stack gap="xs">
            <Text id="photo-shape-label" size="sm" fw={500}>
              Shape
            </Text>
            {/* An option picker, so chips like the shop admin's, not a segmented control (BLOG-16, plan Section 14). */}
            <Chip.Group value={shape} onChange={(value) => setShape(PHOTO_SHAPES.find((item) => item === value) ?? 'original')}>
              <Group gap="xs" role="radiogroup" aria-labelledby="photo-shape-label">
                {PHOTO_SHAPES.map((value) => (
                  <Chip key={value} value={value} size="md">
                    {SHAPE_LABELS[value]}
                  </Chip>
                ))}
              </Group>
            </Chip.Group>
          </Stack>
          {photos.map((photo, index) => (
            <Group key={`${photo.src}-${index}`} align="flex-start" wrap="nowrap" gap="sm">
              <Image src={photo.src} alt="" w={88} h={88} fit="cover" radius="md" />
              <TextInput
                className={classes.grow}
                label={`Describe photo ${index + 1}`}
                description="For people who can’t see it, and for search."
                value={photo.alt}
                maxLength={200}
                onChange={(event) => describe(index, event.currentTarget.value)}
              />
              <CloseButton aria-label={`Remove photo ${index + 1}`} onClick={() => remove(index)} />
            </Group>
          ))}
          {photos.length < MAX_BLOCK_PHOTOS && (
            <FileButton onChange={choose} accept="image/*">
              {(props) => (
                <Button {...props} variant="default" size="compact-sm" className={classes.selfStart}>
                  {photos.length === 0 ? 'Choose a photo' : 'Add another photo'}
                </Button>
              )}
            </FileButton>
          )}
          {problem && (
            <Text size="sm" c={STATUS_COLOR.error} role="alert">
              {problem}
            </Text>
          )}
          <Textarea label="Caption (optional)" value={caption} maxLength={300} autosize minRows={1} onChange={(event) => setCaption(event.currentTarget.value)} />
          <Group justify="flex-end">
            <Button variant="default" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={() => onSave({ photos, caption: caption.trim(), shape })} disabled={photos.length === 0}>
              {initial ? 'Save photos' : 'Add to post'}
            </Button>
          </Group>
        </Stack>
      )}
    </Modal>
  );
}
