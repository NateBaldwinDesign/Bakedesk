import { useEffect, useRef, type ReactNode } from 'react';
import { Button, Popover, Select, Stack } from '@mantine/core';
import type { GoodsPickerProps } from './GoodsSearchFilters';
import classes from './GoodsSearchFilters.module.css';

/** Mantine's Select can't hold a blank value, so goods with no category use this stand-in. */
const NO_CATEGORY = '~no-category';

export function InlinePickers({
  value,
  onChange,
  options,
  initialFocus = false,
  mobile = false,
}: GoodsPickerProps & { initialFocus?: boolean; mobile?: boolean }) {
  const categoryRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (initialFocus) categoryRef.current?.focus();
  }, [initialFocus]);
  if (options.categories.length === 0) return null;
  return (
    <Select
      ref={categoryRef}
      defaultDropdownOpened={initialFocus}
      label="Category"
      placeholder="All categories"
      data={options.categories.map((option) => ({ ...option, value: option.value || NO_CATEGORY }))}
      value={value.categoryId === undefined ? null : value.categoryId || NO_CATEGORY}
      onChange={(picked) =>
        onChange(picked === null ? { query: value.query } : { query: value.query, categoryId: picked === NO_CATEGORY ? '' : picked })
      }
      allowDeselect
      clearable
      clearButtonProps={{ 'aria-label': 'Clear category', 'aria-hidden': false, tabIndex: 0 }}
      comboboxProps={{ withinPortal: !mobile }}
      className={classes.picker}
    />
  );
}

export function MobilePickers({
  opened,
  onOpenedChange,
  children,
  clear,
  ...props
}: GoodsPickerProps & {
  opened: boolean;
  onOpenedChange: (opened: boolean) => void;
  children: ReactNode;
  clear?: () => void;
}) {
  const targetRef = useRef<HTMLButtonElement>(null);
  return (
    <Popover
      opened={opened}
      onChange={onOpenedChange}
      position="bottom-end"
      width="min(22rem, calc(100vw - var(--mantine-spacing-md) * 2))"
      trapFocus
      onClose={() => targetRef.current?.focus()}
      withinPortal
    >
      <Popover.Target ref={targetRef}>{children}</Popover.Target>
      <Popover.Dropdown className={classes.popover}>
        <Stack gap="sm">
          <InlinePickers {...props} mobile />
          {clear && <Button variant="subtle" onClick={clear}>Clear filters</Button>}
          <Button variant="default" onClick={() => onOpenedChange(false)}>Done</Button>
        </Stack>
      </Popover.Dropdown>
    </Popover>
  );
}
