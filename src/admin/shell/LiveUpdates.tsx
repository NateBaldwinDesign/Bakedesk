/**
 * Makes the baker's saves show up right away (D-114): reloads this tab's data after every save, tells the shop's
 * other open tabs to do the same, and checks the storefront so the saved toast can say when customers see the change.
 */
import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { callShop, onShopAnswer } from '../../api/client';
import { SHOP_CHANGED_KEY } from '../../components/OtherTabSaves';
import { setSavedPhase, startSave } from '../../components/savedToast';
import { actionKind, changesData } from '../../logic/actionKinds';
import { writeString } from '../../storage';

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

  useEffect(
    () =>
      onShopAnswer((answer) => {
        const kind = actionKind(answer.action);
        if (answer.shopId !== shopId || !changesData(kind)) return;
        void client.invalidateQueries();
        writeString(SHOP_CHANGED_KEY, String(Date.now()));
        startSave(kind === 'storefront' ? 'updating' : 'saved');
        if (kind === 'storefront') void checkStorefront(shopId);
      }),
    [client, shopId],
  );

  return null;
}

