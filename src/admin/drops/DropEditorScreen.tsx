/**
 * Create or change a drop: name, message, photo, dates and goods with their limits and featured flag (BK-02, DR-01).
 * A saved drop's form is its page's Details tab (NAV-DROPS-01).
 */
import { lazy, Suspense, useState, type ReactNode } from 'react';
import { ActionIcon, Alert, Box, Button, Card, CopyButton, Group, SimpleGrid, Skeleton, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconTrash } from '@tabler/icons-react';
import { useNavigate } from 'react-router';
import { AFTER_SAVE, EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { DROP_LIMITS, type DropsListData, type DropsSaveInput } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import { adminPaths, siteLink } from '../../logic/siteLinks';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useGoods } from '../goods/goodsApi';
import { AddGoodsPicker } from '../goods/GoodsPicker';
import { pickerGoods } from '../goods/pickerFilter';
import { formatCents } from '../../components/formatMoney';
import { useAdminContext } from '../shell/AdminShell';
import { dropFormProblem, dropFormValues, dropPayload, newDropValues, staysEnded, type DropFormValues } from './dropForm';
import { deleteDrop, dropsKey, useDrops } from './dropsApi';
import { makeId } from '../../logic/newIds';
import { heroIconsSchema } from '../../logic/heroIcons';
import { ordersKey, siteUrl } from '../orders/ordersApi';
import { DropHandoff } from './DropHandoff';
import { DropPhoto } from './DropPhoto';
import { BackToDrops, dropsErrorText } from './dropParts';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { BakeryLoader } from '../../components/BakeryLoader';
import { HeroIconsPicker } from '../../components/HeroIconsPicker';
import { DrivePhoto } from '../../components/DrivePhoto';
import { GoodPhotoStandIn } from '../../components/GoodPhotoStandIn';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';
import { goodIconKind } from '../../logic/goodIcon';
import classes from '../../components/PhotoCard.module.css';

const DropColorChoices = lazy(async () => ({ default: (await import('./DropColorChoices')).DropColorChoices }));

const wrap = { overflowWrap: 'anywhere' } as const;

/**
 * The list as `drops.save` leaves it: newest pickup first. A changed drop keeps its photo and orders; a drop added on
 * this device (D-215) joins the list with none yet.
 */
export function withSavedDrop(old: DropsListData, drop: DropsSaveInput): DropsListData {
  const fields = {
    name: drop.name,
    message: drop.message,
    pickupDate: drop.pickupDate,
    pickupFrom: drop.pickupFrom,
    pickupUntil: drop.pickupUntil,
    ownPickupInstructions: drop.ownPickupInstructions,
    pickupInstructions: drop.pickupInstructions,
    delivery: drop.delivery,
    deliveryFee: drop.deliveryFee,
    deliveryLimit: drop.deliveryLimit,
    deliveryFrom: drop.deliveryFrom,
    deliveryUntil: drop.deliveryUntil,
    opensOn: drop.opensOn,
    closesOn: drop.closesOn,
    goods: drop.goods.map((item) => ({ ...item, featured: item.featured ?? false })),
    ended: drop.ended,
    colors: drop.colors ? { ...drop.colors, secondary: drop.colors.secondary ?? 'none' } : null,
    heroIcons: heroIconsSchema.nullable().catch(null).parse(drop.heroIcons ?? null),
    test: drop.test,
    hideFarmstand: drop.hideFarmstand,
    ...(drop.slug ? { slug: drop.slug } : {}),
  };
  const known = old.drops.some((current) => current.dropId === drop.dropId);
  const drops = known
    ? old.drops.map((current) => (current.dropId === drop.dropId ? { ...current, ...fields } : current))
    : [
        ...old.drops,
        { dropId: drop.dropId, ...fields, photoUrl: '', ordered: {}, sales: 0 },
      ];
  return { ...old, drops: drops.sort((a, b) => b.pickupDate.localeCompare(a.pickupDate)) };
}

/** The drop's own page for customers (SITE-02). Its address never changes, even if the drop is renamed. */
function DropPageLink({ slug }: { slug: string }) {
  const link = siteLink(siteUrl(), `/drops/${slug}`);
  return (
    <Stack gap={4} role="group" aria-label="Drop page">
      <Text size="sm" fw={500}>
        Drop page
      </Text>
      <Text size="sm" c="dimmed">
        Share this link. It stays the same if you rename the drop, and says the drop has ended once it’s over.
      </Text>
      <Text size="sm" ff="monospace" style={wrap}>
        {link}
      </Text>
      <CopyButton value={link}>
        {({ copied, copy }) => (
          <Button variant="light" size="compact-sm" w="fit-content" onClick={copy}>
            {copied ? 'Copied' : 'Copy link'}
          </Button>
        )}
      </CopyButton>
    </Stack>
  );
}

