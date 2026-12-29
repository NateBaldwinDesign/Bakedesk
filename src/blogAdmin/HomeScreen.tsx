/**
 * Home page (BLOG-20): the top of the blog's front page, its own words, photo, icons and buttons. It never borrows the
 * shop's hero (D-242).
 */
import { Alert, Button, Card, Group, NativeSelect, Stack, Switch, Text, TextInput, Textarea, Title } from '@mantine/core';
import { useForm } from '@mantine/form';
import { useQueryClient } from '@tanstack/react-query';
import { EditPage } from '../components/EditPage';
import { BakeryLoader } from '../components/BakeryLoader';
import { HeroIconsPicker } from '../components/HeroIconsPicker';
import { useOnline } from '../components/OfflineBanner';
import { showSaved } from '../components/savedToast';
import {
  BLOG_HOME_BUTTONS_MAX,
  BLOG_LIMITS,
  isHttpsUrl,
  type BlogCategoryRecord,
  type BlogFeatured,
  type BlogHome,
  type BlogHomeBackground,
  type BlogHomeButton,
  type BlogHomeDestination,
  type BlogHomeDraft,
  type PostRecord,
} from '../logic/blogContracts';
import { DEFAULT_HERO_ICONS, type HeroIcons } from '../logic/heroIcons';
import { STATUS_COLOR } from '../theme/shopTheme';
import { useBlogAdminContext } from './BlogAdminShell';
import { useBlogSave } from './useBlogSave';
import { blogErrorText, saveHome, useBlog } from './blogAdminApi';
import { withSiteUpdate } from './postForm';
import { BackToMore } from '../admin/settings/BackToMore';
import { PostCover } from './PostCover';

interface HomeValues {
  eyebrow: string;
  heading: string;
  text: string;
  imageFileId: string;
  imageUrl: string;
  iconsOn: boolean;
  icons: HeroIcons;
  buttons: BlogHomeButton[];
  featured: BlogFeatured;
  background: BlogHomeBackground;
}

const pickerIcons = (icons: readonly HeroIcons[number][]): HeroIcons => [
  icons[0] ?? DEFAULT_HERO_ICONS[0],
  icons[1] ?? DEFAULT_HERO_ICONS[1],
  icons[2] ?? DEFAULT_HERO_ICONS[2],
];

const valuesOf = (home: BlogHome): HomeValues => ({
  eyebrow: home.eyebrow,
  heading: home.heading,
  text: home.text,
  imageFileId: home.imageFileId,
  imageUrl: home.imageUrl,
  iconsOn: home.icons.length > 0,
  icons: pickerIcons(home.icons),
  buttons: home.buttons.map((button) => ({ ...button })),
  featured: { ...home.featured },
  background: home.background,
});

const draftOf = (values: HomeValues): BlogHomeDraft => ({
  eyebrow: values.eyebrow,
  heading: values.heading,
  text: values.text,
  imageFileId: values.imageFileId,
  icons: values.iconsOn ? [...values.icons] : [],
  buttons: values.buttons.map((button) => ({
    label: button.label,
    destination: button.destination,
    blogCategoryId: button.destination === 'category' ? button.blogCategoryId : '',
    url: button.destination === 'web' ? button.url : '',
  })),
  featured: { ...values.featured },
  background: values.background,
});

const NO_FEATURED = '';

/** Published posts, newest first, and the saved pick even if it has since gone back to a draft (BLOG-27). */
function featuredOptions(posts: readonly PostRecord[], picked: string) {
  const published = posts
    .filter((post) => post.status === 'published')
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .map((post) => ({ value: post.postId, label: post.title }));
  const draft = picked && !published.some((option) => option.value === picked) ? posts.find((post) => post.postId === picked) : undefined;
  return [
    { value: NO_FEATURED, label: 'None' },
    ...(draft ? [{ value: draft.postId, label: `${draft.title} (not published, so hidden)` }] : []),
    ...published,
  ];
}

/** One select for where a button goes: each category, then the newest posts, the shop and a web address. */
const destinationValue = (button: BlogHomeButton) => (button.destination === 'category' ? `category:${button.blogCategoryId}` : button.destination);

