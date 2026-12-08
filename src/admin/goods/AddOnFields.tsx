/** The add-on editor's sale settings, and the Add-on options a good or box offers (ADDON-01, D-192). */
import type { ReactNode } from 'react';
import { Anchor, Badge, Button, Group, MultiSelect, NativeSelect, NumberInput, Stack, Switch, Text } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { Link } from 'react-router';
import { formatCents } from '../../components/formatMoney';
import { GOOD_STATUSES, MAX_ADDON_OPTIONS, type GoodRecord, type GoodStatus } from '../../logic/goodsContracts';
import { adminPaths } from '../../logic/siteLinks';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { addOnPriceText, offeredOn, type GoodFormValues } from './goodForm';
import { GoodSection as Section } from './GoodSection';
import { goodsStatusPath } from './goodsViewParam';
import classes from './GoodEditor.module.css';

type Form = UseFormReturnType<GoodFormValues>;
const wrap = { overflowWrap: 'anywhere' } as const;

const STATUS_NOTE: Record<Exclude<GoodStatus, 'Active'>, { label: string; color: string }> = {
  Hidden: { label: 'Hidden', color: STATUS_COLOR.warning },
  Archived: { label: 'Archived', color: 'neutral' },
};

function StatusNote({ status }: { status: GoodStatus }) {
  if (status === 'Active') return null;
  const note = STATUS_NOTE[status];
  return (
    <Badge variant="outline" color={note.color} style={{ flexShrink: 0 }}>
      {note.label}
    </Badge>
  );
}

/** An add-on has no Recipe or dates: just its status, price, stock and the goods that offer it. */
export function AddOnSaleTab({ form, goods, addOnId, stock }: { form: Form; goods: readonly GoodRecord[]; addOnId: string | undefined; stock: ReactNode }) {
  const offering = addOnId ? offeredOn(goods, addOnId) : [];
  return (
    <div className={classes.sections}>
      <Section title="Selling">
        <NativeSelect
          label="Status"
          description="Add-ons are only offered on the goods you add them to. Hidden add-ons stay on those goods, but customers can’t pick them."
          data={[...GOOD_STATUSES]}
          {...form.getInputProps('status')}
        />
      </Section>
      <Section title="Price">
        <Switch
          label="Always included (free gift)"
          description="Customers get one free with every one they order and can’t take it off. It shows as a free gift."
          {...form.getInputProps('alwaysIncluded', { type: 'checkbox' })}
        />
        {!form.values.alwaysIncluded && (
          <div className={classes.pair}>
            <NumberInput
              label="Price"
              description="Charged for each one of the good it’s added to. Use 0 if it’s free."
              prefix="$"
              decimalScale={2}
              min={0}
              allowNegative={false}
              required
              {...form.getInputProps('price')}
            />
          </div>
        )}
      </Section>
      {stock}
      <Section title="Offered on">
        {offering.length === 0 ? (
          <Text size="sm" c="dimmed">
            Not on any good yet. Open a good or box and add it under Add-on options.
          </Text>
        ) : (
          <Stack gap="xs" component="ul" m={0} p={0} style={{ listStyle: 'none' }}>
            {offering.map((good) => (
              <Group key={good.goodId} component="li" gap="xs" wrap="nowrap">
                <Anchor component={Link} to={adminPaths.good(good.goodId)} style={wrap}>
                  {good.name}
                </Anchor>
                <StatusNote status={good.status} />
              </Group>
            ))}
          </Stack>
        )}
      </Section>
    </div>
  );
}

/** On a good or box: which add-ons customers can tick, in the order they're listed (saved with Save). */
export function AddOnOptionsSection({ form, goods }: { form: Form; goods: readonly GoodRecord[] }) {
  const chosen = form.values.addOnIds;
  const addOns = goods.filter((good) => good.kind === 'addon');
  const byId = new Map(addOns.map((addOn) => [addOn.goodId, addOn]));
  // Archived add-ons can't be picked again, but one already chosen stays listed so it can be taken off.
  const choices = addOns.filter((addOn) => addOn.status !== 'Archived' || chosen.includes(addOn.goodId));
  return (
    <Section title="Add-on options">
      {addOns.length === 0 ? (
        <Stack gap="xs" align="flex-start">
          <Text size="sm" c="dimmed">
            No add-ons yet. Make one on the Add-ons tab, like a gift box or a card, then offer it here.
          </Text>
          <Button component={Link} to={goodsStatusPath('all', 'addons')} variant="default" size="compact-sm">
            Go to Add-ons
          </Button>
        </Stack>
      ) : (
        <>
          <MultiSelect
            label="Choose add-ons"
            description={`Customers can tick these when they order this. Each is charged for every one they order. Up to ${MAX_ADDON_OPTIONS}.`}
            placeholder={chosen.length === 0 ? 'Pick add-ons' : undefined}
            searchable
            clearable
            maxValues={MAX_ADDON_OPTIONS}
            nothingFoundMessage="No add-on with that name"
            data={choices.map((addOn) => ({ value: addOn.goodId, label: addOn.name, disabled: addOn.status === 'Archived' }))}
            value={chosen.filter((id) => byId.has(id))}
            onChange={(ids) => form.setFieldValue('addOnIds', ids)}
          />
          {chosen.some((id) => byId.has(id)) && (
            <Stack gap="xs" component="ol" m={0} p={0} aria-label="Add-ons offered, in order" style={{ listStyle: 'none' }}>
              {chosen.flatMap((id) => {
                const addOn = byId.get(id);
                if (!addOn) return [];
                return [
                  <Group key={id} component="li" gap="xs" wrap="nowrap" justify="space-between">
                    <Group gap="xs" wrap="nowrap">
                      <Text size="sm" fw={600} style={wrap}>
                        + {addOn.name}
                      </Text>
                      <StatusNote status={addOn.status} />
                    </Group>
                    <Text size="sm" style={{ flexShrink: 0 }}>
                      {addOnPriceText(addOn.price, formatCents, addOn.alwaysIncluded)}
                    </Text>
                  </Group>,
                ];
              })}
            </Stack>
          )}
        </>
      )}
    </Section>
  );
}
