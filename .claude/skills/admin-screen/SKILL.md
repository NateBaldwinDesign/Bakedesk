---
name: admin-screen
description: Use when building an admin screen under src/admin/. Covers routes, data hooks, layout, the state matrix, iPhone rules and tests.
---

# Admin screen

## Steps
1. Read `docs/spec/08-admin-app-screens-and-behaviors.md` and `14-ui-layer-mantine.md`, and load the `mantine-ui` skill.
2. Add the route under the admin shell in `src/routes.tsx`; lazy-load the screen if it is large.
3. Fetch data with a TanStack Query hook in the screen's folder (`useOrders.ts`) that calls `callShop()` from `src/api/client.ts` with the response schema. Mutations invalidate the queries they change.
4. Lay out with `Stack` and `Group`; bottom sheets with `Drawer position="bottom"`; confirmations with `@mantine/modals`; results with `@mantine/notifications`. After a save, say what was saved with `showSaved('Brand saved')` from `src/components/savedToast.ts`, not `notifications.show`: it shares one toast with the storefront check (D-114).
5. Handle every state in the matrix below.
6. Write a component test with `renderWithProviders`; mock `callShop` or pass a fake `fetchImpl`, never a real network call.
7. `npm run verify`.

## State matrix
| State | Show |
| --- | --- |
| Loading | Whole page: `<BakeryLoader name="Loading your …" />` from `src/components/`. A part of an open page: `Skeleton` shaped like the content (D-123) |
| Empty | A short sentence and the next action button |
| Error | `Alert` with `friendlyError(error)` and a Try again button |
| Offline | Cached data with the offline banner; writes disabled |
| Success | The content |
| Very long text | Names and notes wrap; nothing overflows at 390 px wide |

## Do
- Give every screen an in-app back control (the installed app has no browser back button).
- Keep tap targets at least 44 px and content clear of the safe areas and the tab bar.
- Check light, dark and one non-default accent.
- Use the exact terms in `docs/GLOSSARY.md` in UI copy.
- Build any page with a Save button from `EditPage` (`src/components/EditPage.tsx`, D-080): pass `back`, `title`, and `save={{ label, onSubmit, dirty, saving, disabled }}`, and put alerts and the offline note in `feedback`. It places Save top right (sticky header) on wide screens and floating above the tab pill on phones, greys it out until `dirty`, and asks **Leave without saving?** on the way out. Render the loading and error states through the same page without `save`.
- Work out `dirty` from the form (`form.isDirty()`, then `form.resetDirty(values)` when the save succeeds), so the leave prompt doesn't fire after a save.
- In a sheet, end the form with `SheetSave` (pinned to the sheet's bottom edge). A second save on the same page stays inline with its own fields, and needs an `eslint-disable-next-line no-restricted-syntax` comment with the reason.

## Don't
- Call `fetch` or `localStorage` directly (lint blocks it).
- Show a raw error code or stack trace to the baker.
- Import admin code from `storefront/` or `invoice/`.
- Write `<Button type="submit">` in an admin page (lint blocks it; use `EditPage` or `SheetSave`).

## Template
```ts
export function useOrders(shopId: string) {
  return useQuery({
    queryKey: ['orders', shopId],
    queryFn: async () => (await callShop(shopId, 'orders.list', { schema: ordersListDataSchema })).data,
  });
}
```

## Checklist
- [ ] Route registered; back control present
- [ ] Every state in the matrix handled and tested
- [ ] Both schemes and a non-default accent checked
- [ ] Glossary terms used
- [ ] `npm run verify` passes

## Worked example
`src/admin/shell/AdminShell.tsx` with tests in `src/App.test.tsx`: a 'Shop not set up yet' screen when `SHOP_ID` is null, the shop name loaded with `useQuery` and `ping`, and a plain fallback title ('Your shop') while loading or when the shop cannot be reached. Tests mock `./config` to cover both states and stub `fetch`.