/** Goods a drop can sell: not archived, with a set price. */
const canDrop = (good: GoodRecord) => good.kind !== 'addon' && good.status !== 'Archived' && good.priceType === 'fixed' && good.price !== null;

function DropForm({
  shopId,
  data,
  catalog,
  dropId,
  header,
}: {
  shopId: string;
  data: DropsListData;
  catalog: GoodsData;
  dropId: string;
  header?: ReactNode;
}) {
  const { goods } = catalog;
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const saved = data.drops.find((drop) => drop.dropId === dropId);
  const form = useForm<DropFormValues>({ initialValues: saved ? dropFormValues(saved) : newDropValues(data.today) });
  const [problem, setProblem] = useState<string | null>(null);
  const goodsById = new Map(goods.map((good) => [good.goodId, good]));
  const doneMessage = (ended: boolean) =>
    ended && !saved?.ended ? 'Drop ended' : !ended && saved?.ended && !form.isDirty() ? 'Drop reopened' : 'Drop saved';
  const remove = useMutation({
    mutationFn: () => deleteDrop(shopId, dropId),
    onSuccess: (list) => {
      queryClient.setQueryData(dropsKey(shopId), list);
      void queryClient.invalidateQueries({ queryKey: ordersKey(shopId) });
      form.resetDirty();
      showSaved(`${saved?.name || 'Drop'} deleted`);
      void navigate('/admin/drops', AFTER_SAVE);
    },
  });
  const confirmDelete = () =>
    modals.openConfirmModal({
      title: `Delete ${saved?.name || 'this drop'}?`,
      children: (
        <Text size="sm" style={wrap}>
          It’s removed from your Sheet for good. Its test orders are deleted, canceled orders move to Orders without a drop, and its photo goes to your Drive trash.
        </Text>
      ),
      labels: { confirm: 'Delete drop', cancel: 'Keep it' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => remove.mutate(),
    });
  const saveChange = useInstantSave(shopId);
  // Saves show at once (D-134); a new drop gets its ID on this device (D-215).
  const save = (ended: boolean) => {
    const message = doneMessage(ended);
    const id = saved?.dropId ?? makeId('drop', [...crypto.getRandomValues(new Uint8Array(10))]);
    const payload = saved ? dropPayload(id, form.values, ended) : { ...dropPayload(id, form.values, ended), isNew: true };
    form.resetDirty();
    void saveChange({
      action: 'drops.save',
      payload,
      label: `${message === 'Drop ended' ? 'End' : message === 'Drop reopened' ? 'Reopen' : 'Save'} drop ${payload.name}`,
      items: [`drops:${id}`],
      patches: [patch<DropsListData>(dropsKey(shopId), (old) => withSavedDrop(old, payload))],
    });
    showInstantSaved(message);
    void navigate(adminPaths.drop(id), saved ? AFTER_SAVE : { replace: true, ...AFTER_SAVE });
  };
  const submit = (ended: boolean) => {
    const found = dropFormProblem(
      form.values,
      data.drops.filter((drop) => drop.dropId !== dropId).flatMap((drop) => (drop.slug ? [drop.slug] : [])),
    );
    setProblem(found);
    if (!found) save(ended);
  };
  const confirmEnd = () =>
    modals.openConfirmModal({
      title: 'End this drop now?',
      children: <Text size="sm">Customers can’t order from it anymore, and its goods go back to your regular menu. Orders already placed stay.</Text>,
      labels: { confirm: 'End drop', cancel: 'Keep it open' },
      onConfirm: () => submit(true),
    });
  const isOpen = saved !== undefined && dropState(saved, data.today) !== 'closed';

  return (
    <EditPage
      back={<BackToDrops />}
      title={saved ? saved.name || 'Drop' : 'New drop'}
      description={header}
      save={{
        label: 'Save drop',
        onSubmit: (event) => {
          event.preventDefault();
          submit(staysEnded(saved, form.values));
        },
        dirty: form.isDirty(),
        saving: false,
        disabled: remove.isPending,
      }}
      feedback={
        <>
          {problem && <Alert color={STATUS_COLOR.error}>{problem}</Alert>}
          {remove.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t delete the drop">
              <Text size="sm" style={wrap}>
                {dropsErrorText(remove.error)}
              </Text>
            </Alert>
          )}
        </>
      }
    >
      <Stack gap="section">
        {saved?.ended && (
          <Alert title="You ended this drop early">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">Customers can’t order from it. Change when orders open or close and save to let its dates decide again, or reopen it now.</Text>
              <Button variant="default" size="compact-sm" onClick={() => submit(false)}>
                Reopen drop
              </Button>
            </Stack>
          </Alert>
        )}
        <Stack gap="lg">
          <TextInput label="Name" description="Customers see it, like “Holiday pie drop”." maxLength={DROP_LIMITS.name} {...form.getInputProps('name')} />
          <Textarea
            label="Message to customers"
            description="Shown with the drop while it’s open. The pickup day and closing day are added for you."
            autosize
            minRows={2}
            maxLength={DROP_LIMITS.message}
            {...form.getInputProps('message')}
          />
          <DropPhoto shopId={shopId} dropId={saved?.dropId ?? ''} name={form.values.name} photoUrl={saved?.photoUrl ?? ''} />
          <TextInput
            label="Page address"
            description={`The end of the drop’s link: …/drops/${form.values.slug.trim() || 'holiday-pies-2026'}. Leave it blank to make one from the name. Changing it stops old links working.`}
            placeholder={saved ? undefined : 'Made from the name when you save'}
            maxLength={80}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            {...form.getInputProps('slug')}
          />
          {saved?.slug && saved.test !== true && <DropPageLink slug={saved.slug} />}
        </Stack>
        <Switch
          label="Test drop"
          description="Only you see it, through your test link on the Drops screen. Customers can’t see or order from it. Turn this off when it’s ready to go live."
          {...form.getInputProps('test', { type: 'checkbox' })}
        />
        <Switch
          label="Hide farmstand while this drop is open"
          description="Customers see only the drop’s goods. The farmstand banner stays at the top. The farmstand comes back when the drop closes."
          {...form.getInputProps('hideFarmstand', { type: 'checkbox' })}
        />
        <Stack gap="sm">
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput label="Orders open" type="date" {...form.getInputProps('opensOn')} />
            <TextInput label="Orders close" type="date" min={form.values.opensOn || undefined} {...form.getInputProps('closesOn')} />
            <TextInput label="Pickup day" type="date" min={form.values.closesOn || undefined} {...form.getInputProps('pickupDate')} />
          </SimpleGrid>
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput label="Pickup from" type="time" {...form.getInputProps('pickupFrom')} />
            <TextInput label="Pickup until" type="time" {...form.getInputProps('pickupUntil')} />
          </SimpleGrid>
          <Text size="sm" c="dimmed">
            Pickup times are optional. For one set time, fill in only “Pickup from”. Customers see it on the drop, their order page and pickup emails.
          </Text>
          <Text size="sm" c="dimmed">
            Orders open at the start of the first day and close at the end of the last. Run one drop at a time: dates can’t overlap another drop. Leave a limit blank to use the good’s own.
          </Text>
        </Stack>
        <DropHandoff shopId={shopId} form={form} />
        <Stack gap="sm">
          {form.values.items.map((item, index) => {
            const good = goodsById.get(item.goodId);
            return (
              <Card key={item.goodId} p={0} className={classes.card}>
                <Box className={classes.photo}>
                  {good?.imageUrl ? (
                    <DrivePhoto
                      src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.thumb)}
                      alt={good.name}
                      loading="lazy"
                      className={classes.photoFill}
                      fit="cover"
                    />
                  ) : (
                    <GoodPhotoStandIn kind={goodIconKind('', good?.name ?? '', good?.kind === 'box')} className={classes.photoFill} />
                  )}
                </Box>
                <Stack gap="xs" p="md" className={classes.content}>
                  <Group justify="space-between" wrap="nowrap">
                    <Text fw={600} style={wrap}>
                      {good?.name ?? 'A good that was removed'}
                    </Text>
                    <ActionIcon
                      variant="subtle"
                      size={44}
                      aria-label={`Take ${good?.name ?? 'this good'} out of the drop`}
                      onClick={() => form.removeListItem('items', index)}
                    >
                      <IconTrash aria-hidden size={20} />
                    </ActionIcon>
                  </Group>
                  <SimpleGrid cols={3}>
                    <TextInput label="Least" inputMode="numeric" {...form.getInputProps(`items.${index}.minQty`)} />
                    <TextInput label="Most" inputMode="numeric" {...form.getInputProps(`items.${index}.maxQty`)} />
                    <TextInput label="In all" inputMode="numeric" {...form.getInputProps(`items.${index}.qty`)} />
                  </SimpleGrid>
                  <Switch
                    label="Feature it"
                    description="Shown in Featured items while the drop is open."
                    {...form.getInputProps(`items.${index}.featured`, { type: 'checkbox' })}
                  />
                </Stack>
              </Card>
            );
          })}
          <AddGoodsPicker
            label="Add goods"
            title="Add goods to the drop"
            description={`Goods with a set price can be in a drop, up to ${DROP_LIMITS.goods}.`}
            goods={pickerGoods(goods.filter(canDrop), form.values.items.map((item) => item.goodId), formatCents)}
            categories={catalog.categories}
            tags={catalog.tags}
            room={DROP_LIMITS.goods - form.values.items.length}
            roomNote={`A drop holds up to ${DROP_LIMITS.goods} goods.`}
            onAdd={(goodIds) => goodIds.forEach((goodId) => form.insertListItem('items', { goodId, minQty: '', maxQty: '', qty: '', featured: false }))}
          />
        </Stack>
        <Stack gap="lg">
          <Switch
            label="Use special colors for this drop"
            description="While it’s open, your whole shop and invoices use them. Before it opens and after it closes, your shop keeps your own colors. Emails and your admin always keep your own colors."
            {...form.getInputProps('colorsOn', { type: 'checkbox' })}
          />
          {form.values.colorsOn && (
            <Suspense fallback={<Skeleton height={320} aria-label="Loading colors" />}>
              <Stack gap="section">
                <DropColorChoices shopId={shopId} form={form} />
              </Stack>
            </Suspense>
          )}
        </Stack>
        <Stack gap="lg">
          <Switch
            label="Use special hero icons for this drop"
            description="The three faint icons behind the top of your shop while the drop is open. Off uses your shop’s own."
            {...form.getInputProps('heroIconsOn', { type: 'checkbox' })}
          />
          {form.values.heroIconsOn && (
            <HeroIconsPicker
              label="Drop hero icons"
              value={form.values.heroIcons}
              onChange={(icons) => form.setFieldValue('heroIcons', icons)}
            />
          )}
        </Stack>
        {isOpen && (
          <Button variant="default" color={STATUS_COLOR.error} onClick={confirmEnd} style={{ alignSelf: 'flex-start' }}>
            End drop now
          </Button>
        )}
        {saved && (
          <Stack gap="sm" align="flex-start">
            <Title order={2} size="h4">
              Delete drop
            </Title>
            <Text size="sm">
              For a drop you called off or made to test. It can’t have orders that aren’t canceled; cancel them first, or end the drop to keep its history.
            </Text>
            <Button variant="light" color={STATUS_COLOR.error} onClick={confirmDelete} loading={remove.isPending} disabled={!online}>
              Delete drop
            </Button>
          </Stack>
        )}
      </Stack>
    </EditPage>
  );
}

