/**
 * YouTube videos in posts (BLOG-10, D-235). The writing stores only `<div data-video="ID">`; the build turns each one
 * with a valid ID into YouTube's privacy-enhanced player, so a post can never carry any other frame.
 */
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const YOUTUBE_HOSTS = ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'];

export const isVideoId = (id: string) => VIDEO_ID.test(id);

/** The video's ID from a YouTube link the baker pastes (watch, share, Shorts, live or embed), or null. */
export function youtubeId(link: string): string | null {
  let url: URL;
  try {
    url = new URL(link.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  const parts = url.pathname.split('/').filter(Boolean);
  let id: string | null | undefined = null;
  if (url.hostname === 'youtu.be') id = parts[0];
  else if (YOUTUBE_HOSTS.includes(url.hostname)) {
    if (parts[0] === 'watch') id = url.searchParams.get('v');
    else if (parts[0] === 'shorts' || parts[0] === 'embed' || parts[0] === 'live') id = parts[1];
  }
  return id && isVideoId(id) ? id : null;
}

export const videoEmbedUrl = (id: string) => `https://www.youtube-nocookie.com/embed/${id}`;
