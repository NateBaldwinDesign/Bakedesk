/**
 * Settings > Ads (BLOG-23, D-251): the baker's Google AdSense IDs and the Ads switch. Ads stay off until Google
 * approves the site; with the switch off or an ID blank, no ad code and no ad spaces reach the blog.
 */
import type { ReactNode } from 'react';
import { Alert, Anchor, Button, Stack, Switch, Text, TextInput } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useQueryClient } from '@tanstack/react-query';
import { EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import { blogAdsSavePayload, type BlogAds } from '../logic/blogAds';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { useBlogSave } from './useBlogSave';
import { blogErrorText, saveAds, useBlog } from './blogAdminApi';
import { withSiteUpdate } from './postForm';
import { BackToMore } from '../admin/settings/BackToMore';

/** Google's own help on getting a site ready for ads. */
const ADSENSE_HELP_URL = 'https://support.google.com/adsense/answer/7584263';

/** The same checks the shop script makes, shown beside the field before saving. */
export function adsErrors(values: BlogAds): Partial<Record<keyof BlogAds, string>> {
  const result = blogAdsSavePayload.safeParse(values);
  if (result.success) return {};
  const errors: Partial<Record<keyof BlogAds, string>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0];
    if ((field === 'publisherId' || field === 'slotId') && !errors[field]) errors[field] = issue.message;
  }
  return errors;
}

function ScreenMessage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="md">
      <BackToMore />
      <Alert color={STATUS_COLOR.error} title={title}>
        <Stack gap="sm" align="flex-start">
          {children}
        </Stack>
      </Alert>
    </Stack>
  );
}

export function AdsScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  if (blog.isPending) return <BakeryLoader name="Loading Ads" />;
  if (blog.isError && !blog.data) {
    return (
      <ScreenMessage title="Couldn’t load Ads">
        <Text size="sm">{blogErrorText(blog.error)}</Text>
        <Button variant="light" onClick={() => void blog.refetch()}>
          Try again
        </Button>
      </ScreenMessage>
    );
  }
  if (blog.data.ads === null) {
    return (
      <ScreenMessage title="Update your shop script">
        <Text size="sm">Update your shop script to the newest version to set up ads. The setup guide shows how.</Text>
      </ScreenMessage>
    );
  }
  return <AdsForm shopId={shopId} ads={blog.data.ads} />;
}

function AdsForm({ shopId, ads }: { shopId: string; ads: BlogAds }) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const form = useForm<BlogAds>({ initialValues: ads, validate: adsErrors });
  const save = useBlogSave({
    shopId,
    scope: ['ads'],
    what: () => 'Ads',
    mutationFn: (values: BlogAds) => saveAds(queryClient, shopId, values),
    onSuccess: (list, _values, here) => {
      showSaved(withSiteUpdate('Ads saved', list.siteUpdate));
      if (!here) return;
      if (list.ads) form.setInitialValues(list.ads);
      form.reset();
    },
  });
  return (
    <EditPage
      back={<BackToMore />}
      title="Ads"
      description={
        <Text c="dimmed">
          Google ads on your blog posts, to help pay for the farm. Ads stay off until Google approves your site. Then come back and switch them on.
        </Text>
      }
      save={{ label: 'Save', onSubmit: form.onSubmit((values) => save.mutate(values)), dirty: form.isDirty(), saving: save.saving, disabled: !online }}
      feedback={
        save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save Ads">
            <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )
      }
    >
      <Text size="sm">
        Ads only ever show on blog posts: never on your shop, the blog’s front page or category pages. Each post gets up to 4, fewer on short posts, and
        none on a post you mark No ads.{' '}
        <Anchor href={ADSENSE_HELP_URL} target="_blank" rel="noopener noreferrer">
          Google’s help on getting your site ready
        </Anchor>
      </Text>
      <TextInput
        label="Publisher ID"
        description="From AdSense, Account > Settings > Account information. It looks like ca-pub-1234567890123456. Saving it publishes your site’s ads.txt, which Google checks while it reviews your site."
        placeholder="ca-pub-"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={40}
        {...form.getInputProps('publisherId')}
      />
      <TextInput
        label="Ad unit ID"
        description="From AdSense, Ads > By ad unit: make an In-article ad and copy its number (data-ad-slot)."
        inputMode="numeric"
        autoComplete="off"
        maxLength={40}
        {...form.getInputProps('slotId')}
      />
      <Switch
        size="md"
        label="Show ads on blog posts"
        description="Leave this off until AdSense says your site is ready. While it’s off, nothing from Google loads on your blog."
        {...form.getInputProps('on', { type: 'checkbox' })}
      />
    </EditPage>
  );
}
