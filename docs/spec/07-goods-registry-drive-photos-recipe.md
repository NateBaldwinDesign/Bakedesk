## 7. Goods registry: Drive photos, recipe Docs and Sheet integration

Every good is one row in the Goods tab, with its photo in Drive and its recipe in Google Docs, so the baker can use all of it in Google's own apps with or without BakeDesk. The app creates and manages these assets; it never locks them in.

**Add-ons (ADDON-01, D-192):** the Goods screen has a third tab, **Add-ons** (`?type=addons`), next to Goods and Boxes. An add-on has a name, description, tags, photo, status (Active, Hidden or Archived), a fixed price ($0 shows as **Free**) and the same stock choices as goods; its editor lists the goods and boxes it is **Offered on**. A good or box editor has an **Add-on options** section to pick up to 10 add-ons and set their order. Add-ons never appear on the Menu, in Featured, in drops, on the Farmstand, in the Gallery or inside a box. An add-on offered on any good can't be deleted. An add-on's **Always included (free gift)** switch hides its price and saves it at $0; customers always get it and can't untick it (ADDON-02, D-193).

```
BakeDesk - {Shop name}/       renamed when the shop name changes (D-120)
  Goods/{good name}/          one folder per good, renamed with the good; its recipe Doc (private) sits here
    Photos/                   the baker's photos of that good, link-view, unlisted
  Customer inspiration/
    {order number}/           the customer's inspiration photos, link-view, unguessable IDs
  Storefront/                 logo, hero and Our story photos, link-view
    Drops/                    drop photos
    Gallery/                  gallery uploads
  Receipts/                   private PDF invoices and receipts
  Backups/                    weekly copies of the Sheet
```

| Asset | Stored as | Usable without the app |
| --- | --- | --- |
| Good's details | A row in the Goods tab | Edit, filter and sort in Sheets |
| Photo | Image in `Goods/{good}/Photos`; `image_file_id` and `image_url` in the row | Open or replace in Drive; show in Sheets with an `IMAGE()` formula in a `*_preview` column the script never overwrites |
| Recipe method | Google Doc in `Recipes`; `recipe_doc_id` and `recipe_url` in the row | Edit, comment, share and print in Docs |
| Ingredient quantities | `RecipeIngredients` rows | Scale and total in Sheets |
| Orders | `Orders` and `OrderItems` tabs | Pivot tables and charts in Sheets |
| Receipts | PDFs in `Receipts` | Email or print from Drive |

### Photo flow

1. The baker taps 'Add photo' (a Mantine `FileButton` that accepts `image/*`, so iPhone offers the camera or library).
2. The browser resizes to at most 1,600 px on the long side as JPEG at quality 0.8 and shows a preview.
3. `goods.uploadImage` sends the base64 image. The script saves it in `Goods/{good}/Photos` as `{good-name}-{id}.jpg`, sets sharing to 'anyone with the link can view', and returns `image_file_id` and `image_url`.
4. `image_url` is `https://drive.google.com/thumbnail?id=FILE_ID&sz=w1000`, with `https://lh3.googleusercontent.com/d/FILE_ID=w1000` as the fallback. Spike S5 (Section 12) decides which one loads reliably from the GitHub Pages site inside an installed iPhone app.
5. Replacing a photo uploads the new file and trashes the old one. Deleting a good never deletes its Drive files unless the baker confirms.
6. `goods.linkImage` accepts a pasted Drive link, extracts the file ID, confirms the script can read it, switches it to link-view and stores the ID. This lets a baker reuse photos already in Drive.

### Recipe flow

- `goods.createRecipeDoc` creates a Google Doc in `Recipes` titled `Recipe: {name}` with headings Yield, Ingredients, Method and Notes. If `RecipeIngredients` rows exist, it writes them into the Ingredients section as a table, labeled as a snapshot.
- The app's Recipe tab shows the ingredient table with a batch multiplier (x0.5, x1, x2, custom) that scales quantities live, a **Doc preview**, and an **Open in Google Docs** button. For the preview, `goods.recipePreview` exports the Doc as HTML through Drive's export URL using the script's own OAuth token, and the app sanitizes it with DOMPurify. The preview strips the Doc's own colors and fonts so it follows the app theme.
- **Single source of truth per kind of content:** the method and formatting live in the Google Doc and are edited there; ingredient quantities live in `RecipeIngredients` and are edited in the app or the Sheet. Editing ingredients does not rewrite the Doc automatically. A 'Refresh ingredients in Doc' button that rewrites only the section under the Ingredients heading is a late-phase option.
- **Production math (Phase 8):** the Bake List can total ingredients by converting ordered quantities (`qty x pieces_per_unit`) into batches using each good's `yield_qty`, then summing `RecipeIngredients` into a shopping list.

### Catalog behavior

- **Customer notes (GOOD-NOTES-01, D-194):** a good or box's Sale settings has an **Allow customer notes** switch, off by default. It controls only that good's optional item note before adding it to an order. It does not change order-level notes, form questions, inspiration photos or past orders.

- The Goods screen shows a photo grid with search, category filter, a sellable toggle, a status chip (Active, Hidden, Archived) and a Featured star.
- **Curation:** 'Reorder' mode lets the baker drag goods by a handle to set the storefront order (saved with `goods.reorder`). Every handle also has 'Move up' and 'Move down' buttons, for screen readers and as the fallback. Drag needs a package (for example `@hello-pangea/dnd`, which Mantine's docs use); ask the owner before adding it. Featured goods show in their own section at the top of the storefront.
- A good's detail has four tabs: Overview (photo, name, description, allergens), Sale settings (price, options, availability, stock), Recipe, and Orders (open orders that include it).
- A weekly time-driven trigger copies the Sheet into `Backups` and keeps the latest four; photos and Docs are already ordinary Drive files.

