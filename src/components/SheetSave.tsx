import { Button } from '@mantine/core';
import classes from './SheetSave.module.css';

/**
 * The Save button of a form inside a sheet (D-080). It stays pinned to the sheet's bottom edge while
 * the sheet scrolls, so it never hides below the fold. Pages use `EditPage` instead.
 */
export function SheetSave({ label, saving, disabled = false }: { label: string; saving: boolean; disabled?: boolean }) {
  return (
    <div className={classes.footer}>
      <Button type="submit" fullWidth loading={saving} disabled={disabled}>
        {label}
      </Button>
    </div>
  );
}
