import { useEffect, useRef, useState } from 'react';
import { ActionIcon, AspectRatio, Box, Group, Stack, VisuallyHidden } from '@mantine/core';
import { useReducedMotion } from '@mantine/hooks';
import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react';
import type { GoodIconKind } from '../logic/goodIcon';
import { DrivePhoto } from './DrivePhoto';
import { GoodPhotoStandIn } from './GoodPhotoStandIn';
import classes from './GoodPhotoGallery.module.css';

interface Props {
  name: string;
  urls: readonly string[];
  kind: GoodIconKind;
}

export function GoodPhotoGallery({ name, urls, kind }: Props) {
  if (urls.length < 2) {
    return (
      <AspectRatio ratio={4 / 3} className={classes.frame}>
        {urls[0] ? <DrivePhoto src={urls[0]} alt={name} radius="md" /> : <GoodPhotoStandIn kind={kind} iconSize={80} />}
      </AspectRatio>
    );
  }
  return <PhotoSlides key={JSON.stringify([name, urls])} name={name} urls={urls} />;
}

function PhotoSlides({ name, urls }: Pick<Props, 'name' | 'urls'>) {
  const viewport = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const [active, setActive] = useState(0);
  const [visited, setVisited] = useState<ReadonlySet<number>>(() => new Set([0, 1]));
  const reducedMotion = useReducedMotion();
  const select = (index: number) => {
    position.current = index;
    setActive(index);
    setVisited((old) => old.has(index) && (index === urls.length - 1 || old.has(index + 1))
      ? old : new Set([...old, index, Math.min(index + 1, urls.length - 1)]));
  };
  const goTo = (index: number) => {
    const bounded = Math.max(0, Math.min(urls.length - 1, index));
    select(bounded);
    viewport.current?.scrollTo({ left: bounded * viewport.current.clientWidth, behavior: reducedMotion ? 'instant' : 'smooth' });
  };

  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const observer = new ResizeObserver(() => {
      element.scrollTo({ left: position.current * element.clientWidth, behavior: 'instant' });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <Stack gap="xs">
      <Box pos="relative">
        <Box
          ref={viewport}
          className={classes.track}
          role="group"
          aria-roledescription="carousel"
          aria-label={`${name} photos`}
          tabIndex={0}
          onScroll={(event) => {
            const element = event.currentTarget;
            if (element.clientWidth) select(Math.max(0, Math.min(urls.length - 1, Math.round(element.scrollLeft / element.clientWidth))));
          }}
          onKeyDown={(event) => {
            const index = event.key === 'ArrowLeft' ? active - 1 : event.key === 'ArrowRight' ? active + 1
              : event.key === 'Home' ? 0 : event.key === 'End' ? urls.length - 1 : null;
            if (index === null) return;
            event.preventDefault();
            goTo(index);
          }}
        >
          {urls.map((url, index) => (
            <AspectRatio
              key={url} ratio={4 / 3} className={classes.slide} role="group"
              aria-label={`Photo ${index + 1} of ${urls.length}`} aria-hidden={index !== active}
            >
              {visited.has(index) ? <DrivePhoto src={url} alt={`${name}, photo ${index + 1} of ${urls.length}`} radius="md" /> : <Box />}
            </AspectRatio>
          ))}
        </Box>
        <Group className={classes.arrows} justify="space-between" wrap="nowrap">
          <ActionIcon variant="default" size={44} aria-label="Previous photo" disabled={active === 0} onClick={() => goTo(active - 1)}>
            <IconChevronLeft size={18} aria-hidden />
          </ActionIcon>
          <ActionIcon variant="default" size={44} aria-label="Next photo" disabled={active === urls.length - 1} onClick={() => goTo(active + 1)}>
            <IconChevronRight size={18} aria-hidden />
          </ActionIcon>
        </Group>
      </Box>
      <Group gap={0} wrap="nowrap" justify="center">
        {urls.map((url, index) => (
          <ActionIcon
            key={url} variant="subtle" size={44}
            aria-label={`Show photo ${index + 1} of ${urls.length}`}
            aria-current={index === active ? 'true' : undefined}
            onClick={() => goTo(index)}
          >
            <Box component="span" className={classes.dot} data-active={index === active || undefined} />
          </ActionIcon>
        ))}
      </Group>
      <VisuallyHidden role="status" aria-label="Photo position" aria-live="polite" aria-atomic="true">Photo {active + 1} of {urls.length}</VisuallyHidden>
    </Stack>
  );
}
