/**
 * The blog's pages below the header, built into plain HTML when the site deploys (BLOG-01, BLOG-03, D-227, D-230).
 * No JavaScript runs here, so nothing may depend on clicks or effects: links are plain links. The hero, bands, cards
 * and footer are the shop's own, so the blog looks like the same site. The header is separate (`BlogHeader`, D-228).
 */
import { Anchor, AspectRatio, Avatar, Box, Breadcrumbs, Button, Group, Image, List, Stack, Text, Title, Typography } from '@mantine/core';
import { IconArrowRight, IconBrandFacebook, IconBrandPinterest, IconMail } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { BlogIndex, PageSummary, PostSummary, PublicBlogAuthor } from '../logic/blogContracts';
import type { PostRecipe } from '../logic/postRecipe';
import type { StorefrontData } from '../logic/storefrontContracts';
import { dayLabel, PostCard, postDay } from '../storefront/PostCard';
import { Band } from '../storefront/Band';
import { FULL_STORY_LABEL, OurStory } from '../storefront/OurStory';
import { NEW_TAB, NewTabMark } from '../components/NewTabMark';
import { footerLinks } from '../siteMenu';
import classes from '../storefront/Storefront.module.css';
import { DEFAULT_SHOP_THEME } from '../theme/generated/defaultTheme';
import blog from './Blog.module.css';
import { BLOG_LATEST_ID, BlogHero } from './BlogHero';
import { CategoryCard, CategoryHeading, categoryHref } from './categoryParts';
import { FeaturedPost } from './FeaturedStory';
import { JumpToRecipe, RecipeCard } from './RecipeCard';
import { CONTENTS_MIN_HEADINGS, DISCLOSURE_TEXT, keepReading, postAuthor, shareLinks, updatedDay, type PostHeading } from './postParts';
import { POST_AUTHOR_ID } from './seo';

/** What every blog page knows about the site. */
export interface BlogSiteProps {
  data: StorefrontData;
  /** The shop's address, for the footer link (`site.config.json` `shopOrigin`). */
  shopUrl: string;
  /** The year for the footer, passed in so a page renders the same way every time. */
  year: number;
  /** True when the shop has About words, so the author page exists. */
  hasAbout: boolean;
  /** The published Our story page's address, or empty without one (PAGES-01). */
  storyUrl: string;
}

export const BLOG_ABOUT_PATH = '/blog/about/';
/** The site's privacy page (BLOG-23), linked in every blog page's footer. */
export const BLOG_PRIVACY_PATH = '/blog/privacy/';
/** Google's own pages readers are sent to about its ads (BLOG-23, D-251). */
export const GOOGLE_PARTNER_SITES_URL = 'https://policies.google.com/technologies/partner-sites';
export const GOOGLE_AD_SETTINGS_URL = 'https://myadcenter.google.com/';
export { categoryHref };

/** How many of the newest posts the blog's front page shows; older ones are on their category's page (BLOG-17). */
export const LATEST_POST_COUNT = 6;

/** Stands in for the post's cleaned HTML until the build puts it in (no `dangerouslySetInnerHTML`, D-230). */
export const POST_BODY_MARKER = 'BAKEDESK-POST-BODY-GOES-HERE';

function BlogFooter({ data, shopUrl, year, storyUrl }: BlogSiteProps) {
  const links = footerLinks({
    site: 'blog',
    shopOrigin: shopUrl.replace(/\/$/, ''),
    blog: '/blog/',
    storyUrl,
  });
  return (
    <Band component="footer" raised>
      <Group justify="space-between" wrap="wrap" gap="sm">
        <Text size="sm" c="dimmed" className={classes.wrap}>
          © {year} {data.shop.name}
        </Text>
        <Group gap="lg" wrap="wrap">
          {links.map((link) => (
            <Anchor key={link.label} href={link.href} size="sm" {...(link.newTab ? NEW_TAB : {})}>
              {link.label}
              {link.newTab && <NewTabMark />}
            </Anchor>
          ))}
          {/* The blog's own admin, on this domain (D-255). */}
          <Anchor href="/admin" size="sm">
            Baker sign-in
          </Anchor>
        </Group>
      </Group>
    </Band>
  );
}

