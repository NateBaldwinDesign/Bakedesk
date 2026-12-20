/** Storefront content > Gallery: 3 to 6 good photos or standalone uploads with captions. */
import { useRef, useState } from 'react';
import { ActionIcon, Alert, Badge, Box, Button, Card, Drawer, FileButton, Group, Image, Radio, Skeleton, Stack, Text, TextInput, Title } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconPhoto, IconPlus } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { ContentBusy } from '../../components/ContentBusy';
import { useOnline } from '../../components/OfflineBanner';
import { PhotoError, shrinkPhoto } from '../../components/photo';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { SheetSave } from '../../components/SheetSave';
import { GALLERY_CAPTION_MAX, GALLERY_MAX, GALLERY_MIN, type GalleryItem, type GalleryListData } from '../../logic/galleryContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useGoods } from '../goods/goodsApi';
import { OneGoodPicker } from '../goods/GoodsPicker';
import { pickerGoods } from '../goods/pickerFilter';
import { formatCents } from '../../components/formatMoney';
import { SectionSwitch } from './SectionSwitch';
import { addGalleryPhoto, galleryKey, removeGalleryPhoto, useGallery } from './galleryApi';
import { saveQueue } from '../sync/saveQueue';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';

const wrap = { overflowWrap: 'anywhere' } as const;

const errorText = (error: unknown) =>
  error instanceof ApiError && error.code === 'NOT_FOUND' && /Unknown action/.test(error.message)
    ? 'Update your shop script to the newest version to use the gallery. The setup guide shows how.'
    : error instanceof ApiError || error instanceof PhotoError
      ? error.message
      : friendlyError(error);

type Source = 'own' | 'upload' | 'standalone';

