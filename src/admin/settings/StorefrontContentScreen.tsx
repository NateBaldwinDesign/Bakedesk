import { useState, type ReactNode } from 'react';
import {
  ActionIcon,
  Alert,
  Badge,
  Box,
  Button,
  Card,
  Drawer,
  Group,
  Skeleton,
  Stack,
  Switch,
  Text,
  Textarea,
  TextInput,
  Title,
} from '@mantine/core';
import { useForm } from '@mantine/form';
import { notifications } from '@mantine/notifications';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IconArrowDown, IconArrowUp, IconExternalLink, IconPlus, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { useOnline } from '../../components/OfflineBanner';
import type { SettingsData } from '../../logic/contracts';
import type { FaqRecord } from '../../logic/setupContracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/AdminShell';
import { BackToMore } from './BackToMore';
import { faqKey, reorderFaq, saveFaq, useFaq, type FaqChange } from './faqApi';
import { saveSettings, settingsKey, useShopSettings } from './settingsApi';
import { ContentBusy } from '../../components/ContentBusy';
import { SheetSave } from '../../components/SheetSave';
import { ShopHero } from './ShopHero';
import { ShopLogo } from './ShopLogo';

/** The shop's own message when it explains the problem, otherwise a friendly one. */
const errorText = (error: unknown) => (error instanceof ApiError ? error.message : friendlyError(error));

const MAX_LINKS = 8;

interface SocialLink {
  label: string;
  url: string;
}

/** Reads the Sheet's social_links_json, skipping anything that isn't a label and a web address. */
export function readSocialLinks(json: string | undefined): SocialLink[] {
  try {
    const parsed: unknown = JSON.parse(json?.trim() || '[]');
    if (!Array.isArray(parsed)) return [];
    return parsed.flatMap((item: unknown) => {
      const link = item as Partial<SocialLink> | null;
      return typeof link?.label === 'string' && typeof link.url === 'string' ? [{ label: link.label, url: link.url }] : [];
    });
  } catch {
    return [];
  }
}

const looksLikeEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);

/* ---------- About, policies, contact and social links ---------- */

function DetailsForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const values = data.settings;
  const form = useForm({
    initialValues: {
      about: values.about_text ?? '',
      policies: values.policies_text ?? '',
      email: values.contact_email ?? '',
      phone: values.contact_phone ?? '',
      links: readSocialLinks(values.social_links_json),
      pickupAddress: values.default_pickup_address ?? '',
      deliveryOn: values.delivery_on === 'TRUE',
      terms: values.terms_text ?? '',
      termsRequired: values.terms_required === 'TRUE',
      bannerText: values.announcement_text ?? '',
      bannerOn: values.announcement_on === 'TRUE',
      bannerFrom: values.announcement_from ?? '',
      bannerUntil: values.announcement_until ?? '',
    },
    validate: {
      bannerUntil: (value, all) => (value && all.bannerFrom && value < all.bannerFrom ? 'Pick a day on or after the first day' : null),
      bannerText: (value, all) => (all.bannerOn && value.trim() === '' ? 'Add the banner text, or turn the banner off' : null),
      email: (value) => (value.trim() === '' || looksLikeEmail(value.trim()) ? null : 'Use an email address like you@example.com'),
      links: {
        label: (value) => (value.trim() === '' ? 'Add a name, like Instagram' : null),
        url: (value) => (/^https:\/\/\S+$/.test(value.trim()) ? null : 'Start the web address with https://'),
      },
    },
  });

  const save = useMutation({
    mutationFn: (details: typeof form.values) =>
      saveSettings(shopId, {
        about_text: details.about,
        policies_text: details.policies,
        contact_email: details.email.trim(),
        contact_phone: details.phone.trim(),
        social_links_json: JSON.stringify(details.links.map((link) => ({ label: link.label.trim(), url: link.url.trim() }))),
        default_pickup_address: details.pickupAddress.trim(),
        delivery_on: details.deliveryOn ? 'TRUE' : 'FALSE',
        terms_text: details.terms,
        terms_required: details.termsRequired ? 'TRUE' : 'FALSE',
        announcement_text: details.bannerText.trim(),
        announcement_on: details.bannerOn ? 'TRUE' : 'FALSE',
        announcement_from: details.bannerFrom,
        announcement_until: details.bannerUntil,
      }),
    onSuccess: (saved, details) => {
      form.resetDirty(details);
      queryClient.setQueryData(settingsKey(shopId), saved);
      notifications.show({ color: STATUS_COLOR.success, message: 'Storefront details saved' });
    },
  });

  return (
    <DetailsPage
      save={{
        label: 'Save storefront details',
        onSubmit: form.onSubmit((submitted) => save.mutate(submitted)),
        dirty: form.isDirty(),
        saving: save.isPending,
        disabled: !online,
      }}
      feedback={
        <>
          {save.isError && (
            <Alert color={STATUS_COLOR.error} title="Couldn’t save your storefront details">
              {errorText(save.error)}
            </Alert>
          )}
          {!online && <Text size="sm">You’re offline. Connect to the internet to save changes.</Text>}
        </>
      }
    >
      <Stack gap="lg">
        <ShopLogo shopId={shopId} data={data} />
        <ShopHero shopId={shopId} data={data} />
        <Stack gap="sm">
          <Title order={3} size="h4">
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
          <Title order={3} size="h4">
            About and policies
          </Title>
          <Textarea
            label="About your shop"
            description="A few lines about you and your baking."
            autosize
            minRows={4}
            maxLength={5000}
            {...form.getInputProps('about')}
          />
          <Text size="sm" c="dimmed">
            A photo for About comes in a later update.
          </Text>
          <Textarea
            label="Policies"
            description="Pickup, payment, cancellations, allergies: anything customers should know before ordering."
            autosize
            minRows={4}
            maxLength={5000}
            {...form.getInputProps('policies')}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={3} size="h4">
            Ordering
          </Title>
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

        <Stack gap="sm">
          <Title order={3} size="h4">
            Contact
          </Title>
          <Text size="sm" c="dimmed">
            Shown on your storefront. Leave blank to keep them private.
          </Text>
          <TextInput label="Email to show customers" type="email" autoComplete="email" maxLength={254} {...form.getInputProps('email')} />
          <TextInput label="Phone to show customers" type="tel" autoComplete="tel" maxLength={40} {...form.getInputProps('phone')} />
        </Stack>

        <Stack gap="sm">
          <Title order={3} size="h4">
            Social links
          </Title>
          {form.values.links.length === 0 && (
            <Text size="sm" c="dimmed">
              No links yet. Add your Instagram, Facebook or any other page.
            </Text>
          )}
          {form.values.links.map((_link, index) => (
            <Card key={form.key(`links.${index}`)} withBorder padding="sm">
              <Stack gap="xs">
                <Group justify="space-between" wrap="nowrap">
                  <Text fw={500}>Link {index + 1}</Text>
                  <ActionIcon
                    variant="subtle"
                    size={44}
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() => form.removeListItem('links', index)}
                  >
                    <IconTrash aria-hidden size={20} />
                  </ActionIcon>
                </Group>
                <TextInput label={`Link ${index + 1} name`} placeholder="Instagram" maxLength={40} {...form.getInputProps(`links.${index}.label`)} />
                <TextInput
                  label={`Link ${index + 1} web address`}
                  placeholder="https://"
                  type="url"
                  maxLength={300}
                  {...form.getInputProps(`links.${index}.url`)}
                />
              </Stack>
            </Card>
          ))}
          <Button
            variant="default"
            leftSection={<IconPlus aria-hidden size={20} />}
            onClick={() => form.insertListItem('links', { label: '', url: 'https://' })}
            disabled={form.values.links.length >= MAX_LINKS}
            style={{ alignSelf: 'flex-start' }}
          >
            Add a link
          </Button>
          {form.values.links.length >= MAX_LINKS && (
            <Text size="sm" c="dimmed">
              You can show up to {MAX_LINKS} links.
            </Text>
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
            href={`${import.meta.env.BASE_URL}#/`}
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
  const save = useMutation({
    mutationFn: (change: FaqChange) => saveFaq(shopId, change),
    onSuccess: (data) => {
      queryClient.setQueryData(faqKey(shopId), data);
      notifications.show({ color: STATUS_COLOR.success, message: 'Question saved' });
      onDone();
    },
  });
  return (
    <form
      onSubmit={form.onSubmit((values) =>
        save.mutate({
          ...(item ? { faqId: item.faqId } : {}),
          question: values.question.trim(),
          answer: values.answer.trim(),
          active: values.active,
        }),
      )}
      noValidate
    >
      <Stack gap="md">
        <TextInput label="Question" maxLength={200} {...form.getInputProps('question')} />
        <Textarea label="Answer" autosize minRows={3} maxLength={2000} {...form.getInputProps('answer')} />
        <Switch
          size="lg"
          label="Show on storefront"
          description="Turn off to hide this question without deleting it."
          {...form.getInputProps('active', { type: 'checkbox' })}
        />
        {save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save the question">
            {errorText(save.error)}
          </Alert>
        )}
        {!online && <Text size="sm">You’re offline. Connect to the internet to save questions.</Text>}
        <SheetSave label="Save question" saving={save.isPending} disabled={!online} />
      </Stack>
    </form>
  );
}

function FaqSection({ shopId }: { shopId: string }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const faq = useFaq(shopId);
  // undefined: sheet closed; null: adding a new question.
  const [editing, setEditing] = useState<FaqRecord | null | undefined>(undefined);
  const reorder = useMutation({
    mutationFn: (faqIds: string[]) => reorderFaq(shopId, faqIds),
    onSuccess: (data) => {
      queryClient.setQueryData(faqKey(shopId), data);
      notifications.show({ color: STATUS_COLOR.success, message: 'Order saved' });
    },
  });
  const items = faq.data?.faq ?? [];
  const move = (index: number, by: -1 | 1) => {
    const ids = items.map((item) => item.faqId);
    const [moved] = ids.splice(index, 1);
    if (moved === undefined) return;
    ids.splice(index + by, 0, moved);
    reorder.mutate(ids);
  };

  return (
    <Stack gap="sm">
      <Title order={3} size="h4">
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
        <Box pos="relative">
          <ContentBusy visible={reorder.isPending} label="Saving the new order" />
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
                        disabled={!online || index === 0}
                        onClick={() => move(index, -1)}
                      >
                        <IconArrowUp aria-hidden size={20} />
                      </ActionIcon>
                      <ActionIcon
                        variant="default"
                        size={44}
                        aria-label={`Move “${item.question}” down`}
                        disabled={!online || index === items.length - 1}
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
      {reorder.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t save the new order">
          {errorText(reorder.error)}
        </Alert>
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
      {faq.data && !online && <Text size="sm">You’re offline. Connect to the internet to change questions.</Text>}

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
    <Stack gap="xl">
      {settings.data ? (
        <DetailsForm shopId={shopId} data={settings.data} />
      ) : (
        <DetailsPage>
          {settings.isPending && (
            <Stack gap="sm" aria-label="Loading your storefront details">
              <Skeleton height={120} />
              <Skeleton height={120} />
              <Skeleton height={44} />
            </Stack>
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

      <FaqSection shopId={shopId} />
    </Stack>
  );
}
