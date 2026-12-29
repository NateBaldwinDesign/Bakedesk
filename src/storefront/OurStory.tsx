/**
 * The shop's Our story words and photo, as the storefront, the landing page and the blog's front page show them, and
 * the Read our full story button while the blog's Our story page is published (BLOG-26, PAGES-01). Plain parts only, so
 * the blog's pre-rendered pages can show it too.
 */
import { Button, Image, Stack, Text } from '@mantine/core';
import classes from './Storefront.module.css';

export const FULL_STORY_LABEL = 'Read our full story';

/** `storyUrl` is the Our story page's address, built by `storyHref`; empty hides the button. */
export function OurStory({ aboutText, aboutImageUrl, storyUrl = '' }: { aboutText: string; aboutImageUrl: string; storyUrl?: string }) {
  return (
    <div className={aboutImageUrl ? classes.about : undefined}>
      {aboutImageUrl && <Image src={aboutImageUrl} alt="" radius="lg" loading="lazy" />}
      <Stack gap="lg" align="flex-start" className={classes.readable}>
        <Text className={`${classes.prose} ${classes.lead}`}>{aboutText}</Text>
        {storyUrl && (
          <Button component="a" href={storyUrl} variant="outline">
            {FULL_STORY_LABEL}
          </Button>
        )}
      </Stack>
    </div>
  );
}
