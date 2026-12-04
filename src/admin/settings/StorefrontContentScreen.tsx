import { useState, type ReactNode } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  ColorPicker,
  ColorSwatch,
  Drawer,
  Group,
  NumberInput,
  Radio,
  Skeleton,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm, type UseFormReturnType } from '@mantine/form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconExternalLink, IconPlus } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { SettingsData } from '../../logic/contracts';
import type { FaqData, FaqRecord } from '../../logic/setupContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { faqKey, saveFaq, useFaq, type FaqChange } from './faqApi';
import { useInstantSettings, useShopSettings } from './settingsApi';
import { patch, useInstantSave } from '../sync/useInstantSave';
import { scheduleKey } from '../schedule/scheduleApi';
import { SheetSave } from '../../components/SheetSave';
import { ShopHero } from './ShopHero';
import { GallerySection } from './GallerySection';
import { showInstantSaved, showSaved } from '../../components/savedToast';
import { HEADER_LOGOS, HERO_EYEBROW_MAX, HERO_LOCATION_MAX, heroLogoShapeOf, type HeaderLogo } from '../../logic/storefrontContracts';
import { headerLogoMask, isLogoColor } from '../../logic/headerLogo';
import { BakeryLoader } from '../../components/BakeryLoader';
import { HeroIconsPicker } from '../../components/HeroIconsPicker';
import { DEFAULT_HERO_ICONS, heroIconsCell, heroIconsOf, type HeroIcons } from '../../logic/heroIcons';

/** The shop's own message when it explains the problem, otherwise a friendly one. */
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

/** A setting that is on unless the baker turned it off; older Sheets don't have the row yet. */
const notOff = (value: string | undefined) => (value ?? '').trim().toUpperCase() !== 'FALSE';

/** The saved notice period, or the shop default of 3 when the row is missing or unreadable. */
function savedLeadTime(value: string | undefined): number | string {
  const days = Number((value ?? '').trim());
  return (value ?? '').trim() !== '' && Number.isInteger(days) && days >= 0 ? days : 3;
}

/** The same words the storefront's quick facts use (StoreHero), so the switch says exactly what customers see. */
const leadTimeFact = (days: number | string) => (Number(days) === 1 ? 'Order 1 day ahead' : `Order ${days} days ahead`);

/* ---------- Header logo choices (SF-HEADER-01, SF-HEADER-02) ---------- */

const headerLogoOf = (value: string | undefined): HeaderLogo | undefined => HEADER_LOGOS.find((logo) => logo === value?.trim());

const HEADER_LOGO_CHOICES: { value: HeaderLogo; label: string; fileKey?: string }[] = [
  { value: 'logo', label: 'Main logo' },
  { value: 'header', label: 'Header logo', fileKey: 'header_logo_file_id' },
  { value: 'header2', label: 'Second header logo', fileKey: 'header_logo_2_file_id' },
];

/** A header logo can be picked once it is uploaded under Brand. */
function HeaderLogoRadios({ settings }: { settings: Record<string, string> }) {
  return HEADER_LOGO_CHOICES.map(({ value, label, fileKey }) => {
    const missing = !!fileKey && !settings[fileKey];
    return (
      <Radio key={value} value={value} label={label} disabled={missing} description={missing ? `Add a ${label.toLowerCase()} under Brand first.` : undefined} />
    );
  });
}