function BlogPage({ site, children }: { site: BlogSiteProps; children: ReactNode }) {
  return (
    <>
      <main>{children}</main>
      <BlogFooter {...site} />
    </>
  );
}

/** Links to each category that has posts; the current one is marked. */
function CategoryLinks({ categories, current, label = 'Categories' }: { categories: BlogIndex['categories']; current?: string; label?: string }) {
  if (categories.length === 0) return null;
  return (
    <nav aria-label={label} className={blog.categories}>
      <a href="/blog/" className={blog.categoryLink} aria-current={current === undefined ? 'page' : undefined}>
        All posts
      </a>
      {categories.map((category) => (
        <a
          key={category.slug}
          href={categoryHref(category.slug)}
          className={blog.categoryLink}
          aria-current={current === category.slug ? 'page' : undefined}
        >
          {category.name}
        </a>
      ))}
    </nav>
  );
}

/** Post cards. Pass `categories` where posts from different categories sit together, so each card names its own (BLOG-29). */
function PostGrid({ posts, categories }: { posts: readonly PostSummary[]; categories?: BlogIndex['categories'] }) {
  const name = (slug: string) => categories?.find((category) => category.slug === slug)?.name;
  return (
    <Box className={classes.goodGrid}>
      {posts.map((post) => (
        <PostCard key={post.slug} post={{ ...post, categoryName: name(post.categorySlug) }} />
      ))}
    </Box>
  );
}

/** Categories readers can open: only those with at least one post, so no page is empty. */
export const usedCategories = (index: BlogIndex) =>
  index.categories.filter((category) => index.posts.some((post) => post.categorySlug === category.slug));

const postCount = (index: BlogIndex, slug: string) => index.posts.filter((post) => post.categorySlug === slug).length;

/** A section's heading in the shop's display type, with an optional script label above it. */
function SectionHead({ id, eyebrow, title }: { id: string; eyebrow?: string; title: string }) {
  return (
    <div className={classes.sectionHead}>
      {eyebrow && <Text className={classes.eyebrow}>{eyebrow}</Text>}
      <Title order={2} id={id} className={`${classes.display} ${classes.sectionTitle} ${classes.wrap}`}>
        {title}
      </Title>
    </div>
  );
}

/** The Featured story's post, while it's in the published list (BLOG-27). */
const featuredPost = (index: BlogIndex) => {
  const slug = index.home.featured?.slug;
  return slug ? index.posts.find((post) => post.slug === slug) : undefined;
};

/**
 * The blog's front page: the blog's own top, the Featured story (BLOG-27), a card for each category with posts, then the
 * newest posts (BLOG-17), then the shop's Our story when it has one (BLOG-26). The sections take turns being raised.
 */
