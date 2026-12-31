/**
 * Delivery in the checkout (DELIVERY-01): the address check, and the final screen's address, fee and notes. The check
 * only guides the customer; the shop script looks the address up again when the order is sent.
 */
import { useState } from 'react';
import { Alert, Anchor, Button, Checkbox, Group, List, SimpleGrid, Stack, Text, TextInput, Title } from '@mantine/core';
import { useMutation } from '@tanstack/react-query';
import { callShop } from '../api/client';
import { formatCents } from '../components/formatMoney';
import { addressLine, addressProblem, DELIVERY_ACCEPT_LABEL, type AddressParts } from '../logic/delivery';
import { deliveryCheckDataSchema, type DeliveryResult } from '../logic/deliveryContracts';
import { pickupTimeText } from '../logic/pickupTimes';
import type { StorefrontData } from '../logic/storefrontContracts';
import { STATUS_COLOR } from '../theme/shopTheme';
import { addressReady, type CheckoutDelivery, type RequestValues } from './requestForm';
import classes from './Storefront.module.css';
import { readTestCode } from './testMode';

export const feeText = (fee: number) => (fee > 0 ? `Delivery is ${formatCents(fee)}.` : 'Delivery is free.');

interface AddressProps {
  shopId: string;
  dropId: string;
  shop: StorefrontData['shop'];
  offer: CheckoutDelivery;
  values: RequestValues;
  onChange: (changes: Partial<RequestValues>) => void;
}

const FIELDS: { key: keyof AddressParts; label: string; autoComplete: string; maxLength: number }[] = [
  { key: 'street', label: 'Street address', autoComplete: 'address-line1', maxLength: 110 },
  { key: 'city', label: 'City', autoComplete: 'address-level2', maxLength: 60 },
  { key: 'state', label: 'State', autoComplete: 'address-level1', maxLength: 2 },
  { key: 'zip', label: 'ZIP code', autoComplete: 'postal-code', maxLength: 10 },
];

function ContactShop({ shop }: { shop: StorefrontData['shop'] }) {
  const href = shop.contactEmail ? `mailto:${shop.contactEmail}` : shop.contactPhone ? `tel:${shop.contactPhone}` : '';
  return href === '' ? null : (
    <>
      {' '}
      You can also <Anchor href={href}>message the shop</Anchor>.
    </>
  );
}

/** The address fields and "Check my address". Changing anything after a check asks for a new one. */
export function DeliveryAddress({ shopId, dropId, shop, offer, values, onChange }: AddressProps) {
  const parts = values.addressParts;
  const line = addressLine(parts);
  const [errors, setErrors] = useState<Partial<Record<keyof AddressParts, string>>>({});
  const check = useMutation({
    mutationFn: async (address: string): Promise<DeliveryResult> =>
      (
        await callShop(shopId, 'delivery.check', {
          schema: deliveryCheckDataSchema,
          payload: { address, dropId, website: values.website, testCode: readTestCode() ?? undefined },
        })
      ).data.result,
    onSuccess: (result, address) => {
      if (result === 'inside') onChange({ address, outsideAddress: '' });
      if (result === 'outside') onChange({ address: '', outsideAddress: address });
    },
  });
  const ready = addressReady(values);
  // An answer about an address that has since changed doesn't count.
  const latest = check.variables === line ? (check.isError ? 'unavailable' : check.data) : undefined;
  const result = ready ? 'inside' : values.outsideAddress === line ? 'outside' : latest;

  const start = () => {
    const found = addressProblem(parts);
    setErrors(found);
    if (Object.keys(found).length === 0) check.mutate(line);
  };
  const field = ({ key, label, autoComplete, maxLength }: (typeof FIELDS)[number]) => (
    <TextInput
      key={key}
      label={label}
      required
      autoComplete={autoComplete}
      maxLength={maxLength}
      inputMode={key === 'zip' ? 'numeric' : undefined}
      autoCapitalize={key === 'state' ? 'characters' : undefined}
      value={parts[key]}
      error={errors[key]}
      onChange={(event) => {
        setErrors((current) => ({ ...current, [key]: undefined }));
        onChange({ addressParts: { ...parts, [key]: event.currentTarget.value } });
      }}
    />
  );

  return (
    <Stack gap="md">
      {FIELDS.slice(0, 2).map(field)}
      <SimpleGrid cols={2}>{FIELDS.slice(2).map(field)}</SimpleGrid>
      <Stack gap="xs">
        {!ready && (
          <Button variant="light" onClick={start} loading={check.isPending} w="fit-content">
            Check my address
          </Button>
        )}
        <Text size="sm" c="dimmed">
          We only use the US Census Bureau’s address lookup to check the delivery area. We never send them your name or contact details.
        </Text>
      </Stack>
      {result === 'inside' && (
        <Alert color={STATUS_COLOR.success} title="Good news, we deliver to you!" role="status">
          {feeText(offer.fee)}
        </Alert>
      )}
      {result === 'outside' && (
        <Alert color={STATUS_COLOR.warning} title="We’re sorry, we don’t deliver there yet." role="status">
          Pickup is still available. You can also try a different address.
        </Alert>
      )}
      {result === 'full' && (
        <Alert color={STATUS_COLOR.warning} title="Delivery just filled up." role="status">
          Pickup is still available.
        </Alert>
      )}
      {result === 'notFound' && (
        <Alert color={STATUS_COLOR.warning} title="We couldn’t find that address." role="status">
          Please check it for typos, or choose pickup.
          <ContactShop shop={shop} />
        </Alert>
      )}
      {result === 'unavailable' && !check.isPending && (
        <Alert color={STATUS_COLOR.warning} title="We can’t check addresses right now." role="status">
          Please try again, or choose pickup.
        </Alert>
      )}
    </Stack>
  );
}

/** The final screen's delivery details. The customer can fix the address or switch to pickup without starting over. */
export function DeliveryReview({ notes, onPickup, ...address }: AddressProps & { notes: readonly string[]; onPickup: () => void }) {
  const { offer, values, onChange } = address;
  const [editing, setEditing] = useState(false);
  const time = pickupTimeText({ pickupFrom: offer.from, pickupUntil: offer.until });
  const open = editing || !addressReady(values);
  return (
    <Stack gap="md">
      {open ? (
        <DeliveryAddress {...address} />
      ) : (
        <Text className={classes.wrap}>Delivery to {values.address}</Text>
      )}
      {time && <Text>Estimated delivery time: {time}</Text>}
      <Group gap="xs">
        {!open && (
          <Button size="compact-sm" variant="default" onClick={() => setEditing(true)}>
            Change address
          </Button>
        )}
        {editing && addressReady(values) && (
          <Button size="compact-sm" variant="default" onClick={() => setEditing(false)}>
            Use this address
          </Button>
        )}
        <Button size="compact-sm" variant="subtle" onClick={onPickup}>
          Switch to pickup
        </Button>
      </Group>
      {notes.length > 0 && (
        <Stack gap="xs">
          <Title order={2} size="h4">Good to know about delivery</Title>
          <List size="sm" spacing="xs">
            {notes.map((note) => (
              <List.Item key={note} className={classes.wrap}>{note}</List.Item>
            ))}
          </List>
          <Checkbox
            label={DELIVERY_ACCEPT_LABEL}
            checked={values.deliveryNotesAccepted}
            onChange={(event) => onChange({ deliveryNotesAccepted: event.currentTarget.checked })}
          />
        </Stack>
      )}
    </Stack>
  );
}
