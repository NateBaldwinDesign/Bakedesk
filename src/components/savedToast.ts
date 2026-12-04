/**
 * The one "saved" toast (D-114). A screen names what it saved; `LiveUpdates` adds whether customers can see it yet.
 * Both write to the same toast, so the baker sees one message that changes in place, never a pile of them.
 */
import { notifications } from '@mantine/notifications';
import { STATUS_COLOR } from '../theme/shopTheme';

/** `saved`: admin-only change. `updating`: checking the storefront. `live`: customers see it. `later`: could not check. */
export type SavedPhase = 'saved' | 'updating' | 'live' | 'later';

export const SAVED_TOAST_ID = 'saved';

export const PHASE_TEXT: Record<SavedPhase, string> = {
  saved: '',
  updating: 'Updating your storefront…',
  live: 'Your storefront is up to date.',
  later: 'Your storefront will show it the next time it loads.',
};

const state: { title: string; phase: SavedPhase } = { title: 'Saved', phase: 'saved' };

function render(): void {
  const { title, phase } = state;
  const text = PHASE_TEXT[phase];
  const toast = {
    id: SAVED_TOAST_ID,
    color: STATUS_COLOR.success,
    title: text ? title : undefined,
    message: text || title,
    loading: phase === 'updating',
    autoClose: phase === 'updating' ? false : phase === 'later' ? 8000 : 4000,
    withCloseButton: true,
  };
  // `update` changes a toast already on screen; `show` adds it when it isn't (and does nothing when it is).
  notifications.update(toast);
  notifications.show(toast);
}

/** Starts a new save, before the screen names it. Admin-only saves wait for the screen's own message. */
export function startSave(phase: SavedPhase): void {
  state.title = 'Saved';
  state.phase = phase;
  if (phase !== 'saved') render();
}

/** The screen's message, such as "Brand saved". Keeps whatever the storefront check says. */
export function showSaved(title: string): void {
  state.title = title;
  render();
}

export function setSavedPhase(phase: SavedPhase): void {
  state.phase = phase;
  render();
}

/** An instant save (D-134): the screen already shows the change and the save list sends it, so start a fresh toast. */
export function showInstantSaved(title: string): void {
  startSave('saved');
  showSaved(title);
}