export function BlogHome({ site, index }: { site: BlogSiteProps; index: BlogIndex }) {
  const categories = usedCategories(index);
  const featured = index.home.featured;
  const picked = featuredPost(index);
  const latest = index.posts.filter((post) => post !== picked).slice(0, LATEST_POST_COUNT);
  const targets = {
    shopUrl: site.shopUrl,
    categorySlugs: categories.map((category) => category.slug),
    hasLatest: latest.length > 0,
  };
  let sections = 0;
  const nextRaised = () => sections++ % 2 === 0;
  return (
    <BlogPage site={site}>
      <BlogHero home={index.home} targets={targets} />
      {featured && picked && (
        <Band raised={nextRaised()} separator>
          <Stack component="section" gap="lg" aria-labelledby="blog-featured">
            <Stack gap="sm">
              <SectionHead id="blog-featured" eyebrow={featured.eyebrow} title={featured.heading} />
              {featured.text && <Text className={`${classes.readable} ${classes.wrap}`}>{featured.text}</Text>}
            </Stack>
            <FeaturedPost post={picked} categoryName={index.categories.find((category) => category.slug === picked.categorySlug)?.name ?? ''} />
          </Stack>
        </Band>
      )}
      {index.posts.length === 0 ? (
        <Band separator>
          <Stack gap="lg">
            <Title order={2}>Posts on the way</Title>
            <Text className={classes.readable}>Stories, recipes and homesteading notes are on their way. Check back soon.</Text>
          </Stack>
        </Band>
      ) : (
        <>
          {categories.length > 0 && (
            <Band raised={nextRaised()} separator>
              <Stack component="section" gap="md" aria-labelledby="blog-categories">
                <SectionHead id="blog-categories" eyebrow="Browse by interest" title="Categories" />
                <Box className={classes.goodGrid}>
                  {categories.map((category) => (
                    <CategoryCard key={category.slug} category={category} count={postCount(index, category.slug)} />
                  ))}
                </Box>
              </Stack>
            </Band>
          )}
          {latest.length > 0 && (
            <Band raised={nextRaised()} separator>
              <Stack component="section" gap="md" aria-labelledby={BLOG_LATEST_ID}>
                <SectionHead id={BLOG_LATEST_ID} eyebrow="See what’s new" title="Latest posts" />
                <PostGrid posts={latest} categories={index.categories} />
              </Stack>
            </Band>
          )}
        </>
      )}
      {site.hasAbout && (
        <Band raised={nextRaised()} separator>
          <Stack component="section" gap="md" aria-labelledby="blog-our-story">
            <SectionHead id="blog-our-story" eyebrow="Who we are" title="About" />
            <OurStory aboutText={site.data.shop.aboutText} aboutImageUrl={site.data.shop.aboutImageUrl} storyUrl={site.storyUrl} />
          </Stack>
        </Band>
      )}
    </BlogPage>
  );
}

/** One category's page: its heading, then every post in it as a card, then links to the other categories (BLOG-17). */
export function BlogCategoryPage({ site, index, slug }: { site: BlogSiteProps; index: BlogIndex; slug: string }) {
  const category = index.categories.find((item) => item.slug === slug) ?? { slug, name: 'Posts', description: '', coverUrl: '', icons: [], headingStyle: 'page' as const, invitation: '' };
  const posts = index.posts.filter((post) => post.categorySlug === slug);
  const others = usedCategories(index);
  return (
    <BlogPage site={site}>
      <CategoryHeading category={category} count={posts.length} theme={site.data.theme ?? DEFAULT_SHOP_THEME} />
      <Band separator>
        <Stack gap="section">
          <PostGrid posts={posts} />
          {others.length > 1 && (
            <Stack component="section" gap="md" aria-labelledby="blog-other-categories">
              <Title order={2} size="h4" id="blog-other-categories">
                More from the blog
              </Title>
              <CategoryLinks categories={others} current={slug} label="Other categories" />
            </Stack>
          )}
        </Stack>
      </Band>
    </BlogPage>
  );
}

const SHARE_ICONS = {
  Pinterest: IconBrandPinterest,
  Facebook: IconBrandFacebook,
  Email: IconMail,
} as const;
/** Short button words, as recipe blogs use, with a full name for screen readers. */
const SHARE_WORDS = {
  Pinterest: { text: 'Pin', label: 'Pin on Pinterest' },
  Facebook: { text: 'Share', label: 'Share on Facebook' },
  Email: { text: 'Email', label: 'Share by email' },
} as const;

