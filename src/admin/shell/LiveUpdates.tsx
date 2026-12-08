/**
 * Makes the baker's saves show up right away (D-114): reloads this tab's data after every save, tells the shop's
 * other open tabs to do the same, and checks the storefront so the saved toast can say when customers see the change.
 * Changes on the save list (D-134) are already on screen, so it reloads once the list has sent them all, and keeps
 * the list sending: when the app opens, when the device is back online, and after signing in again. It also says when
 * a change on the list saved but its customer email didn't go out (D-188).
 */
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { notifications } from '@mantine/notifications';
import { z } from 'zod';
import { callShop, onShopAnswer } from '../../api/client';
import { SHOP_CHANGED_KEY } from '../../components/OtherTabSaves';
import { setSavedPhase, startSave } from '../../components/savedToast';
import { actionKind, changesData } from '../../logic/actionKinds';
import { writeString } from '../../storage';
import { STATUS_COLOR } from '../../theme/shopTheme';
import { saveQueue, type EmailProblemNotice } from '../sync/saveQueue';

/** The pop-up text when a change saved but its customer email didn't go out (D-188). */
export function emailProblemText({ emailed, problem }: Pick<EmailProblemNotice, 'emailed' | 'problem'>): string {
  switch (problem) {
    case 'noAddress':
      return `The change saved, but there’s no email on file, so ${emailed} wasn’t emailed.`;
    case 'limit':
      return `The change saved, but Gmail’s daily email limit is reached, so ${emailed} wasn’t emailed. Try Text the link instead.`;
    case 'failed':
      return `The change saved, but ${emailed} didn’t go out. Try Text the link instead.`;
  }
}

let check = 0;

async function checkStorefront(shopId: string): Promise<void> {
  check += 1;
  const mine = check;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setSavedPhase('later');
    return;
  }
  try {
    // A fresh request every time: one started before this save can't prove the save is live. Any good answer will do;
    // the script cleared its storefront copy before it answered the save, so this answer has the change.
    await callShop(shopId, 'storefront.get', { schema: z.unknown() });
    if (mine === check) setSavedPhase('live');
  } catch {
    if (mine === check) setSavedPhase('later');
  }
}

export function LiveUpdates({ shopId }: { shopId: string }) {
  const client = useQueryClient();

  useEffect(() => {
    let storefrontChanged = false;
    const stopAnswers = onShopAnswer((answer) => {
      const kind = actionKind(answer.action);
      if (answer.shopId !== shopId || !changesData(kind)) return;
      writeString(SHOP_CHANGED_KEY, String(Date.now()));
      if (answer.background) {
        storefrontChanged ||= kind === 'storefront';
        return;
      }
      void client.invalidateQueries();
      startSave(kind === 'storefront' ? 'updating' : 'saved');
      if (kind === 'storefront') void checkStorefront(shopId);
    });
    const stopSettled = saveQueue.onSettled((settledShop) => {
      if (settledShop !== shopId) return;
      // Reload from the Sheet: it confirms the changes, or puts back what was there when one didn't save.
      void client.invalidateQueries();
      if (storefrontChanged && saveQueue.status(shopId).pending.length === 0) {
        storefrontChanged = false;
        startSave('updating');
        void checkStorefront(shopId);
      }
    });
    const stopEmailProblems = saveQueue.onEmailProblem((notice) => {
      if (notice.shopId !== shopId) return;
      notifications.show({
        color: STATUS_COLOR.warning,
        title: 'Email didn’t go out',
        message: emailProblemText(notice),
        autoClose: false,
        withCloseButton: true,
      });
    });
    const resume = () => saveQueue.resume(shopId);
    resume();
    window.addEventListener('online', resume);
    return () => {
      stopAnswers();
      stopSettled();
      stopEmailProblems();
      window.removeEventListener('online', resume);
    };
  }, [client, shopId]);

  return null;
}
