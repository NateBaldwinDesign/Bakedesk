---
name: drive-and-docs-assets
description: Use when working with goods photos, inspiration photos, recipe Google Docs, receipts or backups stored in the baker's Google Drive.
---

# Drive and Docs assets

Photos and recipes are ordinary files in the baker's own Drive, usable without BakeDesk. The app manages them; it never locks them in.

## Read first
`docs/spec/07-goods-registry-drive-photos-recipe.md` and `docs/spec/05-sign-in-one-shop-model.md` section 5.5 (sharing). Spike S5 decides the image URL style; check `docs/DECISIONS.md` for its result.

## Rules
1. `DriveApp`, `DocumentApp` and other Google services are called only from `apps-script/src/Google.ts`, behind the `ShopEnv` interface.
2. Folder IDs come from Settings (`drive_*_id`), created by `setup()`. Never search Drive by name.
3. Sharing: goods photos and logo are link-view and unlisted; inspiration photos are link-view with unguessable IDs; recipes, receipts and backups stay private. Never make a file public in any other way.
4. The browser resizes images before upload (goods 1,600 px, customer photos 1,280 px, JPEG 0.8). The script checks type and size again.
5. Replacing a photo trashes the old one. Deleting a good never deletes its Drive files unless the baker confirms.
6. Image URLs: `https://drive.google.com/thumbnail?id=FILE_ID&sz=w1000`, fallback `https://lh3.googleusercontent.com/d/FILE_ID=w1000`, until spike S5 picks one.
7. Pasted Drive links: pull out the file ID with a strict pattern, then confirm the script can read it.
8. Recipe previews are sanitized with DOMPurify in `RecipePreview` only, with the Doc's own colors and fonts removed.
9. One source per kind of content: the method lives in the Doc; ingredient amounts live in `RecipeIngredients`.

## Tests
In-memory Drive and Docs in `ShopEnv`: upload, replace (old file trashed), bad link, file the script can't read, too-large image, and a preview with a script tag that DOMPurify removes.

## Owner checks
Photos load in the installed iPhone app; the recipe Doc opens in Google Docs; files appear in the right Drive folders.
