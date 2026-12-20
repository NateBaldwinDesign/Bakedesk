import { useState, type ReactNode } from 'react';
import { Box, Button, Checkbox, Chip, Drawer, Group, Input, Stack, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconChevronDown, IconPlus, IconSearch } from '@tabler/icons-react';
import { DrivePhoto } from '../../components/DrivePhoto';
import { GoodPhotoStandIn } from '../../components/GoodPhotoStandIn';
import { SheetSave } from '../../components/SheetSave';
import { PHOTO_WIDTH, photoAtWidth } from '../../logic/drive';
import { goodIconKind } from '../../logic/goodIcon';
import { useIsWideScreen } from '../shell/useIsWideScreen';
import { addLabel, filterPickerGoods, isFiltering, NO_PICKER_FILTER, type PickerFilter, type PickerGood } from './pickerFilter';
import classes from './GoodsPicker.module.css';

interface Named {
  name: string;
}

interface PickerProps {
  /** The field's label, like "Add goods". */
  label: string;
  description?: ReactNode;
  /** The sheet's title, like "Add goods to the farmstand". */
  title: string;
  goods: readonly PickerGood[];
  categories?: readonly (Named & { categoryId: string })[];
  tags?: readonly (Named & { tagId: string })[];
  disabled?: boolean;
  /** Words on the button when there's nothing to pick, like "No more goods to add". */
  emptyText?: string;
}

interface ManyProps extends PickerProps {
  /** How many more goods fit; leave out for no limit. */
  room?: number;
  /** Said when the limit is reached, like "A drop holds up to 30 goods." */
  roomNote?: string;
  /** The picked goods' IDs, in the order they were ticked. */
  onAdd: (goodIds: string[]) => void;
}

interface OneProps extends PickerProps {
  value: string;
  onPick: (goodId: string) => void;
  placeholder?: string;
}

/** "Add goods" button that opens a searchable sheet to tick several goods at once (GOODS-PICKER-01). */
export function AddGoodsPicker({ room, roomNote, onAdd, ...props }: ManyProps) {
  const [opened, setOpened] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const pickable = props.goods.some((good) => !good.added);
  const full = room !== undefined && picked.length >= room;
  const close = () => {
    setOpened(false);
    setPicked([]);
  };
  return (
    <Input.Wrapper label={props.label} description={props.description}>
      <Trigger
        label={props.label}
        text={pickable ? 'Choose goods' : (props.emptyText ?? 'No more goods to add')}
        icon={<IconPlus aria-hidden size={18} />}
        disabled={props.disabled || !pickable || room === 0}
        onOpen={() => setOpened(true)}
      />
      <PickerSheet
        {...props}
        opened={opened}
        onClose={close}
        note={full ? roomNote : undefined}
        renderRow={(good, label) => (
          <Checkbox
            key={good.goodId}
            checked={good.added || picked.includes(good.goodId)}
            disabled={good.added || (full && !picked.includes(good.goodId))}
            onChange={(event) => {
              const on = event.currentTarget.checked;
              setPicked((current) => (on ? [...current, good.goodId] : current.filter((id) => id !== good.goodId)));
            }}
            label={label}
            styles={{ body: { alignItems: 'center' }, labelWrapper: { flex: 1, minWidth: 0 } }}
          />
        )}
        footer={
          <form
            onSubmit={(event) => {
              // The sheet sits in a portal, but React still passes the submit up to the page's own form.
              event.preventDefault();
              event.stopPropagation();
              onAdd(picked);
              close();
            }}
          >
            <SheetSave label={addLabel(picked.length)} saving={false} disabled={picked.length === 0} />
          </form>
        }
      />
    </Input.Wrapper>
  );
}

/** A field that opens a searchable sheet to pick one good; picking closes the sheet. */
export function OneGoodPicker({ value, onPick, placeholder = 'Pick a good', ...props }: OneProps) {
  const [opened, setOpened] = useState(false);
  const current = props.goods.find((good) => good.goodId === value);
  return (
    <Input.Wrapper label={props.label} description={props.description}>
      <Trigger
        label={props.label}
        text={current?.name ?? (props.goods.length === 0 ? (props.emptyText ?? placeholder) : placeholder)}
        icon={<IconChevronDown aria-hidden size={18} />}
        disabled={props.disabled || props.goods.length === 0}
        onOpen={() => setOpened(true)}
      />
      <PickerSheet
        {...props}
        opened={opened}
        onClose={() => setOpened(false)}
        renderRow={(good, label) => (
          <UnstyledButton
            key={good.goodId}
            aria-pressed={good.goodId === value}
            disabled={good.added}
            onClick={() => {
              onPick(good.goodId);
              setOpened(false);
            }}
            mih={44}
          >
            {label}
          </UnstyledButton>
        )}
      />
    </Input.Wrapper>
  );
}