/** Where the post sits: Blog, then its category. Google gets the same trail as structured data. */
function PostBreadcrumbs({ category }: { category?: BlogIndex['categories'][number] }) {
  return (
    <nav aria-label="Breadcrumb">
      <Breadcrumbs separator="›" separatorMargin={6}>
        <Anchor href="/blog/" size="sm">
          Blog
        </Anchor>
        {category && (
          <Anchor href={categoryHref(category.slug)} size="sm">
            {category.name}
          </Anchor>
        )}
      </Breadcrumbs>
    </nav>
  );
}

/** "By Annathan Farms · December 1, 2026 · Updated December 20, 2026", or by the post's own author (BLOG-AUTHORS-01). */
function Byline({ site, post, picked }: { site: BlogSiteProps; post: PostSummary; picked: PublicBlogAuthor | undefined }) {
  const day = postDay(post);
  const updated = updatedDay(post, day);
  const name = picked?.name ?? site.data.shop.name;
  // An author with no words has no section below to jump to.
  const authorHref = picked ? picked.text && `#${POST_AUTHOR_ID}` : site.hasAbout && BLOG_ABOUT_PATH;
  return (
    <Text size="sm" className={classes.wrap}>
      By {authorHref ? <Anchor href={authorHref} inherit>{name}</Anchor> : name}
      {day && (
        <>
          {' · '}
          <time dateTime={day}>{dayLabel(day)}</time>
        </>
      )}
      {updated && (
        <>
          {' · Updated '}
          <time dateTime={updated}>{dayLabel(updated)}</time>
        </>
      )}
    </Text>
  );
}

/** Links to the post's main headings, for long guides; shown only when there are enough of them. */
function Contents({ headings }: { headings: readonly PostHeading[] }) {
  if (headings.length < CONTENTS_MIN_HEADINGS) return null;
  return (
    <Box component="nav" aria-labelledby="post-contents" className={blog.contents}>
      <Title order={2} size="h4" id="post-contents">
        In this post
      </Title>
      <List type="ordered" spacing="xs" mt="sm">
        {headings.map((heading) => (
          <List.Item key={heading.id}>
            <Anchor href={`#${heading.id}`} className={classes.wrap}>
              {heading.text}
            </Anchor>
          </List.Item>
        ))}
      </List>
    </Box>
  );
}

function ShareRow({ url, post }: { url: string; post: PostSummary }) {
  return (
    <Group gap="sm" wrap="wrap" aria-label="Share this post" role="group">
      {shareLinks(url, post.title, post.coverUrl).map((link) => {
        const Icon = SHARE_ICONS[link.name];
        return (
          <Button
            key={link.name}
            component="a"
            href={link.href}
            variant="default"
            size="compact-sm"
            aria-label={SHARE_WORDS[link.name].label}
            leftSection={<Icon size={16} aria-hidden />}
            {...(link.name === 'Email' ? {} : { target: '_blank', rel: 'noopener' })}
          >
            {SHARE_WORDS[link.name].text}
          </Button>
        );
      })}
    </Group>
  );
}

/** About the author (BLOG-14): a full-width section like the shop's About, with words and a photo the baker picks. */
function AuthorSection({ site, name, author }: { site: BlogSiteProps; name: string; author: { text: string; imageUrl: string } }) {
  if (!author.text) return null;
  return (
    <Band separator>
      <Stack component="section" gap="md" aria-labelledby={POST_AUTHOR_ID}>
        <div className={classes.sectionHead}>
          <Text className={classes.eyebrow}>About the author</Text>
          <Title order={2} id={POST_AUTHOR_ID} className={`${classes.display} ${classes.sectionTitle} ${classes.wrap}`}>
            {name}
          </Title>
        </div>
        <div className={author.imageUrl ? classes.about : undefined}>
          {author.imageUrl && <Image src={author.imageUrl} alt="" radius="lg" loading="lazy" />}
          <Stack gap="md" className={classes.readable}>
            <Text className={`${classes.prose} ${classes.lead} ${classes.wrap}`}>{author.text}</Text>
            {/* Our story once it's published, else the short About page (PAGES-01). */}
            {(site.storyUrl || site.hasAbout) && <Anchor href={site.storyUrl || BLOG_ABOUT_PATH}>More about us</Anchor>}
          </Stack>
        </div>
      </Stack>
    </Band>
  );
}

