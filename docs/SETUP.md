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
| `npm run icons` | Redraws the placeholder app icons from the default theme |
| `npm run spec:split` | Copies `docs/BUILD_PLAN.md` into `docs/spec/`. Run after editing the plan |

## Site settings (GitHub repository variables)

The site reads two public values when it builds. They are not secrets, and they never go in the code.

| Variable | What it is | Example shape |
| --- | --- | --- |
| `SHOP_URL` | Your shop script's web app link (Section "Set up your shop" below) | `https://script.google.com/macros/s/AKfyc.../exec` |
| `GOOGLE_CLIENT_ID` | Lets you sign in to admin with Google (next section) | `1234567890-abc123.apps.googleusercontent.com` |

**To set them:** on GitHub open the repository, then **Settings > Secrets and variables > Actions**, choose the **Variables** tab (not Secrets), and click **New repository variable** for each. Then open **Actions > Verify and deploy > Run workflow** so the site rebuilds with them.

Until `SHOP_URL` is set, the storefront says "This shop isn't set up yet" and admin explains what to do. Nothing breaks.

**On your computer:** the local site needs the same two values in a file named `.env.local` in the project folder (git ignores it). Once the GitHub variables are set, this one Terminal command copies them in for you (run it from the project folder, then restart `npm run dev`):

```sh
GH_TOKEN="$(gh auth token --user NateBaldwinDesign)" sh -c 'printf "VITE_SHOP_URL=%s\nVITE_GOOGLE_CLIENT_ID=%s\n" "$(gh variable get SHOP_URL -R NateBaldwinDesign/Bakedesk)" "$(gh variable get GOOGLE_CLIENT_ID -R NateBaldwinDesign/Bakedesk)"' > .env.local
```

The finished file has two lines: `VITE_SHOP_URL=` followed by your full shop link (about 110 characters, no `...` in it), and `VITE_GOOGLE_CLIENT_ID=` followed by your full client ID. The example values in the table above are only shapes; pasting them in shows "This site isn't linked to your shop yet".

The site lives at `https://natebaldw.in/Bakedesk/` (your custom domain), so Google needs the origin `https://natebaldw.in`, not a `github.io` address.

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
6. **Set up your Sheet.** After you sign in (below), tap **Set up my Sheet** on the Orders screen. Or, in Apps Script, choose `setup` in the function menu and click **Run**. It adds the tabs your shop needs (Settings, Goods, Orders and more), each with its header row, and fills Settings with starting values, such as your accent color `#A4462A`. Running it again is safe: it only adds what is missing and never changes or deletes what you have typed.

**Updating the script later:**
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
   Script 0.51.0 needs steps 1 to 4: the new `appsscript.json` adds permission to manage your calendars, so run `authorize` and approve it. Then turn on **Settings > Google Calendar** to put confirmed orders and drops on your calendar (D-122). For delivery routes, set your **Pickup address** under **Settings > Storefront content**; routes start and end there.
   Script 0.52.0 needs steps 1 and 4, then run `setup` once: it adds the `admin_emails` row to your Settings tab, so a second Google account can sign in (see **Let a second person sign in** below). Up to 6 devices now stay signed in (D-124).
5. Run `setup` once (or tap **Set up my Sheet** if the app shows it), so your Sheet gets any new tabs or columns.
   Script 0.27.0 needs this step: `setup` adds two Orders columns and turns on the daily customer reminders (8 am). Choose which reminders to send under **Settings > Alerts > Customer reminders**.
   Script 0.32.0 needs this step too: `setup` adds the **Drops** tab and a `drop_id` column on Orders. Until you run it, the script stops with a message about a missing tab.
   Script 0.33.0 needs this step too: `setup` adds the **Messages** tab for customers' messages (Settings > Messages).
   Script 0.35.0 needs this step too: `setup` adds the **Tags** tab and two Goods columns (`tag_ids`, `show_ingredients`) for **Settings > Categories and tags**. Until you run it, the script stops with a message about a missing tab or column.
   Script 0.37.0 needs this step too: `setup` adds a `photo_file_id` column on **Drops** (for the drop photo) and the `storefront_requests` setting. From this version, one drop runs at a time and leads the storefront, and outside a drop customers order by message. Until you run it, the script stops with a message about a missing column.

**Alerts (optional):** in the app, open **Settings > Alerts**. Turn on **Email me**, then tap **Save alerts** (this also stores the site address the alert links use; tap it again if the site moves). Then tap **Send a test alert**. Alerts come by email only (D-113). To text a customer, open their order and tap **Text a reminder** or **Text**; it opens Messages on your phone with the text filled in.

**Print from your Sheet (optional):** `setup` adds two tabs, **Report: Open Orders** and **Report: Bake List**. Each one shows the next 7 days. To see other dates, type them in B3 (From) and B4 (To); type TRUE in B5 or B6 to include requests or complete orders. Then use **File > Print** in Google Sheets. If a report tab stops working, delete it and run `setup` again for a fresh copy. The app's **Print** tab does the same with more options.

