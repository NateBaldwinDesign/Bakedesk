/** The one-tap Open / Closed control in the admin's top bar (FS-02). Its own chunk, to keep the admin's first load small. */
import { Button, Switch } from '@mantine/core';
import { IconBuildingStore } from '@tabler/icons-react';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useFarmstandOpen } from './farmstandApi';
import classes from './FarmstandSwitch.module.css';

/** A pill on phones and a labelled switch on wider screens; nothing while Settings load or when the farmstand is turned off. */
export function FarmstandSwitch({ shopId, wide }: { shopId: string; wide: boolean }) {
  const { ready, open, closesAt, shown, setOpen } = useFarmstandOpen(shopId);
  if (!ready || !shown) return null;

  if (wide) {
    return (
      <Switch
        label="Farmstand open"
        description={closesAt ? `Until ${closesAt}` : undefined}
        checked={open}
        onChange={(event) => setOpen(event.currentTarget.checked)}
        color={STATUS_COLOR.success}
        labelPosition="left"
        classNames={{ root: classes.switch, body: classes.switchBody }}
        styles={{ label: { minHeight: 'fit-content' } }}
      />
    );
  }

  return (
    <Button
      variant={open ? 'light' : 'default'}
      color={open ? STATUS_COLOR.success : undefined}
      size="compact-md"
      radius="xl"
      mih={44}
      className={classes.pill}
      leftSection={<IconBuildingStore aria-hidden size={18} stroke={1.75} />}
      aria-label={
        open ? `Farmstand is open${closesAt ? ` until ${closesAt}` : ''}. Tap to close it.` : 'Farmstand is closed. Tap to open it.'
      }
      onClick={() => setOpen(!open)}
    >
      {open ? 'Open' : 'Closed'}
    </Button>
  );
}
