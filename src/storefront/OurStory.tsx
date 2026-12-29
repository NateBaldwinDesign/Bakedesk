/**
 * The shop's Our story words and photo, as the storefront, the landing page and the blog's front page show them, and
 * the Read our full story button when the baker set a Full story link (BLOG-26). Plain parts only, so the blog's
 * pre-rendered pages can show it too.
 */
import { Button, Image, Stack, Text } from '@mantine/core';
import { isHttpsUrl } from '../logic/webAddress';
import classes from './Storefront.module.css';

export const FULL_STORY_LABEL = 'Read our full story';

export function OurStory({ aboutText, aboutImageUrl, aboutLinkUrl = '' }: { aboutText: string; aboutImageUrl: string; aboutLinkUrl?: string }) {
  const link = isHttpsUrl(aboutLinkUrl) ? aboutLinkUrl : '';
  return (
    <div className={aboutImageUrl ? classes.about : undefined}>
      {aboutImageUrl && <Image src={aboutImageUrl} alt="" radius="lg" loading="lazy" />}
      <Stack gap="lg" align="flex-start" className={classes.readable}>
        <Text className={`${classes.prose} ${classes.lead}`}>{aboutText}</Text>
        {link && (
          <Button component="a" href={link} variant="outline">
            {FULL_STORY_LABEL}
          </Button>
        )}
      </Stack>
    </div>
  );
}