export interface BlogPostPageProps {
  site: BlogSiteProps;
  index: BlogIndex;
  post: PostSummary;
  /** The post's full address, for the share links. */
  url: string;
  /** The post's main headings, for the table of contents (BLOG-08). */
  headings: readonly PostHeading[];
  /** The post's recipe card, when it has one (BLOG-24). */
  recipe?: PostRecipe | null;
  /** The writing itself, for the blog admin's preview (PREVIEW-01). The build leaves it out and puts the HTML in after. */
  body?: ReactNode;
}

export function BlogPostPage({ site, index, post, url, headings, recipe = null, body = POST_BODY_MARKER }: BlogPostPageProps) {
  const category = index.categories.find((item) => item.slug === post.categorySlug);
  const more = keepReading(index, post);
  const picked = index.authors.find((item) => item.id === post.authorId);
  const author = postAuthor(index.author, site.data.shop, picked);
  return (
    <BlogPage site={site}>
      <article>
        {/* The post's heading band, tinted with the shop's accent so it stands apart from the writing (BLOG-08). */}
        <Band pageHeading>
          <Stack gap="md" className={blog.article} mx="auto">
            <PostBreadcrumbs category={category} />
            <Title order={1} className={classes.wrap}>
              {post.title}
            </Title>
            <Group gap="sm" wrap="nowrap">
              {author.imageUrl && <Avatar src={author.imageUrl} alt="" size="md" />}
              <Byline site={site} post={post} picked={picked} />
            </Group>
            {recipe && <JumpToRecipe />}
            <ShareRow url={url} post={post} />
          </Stack>
        </Band>
        <Band>
          <Stack gap="lg" className={blog.article} mx="auto">
            {post.disclosure && (
              <Text size="sm" c="dimmed" fs="italic">
                {DISCLOSURE_TEXT}
              </Text>
            )}
            {post.coverUrl && (
              <AspectRatio ratio={3 / 2}>
                <Image src={post.coverUrl} alt={post.coverAlt} radius="lg" />
              </AspectRatio>
            )}
            <Contents headings={headings} />
            <Typography>
              <div className={blog.postBody} data-post-body="">
                {body}
              </div>
            </Typography>
            {recipe && <RecipeCard recipe={recipe} />}
          </Stack>
        </Band>
      </article>
      <AuthorSection site={site} name={picked?.name ?? site.data.shop.name} author={author} />
      {/* Keep reading (BLOG-29): more from the same category, then the way to the whole category. */}
      <Band raised separator>
        <Stack gap="lg">
          {more.length > 0 && (
            <>
              <Title order={2}>Keep reading</Title>
              <PostGrid posts={more} />
            </>
          )}
          {category ? (
            <Anchor href={categoryHref(category.slug)} fw={700} className={classes.wrap}>
              {`More from ${category.name}`}
              <IconArrowRight size={18} stroke={2} aria-hidden className={blog.moreArrow} />
            </Anchor>
          ) : (
            <Anchor href="/blog/">See all posts</Anchor>
          )}
        </Stack>
      </Band>
    </BlogPage>
  );
}

export function BlogAboutPage({ site }: { site: BlogSiteProps }) {
  const { shop } = site.data;
  return (
    <BlogPage site={site}>
      <Band>
        <Stack gap="lg" className={classes.readable} mx="auto">
          <Title order={1} className={classes.wrap}>
            About {shop.name}
          </Title>
          {shop.aboutImageUrl && <Image src={shop.aboutImageUrl} alt="" radius="lg" />}
          <Text size="lg" className={`${classes.prose} ${classes.wrap}`}>
            {shop.aboutText}
          </Text>
          {site.storyUrl && (
            <Group>
              <Button component="a" href={site.storyUrl} variant="outline">
                {FULL_STORY_LABEL}
              </Button>
            </Group>
          )}
          <Group gap="lg">
            <Anchor href="/blog/">Read the blog</Anchor>
          </Group>
        </Stack>
      </Band>
    </BlogPage>
  );
}

