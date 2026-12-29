import type { ReactNode } from 'react';
import { ActionIcon, Alert, Button, Card, Group, Stack, Text, Textarea, TextInput, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { IconPlus, IconTrash } from '@tabler/icons-react';
import { ApiError, friendlyError } from '../../api/client';
import { EditPage, type EditPageSave } from '../../components/EditPage';
import { SectionSwitch } from './SectionSwitch';
import type { SettingsData } from '../../logic/contracts';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { useAdminContext } from '../shell/adminContext';
import { BackToMore } from './BackToMore';
import { useInstantSettings, useShopSettings } from './settingsApi';
import { showInstantSaved } from '../../components/savedToast';
import { ShopAboutPhoto } from './ShopHero';
import { ShopLogo } from './ShopLogo';
import { BakeryLoader } from '../../components/BakeryLoader';
import { isHttpsUrl } from '../../logic/webAddress';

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

function BrandForm({ shopId, data }: { shopId: string; data: SettingsData }) {
  const saveSettings = useInstantSettings(shopId);
  const values = data.settings;
  const form = useForm({
    initialValues: {
      shopName: values.business_name ?? '',
      story: values.about_text ?? '',
      email: values.contact_email ?? '',
      phone: values.contact_phone ?? '',
      links: readSocialLinks(values.social_links_json),
      details: values.business_details ?? '',
      fullStory: values.about_link_url ?? '',
    },
    validate: {
      shopName: (value) => (value.trim() === '' ? 'Add your shop name' : null),
      email: (value) => (value.trim() === '' || looksLikeEmail(value.trim()) ? null : 'Use an email address like you@example.com'),
      fullStory: (value) => (value.trim() === '' || isHttpsUrl(value.trim()) ? null : 'Use a full web address that starts with https://'),
      links: {
        label: (value) => (value.trim() === '' ? 'Add a name, like Instagram' : null),
        url: (value) => (/^https:\/\/\S+$/.test(value.trim()) ? null : 'Start the web address with https://'),
      },
    },
  });

  const save = (brand: typeof form.values) => {
    form.resetDirty(brand);
    void saveSettings(
      {
        business_name: brand.shopName.trim(),
        about_text: brand.story,
        contact_email: brand.email.trim(),
        contact_phone: brand.phone.trim(),
        social_links_json: JSON.stringify(brand.links.map((link) => ({ label: link.label.trim(), url: link.url.trim() }))),
        // Only when changed, so Brand still saves on scripts older than 0.77.0 (D-170).
        ...(brand.details.trim() !== (values.business_details ?? '') ? { business_details: brand.details.trim() } : {}),
        // Only when changed, so Brand still saves on scripts older than 0.120.0 (BLOG-26).
        ...(brand.fullStory.trim() !== (values.about_link_url ?? '') ? { about_link_url: brand.fullStory.trim() } : {}),
      },
      'Save brand',
    );
    showInstantSaved('Brand saved');
  };

  return (
    <BrandPage
      save={{
        label: 'Save brand',
        onSubmit: form.onSubmit(save),
        dirty: form.isDirty(),
        saving: false,
      }}
    >
      <Stack gap="section">
        <ShopLogo shopId={shopId} data={data} />
        <ShopLogo shopId={shopId} data={data} kind="header" />
        <ShopLogo shopId={shopId} data={data} kind="header2" />
        <TextInput
          label="Shop name"
          description="Shown on your storefront, invoices, emails and printouts, and at the top of these admin pages."
          required
          maxLength={80}
          {...form.getInputProps('shopName')}
        />

        <Stack gap="sm">
          <Title order={2} size="h4">
            Our story
          </Title>
          <SectionSwitch shopId={shopId} settingKey="section_about_on" description="Off hides the About section on your storefront." />
          <Textarea
            label="Our story"
            description="A few lines about you and your baking. Leave it blank to hide Our story on the storefront."
            autosize
            minRows={4}
            maxLength={5000}
            {...form.getInputProps('story')}
          />
          <ShopAboutPhoto shopId={shopId} data={data} />
          <TextInput
            label="Full story link"
            description="A page with your whole story, like an About us page on your own website. Starts with https://. Adds a Read our full story button under Our story on your storefront and blog. Leave it blank for no button."
            placeholder="https://"
            type="url"
            maxLength={500}
            {...form.getInputProps('fullStory')}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
            Contact
          </Title>
          <Text size="sm" c="dimmed">
            Shown at the bottom of your storefront. Leave blank to keep them private.
          </Text>
          <TextInput
            label="Email to show customers"
            description="Shown on invoices and in emails. Not on your storefront."
            type="email"
            autoComplete="email"
            maxLength={254}
            {...form.getInputProps('email')}
          />
          <TextInput
            label="Phone to show customers"
            description="Shown on invoices and in emails. Not on your storefront."
            type="tel"
            autoComplete="tel"
            maxLength={40}
            {...form.getInputProps('phone')}
          />
        </Stack>

        <Stack gap="sm">
          <Title order={2} size="h4">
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

        <Stack gap="sm">
          <Title order={2} size="h4">
            Business details
          </Title>
          <Textarea
            label="License and business details"
            description="Shown in small print at the bottom of your storefront, one item per line. For example your cottage food license number, your LLC name, or a notice your state asks you to show. Leave it blank to show nothing."
            placeholder={'Cottage food license #12345\nSweet Crumb Bakery LLC'}
            autosize
            minRows={3}
            maxLength={500}
            {...form.getInputProps('details')}
          />
        </Stack>
      </Stack>
    </BrandPage>
  );
}

function BrandPage({ save, feedback, children }: { save?: EditPageSave; feedback?: ReactNode; children: ReactNode }) {
  return (
    <EditPage
      back={<BackToMore />}
      title="Brand"
      description={<Text c="dimmed">Who you are: your logo, shop name, story, how customers reach you and your business details.</Text>}
      save={save}
      feedback={feedback}
    >
      {children}
    </EditPage>
  );
}

/** Brand: logo, shop name, Our story, contact details, social links and business details (D-110, BRAND-DETAILS-01). */
export function BrandScreen() {
  const { shopId } = useAdminContext();
  const settings = useShopSettings(shopId);

  if (settings.data) return <BrandForm shopId={shopId} data={settings.data} />;
  return (
    <BrandPage>
      {settings.isPending && (
        <BakeryLoader name="Loading your brand" />
      )}
      {settings.isError && (
        <Alert color={STATUS_COLOR.error} title="Couldn’t load your brand">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{errorText(settings.error)}</Text>
            <Button variant="light" onClick={() => settings.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      )}
    </BrandPage>
  );
}
