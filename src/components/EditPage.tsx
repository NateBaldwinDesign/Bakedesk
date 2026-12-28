import { useContext, useEffect, useRef, type FormEventHandler, type KeyboardEvent, type ReactNode } from 'react';
import { Button, Text, Title } from '@mantine/core';
import { modals } from '@mantine/modals';
import { UNSAFE_DataRouterContext, useBlocker } from 'react-router';
import { STATUS_COLOR } from '../theme/shopTheme';
import classes from './EditPage.module.css';

export interface EditPageSave {
  /** Specific wording, like "Save order". */
  label: string;
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** Something changed since the last save. Save stays greyed out until it does. */
  dirty: boolean;
  saving: boolean;
  /** Extra reason Save can't run, like being offline. */
  disabled?: boolean;
  /** Save can run with nothing changed, like Publish on a saved draft (BLOG-07). */
  ready?: boolean;
  /** A quieter second action beside Save that also saves the form, like "Save draft" (BLOG-07). */
  secondary?: { label: string; onClick: () => void; disabled?: boolean; loading?: boolean };
}

interface EditPageProps {
  back: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Leave out while the page is loading; the page then has no Save button. */
  save?: EditPageSave;
  /** Error and offline messages; shown near the Save button. */
  feedback?: ReactNode;
  children: ReactNode;
  /** Content after the form that saves on its own, like the recipe tab (forms can't nest). */
  after?: ReactNode;
}

/**
 * Every admin page with a Save button (D-080). One Save button: top right on wide screens, and on phones
 * a bar that floats above the tab pill until its own place at the end of the form scrolls into view.
 */
export function EditPage({ back, title, description, save, feedback, children, after }: EditPageProps) {
  const inDataRouter = useContext(UNSAFE_DataRouterContext) !== null;
  const header = useHeaderHeight();
  const content = (
    <>
      {back}
      <div className={classes.header} ref={header}>
        <Title order={1} className={classes.title}>
          {title}
        </Title>
        {save && (
          <div className={classes.save}>
            {save.secondary && (
              <Button
                type="button"
                variant="default"
                className={classes.saveButton}
                onClick={save.secondary.onClick}
                loading={save.secondary.loading}
                disabled={save.saving || save.disabled || save.secondary.disabled}
              >
                {save.secondary.label}
              </Button>
            )}
            <Button
              type="submit"
              className={classes.saveButton}
              loading={save.saving && !save.secondary?.loading}
              disabled={!(save.dirty || save.ready) || save.saving || save.disabled}
            >
              {save.label}
            </Button>
          </div>
        )}
      </div>
      {typeof description === 'string' ? <Text c="dimmed">{description}</Text> : description}
      {feedback && <div className={classes.feedback}>{feedback}</div>}
      <div className={classes.body}>{children}</div>
    </>
  );

  if (!save) {
    return (
      <div className={classes.page}>
        {content}
        {after && <div className={classes.body}>{after}</div>}
      </div>
    );
  }
  return (
    <>
      <form
        className={classes.page}
        // Forms inside sheets are portaled but their submit still bubbles through React; ignore those.
        onSubmit={(event) => {
          if (event.target !== event.currentTarget) return;
          save.onSubmit(event);
          showFirstProblem(event.currentTarget);
        }}
        onKeyDown={ignoreEnterInFields}
        noValidate
      >
        {content}
        {inDataRouter && <LeaveGuard when={save.dirty && !save.saving} />}
      </form>
      {after}
    </>
  );
}

/**
 * On wide screens the title and Save stick under the app header. Things below that also stick, like the post
 * editor's toolbar, sit under them using `--bd-edit-header-height` (0 on phones, where the header doesn't stick).
 */
function useHeaderHeight() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const header = ref.current;
    const page = header?.parentElement;
    if (!header || !page || typeof ResizeObserver === 'undefined') return;
    const update = () => page.style.setProperty('--bd-edit-header-height', `${header.getBoundingClientRect().height}px`);
    const observer = new ResizeObserver(update);
    observer.observe(header);
    update();
    return () => observer.disconnect();
  }, []);
  return ref;
}

/**
 * The browser saves the whole form when Enter is pressed in a one-line field, which closed pages half-done.
 * Enter only adds a line in a multi-line box or presses a focused button, like Save.
 */
function ignoreEnterInFields(event: KeyboardEvent<HTMLFormElement>) {
  if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
  const target = event.target;
  // Sheets are portaled but their keys still bubble through React; their own forms keep Enter.
  if (target instanceof HTMLInputElement && target.form === event.currentTarget && !BUTTON_INPUTS.has(target.type)) {
    event.preventDefault();
  }
}

const BUTTON_INPUTS = new Set(['submit', 'button', 'reset', 'image']);

/**
 * A field that fails its check may be far down the page or on another tab, so Save would seem to do nothing.
 * Once the errors have drawn, move to the first one.
 */
function showFirstProblem(form: HTMLFormElement) {
  setTimeout(() => {
    const field = form.querySelector('[aria-invalid="true"]');
    if (!(field instanceof HTMLElement)) return;
    field.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
    field.focus({ preventScroll: true });
  }, 0);
}

/**
 * Pass as the navigation state when a screen moves away right after Save, like `navigate(path, AFTER_SAVE)`.
 * The form is marked saved in the same moment, before the guard has redrawn, so without this it would still ask.
 */
export const AFTER_SAVE = { state: { afterSave: true } } as const;

const isAfterSave = (state: unknown) =>
  typeof state === 'object' && state !== null && 'afterSave' in state && state.afterSave === true;

/** Asks "Leave without saving?" before an in-app move, and warns before the browser tab closes. */
function LeaveGuard({ when }: { when: boolean }) {
  // Moves within the page (like switching tabs) keep the form, so only leaving the page asks.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname && !isAfterSave(nextLocation.state),
  );

  useEffect(() => {
    if (blocker.state !== 'blocked') return;
    let leaving = false;
    modals.openConfirmModal({
      title: 'Leave without saving?',
      children: <Text size="sm">Your changes on this page haven’t been saved.</Text>,
      labels: { confirm: 'Leave', cancel: 'Keep editing' },
      confirmProps: { color: STATUS_COLOR.error },
      onConfirm: () => {
        leaving = true;
        blocker.proceed();
      },
      onClose: () => {
        if (!leaving) blocker.reset();
      },
    });
  }, [blocker]);

  useEffect(() => {
    if (!when) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [when]);

  return null;
}
