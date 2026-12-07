import { lazy, Suspense, useState } from 'react';
import { ActionIcon, Button, CloseButton, Group, InputBase, Stack, Text, TextInput, useMantineTheme } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconChevronDown, IconFilter, IconSearch } from '@tabler/icons-react';
import type { GoodsFilterOptions, MenuFilter } from '../storefront/menu';
import classes from './GoodsSearchFilters.module.css';

const InlinePickers = lazy(() => import('./GoodsFilterPickers').then((module) => ({ default: module.InlinePickers })));
const MobilePickers = lazy(() => import('./GoodsFilterPickers').then((module) => ({ default: module.MobilePickers })));

export interface GoodsPickerProps {
  value: MenuFilter;
  onChange: (value: MenuFilter) => void;
  options: GoodsFilterOptions;
}

export function GoodsSearchFilters({
  section,
  value,
  onChange,
  options,
  count,
}: {
  section: string;
  value: MenuFilter;
  onChange: (value: MenuFilter) => void;
  options: GoodsFilterOptions;
  count: number;
}) {
  const theme = useMantineTheme();
  const mobile = useMediaQuery(`(max-width: ${theme.breakpoints.sm})`);
  const [opened, setOpened] = useState(false);
  const [activated, setActivated] = useState(false);
  const [initialFocus, setInitialFocus] = useState<'categories' | 'tags' | null>(null);
  const selected = value.categoryIds.length + value.tagIds.length;
  const searching = (value.query ?? '').trim() !== '';
  const filtering = selected > 0 || searching;
  const hasOptions = options.categories.length > 0 || options.tags.length > 0;
  const clear = () => onChange({ categoryIds: [], tagIds: [], query: '' });
  const pickerProps = { value, onChange, options };
  const idlePickers = (
    <>
      {(['categories', 'tags'] as const).map((kind) => {
        if (options[kind].length === 0) return null;
        const label = kind === 'categories' ? 'Categories' : 'Tags';
        const ids = kind === 'categories' ? value.categoryIds : value.tagIds;
        const activate = () => {
          setInitialFocus(kind);
          setActivated(true);
        };
        return (
          <InputBase
            key={kind}
            component="button"
            type="button"
            label={label}
            aria-label={label}
            role="combobox"
            aria-haspopup="listbox"
            aria-expanded={false}
            aria-busy={activated || undefined}
            loading={activated}
            onClick={activate}
            onKeyDown={(event) => {
              if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                activate();
              }
            }}
            rightSection={<IconChevronDown size={16} aria-hidden="true" />}
            className={classes.picker}
          >
            <Text component="span" c={ids.length ? undefined : 'dimmed'} truncate>
              {ids.length ? options[kind].filter((option) => ids.includes(option.value)).map((option) => option.label).join(', ') : `All ${kind}`}
            </Text>
          </InputBase>
        );
      })}
    </>
  );
  const filterButton = (loading = false) => (
    <ActionIcon
      variant="default"
      size={44}
      loading={loading}
      aria-label={`Filter ${section}${selected ? ` (${selected} selected)` : ''}`}
      onClick={() => {
        setActivated(true);
        setOpened(!opened);
      }}
    >
      <IconFilter size={20} aria-hidden="true" />
      {selected > 0 && <span className={classes.count}>{selected}</span>}
    </ActionIcon>
  );
  return (
    <Stack gap="xs">
      <div className={classes.row}>
        <TextInput
          type="search"
          label={`Search ${section}`}
          placeholder="Name or flavor"
          value={value.query ?? ''}
          onChange={(event) => onChange({ ...value, query: event.currentTarget.value })}
          leftSection={<IconSearch size={18} aria-hidden="true" />}
          rightSection={value.query ? <CloseButton aria-label="Clear search" onClick={() => onChange({ ...value, query: '' })} /> : null}
          className={classes.search}
        />
        {mobile ? hasOptions && (activated ? (
          <Suspense fallback={filterButton(true)}>
            <MobilePickers {...pickerProps} opened={opened} onOpenedChange={setOpened} clear={filtering ? clear : undefined}>
              {filterButton()}
            </MobilePickers>
          </Suspense>
        ) : filterButton()) : activated ? (
          <Suspense fallback={idlePickers}>
            <InlinePickers {...pickerProps} initialFocus={initialFocus} />
          </Suspense>
        ) : idlePickers}
      </div>
      <Group gap="sm" justify="space-between" mih={44}>
        <Text size="sm" c="dimmed" role="status">{count === 1 ? '1 good' : `${count} goods`}</Text>
        {filtering && !(mobile && opened) && <Button variant="subtle" onClick={clear}>Clear filters</Button>}
      </Group>
      {count === 0 && (
        <Text c="dimmed">
          {searching ? `No goods match “${(value.query ?? '').trim()}”.` : 'No goods match these filters.'}
        </Text>
      )}
    </Stack>
  );
}
