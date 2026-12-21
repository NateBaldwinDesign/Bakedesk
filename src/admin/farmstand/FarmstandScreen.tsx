/** The Farmstand tab (FS-02): what's on the stand, when it closes itself, and the one-tap Open / Close. */
import { useState } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Group,
  NativeSelect,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { IconArrowDown, IconArrowUp, IconTrash } from '@tabler/icons-react';
import { friendlyError } from '../../api/client';
import { BakeryLoader } from '../../components/BakeryLoader';
import { DrivePhoto } from '../../components/DrivePhoto';
import { EditPage } from '../../components/EditPage';
import { formatCents } from '../../components/formatMoney';
import { showInstantSaved } from '../../components/savedToast';
import type { SettingsData } from '../../logic/contracts';
import {
  canFarmstand,
  CLOSE_TIME_CHOICES,
  FARMSTAND_ITEMS_MAX,
  FARMSTAND_LOCATION_MAX,
  NOTICE_REASON_LABEL,
  noticeClosedText,
  type FarmstandStatus,
} from '../../logic/farmstand';
import type { GoodRecord, GoodsData } from '../../logic/goodsContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useGoods } from '../goods/goodsApi';
import { AddGoodsPicker } from '../goods/GoodsPicker';
import { pickerGoods } from '../goods/pickerFilter';
import { ShopFarmstandPhoto } from '../settings/ShopHero';
import { useInstantSettings, useShopSettings } from '../settings/settingsApi';
import { useAdminContext } from '../shell/AdminShell';
import { useFarmstandNotice, useFarmstandOpen } from './farmstandApi';
import { NoticeSheet } from './NoticeSheet';
import { FarmstandNoticeIcon } from '../../components/FarmstandNoticeIcon';
import {
  farmstandFormProblem,
  farmstandFormValues,
  farmstandSettings,
  moveRow,
  type FarmstandFormValues,
} from './farmstandForm';

const wrap = { overflowWrap: 'anywhere' } as const;

const STATUS_CHOICES: { value: FarmstandStatus; label: string }[] = [
  { value: 'available', label: 'Available' },
  { value: 'sold_out', label: 'Sold out' },
  { value: 'coming_soon', label: 'Coming soon' },
];

/** Open or closed right now, with the big button that changes it. Saves at once, apart from the form. */
function OpenCard({ shopId }: { shopId: string }) {
  const stand = useFarmstandOpen(shopId);
  const closure = useFarmstandNotice(shopId);
  const [sheetOpen, setSheetOpen] = useState(false);
  const { notice } = closure;
  return (
    <Card component="section" aria-label="Open or closed">
      <Stack gap="md">
        <Stack gap={4}>
          <Group gap="xs">
            <Badge color={stand.open ? STATUS_COLOR.success : 'neutral'} variant="light" size="lg">
              {stand.open ? 'Open' : 'Closed'}
            </Badge>
            {stand.open && stand.closesAt && <Text fw={600}>Until {stand.closesAt}</Text>}
          </Group>
          <Text size="sm" c="dimmed">
            {!stand.shown
              ? 'Your farmstand is hidden on your storefront. Turn on Show on storefront below so customers can see it.'
              : stand.open
                ? 'Your storefront says the farmstand is open. It closes itself at the time shown.'
                : notice
                  ? 'Your storefront says why the farmstand is closed. The notice ends by itself after its last day.'
                  : 'Your storefront says the farmstand is closed.'}
          </Text>
        </Stack>
        {notice && (
          <Group gap="sm" wrap="nowrap" align="flex-start" aria-label="Closed notice" role="group">
            <FarmstandNoticeIcon icon={notice.icon} />
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Text fw={600} style={wrap}>
                {noticeClosedText(notice.until, new Date(), closure.timezone)}
                {notice.reason === 'other' ? '' : `: ${NOTICE_REASON_LABEL[notice.reason]}`}
              </Text>
              {notice.message && <Text style={wrap}>{notice.message}</Text>}
            </Stack>
          </Group>
        )}
        <Group gap="sm">
          <Button
            variant={stand.open ? 'default' : 'filled'}
            onClick={() => stand.setOpen(!stand.open)}
            disabled={!stand.ready}
          >
            {stand.open ? 'Close the farmstand' : 'Open the farmstand'}
          </Button>
          {notice ? (
            <>
              <Button variant="light" size="compact-sm" mih={44} onClick={() => setSheetOpen(true)}>
                Extend or change
              </Button>
              <Button variant="subtle" size="compact-sm" mih={44} onClick={closure.endNotice}>
                End notice
              </Button>
            </>
          ) : (
            <Button variant="light" size="compact-sm" mih={44} onClick={() => setSheetOpen(true)} disabled={!stand.ready}>
              Close for weather or an event
            </Button>
          )}
        </Group>
      </Stack>
      <NoticeSheet
        opened={sheetOpen}
        notice={notice}
        today={closure.today}
        through={closure.through}
        onSave={(input) => {
          closure.setNotice(input);
          setSheetOpen(false);
        }}
        onClose={() => setSheetOpen(false)}
      />
    </Card>
  );
}