function Trigger({ label, text, icon, disabled, onOpen }: { label: string; text: string; icon: ReactNode; disabled?: boolean; onOpen: () => void }) {
  return (
    <Button
      variant="default"
      fullWidth
      justify="space-between"
      rightSection={icon}
      disabled={disabled}
      onClick={onOpen}
      aria-label={`${label}: ${text}`}
      aria-haspopup="dialog"
    >
      <span className={classes.name}>{text}</span>
    </Button>
  );
}

interface SheetProps extends PickerProps {
  opened: boolean;
  onClose: () => void;
  note?: string;
  /** One list row; `label` is the good's name, price and (on wider screens) photo. */
  renderRow: (good: PickerGood, label: ReactNode) => ReactNode;
  footer?: ReactNode;
}

function PickerSheet({ opened, onClose, title, goods, categories = [], tags = [], note, renderRow, footer }: SheetProps) {
  const wide = useIsWideScreen();
  const [filter, setFilter] = useState<PickerFilter>(NO_PICKER_FILTER);
  const shown = filterPickerGoods(goods, filter);
  const categoryName = new Map(categories.map((category) => [category.categoryId, category.name]));
  const change = (next: Partial<PickerFilter>) => setFilter((current) => ({ ...current, ...next }));
  return (
    <Drawer opened={opened} onClose={onClose} position="bottom" size="90%" title={title} closeButtonProps={{ 'aria-label': 'Close' }}>
      <Stack gap="sm">
        <Stack gap="xs" className={classes.filters}>
          <TextInput
            type="search"
            aria-label="Search goods"
            placeholder="Search by name, description or allergen"
            leftSection={<IconSearch aria-hidden size={18} />}
            value={filter.search}
            maxLength={100}
            data-autofocus={wide || undefined}
            onChange={(event) => change({ search: event.currentTarget.value })}
          />
          {categories.length > 0 && (
            <Chip.Group value={filter.categoryId} onChange={(categoryId) => change({ categoryId })}>
              <div className={classes.chips} role="group" aria-label="Category">
                <Chip value="" size="sm">
                  All
                </Chip>
                {categories.map((category) => (
                  <Chip key={category.categoryId} value={category.categoryId} size="sm">
                    {category.name}
                  </Chip>
                ))}
              </div>
            </Chip.Group>
          )}
          {tags.length > 0 && (
            <Chip.Group multiple value={[...filter.tagIds]} onChange={(tagIds) => change({ tagIds })}>
              <div className={classes.chips} role="group" aria-label="Tags">
                {tags.map((tag) => (
                  <Chip key={tag.tagId} value={tag.tagId} size="sm" variant="outline">
                    {tag.name}
                  </Chip>
                ))}
              </div>
            </Chip.Group>
          )}
          <Group justify="space-between" gap="xs">
            <Text size="sm" c="dimmed" aria-live="polite">
              {shown.length === 1 ? '1 good' : `${shown.length} goods`}
            </Text>
            {isFiltering(filter) && (
              <Button variant="subtle" size="compact-sm" onClick={() => setFilter(NO_PICKER_FILTER)}>
                Clear filters
              </Button>
            )}
          </Group>
          {note && (
            <Text size="sm" c="dimmed">
              {note}
            </Text>
          )}
        </Stack>
        {shown.length === 0 ? (
          <Text size="sm">No goods match. Try other words or clear the filters.</Text>
        ) : (
          <Stack gap="sm" role="list" aria-label="Goods">
            {shown.map((good) => (
              <div role="listitem" key={good.goodId}>
                {renderRow(good, <RowLabel good={good} wide={wide} categoryName={categoryName.get(good.categoryId) ?? ''} />)}
              </div>
            ))}
          </Stack>
        )}
        {footer}
      </Stack>
    </Drawer>
  );
}

/** Name and price; wider screens add a small photo. */
function RowLabel({ good, wide, categoryName }: { good: PickerGood; wide: boolean; categoryName: string }) {
  return (
    <Group gap="sm" wrap="nowrap">
      {wide && (
        <Box className={classes.thumb}>
          {good.imageUrl ? (
            <DrivePhoto src={photoAtWidth(good.imageUrl, PHOTO_WIDTH.thumb)} alt="" loading="lazy" fit="cover" className={classes.thumbFill} />
          ) : (
            <GoodPhotoStandIn kind={goodIconKind(categoryName, good.name, good.isBox)} iconSize={22} className={classes.thumbFill} />
          )}
        </Box>
      )}
      <Box miw={0}>
        <Text fw={600} className={classes.name}>
          {good.name}
        </Text>
        <Text size="sm" c="dimmed">
          {good.added ? 'Added' : good.detail}
        </Text>
      </Box>
    </Group>
  );
}