function destinationFrom(value: string): { destination: BlogHomeDestination; blogCategoryId: string } {
  if (value.startsWith('category:')) return { destination: 'category', blogCategoryId: value.slice('category:'.length) };
  const destination = value === 'shop' || value === 'web' ? value : 'latest';
  return { destination, blogCategoryId: '' };
}

const NEW_BUTTON: BlogHomeButton = { label: '', destination: 'latest', blogCategoryId: '', url: '' };

export function HomeScreen() {
  const { shopId } = useBlogAdminContext();
  const blog = useBlog(shopId);
  if (blog.isPending) return <BakeryLoader name="Loading Home page" />;
  if (blog.isError && !blog.data) {
    return (
      <Stack gap="md">
        <BackToMore />
        <Alert color={STATUS_COLOR.error} title="Couldn’t load Home page">
          <Stack gap="sm" align="flex-start">
            <Text size="sm">{blogErrorText(blog.error)}</Text>
            <Button variant="light" onClick={() => void blog.refetch()}>
              Try again
            </Button>
          </Stack>
        </Alert>
      </Stack>
    );
  }
  return <HomeForm shopId={shopId} home={blog.data.home} categories={blog.data.categories} posts={blog.data.posts} />;
}

interface HomeFormProps {
  shopId: string;
  home: BlogHome;
  categories: readonly BlogCategoryRecord[];
  posts: readonly PostRecord[];
}