**When changes show up:** a save in the app shows on your other open tabs and on the storefront right away. The saved message says **Updating your storefront…** and then **Your storefront is up to date.** once customers see it (D-114). An open storefront on another device checks for changes every 30 seconds. Changes typed straight into the Sheet can take up to about a minute, because the script keeps a 1-minute copy of the storefront.

**If the app says "unexpected problem (reference ABC123)":** open your script in Apps Script. In the function menu at the top (next to **Debug**), choose `showProblems` and click **Run**. The log at the bottom lists the newest problems, each starting with the time and its reference. Copy the one with your reference. Only you can see these; customers only ever see the reference. (Google’s **Executions** page doesn’t keep logs for runs that come from the web app, so the details aren’t there.)

### 🔧 Sign in and pair your iPhone

1. Open the site, tap **Baker sign-in** at the bottom of the storefront, and use **Sign in with Google** with the shop's account (the one the shop script runs as) or an account listed in `admin_emails` (next section). Any other account is refused.
2. The Home Screen app on an iPhone keeps its own storage, separate from Safari. To sign it in, open admin on a signed-in device, go to **Settings > Pair a device**, and type the 8-character code in the app's sign-in screen within 5 minutes. Each code works once.
3. Sign-in lasts 30 days from the last time you use it. Up to 6 devices stay signed in; signing in on a seventh signs out the one used least recently. **Settings > Sign out of this device** ends it right away. Sessions are listed (as hashes, never the real key) in the **Sessions** tab of your Sheet; deleting a row there signs that device out.

### 🔧 Let a second person sign in

The shop's own Google account can always sign in. To let one more person in too (for example the owner and the baker, D-124):
1. In the shop's Sheet, open the **Settings** tab and find the row whose key is `admin_emails` (run `setup` if it isn't there). Type their Gmail address in its **value** cell. For more than one, put commas between them.
2. In Google Cloud, add the same address under **Google Auth Platform > Audience > Test users** (step 7 of "Get the Google client ID"). Google won't let them sign in otherwise.
3. They sign in with Google as usual. To remove someone, clear their address and delete their rows in the **Sessions** tab.

### 🔧 Move the shop to another Google account

Use this to move from a test shop to the real one (for example, from the owner's account to the baker's). The shop always uses the Sheet, Drive, calendar, email and Maps allowance of the Google account that deploys the script. Nothing in the code points at a particular account, so the move is done by building the shop again **while signed in as the new account**. Nothing is copied over: the new shop starts empty.

**Switch off the old shop first** (while the site still points at it):
1. In the app, open **Settings > Google Calendar** and turn sync off. This takes BakeDesk's events off the old calendar. If an empty "BakeDesk" calendar is left in that Google Calendar, delete it there.
2. In the old shop's Apps Script, open **Triggers** (the clock icon on the left) and delete `dailyReminders` and `weeklyBackup`. Otherwise they keep sending reminders and making backups from the old Sheet.
3. **Deploy > Manage deployments**, choose the web app and click **Archive**.

**Build the new shop, signed in as the new account.** Use a private (incognito) window signed in only to that account, so Google doesn't mix up the two:
4. Create a blank Google Sheet named after the shop. Open **File > Settings** and set the **Time zone** to where the shop is (for example Phoenix for Arizona). Order dates, reminders and calendar events follow it.
5. Follow **Set up your shop** above, steps 2 to 5 (paste the script, paste `appsscript.json` as in "Updating the script later" step 2, run `authorize`, deploy, copy the **Web app URL**). Then run `setup`.
6. In the new Sheet's **Settings** tab, put the other person's Gmail in `admin_emails` (see **Let a second person sign in**).

**Point the site at the new shop, signed in as yourself:**
7. In Google Cloud, add the new account under **Audience > Test users** if it isn't there.
8. Change the `SHOP_URL` repository variable to the new **Web app URL**, run **Actions > Verify and deploy > Run workflow**, and refresh your `.env.local` with the Terminal command in "Site settings".
9. Sign in with each account and pair each iPhone again (old sign-ins don't carry over). Fill in **Settings > Brand** (shop name), payment methods, **Settings > Storefront content > Pickup address** (delivery routes start there) and **Settings > Alerts**, and turn on **Settings > Google Calendar** if you want it. Alerts go to the new shop's account.
10. When the new shop works, delete the old test Sheet and its "BakeDesk - …" folder in the old account's Drive.

The app name comes from `displayName` in `package.json`.

## Deploy

1. 🔧 In the GitHub repository, open Settings > Pages and set Source to "GitHub Actions". (Done.)
2. Merge to `main`. `.github/workflows/deploy.yml` runs `npm run verify` and publishes `dist/` to `https://natebaldw.in/Bakedesk/`. Pull requests run the same checks without deploying.
