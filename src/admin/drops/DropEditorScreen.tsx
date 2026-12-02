/** Create or change a drop: name, message, photo, dates and goods with their limits and featured flag (BK-02, DR-01). */
import { useState } from 'react';
import { ActionIcon, Alert, Button, Card, Group, NativeSelect, SimpleGrid, Skeleton, Stack, Switch, Text, TextInput, Textarea } from '@mantine/core';
import { useForm } from '@mantine/form';
import { modals } from '@mantine/modals';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconChevronLeft, IconTrash } from '@tabler/icons-react';
import { Link, useNavigate, useParams } from 'react-router';
import { EditPage } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import { DROP_LIMITS, type DropsListData } from '../../logic/dropContracts';
import { dropState } from '../../logic/drops';
import type { GoodRecord } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useGoods } from '../goods/goodsApi';
import { useAdminContext } from '../shell/AdminShell';
import { dropFormProblem, dropFormValues, dropPayload, newDropValues, staysEnded, type DropFormValues } from './dropForm';
import { dropsKey, saveDrop, useDrops } from './dropsApi';
import { DropPhoto } from './DropPhoto';
import { dropsErrorText } from './DropsScreen';
import { showSaved } from '../../components/savedToast';

const wrap = { overflowWrap: 'anywhere' } as const;

function BackToDrops() {
  return (
    <Button component={Link} to="/admin/schedule/drops" variant="subtle" leftSection={<IconChevronLeft aria-hidden size={20} />} mih={44} px="xs" style={{ alignSelf: 'flex-start' }}>
      Back to Drops
    </Button>
  );
}

/** Goods a drop can sell: active, with a set price, since customers pay when they order. */
const canDrop = (good: GoodRecord) => good.status !== 'Archived' && good.priceType === 'fixed' && good.price !== null;

function DropForm({ shopId, data, goods, dropId }: { shopId: string; data: DropsListData; goods: readonly GoodRecord[]; dropId: string }) {
  const online = useOnline();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const saved = data.drops.find((drop) => drop.dropId === dropId);
  const form = useForm<DropFormValues>({ initialValues: saved ? dropFormValues(saved) : newDropValues(data.today) });
  const [problem, setProblem] = useState<string | null>(null);
  const names = new Map(goods.map((good) => [good.goodId, good.name]));
  const save = useMutation({
    mutationFn: (ended: boolean) => saveDrop(shopId, dropPayload(dropId, form.values, ended)),
    onSuccess: (list, ended) => {
      const message = ended && !saved?.ended ? 'Drop ended' : !ended && saved?.ended && !form.isDirty() ? 'Drop reopened' : 'Drop saved';
      queryClient.setQueryData(dropsKey(shopId), list);
      form.resetDirty();
      showSaved(message);
      void navigate('/admin/schedule/drops');
    },
  });
  const submit = (ended: boolean) => {
    const found = dropFormProblem(form.values);
    setProblem(found);
    if (!found) save.mutate(ended);
  };
  const confirmEnd = () =>
    modals.openConfirmModal({
      title: 'End this drop now?',
      children: <Text size="sm">Customers can’t order from it anymore, and its goods go back to your regular menu. Orders already placed stay.</Text>,
      labels: { confirm: 'End drop', cancel: 'Keep it open' },
      onConfirm: () => submit(true),
    });
  const addable = goods.filter((good) => canDrop(good) && !form.values.items.some((item) => item.goodId === good.goodId));
  const isOpen = saved !== undefined && dropState(saved, data.today) !== 'closed';

  return (
    <EditPage
      back={<BackToDrops />}
      title={saved ? saved.name || 'Drop' : 'New drop'}
      save={{
        label: 'Save drop',
        onSubmit: (event) => {
          event.preventDefault();
          submit(staysEnded(saved, form.values));
        },
        dirty: form.isDirty(),
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        <>
          {problem && <Alert color={STATUS_COLOR.error}>{problem}</Alert>}
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save the drop">
              {dropsErrorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes.</Text>}
        </>
      }
    >
      <Stack gap="section">
        {saved?.ended && (
          <Alert title="You ended this drop early">
            <Stack gap="sm" align="flex-start">
              <Text size="sm">Customers can’t order from it. Change when orders open or close and save to let its dates decide again, or reopen it now.</Text>
              <Button variant="default" size="compact-sm" onClick={() => submit(false)} disabled={!online || save.isPending}>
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
        </Stack>
        <Stack gap="sm">
          <SimpleGrid cols={{ base: 1, sm: 3 }}>
            <TextInput label="Orders open" type="date" {...form.getInputProps('opensOn')} />
            <TextInput label="Orders close" type="date" min={form.values.opensOn || undefined} {...form.getInputProps('closesOn')} />
            <TextInput label="Pickup day" type="date" min={form.values.closesOn || undefined} {...form.getInputProps('pickupDate')} />
          </SimpleGrid>
          <Text size="sm" c="dimmed">
            Orders open at the start of the first day and close at the end of the last. Run one drop at a time: dates can’t overlap another drop. Leave a limit blank to use the good’s own.
          </Text>
        </Stack>
        <Stack gap="sm">
          {form.values.items.map((item, index) => (
            <Card key={item.goodId}>
              <Stack gap="xs">
                <Group justify="space-between" wrap="nowrap">
                  <Text fw={600} style={wrap}>
                    {names.get(item.goodId) ?? 'A good that was removed'}
                  </Text>
                  <ActionIcon
                    variant="subtle"
                    size={44}
                    aria-label={`Take ${names.get(item.goodId) ?? 'this good'} out of the drop`}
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
          ))}
          <NativeSelect
            label="Add a good"
            description="Goods with a set price can be in a drop."
            data={[{ value: '', label: addable.length === 0 ? 'No more goods to add' : 'Choose a good' }, ...addable.map((good) => ({ value: good.goodId, label: good.name }))]}
            value=""
            disabled={addable.length === 0}
            onChange={(event) => {
              const goodId = event.currentTarget.value;
              if (goodId) form.insertListItem('items', { goodId, minQty: '', maxQty: '', qty: '', featured: false });
            }}
          />
        </Stack>
        {isOpen && (
          <Button variant="default" color={STATUS_COLOR.error} onClick={confirmEnd} disabled={!online || save.isPending} style={{ alignSelf: 'flex-start' }}>
            End drop now
          </Button>
        )}
      </Stack>
    </EditPage>
  );
}

export function DropEditorScreen() {
  const { shopId } = useAdminContext();
  // `more/drops/new` shares this route: "new" means a drop not saved yet.
  const { dropId: param } = useParams();
  const dropId = param === 'new' || param === undefined ? '' : param;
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
    return <DropForm key={dropId} shopId={shopId} data={drops.data} goods={goods.data.goods} dropId={dropId} />;
  }
  const failed = drops.error ?? goods.error;
  return (
    <EditPage back={<BackToDrops />} title={dropId === '' ? 'New drop' : 'Drop'}>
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
        <Stack gap="sm" aria-label="Loading the drop">
          <Skeleton height={60} />
          <Skeleton height={120} />
        </Stack>
      )}
    </EditPage>
  );
}