function HomeForm({ shopId, home, categories, posts }: HomeFormProps) {
  const queryClient = useQueryClient();
  const online = useOnline();
  const form = useForm<HomeValues>({
    initialValues: valuesOf(home),
    validate: {
      heading: (value) => (value.trim() === '' ? 'Add a heading.' : null),
      buttons: {
        url: (value, values, path) => {
          const at = Number(path.split('.')[1]);
          const button = values.buttons[at];
          if (!button || button.destination !== 'web') return null;
          const url = value.trim();
          if (url === '') return button.label.trim() === '' ? null : 'Add the web address the button goes to.';
          return isHttpsUrl(url) ? null : 'Use a full web address that starts with https://';
        },
      },
    },
  });
  const save = useBlogSave({
    shopId,
    scope: ['home'],
    what: () => 'the Home page',
    mutationFn: (values: HomeValues) => saveHome(queryClient, shopId, draftOf(values)),
    onSuccess: (list, _values, here) => {
      showSaved(withSiteUpdate('Home page saved', list.siteUpdate));
      if (!here) return;
      form.setInitialValues(valuesOf(list.home));
      form.reset();
    },
  });
  const destinations = [
    ...categories.map((category) => ({ value: `category:${category.blogCategoryId}`, label: `Category: ${category.name}` })),
    { value: 'latest', label: 'See what’s new (your newest posts)' },
    { value: 'shop', label: 'Your shop' },
    { value: 'web', label: 'A web address' },
  ];
  return (
    <EditPage
      back={<BackToMore />}
      title="Home page"
      description={<Text c="dimmed">The top of your blog’s front page. Your shop’s own top stays as it is.</Text>}
      save={{ label: 'Save', onSubmit: form.onSubmit((values) => save.mutate(values)), dirty: form.isDirty(), saving: save.saving, disabled: !online }}
      feedback={
        save.isError && (
          <Alert color={STATUS_COLOR.error} title="Couldn’t save Home page">
            <Text size="sm" style={{ overflowWrap: 'anywhere' }}>
              {blogErrorText(save.error)}
            </Text>
          </Alert>
        )
      }
    >
      <TextInput
        label="Eyebrow"
        description="A short line in script above the heading. Leave it blank to skip it."
        maxLength={BLOG_LIMITS.homeEyebrow}
        {...form.getInputProps('eyebrow')}
      />
      <TextInput label="Heading" description="The big title at the top." maxLength={BLOG_LIMITS.homeHeading} {...form.getInputProps('heading')} />
      <Textarea
        label="Content"
        description="A sentence or two under the heading."
        autosize
        minRows={3}
        maxLength={BLOG_LIMITS.homeText}
        {...form.getInputProps('text')}
      />
      <PostCover
        shopId={shopId}
        label="Hero photo"
        description="Shown beside the words. Leave it empty for words only."
        alt="Hero photo"
        value={{ fileId: form.values.imageFileId, url: form.values.imageUrl }}
        onChange={({ fileId, url }) => form.setValues({ imageFileId: fileId, imageUrl: url })}
      />
      <Switch
        label="Accent background"
        description="Fills the top with the light accent color your post headings use. Nice when there’s no photo."
        checked={form.values.background === 'accent'}
        onChange={(event) => form.setFieldValue('background', event.currentTarget.checked ? 'accent' : 'plain')}
      />
      <Stack gap="sm">
        <Switch
          label="Show icons"
          description="Three faint icons around the top, like the arc behind your shop’s top."
          {...form.getInputProps('iconsOn', { type: 'checkbox' })}
        />
        {form.values.iconsOn && <HeroIconsPicker label="Home page icons" value={form.values.icons} onChange={(icons) => form.setFieldValue('icons', icons)} />}
      </Stack>
      <Stack gap="sm">
        <div>
          <Title order={2} size="h4">
            Buttons
          </Title>
          <Text size="sm" c="dimmed">
            Up to {BLOG_HOME_BUTTONS_MAX} under the words. The first is filled, the second outlined. A button with no words isn’t shown.
          </Text>
        </div>
        {form.values.buttons.map((button, at) => (
          <Card key={at} withBorder padding="md">
            <Stack gap="sm">
              <TextInput
                label={`Button ${at + 1} words`}
                maxLength={BLOG_LIMITS.buttonLabel}
                {...form.getInputProps(`buttons.${at}.label`)}
              />
              <NativeSelect
                label={`Button ${at + 1} goes to`}
                data={destinations}
                value={destinationValue(button)}
                onChange={(event) => {
                  const next = destinationFrom(event.currentTarget.value);
                  form.setFieldValue(`buttons.${at}.destination`, next.destination);
                  form.setFieldValue(`buttons.${at}.blogCategoryId`, next.blogCategoryId);
                }}
              />
              {button.destination === 'web' && (
                <TextInput
                  label={`Button ${at + 1} web address`}
                  description="Starts with https://"
                  type="url"
                  inputMode="url"
                  maxLength={BLOG_LIMITS.buttonUrl}
                  {...form.getInputProps(`buttons.${at}.url`)}
                />
              )}
              <Group>
                <Button size="compact-sm" variant="subtle" color={STATUS_COLOR.error} onClick={() => form.removeListItem('buttons', at)}>
                  Remove button {at + 1}
                </Button>
              </Group>
            </Stack>
          </Card>
        ))}
        {form.values.buttons.length < BLOG_HOME_BUTTONS_MAX && (
          <Group>
            <Button size="compact-sm" variant="default" onClick={() => form.insertListItem('buttons', { ...NEW_BUTTON })}>
              Add button
            </Button>
          </Group>
        )}
      </Stack>
      <Card withBorder padding="md" component="section" aria-labelledby="home-featured">
        <Stack gap="sm">
          <div>
            <Title order={2} size="h4" id="home-featured">
              Featured story
            </Title>
            <Text size="sm" c="dimmed">
              One post shown large in its own section, right under the top, with a few words to introduce it. It isn’t repeated in your newest posts.
            </Text>
          </div>
          <NativeSelect
            label="Featured post"
            description="Only a published post is shown. Pick None to leave the section out."
            data={featuredOptions(posts, form.values.featured.postId)}
            {...form.getInputProps('featured.postId')}
          />
          <TextInput
            label="Featured eyebrow"
            description="A short line in script above the section’s heading. Leave it blank to skip it."
            maxLength={BLOG_LIMITS.homeEyebrow}
            {...form.getInputProps('featured.eyebrow')}
          />
          <TextInput
            label="Featured heading"
            description="Left blank, it reads “A good place to begin”."
            maxLength={BLOG_LIMITS.homeHeading}
            {...form.getInputProps('featured.heading')}
          />
          <Textarea
            label="Featured introduction"
            description="A sentence or two about why to start here. Optional."
            autosize
            minRows={2}
            maxLength={BLOG_LIMITS.homeText}
            {...form.getInputProps('featured.text')}
          />
        </Stack>
      </Card>
    </EditPage>
  );
}