function AddPhotoForm({ shopId, onDone }: { shopId: string; onDone: () => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const goods = useGoods(shopId);
  const [goodId, setGoodId] = useState('');
  const [source, setSource] = useState<Source>('own');
  const [caption, setCaption] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  const reset = useRef<() => void>(null);
  const active = (goods.data?.goods ?? []).filter((good) => good.status === 'Active' && good.kind !== 'addon');
  const picked = active.find((good) => good.goodId === goodId);
  const add = useMutation({
    mutationFn: async () =>
      addGalleryPhoto(shopId, {
        goodId: source === 'standalone' ? '' : goodId,
        ...(source === 'standalone' ? { caption: caption.trim() } : {}),
        image: source !== 'own' && file ? await shrinkPhoto(file) : '',
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(galleryKey(shopId), data);
      showSaved('Photo added');
      onDone();
    },
  });
  const submit = () => {
    if (source === 'standalone' && !caption.trim()) return setProblem('Please add a caption.');
    if (source !== 'standalone' && !picked) return setProblem('Please pick a good.');
    if (source === 'own' && !picked?.imageUrl) return setProblem('This good has no photo yet. Upload a new photo instead.');
    if (source !== 'own' && !file) return setProblem('Please choose a photo to upload.');
    setProblem('');
    add.mutate();
  };

  return (
    <Box component="form" pos="relative"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      noValidate
    >
      <ContentBusy visible={add.isPending} label="Adding photo" />
      <Stack gap="md">
        {source !== 'standalone' && (
          <OneGoodPicker
            label="Good"
            title="Pick a good"
            description="The photo is named after this good on your storefront."
            placeholder={goods.isPending ? 'Loading your goods…' : 'Pick a good'}
            goods={pickerGoods(active, [], formatCents)}
            categories={goods.data?.categories}
            tags={goods.data?.tags}
            value={goodId}
            onPick={(id) => {
              setGoodId(id);
              setProblem('');
            }}
            disabled={goods.isPending}
          />
        )}
        <Radio.Group
          label="Photo"
          value={source}
          onChange={(value) => {
            setSource(value === 'standalone' ? 'standalone' : value === 'upload' ? 'upload' : 'own');
            setProblem('');
          }}
        >
          <Stack gap="xs" mt="xs">
            <Radio value="own" label="Use the good’s photo" disabled={Boolean(picked) && !picked?.imageUrl} />
            <Radio value="upload" label="Upload a new photo" />
            <Radio value="standalone" label="Upload a photo not tied to a good" />
          </Stack>
        </Radio.Group>
        {source === 'standalone' && (
          <TextInput
            label="Caption"
            description="Describe the photo, such as your farm or farmstand. This shows below it on your storefront."
            value={caption}
            maxLength={GALLERY_CAPTION_MAX}
            onChange={(event) => setCaption(event.currentTarget.value)}
          />
        )}
        {source === 'own' && picked?.imageUrl && <Image src={picked.imageUrl} alt={`Photo of ${picked.name}`} radius="sm" h={160} fit="cover" />}
        {source !== 'own' && (
          <Group gap="xs">
            <FileButton resetRef={reset} accept="image/*" onChange={setFile}>
              {(props) => (
                <Button variant="default" size="compact-sm" leftSection={<IconPhoto aria-hidden size={18} />} {...props}>
                  {file ? 'Choose another photo' : 'Choose a photo'}
                </Button>
              )}
            </FileButton>
            {file && (
              <Text size="sm" c="dimmed" style={wrap}>
                {file.name}
              </Text>
            )}
          </Group>
        )}
        {problem && (
          <Text size="sm" c={STATUS_COLOR.error} role="alert">
            {problem}
          </Text>
        )}
        {add.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t add the photo">
            {errorText(add.error)}
          </Alert>
        )}
        {!online && <Text size="sm">You’re offline. Connect to the internet to add photos.</Text>}
        <SheetSave label="Add photo" saving={add.isPending} disabled={!online} />
      </Stack>
    </Box>
  );
}

function GalleryCard({ item, index, count, online, onMove, onRemove }: {
  item: GalleryItem;
  index: number;
  count: number;
  online: boolean;
  onMove: (by: -1 | 1) => void;
  onRemove: () => void;
}) {
  const name = item.goodName || 'A good that’s no longer on your menu';
  return (
    <Card component="li" withBorder padding="sm" aria-label={`Gallery photo: ${name}`}>
      <Group wrap="nowrap" align="flex-start" gap="sm">
        {item.imageUrl ? (
          <Image src={photoAtWidth(item.imageUrl, PHOTO_WIDTH.thumb)} alt="" w={72} h={72} radius="sm" fit="cover" />
        ) : (
          <Box w={72} h={72} />
        )}
        <Stack gap={4} style={{ flex: 1, minWidth: 0 }}>
          <Text fw={600} style={wrap}>
            {name}
          </Text>
          {item.goodName === '' && (
            <Badge color="neutral" variant="light">
              Hidden: not on your menu
            </Badge>
          )}
          <Text size="sm" c="dimmed">
            {item.ownPhoto ? 'The good’s photo' : 'Uploaded photo'}
          </Text>
          <Group justify="space-between" mt={4}>
            <Button variant="subtle" size="compact-sm" color={STATUS_COLOR.error} disabled={!online} onClick={onRemove}>
              Remove
            </Button>
            <Group gap="xs">
              <ActionIcon variant="default" size={44} aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => onMove(-1)}>
                <IconArrowUp aria-hidden size={20} />
              </ActionIcon>
              <ActionIcon variant="default" size={44} aria-label={`Move ${name} down`} disabled={index === count - 1} onClick={() => onMove(1)}>
                <IconArrowDown aria-hidden size={20} />
              </ActionIcon>
            </Group>
          </Group>
        </Stack>
      </Group>
    </Card>
  );
}

