/**
 * A photo from the baker's Drive that was maybe just uploaded. Drive needs a few seconds to prepare a new picture,
 * so a first request can fail; this tries again a few times, a little later each time, before giving up.
 */
import { useEffect, useState } from 'react';
import { Image, Text, type ImageProps } from '@mantine/core';

/** Waits before each new try, in milliseconds. */
export const DRIVE_PHOTO_RETRIES = [2_000, 4_000, 8_000, 15_000];

/** The same link with a harmless extra value, so the browser asks Drive again instead of reusing the failure. */
const withTry = (src: string, attempt: number) => (attempt === 0 ? src : `${src}${src.includes('?') ? '&' : '?'}try=${attempt}`);

type DrivePhotoProps = Omit<ImageProps, 'src' | 'onError'> & { src: string; alt: string; loading?: 'lazy' | 'eager' };

/** Starts fresh whenever the photo changes. */
export function DrivePhoto(props: DrivePhotoProps) {
  return <RetryingPhoto key={props.src} {...props} />;
}

function RetryingPhoto({ src, alt, ...props }: DrivePhotoProps) {
  const [attempt, setAttempt] = useState(0);
  const [waiting, setWaiting] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => {
      setWaiting(false);
      setAttempt((count) => count + 1);
    }, DRIVE_PHOTO_RETRIES[attempt]);
    return () => clearTimeout(timer);
  }, [waiting, attempt]);

  const onError = () => {
    if (attempt < DRIVE_PHOTO_RETRIES.length) setWaiting(true);
    else setFailed(true);
  };

  if (failed) {
    return (
      <Text size="sm" c="dimmed">
        Couldn’t show this photo. Reload the page to try again.
      </Text>
    );
  }
  return (
    <>
      {waiting && (
        <Text size="sm" c="dimmed" role="status">
          Getting your photo ready…
        </Text>
      )}
      {!waiting && <Image key={attempt} src={withTry(src, attempt)} alt={alt} onError={onError} {...props} />}
    </>
  );
}