function ItemRow({
  form,
  good,
  index,
  count,
}: {
  form: UseFormReturnType<FarmstandFormValues>;
  good: GoodRecord | undefined;
  index: number;
  count: number;
}) {
  const name = good?.name ?? 'A good that was removed';
  const item = form.values.items[index]!;
  const move = (by: -1 | 1) => form.setFieldValue('items', moveRow(form.values.items, index, by));
  return (
    <Card>
      <Stack gap="sm">
        <Group justify="space-between" wrap="nowrap" align="flex-start">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            {good?.imageUrl && <DrivePhoto src={good.imageUrl} alt="" w={48} h={48} radius="sm" fit="cover" />}
            <Stack gap={0} style={{ minWidth: 0 }}>
              <Text fw={600} style={wrap}>
                {name}
              </Text>
              {good?.price != null && (
                <Text size="sm" c="dimmed">
                  {formatCents(good.price)}
                  {good.unitLabel ? ` / ${good.unitLabel}` : ''}
                </Text>
              )}
            </Stack>
          </Group>
          <Group gap={0} wrap="nowrap">
            <ActionIcon variant="subtle" size={44} aria-label={`Move ${name} up`} disabled={index === 0} onClick={() => move(-1)}>
              <IconArrowUp aria-hidden size={20} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              size={44}
              aria-label={`Move ${name} down`}
              disabled={index === count - 1}
              onClick={() => move(1)}
            >
              <IconArrowDown aria-hidden size={20} />
            </ActionIcon>
            <ActionIcon
              variant="subtle"
              size={44}
              aria-label={`Take ${name} off the farmstand`}
              onClick={() => form.removeListItem('items', index)}
            >
              <IconTrash aria-hidden size={20} />
            </ActionIcon>
          </Group>
        </Group>
        <Stack gap={4}>
          <Text size="sm" fw={500} id={`farmstand-status-${item.goodId}`}>
            Status
          </Text>
          <SegmentedControl
            fullWidth
            aria-labelledby={`farmstand-status-${item.goodId}`}
            data={STATUS_CHOICES}
            {...form.getInputProps(`items.${index}.status`)}
          />
        </Stack>
        <TextInput
          label="How many"
          description="Optional. Shows “6 left” to customers. 0 shows Sold out."
          inputMode="numeric"
          maw={200}
          {...form.getInputProps(`items.${index}.qty`)}
        />
      </Stack>
    </Card>
  );
}

