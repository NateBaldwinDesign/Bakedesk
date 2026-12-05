import { ModalsProvider } from '@mantine/modals';

/** The admin's confirm dialogs. `modals.*` calls reach it through window events, so it loads after the first screen. */
export function AdminModals() {
  return <ModalsProvider />;
}