/** The form's starting values, from the saved Settings. */
function detailsValues(data: SettingsData) {
  const values = data.settings;
  return {
    headerNameOn: notOff(values.header_name_on),
    headerLogo: headerLogoOf(values.header_logo) ?? 'logo',
    headerLogoDark: headerLogoOf(values.header_logo_dark) ?? '',
    headerColorOn: isLogoColor(values.header_logo_color),
    headerColor: isLogoColor(values.header_logo_color) ? (values.header_logo_color ?? '').trim() : data.accentColor,
    headerColorDarkOn: isLogoColor(values.header_logo_color_dark),
    headerColorDark: isLogoColor(values.header_logo_color_dark) ? (values.header_logo_color_dark ?? '').trim() : data.accentColor,
    eyebrow: values.hero_eyebrow ?? '',
    heroIcons: heroIconsOf(values.hero_icons) ?? ([...DEFAULT_HERO_ICONS] as HeroIcons),
    headline: values.tagline ?? '',
    heroText: values.hero_text ?? '',
    showLeadTime: notOff(values.hero_show_lead_time),
    showHandoff: notOff(values.hero_show_handoff),
    showLocation: values.hero_show_location === 'TRUE',
    location: values.hero_location ?? '',
    heroLogoOn: values.hero_logo_on === 'TRUE',
    heroLogoShape: heroLogoShapeOf(values.hero_logo_shape),
    leadTimeDays: savedLeadTime(values.lead_time_days),
    ctaOn: notOff(values.cta_on),
    ctaTitle: values.cta_title ?? '',
    ctaText: values.cta_text ?? '',
    ctaButton: values.cta_button ?? '',
    policies: values.policies_text ?? '',
    pickupAddress: values.default_pickup_address ?? '',
    deliveryOn: values.delivery_on === 'TRUE',
    terms: values.terms_text ?? '',
    termsRequired: values.terms_required === 'TRUE',
    bannerText: values.announcement_text ?? '',
    bannerOn: values.announcement_on === 'TRUE',
    bannerFrom: values.announcement_from ?? '',
    bannerUntil: values.announcement_until ?? '',
  };
}

type DetailsFormApi = UseFormReturnType<ReturnType<typeof detailsValues>>;

/** One color for an SVG header logo in one mode (SF-HEADER-03). */
function LogoColorChoice({ mode, form }: { mode: 'light' | 'dark'; form: DetailsFormApi }) {
  const on = mode === 'light' ? 'headerColorOn' : 'headerColorDarkOn';
  const color = mode === 'light' ? 'headerColor' : 'headerColorDark';
  const value = form.values[color];
  return (
    <Stack gap="xs">
      <Switch
        label={`Show the ${mode} mode logo in one color`}
        description="Your logo is an SVG, so it can take a color you pick. Every part of it turns that one color."
        {...form.getInputProps(on, { type: 'checkbox' })}
      />
      {form.values[on] && (
        <>
          <ColorPicker
            format="hex"
            value={isLogoColor(value) ? value.trim() : form.getInitialValues()[color]}
            onChange={(next) => form.setFieldValue(color, next.toUpperCase())}
            fullWidth
            aria-label={`${mode === 'light' ? 'Light' : 'Dark'} mode logo color picker`}
          />
          <TextInput
            label={`${mode === 'light' ? 'Light' : 'Dark'} mode logo color`}
            description="Pick a color above, or type its code: # and six letters or numbers."
            leftSection={isLogoColor(value) ? <ColorSwatch color={value.trim()} size={20} /> : null}
            autoComplete="off"
            spellCheck={false}
            {...form.getInputProps(color)}
          />
        </>
      )}
    </Stack>
  );
}

/* ---------- Top of the storefront, banner, policies, ordering and the special request panel ---------- */

function DetailsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const queryClient = useQueryClient();
  const saveSettings = useInstantSettings(shopId);
  const values = data.settings;
  const form = useForm({
    initialValues: detailsValues(data),
    validate: {
      headerColor: (value, all) => (all.headerColorOn && !isLogoColor(value) ? 'Use # and six letters or numbers.' : null),
      headerColorDark: (value, all) => (all.headerColorDarkOn && !isLogoColor(value) ? 'Use # and six letters or numbers.' : null),
      leadTimeDays: (value) =>
        typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 365 ? null : 'Add a number of days, 0 or more',
      location: (value, all) => (all.showLocation && value.trim() === '' ? 'Add your town, or turn the location off' : null),
      bannerUntil: (value, all) => (value && all.bannerFrom && value < all.bannerFrom ? 'Pick a day on or after the first day' : null),
      bannerText: (value, all) => (all.bannerOn && value.trim() === '' ? 'Add the banner text, or turn the banner off' : null),
    },
  });

  const lightSvg = !!headerLogoMask(values, form.values.headerLogo);
  const darkSvg = !!headerLogoMask(values, form.values.headerLogoDark || form.values.headerLogo);

  const save = (details: typeof form.values) => {
    form.resetDirty(details);
    void saveSettings(
      {
        policies_text: details.policies,
        default_pickup_address: details.pickupAddress.trim(),
        delivery_on: details.deliveryOn ? 'TRUE' : 'FALSE',
        terms_text: details.terms,
        terms_required: details.termsRequired ? 'TRUE' : 'FALSE',
        announcement_text: details.bannerText.trim(),
        announcement_on: details.bannerOn ? 'TRUE' : 'FALSE',
        announcement_from: details.bannerFrom,
        announcement_until: details.bannerUntil,
        header_name_on: details.headerNameOn ? 'TRUE' : 'FALSE',
        header_logo: details.headerLogo,
        header_logo_dark: details.headerLogoDark,
        header_logo_color: details.headerColorOn ? details.headerColor.trim().toUpperCase() : '',
        header_logo_color_dark: details.headerColorDarkOn ? details.headerColorDark.trim().toUpperCase() : '',
        hero_eyebrow: details.eyebrow.trim(),
        hero_icons: details.heroIcons.join(',') === DEFAULT_HERO_ICONS.join(',') ? '' : heroIconsCell(details.heroIcons),
        tagline: details.headline.trim(),
        hero_text: details.heroText.trim(),
        hero_show_lead_time: details.showLeadTime ? 'TRUE' : 'FALSE',
        hero_show_handoff: details.showHandoff ? 'TRUE' : 'FALSE',
        hero_show_location: details.showLocation ? 'TRUE' : 'FALSE',
        hero_location: details.location.trim(),
        hero_logo_on: details.heroLogoOn ? 'TRUE' : 'FALSE',
        hero_logo_shape: details.heroLogoShape,
        lead_time_days: String(details.leadTimeDays),
        cta_on: details.ctaOn ? 'TRUE' : 'FALSE',
        cta_title: details.ctaTitle.trim(),
        cta_text: details.ctaText.trim(),
        cta_button: details.ctaButton.trim(),
      },
      'Save storefront details',
    );
    // The Schedule screen shows which days are too soon, so it needs the new notice period. Its reload waits for the save.
    void queryClient.invalidateQueries({ queryKey: scheduleKey(shopId) });
    showInstantSaved('Storefront details saved');
  };

  return (
    <DetailsPage
      save={{
        label: 'Save storefront details',
        onSubmit: form.onSubmit(save),
        dirty: form.isDirty(),
        saving: false,
      }}
    >
      <Stack gap="section">
        <Stack gap="sm" component="section" aria-label="Header">
          <Title order={2} size="h4">
            Header
          </Title>
          <Switch
            label="Show your shop name in the header"
            description="Turn this off if your logo already spells out your shop name. Your name always shows when there is no logo."
            {...form.getInputProps('headerNameOn', { type: 'checkbox' })}
          />
          <Radio.Group label="Logo in light mode" {...form.getInputProps('headerLogo')}>
            <Stack gap="xs" mt="xs">
              <HeaderLogoRadios settings={values} />
            </Stack>
          </Radio.Group>
          <Radio.Group label="Logo in dark mode" {...form.getInputProps('headerLogoDark')}>
            <Stack gap="xs" mt="xs">
              <Radio value="" label="Same as light mode" />
              <HeaderLogoRadios settings={values} />
            </Stack>
          </Radio.Group>
          {lightSvg && <LogoColorChoice mode="light" form={form} />}
          {darkSvg && <LogoColorChoice mode="dark" form={form} />}
          {!lightSvg && !darkSvg && (
            <Text size="sm" c="dimmed">
              An SVG logo can be shown in a color you pick. Added your SVG logo before this option existed? Add it again under Brand.
            </Text>
          )}
        </Stack>
        <Stack gap="sm" component="section" aria-label="Top of your storefront">
          <Title order={2} size="h4">
            Top of your storefront
          </Title>
          <Text size="sm" c="dimmed">
            The first thing customers read.
          </Text>
          <TextInput
            label="Eyebrow"
            description="A few words shown small above the headline. Leave it blank to use your shop name."
            placeholder={values.business_name?.trim() || 'Your shop name'}
            maxLength={HERO_EYEBROW_MAX}
            {...form.getInputProps('eyebrow')}
          />
          <TextInput
            label="Headline"
            description="A short line about your baking. Leave it blank to use your shop name."
            maxLength={140}
            {...form.getInputProps('headline')}
          />
          <Textarea
            label="Description"
            description="One or two sentences under the headline, like what you bake and where."
            autosize
            minRows={2}
            maxLength={400}
            {...form.getInputProps('heroText')}
          />
          <Text size="sm" fw={500}>
            Quick facts under the buttons
          </Text>
          <Switch
            label={`Show “${leadTimeFact(form.values.leadTimeDays)}”`}
            description="Change the number of days under Ordering. Nothing shows when it’s 0."
            {...form.getInputProps('showLeadTime', { type: 'checkbox' })}
          />
          <Switch
            label={`Show “${form.values.deliveryOn ? 'Pickup or delivery' : 'Pickup only'}”`}
            description="Changes with your delivery choice under Ordering."
            {...form.getInputProps('showHandoff', { type: 'checkbox' })}
          />
          <Switch
            label="Show your location"
            description="A map pin and your town. Your pickup address stays private."
            {...form.getInputProps('showLocation', { type: 'checkbox' })}
          />
          {form.values.showLocation && (
            <TextInput
              label="Location"
              description="Just your town and state, like Prescott Valley, AZ."
              maxLength={HERO_LOCATION_MAX}
              {...form.getInputProps('location')}
            />
          )}
          <Switch
            label="Show your logo on your cover photo"
            description="Uses the logo from Brand. It shows once you have a logo and a cover photo."
            {...form.getInputProps('heroLogoOn', { type: 'checkbox' })}
          />
          {form.values.heroLogoOn && (
            <Radio.Group label="Logo shape" {...form.getInputProps('heroLogoShape')}>
              <Stack gap="xs" mt="xs">
                <Radio value="circle" label="Circle" />
                <Radio value="rounded" label="Rounded square" />
                <Radio value="square" label="Square" />
              </Stack>
            </Radio.Group>
          )}
          <HeroIconsPicker
            description="Three faint icons in an arc behind the top of your storefront, left to right."
            value={form.values.heroIcons}
            onChange={(icons) => form.setFieldValue('heroIcons', icons)}
          />
        </Stack>
        <ShopHero shopId={shopId} data={data} />
        <Stack gap="sm">
          <Title order={2} size="h4">
            News banner
          </Title>
          <Textarea
            label="Banner text"
            description="A short note across the top of your shop, like holiday hours or a new menu."
            autosize
            minRows={2}
            maxLength={280}
            {...form.getInputProps('bannerText')}
          />
          <Switch label="Show the banner on your shop" {...form.getInputProps('bannerOn', { type: 'checkbox' })} />
          <Text size="sm" c="dimmed">
            Optional: pick the days it shows. It hides itself after the last day, so you don’t have to remember.
          </Text>
          <Group grow align="flex-start">
            <TextInput label="Show from" type="date" {...form.getInputProps('bannerFrom')} />
            <TextInput label="Show until" type="date" min={form.values.bannerFrom || undefined} {...form.getInputProps('bannerUntil')} />
          </Group>
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Policies
          </Title>
          <Textarea
            label="Policies"
            description="Pickup, payment, cancellations, allergies: anything customers should know before ordering. Leave it blank to hide Policies on the storefront."
            autosize
            minRows={4}
            maxLength={5000}
            {...form.getInputProps('policies')}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Ordering
          </Title>
          <NumberInput
            label="Days ahead to order"
            description="How much notice you need. Customers can’t pick a day sooner than this. Use 0 for same-day orders."
            min={0}
            max={365}
            allowDecimal={false}
            allowNegative={false}
            {...form.getInputProps('leadTimeDays')}
          />
          <TextInput
            label="Pickup address"
            description="Shown to customers when they choose pickup."
            autoComplete="street-address"
            maxLength={300}
            {...form.getInputProps('pickupAddress')}
          />
          <Switch
            label="Offer delivery"
            description="Customers can ask for delivery and type their address."
            {...form.getInputProps('deliveryOn', { type: 'checkbox' })}
          />
          <Textarea
            label="Terms"
            description="Shown on the request form, for example your refund rules."
            autosize
            minRows={3}
            maxLength={5000}
            {...form.getInputProps('terms')}
          />
          <Switch
            label="Ask customers to agree to the terms"
            {...form.getInputProps('termsRequired', { type: 'checkbox' })}
          />
        </Stack>

        <Stack gap="sm" component="section" aria-label="Special request panel">
          <Title order={2} size="h4">
            Special request panel
          </Title>
          <Text size="sm" c="dimmed">
            A box near the bottom of your storefront that sends customers to your contact details. It only shows when you
            add an email, phone or social link under Brand. Leave a field blank to keep the wording shown in grey.
          </Text>
          <Switch label="Show the special request panel" {...form.getInputProps('ctaOn', { type: 'checkbox' })} />
          {form.values.ctaOn && (
            <>
              <TextInput
                label="Panel heading"
                placeholder="Have something special in mind?"
                maxLength={80}
                {...form.getInputProps('ctaTitle')}
              />
              <Textarea
                label="Panel text"
                placeholder="Tell us about your celebration and we’ll see what we can bake."
                autosize
                minRows={2}
                maxLength={280}
                {...form.getInputProps('ctaText')}
              />
              <TextInput label="Button words" placeholder="Get in touch" maxLength={30} {...form.getInputProps('ctaButton')} />
            </>
          )}
        </Stack>

      </Stack>
    </DetailsPage>
  );
}

