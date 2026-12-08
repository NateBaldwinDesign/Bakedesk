import { Button, CloseButton, Group, NativeSelect, Stack, Text, TextInput } from '@mantine/core';
import { IconSearch } from '@tabler/icons-react';
import type { GoodsFilterOptions, MenuFilter } from '../storefront/menu';
import classes from './GoodsSearchFilters.module.css';

const NO_CATEGORY = '~no-category';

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
  const searching = (value.query ?? '').trim() !== '';
  const filtering = value.categoryId !== undefined || searching;
  const clear = () => onChange({ query: '' });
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
        {options.categories.length > 0 && (
          <NativeSelect
            label="Category"
            data={[
              { value: '', label: 'All categories' },
              ...options.categories.map((option) => ({ ...option, value: option.value || NO_CATEGORY })),
            ]}
            value={value.categoryId === undefined ? '' : value.categoryId || NO_CATEGORY}
            onChange={(event) => {
              const picked = event.currentTarget.value;
              onChange(picked === '' ? { query: value.query } : {
                query: value.query, categoryId: picked === NO_CATEGORY ? '' : picked,
              });
            }}
            className={classes.picker}
          />
        )}
      </div>
      <Group gap="sm" justify="space-between" mih={44}>
        <Text size="sm" c="dimmed" role="status">{count === 1 ? '1 good' : `${count} goods`}</Text>
        {filtering && <Button variant="subtle" onClick={clear}>Clear filters</Button>}
      </Group>
      {count === 0 && (
        <Text c="dimmed">
          {searching ? `No goods match “${(value.query ?? '').trim()}”.` : 'No goods match these filters.'}
        </Text>
      )}
    </Stack>
  );
}
