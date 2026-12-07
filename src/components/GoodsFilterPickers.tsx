import { useEffect, useRef, type ReactNode } from 'react';
import { Button, MultiSelect, Popover, Stack } from '@mantine/core';
import type { GoodsPickerProps } from './GoodsSearchFilters';
import classes from './GoodsSearchFilters.module.css';

export function InlinePickers({
  value,
  onChange,
  options,
  initialFocus = null,
  mobile = false,
}: GoodsPickerProps & { initialFocus?: 'categories' | 'tags' | null; mobile?: boolean }) {
  const categoriesRef = useRef<HTMLInputElement>(null);
  const tagsRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (initialFocus === 'categories') categoriesRef.current?.focus();
    if (initialFocus === 'tags') tagsRef.current?.focus();
  }, [initialFocus]);
  return (
    <>
      {options.categories.length > 0 && (
        <MultiSelect
          ref={categoriesRef}
          defaultDropdownOpened={initialFocus === 'categories'}
          label="Categories"
          placeholder="All categories"
          data={options.categories}
          value={[...value.categoryIds]}
          onChange={(categoryIds) => onChange({ ...value, categoryIds })}
          clearable
          clearButtonProps={{ 'aria-label': 'Clear categories', 'aria-hidden': false, tabIndex: 0 }}
          comboboxProps={{ withinPortal: !mobile }}
          className={classes.picker}
        />
      )}
      {options.tags.length > 0 && (
        <MultiSelect
          ref={tagsRef}
          defaultDropdownOpened={initialFocus === 'tags'}
          label="Tags"
          placeholder="All tags"
          data={options.tags}
          value={[...value.tagIds]}
          onChange={(tagIds) => onChange({ ...value, tagIds })}
          clearable
          clearButtonProps={{ 'aria-label': 'Clear tags', 'aria-hidden': false, tabIndex: 0 }}
          comboboxProps={{ withinPortal: !mobile }}
          className={classes.picker}
        />
      )}
    </>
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