function DetailsPage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Storefront content"
      description={
        <Stack gap="sm" align="flex-start">
          <Text c="dimmed">The words customers see on your storefront, besides your goods.</Text>
          <Button
            component="a"
            href={import.meta.env.BASE_URL}
            target="_blank"
            rel="noopener"
            variant="light"
            rightSection={<IconExternalLink aria-hidden size={20} />}
          >
            View storefront
          </Button>
        </Stack>
      }
      save={save}
      feedback={feedback}
    >
      {children}
    </EditPage>
  );
}

/* ---------- FAQ ---------- */

function FaqForm({ shopId, item, onDone }: { shopId: string; item: FaqRecord | null; onDone: () => void }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const form = useForm({
    initialValues: { question: item?.question ?? '', answer: item?.answer ?? '', active: item?.active ?? true },
    validate: {
      question: (value) => (value.trim() === '' ? 'Add the question.' : null),
      answer: (value) => (value.trim() === '' ? 'Add the answer.' : null),
    },
  });
  const saveInstantly = useInstantSave(shopId);
  // A new question waits for the Sheet, which gives it its ID.
  const add = useMutation({
    mutationFn: (change: FaqChange) => saveFaq(shopId, change),
    onSuccess: (data) => {
      queryClient.setQueryData(faqKey(shopId), data);
      showSaved('Question saved');
      onDone();
    },
  });
  const submit = (values: typeof form.values) => {
    const change = { question: values.question.trim(), answer: values.answer.trim(), active: values.active };
    if (!item) {
      add.mutate(change);
      return;
    }
    void saveInstantly({
      action: 'faq.save',
      payload: { faq: { faqId: item.faqId, ...change } },
      label: `Edit question “${change.question}”`,
      items: [`faq:${item.faqId}`],
      patches: [
        patch<FaqData>(faqKey(shopId), (old) => ({
          ...old,
          faq: old.faq.map((f) => (f.faqId === item.faqId ? { ...f, ...change } : f)),
        })),
      ],
    });
    showInstantSaved('Question saved');
    onDone();
  };
  const offlineAdd = !item && !online;
  return (
    <form onSubmit={form.onSubmit(submit)} noValidate>
      <Stack gap="md">
        <TextInput label="Question" maxLength={200} {...form.getInputProps('question')} />
        <Textarea label="Answer" autosize minRows={3} maxLength={2000} {...form.getInputProps('answer')} />
        <Switch
          label="Show on storefront"
          description="Turn off to hide this question without deleting it."
          {...form.getInputProps('active', { type: 'checkbox' })}
        />
        {add.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the question">
            {errorText(add.error)}
          </Alert>
        )}
        {offlineAdd && <Text size="sm">You’re offline. Connect to the internet to add a question.</Text>}
        <SheetSave label="Save question" saving={add.isPending} disabled={offlineAdd} />
      </Stack>
    </form>
  );
}

