/** A box's contents: which goods go in it and how many of each, plus the ingredients and allergens they bring (BOX-01). */
import { useEffect, useState } from 'react';
import { ActionIcon, Alert, Button, Card, Group, NativeSelect, NumberInput, Stack, Text } from '@mantine/core';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { useOnline } from '../../components/OfflineBanner';
import { showSaved } from '../../components/savedToast';
import { boxAllergens, boxContentsOf, boxIngredientNames } from '../../logic/boxes';
import { MAX_BOX_LINES, type GoodRecord, type GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { saveBox, storeGoods } from './goodsApi';
import { GoodSection as Section } from './GoodSection';
import classes from './GoodEditor.module.css';

const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));
const wrap = { overflowWrap: 'anywhere' } as const;

interface DraftLine {
  goodId: string;
  qty: number | string;
}

const savedLines = (box: GoodRecord, data: GoodsData): DraftLine[] =>
  boxContentsOf(box.goodId, data.boxContents).map((line) => ({ goodId: line.goodId, qty: line.qty }));

const sameLines = (a: readonly DraftLine[], b: readonly DraftLine[]) =>
  a.length === b.length && a.every((line, index) => line.goodId === b[index]?.goodId && line.qty === b[index].qty);

function ContentsEditor({ shopId, box, data, onChangedChange }: { shopId: string; box: GoodRecord; data: GoodsData; onChangedChange?: (changed: boolean) => void }) {
  const online = useOnline();
  const queryClient = useQueryClient();
  const saved = savedLines(box, data);
  const [lines, setLines] = useState<DraftLine[]>(saved);
  const [picked, setPicked] = useState('');
  const changed = !sameLines(lines, saved);
  useEffect(() => {
    onChangedChange?.(changed);
    return () => onChangedChange?.(false);
  }, [changed, onChangedChange]);

  const save = useMutation({
    mutationFn: () => saveBox(shopId, { goodId: box.goodId, contents: lines.map((line) => ({ goodId: line.goodId, qty: Number(line.qty) })) }),
    onSuccess: (result) => {
      storeGoods(queryClient, shopId, result);
      setLines(savedLines(box, result));
      showSaved(`${box.name} contents saved`);
    },
  });

  const nameOf = (goodId: string) => data.goods.find((good) => good.goodId === goodId)?.name ?? 'A good no longer in the Sheet';
  // Boxes can't hold boxes, and archived goods are put away.
  const choices = data.goods.filter(
    (good) => good.kind === 'good' && good.status !== 'Archived' && !lines.some((line) => line.goodId === good.goodId),
  );
  const full = lines.length >= MAX_BOX_LINES;
  const add = () => {
    if (picked === '') return;
    setLines((current) => [...current, { goodId: picked, qty: 1 }]);
    setPicked('');
  };
  const setQty = (index: number, qty: number | string) =>
    setLines((current) => current.map((line, i) => (i === index ? { ...line, qty } : line)));
  const badQty = lines.some((line) => typeof line.qty !== 'number' || line.qty < 1 || !Number.isInteger(line.qty));

  return (
    <Stack gap="sm">
      {lines.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nothing in this box yet. Add the goods that go in it.
        </Text>
      ) : (
        lines.map((line, index) => (
          <Card key={line.goodId} withBorder padding="sm">
            <Group justify="space-between" wrap="nowrap" align="flex-end" gap="xs">
              <NumberInput
                label={nameOf(line.goodId)}
                description="Single pieces, like 4 cookies"
                min={1}
                max={1000}
                allowDecimal={false}
                allowNegative={false}
                value={line.qty}
                onChange={(qty) => setQty(index, qty)}
                error={typeof line.qty === 'number' && line.qty >= 1 ? undefined : 'Put at least 1 in the box.'}
                styles={{ label: wrap }}
                style={{ flex: 1 }}
              />
              <ActionIcon
                variant="subtle"
                size={44}
                aria-label={`Take ${nameOf(line.goodId)} out of the box`}
                onClick={() => setLines((current) => current.filter((_, i) => i !== index))}
              >
                <IconTrash aria-hidden size={20} />
              </ActionIcon>
            </Group>
          </Card>
        ))
      )}
      <Group gap="xs" align="flex-end" wrap="nowrap">
        <NativeSelect
          label="Add a good"
          data={[{ value: '', label: choices.length === 0 ? 'No more goods to add' : 'Choose a good' }, ...choices.map((good) => ({ value: good.goodId, label: good.name }))]}
          value={picked}
          onChange={(event) => setPicked(event.currentTarget.value)}
          disabled={full || choices.length === 0}
          style={{ flex: 1 }}
        />
        <Button variant="light" leftSection={<IconPlus aria-hidden size={18} />} onClick={add} disabled={picked === '' || full} mih={44}>
          Add
        </Button>
      </Group>
      {full && (
        <Text size="sm" c="dimmed">
          A box can hold up to {MAX_BOX_LINES} different goods.
        </Text>
      )}
      {save.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save the contents">
          <Text size="sm" style={wrap}>
            {errorText(save.error)}
          </Text>
        </Alert>
      )}
      {changed && (
        <Group gap="xs">
          {/* eslint-disable-next-line no-restricted-syntax -- a second save on the box's page, kept next to its contents (D-080) */}
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!online || badQty}>
            Save contents
          </Button>
          <Button variant="subtle" onClick={() => setLines(saved)} disabled={save.isPending}>
            Cancel
          </Button>
        </Group>
      )}
      {!online && (
        <Text size="sm" c="dimmed">
          You’re offline. Saving works again when you’re back online.
        </Text>
      )}
    </Stack>
  );
}

function FromItsGoods({ box, data }: { box: GoodRecord; data: GoodsData }) {
  const names = boxIngredientNames(box.goodId, data.boxContents, data.ingredients);
  const allergens = boxAllergens(box, data.boxContents, data.goods);
  return (
    <Stack gap="sm">
      <Text size="sm" c="dimmed">
        Made from the recipes of the goods in this box, each name once. These update by themselves when a good’s recipe changes.
      </Text>
      <div>
        <Text fw={600}>Ingredients</Text>
        <Text size="sm" style={wrap}>
          {names.length > 0 ? names.join(', ') : 'None yet. Add goods with recipes to the box.'}
        </Text>
      </div>
      <div>
        <Text fw={600}>Allergens</Text>
        <Text size="sm" style={wrap}>
          {allergens !== '' ? allergens : 'None found'}
        </Text>
      </div>
    </Stack>
  );
}

export function BoxContentsTab({
  shopId,
  box,
  data,
  onEditingChange,
}: {
  shopId: string;
  box: GoodRecord | undefined;
  data: GoodsData;
  /** Tells the page when the contents have unsaved changes, so it can hold back Save good. */
  onEditingChange?: (editing: boolean) => void;
}) {
  if (!box) {
    return (
      <Text size="sm" c="dimmed">
        Save the box first, then you can choose the goods in it.
      </Text>
    );
  }
  return (
    <div className={classes.sections}>
      <Section title="In this box">
        <ContentsEditor shopId={shopId} box={box} data={data} onChangedChange={onEditingChange} />
      </Section>
      <Section title="From its goods">
        <FromItsGoods box={box} data={data} />
      </Section>
    </div>
  );
}