/**
 * A Page, such as Our story (PAGES-01): its title, cover photo and writing in the same column and styles as a post,
 * with no date, category, recipe or share buttons.
 */
export function BlogStaticPage({ site, page }: { site: BlogSiteProps; page: PageSummary }) {
  return (
    <BlogPage site={site}>
      <article>
        <Band pageHeading>
          <Stack gap="md" className={blog.article} mx="auto">
            <Title order={1} className={classes.wrap}>
              {page.title}
            </Title>
          </Stack>
        </Band>
        <Band>
          <Stack gap="lg" className={blog.article} mx="auto">
            {page.coverUrl && (
              <AspectRatio ratio={3 / 2}>
                <Image src={page.coverUrl} alt={page.coverAlt} radius="lg" />
              </AspectRatio>
            )}
            <Typography>
              <div className={blog.postBody} data-post-body="">
                {POST_BODY_MARKER}
              </div>
            </Typography>
            <Group gap="lg">
              <Anchor href="/blog/">Read the blog</Anchor>
            </Group>
          </Stack>
        </Band>
      </article>
    </BlogPage>
  );
}

function PrivacySection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Stack gap="xs">
      <Title order={2}>{title}</Title>
      {children}
    </Stack>
  );
}

/**
 * The site's privacy page (BLOG-23), in plain words. The part about Google's ads shows once the baker has saved an
 * AdSense publisher ID, as Google asks for it while it reviews the site, before any ad shows.
 */
export function BlogPrivacyPage({ site, ads }: { site: BlogSiteProps; ads: boolean }) {
  const name = site.data.shop.name;
  const prose = `${classes.prose} ${classes.wrap}`;
  return (
    <BlogPage site={site}>
      <Band>
        <Stack gap="lg" className={classes.readable} mx="auto">
          <Title order={1} className={classes.wrap}>
            Privacy
          </Title>
          <Text size="lg" className={prose}>
            What {name} collects when you visit this site, and what happens to it.
          </Text>
          <PrivacySection title="Your orders">
            <Text className={prose}>
              When you order, your name, contact details and order are kept in {name}’s own Google account. They’re used only for your order and are
              never sold.
            </Text>
          </PrivacySection>
          <PrivacySection title="Visits to the shop">
            <Text className={prose}>
              The shop’s pages use Google Analytics, through Google Tag Manager, to count visits and see which goods people look at. It never gets your
              name, contact details or address.
            </Text>
          </PrivacySection>
          {ads && (
            <PrivacySection title="Ads on the blog">
              <Text className={prose}>
                Some blog posts show ads from Google. Google and its partners may use cookies to show you ads based on your visits to this and other
                websites. Visitors in Europe, the UK and Switzerland are asked first.
              </Text>
              <List spacing="xs">
                <List.Item>
                  <Anchor href={GOOGLE_PARTNER_SITES_URL}>How Google uses information from sites that use its services</Anchor>
                </List.Item>
                <List.Item>
                  <Anchor href={GOOGLE_AD_SETTINGS_URL}>Change or turn off personalized ads</Anchor>
                </List.Item>
              </List>
            </PrivacySection>
          )}
          <PrivacySection title="Videos">
            <Text className={prose}>Videos in posts play from YouTube’s privacy-enhanced mode, which doesn’t keep track of you until you play one.</Text>
          </PrivacySection>
          <Group gap="lg">
            <Anchor href="/blog/">Read the blog</Anchor>
          </Group>
        </Stack>
      </Band>
    </BlogPage>
  );
}
