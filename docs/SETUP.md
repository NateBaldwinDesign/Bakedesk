# Setup

How to run BakeDesk locally and the values only the owner can fill in.

## Run it

```sh
git clone --recurse-submodules https://github.com/NateBaldwinDesign/Bakedesk.git
cd Bakedesk
npm install          # also checks that vendor/chromagentic is present
npm run dev          # local site at http://localhost:5173
npm run verify       # everything CI runs
```

Already cloned without the submodule? Run `git submodule update --init`.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server |
| `npm run verify` | Typecheck, lint, color check, package check, tests, script bundle, site build, bundle budget |
| `npm run build:script` | Bundles the shop script to `dist-script/shop.gs` (and `public/script/shop.gs`, which the site serves for you to copy) |
| `npm run theme:default` | Regenerates `src/theme/generated/defaultTheme.ts` from Chromagentic. Run after changing the theme generator or the submodule |
| `npm run icons` | Redraws the browser tab icon and the Home Screen and app icons from the logo in `brand/icon-source.png` |
| `npm run spec:split` | Copies `docs/BUILD_PLAN.md` into `docs/spec/`. Run after editing the plan |

## App versions and deployments

**Settings > Admin** shows the installed app's semantic version: **major.minor.patch**. Every deploy of new code automatically advances the patch number. The major and minor numbers come from `package.json`; the patch is its patch number plus the number of commits on `main`. For example, base `0.1.0` and 42 commits produce app version `0.1.42`. No version edit is needed for routine deployments.

Numbers skip when several commits are pushed at once. Rebuilding the same code (a blog Publish, a retry or **Run workflow**) keeps the same version, so customers aren't sent an update (D-243). The build ID remains available for troubleshooting.

For a deliberate feature release, run `npm version minor --no-git-tag-version` in the project folder; for a deliberate breaking release, run `npm version major --no-git-tag-version`. These commands update `package.json` and `package-lock.json` together without creating a commit or tag. Include both files in the release changes. The commit count continues: base `0.2.0` and 43 commits produce `0.2.43`, which is newer than every `0.1.x` version.

Local builds use the base package version unless `BAKEDESK_DEPLOYMENT_NUMBER` is set. GitHub supplies this build-only value automatically; do not add a repository variable for it. The shop script keeps its separate version and update process.

**Having trouble?** An already-installed app keeps showing its old version until it downloads and applies the update. After publishing, open **Settings**, tap **Check for updates** and let the app reload. A failed deployment leaves the previous version live.

## Site settings (GitHub repository variables)

The site reads up to four public values when it builds. They are not secrets, and they never go in the code.

| Variable | What it is | Example shape |
| --- | --- | --- |
| `SHOP_URL` | Your shop script's web app link (Section "Set up your shop" below) | `https://script.google.com/macros/s/AKfyc.../exec` |
| `GOOGLE_CLIENT_ID` | Lets you sign in to admin with Google (next section) | `1234567890-abc123.apps.googleusercontent.com` |
| `FIREBASE_PROJECT_ID` | Optional: makes the storefront load fast (see **Make the storefront load fast**) | `bakedesk-1a2b3` |
| `FIREBASE_API_KEY` | Optional: the Firebase project's public **Web API key**, so admin devices can sign in to Firebase (see **Let admin devices sign in to Firebase**) | `AIzaSy...` (39 characters) |

**To set them:** on GitHub open the repository, then **Settings > Secrets and variables > Actions**, choose the **Variables** tab (not Secrets), and click **New repository variable** for each. Then open **Actions > Verify and deploy > Run workflow** so the site rebuilds with them.

Until `SHOP_URL` is set, the storefront says "This shop isn't set up yet" and admin explains what to do. Nothing breaks.

**On your computer:** the local site needs the same two values in a file named `.env.local` in the project folder (git ignores it). Once the GitHub variables are set, this one Terminal command copies them in for you (run it from the project folder, then restart `npm run dev`):

```sh
GH_TOKEN="$(gh auth token --user NateBaldwinDesign)" sh -c 'printf "VITE_SHOP_URL=%s\nVITE_GOOGLE_CLIENT_ID=%s\n" "$(gh variable get SHOP_URL -R NateBaldwinDesign/Bakedesk)" "$(gh variable get GOOGLE_CLIENT_ID -R NateBaldwinDesign/Bakedesk)"' > .env.local
```

The finished file has two lines: `VITE_SHOP_URL=` followed by your full shop link (about 110 characters, no `...` in it), and `VITE_GOOGLE_CLIENT_ID=` followed by your full client ID. The example values in the table above are only shapes; pasting them in shows "This site isn't linked to your shop yet".

Before the custom-domain cutover below, the site lives at `https://natebaldw.in/Bakedesk/`, so Google needs the origin `https://natebaldw.in`, not a `github.io` address. After the cutover, also authorize `https://shop.annathanfarms.com`. Keep the old origin and your local origins.

### 🔧 Get the Google client ID (free, no billing)

Menu names may shift slightly; the Google guide is "Get started with the Google Auth Platform".

