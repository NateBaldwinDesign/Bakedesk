/**
 * Web addresses the baker types for links on customer pages and the blog. Only `https://` with a real host name is
 * accepted; anything else (other schemes, spaces, quotes) is refused. A pattern, as Apps Script has no `URL`.
 */
export const WEB_ADDRESS_MAX = 500;

const HTTPS_URL = /^https:\/\/[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+(?::\d{1,5})?(?:[/?#][^\s"'<>\\]*)?$/;

export const isHttpsUrl = (text: string): boolean => text.length <= WEB_ADDRESS_MAX && HTTPS_URL.test(text);
