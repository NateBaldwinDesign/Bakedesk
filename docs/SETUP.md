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
6. **Set up your Sheet.** After you sign in (below), tap **Set up my Sheet** on the Orders screen. Or, in Apps Script, choose `setup` in the function menu and click **Run**. It adds the tabs your shop needs (Settings, Goods, Orders and more), each with its header row, and fills Settings with starting values, such as your accent color `#A4462A`. Running it again is safe: it only adds what is missing and never changes or deletes what you have typed.

**Updating the script later:**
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
   Script 0.51.0 needs steps 1 to 4: the new `appsscript.json` adds permission to manage your calendars, so run `authorize` and approve it. Then turn on **Settings > Google Calendar** to put confirmed orders and drops on your calendar (D-122). For delivery routes, set your **Pickup address** under **Settings > Storefront content**; routes start and end there.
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

**Print from your Sheet (optional):** `setup` adds two tabs, **Report: Open Orders** and **Report: Bake List**. Each one shows the next 7 days. To see other dates, type them in B3 (From) and B4 (To); type TRUE in B5 or B6 to include requests or complete orders. Then use **File > Print** in Google Sheets. If a report tab stops working, delete it and run `setup` again for a fresh copy. The app's **Print** tab does the same with more options.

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

**Measurement limits:** ingredient quantities are stored as numbers with their original readings retained in the private Doc. The app currently displays/scales quantities to two decimals, so a displayed `0.13` can represent a stored `0.125` (1/8). Unknown/ranged amounts and yields stay unset until you supply an exact value. Method text and notes live in the Doc; the ingredient table is a snapshot, and later Sheet ingredient edits do not rewrite it.

#### Recover a stopped recipe import

Do not run the original batch again or delete its records. Give the agent the execution result and, for a Doc comparison failure, its private **File > Download > Web Page (.html, zipped)** export. After reviewing the cause, explicitly approve recovery of the existing records. This is separate from changing the recipe readings.

1. Get the updated general script (0.53.3 or later) and a private recovery file prepared with your exact existing IDs. The agent generates it using `npx tsx tools/prepare-recipe-import.ts --recover PRIVATE_PLAN.json PRIVATE_RECOVERY.gs`; do not enter or guess IDs yourself.
2. Open the shop Sheet's **Extensions > Apps Script**.
3. Replace the general code in `Code.gs` (or `shop.gs`) with the updated general script, then **Save**.
4. Replace all the old temporary `RecipeBatch` code with the supplied recovery file, then **Save**. Leave `appsscript.json` alone. Do not deploy while the private file is present.
5. In the function menu beside **Debug**, choose **previewRecipeRecovery**, then **Run**. Do not select the underlying `importRecipeBatch` helper.
6. Check the **Execution log**: `ok: true`, the correct Sheet ID, the expected `existingGoods`, `keepExistingDocs` and `fillMissingRecipes` counts, and your requested `publish` choice. Preview changes nothing.
7. Choose **applyRecipeRecovery**, then **Run** once. Success requires `ok: true` and every result `published` for a publishing batch, or `verified` if staying Hidden.
8. Check the existing Goods, their ingredients and Restricted/private Docs in the app.
9. After reconciling the result, delete only the temporary `RecipeBatch` script file.
10. Choose **Deploy > Manage deployments > Edit (pencil) > Version: New version > Deploy** to update the existing web app. Its URL stays the same.

**Having trouble?** Recovery refuses mismatched IDs, changed recipe details or a previous recovery reservation rather than replacing content. If it stops or times out, preserve the result and reported IDs; do not run it again. Even a failed response can follow a successful write. The agent must reconcile that new state before proposing another repair. No new permissions, Sheet columns or `setup` run are required for an already-current shop.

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

**Changing the site's built-in look (D-140).** The site shows your shop's colors, logo and titles before your Sheet loads. To change them:
- Colors: edit `SITE_THEME_INPUT` in `src/logic/theme.ts` to match **Settings > Appearance**, then run `npm run theme:default` and `npm run icons`.
- Icon: replace `brand/icon-source.png` with a square PNG of your logo (512 px is plenty), then run `npm run icons`.
- Tab titles: edit `src/siteBrand.ts`. Home Screen name: `displayName` in `package.json`.
- Publish. On iPhone, remove the Home Screen app and add it again to see a new icon or name.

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

### 🔧 Test drops and orders before customers see them (script 0.78.0)
1. Paste the new shop script, run `setup` once (it adds the Test columns), then update the deployment (**Deploy > Manage deployments > Edit > New version**).
2. In the admin, open **Drops**. Under **Test link**, tap **Make a test link**, then **Copy test link**. Keep it private; anyone with it can place test orders.
3. Make a drop and turn on **Test drop**. Customers can't see it.
4. Open the test link on your phone. A **Test mode** notice shows at the top. Order from the test drop, or send a regular request even if requests are turned off.
5. Test orders show **Test order** in Orders. Send the invoice and record a payment as usual; the emails start with a test note. Nothing comes out of your stock, reports or prints.
6. When it looks right, turn **Test drop** off. The drop goes live on its dates.
7. On the Orders list, tap **Delete test orders** to clear them. To stop an old test link working, tap **Make a new link**.