function FaqSection({ shopId }: { shopId: string }) {
  const online = useOnline();
  const save = useInstantSave(shopId);
  const faq = useFaq(shopId);
  // undefined: sheet closed; null: adding a new question.
  const [editing, setEditing] = useState<FaqRecord | null | undefined>(undefined);
  const items = faq.data?.faq ?? [];
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.faqId);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    const question = items[index]?.question ?? '';
    void save({
      action: 'faq.reorder',
      payload: { faqIds: ids },
      label: `Move question “${question}” ${by < 0 ? 'up' : 'down'}`,
      items: ids.map((id) => `faq:${id}`),
      patches: [
        patch<FaqData>(faqKey(shopId), (old) => ({
          ...old,
          faq: ids.flatMap((id, sort) => old.faq.filter((f) => f.faqId === id).map((f) => ({ ...f, sort: sort + 1 }))),
        })),
      ],
    });    showInstantSaved('Order saved');
  };

  return (
    <Stack gap="sm">
      <Title order={2} size="h4">
        Questions and answers (FAQ)
      </Title>
      {faq.isPending && (
        <Stack gap="sm" aria-label="Loading your questions">
          <Skeleton height={72} />
          <Skeleton height={72} />
        </Stack>
      )}
      {faq.isError && !faq.data && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your questions">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(faq.error)}</Text>
            <Button variant="light" onClick={() => faq.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
      {faq.data && items.length === 0 && (
        <Text size="sm" c="dimmed">
          No questions yet. Add the ones customers ask most, like pickup times or allergies.
        </Text>
      )}
      {items.length > 0 && (
        <Box>
          <Stack component="ul" gap="sm" p={0} m={0} style={{ listStyle: 'none' }}>
            {items.map((item, index) => (
              <Card component="li" key={item.faqId} withBorder padding="sm">
                <Stack gap="xs">
                  <Group justify="space-between" align="flex-start" wrap="nowrap">
                    <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                      {item.question}
                    </Text>
                    {!item.active && (
                      <Badge color="neutral" variant="light">
                        Hidden
                      </Badge>
                    )}
                  </Group>
                  <Text size="sm" c="dimmed" lineClamp={3} style={{ overflowWrap: 'anywhere' }}>
                    {item.answer}
                  </Text>
                  <Group justify="space-between">
                    <Button variant="light" onClick={() => setEditing(item)} aria-label={`Edit “${item.question}”`}>
                      Edit
                    </Button>
                    <Group gap="xs">
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.question}” up`}
                        disabled={index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <IconArrowUp aria-hidden size={20} />
                      </ActionIcon>
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.question}” down`}
                        disabled={index === items.length - 1}
                        onClick={() => move(index, 1)}
                      >
                        <IconArrowDown aria-hidden size={20} />
                      </ActionIcon>
                    </Group>
                  </Group>
                </Stack>
              </Card>
            ))}
          </Stack>
        </Box>
      )}
      {faq.data && (
        <Button
          variant="default"
          leftSection={<IconPlus aria-hidden size={20} />}
          onClick={() => setEditing(null)}
          disabled={!online}
          style={{ alignSelf: 'flex-start' }}
        >
          Add a question
        </Button>
      )}
      {faq.data && !online && <Text size="sm">You’re offline. Connect to the internet to add a question.</Text>}

      <Drawer
        opened={editing !== undefined}
        onClose={() => setEditing(undefined)}
        position="bottom"
        title={editing ? 'Edit question' : 'Add a question'}
      >
        {editing !== undefined && (
          <FaqForm key={editing?.faqId ?? 'new'} shopId={shopId} item={editing} onDone={() => setEditing(undefined)} />
        )}
      </Drawer>
    </Stack>
  );
}

/** Storefront content: what customers see besides goods (plan Section 8). */
export function StorefrontContentScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  return (
    <Stack gap="section">
      {settings.data ? (
        <DetailsForm shopId={shopId} data={settings.data} />
      ) : (
        <DetailsPage>
          {settings.isPending && (
            <BakeryLoader name="Loading your storefront details" />
          )}
          {settings.isError && !settings.data && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t load your storefront details">
              <Stack gap="sm" align="flex-start">
                <Text size="sm">{errorText(settings.error)}</Text>
                <Button variant="light" onClick={() => settings.refetch()}>
                  Try again
                </Button>
              </Stack>
            </Alert>
          )}
        </DetailsPage>
      )}

      <GallerySection shopId={shopId} />

      <FaqSection shopId={shopId} />
    </Stack>
  );
}
