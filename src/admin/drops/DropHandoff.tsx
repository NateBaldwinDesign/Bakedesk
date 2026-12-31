/** How a drop's orders reach customers (DELIVERY-01): its pickup instructions, and whether, when and for how much it delivers. */
import { Alert, NumberInput, Radio, SimpleGrid, Stack, Text, TextInput, Textarea, Title } from '@mantine/core';
import type { UseFormReturnType } from '@mantine/form';
import { DELIVERY_LIMITS, DROP_DELIVERY_CHOICES } from '../../logic/delivery';
import { readDeliveryArea } from '../../logic/deliveryArea';
import { PICKUP_INSTRUCTIONS_MAX } from '../../logic/pickupPlace';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useShopSettings } from '../settings/settingsApi';
import type { DropFormValues } from './dropForm';

const wrap = { overflowWrap: 'anywhere' } as const;

export function DropHandoff({ shopId, form }: { shopId: string; form: UseFormReturnType<DropFormValues> }) {
  // Only to show what "the shop's" means; the fields work without it.
  const shop = useShopSettings(shopId).data?.settings;
  const shopText = shop?.pickup_instructions?.trim() ?? '';
  const shopOn = shop?.delivery_on === 'TRUE';
  const { ownPickupInstructions, delivery } = form.values;
  const offered = delivery === 'offer' || (delivery === 'shop' && shopOn);
  const noArea = shop !== undefined && readDeliveryArea(shop.delivery_area_json).areas.length === 0;
  const labels = {
    shop: `Use shop setting${shop ? ` (${shopOn ? 'delivery is on' : 'delivery is off'})` : ''}`,
    offer: 'Offer delivery',
    none: 'Don’t offer delivery',
  };

  return (
    <>
      <Stack gap="sm">
        <Title order={2} size="h4">
          Pickup instructions
        </Title>
        <Radio.Group
          aria-label="Pickup instructions"
          description="Private. Only customers who have paid in full for pickup see them."
          value={ownPickupInstructions ? 'own' : 'shop'}
          onChange={(value) => form.setFieldValue('ownPickupInstructions', value === 'own')}
        >
          <Stack gap="xs" mb="xs">
            <Radio value="shop" label="Use shop instructions" />
            <Radio value="own" label="Write my own for this drop" />
          </Stack>
        </Radio.Group>
        {ownPickupInstructions ? (
          <Textarea
            label="Instructions for this drop"
            description="Leave it blank for no instructions."
            autosize
            minRows={2}
            maxLength={PICKUP_INSTRUCTIONS_MAX}
            {...form.getInputProps('pickupInstructions')}
          />
        ) : (
          shop && (
            <Text size="sm" c="dimmed" style={wrap}>
              {shopText ? `Your shop instructions: ${shopText}` : 'You haven’t written shop instructions yet. Add them in Settings, Pickup and delivery.'}
            </Text>
          )
        )}
      </Stack>

      <Stack gap="sm">
        <Title order={2} size="h4">
          Delivery
        </Title>
        <Radio.Group aria-label="Delivery" {...form.getInputProps('delivery')}>
          <Stack gap="xs">
            {DROP_DELIVERY_CHOICES.map((choice) => (
              <Radio key={choice} value={choice} label={labels[choice]} />
            ))}
          </Stack>
        </Radio.Group>
        {offered && noArea && (
          <Alert color={STATUS_COLOR.warning}>Customers aren’t offered delivery until you draw your delivery area in Settings, Pickup and delivery.</Alert>
        )}
        {offered && (
          <>
            <SimpleGrid cols={{ base: 1, sm: 2 }}>
              <NumberInput
                label="Delivery fee"
                description="Leave it blank to use the shop’s fee. 0 means free delivery."
                placeholder={shop?.delivery_fee || undefined}
                prefix="$"
                min={0}
                max={DELIVERY_LIMITS.fee / 100}
                decimalScale={2}
                {...form.getInputProps('deliveryFee')}
              />
              <NumberInput
                label="Delivery limit"
                description="The most deliveries for this drop. Leave it blank to use the shop’s limit."
                placeholder={shop?.delivery_limit || undefined}
                min={1}
                max={DELIVERY_LIMITS.perDay}
                allowDecimal={false}
                {...form.getInputProps('deliveryLimit')}
              />
              <TextInput label="Delivery from" type="time" {...form.getInputProps('deliveryFrom')} />
              <TextInput label="Delivery until" type="time" {...form.getInputProps('deliveryUntil')} />
            </SimpleGrid>
            <Text size="sm" c="dimmed">
              Delivery times are optional. For one set time, fill in only “Delivery from”.
            </Text>
          </>
        )}
      </Stack>
    </>
  );
}