1. Open [console.cloud.google.com](https://console.cloud.google.com), sign in, and create a new project named `BakeDesk`. Skip any billing prompt; none is needed.
2. Open **Google Auth Platform** (search "Google Auth Platform" in the top bar) and click **Get started**.
   - App name: `BakeDesk`. Support email: yours.
   - Audience: **External**. Do not pick "Personal": only you could sign in.
   - Contact email: yours. Agree and **Create**.
3. **Branding:** do not upload a logo. A logo makes Google require a review; without one, no review is needed for the basic sign-in this app uses (only `openid` and `email`).
4. **Data Access:** add the scopes `openid` and `.../auth/userinfo.email`. Add nothing else.
5. **Clients > Create client:**
   - Application type: **Web application**. Name: `BakeDesk site`.
   - Authorized JavaScript origins, add all four: `https://natebaldw.in`, `http://localhost`, `http://localhost:5173`, `http://localhost:5174`. Google sign-in only works from these exact addresses. If `npm run dev` prints another port (5173 was busy), add that one too, or close the other dev server.
   - Leave "Authorized redirect URIs" empty. Click **Create**.
6. Copy the **Client ID** (it ends in `.apps.googleusercontent.com`). Google also shows a client secret: BakeDesk does not use it, so do not share or save it anywhere in the project.
7. **Audience > Test users > Add users:** add the Google account that owns your shop, and anyone you list in `admin_emails` (see **Let a second person sign in**). Leave the app in **Testing**; do not publish. Only these test users can sign in, and publishing would require a homepage and privacy policy page. (Testing mode's 7-day limit applies to long-term access tokens, which BakeDesk does not use.)
8. Save the client ID as the `GOOGLE_CLIENT_ID` repository variable (see above).

### 🔧 Set up your shop

The shop script grows over the coming phases; today it answers `ping`, handles baker sign-in and sets up your Sheet.

**Getting the script:** the easiest copy is the one the live site serves, which already has your client ID built in. Open `https://natebaldw.in/Bakedesk/script/shop.gs`, press **Cmd+A** then **Cmd+C**. (If the page shows the shop instead of code, your browser has an older copy of the app cached; reload once, or in Terminal run `curl -s https://natebaldw.in/Bakedesk/script/shop.gs | pbcopy`.) To use a local build instead, make sure `VITE_GOOGLE_CLIENT_ID` is in your `.env.local`, run `npm run build:script` (it warns if the ID is missing), then `pbcopy < dist-script/shop.gs`.

1. Create a blank Google Sheet named after your shop.
2. In the Sheet, open **Extensions > Apps Script**. Delete the sample code, paste the script, then save.
3. **Approve the permissions.** In the toolbar at the top of the code, open the function menu (next to **Debug**), choose `authorize`, and click **Run**. Google shows "Authorization required": click **Review permissions**, pick your account, and if you see "Google hasn't verified this app", click the small **Advanced** link, then **Go to (project name) (unsafe)** and **Allow**. This is safe: it is your own script in your own account. The log at the bottom then says "Execution completed". Without this step, sign-in fails with "doesn't have permission to check sign-ins with Google".
4. Click **Deploy > New deployment**, pick type **Web app**, set **Execute as: Me** and **Who has access: Anyone**, and click **Deploy**. If Google asks you to authorize again, approve it the same way as step 3.
   The script asks for five permissions: to see and edit this one Sheet (orders and sign-in sessions), to connect to an external service (it asks Google to confirm each sign-in), to see your email address (only the shop owner's account may sign in), to see and change only the Drive files BakeDesk creates (good photos, in a `BakeDesk - your shop` folder), and to send email as you (invoices and payment receipts to your customers, only when you tick the box). It can't see anything else in your Drive or read your email.
5. Copy the **Web app URL** (it ends in `/exec`, not `/dev`) and save it as the `SHOP_URL` repository variable.
6. **Set up your Sheet.** After you sign in (below), tap **Set up my Sheet** on the Drops screen. Or, in Apps Script, choose `setup` in the function menu and click **Run**. It adds the tabs your shop needs (Settings, Goods, Orders and more), each with its header row, and fills Settings with starting values, such as your accent color `#A4462A`. Running it again is safe: it only adds what is missing and never changes or deletes what you have typed.

**Updating the script later:**

**Ended drop pages look like drop pages (script 0.108.1)**

1. Follow the same steps as **One-off orders** below, using version 0.108.1 (paste, save, redeploy as a **New version**). No `setup` run and no new permission.
2. Open the Holiday Drop's link. It should show the drop's hero (photo beside the words) with **This drop has ended**, and the drop's goods underneath, without ordering.

**A page for each drop (script 0.108.0)**

Each drop gets its own link, like `shop.annathanfarms.com/drops/holiday-pies-2026`, that keeps working after the drop ends. Drop pages work only on the Cloudflare site, not the old GitHub Pages copy. BakeDesk still opens with 0.102.0 or later.

1. Follow the same steps as **One-off orders** below, using version 0.108.0 (paste, save, redeploy as a **New version**). No new permission.
2. In the function menu, choose `setup` and click **Run**. It adds a `slug` column to Drops, fills in a page address for each drop that has none (like the Holiday Drop), and adds the **Keep ended drop pages up** setting (on). Nothing else changes.
3. Refresh BakeDesk, open a drop and find **Page address** and **Drop page**. Tap **Copy link** to share it. To change the address, edit **Page address** and save; links you already shared stop working.
4. To test an ended drop, open the Holiday Drop's link: it should say **This drop has ended**.

**Recipes kept in BakeDesk (script 0.107.1)**

Each good's method and notes move into BakeDesk, and Google Docs are made only when you print or ask for one. BakeDesk still opens with 0.102.0 or later.

1. Follow the same steps as **One-off orders** below, using version 0.107.1 (paste, save, redeploy as a **New version**). No new permission.
2. In the function menu, choose `setup` and click **Run**. It adds the two new Goods columns (`recipe_method` and `recipe_notes`) and changes nothing else.
3. In the function menu, choose `copyRecipesFromDocs` and click **Run**. It copies the method and notes from each good's existing recipe Doc into BakeDesk, once. It skips the ingredients (they're already in BakeDesk), skips goods that already have a method or notes, and doesn't change the Docs. The log lists any good to check, for example one whose Doc had no Method heading. Until this has run, BakeDesk won't let you edit or print that good's recipe, so its steps can't be lost.
4. Tap **Print recipe**, then **Open the PDF**, and use **Share > Print**. The Doc is rewritten each time, so make changes in BakeDesk, not in the Doc.

**Whole shop saved in Firestore first (script 0.106.0)**

Saving goods, drops, settings and everything else gets faster because the script no longer waits on the Sheet. The Sheet becomes a backup copy. BakeDesk still opens with 0.102.0 or later.

1. Follow the same steps as **One-off orders** below, using version 0.106.0 (paste, save, redeploy as a **New version**). No new permission.
2. In the function menu, choose `switchShopToFirestore` and click **Run**. The log should start with "Done." It also moves orders if you haven't run `switchOrdersToFirestore`. If it says "Stopped", nothing was changed: run `copyToFirestore`, then try again.
3. On your phone, open BakeDesk, change a good's description and save, then add a photo to it. Both should go through straight away. Within 10 minutes the Sheet's Goods tab shows the change.
4. **From now on, don't edit the Sheet by hand.** Every tab except Sessions and Log is a copy, rewritten every 10 minutes, and Google Sheets warns you if you try. Make changes in BakeDesk.
5. To go back to the Sheet as the main copy, choose `switchShopToSheet` and click **Run** (and `switchOrdersToSheet` for orders). Each writes everything back to the Sheet first.

**Orders saved in Firestore first (script 0.105.0)**

Saving and paying for orders gets faster because the script no longer waits on the Sheet for them. The Sheet keeps a copy of your orders. BakeDesk still opens with 0.102.0 or later.

1. Follow the same steps as **One-off orders** below, using version 0.105.0 (paste, save, redeploy as a **New version**). No new permission.
2. In the function menu, choose `switchOrdersToFirestore` and click **Run**. The log should start with "Done." and list how many orders, items and payments it checked. If it says "Stopped", nothing was changed: run `copyToFirestore`, then try again.
3. On your phone, open BakeDesk, save a test order and record a payment. Both should appear straight away.
4. **From now on, don't edit the Orders, OrderItems or Payments tabs in the Sheet by hand.** They are a copy, rewritten every 10 minutes, so edits there are replaced. Make changes in BakeDesk.
5. To go back to the Sheet as the main copy, choose `switchOrdersToSheet` and click **Run**. It writes every order and payment back to the Sheet first.

**Order and payment records (script 0.104.0)**

Nothing you see changes yet. The script starts keeping one Firestore record per order and per payment, ready for a later update that lets phones save orders straight away. BakeDesk still opens with 0.102.0 or later.

1. Follow the same steps as **One-off orders** below, using version 0.104.0 (paste, save, redeploy as a **New version**). No new permission.
2. Optional: choose `copyToFirestore` in the function menu and click **Run** to make the records now instead of at 2 am. The log ends with a line like "Order and payment records: 57 saved".

**Faster admin (script 0.102.0)**

New goods, drops and orders appear at once, photos upload in the background, customer order pages open faster, and Settings > Emails shows how many customer emails are left today. BakeDesk needs this script version before the admin opens.

1. Follow the same steps as **One-off orders** below, using version 0.102.0.
2. Then, in Apps Script, choose `setup` in the function menu and click **Run**. This lets customer order pages use their fast Firestore copy. It changes none of your data. Until you run it, order pages still open, just at the old speed.

**Farmstand closed notice (script 0.101.0)**

On the Farmstand tab, **Close for weather or an event** tells customers why the farmstand is closed, for example Too windy, until a day you pick. BakeDesk needs this script version before the admin opens. Follow the same steps as **One-off orders** below, using version 0.101.0. No setup run is needed.

**Manual order emails (script 0.100.0)**

New orders you add can email the customer their Order received email, and BakeDesk asks before any customer email goes out. BakeDesk needs this script version before the admin opens. Follow the same steps as **One-off orders** below, using version 0.100.0.

**One-off orders (script 0.99.0)**

When you add or edit an order, you can choose **No drop (one-off order)** and add any good that isn't Archived, including Hidden and not-for-sale goods. BakeDesk needs this script version before the admin opens.

1. Publish the prepared site update so its script download includes version 0.99.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Open **Deploy > Manage deployments**, select the existing web app and click **Edit** (the pencil).
7. Choose **New version**, then click **Deploy**, keeping the same web app URL.
8. Refresh BakeDesk.

**Drop total sales (script 0.98.0)**

Each drop on the **Drops** list, and each drop's details, shows **Total sales**: the money recorded as paid for that drop's orders, less refunds.

1. Publish the prepared site update so its script download includes version 0.98.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Open **Deploy > Manage deployments**, select the existing web app and click **Edit** (the pencil).
7. Choose **New version**, then click **Deploy**, keeping the same web app URL.
8. Refresh BakeDesk.

No **setup** run or new permission is needed. Until you update, the Drops screens simply don't show total sales.

**Order photos and email option names (script 0.97.0)**

New and edited admin orders show a photo beside each good. A good with saved options shows an option dropdown after you add it to the order. The order-received and updated-invoice emails use names like **Christmas wreath focaccia (Oregano)**, matching checkout.

1. Publish the prepared site update so its script download includes version 0.97.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Open **Deploy > Manage deployments**.
7. Select the existing web app.
8. Click **Edit** (the pencil).
9. Choose **New version**.
10. Click **Deploy**, keeping the same web app URL.
11. Refresh BakeDesk.

No **setup** run or new permission is needed if your shop is already on 0.96.0. Saved choices and prices are not rewritten. Existing scripts remain readable, but the new photos and email wording need this script update.

**Having trouble?** If the option dropdown is still missing, open that good under **Goods**, then open **Sale settings**. Check that **Options** lists its choices and tap **Save good** if you changed them. Return to the order editor and add the good again. Older unused option groups are not restored automatically. If the photo or email wording is still old, check that you deployed a **New version** of the existing web app and refreshed BakeDesk.

**Ingredient suggestions and renaming (script 0.96.0)**

The Ingredient field suggests names after 3 letters, and **Settings > Ingredients** renames or combines ingredient names in every recipe. Follow the same steps as below, using version 0.96.0.

**Options on goods (script 0.95.0)**

A good can offer types such as Round or Square focaccia without separate recipes or prices. Customers must choose one. Choices stay visible on orders, invoices, emails and production reports, even after you rename or remove an option.

1. Publish the prepared site update so its script download includes version 0.95.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Open **Deploy > Manage deployments**.
7. Select the existing web app and click **Edit** (the pencil).
8. Choose **New version**.
9. Click **Deploy**, keeping the same web app URL.
10. Refresh BakeDesk.
11. Open a good under **Goods**.
12. Open **Sale settings**.
13. In **Options**, type one option on each line.
14. Tap **Save good**.

No **setup** run or new permission is needed if your shop is already on 0.94.0. All types share the good's price, ingredients, recipe, stock and quantity limits. Leave **Options** empty for goods without choices. Boxes and add-ons keep working as before. Older unused option groups are not restored automatically or bulk rewritten.

**Having trouble?** If choices do not appear, check that you deployed a **New version**, kept the same web app URL and refreshed BakeDesk. A customer with an older cart may need to remove that good and add it again to choose a current option.

**Checkout and drop updates (script 0.94.0)**

Checkout skips its notes step unless a good allows customization requests, and each drop can hide the farmstand while it's open.

1. Publish the prepared site update so its script download includes version 0.94.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Choose **setup** in the function picker.
7. Click **Run**. Schema 22 adds a `hide_farmstand` column to Drops. Existing drops keep showing the farmstand.
8. Open **Deploy > Manage deployments**.
9. Select the existing web app and click **Edit** (the pencil).
10. Choose **New version** in the version list.
11. Click **Deploy**, keeping the same web app URL.
12. Refresh BakeDesk and open a drop to find **Hide farmstand while this drop is open**.

**Archive messages and reviews (script 0.93.0)**

Inbox has **Messages**, **Reviews** and a shared **Archived** tab. **Archive** moves an item immediately. From **Archived**, **Restore** brings it back, while **Delete** asks **You want to delete this?** with **Delete** and **Cancel**. Archiving a review hides it from the storefront; restoring leaves it hidden until you turn on **Show on storefront** again.

1. Publish the prepared site update so its script download includes version 0.93.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Choose **setup** in the function picker.
7. Click **Run**. Schema 21 adds an `archived` column to Messages and Reviews without changing their contents. Existing records stay active.
8. Open **Deploy > Manage deployments**.
9. Select the existing web app and click **Edit** (the pencil).
10. Choose **New version** in the version list.
11. Click **Deploy**, keeping the same web app URL.
12. Refresh BakeDesk and open **Inbox**.

**Having trouble?** If the archive does not save or the app still asks for an update, check that **setup** finished and the saved code was deployed as a **New version**. The save list in the top bar shows changes that did not save; review its message before retrying. No new permission is needed. Do not make a new web app deployment or change `SHOP_URL`. Permanent Delete removes only the chosen archived message or review; it does not delete orders, customer records or Drive files.

**Photo upload correction (script 0.92.1)**

This fixes the shop script refusing valid photo links, including when adding another photo to an item. If you have not installed multiple item photos yet, follow the full steps below using version 0.92.1 instead of 0.92.0. If you already ran **setup** for 0.92.0:

1. Publish the prepared site update so its script download includes version 0.92.1.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Open **Deploy > Manage deployments**.
7. Select the existing web app and click **Edit** (the pencil).
8. Choose **New version** in the version list.
9. Click **Deploy**, keeping the same web app URL.
10. Refresh BakeDesk and try **Add photo** on an item that already has a photo.

**Having trouble?** Saving code alone does not update the live web app; deploy it as a **New version**. No new permission or second **setup** run is needed after 0.92.0. If a connection error continues, refresh the item's photos to see whether it saved before retrying. In the Apps Script editor, click **Executions** in the left sidebar and look for the upload attempt.

**Multiple item photos (script 0.92.0)**

Each good, box and add-on can have up to six photos. The first is the cover; customers browse the others in the item's details. Removing a photo leaves its file in Drive.

1. Publish the prepared site update so its script download includes version 0.92.0.
2. Copy the script using **Getting the script** above, or use the local build described there.
3. In the shop Sheet, open **Extensions > Apps Script**.
4. Replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Choose **setup** in the function picker and click **Run**. Schema 20 adds the photo-list column without changing existing photos or other saved data.
7. Open **Deploy > Manage deployments**.
8. Select the existing web app and click **Edit** (the pencil).
9. Choose **New version** in the version list.
10. Click **Deploy**, keeping the same web app URL.
11. Refresh BakeDesk, open a good, box or add-on, and use **Add photo**. Move a photo earlier to make it the cover.

**Having trouble?** If BakeDesk still asks for a script update, check that the new code was saved and deployed as a **New version**, then refresh the page. If **setup** fails, check that you opened the existing shop Sheet with its owning Google account. No new permission is needed for this update. Do not make a new web app deployment or change `SHOP_URL`.

Script **0.89.0** adds **Always included** free-gift add-ons, like a free ornament with a box. It adds a column to the Goods tab. The site needs 0.89.0 or later, so publish the site, paste the new script, click **Save**, then run `setup` once (or tap **Set up my Sheet**) to add the new column, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. Nothing you typed is changed.
Script **0.88.0** adds **Add-ons** (extras like a Gift box that customers can add to a good). It adds columns to the Goods and OrderItems tabs. The site needs 0.88.0 or later, so publish the site, paste the new script, click **Save**, then run `setup` once (or tap **Set up my Sheet**) to add the new columns, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. Nothing you typed is changed.
Script **0.86.0** lets the admin show each drop's own orders and print only that drop (the admin's tabs are now Drops, Farmstand, Goods, Inbox and Settings). The site needs 0.86.0 or later, so publish the site, paste the new script, click **Save**, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run. Older bookmarks to Orders, Schedule or Print still open the right place.
Script **0.85.0** sends customer emails in the background, so receipts, invoices and "payment hasn't arrived" notes no longer hold up the admin, and a retry never emails twice. After the 0.84.0 steps below are done: publish the site, paste the new script, click **Save**, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run.

Script **0.84.0** replaces review-before-payment. Customers can pay immediately; an order stays in **Requests** until you check your payment account and record the full amount. Only then is it **Open** and eligible for baking, delivery or completion. **I sent payment** is a claim, not a confirmed payment.

1. In the current admin, turn on **Pause orders** before publishing either half of this update.
2. Publish the prepared site release, which includes the 0.84.0 script download. Keep orders paused while the site asks for the newer script.
3. Copy that script using **Getting the script** above. Do not copy the old live script before the release is published.
4. In Apps Script, replace the general code in `shop.gs` (or `Code.gs`) with that copy.
5. Click **Save**.
6. Choose **setup** in the function picker and click **Run**. Schema 16 adds the payment policy and three Orders columns without resetting existing orders, payments, deposit settings or deadlines.
7. Choose **Deploy > Manage deployments > Edit > New version > Deploy** for the existing web app. Keep its deployment URL.
8. Under **Settings > Payment methods**, check **Payment due (days before pickup or delivery)**. It starts at **3** days; whole numbers 0–365 are allowed. Keep your payment handles and instructions.
9. In **Requests**, review existing unpaid work. A blank deadline says **Payment deadline not set**; use **Edit order > Payment deadline** only when you want to assign one. Policy and pickup-date changes never silently move a saved deadline.
10. Use the app's **Print** tab for production. Do not use old Google Sheet report tabs until completing **Refresh the Sheet reports for paid-only orders** below.
11. Turn **Pause orders** off when the site and script are both current.
12. Place a fresh test-drop order. **Pay now** should show the full amount and deadline, while the admin still lists a **Request**. Report payment without sending money; it must remain a Request.
13. On that test order, use **Confirm payment received** to record a partial amount, then the rest. Only the full recorded total should move it to **Open**. Test orders stay out of real stock and production reports.

Payment is due by the end of the saved deadline day in your shop timezone. New checkout closes afterward, including drops, even if stock remains. Thursday pickup with a 3-day policy means Monday payment, a Sunday reminder and Tuesday's overdue warning. One payment reminder is sent; a failed send can retry through Monday. Legacy orders need an explicitly saved deadline before deadline reminders apply.

**Cancellation is your action, not an automatic job.** An overdue banner stays visible, and the daily job sends an owner alert once successfully (when owner emails are enabled). Check the receiving account, then record any payment or cancel the order. The stock stays reserved until you cancel. The customer policy says: “Payment must be received by [date]. Unpaid orders will be canceled and cannot be fulfilled.”

No new permissions, payment service or package is needed. Venmo, Cash App, PayPal and Zelle still use your configured instructions; BakeDesk does not detect their receipts. Existing providers may charge business-payment fees. Cash at pickup does not meet advance payment.

**Having trouble?** An update warning means the existing web deployment still runs an older version: choose **New version**, not just Save. If an order appears unpaid despite a Paid/Confirmed Sheet cell, check its actual Payments rows: a status or cached amount is not proof. Do not delete history or invent payments to make it appear Open. After rollout, reload other admin devices so their old deposit controls are not used.

**Refresh the Sheet reports for paid-only orders:**
Setup deliberately leaves existing/customized **Report: Open Orders** and **Report: Bake List** tabs unchanged. Those old formulas may still include unpaid work. The app's **Print** tab already applies the new payment rule.

1. Preserve any custom formulas or notes you need before changing a report tab.
2. Only when you choose to refresh them, open the **Report: Open Orders** tab menu in Google Sheets and choose **Rename**. Name it **Legacy Open Orders - do not use**.
3. Rename **Report: Bake List** to **Legacy Bake List - do not use**.
4. In Apps Script, choose **setup** and click **Run**. Missing report tabs are recreated with paid-only formulas; the renamed originals and all source data stay untouched.
5. In each new report tab, set B3/B4 to a range containing a real verified paid order and an unpaid one. Only the paid order should appear; test orders never appear.
6. Check a fully paid Complete order with B6 set to TRUE. B5 now describes the payment rule, not Include Requests.

**Having trouble?** A formula error or unexpected row means do not bake from that tab. Use the app's **Print** tab and share the error with whoever maintains the shop. The new formulas need the Orders, OrderItems and Payments headers that setup adds; never delete those source tabs to fix a report.

For **Firebase sign-in for admin devices** (script 0.76.0), follow these steps. If you haven't done **Make the storefront load fast** below, the new steps just do nothing; that's fine.
1. Copy the new script using **Getting the script** above.
2. In the Apps Script **Editor**, replace all the old code in `shop.gs` with that copy, and press **Cmd+S** to save.
3. Replace `appsscript.json` too, because it adds a new permission: open `appsscript.json` in the file list (if it isn't there, open ⚙️ **Project Settings** and tick **Show "appsscript.json" manifest file in editor**), replace everything in it with the copy at `https://natebaldw.in/Bakedesk/script/appsscript.json`, and press **Cmd+S**. The list near the top should now end with `https://www.googleapis.com/auth/firebase`.
4. Select **authorize** in the function picker at the top and click **Run**. Google asks you to approve one new permission, **View and administer all your Firebase data**: the script uses it only to install your Firestore rules. Click **Allow**.
5. Read the log at the bottom. It should end with **Installed the Firestore rules.** (or **The Firestore rules are up to date.**). If it says **Request had insufficient authentication scopes**, Apps Script is still using the old `appsscript.json`: do step 3 again and run `authorize` again. For any other **failed** message, run `showProblems` and send the result to whoever helps with your shop.
6. Open **Deploy > Manage deployments**, click **Edit** (the pencil) for your existing web app, choose **New version** under **Version**, and click **Deploy**. Your shop link stays the same.
7. Then follow **Let admin devices sign in to Firebase** below.

For **the Firestore copy of your shop** (script 0.75.0), follow these steps. If you haven't done **Make the storefront load fast** below, steps 4 to 6 just say nothing to copy; that's fine.
1. Copy the new script using **Getting the script** above.
2. In the Apps Script **Editor**, replace all the old code in `shop.gs` with that copy.
3. Press **Cmd+S** to save.
4. Select **setup** in the function picker at the top and click **Run**. This adds a nightly 2 am job that copies your shop to Firestore. It changes nothing in your Sheet.
5. Select **copyToFirestore** and click **Run**. The first run copies every tab, so it can take a minute.
6. Read the log at the bottom. It should end with **Check: every tab reads back the same as the Sheet.** If it says **PROBLEM**, stop and send the log to whoever helps with your shop.
7. Open **Deploy > Manage deployments**.
8. Click **Edit** (the pencil) for your existing web app.
9. Under **Version**, choose **New version**.
10. Click **Deploy**. Your shop link stays the same; no new permissions are needed for this update.

From then on, every save in the app also refreshes the Firestore copy of the tabs it changed. Your Sheet is still the main copy: the app keeps reading from it for now. Private sign-in records (the Sessions tab) and the Log tab stay only in your Sheet. Edits you make straight in the Sheet reach Firestore by the next morning.

**Having trouble?** A copy that fails never stops your save; the script tries again within 10 minutes. Run `showProblems` to see why it failed.

For other updates:
1. Copy the new script (see **Getting the script** above) and paste it over all the old code in `shop.gs`. Save.
2. Open ⚙️ **Project Settings**, tick **Show "appsscript.json" manifest file in editor**, go back to the **Editor**, and replace everything in `appsscript.json` with the copy at `https://natebaldw.in/Bakedesk/script/appsscript.json`. Save.
3. Run `authorize` again, as in step 3 above, so Google asks you to approve any new permissions.
   Script 0.26.0 adds two: running on a schedule (for the weekly backup) and the Sheets service. `authorize` also turns on the weekly backup (Sunday nights). Check **Settings > Backups** to see the last backup, or tap **Back up now**.
   If it stops with **"Drive is not defined"** or **"Specified permissions are not sufficient"**, Apps Script is still using the old `appsscript.json`. Do step 2 again: make sure the manifest shows `drive.file` and `Drive`, press **Cmd+S**, then run `authorize` again.
4. **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy.** The URL stays the same, so `SHOP_URL` does not change.
   Script 0.34.0 needs only steps 1 and 4: it adds logo upload (now under **Settings > Brand > Logo**).
   Script 0.36.0 needs only steps 1 and 4: the storefront gets each good's tags and, for goods with **Show ingredients** on, its ingredient names.
   Script 0.38.0 needs only steps 1 and 4: it adds hero image upload (**Settings > Storefront content > Hero image**) and changes the customer messages to say "order" and "cart" instead of "request".
   Script 0.39.0 needs only steps 1 and 4: goods no longer have options (D-093). Old orders keep the choices they were saved with.
   Script 0.40.0 needs only steps 1 and 4: it adds the background tint (**Settings > Appearance > Background tint**). Your shop gets the warm tint until you pick another (D-097).
   Script 0.41.0 needs only steps 1 and 4: **Settings > Storefront content** can now change the headline and description at the top of your storefront, hide the quick facts, set how many days ahead customers must order, reword or hide the special request panel, and add a photo beside Our story (D-099). If the app offers **Set up my Sheet**, it's safe to tap; it only adds the new rows.
   Script 0.42.0 needs only steps 1 and 4: **Settings > Storefront content** now has **Shop name** (now under **Settings > Brand**). BakeDesk shows it everywhere, including at the top of the admin, instead of your spreadsheet's file name (D-100).
   Script 0.43.0 needs only steps 1 and 4: headings get a stronger text color, and cards, dialogs and sheets sit closer to the page color (D-103). Until you update, headings use the body text color.
   Script 0.44.0 needs only steps 1 and 4: it adds the high-contrast colors behind the storefront's **High contrast** switch (D-104). Until you update, the switch still works but only strengthens text and borders, not your accent color.
   Script 0.45.0 needs only steps 1 and 4: **Settings > Appearance > Button color** can keep your exact accent color on buttons in light or dark mode (D-108).
   Script 0.46.0 needs only steps 1 and 4: BakeDesk never shows your spreadsheet's file name. It shows **Settings > Brand > Shop name**, or "Your shop" until you fill it in. If that field still shows your file name, type your shop name and save (D-111).
   Script 0.47.0 needs only steps 1 and 4: every email now starts with your shop name and uses your storefront colors, with your logo at the bottom. Choose the header, button color, background and sign-off under **Settings > Messaging > Emails**, and send yourself a test there (D-112). Telegram phone alerts are gone (D-113): run `setup` once to take the old Telegram rows out of your Settings tab, and you can delete your bot in Telegram with @BotFather (`/deletebot`). Update the script before saving **Settings > Alerts** again; an older script won't accept the save. The new **Payment hasn't arrived** button on an order, and the updated invoice email after you edit an order, also need this version (D-115).
   Script 0.48.0 needs steps 1 and 4, then run `setup` once to add the **Gallery** and **Reviews** tabs. Then pick gallery photos under **Settings > Storefront content > Gallery**, and see customer reviews under **Settings > Reviews** (D-116).
   Script 0.49.0 needs only steps 1 and 4: **Settings > Storefront content > Top of your storefront** can show a map pin and your town, like Prescott Valley, AZ, under the buttons (D-118). Update the script before turning it on; an older script won't accept the save.
   Script 0.50.0 needs steps 1 and 4, then run `setup` once (it adds two Goods columns). New files go into a tidier Drive layout: **Goods** (a folder per good, with its recipe and a **Photos** folder), **Customer inspiration** (a folder per order), **Storefront** (logo, hero and Our story photos, with **Drops** and **Gallery** inside) and **Backups**. The main folder is called "BakeDesk - " and your shop name, and follows it when you change it (D-120). Your existing photos and recipes stay where they are and keep working; you can drag them into the new folders in Drive if you like. If you made the main folder yourself, BakeDesk can't rename it; rename it in Drive.
   Script 0.51.0 needs steps 1 to 4: the new `appsscript.json` adds permission to manage your calendars, so run `authorize` and approve it. Then turn on **Settings > Google Calendar** to put confirmed orders and drops on your calendar (D-122). For delivery routes, set your **Pickup address** under **Settings > Ordering rules**; routes start and end there.
   Script 0.52.0 needs steps 1 and 4, then run `setup` once: it adds the `admin_emails` row to your Settings tab, so a second Google account can sign in (see **Let a second person sign in** below). Up to 6 devices now stay signed in (D-124).
   Script 0.54.0 needs only steps 1 and 4: on **Goods**, tap **Select** to pick several goods and change them all at once (D-129).
   Script 0.55.0 needs only steps 1 and 4: your email and phone no longer go out with the storefront's public data (D-130). The website already hides them; this version stops sending them.
   Script 0.56.0 needs steps 1 and 4, then run `setup` once (step 5): it adds four color columns to the **Drops** tab, so a drop can have its own colors (**Use special colors for this drop** in the drop editor, D-131).
   Script 0.57.0 needs only steps 1 and 4: with instant saves, the script turns down a change to something that was changed on another device in the meantime, so one device can't quietly undo another's work (D-134).
   Script 0.73.0 needs only steps 1 and 4: it adds the **Farmstand** tab (pick what's at the stand, open and close it, set a usual closing time), the **Visible sections** switches under **Settings > Storefront content**, and the farmstand banner at the top of your storefront, which replaces the News banner (D-155 to D-158). You don't need to run `setup`: new Settings rows are added the first time you save them. Your old banner words stay in the Sheet but no longer show.
   Script 0.69.0 needs steps 1 and 4, then run `setup` once (step 5): it adds a column to the **Drops** tab so a drop can have its own hero icons (D-151).
   Script 0.68.0 needs steps 1 and 4, then run `authorize` once more so the 10-minute menu check is turned on. It keeps the fast menu copy up to date (see **Make the storefront load fast** below, D-149).
   Script 0.67.0 needs steps 1 to 4: the new `appsscript.json` adds permission to use Firestore, so run `authorize` and approve it. It adds `checkFirestore`, a one-time test for the faster storefront (D-149); nothing changes for customers yet.
   Script 0.66.0 needs only steps 1 and 4: it adds **Background** to **Settings > Appearance**, to set how light your pages are and how much cards stand out (D-147).
   Script 0.64.0 needs only steps 1 and 4: it adds the **Eyebrow** under **Settings > Storefront content**, the small words above your headline (D-145).
   Script 0.63.0 needs steps 1 and 4, then run `setup` once (step 5): it adds the `secondary_color` setting and a `secondary_color` column on **Drops**, for the optional **Secondary color** on Appearance (D-144). Until you run it, section labels stay gray.
   Script 0.59.0 needs steps 1 and 4, then run `setup` once (step 5): it adds a `kind` column to **Goods** and a **BoxContents** tab for boxes (Goods, then the **Boxes** tab, D-137). The same `setup` run also fills in **Allergens** on your existing goods from their recipes, once (D-138). Until you update, saving a box's contents won't work.
5. Run `setup` once (or tap **Set up my Sheet** if the app shows it), so your Sheet gets any new tabs or columns.
   Script 0.27.0 needs this step: `setup` adds two Orders columns and turns on the daily customer reminders (8 am). Choose which reminders to send under **Settings > Alerts > Customer reminders**.
   Script 0.32.0 needs this step too: `setup` adds the **Drops** tab and a `drop_id` column on Orders. Until you run it, the script stops with a message about a missing tab.
   Script 0.33.0 needs this step too: `setup` adds the **Messages** tab for customers' messages (Settings > Messages).
   Script 0.35.0 needs this step too: `setup` adds the **Tags** tab and two Goods columns (`tag_ids`, `show_ingredients`) for **Settings > Categories and tags**. Until you run it, the script stops with a message about a missing tab or column.
   Script 0.37.0 needs this step too: `setup` adds a `photo_file_id` column on **Drops** (for the drop photo) and the `storefront_requests` setting. From this version, one drop runs at a time and leads the storefront, and outside a drop customers order by message. Until you run it, the script stops with a message about a missing column.
   Script 0.56.0 needs this step too: `setup` adds `accent_color`, `tint_color`, `exact_buttons_light` and `exact_buttons_dark` on **Drops**, for a drop's own colors. Until you run it, drops keep your shop's colors.

**Alerts (optional):** in the app, open **Settings > Alerts**. Turn on **Email me**, then tap **Save alerts** (this also stores the site address the alert links use; tap it again if the site moves). Then tap **Send a test alert**. Alerts come by email only (D-113). To text a customer, open their order and tap **Text a reminder** or **Text**; it opens Messages on your phone with the text filled in.

**Use a logo in email headings (optional, script 0.79.0; resizing and position need 0.83.0):**
1. Update your shop script using **Updating the script later**, steps 1 and 4. No new permissions or `setup` run are needed; saving adds the settings.
2. Open **Settings > Brand** and add the logo you want to use, if it is not already there.
3. Open **Settings > Messaging > Emails**.
4. Under **Email heading**, choose **Main logo**, **Header logo** or **Second header logo** instead of **Shop name**.
5. Set **Logo height (pixels)** to a whole number from 32 to 192 (96 is the default). The logo keeps its proportions; very wide logos fit within the email.
6. Under **Logo position**, choose **Left** (the default) or **Center**. This changes only the heading logo, not the email text or footer.
7. Check the **Customer invoice** and **Alert to you** previews in **Light** and **Dark**.
8. Tap **Save emails**.
9. Tap **Send me a test email** and check your inbox.

**Having trouble?** A logo choice is unavailable until that logo is added in Brand. If the logo is removed later, emails show your shop name instead. When a mail app blocks images, the logo's alt text is your shop name; how it displays depends on the mail app. A logo keeps its original colors in both modes, so choose one that reads on your header background. If saving fails, check that you updated the existing script deployment, not just its editor.

**Print from your Sheet (optional):** after **Refresh the Sheet reports for paid-only orders**, the new **Report: Open Orders** and **Report: Bake List** tabs show the next 7 days of verified fully paid work. B3/B4 set the dates; TRUE in B6 includes paid Complete orders. B5 is not a request switch. Print with **File > Print**. Preserve customized old tabs and use the app's **Print** tab until the new formulas have been checked.

**Instant saves:** most changes in the app show at once and are sent to your Sheet in the background. The top of the app says **Saving…** while they go, **N unsent** while you're offline (they're sent when you're back), and **N didn't save** if one couldn't be saved; tap it to see why and try again. Wait for **Saving…** to finish before you sign out. New items, emails, invoices and photos still wait for your Sheet (D-134).

**When changes show up:** a save in the app shows on your other open tabs and on the storefront right away. The saved message says **Updating your storefront…** and then **Your storefront is up to date.** once customers see it (D-114). An open storefront on another device checks for changes every 30 seconds. Changes typed straight into the Sheet can take up to about a minute, because the script keeps a 1-minute copy of the storefront. With the fast menu copy turned on, a customer who opens the storefront sees the copy first and the live menu a few seconds later; Sheet edits reach the copy within 10 minutes.

**If the app says "unexpected problem (reference ABC123)":** open your script in Apps Script. In the function menu at the top (next to **Debug**), choose `showProblems` and click **Run**. The log at the bottom lists the newest problems, each starting with the time and its reference. Copy the one with your reference. Only you can see these; customers only ever see the reference. (Google’s **Executions** page doesn’t keep logs for runs that come from the web app, so the details aren’t there.)

### 🔧 Make the storefront load fast (free, optional)

Google takes about 3 seconds to start your shop script, every time. To skip that wait, the script keeps a ready copy of your storefront in your own free Firebase database, and customers see it straight away. The live menu replaces it a few seconds later, and **Submit order** waits for the live menu, so nobody can order something that's gone (D-149). While a customer has the storefront open, your saves show up on it within a few seconds (D-164). Firebase's free Spark plan needs no card; BakeDesk uses one read per visit, well under its 50,000 a day.

Use the same Google account that owns your shop's Sheet for every step.

1. Open `https://console.firebase.google.com/` and click **Create a Firebase project** (older pages say **Add project**). Ignore anything about Firebase Studio or building an app with AI. Name it (for example "Bakedesk"), click through the steps, and turn off Google Analytics and Gemini if asked. Leave it on the free **Spark** plan; never click **Upgrade**.
2. In the left menu, open **Databases & Storage > Firestore** (older pages say **Build > Firestore Database**) and click **Create database**. If asked for an edition, choose **Standard**. Pick a location near you, choose **Production mode**, and click **Create**.
3. Skip the **Rules** tab: the script installs the rules for you in step 6 (script 0.76.0 and later). They let anyone read only the storefront copy, let only your signed-in admin devices read your shop's data, and let no browser write anything. To check them later, open the **Rules** tab; don't edit them there, because the script puts its own back the next time you run `setup` or `authorize`.
4. Click the gear next to **Project Overview**, then **Project settings**. Copy the **Project ID** (lowercase, like `bakedesk-1a2b3`, not the project name).
5. In Apps Script, open **Project Settings** (the gear on the left), scroll to **Script properties**, click **Add script property**, and add `FIREBASE_PROJECT_ID` with your Project ID. Click **Save script properties**.
6. In the function menu at the top of the editor, choose `authorize` and click **Run**. Approve the Firestore and Firebase permissions if Google asks. This installs the Firestore rules and turns on a check every 10 minutes that keeps the copy up to date. The log should say **Installed the Firestore rules.**
7. Choose `publishStorefront` and click **Run**. The log should say **Published the menu.**
8. On GitHub, add the repository variable `FIREBASE_PROJECT_ID` with the same Project ID (see **Site settings** above), then run **Actions > Verify and deploy > Run workflow**.

From then on, every save in the app and every new order refreshes the copy (it writes only when something changed).

**Having trouble?**
- **"Missing or insufficient permissions" (403):** the Google account running the script isn't a member of the Firebase project. In Firebase, open **Project settings > Users and permissions**, add that account as **Owner**, then run `publishStorefront` again.
- **"Publishing failed":** run `showProblems` to see why. To test everything at once, run `checkFirestore`; it says whether the script can write and whether anyone can read.
- **The storefront still waits:** check the GitHub variable is the Project ID (not the name) and that the site was rebuilt.
- **To turn it off:** delete the `FIREBASE_PROJECT_ID` GitHub variable and rebuild. Customers go back to waiting for the live menu.

### 🔧 See what customers do in Google Analytics (free)

Customer pages (the storefront, checkout and invoice) load your Google Tag Manager container `GTM-WMMJW5J6` (D-206). The admin never does. The site sends these events, with goods, amounts and payment methods only, never names, contacts, addresses, notes or invoice links:

| Event | When |
| --- | --- |
| `view_item` | A customer opens a good |
| `add_to_cart` | They tap **Add to order** |
| `remove_from_cart` | They remove a good or cancel the cart (`removed_by`: `cart` or `cancel_order`) |
| `begin_checkout` | They open the checkout page |
| `checkout_step` | Each checkout step they reach (`step_name`: `day`, `handoff`, `details`, `contact`, `review`) |
| `purchase` | An order is placed (not test orders); `transaction_id` is the order number |
| `generate_lead` | A message is sent (`lead_source`: `message_to_order` or `special_request`) |
| `payment_link_click` | They tap a **Pay with** button (`payment_method`) |
| `payment_reported` | They tap **I sent payment** and it saves (`payment_method`) |
| `social_click` | They tap a social link under **Contact** (`link_label`) |

In Tag Manager (`https://tagmanager.google.com/`):
1. Add a **Google tag** with your GA4 Measurement ID (`G-…`), firing on **Initialization - All Pages**.
2. Add a **Custom Event** trigger with event name `view_item|add_to_cart|remove_from_cart|begin_checkout|purchase` and **Use regex matching** on.
3. Add a **Google Analytics: GA4 Event** tag with **Event Name** `{{Event}}`, under **More settings > Ecommerce** tick **Send Ecommerce data** (source: Data Layer), and fire it on that trigger.
4. Add another **Custom Event** trigger for `checkout_step|generate_lead|payment_link_click|payment_reported|social_click` (regex on), and a GA4 Event tag with **Event Name** `{{Event}}`. Under **Event Parameters**, add each name from the table (like `step_name`, `payment_method`, `link_label`) with a **Data Layer Variable** of the same name.
5. Click **Preview**, open the storefront, and check the events show up. Then click **Submit** to publish.

In Google Analytics, register `step_name`, `lead_source`, `payment_method` and `link_label` under **Admin > Custom definitions** so reports can show them. **Reports > Monetization > Ecommerce purchases** shows the most viewed and added goods. For checkout drop-off, use **Explore > Funnel exploration** with the steps `begin_checkout`, `checkout_step` for each `step_name`, then `purchase`.

### 🔧 Let admin devices sign in to Firebase (free, optional)

This gets your admin ready to load straight from Firebase in a later update, instead of waiting about 3 seconds for the shop script each time. Do **Make the storefront load fast** first. Nothing looks different yet, and you don't sign in again: each signed-in phone or computer quietly gets its own Firebase sign-in, and the shop script adds it to a private list. Only devices on that list can read your shop's data in Firebase, and signing out takes the device off the list (D-168).

1. Open `https://console.firebase.google.com/` and pick your project.
2. In the left menu, open **Security > Authentication** (older pages say **Build > Authentication**). If you see **Get started**, click it.
3. Open the **Sign-in method** tab, click **Anonymous**, turn on **Enable**, and click **Save**. ("Anonymous" only means the device signs in without a password; it still can't read anything until your shop script lists it.)
4. Click the gear next to **Project Overview**, then **Project settings**. On the **General** tab, copy the **Web API key** (it starts with `AIza`). It is public by design: it only names your project.
   If there's no Web API key, scroll to **Your apps**, click the **</>** (Web) button, name it "BakeDesk", leave Hosting off, click **Register app**, and copy the `apiKey` value it shows.
5. On GitHub, add the repository variable `FIREBASE_API_KEY` with that key (see **Site settings** above), then run **Actions > Verify and deploy > Run workflow**.
6. Make sure the shop script is 0.76.0 or later (see **Updating the script later**).
7. Open the admin on each device you use. To check it worked: in Firebase, open **Databases & Storage > Firestore > Data**. A `devices` collection with a `main` document should appear, with one line per signed-in device.

**Having trouble?**
- **No `devices` document appears:** check Anonymous sign-in is on, the GitHub variable is the Web API key (39 characters starting with `AIza`), the site was rebuilt, and the script is 0.76.0. Run `showProblems` in Apps Script for any saved problem.
- **To turn it off:** delete the `FIREBASE_API_KEY` GitHub variable and rebuild. The admin keeps working through the shop script.

### Import recipe images with an agent

This is an optional agent-assisted workflow, not an upload feature inside BakeDesk. Recipe photos can have different layouts, units and wording. The project skill helps an agent read them, standardize measurements and show you a review before saving anything. No new service, package or Google permission is needed.

1. Attach the recipe photos in a BakeDesk agent chat and ask: **Use the recipe-image-import skill to prepare these as Hidden Goods.**
2. Read the review. Check quantities, recipe sections, yield, unclear text and missing pages. Choose which optional frostings, fillings and ingredient alternatives you actually use. The agent must not invent missing amounts or convert cups to grams unless that gram amount is printed.
3. Tell the agent exactly which recipes and changes you approve, or approve all of them as-is with their documented gaps. A plan approval does not approve the recipe readings. Unapproved recipes stay out of the runnable batch. Imports stay **Hidden** by default: that is an existing **Status** in the good editor and keeps a good off the storefront. If you explicitly ask to publish the batch, the agent adds `publish: true`; those Goods become **Active** after the whole import verifies. Recipe Docs always stay private.
4. Give the agent the address of the exact spreadsheet you intend to change. During migration, say which is the **new** Sheet; a previous run's log or a matching document title is not confirmation. The agent generates the private batch with `npx tsx tools/prepare-recipe-import.ts --sheet-id CONFIRMED_SHEET_ID PRIVATE_BATCH.json PRIVATE_OUTPUT.gs`, pinning both preview and apply to that destination. The output stays outside the repository; nothing is sent to Google. For an unapproved readable review, use `--review` instead of `--sheet-id CONFIRMED_SHEET_ID`.
5. Update the intended shop's script to 0.53.4 or later using **Updating the script later**, steps 1 and 4. This supports destination-pinned preview and Google's exported degree symbols. An already-current Sheet needs no new permissions or `setup` run for this feature. If an earlier batch stopped after writing records, do not restart it in that same Sheet; reconcile its records first. Importing into a different, confirmed new shop is a separate create-only batch, not recovery of old IDs.
6. Open that exact confirmed Sheet, then **Extensions > Apps Script**; do not reuse an old shop's editor tab. Beside **Files**, click **+ > Script**, and name the separate file `RecipeBatch`. Do not replace the general `Code.gs` or `shop.gs` with the batch.
7. Paste the generated private batch file into `RecipeBatch` and **Save**.
8. In the function menu beside **Debug**, choose **previewRecipeImportBatch**, then click **Run**. Read the result in the **Execution log**, including `publish: true` for a batch you asked to publish, or `false` for Hidden Goods. Preview changes no Sheet, Drive, Settings or cache data.
9. Check that the reported `sheetId` matches the already-confirmed Sheet address. Its ID is between `/d/` and `/edit`. Both functions are already pinned; do not copy an ID from a previous log or edit the generated code. A wrong destination must stop the run, not be changed to match whichever editor is open.
10. Choose **applyRecipeImportBatch**, then click **Run**. Do not start a second run while it is saving.
11. Read the result. Expect `ok: true` and `state: "verified"` for every Hidden recipe, or `state: "published"` for every recipe in a publishing batch. These mean its new row, ingredients and Doc were read back; publication also checks the Active status. Open **Admin > Goods**, include Hidden goods if needed, and check each recipe. Open its Google Doc and confirm it is private in your good's Drive folder.
12. If the result is `ok: false`, the run times out, or any result is intermediate (`reserved`, `incomplete` or `publishing`), stop. Some writes may already have succeeded, including Active Goods if publication started. Check the reported Goods' statuses and give the agent their record/Doc IDs and error, not passwords or session tokens. Running the batch again is not a repair.
13. After checking and reconciling the result, remove the separate `RecipeBatch` file from the script editor before a later deployment. Keep the private batch and result in your own records if needed.
14. Before taking customer orders, review each good's price, selling quantity, availability, allergens, optional components and ingredient display, even if you chose to publish it immediately. A recipe's batch yield is not its selling quantity. Blank allergens mean **not reviewed**, not allergen-free. Edit ingredients in the app; edit method text through **Open in Google Docs**.

**Having trouble?** If the function menu shows only `importRecipeBatch`, the separate private batch file has not been added or saved correctly. Do not run that helper directly: it requires the recipe data and a preview/apply choice supplied by the generated functions. A `mode: Invalid discriminator value` error from running it directly happens before any recipe writes. Add and save the complete separate `RecipeBatch` file, then choose `previewRecipeImportBatch`. Your existing general script may be named `Code.gs`; that name is fine. An existing name or import key blocks the batch without overwriting it; review that record and ask for a reduced approved batch instead. A destination mismatch means you opened another shop or pasted the wrong ID; run preview in the correct Sheet again. Missing tabs/headers mean setup is incomplete: finish the normal setup steps before importing. If `importRecipeBatch` is not defined, update the general shop script first. Do not run `setup` automatically or grant broader permissions just to get past an import error.

**Measurement limits:** ingredient quantities are stored as numbers with their original readings kept in the good's private recipe notes. The app currently displays/scales quantities to two decimals, so a displayed `0.13` can represent a stored `0.125` (1/8). Unknown/ranged amounts and yields stay unset until you supply an exact value. Imports from script 0.107.0 save the method and notes in BakeDesk (the good's **Recipe** tab) and make no Google Doc. Make or update the Doc from that tab when you want to print.

#### Recover a stopped recipe import

Do not run the original batch again or delete its records. Give the agent the execution result and, for an older import's Doc comparison failure, its private **File > Download > Web Page (.html, zipped)** export. After reviewing the cause, explicitly approve recovery of the existing records. This is separate from changing the recipe readings.

1. Get the updated general script (0.53.3 or later) and a private recovery file prepared with your exact existing IDs. The agent generates it using `npx tsx tools/prepare-recipe-import.ts --recover PRIVATE_PLAN.json PRIVATE_RECOVERY.gs`; do not enter or guess IDs yourself.
2. Open the shop Sheet's **Extensions > Apps Script**.
3. Replace the general code in `Code.gs` (or `shop.gs`) with the updated general script, then **Save**.
4. Replace all the old temporary `RecipeBatch` code with the supplied recovery file, then **Save**. Leave `appsscript.json` alone. Do not deploy while the private file is present.
5. In the function menu beside **Debug**, choose **previewRecipeRecovery**, then **Run**. Do not select the underlying `importRecipeBatch` helper.
6. Check the **Execution log**: `ok: true`, the correct Sheet ID, the expected `existingGoods`, `keepExistingDocs` (recipes already saved) and `fillMissingRecipes` counts, and your requested `publish` choice. Preview changes nothing.
7. Choose **applyRecipeRecovery**, then **Run** once. Success requires `ok: true` and every result `published` for a publishing batch, or `verified` if staying Hidden.
8. Check the existing Goods, their ingredients and recipes in the app.
9. After reconciling the result, delete only the temporary `RecipeBatch` script file.
10. Choose **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy** to update the existing web app. Its URL stays the same.

**Having trouble?** Recovery refuses mismatched IDs, changed recipe details or a previous recovery reservation rather than replacing content. If it stops or times out, preserve the result and reported IDs; do not run it again. Even a failed response can follow a successful write. The agent must reconcile that new state before proposing another repair. No new permissions, Sheet columns or `setup` run are required for an already-current shop.

### 🔧 Sign in and pair your iPhone

1. Open the site, tap **Baker sign-in** at the bottom of the storefront, and use **Sign in with Google** with the shop's account (the one the shop script runs as) or an account listed in `admin_emails` (next section). Any other account is refused.
2. The Home Screen app on an iPhone keeps its own storage, separate from Safari. To sign it in, open admin on a signed-in device, go to **Settings > Pair a device**, and type the 8-character code in the app's sign-in screen within 5 minutes. Each code works once.
3. Sign-in lasts 30 days from the last time you use it. Up to 6 devices stay signed in; signing in on a seventh signs out the one used least recently. **Settings > Sign out of this device** ends it right away. Sessions are listed (as hashes, never the real key) in the **Sessions** tab of your Sheet; deleting a row there signs that device out.

### 🔧 Write blog posts at annathanfarms.com/admin (script 0.111.0, BLOG-05)

The blog has its own simple admin, separate from the shop admin, at `https://annathanfarms.com/admin`.
1. In Google Cloud, open **Google Auth Platform > Clients**, open the BakeDesk web client and add `https://annathanfarms.com` under **Authorized JavaScript origins**. Save. (Only the origin: no `/admin` on the end.)
2. Update the shop script to 0.111.0 or later. Photos go into a new **Blog** folder in your shop's Drive folder, made with the first photo.
3. Open `https://annathanfarms.com/admin` in Safari and sign in with Google. This address keeps its own sign-in. To pair the Home Screen app, use **Settings > Pair a device** in the shop admin and type the code on the blog admin's sign-in screen.
4. Tap **Share > Add to Home Screen**. It's named "Annathan Farms Blog" and opens straight to your posts.
5. A published post's page appears on the blog after the next site deploy. With the GitHub key below, publishing starts it for you; without it, open the repository's **Actions > Verify and deploy > Run workflow** on GitHub.

#### Let publishing update the blog (script 0.112.0, BLOG-06)

Publishing asks GitHub to rebuild the site, which takes about 3 minutes (a code change takes about 8, because it runs every check first). It's free because the repository is public.
1. On GitHub, signed in as the repository's owner, open **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**.
2. Name it "BakeDesk blog". Pick the longest expiration offered. Under **Repository access** choose **Only select repositories** and pick this repository. Under **Repository permissions** set **Actions** to **Read and write** (nothing else). Generate it and copy the key; it starts with `github_pat_`.
3. In the shop script, open **Project Settings (gear) > Script properties > Add script property**. Property: `GITHUB_DEPLOY_KEY`. Value: the key. Save. Never paste the key anywhere else.
4. Update the shop script to 0.112.0 or later and deploy a new version.
5. Publish a post: the message says "The blog updates in about 3 minutes." If it says the blog couldn't start updating, the key is wrong or expired: make a new one and replace the value. **Update the blog** on the Posts page tries again.

#### Show Google ads on blog posts (free, optional; script 0.123.0, BLOG-23)

Google AdSense is free to join and pays you for ads on your blog posts. Ads only ever show on blog posts (never the shop, the landing page, the blog's front page or category pages), at most 4 a post, each labeled "Advertisement". Ads stay off until you switch them on, and you should only do that after Google approves the site.
1. Update the shop script to 0.123.0 or later and deploy a new version. **Settings > Ads** in the blog admin shows only after that.
2. Apply: go to https://adsense.google.com, sign in with your Google account and tap **Get started**. Add the site as `annathanfarms.com`. Google sends you to **Sites** to connect it.
3. Copy your publisher ID: in AdSense open **Account > Settings > Account information**. It looks like `ca-pub-1234567890123456` (16 numbers).
4. In the blog admin open **Settings > Ads**, paste it in **Publisher ID**, leave **Show ads on blog posts** off, and tap **Save**. The blog rebuilds (about 3 minutes) and then has your `ads.txt`. Check it: open `https://annathanfarms.com/ads.txt`; it shows one line starting `google.com, pub-`.
5. Back in AdSense **Sites**, choose **Ads.txt snippet** as the way to connect (or **Meta tag**: the blog pages already carry it), tick that it's done and tap **Verify**, then **Request review**. Review can take a few days to a few weeks. The site needs some published posts and the **Privacy** page (already in the blog's footer).
6. Make the in-article ad unit: in AdSense open **Ads > By ad unit > In-article ads**, name it "Blog posts" and tap **Save and get code**. In the code, copy only the number after `data-ad-slot="` and paste it in **Ad unit ID** in **Settings > Ads**. Save. Leave **Auto ads** off in AdSense: BakeDesk places the ads itself, and Auto ads would add pop-ups and sticky ads.
7. Set up Google's consent message. Visitors in Europe, the UK and Switzerland must be asked before ads use cookies, and Google shows that message for you, free. Nothing to build or paste. In AdSense open **Privacy & messaging**, find **European regulations** and tap **Create**. Pick `annathanfarms.com`, add the privacy page address `https://annathanfarms.com/blog/privacy/`, choose your languages and tap **Publish**. AdSense's own ad script then shows the message, only to visitors in those countries, and only on pages with ads. You can also make a **US state regulations** message the same way. Google's guides: https://support.google.com/adsense/answer/10960768 and https://support.google.com/adsense/answer/10961068.
8. When AdSense **Sites** says the site is **Ready**, open **Settings > Ads**, switch on **Show ads on blog posts** and tap **Save**. The blog rebuilds and ads appear within about an hour as Google fills them.
9. To keep ads off one post, open it and tick **No ads on this post**. To stop all ads, switch **Show ads on blog posts** off and save: nothing from Google loads after the rebuild.

#### Add a recipe card to a post (script 0.124.0, RECIPE-LINK-01)

A post's recipe card comes from one of your goods, so the recipe lives in one place.
1. Update the shop script to 0.124.0 or later and deploy a new version. No setup run is needed. **Recipe** in the post editor shows only after that.
2. In the shop admin, open the good's **Recipe** tab. It needs at least one ingredient and one step. Tap **Edit ingredients** to add **Prep time** and **Bake time** if you like.
3. In the blog admin, open the post and pick the good in **Recipe**. Check the preview, then **Publish** or **Update**.
4. Later changes to the good's recipe in Goods update the post by themselves; the blog rebuilds (about 3 minutes).

#### Write your Our story page (script 0.126.0, PAGES-01)

The blog has **Pages** that stay put, like Our story, at `…/blog/our-story/`.
1. Update the shop script to 0.126.0 or later and deploy a new version. No setup run is needed. **Pages** in the blog admin asks for the update until then.
2. In the blog admin, open **Pages**. **Our story** is already there as a draft. Open it, write, add a cover photo if you like, then tap **Publish**.
3. Once it's published, the **Read our full story** button on the shop, landing page and blog goes to it, and it shows in the menu (untick **Show in menu** to take it out). Tap **New page** to add more pages.

#### Show up in Google Maps and local search (free, optional, LOCAL-01)

The blog already tells Google that Annathan Farms is a bakery, with the name, logo, contact email, phone and social pages you entered in **Brand** in the shop admin. It never includes your street address. To show up on Google Maps and in "bakery near me" searches, make a free Google Business Profile:
1. Go to [business.google.com](https://business.google.com) and sign in with the shop's Google account.
2. Add your business: name **Annathan Farms**, category **Bakery**.
3. When asked about a location customers can visit, choose **No** if you don't want your address public. Then add the towns you deliver to or serve.
4. Add the website `https://annathanfarms.com`, your phone number, and your hours if you have regular ones.
5. Google asks you to verify that the business is yours (often a short video or a phone call). Follow its steps.
6. Use the same name, phone and website everywhere: in Brand, on the profile and on your social pages. Matching details help Google trust them.

### 🔧 Let a second person sign in

The shop's own Google account can always sign in. To let one more person in too (for example the owner and the baker, D-124):
1. In the shop's Sheet, open the **Settings** tab and find the row whose key is `admin_emails` (run `setup` if it isn't there). Type their Gmail address in its **value** cell. For more than one, put commas between them.
2. In Google Cloud, add the same address under **Google Auth Platform > Audience > Test users** (step 7 of "Get the Google client ID"). Google won't let them sign in otherwise.
3. They sign in with Google as usual. To remove someone, clear their address and delete their rows in the **Sessions** tab.

### 🔧 Move the shop to another Google account

**Keep your existing data: transfer ownership, do not create an empty shop.** This procedure is for two personal Google accounts. It keeps the same Sheet, attached script, photos, recipe Docs and Firebase project, with their existing IDs and links (D-173). It does not merge older/test shops or change the website's domain.

Customers still receive their own invoices, payment emails and reminders. After the switch, those emails are sent by the new account; shop alerts go to it too. Customer replies use **Settings > Brand > Contact email**, which you must change separately.

Use separate browser profiles for the old and new accounts. For the new account's steps, a private window signed in only to that account helps prevent account mix-ups. Keep passwords, customer backups and script/session details private; never put them in GitHub.

**Two important differences:** transferring a folder does not transfer the files inside it. Transferring the script does not transfer its existing deployment's owner. Transfer every referenced file, then create a **new deployment** under the new account.

#### Identify and back up the current live shop

1. Open [BakeDesk's repository variables](https://github.com/NateBaldwinDesign/Bakedesk/settings/variables/actions).
2. Save the existing `SHOP_URL`, `GOOGLE_CLIENT_ID`, `FIREBASE_PROJECT_ID` and `FIREBASE_API_KEY` in private notes.
3. In the old account, open the shop's Sheet.
4. Open **Extensions > Apps Script**.
5. Open **Deploy > Manage deployments**.
6. Compare its **Web app URL** with the saved `SHOP_URL`.
   **Having trouble?** If they differ, stop and locate the live Sheet. An older/test Sheet may contain different data. Do not transfer or combine it by mistake.
7. Record the live Sheet's URL and the populated row counts for every data tab.
8. Record the Settings values and every referenced file/folder ID, including recipes, photos, customer inspiration, receipts and backups. Include referenced files outside the main shop folder.
9. In the live Sheet, choose **File > Make a copy** for a private pre-move backup. Do not run or deploy the script attached to this backup.
10. Save private copies of the original script code and `appsscript.json` on your computer.
11. In the original script's **Project Settings**, record its **Script ID**, existing **Google Cloud Platform (GCP) Project** association, time zone and **Script properties**.
12. In **Triggers**, record the existing jobs and schedules. Each account must inspect its own jobs; Google does not show another editor's triggers here.
13. In Drive, use **Download** to back up the shop's files to your computer. Retain the original file-ID list; downloaded Docs may be converted, and these downloads are not replacements for live files.
14. In [Google Calendar](https://calendar.google.com/), beside the old **BakeDesk** calendar, open **More > Settings and sharing**.
15. Click **Export calendar** and keep the export privately.
16. Check that the new account has enough free Drive storage before accepting ownership.
   **Having trouble?** Stop if the files exceed the free allowance; do not buy storage or delete data to get past this step. **Back up now** is an additional Sheet backup, not a complete backup of Drive assets or calendar history.

#### Add the new account and keep existing editors

1. In the live Sheet's Settings tab, add the new address to `admin_emails`, keeping all existing addresses.
2. Add the old owner's address to the same value if it is not already there. After the switch, it must be listed explicitly to keep app access. Separate addresses with commas.
3. In [Google Cloud Console](https://console.cloud.google.com/), select the existing project containing BakeDesk's sign-in client.
4. Open **Google Auth Platform > Audience > Test users**.
5. Add the new address if the client is in Testing; keep existing users and publishing status unchanged.
6. In that project's **IAM & Admin > IAM**, use **Grant access** to add the new account as **Owner**. Keep existing members and complete any invitation Google presents.
7. In [Firebase Console](https://console.firebase.google.com/), select the existing project matching `FIREBASE_PROJECT_ID`.
8. Open **Project settings > Users and permissions**.
9. Click **Add member** and add the new account as **Owner**. Keep the existing project and free Spark plan.
10. In the new account, confirm you can open both existing projects.
11. Sign in to the current live admin with the new account.
    **Having trouble?** App access uses `admin_emails`; Google sign-in may also need a Test users entry. Cloud/Firebase ownership is a separate permission. Do not create replacement projects or change the client ID.

#### Transfer the same Sheet, script and all files

1. In the old account, open the live Sheet's **Share** dialog.
2. Add the new account as **Editor** if needed.
3. Confirm the retained editors also have the intended direct Sheet access. Signing in to BakeDesk does not grant direct Sheet or Docs access.
4. Next to the new account, open the permission menu.
5. Choose **Transfer ownership**.
6. Send the invitation.
7. In the new account's Drive, search for `pendingowner:me`.
8. Open the Sheet's **Share > Accept ownership?** and click **Accept**.
9. Verify the new account is **Owner** and the Sheet's URL/file ID is unchanged.
10. From that Sheet, open **Extensions > Apps Script**.
11. Verify its Script ID and Cloud project association are unchanged. The attached script comes with the Sheet; do not create a replacement script or change its Cloud association.
12. Repeat the sharing, invitation and acceptance steps for every inventoried shop folder and file, including nested contents and referenced files outside the main folder.
13. Confirm each file has the new owner and retains its original ID and intended sharing.
    **Having trouble?** A shortcut is not the actual file. If another person owns a referenced file, ask its actual owner to transfer it. Recipe Docs, receipts and backups must stay Restricted/private, with only intended people granted access. Preserve existing unlisted photo sharing; never make the whole shop folder public.

Do not change data IDs, photo URLs or recipe URLs. The former owner becomes an Editor when ownership is accepted; confirm that access remains.

#### Prepare the new deployment

Choose a coordinated switch when no drop is open. Have every editor finish saving, resolve unsent changes and close old admin tabs. Do not send invoices or edit during the switch. Pausing ordering is not a complete maintenance mode: messages, reviews and invoice actions can still arrive. Keeping the same Sheet avoids stranding these records in an abandoned copy.

1. Under each account that installed jobs, open the original script's **Triggers**.
2. Remove only the recorded BakeDesk jobs: `dailyReminders`, `weeklyBackup`, `publishStorefront` and `copyToFirestore` where present.
3. In **Executions**, wait for any already-running job to finish.
4. In the original Sheet's Settings tab, set only `calendar_on` to `FALSE`.
   This temporary direct setting prevents sync without deleting history. Do not turn sync off through the app here: that action removes BakeDesk events from the old calendar.
5. In the new account, open the same attached script.
6. Check its code, manifest and `FIREBASE_PROJECT_ID` script property are intact. Do not replace working code or run `setup` just to change accounts.
7. Choose **authorize** in the function menu.
8. Click **Run** and approve the permissions with the new account. If Google shows **Google hasn't verified this app**, confirm this is your own shop script, then use **Advanced > Go to (project name) (unsafe) > Allow**.
9. Check the log confirms permissions and successful or already-current Firestore rules.
10. In **Triggers**, temporarily remove the new account's jobs too; `authorize` installs them automatically. Leave scheduled work stopped until the switch succeeds.
11. Choose **Deploy > New deployment**.
12. Select **Web app**.
13. Set **Execute as: Me**, confirming the displayed account is the new one.
14. Set **Who has access: Anyone**.
15. Click **Deploy**.
16. Save the new **Web app URL**, ending in `/exec`.
    **Having trouble?** A `/dev` URL is only for testing. Updating the old deployment does not change its sender account. Keep it active for rollback until the public checks pass.

#### Check the new deployment before publishing

These are owner-run browser checks; ask separately before having an agent run them. The local site uses your real shop, not mock data.

1. On your computer, save a private copy of the project's `.env.local` for rollback.
2. In `.env.local`, replace only `VITE_SHOP_URL` with the new deployment URL.
3. Confirm `VITE_GOOGLE_CLIENT_ID`, `VITE_FIREBASE_PROJECT_ID` and `VITE_FIREBASE_API_KEY` match the existing repository values. Add missing Firebase entries with those exact names.
4. From the project folder in Terminal, run `npm run dev`, restarting an existing local server if needed.
5. Open the address Terminal prints and choose **Baker sign-in**.
6. Sign in separately with the new account and each retained editor.
7. Compare data counts with the inventory, allowing only identifiable real activity or deliberate settings/test changes.
8. Open every recipe preview and its **Open in Google Docs** link.
9. Check existing good, storefront, gallery and drop photos.
10. Upload a new photo on a clearly labeled temporary good, not over an original photo.
11. Confirm the new account owns that upload and it uses the expected existing folder tree.
12. In the same script project under the new account, run **copyToFirestore**.
13. Confirm its log says every tab reads back the same as the Sheet.
14. Run **publishStorefront** and confirm success or that the menu is already up to date.
15. Run **showProblems** and inspect any new access or publishing failures.
16. In **Settings > Messaging > Emails**, send the test email and check the sender is the new account.

**Stop if existing Drive access fails.** The script uses narrow `drive.file` permission; ownership or a publicly visible image does not prove app-level file access. Recipe exports and new uploads into the existing tree must work too. If they fail or duplicate folders appear, do not switch GitHub, grant broad Drive access or copy all assets as a workaround. Keep the IDs and get a separately approved repair plan. An origin error on local sign-in means the printed local origin needs authorizing on the existing Google client.

Do not run `checkFirestore` for this move: that old spike writes a test document over the published menu location. Use the two copy/publish functions above.

#### Switch the live app and email

1. In the preview admin, open **Settings > Brand**.
2. Set **Contact email** to the new address and save. This sets customer Reply-To, separately from the deployment's sender.
3. Recheck both retained editors remain in `admin_emails`.
4. From the project folder, run `npm run verify`; resolve failures without skipping tests before publishing.
5. In GitHub's repository variables, change only `SHOP_URL` to the new `/exec` URL.
6. Open **Actions > Verify and deploy > Run workflow**.
7. Choose the intended verified branch and run it. Review its deployment configuration first so the separate pending domain cutover is not accidentally activated.
8. Confirm the workflow succeeds.
9. Reload the public site at its existing address and accept the app update if offered.
10. Sign in on each device again; use **Settings > Pair a device** for the iPhone Home Screen app if needed. The new deployment has a new shop ID.
11. Open a previously sent invoice link and confirm it still opens the same order.
12. Send an invoice for a clearly labeled test order addressed only to an inbox you control.
13. Inspect the message's **From**, **To** and **Reply-To**: new account as sender/reply address, test customer's inbox as recipient. The built-in test email alone does not check customer Reply-To.
14. In **Settings > Alerts**, save the existing choices and send the test alert.
15. Confirm the alert reaches the new owner's inbox.
16. Under the old account, open **Deploy > Manage deployments**.
17. Archive only the superseded deployment after public checks pass. Preserve the script and its versions.
18. Under the new account, run **authorize** again to install its scheduled jobs.
19. Confirm the applicable four BakeDesk jobs run once under the new account; have old editors recheck their own trigger lists for duplicates.
20. Use **Back up now** and confirm the new backup belongs to the new account in the transferred Backups folder.

Leave the client ID and Firebase variables unchanged. Old emails cannot be rewritten, and replies to them may still go to the old inbox. Keep checking it. Cached clients using the archived old URL must refresh before their next action succeeds.

#### Rebuild the separate calendar and retain history

1. Confirm the old deployment is archived, old jobs are stopped and the original calendar export is retained.
2. In the live Sheet's Settings tab, clear only `calendar_id` and `calendar_synced_at`; leave `calendar_on` as `FALSE` until the next step.
3. In the new live admin, open **Settings > Google Calendar**.
4. Choose the separate **BakeDesk calendar**, turn sync on and save.
5. Confirm the new calendar appears in the new account.
6. Use **Sync now** again if more events remain.
7. Check upcoming confirmed pickups, deliveries and drops against the Sheet.
8. In the new calendar's **Settings and sharing**, grant the retained editors the intended direct calendar access if they need it.

Keep the old calendar/export for history; hide the old calendar from view if upcoming events look duplicated. Do not import its export into the new synced calendar: imported events may lose BakeDesk's identifying tags and duplicate new events. Sync recreates events in its current window, not all historical events. Historical orders stay in the transferred Sheet.

#### Completion and rollback

Do not call the move complete until all original records/files are accounted for, all editor logins work, old photos and private recipe previews work, new uploads/backups use the transferred tree, Firebase copies match, old invoice links work, and email sender/recipient/reply fields are correct. Check Safari and the iPhone Home Screen app in light and dark mode. Only the new account should run scheduled jobs.

If checks fail before publishing, leave GitHub pointing at the old deployment. Restore local and recorded settings as appropriate and reinstall only the old account's jobs by running `authorize` under it, after confirming it still has required Drive/Firebase access.

If checks fail after publishing, stop the new account's jobs first. Restore the old `SHOP_URL`, reactivate the archived deployment through **Manage deployments > Archived > Edit > Deploy** if needed, and rebuild the site. Check old-account access before restoring its jobs. Restore recorded contact/calendar settings only after checking newly created events; delete neither calendar.

Rollback uses the same live Sheet: do not restore an old backup over new orders. Keep all transferred assets and both accounts. Never run both accounts' scheduled jobs at once.

Sources: [Google Drive ownership transfer](https://support.google.com/drive/answer/2494892), [bound script ownership and per-user triggers](https://developers.google.com/apps-script/guides/collaborating), [deployment ownership and reactivation](https://developers.google.com/apps-script/concepts/deployments), [Drive per-file permissions](https://developers.google.com/workspace/drive/api/guides/api-specific-auth), [calendar export](https://support.google.com/calendar/answer/37111).

The app name comes from `displayName` in `package.json`.

**Changing the site's built-in look (D-140).** The site shows your shop's colors, logo and titles before your Sheet loads. To change them:
- Colors: edit `SITE_THEME_INPUT` in `src/logic/theme.ts` to match **Settings > Appearance**, then run `npm run theme:default` and `npm run icons`.
- Icon: replace `brand/icon-source.png` with a square PNG of your logo (512 px is plenty), then run `npm run icons`.
- Tab titles: edit `src/siteBrand.ts`. Home Screen name: `displayName` in `package.json`.
- Publish. On iPhone, remove the Home Screen app and add it again to see a new icon or name.


#### Check which files the script can open (script 0.102.1)

Run this when photos or recipe Docs act up after a move. It only reads; it changes nothing.

1. Open the shop's Apps Script project signed in as the account the shop runs as.
2. Paste the new `dist-script/shop.gs` over the old code and click **Save**. No redeploy is needed.
3. In the function menu at the top, choose **checkFiles** and click **Run**.
4. Copy the text in the **Execution log**. It lists each kind of file (recipe Docs, goods photos, folders and so on) and names any the script can't open.


#### Copy the old account's files across (script 0.103.0, one time)

Do this only if `checkFiles` names files it can't open after an account move (D-217).

1. Signed in as the **old** account, open Google Drive. For each **BakeDesk - {shop}** folder that account owns, click **Share** and add the new account as a **Viewer**.
2. Signed in as the **new** account, open the shop's Apps Script project. Paste the new `dist-script/shop.gs` over the old code. Then replace everything in `appsscript.json` with the copy in `dist-script/appsscript.json`, which adds `drive.readonly`. Click **Save**. Don't redeploy.
3. Choose **adoptOldFiles** in the function menu and click **Run**. Approve the new permission ("See and download all your Google Drive files").
4. Copy the **Execution log**. It says how many files were copied and lists any it couldn't copy.
5. Install script 0.103.1 or later, which removes the permission again: paste the code, replace `appsscript.json` with `dist-script/appsscript.json` (no `drive.readonly`) and click **Save**. Then run **checkFiles**: it should say the script can open every file.

## Deploy

1. In the GitHub repository, open **Settings > Pages** and set **Source** to **GitHub Actions**. (Done.)
2. Publish changes to `main`. `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/` to the address configured in **Settings > Pages**. Pull requests run the same checks without deploying.

### Move BakeDesk to shop.annathanfarms.com (owner cutover pending)

The local deployment change is prepared for `https://shop.annathanfarms.com/`, with no `/Bakedesk/` after the domain. It has not been committed, pushed or deployed, and no account settings have been changed. The workflow now uses `VITE_BASE: /`. Until you complete this cutover, the published site stays at its existing address.

Use a GitHub Pages custom domain, not GoDaddy forwarding or URL masking. The new address stays in the address bar because it serves BakeDesk directly. This uses the existing free GitHub Pages hosting; no new service or package is needed. Leave the separate personal site's repository settings and all DNS records for `natebaldw.in` alone. Leave `annathanfarms.com`'s root, `www`, email records and nameservers alone too.

**Before starting:** the checkout contains other unfinished changes. Review the domain-related changes in `.github/workflows/deploy.yml`, `tools/site-build.test.ts` and these docs separately; do not publish unrelated work by accident. Run `npm run verify` on the version you intend to publish and resolve any failures before changing the live domain. Changing the repository's domain and publishing the root-path build are one cutover: either change on its own can temporarily leave BakeDesk unavailable. Do not publish the root-path build and leave the existing `/Bakedesk/` deployment in place.

1. Open **Google Cloud > Google Auth Platform > Clients** and select the existing BakeDesk web client.
2. Under **Authorized JavaScript origins**, add `https://shop.annathanfarms.com`.
3. Click **Save**. Keep all existing origins; leave the client ID, client secret and redirect URI settings alone.
   **Having trouble?** Enter only the origin: no trailing path, `/Bakedesk/` or `/admin`. This needs no new client ID or shop script update.
4. Before assigning the domain, follow [GitHub's domain verification instructions](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/verifying-your-custom-domain-for-github-pages) for `shop.annathanfarms.com`, using the account that owns the BakeDesk repository. Add the exact TXT name and value GitHub supplies in GoDaddy, and keep that record afterward. Do not invent the verification value or verify a different account's domain.
5. Open [BakeDesk's Pages settings](https://github.com/NateBaldwinDesign/Bakedesk/settings/pages).
6. Under **Custom domain**, enter `shop.annathanfarms.com` and click **Save**.
   **Having trouble?** The DNS check can fail until you add the next record. Change only this repository, not the personal website repository. This project deploys with GitHub Actions, so no repository `CNAME` file is needed.
7. Commit the reviewed domain preparation with `DOMAIN-01` first in the message.
8. Push that commit to `main` to start **Verify and deploy**.
9. In GoDaddy, open **Domain Portfolio > annathanfarms.com > DNS**.
10. Select **Add New Record** and enter:

    | Field | Value |
    | --- | --- |
    | Type | `CNAME` |
    | Name | `shop` |
    | Value | `natebaldwindesign.github.io` |
    | TTL | Default / 1 hour |

11. Click **Save**.
    **Having trouble?** The value is a hostname only: no `https://`, repository name or path. If a record or forwarding rule already uses `shop`, review and replace only that conflicting entry. Do not add wildcard records or change nameservers. If GoDaddy says another provider manages the DNS, add this same record at that provider instead.
12. Open **GitHub > Actions > Verify and deploy** and confirm the run for your commit succeeds.
    **Having trouble?** A failed run has not published the prepared build. Open the failed job's log and fix the reported problem before continuing.
13. Return to **BakeDesk > Settings > Pages** and wait for the DNS check and HTTPS certificate to become ready.
    **Having trouble?** DNS changes can take up to 48 hours to reach everyone. HTTPS may not be ready immediately. Confirm the record is for `shop`, points directly to `natebaldwindesign.github.io`, and has no conflicting forwarding rule.
14. Select **Enforce HTTPS**.
15. Open `https://shop.annathanfarms.com/` in Safari and check that the storefront, photos and links load without a certificate warning.
16. Open `https://shop.annathanfarms.com/admin` and sign in again.
    **Having trouble?** Sign-in and cart data do not transfer from the old domain. An origin error means the new origin was not saved on the same Google client whose ID is in `GOOGLE_CLIENT_ID`.
17. Open **Settings > Alerts** and save the existing choices again. This updates the stored site address for future alerts and reminders.
18. If Google Calendar is enabled, open **Settings > Google Calendar** and save its existing choices again to refresh the calendar links too.
19. On iPhone, open the new admin address in Safari and use **Share > Add to Home Screen** for a new installation. The old installation stays tied to the old address; its sign-in, cached data and settings do not move.

**After the cutover:** use these script downloads instead of the old `natebaldw.in/Bakedesk/script/` links elsewhere in this guide:

- `https://shop.annathanfarms.com/script/shop.gs`
- `https://shop.annathanfarms.com/script/appsscript.json`

The domain change alone does not require replacing your Apps Script code, running `setup`, changing `SHOP_URL`, or moving any Sheet or Drive data.

**Owner checks:** check the storefront, an existing customer order link and baker sign-in in Safari and the new iPhone Home Screen app, in light and dark mode. Check larger text and the notch/home-bar spacing. Confirm `https://natebaldw.in/` still shows the personal website. Check new alert and calendar links use the shop domain; old links already sent to customers are not rewritten by this change.

Sources: [GitHub project-specific custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/about-custom-domains-and-github-pages), [GitHub domain and HTTPS setup](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site), [GoDaddy CNAME records](https://www.godaddy.com/help/add-a-cname-record-19236).

### Moving to Cloudflare Pages (Phase 2, HOST-01)

Cloudflare Pages is free with no credit card and comfortably covers this shop (500 deployments a month, 20,000 files, 100 sites). The same GitHub workflow keeps building and checking the site and keeps the version numbers (D-214); once the keys below are saved, it also sends that same build to Cloudflare. GitHub Pages keeps receiving every deployment, so switching back is one DNS change. Your shop address, sign-in, Home Screen app and customer links don't change, because `shop.annathanfarms.com` stays the address. You don't need to move your nameservers for this; that only comes in Phase 3 for `annathanfarms.com` itself.

**1. Make the Cloudflare account and keys**
1. Sign up at [dash.cloudflare.com](https://dash.cloudflare.com/sign-up) with the free plan. Skip any "add a domain" step for now. Don't click **Create application** in **Workers & Pages**: the first GitHub run makes the `bakedesk` project for you.
2. Copy your **Account ID**: open **Workers & Pages** and scroll to **Account details** at the bottom.
3. Make the API token:
   1. Click your profile picture (top right) > **Settings** > **API credentials** > **API tokens** > **Create token**.
   2. **Token name:** `BakeDesk deploy`.
   3. Under **Policies**, click **Start from scratch** (not one of the ready-made templates), then **Start with an Account policy**.
   4. For the account, pick your own account.
   5. In the permission list, find **Cloudflare Pages** and set it to **Edit** (sometimes shown as read and write). Add nothing else.
   6. **Token expiration:** **No expiration** is fine. Leave **Client IP address filtering** empty, because GitHub's machines change addresses.
   7. Click **Continue to summary**, check that it lists only Cloudflare Pages Edit on your account, then **Create token**.
   8. Copy the token (it starts with `cfut_`). Cloudflare shows it only once.

**2. Save them in GitHub**
1. Open [the repository's Actions settings](https://github.com/NateBaldwinDesign/Bakedesk/settings/secrets/actions).
2. Under **Secrets**, add `CLOUDFLARE_API_TOKEN` (the token) and `CLOUDFLARE_ACCOUNT_ID` (the account ID).
3. Under **Variables**, add `CLOUDFLARE_PROJECT_NAME` with the value `bakedesk`. This turns the Cloudflare step on. To turn it off again, delete this variable.
4. Open **Actions > Verify and deploy > Run workflow** on `main`. When it finishes, the **cloudflare** step is green and the site is at `https://bakedesk.pages.dev`. If that name was taken, Cloudflare shows the real address under **Workers & Pages > bakedesk**.
   **Having trouble?** "Authentication error" means the token is missing the **Cloudflare Pages > Edit** permission or the account ID is wrong.

**3. Look at the preview address**
1. Open the `pages.dev` address in Safari. Check the storefront, a good, the order form (don't send it), and an old customer order link with `/#/i/` changed to the new address.
2. To sign in to the admin there, first tell Google that sign-in may happen on this address. This is in Google Cloud, not Firebase:
   1. Open [console.cloud.google.com/auth/clients](https://console.cloud.google.com/auth/clients), signed in as the Google account that made BakeDesk's sign-in (the project picker at the top should show the BakeDesk project).
   2. Click the BakeDesk web client (its Client ID matches your `GOOGLE_CLIENT_ID` GitHub variable).
   3. Under **Authorized JavaScript origins**, click **Add URI** and enter `https://bakedesk.pages.dev` (no `/` at the end). Keep the others. Click **Save**. It can take a few minutes to start working.
   4. Nothing changes in Firebase. Only if you once added **Website restrictions** to the Firebase key (**APIs & Services > Credentials** in the Firebase project) add `https://bakedesk.pages.dev/*` there too.
3. On the preview address, only look. Don't save alert or calendar settings or send emails from there, because links in emails use the address you're on.

**4. Switch the shop address (a quiet time, like the evening)**
1. In Cloudflare, open **Workers & Pages > bakedesk > Custom domains > Set up a custom domain**, enter `shop.annathanfarms.com` and continue. On **Choose setup method**, pick **My DNS provider > Begin CNAME setup** (not "Begin DNS transfer"; that moves all of your DNS to Cloudflare and is a later step for the landing page). Cloudflare then shows the CNAME record it expects and waits for it. Do this before changing DNS, or the address shows an error.
2. In GoDaddy's DNS for `annathanfarms.com`, edit the `shop` CNAME record: change its value from `natebaldwindesign.github.io` to the `pages.dev` address without `https://` (for example `bakedesk.pages.dev`). Leave every other record alone.
3. Wait until Cloudflare shows the domain as **Active** (usually minutes, at most a day). Then open `https://shop.annathanfarms.com/`, `/admin` and an old order link, and open the Home Screen app. You stay signed in, because the address is the same.

**Share previews (SITE-03):** on Cloudflare, drop page links show the drop's name, photo and dates when pasted into Messages, Instagram or Facebook. `annathanfarms.com` shows the landing page's own words and photo. There's nothing to set up. To check one, paste a drop page link into Messages, or into [Facebook's Sharing Debugger](https://developers.facebook.com/tools/debug/) (tap **Scrape Again** after changing a drop). A new or changed drop can take up to 5 minutes to show, and Facebook and Instagram may keep an old card for a while. The GitHub Pages fallback shows the plain card.

**Landing page (SITE-04, LANDING-01):** the same site also serves the landing page for `annathanfarms.com`. You can preview it at `shop.annathanfarms.com/landing`. To change its headline, words and photo, open the shop admin's **Settings > Storefront content** and find **Landing page**. Use a wide photo with a calm lower half, different from your hero image. Its web addresses are in `site.config.json` in the project folder: `shopOrigin` (the shop's address) and `landingHosts` (the addresses that show the landing page). Change one, commit and push, and the site updates in a few minutes.

**Moving `annathanfarms.com` to Cloudflare (SITE-05):** this puts the landing page on `annathanfarms.com` and `www.annathanfarms.com`. The domain stays registered (and paid for) at GoDaddy; only the job of answering "where does this address go?" moves to Cloudflare, which is free. `shop.annathanfarms.com` keeps working throughout. `annathanfarms.com` itself may not load for up to a few hours in the middle, so do this at a quiet time.

1. **Write down what you have.** In GoDaddy, open **My Products > annathanfarms.com > DNS**. Take a screenshot of every record. Note any **MX** or **TXT** records: those run email on your domain, and they must come across. On the same page, check **DNSSEC** is off (if it's on, turn it off and wait a day before step 3).
2. **Add the domain to Cloudflare.** In [dash.cloudflare.com](https://dash.cloudflare.com), open **Account home** (or **Domains** in the left menu) and click **Onboard a domain** (not **Set up a custom domain** in Workers & Pages; that's step 5), enter `annathanfarms.com`, keep **Quick scan for DNS records** on and pick the **Free** plan. Cloudflare copies your GoDaddy records. Compare the list with your screenshot:
   - Keep the `shop` CNAME (`bakedesk.pages.dev`, Proxied), the `www` CNAME and every MX and TXT record. Add any your screenshot has that the list is missing (the scan can miss the `_github-pages-challenge-…` TXT record).
   - Delete the **A** records for `annathanfarms.com` itself (shown as `@` or `annathanfarms.com`; they're GoDaddy's forwarding, and step 5 replaces them) and GoDaddy's leftovers named `_acme-challenge` and `_domainconnect`.
   - Under bot settings, leave **I monetize pages that serve ads** off for now and turn off **Share site and page insights** (so private order links aren't shared).
   - Cloudflare then shows two nameservers (names like `ada.ns.cloudflare.com`). Leave that page open.
3. **Point GoDaddy at Cloudflare.** In GoDaddy, open **annathanfarms.com > DNS > Nameservers > Change nameservers > I'll use my own nameservers**. Replace the GoDaddy ones with Cloudflare's two and save. GoDaddy then drops its forwarding to `shop.annathanfarms.com` by itself (**Forwarding** shows **Not set up**); there's nothing to delete.
4. **Wait for Cloudflare.** Back in Cloudflare, click **Check nameservers now**. It usually turns **Active** within an hour (at most a day), and Cloudflare emails you. Meanwhile, `shop.annathanfarms.com` keeps working.
5. **Add the landing addresses.** In **Workers & Pages > bakedesk > Custom domains**, click **Set up a custom domain**, enter `annathanfarms.com` and confirm. Do it again for `www.annathanfarms.com`. Because the domain now lives in your Cloudflare account, Cloudflare makes the records itself; there's no CNAME to copy. If it says a record already exists (likely for `www`), open **DNS > Records**, edit that record's target to `bakedesk.pages.dev` (or delete it) and try again. Each shows **Active** within a few minutes.
6. **Check.** Open `annathanfarms.com` and `www.annathanfarms.com` on your iPhone: you see the landing page. Tap **Visit the farmstand**: it opens `shop.annathanfarms.com`. Tap **Read the blog**: it stays on `annathanfarms.com`. Open `annathanfarms.com/admin`: it moves to the shop's admin. Then check `shop.annathanfarms.com`, baker sign-in, an old order link and the Home Screen app. If you have email on the domain, send yourself a message and reply to it.

Nothing changes in Google sign-in, Firebase or the shop script: no one signs in on the landing page. To undo, in GoDaddy pick **Nameservers > Change nameservers > GoDaddy nameservers (recommended)**, then re-add any records from your screenshot and the forwarding.

Sources: [Cloudflare full setup](https://developers.cloudflare.com/dns/zone-setups/full-setup/setup/), [Cloudflare plans (Free)](https://www.cloudflare.com/plans/), [Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/), [GoDaddy: change nameservers](https://www.godaddy.com/help/change-nameservers-for-my-domains-664).

**To switch back:** change the `shop` CNAME back to `natebaldwindesign.github.io`. GitHub Pages has kept getting every deployment, so it is up to date.

**Owner checks:** after the switch, check the storefront, a customer order link, baker sign-in and the Home Screen app in Safari, in light and dark mode. Reload a deep admin page (for example an order) and check it opens, not a "not found" page.

Sources: [Cloudflare Pages limits](https://developers.cloudflare.com/pages/platform/limits/), [Cloudflare Pages custom domains](https://developers.cloudflare.com/pages/configuration/custom-domains/), [Direct Upload from CI](https://developers.cloudflare.com/pages/how-to/use-direct-upload-with-continuous-integration/).

### 🔧 Set up pickup and delivery (script 0.130.0, DELIVERY-01)
1. In Terminal, in this repository, run `pbcopy < dist-script/shop.gs`. Paste it over the code in Apps Script and save.
2. Choose `setup` in the function menu and click **Run**. It adds the new columns and settings, and takes your pickup address out of the public data.
3. Click **Deploy > Manage deployments > Edit > New version > Deploy**. No new permission is needed.
4. In the admin, open **Settings > Ordering rules**. Check your **Pickup address** and write your **Pickup instructions**. Only customers who have paid in full for pickup see them.
5. Draw your **Delivery area**: start from a circle, then move its points. Use **Add “No delivery here”** to leave out places that are hard to reach. Draw a little past the last house you'd serve, and don't center it exactly on your home.
6. Under **Test an address**, try one address inside, one outside and one in a “No delivery here” spot. **Do this before turning delivery on.** If every address says it can't be checked, leave delivery off; pickup still works.
7. Set the **Delivery fee** and **Delivery limit**, read the **Delivery notes**, turn on **Offer delivery** and save. Each drop can use these or have its own.
8. In **Goods**, turn on **Hand to customer in person** for anything that can't be left at a door. Arizona law asks for this with some foods, such as those with dairy or meat; ask the state health department which of yours count.
9. Under **Settings > Emails**, open **Thank-you**, check the words, then turn on **Send the thank-you email** and save.

**Having trouble?** An address the lookup doesn't know may be new, or missing its city or ZIP. The customer can still choose Pickup or message you. If the map is blank, the free map images may be down; your saved area still works.

### 🔧 Test drops and orders before customers see them (script 0.78.0)
1. Paste the new shop script, run `setup` once (it adds the Test columns), then update the deployment (**Deploy > Manage deployments > Edit > New version**).
2. In the admin, open **Drops**. Under **Test link**, tap **Make a test link**, then **Copy test link**. Keep it private; anyone with it can place test orders.
3. Make a drop and turn on **Test drop**. Customers can't see it.
4. Open the test link on your phone. A **Test mode** notice shows at the top. Order from the test drop, or send a regular request even if requests are turned off. Use an email address you can check: with script 0.80.0 or later, it gets the **Order request received** email, marked as a test.
5. Test orders show **Test order** in Orders and offer payment instructions immediately for known positive totals. A payment claim stays unverified; record a simulated payment only on the test order to check the full-payment transition. Emails start with a test note. Nothing comes out of your stock, reports or prints.
6. When it looks right, turn **Test drop** off. The drop goes live on its dates.
7. On the Orders list, tap **Delete test orders** to clear them. To stop an old test link working, tap **Make a new link**.
