import { lazy, Suspense, useState } from 'react';
import { ActionIcon, Button, CloseButton, Group, InputBase, Stack, Text, TextInput, useMantineTheme } from '@mantine/core';
import { useMediaQuery } from '@mantine/hooks';
import { IconChevronDown, IconFilter, IconSearch } from '@tabler/icons-react';
import type { GoodsFilterOptions, MenuFilter } from '../storefront/menu';
import classes from './GoodsSearchFilters.module.css';

// The category menu loads on first use so the storefront stays small.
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
  const [initialFocus, setInitialFocus] = useState(false);
  const selected = value.categoryId === undefined ? 0 : 1;
  const searching = (value.query ?? '').trim() !== '';
  const filtering = selected > 0 || searching;
  const hasOptions = options.categories.length > 0;
  const clear = () => onChange({ query: '' });
  const pickerProps = { value, onChange, options };
  const activate = () => {
    setInitialFocus(true);
    setActivated(true);
  };
  const chosen = options.categories.find((option) => option.value === value.categoryId);
  // Looks like the category menu until it loads.
  const idlePickers = hasOptions ? (
    <InputBase
      component="button"
      type="button"
      label="Category"
      aria-label="Category"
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
      <Text component="span" c={chosen ? undefined : 'dimmed'} truncate>
        {chosen ? chosen.label : 'All categories'}
      </Text>
    </InputBase>
  ) : null;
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
          placeholder="Name, flavor or tag"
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