function FarmstandForm({ shopId, data, catalog }: { shopId: string; data: SettingsData; catalog: GoodsData }) {
  const { goods } = catalog;
  const form = useForm<FarmstandFormValues>({ initialValues: farmstandFormValues(data.settings, goods) });
  const [problem, setProblem] = useState<string | null>(null);
  const saveSettings = useInstantSettings(shopId);
  const byId = new Map(goods.map((good) => [good.goodId, good]));
  const names = new Map(goods.map((good) => [good.goodId, good.name]));
  const listed = new Set(form.values.items.map((item) => item.goodId));
  const closeChoices = CLOSE_TIME_CHOICES.some((choice) => choice.value === form.values.closeTime)
    ? CLOSE_TIME_CHOICES
    : [{ value: form.values.closeTime, label: form.values.closeTime }, ...CLOSE_TIME_CHOICES];

  const submit = () => {
    const found = farmstandFormProblem(form.values, names);
    setProblem(found);
    if (found) return;
    void saveSettings(farmstandSettings(form.values), 'Save the farmstand');
    form.resetDirty();
    showInstantSaved('Farmstand saved');
  };

  return (
    <EditPage
      back={null}
      title="Farmstand"
      description="What’s out on your farmstand. Customers buy these in person, first come, first served."
      save={{
        label: 'Save farmstand',
        onSubmit: (event) => {
          event.preventDefault();
          submit();
        },
        dirty: form.isDirty(),
        saving: false,
      }}
      feedback={problem && <Alert color={STATUS_COLOR.error}>{problem}</Alert>}
    >
      <Stack gap="section">
        <OpenCard shopId={shopId} />
        <Stack gap="lg">
          <Switch
            label="Show on storefront"
            description="Off hides the Farmstand section and the farmstand banner on your storefront."
            {...form.getInputProps('showOnStorefront', { type: 'checkbox' })}
          />
          <NativeSelect
            label="Usual closing time"
            description="When you open the farmstand, it closes itself at this time. No one gets reminders."
            data={closeChoices}
            {...form.getInputProps('closeTime')}
          />
          <TextInput
            label="Where to find us"
            description="Optional. Shown with your farmstand, like “Red stand at the end of our driveway”."
            maxLength={FARMSTAND_LOCATION_MAX}
            {...form.getInputProps('location')}
          />
          <ShopFarmstandPhoto shopId={shopId} data={data} />
        </Stack>
        <Stack gap="sm" component="section" aria-labelledby="farmstand-items">
          <Title order={2} size="h4" id="farmstand-items">
            On the farmstand
          </Title>
          <Text size="sm" c="dimmed">
            Customers see these in this order, marked Buy in person only. Change a good’s photo, name or price on the Goods tab.
          </Text>
          {form.values.items.length === 0 && <Text>Nothing on the farmstand yet. Add the goods you’re putting out.</Text>}
          {form.values.items.map((item, index) => (
            <ItemRow key={item.goodId} form={form} good={byId.get(item.goodId)} index={index} count={form.values.items.length} />
          ))}
          <AddGoodsPicker
            label="Add goods"
            title="Add goods to the farmstand"
            description={`Active goods with a set price can be on the farmstand, up to ${FARMSTAND_ITEMS_MAX}.`}
            goods={pickerGoods(goods.filter(canFarmstand), [...listed], formatCents)}
            categories={catalog.categories}
            tags={catalog.tags}
            room={FARMSTAND_ITEMS_MAX - form.values.items.length}
            roomNote={`The farmstand holds up to ${FARMSTAND_ITEMS_MAX} goods.`}
            onAdd={(goodIds) => goodIds.forEach((goodId) => form.insertListItem('items', { goodId, status: 'available', qty: '' }))}
          />
        </Stack>
      </Stack>
    </EditPage>
  );
}

export function FarmstandScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);
  const goods = useGoods(shopId);
  if (settings.data && goods.data) return <FarmstandForm shopId={shopId} data={settings.data} catalog={goods.data} />;
  const failed = settings.error ?? goods.error;
  return (
    <EditPage back={null} title="Farmstand">
      {failed ? (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load the farmstand">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{friendlyError(failed)}</Text>
            <Button variant="light" onClick={() => void Promise.all([settings.refetch(), goods.refetch()])}>
              Try again
            </Button>
          </Stack>
        </Alert>
      ) : (
        <BakeryLoader name="Loading the farmstand" />
      )}
    </EditPage>
  );
}
