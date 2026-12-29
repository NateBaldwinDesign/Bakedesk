/**
 * Only the toast area, so the lazy import in `AppProviders` leaves `notifications.show` and its store with the screens
 * that call them (BLOG-21).
 */
export { Notifications } from '@mantine/notifications';