/** New drop (`/admin/drops/new`). */
export function DropEditorScreen() {
  return <DropEditor dropId="" />;
}

/** The drop form; `dropId` is empty for a drop not saved yet. `header` is the drop page's summary and tabs. */
export function DropEditor({ dropId, header }: { dropId: string; header?: ReactNode }) {
  const { shopId } = useAdminContext();
  const drops = useDrops(shopId);
  const goods = useGoods(shopId);
  if (drops.data && goods.data) {
    if (dropId !== '' && !drops.data.drops.some((drop) => drop.dropId === dropId)) {
      return (
        <EditPage back={<BackToDrops />} title="Drop not found">
          <Text>This drop isn’t in your Sheet anymore.</Text>
        </EditPage>
      );
    }
    return <DropForm key={dropId} shopId={shopId} data={drops.data} catalog={goods.data} dropId={dropId} header={header} />;
  }
  const failed = drops.error ?? goods.error;
  return (
    <EditPage back={<BackToDrops />} title={dropId === '' ? 'New drop' : 'Drop'} description={header}>
      {failed ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load the drop">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{dropsErrorText(failed)}</Text>
            <Button variant="light" onClick={() => void Promise.all([drops.refetch(), goods.refetch()])}>
              Try again
            </Button>
          </Stack>
        </Alert>
      ) : (
        <BakeryLoader name="Loading the drop" />
      )}
    </EditPage>
  );
}