export function GallerySection({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const saveInstantly = useInstantSave(shopId);
  const online = useOnline();
  const gallery = useGallery(shopId);
  const [adding, setAdding] = useState(false);
  // Removing also moves the photo file to the Drive trash, so it waits for the shop script (D-134).
  const remove = useMutation({
    mutationFn: async (id: string) => {
      // A new order still waiting to send must reach the shop script before the photo goes.
      await saveQueue.waitUntilSent(shopId);
      return removeGalleryPhoto(shopId, id);
    },
    onSuccess: (data: GalleryListData) => {
      queryClient.setQueryData(galleryKey(shopId), data);
      showSaved('Photo removed');
    },
  });
  const reorder = (galleryIds: string[]) => {
    void saveInstantly({
      action: 'gallery.reorder',
      payload: { galleryIds },
      label: 'Reorder gallery photos',
      items: galleryIds.map((id) => `gallery:${id}`),
      patches: [
        patch<GalleryListData>(galleryKey(shopId), (old) => ({
          ...old,
          items: galleryIds.flatMap((id) => old.items.filter((item) => item.galleryId === id)),
        })),
      ],
    });
    showInstantSaved('Order saved');
  };
  const items = gallery.data?.items ?? [];
  const showing = items.filter((item) => item.goodName !== '' && item.imageUrl !== '').length;
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.galleryId);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    reorder(ids);
  };

  return (
    <Stack gap="sm" component="section" aria-labelledby="gallery-title">
      <Title order={2} size="h4" id="gallery-title">
        Gallery
      </Title>
      <SectionSwitch shopId={shopId} settingKey="section_gallery_on" />
      <Text size="sm" c="dimmed">
        {GALLERY_MIN} to {GALLERY_MAX} photos shown just before your FAQ. Use photos of your goods, farm or farmstand.
        Photos of goods use their names; other uploads use your captions. The gallery shows once at least {GALLERY_MIN} photos are ready.
      </Text>
      {gallery.isPending && (
        <Stack gap="sm" aria-label="Loading your gallery">
          <Skeleton height={96} />
          <Skeleton height={96} />
        </Stack>
      )}
      {gallery.isError && !gallery.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your gallery">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(gallery.error)}</Text>
            <Button variant="light" onClick={() => void gallery.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {gallery.data && items.length === 0 && (
        <Text size="sm" c="dimmed">
          No photos yet. Add {GALLERY_MIN} or more to show a gallery on your storefront.
        </Text>
      )}
      {gallery.data && items.length > 0 && showing < GALLERY_MIN && (
        <Text size="sm" role="status">
          Not shown yet: add {GALLERY_MIN - showing} more to show the gallery.
        </Text>
      )}
      {items.length > 0 && (
        <Box pos="relative">
          <ContentBusy visible={remove.isPending} label="Removing the photo" />
          <Stack component="ul" gap="sm" p={0} m={0} style={{ listStyle: 'none' }}>
            {items.map((item, index) => (
              <GalleryCard
                key={item.galleryId}
                item={item}
                index={index}
                count={items.length}
                online={online}
                onMove={(by) => move(index, by)}
                onRemove={() => remove.mutate(item.galleryId)}
              />
            ))}
          </Stack>
        </Box>
      )}
      {remove.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t remove the photo">
          {errorText(remove.error)}
        </Alert>
      )}
      {gallery.data && (
        <Group gap="sm">
          <Button
            variant="default"
            leftSection={<IconPlus aria-hidden size={20} />}
            onClick={() => setAdding(true)}
            disabled={!online || items.length >= GALLERY_MAX}
          >
            Add a photo
          </Button>
          {items.length >= GALLERY_MAX && (
            <Text size="sm" c="dimmed">
              The gallery is full. Remove a photo to add another.
            </Text>
          )}
        </Group>
      )}
      {gallery.data && !online && <Text size="sm">You’re offline. Connect to the internet to add or remove photos.</Text>}
      <Drawer opened={adding} onClose={() => setAdding(false)} position="bottom" title="Add a gallery photo">
        {adding && <AddPhotoForm shopId={shopId} onDone={() => setAdding(false)} />}
      </Drawer>
    </Stack>
  );
}
