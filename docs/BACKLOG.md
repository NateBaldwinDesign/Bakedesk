# Backlog

Cards follow `docs/templates/task-card.md`. Work top to bottom; a card may start when every card it depends on is done. Later-phase cards are stubs: expand each into a full card (goal, spec files, skills, files, acceptance criteria) at the start of its phase.

## In progress

### ACCOUNT-MOVE-01 Move the existing shop without losing data
- **Goal:** the new account owns the current live shop and sends its email; the previous owner and existing editor retain sign-in/edit access.
- **Spec files:** Sections 5, 7 and 13; D-041, D-124, D-168, D-173.
- **Skills:** onboarding-docs, drive-and-docs-assets, security-review, release-and-report.
- **Files:** `docs/SETUP.md`, `docs/DECISIONS.md`, this card; private owner inventory and session plan.
- **Documentation:** prepared. **Live migration:** not started; owner-run Google steps and checks remain pending.
- **Found 2026-12-27 (half-finished move):** the web app already runs as the new account, but both accounts own a full set of the 4 scheduled jobs. Because the script only sees Drive folders made under the account running it (`drive.file`), each account's weekly backup can't see the other's folder and makes a new `BakeDesk - {shop}` folder, so each Drive now has two. Next step: delete the old account's 4 jobs (safe; the new account has all 4), keep every folder, then finish the file hand-over and check old photos and recipe Docs still open.
- **checkFiles result 2026-12-27 (script 0.102.1, run as annathanfarms):** old jobs deleted; the Sheet is still owned by annaleebaldwinphotography. The script can't open any of the 10 recipe Docs, 16 goods photos, 21 goods folders, 5 storefront pictures (logo, cover, header logos, farm stand photo) or the Gallery folder, because all were made under the old account. Customers still see every photo (link-shared). Effects are admin-only: recipe previews fail, new photos for those goods land in new folders, deleting them leaves old files. Transferring ownership won't fix it (`drive.file` is per account). **Waiting on owner:** A) leave it and never retire the old account, or B) one-time copy: share the old folder with annathanfarms, add a temporary read-only Drive permission (D-173 change, needs approval), run an `adoptOldFiles` copy that updates the Sheet IDs, then remove the permission.
- **Owner chose B on 2026-12-27 (D-217):** script 0.103.0 adds `adoptOldFiles` and a temporary `drive.readonly` permission. Owner steps: share the old folders with annathanfarms as Viewer, paste the code and `appsscript.json`, and run `adoptOldFiles`. Then a follow-up script release removes `drive.readonly`, and `checkFiles` should report every file opens. Still to do after that: retire the old account's access when the owner is ready.
- **adoptOldFiles run 2026-12-27:** copied 10 recipe Docs, 16 goods photos, 5 storefront pictures and 6 gallery photos and replaced 38 old folders; nothing failed. Script 0.103.1 removes `drive.readonly`. Owner installed 0.103.1; `checkFiles` confirmed every file opens (6 shop folders, 10 recipe Docs, 57 goods photos, 109 goods folders, 6 storefront pictures, 1 drop photo, 6 gallery photos). File hand-over done. Still open: Sheet ownership stays with the old account (fine: the script runs as annathanfarms, an Editor); retire the old account's access only when the owner is ready.
- **Acceptance:** transfer the same live Sheet, attached script and all referenced files without changing IDs; retain old editors; keep the same Firebase/sign-in projects; validate narrow Drive access before public cutover; create a new deployment under the new owner; confirm customer recipients and new sender/Reply-To, owner alerts, old invoice links, new backups and unique new-owner scheduled jobs. Preserve the old separate calendar/export and rebuild future sync under the new account.
- **Out of scope:** merging old/test Sheets, reimporting recipes, deleting originals, new services/packages, broader Drive scopes, sign-in architecture, domain/DNS changes and the larger Firebase move.
- **Verification:** documentation review against the current adapters and official Google guides; `npm run verify` before publishing. No browser/account operation was run by the agent.
- **Documentation check:** `npm run verify` passed on 2026-12-07 (171 test files, 2,052 tests). Only these migration docs changed; no commit, push or deployment.
- **Human check:** follow **Move the shop to another Google account** in `docs/SETUP.md`; confirm every asset and retained login, email headers, Firebase copy, calendar/backups, and Safari/iPhone Home Screen use in both color schemes.
- **Dependencies:** positively identify the live Sheet against `SHOP_URL`; preserve independent backups; resolve any existing deployment/build problems before changing the public link. The old/test recipe-import card is not part of this migration.

**DOMAIN-01 owner cutover:** Local root-path build preparation is ready for `https://shop.annathanfarms.com/`. The owner chose local changes only: no commit, push, deployment or account changes. Publishing is blocked until the checkout's unrelated Goods/Appearance test failures and admin bundle budget pass; the domain-path regression itself passes. Follow **Move BakeDesk to shop.annathanfarms.com** in `docs/SETUP.md` to publish, assign the repository domain, add the `shop` CNAME, enable HTTPS and authorize Google sign-in. Live DNS, HTTPS and iPhone checks remain owner work; the personal site stays unchanged.

**GOODS-IMPORT-01 live follow-up:** The supplied recovery result confirms all ten Goods were published, but the owner identified its destination as the OLD spreadsheet, not the intended migration target. The owner has now explicitly supplied the NEW Sheet URL. Preserve old records/Docs; do not rerun their recovery. Script 0.53.4 and pinned generation (D-128) prepare a fresh create-only import of the unchanged approved recipes into the confirmed new shop. Both preview and apply reject the old destination before reading it. Owner-run new-shop preview/apply and final checks remain pending. Actual URLs, IDs, results and generated batches remain private session artifacts.

## Firebase move

Owner-approved plan: Firestore becomes the fast main database; Google Sheets, Docs and Drive stay for photos, recipe Docs, emails and a nightly backup copy. Work happens on `main` (owner, 2026-12-05). Stub cards; expand each at the start of its phase.

- **FB-06** ✅ Done in Phase 1a (D-215).
- **FB-07** ✅ Done in Phase 1a (D-215).
- **FB-08** Admin saves write to Firestore through the save list (including `goods.renameIngredient`, D-203); photos, recipe Docs, emails and Calendar still use the script. Phase 1b spike done (`DropRush.test.ts`, D-216 approved): first move Orders (with their items) and Payments to one record each, created only if missing, with order numbers from a counter record. Phone write rules: listed devices only, no deletes, a size cap. Budget check: a full 60-order day is about 5,400 of the free 50,000 daily reads. Step 1 done: the order and payment record module (`OrderRecords.ts`, D-218). Step 2 done in script 0.104.0: the background jobs copy orders and payments into records. Step 3 done, switched off: phones fetch only changed records (`documents:runQuery`, owner approved 2026-12-27). Step 4 done in script 0.105.0 (option A, D-219): the script saves orders and payments in Firestore first and keeps the Sheet's order tabs as a copy; the owner turns it on with `switchOrdersToFirestore` (undo: `switchOrdersToSheet`), which also sets `recordsMain`. Next: the other tabs (goods, drops, settings). The phone keeps its copy of orders and payments between app opens (owner approved 2026-12-27).
- **FB-09** ✅ Done in script 0.106.0 (D-220): every other shop tab is saved in Firestore first, so public actions and scheduled jobs read Firestore. The rollback switch is `switchShopToSheet` (plus `switchOrdersToSheet`). The owner turns it on with `switchShopToFirestore`.
- **FB-10** ✅ Done in script 0.106.0 (D-220): the Sheet copy is refreshed every 10 minutes and nightly, and marked as a backup; **Back up now** and the backup status already existed and now read from Firestore.
- **FB-11** Sheet writes off, Firestore is the main database; docs, glossary and owner iPhone check. Recipe part ✅ done in scripts 0.107.0 and 0.107.1 (D-221): method and notes live in BakeDesk, and Google Docs are made only when printing or asked for. Still open: owner iPhone check after `switchShopToFirestore`; optional Make Google Doc for order reports.
- **HOST-01** Phase 2: deploy to Cloudflare Pages too (D-222). Workflow job done and live: every deploy also goes to `https://bakedesk.pages.dev`; owner checked it on 2026-12-27. **Done 2026-12-27:** the `shop` CNAME points at `bakedesk.pages.dev`, and `shop.annathanfarms.com` is served by Cloudflare. GitHub Pages still deploys as the fallback (change the CNAME back to `natebaldwindesign.github.io` to undo).

### Phase 3: landing page and drop pages
Customer-facing changes launch only between drops. The nameservers move only after the landing page is built (owner, 2026-12-27).

- **SITE-01** ✅ Done (D-223): while a drop is open, the home page shows only the drop and the farmstand gets its own `/farmstand` page; the strip opens it. Replaces SF-LAYOUT-01. Human check: on iPhone in light and dark mode, with a test drop open, tap the strip, open a farmstand good, and use **See the drop**.
- **SITE-02** ✅ Done (D-224, script 0.108.0): each drop gets an editable short name (slug) and its own `/drops/{slug}` page, which stays up after the drop ends with "This drop has ended" (or goes home, with **Keep ended drop pages up** off). The drop editor shows the link to copy. Human check: after pasting the script and running `setup`, open a drop in the admin, copy its **Drop page** link and open it on iPhone in light and dark mode; open the Holiday Drop's link and check the "This drop has ended" page; change a page address and save; turn off **Keep ended drop pages up** and check the Holiday Drop's link goes home.
- **SITE-03** ✅ Done (D-225): a free Cloudflare Pages Function fills in each drop page's title, picture and description for link previews. Human check: after the deploy, paste a drop page link (and the Holiday Drop's) into Messages on iPhone and check the card shows the drop's name, photo and dates; optionally check it in [Facebook's Sharing Debugger](https://developers.facebook.com/tools/debug/).
- **SITE-04** ✅ Done (D-226): the landing page, part of the shop app for now, built from the storefront's own sections, with `site.config.json`. Preview it at `shop.annathanfarms.com/landing`; it goes live on `annathanfarms.com` with SITE-05. Human check: open the preview on iPhone in light and dark mode, tap **See the drop**, a good and **See everything**. The landing page also shows the Gallery (owner request, 2026-12-28).
- **SITE-05** ✅ Done 2026-12-28: `annathanfarms.com` now uses Cloudflare's nameservers (registered at GoDaddy still), and the apex and `www` are custom domains on the `bakedesk` Pages project showing the landing page. Steps in docs/SETUP.md. Human check: on iPhone, open `annathanfarms.com`, `www`, the shop, baker sign-in, an old order link and the Home Screen app.

### Phase 4: blog (D-227)
No new packages. The blog uses the shop's own parts. Ads stay off until Phase 5.

- **BLOG-01** Pre-render check: turn the shop's header, hero and footer into a finished `/blog/` page at build time, in light and dark mode, and confirm it looks the same as the storefront and keeps the shop's size limits. Stop and show the owner. *Built 2026-12-28, waiting for the owner's look:* `tools/build-blog.ts` runs after `vite build`, reads the published menu, renders `src/blog/BlogHome.tsx` through `ShopThemeProvider` with `react-dom/server`, and writes `dist/blog/index.html` plus its stylesheet and fonts. No JavaScript for readers; light and dark follow the reader's saved choice. The page's stylesheet is the full Mantine set, about 41 KB compressed (no JavaScript budget applies); trim later if needed. A missing menu skips the page instead of stopping the deploy. *Owner look 2026-12-28:* approved; the header must be the shop's own, with the Dark mode and High contrast switches, honoring saved choices. Done (D-228): `src/blog/BlogHeader.tsx` uses `StoreHeader`; one small script (`src/blog/client.tsx`, about 129 KB compressed, limit 150 KB) brings just the header to life.
- **BLOG-02** Post and category records: `posts/{id}` and `categories/{id}` in Firestore with Zod shapes, rules (only the owner writes), backup to the Sheet, and a public "published posts" copy. *Done 2026-12-28 (D-229):* `BlogCategories` and `Posts` tabs (Firestore main copy, Sheet backup; Homesteading and Recipes added by setup), shapes in `src/logic/blogContracts.ts`, actions `blog.list`, `blog.savePost`, `blog.saveCategory` in `apps-script/src/Blog.ts`, and public copies `blog/current` and `blogPosts/{slug}` with read-only rules. Shop script 0.109.0; the owner's script update waits for BLOG-05/06.
- **BLOG-03** Blog pages: `/blog`, `/blog/{post}`, `/blog/category/{slug}`, author page; reserved, hidden ad spaces (D-227); newest posts on the landing page. *Done 2026-12-28 (D-230):* `tools/build-blog.ts` reads `blog/current` and each `blogPosts/{slug}`, cleans each post (`tools/blogContent.ts`) and writes `/blog/`, `/blog/{post}/`, `/blog/category/{slug}/` (categories with posts only) and `/blog/about/` (when the shop has About words) from `src/blog/pages.tsx`. Hidden ad spaces are placed by `src/blog/adSlots.ts`. The landing page shows the 3 newest posts (`blogLatest` in the menu data). Shop script 0.110.0; pages appear once posts exist (after BLOG-05 and the script update).
- **BLOG-04** Search and sharing: Article and Recipe structured data, share previews, `sitemap.xml`, `rss.xml`, `robots.txt`; `/blog` and these files never redirect to the shop. *Done 2026-12-29 (D-231):* `src/blog/seo.ts` adds share-preview tags, `BlogPosting`/`Blog`/breadcrumb structured data and the RSS link to every blog page, and the blog build writes `/sitemap.xml`, `/rss.xml` and `/robots.txt` (a plain `public/robots.txt` covers builds without the blog). Recipe structured data waits for recipe fields (Phase 5).
- **BLOG-05** Simple blog admin at `annathanfarms.com/admin`: separate app, sign-in, posts list, write (rich text; ask before adding the editor package), photos, categories, preview. Owner steps: add the address to Google sign-in and Firebase. *Done 2026-12-29 (D-232):* `src/blogAdmin/` (posts list, post editor with Tiptap writing, cover photo and photos inside posts, categories), served on the landing address by `landingRoutes` in `src/routes.tsx`; its own Home Screen app (`blog-admin.webmanifest`). Shop script 0.111.0 adds `blog.uploadCover`, `blog.removeCover`, `blog.uploadPhoto` and the **Blog** Drive folder. Owner steps: add `https://annathanfarms.com` to the Google sign-in client, update the shop script, sign in at `annathanfarms.com/admin`. Firebase isn't needed for the blog admin.
- **BLOG-06** Publish: Publish button, shop script asks GitHub to deploy, photos copied from Drive during the build. Owner step: a free GitHub key saved in the shop script. *Done 2026-12-29 (D-233):* saving a published post, a cover or a category (with posts published) makes shop script 0.112.0 ask GitHub to run **Verify and deploy**; the toast says when the blog changes. **Update the blog** on the Posts page starts it by hand (`blog.updateSite`). The build copies post photos from Drive into `/blog/photos/` (`tools/blogPhotos.ts`). Owner steps: make a GitHub key, save it as the `GITHUB_DEPLOY_KEY` script property, update the shop script.
- **BLOG-07** Post editor fixes from the owner's first use. *Done 2026-12-29:* Save draft / Publish buttons (Switch to draft / Update once published) through `EditPage`'s new `secondary` and `ready` options; View post at the top; WordPress order (title, web address, cover, writing, summary, category); the cover is a form field uploaded with `blog.uploadPhoto` and saved by `blog.savePost`'s new `coverFileId` (checked to be in the Blog folder, old one trashed), so new posts can have one; the toolbar sticks under `EditPage`'s sticky header (`--bd-edit-header-height`); `/blog/...` on the landing address no longer redirects to the shop and shows Post not found. Shop script 0.114.0. Not done: a draft Preview (needs the blog's page builder in the admin; the editor already shows the post's look).
- **BLOG-08** Post page template from the owner's research on top recipe and homesteading blogs. *Done 2026-12-28:* the post column is 48rem (768 px); breadcrumbs (Blog › Category); byline with the published day and an Updated day when later; a table of contents from the post's h2 headings (3 or more), linked by ids the build adds (`headingId`); share links for Pinterest, Facebook and email as plain links (no outside scripts); an author box from the About words; up to 3 related posts (same category first). Parts in `src/blog/postParts.ts`. *Header band added 2026-12-28 (owner request):* breadcrumbs, title, byline with the About photo, and share buttons sit in a raised, shop-colored band (D-234).
- **BLOG-09** Photos block and cropping. *Done 2026-12-28:* a Photos button in the writing toolbar adds 1 to 3 photos side by side with a shape (original, square, wide, tall), a description for each and an optional caption; tap a block and the button to change it. New photos are cropped with a zoom slider before upload (`react-easy-crop`, loaded on demand). D-234.
- **BLOG-10** Videos and the affiliate disclosure. *Done 2026-12-29:* a Video button takes a YouTube link and saves a placeholder the build turns into the youtube-nocookie player; a Show the affiliate disclosure checkbox (new Posts `disclosure` column) puts the owner's wording at the top of the post. Shop script 0.115.0. D-235. *Later (owner, 2026-12-28):* recipe card with print and jump link, comments, ratings, saved recipes, servings scaling.
- **BLOG-11** Web address fills in from the title. *Done 2026-12-29:* the Web address field fills in as the title is typed until the baker changes it by hand; then it stays put and a warning says it no longer matches the title. Published posts never change it on their own. Also gives jsdom text ranges empty boxes so the editor tests stop failing CI with an unhandled error.
- **BLOG-12** Post heading band. *Done 2026-12-29:* the post's heading (breadcrumbs, title, byline, share buttons) sits in a new page-heading band tinted with the shop's accent (`accent-1`) with tighter padding, and the share buttons use the small `compact-sm` size.
- **BLOG-13** Publish starts the blog update from a script built on the owner's computer. *Done 2026-12-29:* `build:script` reads the repository from the `origin` remote when GITHUB_REPOSITORY isn't set, so the pasted copy can use `GITHUB_DEPLOY_KEY`. Shop script 0.115.1.
- **BLOG-14** About the author as a section the baker can change. *Done 2026-12-29:* a full-width band under each post like the storefront's About, with words and photo set on the blog admin's new About the author screen (`blog.saveAuthor`, Settings `blog_author_text` and `blog_author_image_file_id`); blank uses Our story. Shop script 0.116.0. D-236.
- **BLOG-15** Publish updates the blog faster. *Done 2026-12-28:* a `workflow_dispatch` run (Publish, Update the blog) skips `npm run verify` and only runs `build:script`, `build` and `check:budget`; pushes still run every check. The message says about 3 minutes. D-237.
- **UPDATE-04** A page left open during a site update fixes itself. *Done 2026-12-28:* the error page reloads once by itself (at most once a minute) when a piece of the app is missing after an update, instead of showing "Failed to fetch dynamically imported module". D-238.
- **BLOG-16** Blog admin navigation and Settings. *Done 2026-12-29:* the blog admin uses the shop admin's frame (logo in the header and tab icon, side menu on wide screens, floating tabs on phones) with main pages Posts, Categories and Settings. Settings has cards for About the author (moved to `/admin/settings/author`; `/admin/author` redirects), Brand and Appearance (the shop's own screens). Saving Settings the blog shows (or a logo, hero or Our story photo) rebuilds the blog when a post is published. Shape picker uses chips. Favicon uses a full path. Shop script 0.117.0. D-239.
- **BLOG-17** Category pictures, category title section and blog front page cards. *Done 2026-12-29:* each blog category has an optional cover photo, 0 or 3 hero icons and a heading background (Page background or Dark accent, which uses the shop's dark-mode colors on accent-dark shade 9). Category pages open with a larger heading, the icon arc on the right and the posts as cards, then links to the other categories. The blog's front page shows Browse by category cards (only categories with posts) then the 6 latest posts. Post cards end with Read more and fall back to the first ~200 characters of the post when there is no summary. Shop script 0.118.0. D-240.
- **BLOG-18** Blog admin Posts list: cover thumbnails, category filter, New post on the right. *Done 2026-12-28:* the Posts header matches Drops (title on the left, filled **New post** on the right). Each post card shows its cover photo on the left, filling the card's height like the goods in a drop's list, or a soft accent stand-in with an article icon when it has none; the whole card is still one link. A **Category** select (like Goods) filters by **All categories**, each category, or **No category** (only when a post has none), with "No posts in this category yet." and **Show all posts** when nothing matches. The photo-card styles moved to the shared `src/components/PhotoCard.module.css`, used by the drop editor too. No shop script change. Blog admin first load is now 237.9 of 240 KB (the select brings Mantine's input parts into the first load).
- **NAV-01** One site menu on the shop, drop pages, landing page and blog. Defaults chosen 2026-12-29 and accepted by the owner ("Works for me"):
  - **Pages** (the same everywhere): **Shop** (the shop's home: the open drop, or the farmstand when no drop is open), **Farmstand** (only while a drop is open) and **Blog**. On wide screens they sit in the header bar; on phones, at the top of the menu.
  - **On this page:** the section jumps each page already has (Menu, About, Reviews, FAQ, Contact...), only for sections with content.
  - **Blog menu:** its categories (made from the admin's categories, like Recipes and Homesteading), then Shop. Search waits until there are about 20 posts.
  - **Landing page:** Shop and Blog, plus its own jumps; it still forwards to the drop while one is open. *Replaced by LANDING-01 (D-270): only Blog and Farmstand, and no forwarding.*
  - Drop pages get the same menu (they have none today).
  *Done 2026-12-29:* one header and menu (`StoreHeader` with Pages from `src/siteMenu.ts`) on the shop, the farmstand page, drop pages (open and ended), the landing page and the blog. Phones: menu button with Pages, then On this page (the blog: Categories, then Pages). Tablet up: Pages in the bar; On this page in the bar from large screens up, in the menu below that. The blog decides Farmstand when it is built. No shop script change. D-241.
- **NAV-02** Fix the shop's menu so it's one list again. *Done 2026-12-29:* the owner found NAV-01 messy ("The existing items for the shop need to remain. ADDING items like 'Blog' and 'Farmstand' are fine but it needs to be integrated"): the bar showed Shop, Farmstand, Blog, a divider, then Menu, About, Reviews, Contact with two underlines, and the phone menu had a separate On this page heading. Now, on any page with sections (shop, drop pages, farmstand, landing page) the bar and the phone menu are one list: the page's own sections first, then the other pages (Farmstand, Blog, or Shop when you're not on the shop) in the same style. The page you're on is left out, there's no divider or heading, and only the section on screen is underlined. The blog keeps its Pages bar and categories menu. No shop script change. D-245.
- **FIX-LOAD-01** Stop pages getting stuck on "Something went wrong". *Done 2026-12-29:* the owner reported every typed address showed "Something went wrong" (Failed to fetch dynamically imported module), Reload never helped and only hard refreshes did. Cloudflare Pages answered missing files under `/assets/` with the app page (200, text/html) and the zone's 4-hour Browser Cache TTL, so a piece asked for during a deploy was saved wrong in the browser, Cloudflare's edge or the service worker. The build now writes `404.html` (missing files get a real 404), `public/_headers` saves `/assets/*` for a year (immutable) and never saves `sw.js`, and the error screen refetches the named file (`cache: 'reload'`, and drops it from Cache Storage) before reloading. Owner steps: Purge Everything, Browser Cache TTL to Respect existing headers. D-248.
- **CAT-HEADER-01** Blog admin Categories header matches Posts. *Done 2026-12-29:* the owner asked for the button "on the far right using the same header layout as other pages like the posts page". Add category now shares the title's row (space-between), description below. No shop script change.
- **SCROLL-01** Shop pages start at the top. *Done 2026-12-29:* the owner found that moving from the shop to the Farmstand kept the old scroll spot. `useMenuScroll` now saves the spot per page, scrolls a newly opened page to the top, and restores the spot on Back or **Back to the menu** (BK-08 kept). No shop script change.
- **RECIPE-LINK-01** A blog post's recipe card comes from a Good (rework of BLOG-24). *Done 2026-12-29:* the owner: "The Goods data is where all of the recipe data should exist initially. Adding them to a post should IMPORT that data, never make the admin duplicate information or processes." The typed card and **Start from a recipe** are gone. The post editor has one **Recipe** picker (None or a good with a recipe) and a read-only preview of the card with **Edit in Goods** (opens the good's Recipe tab in the shop admin), plain notes when the good's steps are only in its Doc or the good is gone, hidden for scripts older than 0.124.0. New Posts column `recipe_good_id` (a live link; `recipe_json` is ignored, not deleted). New Goods columns `prep_minutes` and `bake_minutes` (Prep time and Bake time next to the yield in Goods; added by setup, or by the script on the first save that sets one, so no setup run is needed). The shop script builds the public card from the good (`recipeCardFromGood`: name, description, yield, times, ingredient rows, method steps and notes; nothing private) whenever it writes a post's public copy; it needs at least one ingredient and one step. Saving, bulk-editing, renaming ingredients in, or deleting a linked good rewrites the copies whose card changed and rebuilds the blog (`withRecipeSiteUpdate`). New admin-only read action `blog.recipeGoods`; `blog.recipeSources`, `blog.recipeFromGood` and the Doc reading for posts are removed. Blog rendering (Jump to recipe, Print recipe, Recipe JSON-LD, the ad slot before the card) is unchanged. D-252. SCRIPT_VERSION 0.124.0.
- **RECIPE-PHOTO-01** The blog recipe card shows the linked good's main photo at the top, with more padding and a softer border. *Done 2026-12-29:* public card field `imageUrl` (first good photo, https only, default blank for older copies); photo actions refresh linked posts through `withRecipeSiteUpdate`; Recipe JSON-LD lists the good photo first; the editor preview shows it; Print recipe hides it. D-253. SCRIPT_VERSION 0.125.0.
- **PAGES-01** Pages in the blog admin, starting with an Our story draft, at `/blog/<slug>/`, with Show in menu and the Read our full story button pointing to Our story. *Done 2026-12-29:* Posts tab columns `kind` and `show_in_menu`; `blog.list` seeds Our story once (fixed web address `our-story`); reserved addresses `about`, `privacy`, `category`; pages out of Latest posts, category pages and the feed, in the sitemap; menu pages travel in the published menu copy (`blogPages`); Brand's Full story link removed (`about_link_url` kept, unread); About eyebrow now "Who we are". D-254. SCRIPT_VERSION 0.126.0.
- **BLOG-ADMIN-DEVICE-01** Blog admin Settings gets the shop admin's This device parts: pairing code, sign out, app version and Check for updates; the iPhone install note names the blog admin. *Done 2026-12-29:* reuses `DevicesSection`, `CheckForUpdates` and `InstallBanner` (new `appName`). No script change.
- **FOOTER-01** One set of footer links on the shop, drop, landing and blog pages, with Baker sign-in on the blog too. *Done 2026-12-29:* `footerLinks` in `src/siteMenu.ts`, used by `StorefrontFooter` and `BlogFooter` (D-255). No script change.
- **LOCAL-01** Farm details for local and AI search (plan Phase 5). *Done 2026-12-29:* `bakeryData` in `src/blog/seo.ts` adds a schema.org `Bakery` to the blog front page, About and Our story, with only details customers already see (D-256). Owner step: Google Business Profile (`docs/SETUP.md`). No script change.
- **SAVE-APP-01** Blog admin saves keep going after leaving the page. *Done 2026-12-29:* the owner: switching to draft or publishing "should persist through navigating to other areas of the admin site". `useBlogSave` (`src/blogAdmin/useBlogSave.ts`) keys every blog save under `['blogSave', shopId]`; `SavingNow` in the header shows Saving… and asks before closing; a failure after leaving shows a toast; a list loaded during a save can't overwrite it (D-257). No script change.
- **LOAD-02** Wait for a just-updated file before reloading. *Done 2026-12-29:* the owner hit "Failed to fetch dynamically imported module" clicking Shop and Farmstand right after deploys. `refreshAppFile` now tries again after 1, 2, 4 and 8 seconds until the real file arrives; Safari's unnamed failure waits 3 seconds (D-258).
- **PREVIEW-01** Preview a post before it's published. *Done 2026-12-29:* the owner asked for a way "to preview unpublished posts … without triggering a full site build", and chose unsaved changes, full page, ad spaces as empty labelled boxes, posts only. A Preview button in the post editor opens `PostPreview` (lazy, full screen): the real blog header and post page with the form's current values, the writing cleaned with DOMPurify and the same steps as the build (`src/blog/postBody.ts`, shared with `tools/blogContent.ts`), ad spaces as labelled boxes (no Google code), links switched off. Nothing is saved, published or seen by search. `blogIndex` moved to `src/logic/blogIndex.ts` and `blogMenu` to `src/blog/blogMenu.ts` so the preview can use them (D-260). No script change.
- **NAV-03** Separate menus for the shop and the blog, by audience. *Done 2026-12-29:* the shop, drop, farmstand and landing pages keep their one-page menu of section jumps, ending with **Blog** (new tab). Shop, Farmstand and the blog's menu pages left the shop menu; the farmstand banner and drop callout already lead there. The blog menu goes page to page: **Home**, each category with posts, then menu pages such as Our story; no shop links. Footer: **Farmstand** (was Shop; goes to `/farmstand`, which shows the home page while no drop is open), Blog, Our story, Privacy, Baker sign-in. Every link between the shop and the blog (menus, footers, Read our full story, the landing page's blog posts and Read the blog, the blog hero's shop button) opens a new tab with an "opens another site" icon and "(opens in a new tab)" for screen readers (`src/components/NewTabMark.tsx`). The blog's About, Our story and Privacy pages lost their "Visit the shop" link. No Shop link on the blog yet: the Amazon storefront can't be read by any allowed means (D-259). No script change.
- **FS-DROP-01** A short farmstand section on the open drop's page. *Done 2026-12-29:* where the farmstand section sat before SITE-01, the drop's page (home or `/drops/slug`) shows the farmstand's status and location, up to 4 goods (still for sale first, view-only) and **See all N at the farmstand** (or **See the farmstand** when all show) to `/farmstand`, with a Farmstand jump in the menu. Not shown when the drop hides the farmstand. The banner still opens the farmstand page (K4). `FarmstandPreview` in `src/storefront/Farmstand.tsx`, loaded with the farmstand's own code so the first load doesn't grow (D-261). No script change.
- **FS-DROP-02** Smaller farmstand preview on the drop page. *Done 2026-12-29:* 3 goods on small vertical cards (`src/storefront/SmallGoodCard.tsx`: small square photo, name, price, note; no description, View item or in-person badge) plus a filled **View all farmstand items** card in the fourth spot, always shown. 2 by 2 on phones, one row of 4 from 34.75em (where the drop's cards go 2 across), so the farmstand goods always read smaller than the drop's (D-261).
- **FS-DROP-03** Roomier small cards. *Done 2026-12-29:* the small cards use the regular cards' padding (`md`, text gap `sm`) and 4:3 photos instead of square (`SmallGoodCard.tsx`). Human check: on iPhone in light and dark mode, open a drop page with the farmstand open and check the 2 by 2 preview, then on a wide screen the row of 4.
- **FS-PAGE-01** Farmstand page during a drop starts with the farmstand. *Done 2026-12-29:* no StoreHero on `/farmstand` while a drop is open; the Farmstand section is the page's h1, then the open drop callout (jump labelled **Drop**), About and the footer. The banner still opens the farmstand page (K4) (D-262).
- **HOME-BG-01** Accent background for the blog front page's hero. *Done 2026-12-29:* **Accent background** switch on the blog admin's Home page; Settings key `blog_home_background` (`plain` or `accent`, anything else reads as plain); `blog.saveHome` takes an optional `background` (left out keeps what's saved); the published blog copy carries it and the hero gets `data-accent`, filled with `--mantine-color-accent-1` like post and page headings (D-263). SCRIPT_VERSION 0.127.0.
- **BLOG-19** Blog front page split into two sections. *Done 2026-12-29:* the owner asked for separate sections, "Browse by topic" (categories) and "See what's new" (latest posts). Each is now its own `Band`: topics on a raised band with the "From the farm" eyebrow, latest posts on a plain band below, matching the storefront's alternating sections. Only "See what's new" shows when no category has posts. No shop script change.
- **BLOG-BULK-01** Change or delete several blog posts at once, and Delete post in the editor. *Done 2026-12-31:* **Select** on the blog admin's Posts page with the Goods selection bar (shared as `src/components/SelectionBar.tsx`) and an **Actions** menu (Publish, Schedule, Set as draft, Delete), each asking first; **Delete post** and **Delete page** at the bottom of the editor (not Our story). New `blog.bulkUpdatePosts` and `blog.deletePosts` (`apps-script/src/BlogBulk.ts`), up to 100 posts, skipping ones that can't change with a reason; unused Blog folder photos go to the Drive trash (D-266). Human check: bulk actions and both delete dialogs on iPhone in light and dark mode. SCRIPT_VERSION 0.129.0.
- **BLOG-AUTHORS-01** Several blog authors. *Done 2026-12-31:* **Settings > About the author** in the blog admin has an **Authors** list (name, words, optional photo; add, change, delete) above the **Default author**, which is the section from BLOG-14. Posts have an **Author** menu once there is an author; a new post starts with the one last picked on that device. The picked name and photo show in the byline, the About the author section and what search engines read. New `blog.saveAuthorProfile` and `blog.deleteAuthor` (`apps-script/src/BlogAuthors.ts`), a `BlogAuthors` tab and `Posts.author_id`, both added on the first save (D-271). Human check: add an author with a photo, publish a post as them, then the post and the authors sheet on iPhone in light and dark mode. SCRIPT_VERSION 0.132.0.
- **NAV-04** No section link is marked in the hero. *Done 2026-12-31:* the owner: "the 'hero' area should have NO selected menu item", so the first link reads as a place to go. `StoreHeader` marks a section only once the first one reaches the bar (its own `sectionOnScreen`, replacing Mantine's `useScrollSpy`, which always picks the nearest). `noHero` keeps Farmstand marked on the farmstand page during a drop, which starts in that section (FS-PAGE-01). Human check: the farmstand, shop and drop pages on a computer and in the iPhone menu, in light and dark mode. No script update.
- **DROP-PICKUP-01** Pickup times on drops, and emailing a drop's customers. *Done 2026-12-31:* optional `pickup_from` and `pickup_until` on a drop, shown on the drop, checkout, order page and pickup emails (`src/logic/pickupTimes.ts`); an automatic Pickup is ready email on pickup day (`apps-script/src/Reminders.ts`); **Email customers** on the drop's page (`DropEmailSheet`, `drops.recipients`, `drops.emailCustomers`) with a full preview and the emails left today before sending. K10 updated with the owner's OK (D-265). Human check: send to a test drop on iPhone in light and dark mode. SCRIPT_VERSION 0.128.0.
- **DELIVERY-01** Delivery, a private pickup address, and a thank-you email with a review button. *Done 2026-12-31:* **Settings > Ordering rules** (address, instructions, area map, fee, limit, notes), per-drop choices (`DropHandoff`), an address check at checkout (`delivery.check`, `DeliveryCheckout`), the fee on orders the baker enters, **Hand to customer in person** goods, the pickup address only for paid pickup orders, and the thank-you email (`thankYouTemplate.ts`). K10 and K14 updated and K16 added with the owner's OK (D-267, D-268, D-269). Script 0.130.0, schema 25, one `setup` run. Human check: **Test an address** from the live script before turning delivery on; then a test pickup and a test delivery order on iPhone in light and dark mode, and drawing the area.
- **LANDING-01** Landing page for two audiences. *Done 2026-12-31:* `annathanfarms.com` has its own full-width photo hero (`LandingHero`), the three newest posts, a Farmstand section for neighbors, About and Contact. An open or coming drop shows as a line at the top; nobody is sent to the shop any more. The gallery, short menu and farmstand strip are only on the shop. New Settings keys `landing_title`, `landing_text`, `landing_photo_file_id`, edited under **Settings > Storefront content**; share preview in `functions/index.ts`; links to a section such as `/#farmstand` open there. Script 0.131.0, no setup run. D-270. Human check: the landing page on iPhone in light and dark mode, with and without a photo, and with a drop open; tap **Visit the farmstand**; share the link in Messages.
- **DELIVERY-02** Pickup and delivery in Ordering rules. *Done 2026-12-31:* the pickup address, delivery settings and the “Pickup only” storefront switch (now under **Offer delivery**) are in **Settings > Ordering rules**; the separate page is gone and its address redirects (D-268). No script update. Human check: the page on iPhone in light and dark mode.
- **BLOG-20** The blog's own front page hero. *Done 2026-12-29:* the owner asked for a Settings sub-page for the blog's home page content and no reuse of the storefront hero ("Buttons now, go with your suggestions"). New **Home page** card and screen in the blog admin's Settings (`HomeScreen`, lazy-loaded): eyebrow, heading (default "From the farm"), content, optional hero photo (uploaded like the author photo; no logo on it), Show icons with up to 3 icons (like categories), and up to two buttons, each going to a category, See what's new (`#blog-latest`), the shop or an https web address. New admin action `blog.saveHome` and Settings keys `blog_home_*`; the public copy carries `home`. `BlogHero` replaces `StoreHero` on the blog front page, with no fallback to the shop's hero. The empty-blog band's heading is now "Posts on the way". SCRIPT_VERSION 0.119.0 (D-242).
- **PERF-01** Quiet updates and a smaller download for customers. *Done 2026-12-29:* the owner measured returning customers waiting up to 15 s on the loader, then a reload, after every deploy (about 40 a day), while the old service worker downloaded all 271 files (1.3 MB gzipped). Customer pages now never cover or reload for an update (`UpdatePrompt` applies D-055/D-057/D-172 only on `/admin`, also after moving there in the same tab); customer page loads come from the network, with the kept page only offline. The precache holds only what customer pages can load (126 files, 0.83 MB gzipped; `tools/appFiles.ts` walks the chunk graph and stops at `src/admin/` and `src/blogAdmin/`). The baker's other files are listed in `sw-app-files.js`, which keeps them in an `app-files` cache on devices that open the admin (before a new version takes over, and when the admin asks). The app version now counts commits (`git rev-list --count HEAD`) instead of workflow runs, so a blog Publish rebuild is byte-for-byte the same service worker. No shop script change (D-243).
- **BLOG-21** Room in the blog admin's first load. *Done 2026-12-29:* the blog admin's first load was 238.7 of its 240 KB, with Phase 5 screens still to come. Small constants and shared fields used by every app (`TEST_CODE_MAX`, `INVOICE_TOKEN`, `MAX_PHOTO_BYTES`, `siteUrlField`) moved into `contracts.ts` (the shared `schemas` chunk), so the first load no longer pulls in the storefront, order and goods contracts; the toast area (`src/components/ToastArea.ts`) loads just after the first paint; the blog's Posts page shows its title and New post with a bakery loader while the list (`PostsList.tsx`) loads, like the shop admin's Orders (D-037). First loads (gzipped JS): blog admin 238.7 to 206.9 KB, shop admin 233.1 to 216.7 KB, storefront 254.6 to 247.5 KB, invoice 227.2 to 214.4 KB. New chunks are covered by the precache or `sw-app-files.js` (PERF-01) and by the missing-piece reload (UPDATE-04). No budget changed; no shop script change.

- **BLOG-26** Our story on the blog's front page, and a Full story link. *Done 2026-12-29:* the owner asked for the storefront's Our story on the blog, "enhanced universally with a button to a future 'about us' page". The storefront's Our story body moved into `src/storefront/OurStory.tsx`, used by the storefront and landing page's About section and by a new raised band (eyebrow Our story, heading About) after Latest posts on the blog's front page, hidden while the story is blank. New public Setting `about_link_url` (blank by default, https only, checked by `src/logic/webAddress.ts` in the admin, the script, the published menu copy and the page) edited as **Full story link** in Brand; when set, a **Read our full story** outlined button shows under Our story there and on the blog's About page. The published menu copy carries it as `shop.aboutLinkUrl`; changing it rebuilds the blog. SCRIPT_VERSION 0.120.0 (D-244).- **BLOG-27** A Featured story section on the blog's front page. *Done 2026-12-29:* the owner: "+1 to featured post, would this have its own section for its introduction?" New own Settings `blog_featured_post_id`, `blog_featured_eyebrow` (default Start here), `blog_featured_heading` (blank reads A good place to begin) and `blog_featured_text`, edited in a Featured story card on the blog admin's Home page (published posts, None, and a picked post that went back to a draft marked hidden). `blog.saveHome` takes an optional `featured` (left out keeps it; a missing post is refused); the public copy carries `home.featured` `{slug, eyebrow, heading, text}` only while the post is published. `FeaturedPost` (`src/blog/FeaturedStory.tsx`) shows it large in its own band after the hero; it's left out of Latest posts, and the front page's bands now alternate (D-246). SCRIPT_VERSION stays 0.120.0.
- **BLOG-28** An invitation for each blog category. *Done 2026-12-29:* the owner: "Yes lets add that" (a short invitation sentence per category). New BlogCategories column `invitation` (added to older tabs by `ensureBlogTabs`, blank by default, formula-safe), up to 140 characters (`BLOG_LIMITS.invitation`), edited as **Invitation** with a live character count in the category editor. `blog.saveCategory` takes it as optional (left out keeps it); records and public copies without it read as blank. Shown in subtle text under the name on the category card (clamped to two lines) and on the category page's heading. SCRIPT_VERSION stays 0.120.0.
- **BLOG-29** Keep reading and category labels on post cards. *Done 2026-12-29:* the owner: "Yes, 'Keep reading' sounds great" and "Sure" (a category label on post cards and a "More from <category>" link). The post page's end band (after About the author, before the footer) is now **Keep reading**: up to 3 other published posts from the same category, newest first (`keepReading` in `src/blog/postParts.ts`, replacing BLOG-08's mixed related posts), hidden when there are none, then **More from <Category> →** to the category page (See all posts for a post with no category). `PostCard` takes an optional `categoryName`, shown as subtle text beside the date (`PostMeta`, also used by the Featured story), passed only where categories mix: Latest posts and the landing page's From the blog (`latestPostSchema.categoryName`, optional, sent by `latestPosts` in the shop script). D-247. SCRIPT_VERSION stays 0.120.0.
- **BLOG-22** Scheduled posts. *Done 2026-12-29:* the owner approved "scheduled posts — publishAt, and the script timer publishes the post and triggers a GitHub dispatch". A scheduled post is a draft with a time: new Posts column `publish_at` (blank, or an ISO time; added to older tabs by `ensureBlogTabs`), `postSchema.publishAt` (older data reads as blank), `isScheduled`. `blog.savePost` takes an optional `publishAt` `{date, time}` in the shop's time zone (`instantIn` in `src/logic/farmstand.ts`): it must be in the future and the post needs writing; `null` cancels; left out keeps it; publishing clears it. `blog.list` sends `timezone`. Scheduled posts stay drafts, so they're left out of `blog/current`, `blogPosts/*`, the Featured story, From the blog and the built blog. The existing 10-minute `publishStorefront` timer now runs `publishDuePosts` first: due posts become published (dated their scheduled time), get a Log line, one public-copy write and one `startSiteDeploy`; no time due, no update; a cache note of the next time means it reads Posts at most about once an hour while nothing is due. GitHub off or failing still publishes (Log warning, or Problems). Blog admin: **Publish later** with Day and Time on drafts (Publish now and Schedule buttons; untick and Save draft cancels), "Scheduled for …" on the editor and the Posts list, hidden for scripts older than 0.121.0. D-249. SCRIPT_VERSION 0.121.0.
- **BLOG-24** Recipe posts: Start from a recipe, Jump to recipe and Recipe structured data. *Done 2026-12-29:* the owner: "Yes, 100% necessary [Jump to recipe], but I believe we have not yet fully built out a recipe post yet." A post can carry one recipe card (`src/logic/postRecipe.ts`: name, description, yield, prep and cook minutes, ingredient and step groups with optional headings, notes; `RECIPE_LIMITS`, 20,000 characters saved). New Posts column `recipe_json` (blank, or the card as JSON; added to older tabs by `ensureBlogTabs`; unreadable JSON reads as no card). `blog.savePost` takes an optional `recipe` (`null` removes it; left out keeps it); `blog.list` sends `recipeCards: true`; the public post copy includes the card. New admin-only read actions `blog.recipeSources` (goods with ingredient rows, a method, notes or a recipe Doc) and `blog.recipeFromGood` (a copy as a card: ingredient rows as words, the method and notes, or words read from an older good's recipe Doc). Blog admin: **Add a recipe card** section in the post editor with **Start from a recipe** (loading, empty, error, offline), hidden for scripts older than 0.122.0. Blog: **Jump to recipe** (plain `#recipe` link) under the byline, the card at the end of the post (`id="recipe"`, reserved so a body heading named Recipe becomes `recipe-2`), **Print recipe** (shown only with JavaScript; prints the card alone, black on white, via `html[data-print="recipe"]` in `print.css`), and schema.org `Recipe` JSON-LD with ISO 8601 times, `HowToStep` (or `HowToSection` with headings) and the category. The ad spot for BLOG-23 is the slot after the body, before the card. D-250. SCRIPT_VERSION 0.122.0.
- **BLOG-23** Blog ads, switched off until Google approves. *Done 2026-12-29:* the owner approved Google AdSense on blog posts only, with reserved spaces, an Ads switch off by default, a No ads switch per post, `ads.txt`, a Privacy page and Google's own consent message. `src/logic/blogAds.ts`: `isPublisherId` (`ca-pub-` and 16 digits), `isAdSlotId` (digits), `adsActive`, `adsTxt`, `blogAdsSavePayload` (tidies a pasted `pub-…`; blank IDs fine while off). New Settings keys `blog_ads_publisher_id`, `blog_ads_slot_id`, `blog_ads_on` (`FALSE`) and Posts column `no_ads` (added to older tabs by `ensureBlogTabs`). New admin-only action `blog.saveAds` (rebuilds the site when the publisher ID changes, or when what posts show changes and a post is published); `blog.list` sends `ads` (null from older scripts); `blog.savePost` takes an optional `noAds`; `blog/current` carries `ads` (invalid IDs blanked) and each post's `noAds`. Build: `placeAds` turns the hidden markers into labeled **Advertisement** spaces (`<ins class="adsbygoogle">` in-article, fluid, 280 px reserved) only when ads are on, both IDs valid and the post isn't No ads; otherwise the markers are removed. Google's script loads only on post pages with at least one ad; the `google-adsense-account` meta tag and root `ads.txt` appear once a valid publisher ID is saved (served on every host of the Cloudflare project; kept out of the service worker). Same placement rule as D-227 (none under 1,000 characters, only the end one under 2,000, at most 4); the last space sits before a recipe card. New **Privacy** page at `/blog/privacy/`, linked in every blog footer and in the sitemap. Blog admin: **Settings > Ads** (EditPage; loading, error, older-script, offline) and **No ads on this post** in the post editor (hidden for scripts older than 0.123.0). D-251. SCRIPT_VERSION 0.123.0.

## Done

### FB-PHASE-1A A faster admin: change checks, order page copies, device-made IDs, queued photos, emails left ✅ Done
- **Goal:** new goods, drops, orders and photos appear at once and save in the background; order pages open faster.
- **Spec files:** plan Section 3.4; D-169, D-215.
- **Skills:** apps-script-endpoint, shared-logic-tdd, mantine-ui, admin-screen, security-review, release-and-report.
- **Files:** `src/admin/local/useShopChanges.ts`, `src/logic/invoiceCopy.ts`, `src/logic/newIds` tests, `src/admin/sync/saveQueue.ts`, `src/admin/sync/waitingPhotos.tsx`, `src/admin/settings/EmailsLeft.tsx`, `src/storage.ts`, goods, drops, orders and invoice screens, `apps-script/src/` (Goods, Drops, OrderEditor, Invoice, FirestoreRules, Main 0.102.0), tests.
- **Acceptance:** FB-06 and FB-07 as listed above; a new good, drop or simple order shows before the script answers and works offline; goods and drop photos wait on the device and upload in order; Emails shows the emails left today and Orders warns at 20 or fewer; an older script hides the count quietly.
- **Human check:** see **Faster admin (script 0.102.0)** in `docs/SETUP.md`, then on iPhone (Home Screen app, light and dark): add a good with a photo and keep working; add a simple order; turn on Airplane Mode, add a good and a photo, turn it off and watch them save; open a customer order link; check Settings > Emails shows the count.

### APP-VERSION-01 Give every app deployment an advancing semantic version - done locally
- **Goal:** identify the installed app in Settings without comparing build IDs.
- **Spec files:** Sections 0, 0A and 13; D-214.
- **Skills:** onboarding-docs, release-and-report.
- **Files:** deployment workflow, Vite version definition, `tools/deployment-version.ts`, focused tests and owner documentation.
- **Acceptance met:** every new deployment run advances the patch using the workflow counter; retries keep the same version; package major/minor changes are preserved; local builds use the package version; invalid release inputs fail explicitly. The existing build ID, cache-busting and separate script version remain.
- **Out of scope:** app update timing, UI layout, script releases, packages/services, live deployment and unrelated Farmstand changes.
- **Verification:** `npm run verify` passed: 194 files, 2,631 tests, typecheck, lint (one existing warning), color/package checks, script/site builds and all bundle budgets. New tests cover version advancement, retries, deliberate releases, invalid/unsafe inputs and the actual production version/build literals.
- **Human check:** after publishing two new runs, compare Settings > Admin in desktop and iPhone Safari/Home Screen, in light and dark mode. Apply the update before comparing. Committed at the owner's request; no browser/device test, push or live deployment was performed.
- **Dependencies:** none.

### PRINT-FIX-01 Bake List split by day without a repeated total; help when the iPhone won't print ✅ Done locally
- **Goal:** a split Bake List shows each day once with no week-long total, and tapping Print in the Home Screen app never just does nothing.
- **Spec files:** Sections 9.3 and 9.5; D-050, D-212.
- **Skills:** print-report, shared-logic-tdd, mantine-ui, ios-pwa-check, release-and-report.
- **Files:** `src/logic/printCenter.ts`, `src/admin/print/BakeListSheet.tsx`, `PrintScreen.tsx`, `src/components/PrintSheet.tsx` (new), `src/components/Receipt.tsx`; tests; `docs/BUILD_PLAN.md`.
- **Acceptance:** Split by day on lists only the days in the bake rows, Boxes to pack and CSV; off lists only the total. In the Home Screen app, if the print sheet doesn't open, a warning explains the iOS 27.0 to 27.2 bug and what to do; it never shows in a browser tab or when the sheet opens.
- **Release:** app only. No script, setup run, migration, permission, package or service.
- **Human check:** on iPhone, check Settings › General › About › iOS Version. In the Home Screen app tap Print on Bake & print and Print receipt on an order: iOS 27.0 to 27.2 shows the warning; 27.3 or later opens the print sheet. Open a drop's Bake List for a week with Split by day on: only the due days show, no "Total for". Check light and dark mode.
- **Depends on:** none.

### SF-LOADER-01 Friendly farm-and-bakery loading messages - done
- **Goal:** storefront visitors see welcoming shop copy instead of technical app-update wording.
- **Spec files:** Sections 10, 11 and 14; D-123, D-172.
- **Skills:** mantine-ui, storefront-and-invoice, ios-pwa-check, release-and-report.
- **Files:** shared bakery loader, storefront menu loader, route startup fallback, update cover and app route subscription; related regression tests.
- **Acceptance met:** storefront startup, menu loading and update downloads cycle through **Feeding the chickens…**, **Gathering herbs…**, **Mixing the batter…** and **Warming up the oven…**, changing every three seconds. Reduced motion keeps the first message and icon still. The accessible name stays **Loading the shop**. Admin, checkout and private invoice messages remain unchanged, including invoice links at the site root.
- **Safety:** existing update timing, typing protection, timeout, colors and full-screen layout are unchanged. No API, customer-data, script, package or service changes.
- **Verification:** `npm run verify` passed: 190 files, 2,559 tests; typecheck, lint (one existing warning), color/dependency checks, script/site builds and all bundle budgets passed. Focused regressions cover the three-second interval, all messages and repetition, timer cleanup, reduced motion, initial/menu/update loading and unchanged admin/checkout/invoice copy.
- **Human check:** after publishing, open the storefront on a slow connection and reopen it across an update, on desktop and iPhone Safari/Home Screen in light/dark mode. Check all four messages, larger text, safe areas and reduced motion; confirm admin and invoice wording is unchanged. No browser/device test was run by the agent.
- **Dependencies:** existing bakery loader and safe update cover.

### ADMIN-ORDER-GOODS-01 Order photos and consistent option names - done locally
- **Goal:** identify goods and choose their options in admin orders; use the same parenthetical option names in checkout and customer emails.
- **Spec files:** Sections 6, 8, 10 and 14; D-202, D-204.
- **Skills:** admin-screen, mantine-ui, frontend-design, ui-ux-pro-max, drive-and-docs-assets, apps-script-endpoint, storefront-and-invoice, onboarding-docs, security-review, release-and-report.
- **Files:** order editor and CSS Module, editor response and handler, shared option names, checkout cart, order submission/update email callers, regression tests and script/update docs.
- **Acceptance met:** new and edited orders show a left-side cover photo like Drops, or the existing good/box placeholder. Custom items stay text-only. New option lines start unselected and require a choice; separate choices save separately and historical choices/prices remain. Order-received and updated-invoice emails use `Good (Choice)` in plain text and HTML; quantities, add-ons, saved variants, reports and owner alerts are unchanged.
- **Diagnostic result:** current source correctly carries real saved catalog options through script and Firestore reads into the dropdown and save payload. The reported missing dropdown was not reproduced locally; the setup guide lists script-update and saved-options checks, not a speculative code workaround.
- **Verification:** `npm run verify` passed: 189 files, 2,539 tests; typecheck, lint (one unrelated existing warning), color/dependency checks, script/site builds and all bundle budgets passed. The mechanical UI check found no issues. Focused security review preserves session guards, script-authoritative writes, escaping and existing sharing.
- **Release:** script 0.97.0; minimum remains 0.96.0. No setup run, migration, permission, package or service.
- **Out of scope:** browser/device testing, real emails, live deployment, push, uploads and report changes.
- **Human check:** update the script, refresh BakeDesk, reopen the good's saved Options, then add it to a new order and edit an existing order. On desktop and a 390 px iPhone in Safari/Home Screen, light/dark and larger text, inspect photos, long names and controls. Place a test order with Oregano and Sage; compare checkout, order-received and updated-invoice emails.
- **Dependencies:** GOOD-OPTIONS-01; existing Drop photo layout.

### DROP-GOODS-PHOTO-01 Full-height photos in the Drop editor - done locally
- **Goal:** identify each selected good by its photo while editing a Drop.
- **Spec files:** Sections 8 and 14; existing BK-02 Drop behavior.
- **Skills:** admin-screen, mantine-ui, frontend-design, ui-ux-pro-max, drive-and-docs-assets, release-and-report.
- **Files:** `src/admin/drops/DropEditorScreen.tsx`, its CSS Module and `Drops.test.tsx`.
- **Acceptance met:** each good's cover photo fills the far-left side of its card alongside all settings; it stays on the left on phones. Existing good/box placeholders cover missing photos, and removed goods keep their label and a generic placeholder. Quantity fields, Feature it, removal and saving are unchanged.
- **Verification:** full `npm run verify` passed before committing, after the separate Ingredients work resolved its checks. All 33 Drop tests pass, including five new cases; typecheck, lint, color/package checks, script/site builds and bundle budgets pass; the mechanical UI check found no issues.
- **Out of scope:** uploads, permissions, API/schema changes, shared theme changes, browser/device testing, push and deployment.
- **Human check:** on desktop and a 390 px iPhone in light/dark mode and with larger text, check full-height left photos, rounded left corners, missing photos and long names; confirm every control remains usable without sideways scrolling.
- **Dependencies:** none.

### SF-LAYOUT-01 About between a drop's menu and the Farmstand - done (replaced by SITE-01, D-223)
- **Goal:** customers can tell the drop's menu from the Farmstand.
- **Skills:** storefront-and-invoice, mantine-ui, release-and-report.
- **Files:** `src/storefront/Storefront.tsx`, `decor.tsx` and their tests.
- **Acceptance met:** while a drop (test drops too) is open and the Farmstand shows, the page goes drop menu, About, Farmstand; the header links and the faint section icons follow. Otherwise the usual order stays.
- **Human check:** on iPhone in light and dark mode, with a drop open and the farmstand showing, and with no drop.

### INGREDIENTS-01 Ingredient suggestions and renaming - done locally
- **Goal:** ingredient names stay consistent and are quicker to enter.
- **Spec files:** Sections 6 and 14; D-203.
- **Skills:** shared-logic-tdd, apps-script-endpoint, admin-screen, mantine-ui, security-review, release-and-report.
- **Files:** `src/logic/ingredientNames.ts`, goods contracts and action kinds; script `Recipes.ts` and `Main.ts`; `IngredientNameInput`, `RecipeTab`, `IngredientsScreen`, More links and routes; related tests and version settings.
- **Acceptance met:** after 3 letters the Ingredient field suggests up to 8 matching names (the shop's own first, then the starter list); any new name can still be saved. **Settings > Ingredients** lists every used name with its goods, can search them, and renames a name in every recipe after a confirm, updating allergens. Renaming to a name already in use combines them. Loading, empty, error, offline and long names are handled. No Sheet change.
- **Out of scope:** units, recipe Doc text, a separate ingredient tab, live deployment and browser testing.
- **Verification:** `npm run verify`; logic, script and screen tests.
- **Local result:** full verification passed on 2026-12-09: 189 test files, 2,532 tests; typecheck, lint, color/dependency checks, script/site builds and all bundle budgets passed (admin 230.1 of 240 KB). No push or live deployment.
- **Human check:** update to script 0.96.0, then on iPhone in light and dark: add an ingredient by picking a suggestion, add a brand-new one, and combine two spellings in Settings > Ingredients; check the good's allergens.
- **Dependencies:** none.

### GOOD-OPTIONS-01 Restore simple options on goods - done locally
- **Goal:** one good can offer customer-selected types without separate recipes, ingredients or prices.
- **Spec files:** Sections 4, 6, 7, 8, 9, 10 and 14; D-202 supersedes the no-options part of D-093.
- **Skills:** apps-script-endpoint, shared-logic-tdd, sheet-schema-change, admin-screen, mantine-ui, storefront-and-invoice, security-review, onboarding-docs, release-and-report.
- **Files:** shared model, goods/order/storefront contracts and `goodOptions.ts`; script Goods, Storefront, OrderSubmit, OrderEditor; good and order editors; cart and checkout; related tests, version settings and docs.
- **Acceptance met:** a good's Sale settings has one Options list; customers must choose one. Up to 20 unique names, 80 characters each. Options share price, recipe, ingredients, stock and quantity rules; the largest order applies across choices. Different options stay on separate cart/order lines, with the choice saved in `variant` and carried to order details, invoices, emails, Open Orders and separate Bake List totals. Admin orders require a current choice on new lines and retain saved choices/prices until deliberately changed. Missing/stale selections are refused, never dropped. Dormant legacy groups remain inactive and untouched on unrelated edits. No new Sheet column or migration.
- **Out of scope:** option-specific recipes, photos, pricing or stock, multiple groups, box-content choices, new services/packages, live deployment and browser testing.
- **Verification:** `npm run verify`; focused options, editor, checkout and script regression tests.
- **Local result:** full verification passed on 2026-12-09: 187 test files, 2,502 tests; typecheck, lint, color/dependency checks, script/site builds and all bundle budgets passed. No commit, push or live deployment.
- **Human check:** update to script 0.95.0, then on iPhone Safari and Home Screen in light/dark and larger text: create two focaccia options, order both, check invoice/order/paid reports, edit a choice, rename it and confirm history stays unchanged.
- **Dependencies:** existing `options_json` and saved `variant` support; owner-confirmed single required choice, same price and shared limits.

### ADMIN-ORDERS-02 Orders back as the first tab, with a drop filter - done
- **Goal:** orders are one tap away while the baker takes orders (D-201).
- **Skills:** admin-screen, mantine-ui, print-report, release-and-report.
- **Files:** `src/admin/orders/OrdersList.tsx` (Orders page), `OrderRow.tsx`; `src/admin/drops/DropMark.tsx`, `dropPage.ts`, `DropScreen.tsx`, `DropsScreen.tsx`; `src/admin/print/PrintPage.tsx`; shell tabs and badges; routes. Removed `AdminLanding.tsx`, `NoDropOrdersScreen.tsx`.
- **Acceptance met:** Orders is first in the nav and opens at `/admin`. Filter by drop sits beside search and starts on the open drop; a cleared filter stays cleared until leaving Orders. Drop orders show a badge in the drop's color, icon and name. Bake & print starts on the open drop. Drops cards show the drop's first icon (else the Drop icon). A drop opens on its details only, with See orders.
- **Tests:** filter logic; Orders page default, cleared filter, No drop and badges (light and dark); Bake & print default; drop page and Drops list; nav order and active tabs; old links.
- **Human check:** on iPhone in light and dark mode: Orders tab, filter, badges and Bake & print, with a drop open and with none.

### SF-DROP-FARMSTAND-01 Hide the farmstand while a drop is open - done
- **Goal:** the baker can keep customers focused on a drop.
- **Skills:** sheet-schema-change, storefront-and-invoice, mantine-ui, release-and-report.
- **Done:** a drop switch **Hide farmstand while this drop is open** (off by default) hides the storefront's Farmstand section, link and icon while that drop is open; the banner stays as plain text. New Drops column `hide_farmstand`, schema 22, script 0.94.0 (D-200).
- **Tests:** script save, list and storefront; drop editor switch; storefront hiding in light and dark.

### SF-CHECKOUT-02 Payment terms on "How to reach you" - done
- **Goal:** customers see the payment rules before placing an order, in the same words as the review step.
- **Skills:** storefront-and-invoice, mantine-ui, release-and-report.
- **Files:** `src/storefront/RequestScreen.tsx` and test; `src/admin/settings/StorefrontContentScreen.tsx`.
- **Acceptance met:** "How to reach you" always shows a small **Payment terms** heading with "Your order will not be fulfilled until full payment is received and verified. Payment must be received by {date}. Unpaid orders will be canceled and cannot be fulfilled." The baker's own terms and **I agree to the terms** follow under it when terms are required. The Settings **Terms** field says the payment deadline is already shown automatically.
- **Human check:** on iPhone, check the step with terms on and off, in light and dark mode and at a larger text size.

### SF-CHECKOUT-01 Checkout details step only for customization requests - done
- **Goal:** stop free-typed notes unless the baker offers customization; the whole details step (questions, notes, inspiration photos) follows one per-good switch.
- **Spec files:** Section 10.1; D-199.
- **Skills:** storefront-and-invoice, apps-script-endpoint, mantine-ui, security-review, release-and-report.
- **Files:** `src/storefront/requestForm.ts`, `RequestScreen.tsx`, their tests; `apps-script/src/OrderSubmit.ts` and test; goods editor and bulk edit labels; glossary.
- **Acceptance met:** the good setting is now **Allow customization requests**. Checkout shows **A few details** only when a good in the cart has it on, for regular orders and drops. Otherwise the step is skipped, the browser sends no notes, answers or photos, and the shop script drops any that arrive and asks no order questions. The Sheet column is unchanged.
- **Release:** ships with script 0.94.0 (see SF-DROP-FARMSTAND-01).
- **Human check:** checkout with and without a customizable good, on iPhone in light and dark mode.

### SF-COPY-01 Copy the payment note - done
- **Goal:** customers can copy "Shop order number" in one tap for their payment app.
- **Skills:** mantine-ui, storefront-and-invoice, release-and-report.
- **Files:** `src/components/PaymentOptions.tsx`, `src/invoice/InvoiceScreen.test.tsx`.
- **Acceptance met:** a small **Copy** button (labelled "Copy the payment note") sits beside "Please add … to your payment." on the order confirmation and the invoice page, and shows **Copied** after a tap.
- **Human check:** on iPhone Safari and the Home Screen app, tap Copy and paste into a notes app.

### SF-SOLDOUT-01 Fade sold-out photos on menu cards - done
- **Goal:** make sold-out goods easy to spot on the storefront.
- **Skills:** mantine-ui, release-and-report.
- **Files:** `src/storefront/GoodCard.tsx`, `Farmstand.tsx`, `Storefront.module.css`, `Storefront.test.tsx`.
- **Acceptance met:** a sold-out card's photo (or stand-in icon) shows at 50% opacity; the **Sold out** badge stays fully opaque. The good panel's photo is unchanged.
- **Farmstand follow-up:** its badge used Farmstand status/count, but fading checked online-order stock. The photo now follows the same Farmstand status as its badge: Sold out or zero available fades; Available and Coming soon do not, regardless of online stock. Light/dark regressions cover photos, stand-in icons, badges and the unchanged detail photo.
- **Human check:** on iPhone, in light and dark mode, check a sold-out card on the Menu, a drop and the farmstand.

### INBOX-ARCHIVE-01 Archive messages and reviews before deleting - done
- **Goal:** tidy Inbox without immediately losing messages or reviews.
- **Spec files:** Sections 4, 5, 6, 8, 11 and 14; D-198.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, sheet-schema-change, ios-pwa-check, ui-ux-pro-max, security-review, onboarding-docs, release-and-report.
- **Files:** message/review contracts, schema and handlers; active Inbox pages, shared cards and new Archived screen; navigation, routes, badges, save-list hooks, focused tests and release docs.
- **Acceptance met:** Archive immediately hides an item from its active list and moves it to one shared Archived tab. Archived items offer Restore and Delete. Delete asks **You want to delete this?** with **Delete** and **Cancel**; cancel sends nothing. Restored messages retain their answered state. Archiving a review removes it from the storefront, and restoration leaves it hidden until manually shown again. Archived messages do not contribute to the Inbox count.
- **Safety:** session-protected actions, bounded Zod payloads, existing conflict guards and locked writes. The script refuses permanent deletion of active records and showing archived reviews. Blank archive cells remain active; setup adds columns without rewriting existing data. The save list retains pending/error handling, and archive controls are disabled offline. No package, service, permission, sign-in or Drive change; no live data operation.
- **Verification:** test-first endpoint and public-filter regressions, additive/idempotent migration, shared-archive restoration and Delete/Cancel behavior, both color schemes with a non-default accent, offline/error states, badge counts, mirrored reads and route registration. `npm run verify` passed (185 files, 2,463 tests), including both builds and all bundle limits. First-load JS: admin 237.9/240 KB, storefront 248.7/260 KB, invoice 224.2/230 KB, gzipped. Existing lint and chunk-size warnings remain.
- **Release:** owner approved committing and pushing the site update. Install script 0.93.0, run setup once for additive schema 21, then redeploy at the same web app URL; that manual shop update remains pending. Follow **Archive messages and reviews (script 0.93.0)** in `docs/SETUP.md`.
- **Human check:** with permission, check desktop and iPhone Safari/Home Screen in light/dark and larger text: Archive, shared Archived navigation, Restore, Delete/Cancel, refresh persistence, Inbox counts and storefront review visibility. No browser/device testing performed.
- **Dependencies:** existing Inbox, review selection and save-list flows; no unfinished implementation card.

### UI-NAV-BADGE-01 Solid Rust navigation badges - done
- **Goal:** make navigation counts more visible on phones and desktop.
- **Spec files:** Sections 14 and 15; owner-approved fixed Rust, solid fill.
- **Skills:** mantine-ui, theming-and-color, release-and-report.
- **Files:** shared `NavigationBadge`, phone tabs, side navigation, shell tests and default-theme generator/output.
- **Acceptance met:** Drops and Inbox counts use solid Rust, independent of the shop accent, with Chromagentic-generated readable text in light and dark mode. Counts, accessible labels, sizes and placement stay unchanged. Other badges and the shop theme are unchanged.
- **Decision:** generate the fixed Rust pair at build time from the existing Rust preset; do not load Chromagentic in navigation or change the global color mapping.
- **Verification:** all four phone/desktop and light/dark regressions failed before the fix and passed afterward with a blue shop accent. `npm run verify` passed (183 files, 2,444 tests), including builds and bundle limits. Existing lint/build warnings remain.
- **Release:** owner approved committing and pushing the site update. No shop-script update is needed.
- **Human check:** on desktop and iPhone Safari/Home Screen, check Drops and Inbox badges in light/dark with a non-Rust accent. No browser/device testing performed.

### GOOD-PHOTOS-02 Correct photo validation in Apps Script - done
- **Goal:** investigate the repeated second-photo upload failure and correct a proven code cause without speculative retries or unrelated changes.
- **Spec files:** Sections 5, 6, 7 and 13; D-197.
- **Skills:** apps-script-endpoint, security-review, onboarding-docs, release-and-report.
- **Files:** shared photo validator and tests; real script-bundle test; `Main.ts` version; changelog, setup guide and D-197.
- **Cause and correction:** Zod's `.url()` depends on the browser `URL` global, which Apps Script lacks. Valid existing photo links failed validation before a second upload. Replace that dependency with bounded HTTPS-link checks while retaining the six-photo limit, file-ID and duplicate checks, cover order and existing permissions.
- **Verification:** shared-schema and bundled-adapter regressions failed before the fix; all 41 focused tests passed afterward. `npm run verify` passed (183 files, 2,440 tests), including builds and bundle limits. The first full run had an unrelated cached-shop-name test failure; its 17-test file passed alone and the complete rerun passed unchanged.
- **Evidence limit:** the bundled reproduction returned `BAD_REQUEST` for a valid saved photo link, not the exact reported connection message. That wording's cause remains unconfirmed without a live execution or request trace. No live shop, browser or device operation was performed.
- **Release:** owner approved committing and pushing the site update. Redeploy script 0.92.1 at its existing URL after publishing; that manual shop update remains pending. No new schema or permission; no second setup run if 0.92.0 setup is already complete.
- **Human check:** after updating, add a second photo to an existing good, box and add-on; refresh and confirm both photos remain and show in storefront details. Check iPhone Safari/Home Screen in light and dark mode. If the connection message persists, refresh before retrying and inspect Apps Script **Executions**.

### GOOD-PHOTOS-01 Multiple photos for goods, boxes and add-ons - done locally
- **Goal:** manage up to six photos per item and browse them in storefront details with a quiet swipe gallery.
- **Spec files:** Sections 4, 6, 7, 8, 10, 11 and 14; D-197.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, sheet-schema-change, drive-and-docs-assets, storefront-and-invoice, ios-pwa-check, frontend-design, ui-ux-pro-max, security-review, onboarding-docs, release-and-report.
- **Files:** Goods/photo contracts and schema; script Goods, GoodPhotos, Storefront and action registration; admin GoodPhoto and API; shared GoodPhotoGallery and GoodSheet; focused tests and release docs.
- **Acceptance met:** add, remove and reorder up to six photos; the first is the cover. Existing one-photo data stays readable. Removing a photo keeps its Drive file. Good/box details, nested box goods and add-on previews share native swiping, arrows, dots and keyboard controls, with no autoplay. Zero/one-photo views omit controls. Photo saves retain unfinished editor text.
- **Safety:** locked capacity checks before and after upload; exact/stale-list validation; anonymous mutation refusal; cover synchronization; legacy replacement preserves extra photos; old device copies fall back to the deployed script. No new package, service or permission, customer-data disclosure, ordering/payment change, or live data operation. Unrelated special-request work is preserved.
- **Verification:** test-first logic/endpoint regressions plus admin/gallery/public and Firestore-copy coverage. `npm run verify` passed (183 files, 2,428 tests), including both builds and all bundle limits. First-load JS: admin 237.6/240 KB, storefront 248.5/260 KB, invoice 224.0/230 KB, gzipped.
- **Release:** script 0.92.0, additive schema 20, one **setup** run and the site update. Follow **Multiple item photos (script 0.92.0)** in `docs/SETUP.md`, keeping the existing deployment URL. No commit, push or deployment performed.
- **Human check:** not run. With permission, check all item kinds on desktop and iPhone Safari/Home Screen in light/dark and larger text; swipe versus vertical scrolling, keyboard controls, new cover order, nested previews and retained Drive files.
- **Dependencies:** existing photo, box and add-on flows; no unfinished implementation card.

### SF-SPECIAL-01 Simple special-request form - done locally
- **Goal:** replace the special-request panel's Contact jump with a short form and immediate sending feedback.
- **Spec files:** Sections 5.4, 6, 10.1, 11 and 14; D-196.
- **Skills:** mantine-ui, storefront-and-invoice, apps-script-endpoint, ui-ux-pro-max, ios-pwa-check, security-review, release-and-report.
- **Files:** `src/storefront/SpecialRequestForm.tsx` and its tests, `Storefront.tsx` and tests, Messages inbox copy/tests, `apps-script/src/Messages.test.ts`, storefront spec and this card.
- **Acceptance met:** require name, email and request; phone optional. Submit replaces fields with **Sending your request…** and the bakery icon loader, then confirms only after the shop responds. Closing/reopening retains draft and sending/result state without repeating or canceling the request. Errors keep fields for retry; offline sending is disabled. Use existing Messages and owner alerts. Show the panel whenever switched on, even without social links; preserve custom wording, Contact and Message to order.
- **Boundaries:** no order, new endpoint, package, service, Sheet migration or script update. Delivery is not guaranteed after leaving/reloading the page; email alerts still follow the saved settings and quota.
- **Verification:** the old panel behavior failed the new regressions before implementation. `npm run verify` passed (180 files, 2,401 tests), including both builds and all bundle limits; storefront first load is 248.0 / 260 KB. Existing lint and build warnings remain.
- **Human check:** with permission, try the form on iPhone Safari and the Home Screen app in light/dark and larger text; submit, close/reopen while sending, verify the inbox/alert, and check offline/error handling. No browser/device testing, commit, push or deployment performed.

### UI-NAV-SELECT-01 Make the selected mobile tab clearer - done locally
- **Goal:** show selection across the whole button, even with a muted shop accent.
- **Spec files:** Sections 11, 14 and 15.
- **Skills:** mantine-ui, theming-and-color, ios-pwa-check, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `AdminShell.module.css`, `AdminShell.test.tsx`, this card.
- **Acceptance met:** the current phone tab has a rounded accent-tint background and matching secondary-button text color. Layout, tap targets, badges, safe areas and desktop navigation stay unchanged.
- **Assumption:** reuse the existing secondary-button colors rather than introduce new colors or change theme generation.
- **Verification:** background regression failed before the fix; all 18 shell tests and `npm run verify` passed (179 files, 2,391 tests). Selection follows nested routes in light/dark with a muted gray accent. Existing lint and build warnings remain.
- **Human check:** on iPhone Safari and the Home Screen app, switch tabs using a muted accent in light/dark mode and larger text; confirm the whole selected button is clearly highlighted. No browser/device testing, push or deployment performed.

### INV-HEADER-02 Correct invoice header spacing and logo position - done locally
- **Goal:** the highlighted invoice header stack has a `3rem` gap, and the logo link sits in a full-width flex wrapper aligned from the email Logo position setting.
- **Spec files:** Sections 10.2, 10.4 and 14; D-109, D-179, D-181.
- **Skills:** mantine-ui, storefront-and-invoice, apps-script-endpoint, frontend-design, ui-ux-pro-max, security-review, onboarding-docs, release-and-report.
- **Files:** `InvoiceScreen.tsx`, `invoiceContracts.ts`, script `Invoice.ts` and `Main.ts` (0.91.2), existing invoice UI/endpoint tests, changelog and this card.
- **Acceptance met:** wrapper is a div with `display: flex`, `width: 100%`, column direction and `align-items: flex-start` or `center`. The script shares only the validated position using the existing email-settings reader. Logo selection, proportions, light/dark appearance and storefront link stay unchanged.
- **Assumptions:** this is an alignment correction, not a change to logo selection or height. The explicit `3rem` header gap stays the same on phones, unlike the general responsive section token. Older scripts omit the new optional field and retain left alignment; blank or invalid saved positions use the email default, Left.
- **Verification:** nine regressions failed before the fix; 70 focused tests and `npm run verify` passed (179 files, 2,388 tests), including builds and all bundle limits. Existing lint and chunk-size warnings remain. Token checks, public action permissions and payment behavior are unchanged; no additional customer or private account data is exposed.
- **Release:** publish the site and redeploy script 0.91.2 at its existing URL; no setup, new package, permission or data migration. Committed at the owner's request; no push, deployment or browser/device test was performed.
- **Human check:** after publishing both updates, save Left then Center under Emails > Logo position. Open an existing invoice on desktop and iPhone Safari/Home Screen in light and dark mode; compare its logo position with the email header, check the 3rem spacing and tap the logo to return to the storefront.
- **Dependencies:** INV-HEADER-01 and EM-03, already done.

### PAY-NOTES-01 Keep payment notes visible and include them in related emails - done locally
- **Goal:** customer payment reports and baker payment confirmations keep their optional notes visible on the order and in the related email body.
- **Spec files:** Sections 5, 6, 8, 10 and 14.
- **Skills:** apps-script-endpoint, mantine-ui, admin-screen, security-review, release-and-report.
- **Files:** script `Invoice.ts`, `Payments.ts`, `Main.ts` (0.91.1); shared `email.ts`; `OrderDetailScreen.tsx`; existing endpoint, alert and order-detail tests.
- **Acceptance met:** new customer payment notes append to the existing customer notes with method and timestamp, preserving original and successive notes after verification. Existing baker payment notes also appear in Notes, while remaining in Payments. The customer receipt includes only that payment's optional baker note; owner payment alerts retain their existing customer-note row. Blank notes produce no email note section. HTML is escaped; subjects, private internal notes, payment amounts, status rules, alert settings and email opt-outs stay unchanged.
- **Assumptions:** reuse existing notes and payment storage; no new Sheet columns, API fields, packages or services. Old customer payment notes stored only in Log are not backfilled, and sent emails are not changed.
- **Verification:** regressions failed before the fix; 144 focused tests and full `npm run verify` passed (179 files, 2,379 tests), including builds and bundle limits. Existing lint and chunk-size warnings remain. Security review confirmed token checks, length caps, rate limit, locked writes and formula/HTML escaping remain in place; no additional private data is returned.
- **Release:** publish the site and redeploy shop script 0.91.1 at its existing URL; no setup or data migration. Committed at the owner's request; no push, deployment, browser/device test or live-account action was performed.
- **Human check:** after publishing, report a payment with a note, then confirm it with a different note and email receipt enabled. On iPhone Safari/Home Screen in light and dark mode, check both notes in Notes, the owner alert and customer receipt. Repeat with blank notes and confirm there is no note section in either email.
- **Dependencies:** existing payment report, confirmation and email flows; no unfinished card.

### DROP-DELETE-01 Delete drops and move past drops to their own tab - done locally
- **Goal:** the baker can delete a drop she called off or made to test, and the Drops list shows current and upcoming drops first with past drops on a separate tab.
- **Spec files:** Sections 6, 8 and 14; D-195.
- **Skills:** apps-script-endpoint, admin-screen, mantine-ui, security-review, release-and-report.
- **Files:** `apps-script/src/DeleteDrop.ts`, `Main.ts`, `Calendar.ts`, `Conflicts.ts`, `Drops.test.ts`; `src/logic/dropContracts.ts`, `actionKinds.ts`; `src/config.ts`; `src/admin/drops/DropsScreen.tsx`, `DropEditorScreen.tsx`, `dropsApi.ts`, `Drops.test.tsx`.
- **Acceptance met:** Delete drop asks first, then removes the drop, its test orders and photo, and moves canceled orders to Orders without a drop. A drop with real orders that aren't canceled can't be deleted; the message says why. Drops list opens on Current & upcoming; Past has its own tab with a count.
- **Assumptions:** real orders block deleting so no customer order is lost; canceled ones are kept, not deleted.
- **Human check:** after updating the shop script, delete a test drop on iPhone in light and dark mode, and check the Past tab.
- **Dependencies:** none.

### CHECKOUT-THEME-01 Fill the whole checkout page with the active theme - done locally
- **Goal:** the drop's background covers the whole viewport, including the space below a short checkout page.
- **Spec files:** Sections 10, 11, 14 and 15; D-131.
- **Skills:** mantine-ui, storefront-and-invoice, theming-and-color, ios-pwa-check, release-and-report.
- **Files:** `index.html`, `tools/site-build.test.ts`, `src/theme/ShopThemeProvider.test.tsx`, this card.
- **Acceptance met:** the outer HTML background follows the active Mantine body color in light and dark mode. Generated defaults remain first-paint fallbacks before theme variables load. Checkout width, content height, safe-area padding, colors and theme-selection rules stay unchanged.
- **Assumption:** fix the page background, as the owner prefers, rather than stretching the wizard. The shared page shell also follows the active theme on other routes.
- **Verification:** production HTML regression failed before the fix; full `npm run verify` passed (179 files, 2,361 tests), including builds and bundle limits. Drop-theme tests now use a different background tint and check background/toolbar colors during activation, closure and cached loading. Existing lint and chunk-size warnings remain unchanged.
- **Human check:** after publishing, open a short checkout in a custom-colored drop on desktop, iPhone Safari and the Home Screen app, in light and dark mode. Confirm the area below the footer matches the page, including around the home bar, and shop colors return when leaving the drop for admin. No browser/device test, commit, push or deployment was run.
- **Dependencies:** existing DR-02 theme handling; no unfinished card.

### SF-HERO-POSITION-01 Raise the floating hero icons - done locally
- **Goal:** move both desktop and phone hero icon groups 40px higher.
- **Spec files:** Sections 10 and 14.
- **Skills:** mantine-ui, storefront-and-invoice, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `src/storefront/Storefront.module.css`, `src/storefront/decor.test.tsx`, this card.
- **Acceptance met:** phone bottom offset changes from -42px to -2px; desktop changes from -20px to 20px while retaining its responsive padding calculation. Both shop and drop heroes use these shared styles.
- **Assumption:** keep the existing separate responsive icon groups; this is a position correction, not a markup refactor. Icon sizes, clipping, parallax and surrounding content spacing stay unchanged.
- **Verification:** two CSS regression tests added; `npm run verify` passed (179 files, 2,361 tests), including builds and bundle limits. An unrelated offline-screen test timed out on the first run, then passed both in isolation and in the full rerun.
- **Human check:** on desktop and iPhone Safari, in light and dark mode, check the shop and drop hero icons sit higher without covering the text. No browser/device test was run.

### GOOD-NOTES-01 Make customer notes optional per good - done locally
- **Goal:** customers can leave a note for a good only when the baker has allowed it; every existing and new good starts with notes off.
- **Spec files:** Sections 4, 6, 7, 8, 10 and 14; D-194.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, sheet-schema-change, storefront-and-invoice, security-review, release-and-report.
- **Files:** Goods schema/contracts, reader/writer, public menu and order submission, good editor/form, good panel, focused tests and release docs.
- **Acceptance met:** Sale settings has an independent **Allow customer notes** switch for each good or box; the customer field appears only when enabled; the script refuses unauthorized item notes under the order lock; setup is additive and idempotent; old order notes remain unchanged.
- **Out of scope:** order-level notes, custom questions, inspiration photos, live account/data changes, packages and services.
- **Verification:** regression tests written first; `npm run verify` passed (179 files, 2,357 tests), script/site builds and all bundle limits. Existing `BoxContentsTab` lint warning and Vite chunk-size notice remain unchanged.
- **Release:** script 0.90.0 and site update; run setup once for `allow_customer_notes`, then redeploy at the same script URL. No push or live deployment made.
- **Human check:** after updating the script and site, try a normal good and a box with the switch off/on/off, including a drop, on iPhone Safari and the Home Screen app in light and dark mode. Confirm past order notes still appear.
- **Depends on:** existing Goods and checkout flows; no unfinished card.

### SCROLL-TABS-01 Keep scroll position when switching tabs - done locally
- **Goal:** changing tabs within a page never triggers the admin's scroll-to-top reset.
- **Spec files:** Section 14; D-136, D-171 (corrected at the owner's request).
- **Skills:** mantine-ui, release-and-report.
- **Files:** `src/admin/shell/useScrollToTop.ts`, its tests, decisions, changelog and this card.
- **Acceptance met:** reset only when the page path or record ID changes; Goods/Boxes/Add-ons and Sale settings/Recipe/Contents keep their scroll position. Browser Back remains unchanged. No tab component, style, customer page or shop script changes.
- **Verification:** six tab-switch regressions failed before the fix; `npm run verify` passed (179 files, 2,335 tests), including all 11 scroll-hook tests and all bundle limits. The existing `BoxContentsTab` lint warning remains unchanged.
- **Assumption:** other query-only tabs and filters on the same page follow the same rule; changing `?id=` still opens another record at the top.
- **Human check:** on desktop and iPhone Safari/Home Screen, in light and dark mode, scroll down and switch the Goods tabs and a good's Sale settings/Recipe tabs; confirm no jump to the top. Open another page or good and confirm it starts at the top; Back still keeps its place. No browser/device test was run.

### ADDON-03 Add-ons shown like box items - done locally
- **Goal:** in the good panel, add-ons look like the **In this box** rows (photo, name, tap to view) but set in behind a **+**; a free gift shows under an **Add-on** heading marked **Free**; on a box, add-ons follow its contents and **Ingredients** comes last, below the note (D-193).
- **Spec files:** Section 10; D-192, D-193.
- **Skills:** mantine-ui, storefront-and-invoice, release-and-report.
- **Files:** `src/storefront/GoodSheet.tsx`, `Storefront.module.css`, `Storefront.test.tsx`; changelog, decisions and this card.
- **Acceptance met:** add-on rows open a look-only preview with Back to box (or Back to the good); optional add-ons keep a tick box beside the row; box order is In this box, add-ons, How many, note, Ingredients. No script, Sheet or checkout change.
- **Verification:** `npm run verify` passes. No browser or device test was run.
- **Human check:** on iPhone in light and dark, open a box with a free gift and an optional add-on: check the **+** indent, the **Free** label, the previews and that Ingredients is last.

### ADDON-02 Always included free-gift add-ons - done locally
- **Goal:** an add-on can be a free gift that customers always get with the good and can't untick, like a free ornament with a box (D-193).
- **Spec files:** Sections 4, 7 and 10; D-192.
- **Skills:** sheet-schema-change, apps-script-endpoint, mantine-ui, storefront-and-invoice, release-and-report.
- **Files:** `src/logic/schema.ts`, `goodsContracts.ts`, `storefrontContracts.ts`, `src/config.ts`; script `Goods.ts`, `Storefront.ts`, `OrderSubmit.ts`, `Main.ts` (0.89.0); admin `AddOnFields.tsx`, `goodForm.ts`, `GoodsScreen.tsx`; storefront `cart.ts`, `GoodSheet.tsx`, `RequestSheets.tsx`, `RequestScreen.tsx`; their tests.
- **Acceptance met:** **Always included (free gift)** switch on the add-on, saved at $0; good panel shows a gift note with no tick box; cart and checkout show "Free gift"; the script always adds it, skipping it quietly when sold out.
- **Verification:** see the session report; `npm run verify` passes. No browser or device test was run.
- **Human check:** paste script 0.89.0, run `setup`, deploy a new version. Then in light and dark on iPhone, make an Ornament add-on with Always included on, offer it on a box, open the box on the storefront, order one, and check the cart, invoice and receipt show the ornament under the box as free.

### ADDON-01 Add-ons for goods and boxes - done locally
- **Goal:** the baker makes add-ons (like a Gift box) and offers them on chosen goods and boxes; customers add them in the good panel, and every output lists them just under their good with a **+** (D-192).
- **Spec files:** Sections 4, 7, 9 and 10; D-137, D-184.
- **Skills:** sheet-schema-change, shared-logic-tdd, apps-script-endpoint, admin-screen, mantine-ui, storefront-and-invoice, print-report, security-review, release-and-report.
- **Files:** `src/logic/schema.ts`, `model.ts`, `goodsContracts.ts`, `storefrontContracts.ts`, `orderContracts.ts`, `invoiceContracts.ts`, `addOns.ts`, `printCenter.ts`, `email.ts`, `farmstand.ts`; script `Goods.ts`, `Storefront.ts`, `OrderSubmit.ts`, `OrderEditor.ts`, `Orders.ts`, `Reports.ts`, `DeleteGood.ts`, `Boxes.ts`, `Drops.ts`, `Gallery.ts`, `Invoice.ts`, `Main.ts` (0.88.0); admin drop and gallery pickers; admin `GoodsScreen`, `GoodEditorScreen`, `AddOnFields`, `goodForm`, `orderForm`, `OrderEditorScreen`, `OrderDetailScreen`, `OpenOrdersSheet`; `Receipt.tsx`, `print.css`; storefront `cart.ts`, `GoodSheet.tsx`, `RequestSheets.tsx`, `RequestScreen.tsx`, `requestForm.ts`; invoice `InvoiceScreen.tsx`; their tests.
- **Acceptance met:** Add-ons tab and editor (price, status, stock, tags, photo, Offered on); Add-on options picker on goods and boxes; add-ons never on Menu, Featured, drops, Farmstand, Gallery or in boxes; good panel tick boxes with Free and Sold out; per-piece pricing in the panel, cart, checkout and script; add-on lines under their good with **+** on the cart, checkout, receipt, invoice, emails, order detail and Open Orders sheet; own rows on the Bake List; order editor can add or remove a line's add-ons.
- **Verification:** `npm run verify` passes: 179 test files, 2,325 tests, typecheck, lint (the existing `BoxContentsTab` warning only), color and package checks, script and site builds, and bundle limits (storefront 247.7 / 260 KB). No browser or device test was run.
- **Human check:** paste script 0.88.0, run `setup`, deploy a new version. On iPhone in light and dark: make a Gift box add-on with a photo, a tag and a total stock of 2; add it to a cookie box; check the storefront doesn't list it; order 1 box with the gift box, then try 2 more (sold out); check the cart, invoice, receipt, email, order detail, Open Orders sheet and Bake List; edit the order to remove it.

### UPDATE-03 Reliable deployed app updates - done
- **Goal:** storefront, admin and installed apps pick up deployed code without repeated manual refreshes.
- **Spec files:** Section 11; D-055, D-057, D-172, D-191.
- **Skills:** ios-pwa-check, mantine-ui, release-and-report.
- **Files:** `src/pwa/UpdatePrompt.tsx`, `updateCheck.ts`, their tests; build plan/generated Section 11, decisions and changelog.
- **Acceptance met:** explicit check after registration; checks on visible page restore, focus, reconnect and every minute; reload an update activated by another tab even if the waiting notification or controller event was missed while frozen. Apply the existing typed-screen delay to native and plugin reload paths. Ignore first install and duplicate events; remove listeners and safely finish an in-flight check after unmount. Keep offline app caching and sign-in/cart storage unchanged.
- **Verification:** `npm run verify` passed (178 files, 2,266 tests); targeted regressions failed before the fix. Typecheck, lint, color/package checks, script/site builds and all bundle limits pass. One existing lint warning in `BoxContentsTab` remains unchanged.
- **Assumptions:** keep D-055's existing safe-reload timing, rather than force an immediate reload while typing. This changes app-code updates, not how shop data refreshes. No package, service or script update. The owner authorized committing and pushing the update to `main`; the existing Pages workflow publishes it after its checks pass.
- **Limits:** offline/suspended devices catch up when online and running; hosting propagation can delay detection. Old installations still need to receive this first release through their existing checks; finish edits and use Settings > Check for updates or fully close/reopen while online.
- **Human check:** after publishing, use desktop tabs, iPhone Safari and the Home Screen app in light/dark mode. Leave storefront/admin open across a deployment; check foreground minute polling, background/reopen, browser Back, reconnect and another tab's update. Type before an update: reload waits until leaving/backgrounding. Check the existing loader, larger text and safe-area placement. No browser/device test was run by the agent.

### NAV-DROPS-01 Admin built around drops - done locally
- **Goal:** orders, printing and pickup planning each belong to one drop, so the admin tabs become Drops, Farmstand, Goods, Inbox and Settings (D-190).
- **Spec files:** Sections 6, 8 and 13; D-073, D-080, D-184. Preserve everything in `docs/BAKER_MUST_KEEP.md`; screens move, they aren't rewritten.
- **Skills:** admin-screen, mantine-ui, apps-script-endpoint, release-and-report.
- **Files:** script `Orders.ts`, `OrderEditor.ts`, `Reports.ts` (0.86.0); `orderContracts.ts`, `reportContracts.ts`; `src/admin/drops/` (`DropScreen`, `DropsScreen`, `AdminLanding`, `NoDropOrdersScreen`, `dropPage.ts`); `src/admin/inbox/`; `OrdersList`, `OrderEditorScreen`, `OrderDetailScreen`, `PrintScreen`, `OrderingRulesScreen`; shell, side nav, tab badges, prefetch; `routes.tsx`, `legacyAddress.ts`; their tests. Removed: `OrdersScreen`, `ScheduleScreen` and its month calendar.
- **Acceptance met:** `/admin` opens the current or next drop, otherwise the Drops list. A drop page has Orders, Bake & print and Details tabs; Bake & print prints only that drop's orders (no date range) and keeps the delivery route. The Drops list has **Find an order** (every drop) and **Orders without a drop**. Every new order picks a drop. Pause and blocked days live in Settings › Ordering rules. Messages and Reviews share the new Inbox tab, which counts unanswered messages. Old addresses redirect.
- **Verification:** `npm run verify` passes: 178 test files, 2,252 tests, typecheck, lint (one existing warning in `BoxContentsTab`), color and package checks, script and site builds, and bundle limits (admin 236.7 / 240 KB). No browser or device test was run.
- **Human check:** after pasting and deploying script 0.86.0 or later, on iPhone (Home Screen app, light and dark, larger text): open the admin and check it lands on the current drop; switch the three drop tabs; print the Open Orders sheet and Bake List from Bake & print; add an order from a drop; search for an old order from Drops; open an old bookmarked Orders or Schedule link; check the Inbox badge and both Inbox pages.
- **Out of scope:** drop limits on orders the baker adds, Farmstand and Goods, script email links (redirects cover them).

### SYNC-02 Customer emails send in the background - done locally
- **Goal:** the admin can keep moving around while order actions that email the customer finish (D-188, updates D-134).
- **Files:** `saveQueue.ts`, `useInstantSave.ts`, `LiveUpdates.tsx`, `OrderActions.tsx`, `ordersApi.ts`, `client.ts`, `InvoiceScreen.tsx`, script `Conflicts.ts`, and their tests.
- **Acceptance met:** **Confirm payment received** with a receipt, **Send invoice** and **Payment hasn't arrived** change the order at once through the save list, also offline. Only a failed email shows a pop-up, which stays until closed. Script 0.85.0 refuses a retried invoice or not-received note, so it emails once. The customer's **Let them know** shows as reported at once, uses `keepalive`, and goes back to the form if refused.
- **Human check:** on iPhone (Home Screen app), light and dark: confirm a payment with a receipt and move to another screen straight away; check the receipt arrives. Send an invoice offline, go back online, and check it sends once. On the customer's invoice in Safari, tap **Let them know** and close the tab at once; check the admin shows the report.
- **Out of scope:** other customer buttons (Cancel my order, checkout), the order editor's **Email the customer the updated invoice** box.

### PAY-CHECKOUT-03 Payment options ready as soon as the order is saved - done locally
- **Goal:** remove the wait between the saved order and the payment options, and show a friendly animated loader while the dialog prepares.
- **Spec files:** Section 10; D-187, D-189. Preserve K1/K2/K3/K14.
- **Files:** `OrderSubmit.ts`, `Invoice.ts`, `storefrontContracts.ts`, `invoiceContracts.ts`, `invoiceApi.ts`, `RequestScreen.tsx`, `CheckoutPaymentPrompt.tsx`, `BakeryLoader`, their tests and directly related docs.
- **Acceptance met:** `order.submit` returns the payment details, so checkout shows payment links without `invoice.get`; **View invoice** uses them without another call. Older scripts fall back to `invoice.get` marked `checkout`, which never stamps the first view or alerts the owner. The dialog shows the bakery loader with honest step messages. Invoice page code no longer delays payment options.
- **Human check:** after updating the script, place a test order on iPhone (Safari and Home Screen, light and dark). Payment options should appear about when the invoice email arrives; check no "opened the invoice" alert arrives until you actually open the invoice link.
- **Out of scope:** making the script itself faster (email sending, Sheet writes), payment rules, providers, admin.

### PAY-CHECKOUT-02 Open payment immediately on the order screen - done locally
- **Goal:** show payment-required feedback immediately on **Place order and pay**, without waiting for submission, redirecting, then loading the invoice.
- **Spec files:** Sections 10, 11 and 14; D-184/D-185/D-187. Preserve K1/K2/K3/K14.
- **Files:** request form, existing payment dialog, shared payment controls/invoice query, existing checkout tests and directly related docs.
- **Acceptance met:** the dialog opens before either network reply and stays in place as preparation completes. Only authoritative accepted-order details enable payment links. The invoice and its page code prepare in the background; **View invoice** uses the prepared cache without a second initial fetch or prompt. Errors retain the form/cart or retry only the saved invoice. Closing while preparing does not duplicate the order or reopen the dialog. Existing paid-only fulfillment and fresh-payment guards remain.
- **Verification:** deferred-response and cached-navigation regressions, invoice-only retry, pending dismissal, guarded-payment and offline tests; existing regular/drop/test/light/dark/non-default-accent coverage retained. Full verification recorded in the session report.
- **Human check:** on iPhone Safari/Home Screen and desktop, light/dark and larger text, place a test order on a slow connection. Confirm the prompt appears immediately, methods fill in without a redirect, the invoice opens without another wait, and closing/reopening does not place another order. No real payment or browser/device test was run.
- **Out of scope:** backend timing, APIs/contracts, payment integrations/policies, admin, packages/services, Google data, commit/push/deployment.

### PAY-CHECKOUT-01 Make payment the next checkout step - done locally
- **Goal:** prevent an unpaid order from looking confirmed, and make full payment the clear next action.
- **Spec files:** Sections 10, 11 and 14; D-184, D-185. Preserve K1/K2/K3/K14.
- **Skills:** storefront-and-invoice, mantine-ui, frontend-design, ui-ux-pro-max, ios-pwa-check, theming-and-color, security-review, release-and-report.
- **Files:** `RequestScreen.tsx`, `InvoiceScreen.tsx`, lazy `CheckoutPaymentPrompt.tsx`, their existing tests, BUILD_PLAN/regenerated Section 10, changelog, decisions and this card.
- **Acceptance met:** regular/drop/test submissions open the private invoice directly. Known positive estimates say **Place order and pay**; the authoritative unpaid invoice opens **Payment required** with existing payment methods and a quiet **View invoice**. No Pay Later or automatic payment confirmation. Payment remains above pickup/items after dismissal and on saved links. Paid, canceled, Complete, overdue, unpriced/zero, unissued and claimed work never gets a new-payment prompt; offline invoices do not open it. Existing errors preserve form/cart.
- **Verification:** 60 focused checkout/invoice tests pass, including light/dark/non-default accent, regular/test-drop routing, guarded prompts, keyboard dismissal/focus, configured methods and payment-link/dismissal causing no writes. Full `npm run verify` passed: 175 files, 2,203 tests, typecheck, lint (one existing warning), color/package checks, script/site builds and unchanged bundle limits. Invoice first load is 221.9/230 KB; the payment sheet loads only for checkout. Mechanical UI checks found no issues. No commit, push, deployment, browser/device or live-account action in this follow-up.
- **Human check:** on desktop and a 390 px iPhone in Safari/Home Screen, light/dark and larger text: place a test order, inspect the prompt, open each configured payment app without sending money, return and view the invoice, report payment, and confirm only the baker's recorded full payment opens the order. Check long instructions, scrolling and home-bar clearance.
- **Out of scope:** payment integrations, payment/deadline/cancellation rules, admin changes, new packages/services and Google data.

### PAY-WORKFLOW-01 Payment before fulfillment - done locally
- **Goal:** immediate Pay now for known positive totals; unpaid work remains Requests and only verified full payment qualifies for Open, production or fulfillment.
- **Spec files:** Sections 4, 6, 8, 9 and 10; D-184; owner-approved replacements for K1/K2/K14 and tightening K11.
- **Skills:** shared-logic-tdd, apps-script-endpoint, sheet-schema-change, storefront-and-invoice, mantine-ui, admin-screen, print-report, security-review, onboarding-docs, release-and-report.
- **Files:** shared payment/deadline/report/email rules and contracts; order/payment/reminder/settings/script handlers; customer/admin/print views; regression tests, schema, versions and related docs.
- **Acceptance met:** immediate full-balance instructions without Pay Later; ledger-backed full verification; partial/false claims stay Requests; guarded repricing/removal/status changes; saved 3-day default deadlines preserved until explicitly edited; inclusive shop-time cutoff including drops; one reminder with success-only stamps/retries; persistent overdue warning and deduplicated owner alert; manual cancellation only, stock released once. Unpriced/zero work unresolved. Paid-only production/calendar/routes/completion. Farmstand, legacy history and private links preserved.
- **Rollout:** script/minimum 0.84.0, schema 16; coordinate site/script while paused, run additive setup, review legacy deadlines. Old customized Sheet reports are preserved and must be explicitly refreshed by the owner; use Print Center meanwhile.
- **Verification:** full `npm run verify` passed: 175 test files, 2,179 tests, typecheck, lint (one unrelated existing warning), color/package checks, script/site builds and all unchanged bundle budgets. Project security checklist completed in the session report. No browser/device/live-account operation, new dependency/service, commit, push or deployment.
- **Human check:** use the Setup update guide; inspect real payment-app handoffs, saved dates, partial/full verification, overdue/cancel stock, customer/owner emails and paid-only reports on desktop and iPhone Safari/Home Screen in light/dark and larger text. Check the new Sheet formulas in Google Sheets before production use.

### SF-FONT-01 Shadows Into Light Two for storefront eyebrows ✅ Done
- **Goal:** replace Parisienne with Shadows Into Light Two on storefront eyebrows, including the shop hero and section labels.
- **Spec files:** Section 10.1; D-150, D-183.
- **Skills:** mantine-ui, storefront-and-invoice, frontend-design, release-and-report.
- **Files:** `src/theme/fonts.css`, `src/storefront/Storefront.module.css`, `decor.test.tsx`, `public/fonts/shadows-into-light-two/`, package manifests, decisions and this card.
- **Acceptance:** all existing storefront eyebrow labels use the new font; headings/body text, font sizes, colors and layout remain unchanged. Serve the Latin regular-400 WOFF2 and license locally, keep swap/offline loading and remove the unused Parisienne dependency without adding a package.
- **Verification:** the font regression failed before the change and passed after it; `npm run verify` passed (174 files, 2,151 tests). Built CSS references only the local font; the production font/license and service-worker precache entry were confirmed.
- **Human check:** after publishing, check the shop hero and each section eyebrow on desktop and iPhone Safari/Home Screen, in light/dark mode and with larger text. Check long labels wrap and remain readable. No browser/device testing was run.

### EM-03 Resize and position the email heading logo
- **Goal:** let the baker resize the heading logo and align it Left or Center without changing the footer.
- **Spec files:** Section 10.4; D-176, D-181.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, sheet-schema-change, security-review, onboarding-docs, release-and-report.
- **Done locally:** Logo height (pixels), 32 to 192 (default 96), and Left / Center (default Left) appear when a heading logo is selected. Customer emails, owner alerts and previews use the saved choices; proportions, shop-name alt text and text fallback remain. Script 0.83.0; saving adds the private settings without setup.
- **Files:** shared email builder/tests, Emails screen/tests, Settings validation, schema defaults, script version, changelog, Setup, spec and decisions.
- **Acceptance:** resize and center/left the heading logo in both header styles; persist and reload choices; reject invalid saves; keep text/body/footer unchanged and logo within the email width.
- **Checks:** tests written first; all 75 focused email tests and full `npm run verify` pass (174 files, 2,153 tests), including builds and bundle budgets. No commit, push, deployment, browser test or live account changes.
- **Follow-up discussion:** the owner wants invoice pages to share logo position and asked for clearer shared branding controls. That broader choice is not implemented by this email-only card.
- **Human check:** after publishing the site and updating the existing deployment to 0.83.0, try a square and wide logo at small/large heights and both positions. Check customer/owner previews and a test email on iPhone Mail in light/dark mode with images loaded/blocked.

### SF-FILTER-01 Shared Menu and Farmstand search and filters ✅ Done
- **Goal:** customers can find goods by name/flavor and choose relevant categories/tags without chip-button rows.
- **Spec files:** Sections 10.1, 11 and 14; D-180.
- **Skills:** mantine-ui, storefront-and-invoice, frontend-design, ui-ux-pro-max, ios-pwa-check, release-and-report.
- **Files:** `src/components/GoodsSearchFilters*`, `GoodsFilterPickers.tsx`, `src/storefront/menu*`, `useGoodsFilter.ts`, `Storefront.tsx`, `Farmstand.tsx`, storefront CSS/tests and related docs.
- **Done:** Menu first, then Farmstand; search names/descriptions, never ingredient arrays. Separate multi-selects match any selected category AND any selected tag. Choices use each section's visible goods, including sold-out/coming-soon goods; an open drop scopes Menu's choices. Desktop uses an inline row, phones one filter-icon popover. Counts, clear actions, empty results, independent URL state and good-panel navigation remain; Farmstand retains its flat, view-only cards and original notes.
- **Load size:** option menus load only on picker interaction; search works without them. The storefront remains below its unchanged 260 KB first-load limit.
- **Verification:** helper, shared-control and storefront regressions, full `npm run verify`, and the mechanical UI check. No browser/device testing was run.
- **Human check:** on desktop and a 390 px iPhone in Safari/Home Screen, light/dark and larger text: test the row/popover, long selections, clear actions, empty results, open-drop options and returning from either section's good details.
- **Dependencies:** BK-08, SF-R01 and FS-04 (done).

### SF-FILTER-03 Plain category picker - done locally
- **Goal:** one simple category list beside search in Menu and Farmstand, on every screen size.
- **Spec files:** Sections 10.1 and 14; D-182 update.
- **Skills:** mantine-ui, storefront-and-invoice, ios-pwa-check, ui-ux-pro-max, release-and-report.
- **Done locally:** use Mantine NativeSelect with All categories and category names only. Remove the lazy picker module, phone popover/filter button and selection-count state. Search, visible-goods choices, uncategorized goods, clear actions and independent section links are unchanged.
- **Verification:** native single-choice regressions in light/dark and phone/desktop settings; existing Menu/Farmstand navigation and filtering tests. Full `npm run verify` passed; results are recorded in the session report.
- **Human check:** on desktop and iPhone Safari/Home Screen, light/dark and larger text: open the native category list, change categories, select All categories and return from a good. No browser/device testing was run.

### SF-FILTER-02 One category and tag search ✅ Done
- **Goal:** customers pick one category at a time and find goods by tag through search.
- **Spec files:** Sections 10.1 and 11; D-182.
- **Skills:** mantine-ui, storefront-and-invoice, release-and-report.
- **Done:** Menu and Farmstand show one clearable **Category** picker; the tags picker is gone. Search matches names, descriptions and tag names (never ingredients); its hint reads "Name, flavor or tag". Page links keep one category per section.
- **Verification:** filter logic, shared-control and storefront tests; full `npm run verify`. No browser/device testing was run.
- **Human check:** on desktop and a 390 px iPhone, light and dark: pick a category, switch to another, clear it, and search a tag name such as "vegan" in Menu and Farmstand.

### PAY-FULL-01 Confirm payment received on pay-in-full orders
- **Goal:** orders that must be paid in full don't offer "Record deposit".
- **Spec files:** Section 4 (status model); Section 10.2.
- **Skills:** mantine-ui, admin-screen, release-and-report.
- **Done:** when the deposit covers the total, the order's main button is **Confirm payment received** (full balance), and **Mark as paid** is left out of More. Site only.

### PAY-CASH-01 Cash as a way to pay on the order page
- **Goal:** customers see every way to pay, including cash, on their order page.
- **Spec files:** Section 10.2; D-179.
- **Skills:** apps-script-endpoint, sheet-schema-change, mantine-ui, security-review, release-and-report.
- **Done:** `cash_note` Setting and **Cash** box in Payment methods; `invoice.get` sends `cashNote` when payment is due; the Pay section shows it and hides "will let you know how to pay" when cash is the only way. Script 0.82.0.

### INV-HEADER-01 Storefront header on the order page
- **Goal:** the order page shows the same header logo and shop-name setting as the storefront.
- **Spec files:** Section 10.2; D-179.
- **Skills:** mantine-ui, storefront-and-invoice, release-and-report.
- **Done:** shared `ShopBrand` component and `shopHeader()`; storefront and order page both use them; tests in light and dark mode.

### REQ-EMAIL-02 Cap request-received emails per address
- **Goal:** stop the public form being used to flood one inbox, while real customers still get their confirmation.
- **Spec files:** Section 10.4; D-177, D-178.
- **Skills:** apps-script-endpoint, security-review, release-and-report.
- **Done:** `order.submit` skips the request-received email after 4 storefront requests from one address in 24 hours (logged; order and owner alert unaffected). Test orders don't count. Baker-sent emails are never capped. Script 0.81.0.

### REQ-EMAIL-01 "Order request received" email for every request
- **Goal:** every storefront request and drop order, real or test, emails the customer that it arrived, so the baker can test it with the test link.
- **Spec files:** Section 10.4; D-174, D-175, D-177.
- **Skills:** apps-script-endpoint, security-review, release-and-report.
- **Done:** `requestReceivedEmail` in `src/logic/email.ts`; sent from `order.submit` after the owner alert; tests for real, test, drop and phone-only requests. Script 0.80.0.

### EM-02 Optional logo in email headings
- **Goal:** let the baker choose an existing Brand logo instead of the shop-name heading, with the shop name as alt text.
- **Spec files:** Section 10.4; D-112, D-176.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, sheet-schema-change, drive-and-docs-assets, security-review, onboarding-docs, release-and-report.
- **Implemented locally:** **Settings > Messaging > Emails > Email heading** offers Shop name, Main logo, Header logo and Second header logo. Missing uploads are unavailable. A removed or invalid chosen logo falls back to the shop name. Customer emails, owner alerts and the light/dark preview use the same builder; the footer and storefront choices are untouched.
- **Files:** shared email builder/tests, Emails screen/tests, Settings validation, private setting default, Notify tests, script version and related docs.
- **Acceptance:** existing shops keep text headings; all three uploaded logos can replace the heading; alt text is the escaped shop name; saved choice is used in actual email; subjects/plain text/footer remain intact; invalid choices and unauthenticated saves are refused.
- **Checks:** tests written first; all 51 focused email tests and full `npm run verify` pass (173 files, 2,103 tests), including script/site builds and bundle budgets. No live email, browser test, commit, push, deployment or Google data changes.
- **Human check:** publish the site, update the existing deployment to script 0.79.0, then choose a logo and send a test email. Check a wide and square logo, customer/owner previews, iPhone Mail in light/dark mode, and blocked images. No required setup or new permissions.

### ORDER-REVIEW-01 Require review for new drop orders; clarify email links
- **Goal (owner):** every submitted order starts in Requests and requires admin approval before Open; email links say **View the order** rather than imply approval.
- **Owner approval:** explicitly confirmed replacing the protected drop exception: "Drops still need a manual review by the admin just like any other order." K1, K2 and K14 updated; D-175 supersedes auto-approval only.
- **Implemented locally:** script 0.78.2 saves all storefront submissions as Request with no invoice timestamps, including test drops. The existing admin **Send invoice** moves them to Open and enables payment. Drop cart/checkout/admin copy explains review; owner emails say **View the order** and no longer claim the invoice is ready.
- **Files:** `apps-script/src/OrderSubmit.ts`, `Alerts.ts`, related endpoint tests, storefront checkout/cart and tests, Drops explanatory copy and tests, script version, protected rules, spec, glossary, changelog and Setup.
- **Acceptance:** real/test drops start in Requests, not Open, preserving pickup, stock and full-amount pricing. Customers cannot pay or mark payment sent before the admin sends the invoice; first-view alerts wait too. After approval, the existing private link shows the full amount due. No existing records or unrelated cancellation/email policy changes.
- **Checks:** tests written first; review/status, withheld payment, alert and checkout assertions failed before the fix. All 159 focused endpoint/UI tests and full `npm run verify` pass (173 files, 2,088 tests); all builds and budgets pass. No commit, push, deployment, browser testing or live data changes by this session.
- **Human check:** after publishing the site and updating the existing script deployment, place a fresh real/test drop order; check Requests and **View your order** without Pay buttons; choose **Send invoice**, then check Open and full payment instructions. Check owner/customer emails on iPhone Safari and Home Screen in light/dark mode. Old orders keep their status.

### ORDER-LINK-01 Confirmation buttons open the customer order page
- **Goal:** **Pay for your order** and **View your order** open the saved order instead of the site's not-found screen.
- **Spec files:** Section 10.2; D-136.
- **Skills:** storefront-and-invoice, mantine-ui, security-review, release-and-report.
- **Files:** `src/storefront/RequestScreen.tsx`, its existing tests, `CHANGELOG.md`, this card.
- **Change:** use the existing `/#/i/CODE` route for both confirmation links. The former `/i/CODE` path has no matching route. Preserve the private token in the URL fragment; no new route, script, email or status behavior.
- **Acceptance:** regular requests and drop confirmations link to the supported private order address; regular-request coverage includes light/dark mode and a custom accent. The corrected expectations failed in four cases before the fix; all 45 targeted checkout/routing/order tests and `npm run verify` now pass (173 test files, 2,085 tests).
- **Human check (updated by ORDER-REVIEW-01):** after the site and script updates are published, submit a fresh drop order and open **View your order**. It belongs in Requests until the baker sends its invoice. Verify the customer page and links in Safari/Home Screen; no live order or browser test was run by this session.

### TEST-02 Show the test code in the address ✅ Done
- **Goal:** the test code stays in the address bar, so it's clear the page is a test page.
- **Done:** opening the test link no longer removes the code; storefront and request pages put it back if a link dropped it. **Leave test mode** removes it. D-174 update. No script change.
- **Verification:** `TestModeNotice.test.tsx`, `storefrontApi.test.tsx`; full `npm run verify`.
- **Human check:** on iPhone, open the test link, open a good, go to the request form and back: `test=` stays in the address. Tap **Leave test mode**: it goes away.

### TEST-01 Test mode: try drops and orders before customers can ✅ Done
- **Goal:** the baker can open a secret test link on any phone, see test drops and place real test orders (invoices, order pages and emails all work) without customers seeing anything.
- **Spec files:** Sections 4, 5, 6, 10 and 12; D-174.
- **Skills:** sheet-schema-change, shared-logic-tdd, apps-script-endpoint, storefront-and-invoice, mantine-ui, admin-screen, security-review, release-and-report.
- **Done:** new `is_test` columns in Drops and Orders and a private `test_link_code` setting (schema 15, script 0.78.0). A **Test drop** switch on each drop; a **Test link** card on the Drops screen (copy, or make a new one so the old one stops working). The link `#/?test=CODE` turns on test mode for that browser tab: test drops are open, requests work even while turned off or paused, and abuse limits are skipped. Test orders are tagged **Test order**, kept out of stock, reports, prints, schedule counts, the calendar and reminders, and every customer email starts with a test note. **Delete test orders** on the Orders list removes them with their items and payments.
- **Verification:** `npm run verify` passed (173 files, 2,085 tests). New tests: `apps-script/src/TestMode.test.ts`, `drops.test.ts`, `email.test.ts`, `storefrontApi.test.tsx`, `TestModeNotice.test.tsx`, `Drops.test.tsx`, `OrdersScreen.test.tsx`, `OrderDetailScreen.test.tsx`.
- **Known limit:** a test order still adds or updates the customer on the Customers tab.
- **Human check:** paste script 0.78.0, run `setup`, redeploy; then on iPhone (light and dark) make a test drop, open the test link, place a test order, send its invoice, record a payment and check the emails say Test order; turn the drop's Test switch off to go live; delete the test orders.

### SF-TOAST-01 Keep order confirmations above the cart bar ✅ Done
- **Goal:** the "Added … to your order" toast never covers the storefront's bottom cart actions.
- **Spec files:** Sections 10.1 (request bar), 11 (safe areas) and 14.1 (toast placement).
- **Skills:** mantine-ui, storefront-and-invoice, ios-pwa-check, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `src/storefront/RequestBar.tsx`, `src/theme/components.module.css`, `src/storefront/Storefront.test.tsx`.
- **Acceptance:** keep the confirmation; bottom toasts clear the full measured cart bar with the existing spacing, including safe-area padding, wrapped content and stacked order rows. Clear the offset when the cart empties or the storefront unmounts; preserve admin toast placement.
- **Verification:** `npm run verify` passed (171 files, 2,054 tests). Regression tests cover changing bar heights including padding and borders, cleanup when leaving, and clearing the offset after canceling, in light and dark with a non-default accent.
- **Assumption:** keep the confirmation rather than remove it, as requested by the owner's preferred placement.
- **Human check:** on desktop and iPhone Safari/Home Screen, add an item and confirm the toast sits above View order/Place order. Repeat in light and dark, with larger text and both a cart and a drop order. No browser/device testing was run by the agent.

### UPDATE-02 Cover the app while a new version downloads ✅ Done
- **Goal:** reopening the app or an old tab never reloads under the baker's hands while she is editing.
- **Spec files:** D-055, D-057, D-136, D-172.
- **Skills:** ios-pwa-check, mantine-ui, release-and-report.
- **Files:** `src/pwa/UpdatePrompt.tsx`, `src/pwa/updateCheck.ts`, `src/App.tsx`, tests.
- **Acceptance:** a found update shows the full-screen loader until the reload; no update means no loader; a failed or slow (15 s) download lifts it; typing is never covered; moving to another page loads a waiting update.
- **Human check:** after the next deploy, leave the Home Screen app in the background, then open it: you should see "Getting the newest version…" for a moment, then the app reloads before you can edit. Open it again with no new deploy: no loader. Check in light and dark mode.

### GOODS-SAVE-02 New goods stay open after saving; admin pages start at the top ✅ Done
- **Goal:** add a photo right after saving a new good, never save a duplicate, and open every admin page at the top (tab scrolling corrected by SCROLL-TABS-01).
- **Spec files:** D-134, D-171.
- **Skills:** admin-screen, mantine-ui, release-and-report.
- **Files:** `src/admin/goods/GoodEditorScreen.tsx`, `src/admin/shell/useScrollToTop.ts` (new), `src/admin/shell/AdminShell.tsx`, tests.
- **Acceptance:** saving a new good opens **Edit NAME** with **Add photo**; a second Save changes the same good; moving to another admin page or record starts at the top; tabs keep their place (SCROLL-TABS-01); Back keeps its place.
- **Human check:** on your phone, add a good, save, add a photo, change something and save again: check only one good is in the list. Scroll down Orders, tap Goods, and check it opens at the top.

### BRAND-DETAILS-01 Business details in the storefront footer ✅ Done
- **Goal:** the baker can show a cottage food license number, LLC name or other required notice at the bottom of the storefront.
- **Spec files:** plan Section 4 (Settings), D-110, D-170.
- **Skills:** sheet-schema-change, mantine-ui, storefront-and-invoice, security-review, release-and-report.
- **Files:** `src/logic/schema.ts`, `src/logic/storefrontContracts.ts`, `apps-script/src/Settings.ts`, `apps-script/src/Storefront.ts`, `apps-script/src/Main.ts` (0.77.0), `src/admin/settings/BrandScreen.tsx`, `src/storefront/Storefront.tsx`, tests.
- **Acceptance:** Brand has a **License and business details** box (500 characters) saved with Save brand; the storefront footer shows it line by line above the © line, and nothing when blank; the script checks the length.
- **Human check:** update the shop script, add your license number under **Settings > Brand > Business details**, save, and check the storefront footer in light and dark mode on your phone.

### FB-05 Admin reads run on the device ✅ Done
- **Goal:** admin screens load from Firestore in a fraction of a second instead of waiting 2 to 4 seconds for the shop script.
- **Spec files:** plan Section 3.4, D-166, D-167, D-168, D-169.
- **Skills:** shared-logic-tdd, apps-script-endpoint, security-review, release-and-report.
- **Files:** `src/admin/local/` (new: `localGate.ts`, `deviceReads.ts`, `localReads.ts`, `snapshot.ts`, `scriptOnly.ts`, `themeStandIn.ts`, tests), `src/admin/auth/authApi.ts`, `src/admin/auth/session.ts`, `src/admin/auth/sha256.ts` (new), `src/admin/auth/firebaseDevice.ts`, `src/api/client.ts` (`firebaseRenew`, `firestoreGet`), `src/logic/colorInput.ts` (new), `src/logic/theme.ts`, `src/logic/schema.ts`, `apps-script/src/FirestoreTabs.ts`, `vite.config.ts`, `tools/check-colors.ts`, `AGENTS.md`.
- **Acceptance:** on a listed device, the 15 admin reads in D-169 come from Firestore and match the script's answers (tested); saves and everything else still use the script; any Firebase problem quietly falls back to the script; the device code loads only on a listed device and doesn't load Chromagentic. No script update.
- **Human check:** after the deploy, open the admin on a signed-in device: Orders, Goods and Schedule should appear almost at once. Save an order, reload, and check the change shows. Turn on Airplane Mode and check the admin still opens with the last data. Edits made straight in the Sheet appear after the nightly copy (2 am).

### FB-04 Firebase sign-in for admin devices ✅ Done
- **Goal:** Firestore knows which browsers are the owner's, so FB-05 can read the shop's data on the device.
- **Spec files:** plan Section 3.4, `docs/spec/05-sign-in-one-shop-model.md`, D-165, D-168.
- **Skills:** apps-script-endpoint, security-review, onboarding-docs, release-and-report.
- **Files:** `apps-script/src/Devices.ts` (new), `apps-script/src/FirestoreRules.ts` (new), their tests, `apps-script/src/Main.ts` (`auth.device`, logout), `apps-script/src/Env.ts` and `testEnv.ts` (`firestore` seam), `apps-script/src/Google.ts`, `apps-script/appsscript.json` (`firebase` permission), `src/admin/auth/firebaseDevice.ts` (new), `src/admin/auth/session.ts`, `src/api/client.ts` (`firebaseSignUp`), `src/config.ts`, `src/logic/contracts.ts`, `src/logic/actionKinds.ts`, `.github/workflows/deploy.yml`, `docs/SETUP.md`, `CHANGELOG.md`, `AGENTS.md`.
- **Acceptance:** `auth.device` needs a session, checks the ID and keeps one device per live session; signing out and the nightly job remove ended ones; the browser signs in to Firebase once per device and asks the shop once per sign-in, and forgets it on sign-out; `setup` and `authorize` install the rules only when they changed. Changed from the plan: anonymous device sign-in instead of the Google trade (D-168, owner to review).
- **Human check:** turn on Anonymous sign-in, add the `FIREBASE_API_KEY` GitHub variable, update to script 0.76.0 and run `authorize` (log says the rules were installed), deploy a new version, open the admin on each device, and confirm `devices/main` lists them in Firestore. In Firebase **Rules**, check the new rules are live. Then sign out on one device and confirm its line disappears. Check the storefront still loads fast.

### FB-03 Firestore copy of the tabs ✅ Done
- **Goal:** the script keeps Firestore's tabs the same as the Sheet's, so FB-05 can read them.
- **Spec files:** D-166, D-167.
- **Skills:** apps-script-endpoint, security-review, onboarding-docs, release-and-report.
- **Files:** `apps-script/src/Mirror.ts` (new), `apps-script/src/Mirror.test.ts` (new), `apps-script/src/FirestoreTabs.ts` (`copyTabToFirestore`), `apps-script/src/Google.ts`, `src/logic/publishedMenu.ts` (`SHOP_DATA_PATH`), `tools/build-script.ts`, `docs/SETUP.md`, `CHANGELOG.md`.
- **Acceptance:** after any save, daily job or recipe import, the tabs it changed are copied to `shops/main` under the script lock; unchanged tabs write nothing; leftover pages are removed; change numbers keep rising; a failed copy never fails the save and is retried within 10 minutes; `copyToFirestore` copies every tab, nightly and from the editor, and reports whether each reads back the same. Sessions and Log are never copied.
- **Human check:** update to script 0.75.0 using **Updating the script later**: run `setup`, run `copyToFirestore`, and check the log ends with "every tab reads back the same". Then save something in the admin, run `showProblems`, and confirm no Firestore copy problem appears.

### FB-02 Shop tabs in Firestore ✅ Done
- **Goal:** a Firestore version of the shop's tabs that works exactly like the Sheet one.
- **Spec files:** D-165, D-166.
- **Skills:** apps-script-endpoint, release-and-report.
- **Files:** `apps-script/src/FirestoreTabs.ts`, `apps-script/src/FirestoreRest.ts` (new), `apps-script/src/testEnv.ts` (`memoryDocStore`), `apps-script/src/FirestoreTabs.test.ts`.
- **Acceptance:** the same tab tests pass on the Sheet stand-in and on Firestore; rows split into pages by count and size; a cell change rewrites one page; every save raises the tab's change number; a save that loses the race tries again and keeps both changes; Firestore's REST answers map to saved, conflict or a plain error. Not used by the app yet (FB-03).
- **Human check:** none; FB-03 adds an editor check against the real database.

### FB-01 Firebase checks ✅ Done
- **Goal:** prove the five unknowns before Phase B.
- **Spec files:** D-165.
- **Acceptance:** Google sign-in trade, device sign-in, handler size, rules install from the script and two-writer saves all checked on the owner's accounts (D-165). No app code changed.
- **Human check:** device sign-in on an iPhone Home Screen app, in FB-04.

### FB-00 Switch on the published copy ✅ Done
- **Goal:** the live storefront reads the Firestore menu copy.
- **Spec files:** D-149, D-164.
- **Files:** `vite.config.ts` (tests blank `VITE_FIREBASE_PROJECT_ID`, which CI now sets), `docs/SETUP.md` (current Firebase console names).
- **Acceptance:** the `FIREBASE_PROJECT_ID` GitHub variable is `bakedesk-374e2`; the deploy passes; the live bundle carries the project ID; the copy answers in about 0.2 to 0.4 s.
- **Human check:** same as FB-00b.

### FB-00b Storefront follows the published menu copy ✅ Done
- **Goal:** customers see the baker's saves in a second or two instead of 6 to 36 seconds.
- **Spec files:** Section 10.1; D-114, D-149, D-164.
- **Skills:** storefront-and-invoice, shared-logic-tdd, security-review, ios-pwa-check, release-and-report.
- **Files:** `src/api/publishedMenuLive.ts` (new), `src/storefront/storefrontApi.ts`, `src/logic/publishedMenu.ts`, `eslint.config.js`, `package.json`; tests and docs.
- **Acceptance:** with a Firebase project ID, the storefront listens to `storefront/current` and shows each newer copy; if listening fails it reads the copy every 10 seconds; the shop script is asked every 5 minutes as a safety net; the newest of script answer, device copy and published copy is shown and saved on the device; **Submit order** still waits for the script; the first download is unchanged. Without a project ID nothing changes.
- **Human check:** after FB-00, open the storefront on iPhone (Safari and the Home Screen app) and on a computer, in light and dark. Rename a good in the admin: the storefront should show the new name within a few seconds, without a reload.
- **Depends on:** STORE-FAST-01.

### SF-GALLERY-03 Gallery heading and photo captions ✅ Done
- **Goal:** use **Life at Annathan Farms** as the eyebrow, **Gallery** as the heading, and smaller sans-serif captions over photos.
- **Spec files:** Section 10.1; D-163.
- **Skills:** storefront-and-invoice, mantine-ui, frontend-design, theming-and-color, ios-pwa-check, release-and-report.
- **Files:** `Storefront.tsx`, `Storefront.module.css`, storefront tests, theme variables and theme tests.
- **Acceptance:** 80%-opaque white captions sit at the bottom of each photo, with the black fade confined to the caption container. The owner-approved stronger opacity is 65%, meeting 4.5:1 contrast over white pixels. Colors stay neutral in both modes and with other accents; captions wrap without a fixed height.
- **Verification:** `npm run verify` passed: 160 test files, 1,929 tests and all three bundle budgets. The contrast test uses the actual CSS opacity values and generated neutral colors.
- **Human check:** on iPhone in Safari and the Home Screen app, and on desktop, in light and dark, check captions on bright photos and long captions with larger text enabled. Confirm the rest of each photo is not darkened.
- **Depends on:** SF-GALLERY-02.

### SF-GALLERY-02 Standalone Gallery uploads ✅ Done
- **Goal:** allow Gallery photos of the farm or farmstand without selecting a good.
- **Spec files:** Sections 4 and 8; D-162.
- **Skills:** mantine-ui, admin-screen, apps-script-endpoint, drive-and-docs-assets, sheet-schema-change, security-review, onboarding-docs, release-and-report.
- **Files:** Gallery contracts and tests, Gallery handlers and tests, GallerySection and tests, schema, setup migration test, script version and owner update instructions.
- **Acceptance:** standalone uploads require a photo and caption, work with no goods, appear on the storefront and survive goods being archived. Existing good photos, 3–6-photo limits and reorder/remove controls stay intact. The caption column is added safely without changing existing cells.
- **Verification:** `npm run verify` passed: 160 test files, 1,926 tests; all three first-load bundle budgets passed.
- **Human check:** update to script 0.74.0, run `setup`, and deploy a new version using **Updating the script later** in the setup guide. On iPhone and desktop in light and dark, add a farm photo with a caption, confirm it on the storefront alongside good photos, then reorder and remove it.
- **Depends on:** SF-R03.

### BANNER-04 Quieter Farmstand banner when closed ✅ Done
- **Goal:** make the closed banner less attention-grabbing without changing the open banner.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.module.css`, `Storefront.test.tsx`, `decor.test.tsx`.
- **Acceptance:** closed uses the existing UI chrome background and standard text/icon color; open keeps the accent background and its existing foreground. Both follow light and dark mode, keep the icon and message centered together, and still jump to Farmstand.
- **Human check:** on iPhone and desktop in light and dark, compare open and closed: closed matches the quiet UI chrome, open retains its current colors, and both remain readable.
- **Depends on:** BANNER-03.

### FS-06 Responsive Farmstand header photo ✅ Done
- **Goal:** grow the round Farmstand header photo on desktop while keeping its original phone size.
- **Spec files:** Section 10.1; D-155.
- **Skills:** storefront-and-invoice, mantine-ui, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `src/storefront/Storefront.module.css`, `decor.test.tsx`.
- **Acceptance:** both dimensions use `clamp(5rem, 15vw, 10rem)`: 5rem on phones, smooth growth on wider screens, and 9-10rem on desktop. The circular crop and left-aligned heading stay unchanged.
- **Verification:** responsive sizing regression added; `npm run verify` passed.
- **Human check:** on phone, tablet and desktop in light and dark, resize the page and confirm the photo grows smoothly, stays round and does not crowd the heading.
- **Depends on:** FS-05.

### BANNER-03 Center the Farmstand banner text ✅ Done
- **Goal:** center the icon and open or closed status message together in the top storefront banner.
- **Files:** `src/storefront/Storefront.module.css`, `decor.test.tsx`.
- **Acceptance:** the icon sits immediately beside the text, with the pair centered as one unit; long text still wraps. Tapping still jumps to Farmstand; controls are unchanged.
- **Human check:** on iPhone and desktop in light and dark, confirm the icon and text are centered together, including with larger text.
- **Depends on:** BANNER-02.

### FS-05 Consistent Farmstand heading alignment ✅ Done
- **Goal:** align the Farmstand heading with the other storefront section headings.
- **Spec files:** Section 10.1; D-155.
- **Skills:** storefront-and-invoice, mantine-ui, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.module.css`, `Storefront.test.tsx`, `decor.test.tsx`.
- **Acceptance:** the Farmstand heading and "First come, first served" label start at the section's left edge, with the small round photo beside them on the right. The heading row can shrink and wrap on phones; the section's content and behavior are unchanged.
- **Verification:** heading regressions pass in light and dark; `npm run verify` passed.
- **Human check:** on iPhone and desktop in light and dark, compare Farmstand with Menu and About; confirm the heading starts at the same left edge and the photo stays beside it, including with larger text.
- **Depends on:** FS-03.

### FS-04 View-only Farmstand good details ✅ Done
- **Goal:** customers can open each Farmstand good without ordering or messaging about it from that panel.
- **Files:** `src/storefront/Farmstand.tsx`, `GoodCard.tsx`, `GoodSheet.tsx`, `Storefront.tsx`, `Storefront.test.tsx`.
- **Acceptance:** each card opens the existing details panel; its footer says **Available in person only**, with no purchase or message button, quantity input or order note. Farmstand-only goods and direct links work. The same good opened from Menu or a drop keeps its existing behavior.
- **Human check:** on iPhone in light and dark, open a Farmstand good, read its details and close the panel; confirm no ordering controls appear.
- **Depends on:** FS-03.

### BUDGET-02 Storefront and invoice size limits raised ✅ Done
- **Goal:** the site deploys again after the farmstand work.
- **Files:** `tools/check-budget.ts`, D-161.
- **Acceptance:** storefront limit 260 KB and invoice limit 230 KB; `npm run verify` passes.

### VIS-01 Visible sections ✅ Done
- **Goal:** the baker shows or hides each storefront section from one list, or from the section's own page.
- **Spec files:** D-158; Sections 8 and 14.
- **Skills:** mantine-ui, admin-screen, storefront-and-invoice, sheet-schema-change, release-and-report.
- **Files:** `src/admin/settings/SectionSwitch.tsx` (new), `StorefrontContentScreen.tsx`, `GallerySection.tsx`, `BrandScreen.tsx`, `src/admin/goods/GoodsScreen.tsx`, `src/admin/drops/DropsScreen.tsx`, `src/admin/reviews/ReviewsScreen.tsx`, `src/storefront/Storefront.tsx`; their tests.
- **Acceptance:** **Settings > Storefront content > Visible sections** has ten switches (Coming soon drop, Featured items, Menu, Farmstand, About, Reviews, Gallery, Policies, FAQ, Special request panel). Each matches a **Show on storefront** switch on that section's page, and flipping one flips the other. A hidden section drops its heading, jump link and floating icon. The hero and footer always show; an open drop's goods always show; older scripts show everything.
- **Human check:** on iPhone in light and dark, turn a few sections off and on from both places and check the storefront.
- **Depends on:** FS-01.

### BANNER-02 Farmstand banner and the Now taking orders badge ✅ Done
- **Goal:** the top strip only says whether the farmstand is open; an open drop shows a badge in its hero instead.
- **Spec files:** D-157; K4 in `docs/BAKER_MUST_KEEP.md` (owner approved).
- **Skills:** storefront-and-invoice, mantine-ui, theming-and-color, release-and-report.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.module.css`, `DropHero.tsx`, `src/admin/settings/StorefrontContentScreen.tsx`, `src/admin/drops/DropEditorScreen.tsx`; deleted `src/logic/banner.ts`; tests.
- **Acceptance:** the strip is about 8 px taller and says "Farmstand is currently open!" or "Farmstand is closed, come back soon!"; tapping it jumps to the Farmstand section. No custom banner fields remain. An open drop shows **Now taking orders**.
- **Human check:** on iPhone in light and dark, open and close the farmstand and check the strip; open a drop and check the badge.
- **Depends on:** FS-03.

### FS-NOTICE-01 Closed notice for weather or an event ✅ Done
- **Goal:** when the farmstand has to close for wind, rain or an event, the baker says why and customers see it on the storefront.
- **Spec files:** D-213, D-155, D-157.
- **Skills:** shared-logic-tdd, apps-script-endpoint, admin-screen, mantine-ui, storefront-and-invoice, security-review, release-and-report.
- **Files:** `src/logic/farmstandStatus.ts`, `farmstand.ts`, `storefrontContracts.ts`, `schema.ts`, `actionKinds.ts`; `apps-script/src/Farmstand.ts`, `Storefront.ts`, `Settings.ts`, `Main.ts`; `src/components/FarmstandNoticeIcon.tsx`; `src/admin/farmstand/NoticeSheet.tsx`, `FarmstandScreen.tsx`, `farmstandApi.ts`; `src/storefront/Storefront.tsx`, `Farmstand.tsx`; tests.
- **Acceptance:** **Close for weather or an event** on the Farmstand tab opens a sheet with a reason (Too windy, Rain, Storms, Snow or ice, Weather, An event, We’re away, Other with its own icon), an optional message (140 characters; needed for Other) and **Closed through** (today up to 60 days ahead). Saving closes the farmstand. The banner says "Farmstand closed today: too windy" and the Farmstand section shows the icon, "Closed today: Too windy" and the message. The notice ends by itself after its last day, or with **End notice** or Open. **Extend or change** picks a later day. Script 0.101.0, now the minimum.
- **Human check:** on iPhone in light and dark, set a Too windy notice, check the storefront banner and section, then end it.
- **Depends on:** FS-03, BANNER-02.

### FS-03 Farmstand on the storefront ✅ Done
- **Goal:** customers see what's at the farmstand, after the Menu, marked **Buy in person only**.
- **Spec files:** D-155.
- **Skills:** storefront-and-invoice, mantine-ui, frontend-design, release-and-report.
- **Files:** `src/storefront/Farmstand.tsx`, `Storefront.tsx`, `decor.tsx`, CSS; tests.
- **Acceptance:** the **Farmstand** section (eyebrow "First come, first served") lists items with photo, name, price, status and count, a small farmstand photo beside the heading, the location, and whether it's open (with its closing time). It has a jump link and the building-store floating icon. No item can be added to an order.
- **Human check:** on iPhone in light and dark, check the section's look, the small photo and long names.
- **Depends on:** FS-01.

### FS-02 Farmstand tab and top-bar switch ✅ Done
- **Goal:** the baker opens or closes the farmstand in one tap and edits what's there.
- **Spec files:** D-156.
- **Skills:** admin-screen, mantine-ui, ios-pwa-check, release-and-report.
- **Files:** `src/admin/farmstand/` (new), `src/admin/shell/`; tests.
- **Acceptance:** a **Farmstand** main tab with Open/Close, **Show on storefront**, **Usual closing time**, location, photo and items; the top-bar switch (pill on phones) saves at once.
- **Desktop label follow-up (2026-12-07):** only the header switch's label uses `min-height: fit-content`; its row stays at least 44 px tall. Phone controls and other labels are unchanged. Light/dark regression cases with a custom accent fail before the fix and pass after it; `npm run verify` passed (173 files, 2,089 tests). Check the desktop header in both color schemes; no browser test, commit or push was run for this follow-up.
- **Human check:** on iPhone in light and dark, check the six tabs fit at 390 px and the pill doesn't crowd the top bar.
- **Depends on:** FS-01.

### FS-01 Farmstand logic and shop script ✅ Done
- **Goal:** the shared rules and script actions for the farmstand.
- **Spec files:** D-155, D-159.
- **Skills:** shared-logic-tdd, apps-script-endpoint, sheet-schema-change, security-review, release-and-report.
- **Files:** `src/logic/farmstand.ts`, `farmstandStatus.ts`, `schema.ts`, `storefrontContracts.ts`; `apps-script/src/Farmstand.ts`, `Storefront.ts`, `Settings.ts`, `Main.ts`; tests. Script 0.73.0.
- **Acceptance:** opening sets **Open until** from the usual closing time in the shop's time zone; closing clears it; the farmstand counts as closed after that time; the script checks every saved status, count and good ID; the storefront reply carries the farmstand and the section switches.
- **Human check:** paste and deploy script 0.73.0 (see `docs/SETUP.md`).
- **Depends on:** none.

### UI-MOBILE-01 Save controls and toasts clear the iPhone navigation ✅ Done
- **Goal:** keep mobile admin Save buttons and bottom toasts fully above the navigation menu.
- **Spec files:** Sections 11 (iPhone safe areas) and 14 (toasts above the tab bar).
- **Skills:** mantine-ui, ios-pwa-check, frontend-design, ui-ux-pro-max, release-and-report.
- **Files:** `src/admin/shell/AdminShell.module.css`, `AdminShell.test.tsx`.
- **Acceptance:** the footer counts the bottom safe area once, matching its configured offset; Save controls and bottom toasts keep their existing gaps above navigation. Desktop side navigation stays unchanged. Login and automatic updates are untouched.
- **Verification:** `npm run verify` passed. A local browser fixture using the real shared components and styles reproduced overlap with a simulated 34 px inset; the correction cleared Save and toast placement in light and dark, with zero and nonzero insets. A 375 px larger-text check and desktop check passed.
- **Human check:** after publishing, check the installed iPhone app and Safari in light and dark, including larger text: Save and toast text are visible above the menu, Close works, the last form field remains reachable, and nothing touches the home bar.
- **Depends on:** none.

### SF-REVIEWS-01 Consistent Reviews heading ✅ Done
- **Goal:** match the storefront's simple headings and conversational eyebrows.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.test.tsx`.
- **Acceptance:** the eyebrow says **What people are saying** above the **Reviews** heading; review behavior and layout stay unchanged.
- **Human check:** when next checking the storefront on iPhone in light and dark, confirm those labels appear in that order.
- **Depends on:** SF-R10.

### SF-C2-04 Storefront bands always take turns ✅ Done
- **Goal:** neighboring storefront bands never share a background, whichever sections the baker hides.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.test.tsx`; D-154.
- **Acceptance:** after the hero, bands go shaded, plain, shaded… down to the footer, with hidden sections left out of the count.
- **Human check:** on iPhone in light and dark, hide Featured items or About and check every band, including the special request panel and the footer, differs from the one above it.
- **Depends on:** SF-C2-01.

### BRAND-02 The uploaded logo as the iPhone Home Screen icon ✅ Done
- **Superseded:** BRAND-03 / D-205 replaces the dynamic Home Screen icon with the static opaque PNG at the owner's request. The uploaded-logo tab icon remains.
- **Goal:** when the baker uploads a logo, it becomes the tab icon and the iPhone Home Screen icon. Before, the Home Screen icon came out blank.
- **Spec files:** D-153.
- **Skills:** ios-pwa-check, release-and-report.
- **Files:** `src/logic/drive.ts`, `src/components/useShopIcon.ts`; their tests; docs.
- **Acceptance:** the tab icon is the logo; the Home Screen icon is the logo centered on a solid square in the site's light background; if that can't be drawn, the built-in round Annathan Farms icon stays; with no logo, the built-in icons stay.
- **Human check:** on iPhone, delete the old Home Screen app, open the site in Safari, Share > Add to Home Screen, and check the icon shows the logo.
- **Depends on:** none.

### BRAND-03 Keep the static opaque iPhone Home Screen icon ✅ Done locally
- **Goal:** stop the uploaded-logo hook replacing `apple-touch-icon` with a JPEG data URI.
- **Spec files:** Section 11; D-205 supersedes the Home Screen portion of D-153.
- **Skills:** ios-pwa-check, release-and-report.
- **Files:** `src/components/useShopIcon.ts`, its tests, `index.html`, `tools/site-build.test.ts`; related docs.
- **Acceptance:** every built page links to the same opaque 180x180 PNG using the deployment base, before and after JavaScript; changing/removing an uploaded logo affects only the favicon. No runtime touch-icon canvas or data URI.
- **Evidence:** hook regressions, every generated page's production HTML and decoded PNG pixels; local rendered-page checks with JavaScript and a local logo fixture. No live shop data or deployment.
- **Human check:** after publishing, in iPhone Safari in light and dark mode, check the rendered link, then add a fresh Home Screen shortcut and confirm its opaque background. Existing saved shortcuts may keep their old icon.
- **Depends on:** none.

### ORDER-EMAIL-01 Manual order emails and the Enter key ✅ Done locally
- **Goal:** Enter never saves an admin page by surprise; a manual order emails the customer the same "Order received" email as the storefront; any customer email from the order editor is confirmed first.
- **Spec files:** Section 8; D-115, D-210.
- **Skills:** apps-script-endpoint, admin-screen, mantine-ui, security-review, release-and-report.
- **Files:** `src/components/EditPage.tsx`, `src/admin/orders/OrderEditorScreen.tsx`, `orderForm.ts`, `src/logic/orderContracts.ts`, `apps-script/src/OrderEditor.ts`, `Notify.ts`, `OrderSubmit.ts`; tests; `apps-script/src/Main.ts` (script 0.100.0), `src/config.ts`; `docs/SETUP.md`, `CHANGELOG.md`.
- **Acceptance:** Enter in a one-line field on any `EditPage` page does nothing; Enter in a multi-line box adds a line; Enter on a focused button presses it. A new order shows **Email the customer their order**, on by default, and sends the Order received email with the order link. Edits offer the updated invoice email even before the invoice is sent. When an email would go out, **Send the customer an email?** offers **Send email and save**, **Save without email** and **Cancel**; Cancel saves nothing. Edits with no change the customer sees skip the dialog and say no email was sent.
- **Release:** script 0.100.0; minimum 0.100.0. No setup run, migration, permission, package or service.
- **Human check:** paste and deploy the new script as a New version, refresh BakeDesk. On iPhone in light and dark mode: in a new order, tap Go/return in Name and Quantity (nothing saves) and in Notes (new line). Add an order for yourself with the email on, choose **Send email and save**, and check the email and its link. Edit it, add an item, check the dialog's three choices. In the Sheet's Log tab, look for "Emailed the updated invoice for order …".
- **Depends on:** none.

### GOODS-PICKER-01 Searchable goods picker with category and tag filters ✅ Done locally
- **Goal:** find and add goods quickly from hundreds, on phone and desktop, when filling the Farmstand, a Drop, an order, a box or the Gallery.
- **Spec files:** Section 14; D-039, D-076, D-211.
- **Skills:** mantine-ui, admin-screen, ios-pwa-check, release-and-report.
- **Files:** `src/admin/goods/GoodsPicker.tsx`, `GoodsPicker.module.css`, `pickerFilter.ts`; `FarmstandScreen.tsx`, `DropEditorScreen.tsx`, `OrderEditorScreen.tsx`, `BoxContentsTab.tsx`, `GallerySection.tsx`; tests and `tests/goodsPicker.ts`.
- **Acceptance:** **Choose goods** opens a bottom sheet on phones and a dialog on wider screens; search, a category chip and tag chips narrow the list together and show a count; **Clear filters** resets them; added goods show "Added" and can't be ticked again (except in orders); **Add N goods** adds the ticked goods in order and respects each screen's limit; the Gallery picks one good. Admin bundle stays within budget.
- **Release:** app only. No script, setup run, migration, permission, package or service.
- **Human check:** on iPhone in light and dark mode, open Farmstand › **Choose goods**: the sheet fills most of the screen, the keyboard doesn't hide the search box, chips scroll sideways, and **Add N goods** stays reachable. Repeat on a laptop: it's a centered dialog with photos. Try a Drop, a box's contents, a new order and Settings › Gallery.
- **Depends on:** none.

### ORDER-ONEOFF-01 One-off orders with any good, in or out of a drop ✅ Done locally
- **Goal:** the baker can add an order for any good at any time (for example Pretzels, which are Hidden and not in the open drop) with its own due date, in a drop or in no drop.
- **Spec files:** Section 8; D-190, D-209.
- **Skills:** apps-script-endpoint, admin-screen, mantine-ui, release-and-report.
- **Files:** `src/logic/orderContracts.ts`, `apps-script/src/OrderEditor.ts`, `src/admin/orders/orderForm.ts`, `OrderEditorScreen.tsx`; tests; `apps-script/src/Main.ts` (script 0.99.0), `src/config.ts`; `docs/SETUP.md`, `CHANGELOG.md`.
- **Acceptance:** the Drop list offers **No drop (one-off order)** on new and edited orders; a new order must choose a drop or No drop; No drop leaves the due date for the baker; **Add a good** lists Active and Hidden goods, for sale or not, but not Archived goods or add-ons, and marks the ones not on the menu; those save with no "not for sale" warning while other warnings keep **Save anyway**; an edit can move an order into another drop or out of one, and that save waits for the Sheet. Customer ordering is unchanged (K5).
- **Release:** script 0.99.0; minimum 0.99.0. No setup run, migration, permission, package or service.
- **Human check:** paste and deploy the new script as a New version, refresh BakeDesk. On iPhone in light and dark mode, add a No drop order with a Hidden good and a custom due date; check it under Orders › No drop. Edit a drop order, move it to No drop and back.
- **Depends on:** none.

### DROP-SALES-01 Total sales on each drop ✅ Done locally
- **Goal:** see how much money each drop has brought in, on its card in the Drops list and in its details.
- **Spec files:** Sections 4 and 8; D-208.
- **Skills:** apps-script-endpoint, admin-screen, mantine-ui, release-and-report.
- **Files:** `apps-script/src/Drops.ts`, `src/logic/dropContracts.ts`, `src/admin/drops/DropsScreen.tsx`, `DropScreen.tsx`; tests; `apps-script/src/Main.ts` (script 0.98.0); `docs/SETUP.md`, `CHANGELOG.md`.
- **Acceptance:** each card reads "Total sales $X"; the details show Total sales with "Based on recorded payments, less refunds"; the amount is payments minus refunds, keeps money from canceled orders, and counts test orders only on Test drops; nothing shows with an older script.
- **Release:** script 0.98.0; minimum stays 0.96.0. No setup run, migration, permission, package or service.
- **Human check:** paste and deploy the new script as a New version, refresh BakeDesk, and compare a drop's total with its payments in the Sheet. Check the cards and details on iPhone in light and dark mode.
- **Depends on:** none.

### BAKE-LIST-01 Clearer Bake List: just Qty, and boxes to pack ✅ Done locally
- **Goal:** the Bake List says plainly how many of each good to bake. Boxes are listed separately as boxes to fill, and their goods count in the bake rows.
- **Spec files:** Section 9.3; D-207.
- **Skills:** print-report, shared-logic-tdd, mantine-ui, release-and-report.
- **Files:** `src/logic/reports.ts`, `src/logic/printCenter.ts`, `src/admin/print/BakeListSheet.tsx`, `PrintScreen.tsx`, `src/admin/goods/GoodEditorScreen.tsx`; tests; `docs/BUILD_PLAN.md`.
- **Acceptance:** columns are Item, Qty and Orders; no Unit or Pieces column or switch; a box never appears as a bake row; each good inside a box adds to its Qty with an "Includes N for boxes" note; a Boxes to pack table at the bottom shows each box, how many and what goes in one; the CSV matches.
- **Human check:** on iPhone in light and dark mode, open a drop's Bake & print, pick Bake List and check Tuxedo cookies and the Tidings & Treasures box; print or save as PDF and check the Boxes to pack table.
- **Depends on:** BOX-01 (done).

### ANALYTICS-01 Google Analytics events on customer pages ✅ Done locally
- **Goal:** load the owner's Google Tag Manager on the storefront, checkout and invoice (never the admin) and send events for viewed goods, cart adds and removals, checkout steps, purchases, messages, payment links and social links.
- **Spec files:** D-206.
- **Skills:** storefront-and-invoice, mantine-ui, security-review, release-and-report.
- **Files:** `src/analytics.ts` (new), `src/storefront/cartAnalytics.ts` (new), `src/routes.tsx`, storefront, checkout, invoice and payment components, admin links to the storefront; tests; `AGENTS.md`, `docs/SETUP.md`, `docs/DECISIONS.md`.
- **Acceptance:** the tag loads once on customer pages and never on admin pages; links between them are full page loads; events carry no customer details; test orders aren't purchases.
- **Human check:** set up the GA4 tags in GTM (`docs/SETUP.md`), then use GTM Preview on iPhone Safari to view a good, add it, check out with a test link, and tap a Pay with button and a social link. Confirm Baker sign-in shows no GTM in Preview.
- **Depends on:** none.

### SF-C2-01 Warmer storefront: label fonts, section icons, separators ✅ Done
- **Goal:** give the storefront more character, from the farm-stand labels, without changing how existing parts lay out.
- **Spec files:** Section 10.1; D-144, D-145, D-150; the C2 mockup brief.
- **Skills:** storefront-and-invoice, mantine-ui, theming-and-color, frontend-design, ios-pwa-check, release-and-report.
- **Files:** `package.json`; `src/theme/fonts.css`, `design.css`, `shopTheme.ts`; `src/storefront/decor.tsx` (new), `Storefront.tsx`, `Storefront.module.css`, `StoreHero.tsx`, `DropHero.tsx`, `StoreHeader.tsx`, `GoodCard.tsx`; tests and docs.
- **Acceptance:** Fraunces names and headings; script eyebrows with no icons; one faint icon per shown section, zigzagging left and right whatever is hidden; one wheat separator per band (not hero or footer); the hero arc on the shop and drop heroes; all decoration hidden from screen readers; no sideways scroll.
- **Human check:** on iPhone in light and dark: no sideways scroll on the storefront; section icons about half off-screen; even space above and below each wheat; script labels readable with larger text; check offline and with an open drop.
- **Depends on:** none.

### SF-C2-02 Storefront polish after C2 ✅ Done
- **Goal:** owner's follow-up tweaks to the C2 look.
- **Files:** `src/storefront/Storefront.tsx`, `Storefront.module.css`, `GoodCard.tsx`; `Storefront.test.tsx`.
- **Acceptance:** wider separator gap (`clamp(3rem, 5vw, 14rem)`); Featured, Menu and drop goods show 1 per row on phones, 2 above 556 px, 3 above 840 px; good photos reach the card's top edge; each good card shows a View item button (the card stays one link); the special request panel crops its own chicken icon; the hero arc sits higher so its icons show (on phones the hero has no bottom padding, the words get 120 px below them and the arc is about 12% smaller).
- **Human check:** on iPhone in light and dark: one good per row; View item easy to see; chicken icon faint and cropped inside the colored panel; hero arc icons visible under the words.
- **Depends on:** SF-C2-01.

### SF-C2-03 Later start for the icon drift on phones ✅ Done
- **Goal:** on phones, the faint section icons show where they're drawn before they start scrolling slower than the page.
- **Files:** `src/storefront/decor.tsx`, `decor.test.tsx`.
- **Acceptance:** on screens 600 px wide or narrower, each icon (section icons and the hero arc) stays put until the bottom of the part you can see is on screen, then drifts at the usual quarter speed. The hero arc counts only the part its block doesn't crop. The hero icons drift at 8% of the scroll (`HERO_PARALLAX_RATE`), so they scroll almost as fast as the page; on phones they wait until their visible bottom is 60% of the way down the screen (`HERO_PHONE_START`). Wider screens still start when the section comes on screen. Reduced motion still turns the drift off.
- **Human check:** on iPhone, scroll slowly down the storefront and check that each section's icon comes into view near its section's top, not already sunk below it.
- **Depends on:** SF-C2-02.

### SF-HEADER-03 One color for an SVG header logo ✅ Done
- **Goal:** when the header logo is an SVG, the baker can pick its color for light mode and for dark mode.
- **Files:** `src/logic/headerLogo.ts` (new), `schema.ts`, `setupContracts.ts`, `storefrontContracts.ts`; `apps-script/src/ShopPhotos.ts`, `Settings.ts`, `Storefront.ts`, `Main.ts` (0.72.0); `src/components/photo.ts`; `src/admin/settings/ShopLogo.tsx`, `StorefrontContentScreen.tsx`; `src/storefront/StoreHeader.tsx`, `Storefront.tsx`, `Storefront.module.css`; tests.
- **Acceptance:** uploading an SVG logo (main, header or second header) also sends a small see-through PNG of its shape, saved as `logo_mask`, `header_logo_mask` or `header_logo_2_mask` (managed; cleared when a JPEG or PNG replaces it or the logo is removed). Storefront content > Header shows **Show the light mode logo in one color** and **Show the dark mode logo in one color**, each with a color picker and code field, only when the logo picked for that mode has an outline. Colors save as `header_logo_color` and `header_logo_color_dark` (`#RRGGBB` or blank for the logo's own colors; the script refuses anything else). The storefront fills the outline with the color through a CSS mask; the logo keeps the SF-HEADER-01 name rule. Every part of the logo turns that one color.
- **Human check:** paste script 0.72.0 and update the deployment. Upload an SVG header logo, pick it, set a dark brown for light mode and a cream for dark mode; check the header on iPhone in both modes, including a wide logo.
- **Depends on:** SF-HEADER-02.

### SF-HEADER-02 Light and dark mode header logos ✅ Done
- **Goal:** the storefront header can show a different logo in dark mode.
- **Files:** `src/logic/schema.ts`, `storefrontContracts.ts`, `actionKinds.ts`; `apps-script/src/ShopPhotos.ts`, `Settings.ts`, `Storefront.ts`, `Main.ts` (0.71.0); `src/admin/settings/settingsApi.ts`, `ShopLogo.tsx`, `BrandScreen.tsx`, `StorefrontContentScreen.tsx`; `src/storefront/StoreHeader.tsx`, `Storefront.tsx`; tests.
- **Acceptance:** Brand has **Header logo** and **Second header logo** uploads (`header_logo_2_file_id`, `settings.uploadHeaderLogo2` / `settings.removeHeaderLogo2`, owner only). Storefront content > Header has **Logo in light mode** (`header_logo`: Main, Header or Second header) and **Logo in dark mode** (`header_logo_dark`: blank for Same as light mode, or any of the three); a header logo can only be picked once uploaded. The script sends `headerLogoDarkUrl` only when it differs from the light one, falling back to the main logo when a picked header logo is gone. The header swaps logos with CSS when the display mode changes; each logo keeps the SF-HEADER-01 alt text rule.
- **Human check:** paste script 0.71.0 and update the deployment. Upload two header logos, pick one for light and the other for dark; switch the storefront between light and dark on iPhone and check the right logo shows.
- **Depends on:** SF-HEADER-01.

### SF-HEADER-01 Header logo and shop name choices ✅ Done
- **Goal:** the baker can hide the shop name in the storefront header and use a separate header logo.
- **Skills:** apps-script-endpoint, sheet-schema-change, mantine-ui, security-review, release-and-report.
- **Files:** `src/logic/schema.ts`, `storefrontContracts.ts`, `actionKinds.ts`; `apps-script/src/ShopPhotos.ts`, `Settings.ts`, `Storefront.ts`, `Main.ts` (0.70.0); `src/admin/settings/settingsApi.ts`, `ShopLogo.tsx`, `BrandScreen.tsx`, `StorefrontContentScreen.tsx`; `src/storefront/StoreHeader.tsx`, `Storefront.tsx`, `Storefront.module.css`; tests.
- **Acceptance:** Brand has a second **Header logo** upload (`header_logo_file_id`, `settings.uploadHeaderLogo` / `settings.removeHeaderLogo`, owner only); Storefront content has a **Header** section with **Show your shop name in the header** (`header_name_on`, on by default) and **Logo in the header** (`header_logo`: main or header; header needs an upload first). The script falls back to the main logo when the header logo is missing. When the name is hidden, the logo's alt text and title are the shop name; when the name shows, the logo stays silent so screen readers hear the name once. The name always shows when there is no logo. The favicon keeps the main logo.
- **Human check:** paste script 0.70.0 and update the deployment. Upload a wide header logo, pick it, turn the name off; check the header on iPhone in light and dark, and with VoiceOver (it should read the shop name once).
- **Depends on:** SF-01.

### SF-HEROICONS-02 More hero icon choices ✅ Done
- **Goal:** more holiday, food, sports and celebration icons for the hero arc.
- **Files:** `src/logic/heroIcons.ts`, `src/components/heroIconGlyphs.ts`, `src/storefront/decor.tsx`, `HeroArcIcons.tsx` (new); tests; `apps-script/src/Main.ts` (0.69.1).
- **Acceptance:** 31 new Tabler icons in both pickers (christmas-tree … lighter; wood for "log"; baguette, cherry, lemon and star were already there); the script accepts them; the arc's pictures load just after the page so the storefront stays inside its bundle budget.
- **Human check:** paste script 0.69.1 and update the deployment. Pick a new icon (for example Menorah) and check the storefront hero in light and dark.
- **Depends on:** SF-HEROICONS-01.

### SF-HEROICONS-01 The baker picks the hero icons ✅ Done
- **Goal:** the baker chooses the three hero arc icons for the shop, and a drop can have its own.
- **Spec files:** D-150, D-151.
- **Skills:** shared-logic-tdd, apps-script-endpoint, sheet-schema-change, mantine-ui, admin-screen, security-review, release-and-report.
- **Files:** `src/logic/heroIcons.ts` (new), `schema.ts`, `storefrontContracts.ts`, `dropContracts.ts`; `apps-script/src/Settings.ts`, `Storefront.ts`, `Drops.ts`, `Main.ts`; `src/components/heroIconGlyphs.ts`, `HeroIconsPicker.tsx` (new); `src/admin/settings/StorefrontContentScreen.tsx`; `src/admin/drops/dropForm.ts`, `DropEditorScreen.tsx`; `src/storefront/decor.tsx`, `StoreHero.tsx`, `DropHero.tsx`; tests and docs.
- **Acceptance:** three pickers save `hero_icons` (blank for the usual three); a drop switch saves the drop's own; the storefront shows the drop's, then the shop's, then the usual icons; the script refuses unknown names. Script 0.69.0, then `setup`.
- **Human check:** paste script 0.69.0, update the deployment and run `setup`. Pick new icons in **Settings > Storefront content** and check the storefront. Give a drop its own icons, open it, and check its hero, in light and dark.
- **Depends on:** SF-C2-01.

### STORE-FAST-01 Faster storefront for customers ✅ Done
- **Goal:** customers see the menu in about 1 second instead of 5 to 10, while saves still show up quickly and orders are always checked live.
- **Spec files:** Section 10.1; D-114, D-149.
- **Skills:** storefront-and-invoice, apps-script-endpoint, security-review, onboarding-docs, release-and-report.
- **Files:** `src/storefront/storefrontApi.ts`, `RequestScreen.tsx`; `src/api/client.ts`; `src/config.ts`; `src/queryPersister.ts`; `src/logic/publishedMenu.ts`; `apps-script/src/PublishedMenu.ts`, `Google.ts`, `Main.ts`, `appsscript.json`; `tools/build-script.ts`; `.github/workflows/deploy.yml`; tests and docs.
- **Acceptance:** a return visit shows the menu saved on the device at once; a first visit shows the published Firestore copy when set up; the live menu replaces either; **Submit order** waits for the live menu; the script publishes after saves, orders and every 10 minutes, only on change. Script 0.68.0.
- **Human check:** follow **Make the storefront load fast** in `docs/SETUP.md`. On iPhone in light and dark, in a private Safari tab, open the storefront: the menu should show in about a second. Change a good's name in the app, reopen: the new name shows. Start a request and check the button reads "Checking today's menu…" for a few seconds before it can be sent.
- **Depends on:** none.

### ICON-01 Custom icon skill and a hen in the loader ✅ Done
- **Goal:** a skill for drawing custom icons that match Tabler and follow its settings, and a first custom icon, a hen, at the start of the bakery loader.
- **Spec files:** D-025, D-117, D-123; D-148.
- **Skills:** custom-icon (new), mantine-ui, release-and-report.
- **Files:** `.claude/skills/custom-icon/SKILL.md`, `AGENTS.md`; `src/components/icons/IconChicken.ts`, `customIcons.test.tsx`; `tests/iconBounds.ts`; `src/components/bakeryIcons.ts`, `BakeryLoader.test.tsx`.
- **Acceptance:** `IconChicken` and `IconChickenFilled` render the same svg settings as Tabler icons for any `size`, `stroke` and `color`, and stay inside the 2 px margin; the loader starts with the hen.
- **Human check:** on iPhone in light and dark, open the admin with no saved data (or tap Save on a slow connection) and check the hen looks at home next to the carrot, wheat, egg, bread and cake.
- **Depends on:** none.

### APPEARANCE-BG-01 Background lightness and card contrast ✅ Done
- **Goal:** the baker can set the background's lightness and how much cards and pop-ups stand out from it.
- **Spec files:** Section 15 (theming); D-147.
- **Skills:** theming-and-color, shared-logic-tdd, apps-script-endpoint, sheet-schema-change, mantine-ui, release-and-report.
- **Files:** `src/logic/theme.ts`, `schema.ts`; `apps-script/src/Theme.ts`, `Settings.ts`, `Drops.ts`, `Storefront.ts`, `Invoice.ts`, `Main.ts`; `src/admin/settings/ColorChoices.tsx`, `AppearanceScreen.tsx`; `src/admin/drops/DropColorChoices.tsx`, `DropEditorScreen.tsx`; tests and docs.
- **Acceptance:** three sliders (light 90 to 100, dark 10 to 25, card contrast 0 to 15) preview live and save `background_light`, `background_dark`, `card_contrast` (blank when standard); text and status colors stay at least 4.5:1 on every surface at every limit; the standard values give the same theme as before. Script 0.66.0, no `setup`.
- **Human check:** paste script 0.66.0 and deploy. On iPhone in light and dark: move each slider to both ends, save, and check the storefront, the admin, a dialog and an open drop with its own colors. Also check with **Increase Contrast** on.
- **Depends on:** none.

### HERO-LOGO-01 Logo on the hero cover photo ✅ Done
- **Goal:** the baker can show the shop logo over the bottom edge of the storefront cover photo, as a circle, rounded square or square.
- **Spec files:** Section 10.1 (storefront); D-146.
- **Skills:** storefront-and-invoice, sheet-schema-change, apps-script-endpoint, mantine-ui, release-and-report.
- **Files:** `src/logic/schema.ts`, `storefrontContracts.ts`; `apps-script/src/Settings.ts`, `Storefront.ts`, `Main.ts`; `src/admin/settings/StorefrontContentScreen.tsx`; `src/storefront/StoreHero.tsx`, `Storefront.module.css`; tests and docs.
- **Acceptance:** a switch and a Logo shape choice save `hero_logo_on` and `hero_logo_shape`; the storefront hero shows the logo in that shape with a soft shadow when there is a logo and a cover photo. Script 0.65.0, no `setup`.
- **Human check:** paste script 0.65.0 and deploy. On iPhone in light and dark: turn the logo on, try each shape, and check it doesn't cover the headline; check a wide screen too.
- **Depends on:** none.

### SF-EYEBROW-01 Editable hero eyebrow ✅ Done
- **Goal:** the baker can write the small line above the storefront headline, set in Storefront content above **Headline**.
- **Spec files:** Section 10.1 (storefront); D-145.
- **Skills:** storefront-and-invoice, sheet-schema-change, apps-script-endpoint, mantine-ui, release-and-report.
- **Files:** `src/logic/schema.ts`, `storefrontContracts.ts`; `apps-script/src/Settings.ts`, `Storefront.ts`, `Main.ts`; `src/admin/settings/StorefrontContentScreen.tsx`; `src/storefront/StoreHero.tsx`; tests and docs.
- **Acceptance:** an **Eyebrow** field above Headline saves `hero_eyebrow`; the storefront hero shows it in place of the shop name; blank keeps today's behavior. Script 0.64.0, no `setup`.
- **Human check:** paste script 0.64.0 and deploy. On iPhone in light and dark: type an eyebrow, save, and check the storefront hero; clear it and check the shop name returns.
- **Depends on:** none.

### SF-SECONDARY-01 Secondary color and section label icons ✅ Done
- **Goal:** each storefront section label (not the hero) has an icon before it, and labels and icons use a new optional secondary color, gray when none is set.
- **Spec files:** Section 10.1 (storefront), Section 15 (theming); D-144.
- **Skills:** theming-and-color, storefront-and-invoice, sheet-schema-change, apps-script-endpoint, mantine-ui, release-and-report.
- **Files:** `src/logic/theme.ts`, `contracts.ts`, `schema.ts`, `dropContracts.ts`; `src/theme/shopTheme.ts`; `apps-script/src/Settings.ts`, `Theme.ts`, `Drops.ts`, `Main.ts`; `src/admin/settings/ColorChoices.tsx`, `AppearanceScreen.tsx`, `AppearancePreview.tsx`; `src/admin/drops/dropForm.ts`, `DropColorChoices.tsx`, `DropEditorScreen.tsx`; `src/storefront/Storefront.tsx` and `.module.css`; tests and docs.
- **Acceptance:** Appearance has **Secondary color** with None; saving sends `secondary_color`; the color is adjusted to stay readable; labels and icons use it, or gray with none; heroes keep the accent; drops can have their own. Script 0.63.0 with `setup`.
- **Human check:** paste script 0.63.0, deploy, run `setup`. On iPhone in light and dark: storefront labels gray with icons; pick a secondary color and save; labels and icons change color; set None and they go back to gray.
- **Depends on:** none.

### PHOTO-ICON-01 An icon for goods without a photo ✅ Done
- **Goal:** goods with no photo show an icon that matches their kind (cookie, bread, cake, ...) instead of nothing or an empty avatar, on storefront and admin cards.
- **Spec files:** Section 10.1 (storefront), Section 7 (Goods); D-143.
- **Skills:** shared-logic-tdd, mantine-ui, theming-and-color, storefront-and-invoice, release-and-report.
- **Files:** `src/logic/goodIcon.ts`; `src/components/GoodPhotoStandIn.tsx` and `.module.css`; `src/storefront/GoodCard.tsx`, `GoodSheet.tsx`, `Storefront.tsx`, `goodLabels.ts`, `Storefront.module.css`; `src/admin/goods/GoodsScreen.tsx`; tests and docs.
- **Acceptance:** a card without a photo shows the stand-in in the photo's place, with the stock note on it; boxes show a gift box; the box panel's rows and previews show stand-ins instead of an empty avatar; admin cards show the stand-in at the photo's height. No script change.
- **Human check:** on iPhone in light and dark: look at a good with no photo on the storefront menu and in its panel, open a box and check its rows, and check the admin Goods and Boxes tabs.
- **Depends on:** BOX-03 (done).

### BOX-03 Boxes open like goods; drops set their goods' visibility ✅ Done
- **Goal:** a box opens like a good and lists its goods, each with a preview and **Back to box**; goods can stay Hidden and the drop shows and sells them, with the drop's settings shown read-only in the good editor.
- **Spec files:** Section 10.1 (storefront), Section 7 (Goods); D-137, D-139, D-142.
- **Skills:** shared-logic-tdd, apps-script-endpoint, storefront-and-invoice, admin-screen, mantine-ui, security-review, release-and-report.
- **Files:** `src/logic/drops.ts`, `goodsBulk.ts`, `boxes.ts`, `storefrontContracts.ts`; `apps-script/src/Storefront.ts`, `Goods.ts`, `Main.ts`; `src/storefront/GoodSheet.tsx`, `Storefront.tsx`, `goodAction.ts`, `GoodCard.tsx`, `goodLabels.ts`, `Storefront.module.css`; `src/admin/drops/dropsApi.ts`; `src/admin/goods/GoodEditorScreen.tsx`, `BulkEditScreen.tsx`; tests and docs.
- **Acceptance:** a box card opens its panel with Add to order; **In this box** lists its goods; a good's preview shows no price or Add to order, and **Back to box** keeps the quantity and note. Hidden or not-for-sale goods in an upcoming or open drop show on the storefront; upcoming ones open with no Add to order; archived ones never show. The good editor shows **In a drop** and locks Status, For sale and Offer it on; the script refuses those changes and bulk edit skips them. **Part of a box** cards are gone. Script 0.62.0.
- **Human check:** paste script 0.62.0 and deploy. On iPhone in light and dark: set the Holiday cookies box and its cookies to Hidden and add the box to a drop; open the storefront, open the box, tap a cookie, check there's no price or Add to order, tap Back to box; open a good in an upcoming drop; in the admin, open a cookie and check the In a drop card and locked fields; try bulk-changing its Status and check it's skipped.
- **Depends on:** BOX-02, DR-01 (done).

### BRAND-01 Annathan Farms colors, icon and titles from the first load ✅ Done
- **Goal:** a first visit to shop.annathanfarms.com shows the shop's own colors and logo icon right away, and tabs say "Shop Annathan Farms" (storefront) and "Annathan Farms - Admin" (admin).
- **Spec files:** Sections 11 (icons, manifest) and 15 (default theme); D-019, D-135, D-136, D-140.
- **Skills:** theming-and-color, ios-pwa-check, mantine-ui, release-and-report.
- **Files:** `src/logic/theme.ts`, `src/siteBrand.ts`, `src/routes.tsx`, `package.json`, `index.html`, `vite.config.ts`, `brand/icon-source.png`, `public/icons/`, `tools/build-default-theme.ts`, `tools/build-icons.ts`, `tools/route-pages.ts`, admin screens that said BakeDesk; tests and docs.
- **Acceptance:** the built page paints in accent `#667849` with the cream background; the tab icon and Home Screen icons are the Annathan Farms logo; titles are right on first load and after moving between shop and admin; the Home Screen name is Annathan Farms; Google-side names are unchanged.
- **Human check:** after publishing, on iPhone in light and dark: open the shop in a private Safari tab and check the colors from the first moment, the tab icon and title; open `/admin` and check its title; remove and re-add the Home Screen app to see the new icon and name.
- **Depends on:** FAVICON-01, URL-01 (done).

### BOX-02 Box flavors to look at, and Coming soon ✅ Done
- **Goal:** customers can see each flavor in a box, with its ingredients, without ordering it on its own, even during a box-only drop; goods that start later say **Coming soon**.
- **Spec files:** Section 10.1 (storefront); D-137, D-139.
- **Skills:** shared-logic-tdd, apps-script-endpoint, storefront-and-invoice, mantine-ui, security-review, release-and-report.
- **Files:** `src/logic/boxes.ts`, `storefrontContracts.ts`; `apps-script/src/Storefront.ts`, `Main.ts`; `src/storefront/goodAction.ts`, `goodLabels.ts`, `GoodCard.tsx`, `GoodSheet.tsx`; tests and docs.
- **Acceptance:** an Active good with For sale off inside a box on the menu or in a drop shows as its own card marked **Part of a box**; its panel shows **Comes in** and **Only sold in the …**, with no quantity, Add to order or Message; ordering it is refused. Goods whose dates all start later, goods in an upcoming drop and their box flavors say **Coming soon**. Script 0.60.0.
- **Human check:** paste script 0.60.0 and deploy. On iPhone in light and dark: turn For sale off on 3 cookies in a box, open the storefront, see each cookie marked Part of a box, open one and check there's nothing to order; check an upcoming drop's goods say Coming soon.
- **Depends on:** BOX-01 (done).

### BOX-01 Boxes (flights and samplers)
- **Goal:** sell a box of other goods at set numbers, with its ingredients and allergens made from the goods in it, kept apart from other goods.
- **Spec files:** Sections 4 (shop script actions), 7 (Goods), 9 (Bake List), 10.1 (storefront); D-137.
- **Skills:** sheet-schema-change, apps-script-endpoint, shared-logic-tdd, admin-screen, mantine-ui, storefront-and-invoice, print-report, security-review, release-and-report.
- **Files:** `src/logic/goodsContracts.ts`, `schema.ts`, `boxes.ts`, `reports.ts`, `storefrontContracts.ts`, `actionKinds.ts`; `apps-script/src/Boxes.ts`, `Goods.ts`, `Recipes.ts`, `Storefront.ts`, `Main.ts`; `src/admin/goods/GoodsScreen.tsx`, `GoodEditorScreen.tsx`, `BoxContentsTab.tsx`, `goodForm.ts`, `goodsApi.ts`, `goodsViewParam.ts`; `src/admin/shell/SideNav.tsx`; `src/admin/print/PrintScreen.tsx`; `src/storefront/GoodSheet.tsx`; tests.
- **Acceptance:** Goods has **Goods** and **Boxes** tabs; **Add a box** makes a box; a box's **Contents** tab adds goods with **How many** (single pieces), takes them out and saves with **Save contents**; it shows the combined ingredients and allergens. The storefront shows **In this box** and the combined allergens and ingredients. The Bake List counts box contents in each good's total. Script 0.59.0 refuses boxes in boxes, archived goods, repeats and ingredients on a box.
- **Human check:** paste script 0.59.0, deploy and run `setup`. On iPhone in light and dark: add a cookie box, add 3 cookies to it, save, check the ingredients and allergens; open the box on the storefront; print a Bake List with an order for the box.
- **Depends on:** P3-T01, BK-08 (done).

### ALLERGEN-01 Allergens from the recipe
- **Goal:** fill a good's Allergens from its ingredients, without repeats, and drop the placeholder text.
- **Spec files:** Section 7 (Goods, recipe); D-138.
- **Skills:** shared-logic-tdd, apps-script-endpoint, sheet-schema-change, mantine-ui, release-and-report.
- **Files:** `src/logic/allergens.ts`, `schema.ts`; `apps-script/src/Recipes.ts`, `RecipeImport.ts`, `Setup.ts`; `src/admin/goods/GoodEditorScreen.tsx`; tests.
- **Acceptance:** saving ingredients adds the allergens found (like "Tree nuts (pecans, almonds)") and keeps what the baker typed, with no repeats; removing an ingredient removes the allergen it brought; recipe import does the same; `setup` fills existing goods once; the Allergens field has no placeholder and updates after an ingredient save.
- **Human check:** on iPhone, add butter and pecans to a recipe and save; see "Milk, Tree nuts (pecans)" appear; remove the pecans and see Tree nuts go.
- **Depends on:** P3-T01 (done).

### URL-01 Clean addresses without `#/`
- **Goal:** site addresses read `/admin/orders` instead of `/#/admin/orders`, staying on GitHub Pages with no new service.
- **Spec files:** Sections 3 (routing), 11 (manifest); D-136.
- **Skills:** admin-screen, ios-pwa-check, apps-script-endpoint, release-and-report.
- **Files:** `src/routes.tsx`, `src/routePaths.ts`, `src/legacyAddress.ts`, `src/logic/siteLinks.ts`, `tools/route-pages.ts`, `vite.config.ts`, `src/logic/calendar.ts`, `apps-script/src/Alerts.ts`, `src/invoice/InvoiceScreen.tsx`, `src/admin/orders/ordersApi.ts`, the screens that link to or read an order, good or drop ID; tests and docs.
- **Acceptance:** every app address loads directly and on reload; pages about one record use `?id=`; customer order links stay `#/i/CODE`; every old `#/` link opens the right page; alert and calendar links from script 0.58.0 are clean.
- **Human check:** after publishing, on iPhone in light and dark: reload an order, a good and a drop; open an old alert email link and a customer order email link; open the Home Screen app. Paste shop script 0.58.0.
- **Depends on:** DOMAIN-01.

### FAVICON-01 Wheat default browser icon
- **Goal:** replace the blank-circle browser favicon with the Wheat icon used by the bakery loader.
- **Spec files:** Sections 11 (icons) and 15 (default-theme colors); D-135.
- **Skills:** mantine-ui, theming-and-color, release-and-report.
- **Files:** `index.html`, `public/icons/favicon.svg`, `tools/build-icons.ts`, `tools/build-icons.test.ts`, `src/components/useShopIcon.test.ts`; related docs.
- **Acceptance:** the default browser icon uses the loader's exact Wheat artwork and the existing generated default-theme roles. A custom shop logo still replaces it, and removing the logo restores Wheat. Home Screen/app icons and the override hook are unchanged.
- **Human check:** after publishing, check the tab icon without a shop logo, with a logo and after removing it; check light and dark browser appearances. Existing Home Screen icons should not change.
- **Depends on:** P1-T05, SF-01 (done).

### SYNC-01 Instant saves and the bakery loader everywhere
- **Goal:** changes in the admin show at once and reach the Sheet in the background, without a reload; every spinner becomes the bakery loader.
- **Spec files:** Sections 4 (shop script actions), 5 (security), 11 (PWA and offline), 14 (UI).
- **Skills:** apps-script-endpoint, admin-screen, mantine-ui, ios-pwa-check, security-review, release-and-report.
- **Files:** `src/admin/sync/` (`saveQueue.ts`, `useInstantSave.ts`, `UnsentChanges.tsx`, `UnsentChangesPopover.tsx`), `src/api/client.ts`, `src/admin/auth/authApi.ts`, `src/admin/shell/LiveUpdates.tsx`, `AdminShell.tsx`, `src/admin/settings/DevicesSection.tsx`, `settingsApi.ts`, the converted screens, `src/components/OfflineBanner.tsx`, `savedToast.ts`, `bakeryIcons.ts`, `BakeryLoader.tsx`, `BakeryMiniLoader.tsx`, `src/theme/mantineTheme.ts`; `apps-script/src/Conflicts.ts`, `Main.ts`; `src/logic/contracts.ts`.
- **Acceptance:** quick changes show at once, are sent one at a time in the background and survive going offline and closing the app; the header shows Saving, unsent and didn't-save states with Try again; a failed change reloads the screen to what the Sheet holds; the script refuses a change to something changed elsewhere (`CONFLICT`); leaving or signing out with unsent changes warns first; new items, emails, invoices, photos, setup, backups and calendar sync still wait. Every loader is the bakery loader, with mini swapping icons in buttons (D-134).
- **Human check:** on iPhone, light and dark: make a change offline, then reconnect; close the Home Screen app with an unsent change and reopen; change the same good on two devices and see the second refused; watch buttons and pages load with the bakery icons.
- **Depends on:** D-114 live updates (done).

### DOMAIN-01 Custom-domain preparation (local implementation)
- **Goal:** serve BakeDesk at `https://shop.annathanfarms.com/` without changing the separate `natebaldw.in` website or using masked forwarding.
- **Spec files:** Sections 11 (PWA) and 13 (owner setup); D-133 records the new address and the pending cutover.
- **Skills:** onboarding-docs, ios-pwa-check, release-and-report.
- **Files:** `.github/workflows/deploy.yml`, `tools/site-build.test.ts`, `docs/SETUP.md`, `docs/DECISIONS.md`, `docs/BACKLOG.md`.
- **Acceptance:** deployment builds for `/`; a production-build regression checks that app files and the PWA resolve from the new domain root; the setup guide explains publishing, repository-only domain settings, DNS, HTTPS, OAuth origins, saved links and reinstalling the Home Screen app.
- **Constraints:** preserve unrelated edits; no new package, service, auth code, Sheet or Drive change. No commit, push, live settings change or browser testing in this session.
- **Verification:** production-build regression passes; typecheck, lint, color and package checks and the script/site builds pass. Full `npm run verify` is blocked by unrelated tests in the changing checkout; the separate budget check reports admin 242.3 KB / 240 KB. No limit was raised or unrelated code changed.
- **Human check:** complete the owner cutover above; check storefront, customer order links and sign-in on iPhone in Safari and the new Home Screen app, light and dark; confirm the personal site remains unchanged.
- **Depends on:** T0-02, P1-T05 (done).

### GOODS-BULK-01 Bulk edit goods
- **Goal:** pick several goods on the Goods screen and change the same fields on all of them at once.
- **Spec files:** Section 7 (Goods), Section 4 (shop script actions).
- **Skills:** apps-script-endpoint, shared-logic-tdd, admin-screen, mantine-ui, security-review, release-and-report.
- **Files:** `src/logic/goodsContracts.ts`, `goodsBulk.ts`, `actionKinds.ts`; `apps-script/src/Goods.ts`, `Main.ts`; `src/admin/goods/GoodsScreen.tsx`, `BulkEditScreen.tsx`, `bulkForm.ts`, `OfferOnFields.tsx`, `goodsApi.ts`; `src/routes.tsx`.
- **Acceptance:** **Select** on Goods turns cards into checkboxes with a bar showing how many are picked, **Select all shown**, **Clear**, **Cancel** and **Edit selected**. The bulk page starts every field at **Leave as is** and changes only what the baker sets: tags (add or take off, or replace all), category, For sale, status, Featured, inspiration photos, price and unit, smallest/largest order and steps, Offer it on, limit, allergens and Show ingredients. Save asks to confirm. Goods that can't take a change are skipped and listed with the reason; the rest are saved (D-129).
- **Depends on:** P3-T01, BK-05, BK-07 (done).

### GOODS-IMPORT-01 Recipe images to reviewed Goods
- **Goal:** attach recipe images in agent chat, review standardized data, then create Goods, ingredients and private recipe Docs through the owner's existing shop script; stay Hidden by default or publish after verification when explicitly requested.
- **Spec files:** Sections 4, 5, 6 and 7; current schemas and D-044/D-120 take precedence over older layout examples.
- **Skills:** recipe-image-import, drive-and-docs-assets, apps-script-endpoint, security-review, onboarding-docs, release-and-report.
- **Files:** import skill and registration; `src/logic/recipeImport*`, `recipe.ts`; `apps-script/src/RecipeImport*`, Goods locked writer, Google editor adapter/types and script version; batch tool and bundle tests; related docs.
- **Constraints:** no new service/package/permission, Sheet layout, HTTP action, auth change or UI. No publication without explicit approval, existing-data replacement, guessed conversions or stored recipe data in Git.
- **Acceptance:** validate against current limits; preserve recipe sections/source readings; require approval; no-write destination preview; create Hidden/unfeatured/unpriced Goods; opt-in publication only after the whole import verifies; detect duplicates; report and stop on partial failure; private populated Docs; ordinary saves and starter Docs unchanged.
- **Out of scope:** browser OCR screen, global normalization of old recipes, automatic resume/overwrite, price/allergen inference, live deployment.
- **Verification:** focused Vitest cases, then `npm run verify`.
- **Human check:** run preview/apply in the correct Google Sheet, check the selected Hidden/Active status and private Docs, then remove the temporary batch file. No device/browser test is required for this editor-only feature.
- **Handoff:** skill, normalization, batch validation/generation and create-only importer prepared. All ten initial recipes are approved as-is with their documented gaps; publication was explicitly requested (D-126). Real recipe data stays outside Git. The owner subsequently reported a partial live import; see the open follow-up above. No agent-run Google write or deployment has been performed.
- **Depends on:** P3-T01 part 3, DRIVE-01 (done).

| ID | Title | Notes |
| --- | --- | --- |
| T0-01 | Agent operating system | `AGENTS.md`, `CLAUDE.md`, `docs/spec/`, glossary, decisions, backlog, templates, first skills |
| T0-02 | Guardrails | `npm run verify`, ESLint architecture rules, color-literal check, package check, bundle budget, CI deploy |
| P1-T01 | Project scaffold | Vite, React, TypeScript strict, Chromagentic submodule (D-013) |
| P1-T02 | Theme pipeline | `buildShopTheme()`, `npm run theme:default`, generated olive theme, contrast and color-blind tests |
| P1-T03 | Mantine layer | `mantineTheme.ts`, `ShopThemeProvider`, color-scheme manager, notifications and modals providers |
| P1-T04 | App shell and routing | Hash routes, `AppShell` with the bottom tab bar, placeholder screens, storefront and invoice route shells |
| P1-T05 | PWA shell | Manifest, placeholder icons, iOS head tags, service worker with update prompt, version under More |
| P1-T06 | API client and Connect | Envelope and error handling, connected-shops store, Connect screen (replaced by P1-T06b) |
| P1-T06b | One shop, storefront home (D-019 to D-021) | Site settings from GitHub variables (`readSiteConfig`), storefront at `#/` with a 'Baker sign-in' footer link, invoice at `#/i/:token`, admin 'not set up' screen and shop name from `ping`; Connect screen and shop store removed; plan updated with Storefront content, FAQ, featured goods and reorder |
| P2-T01 (part) | Script bundle and `ping` | `npm run build:script`, `apps-script/src/Main.ts` with `ping`, Google adapter |
| P2-T01 | `setup()`: tabs, columns, default Settings | `src/logic/schema.ts` (tabs, columns, default Settings), `apps-script/src/Setup.ts`, `setup` editor function, `setup.run` admin action and the **Set up my Sheet** button. Drive folders and triggers moved to later cards (D-029). Script 0.3.0. Owner confirmed the tabs and columns in his Sheet. The button hides once setup is done; a second run is checked by running `setup` in the Apps Script editor |
| P2-T02 | Sheet helper layer | `src/logic/sheetCells.ts` (cell rules: money in cents, yes/no, dates, times, JSON, formula blocking), `apps-script/src/Table.ts` (`readTable`, `appendRow`, `updateRow`, `logLine`). Bad rows are skipped and logged (D-030). Script 0.3.1 |
| P2-T04 | Logic: availability, totals, aggregation | `src/logic/model.ts`, `availability.ts`, `totals.ts`, `reports.ts`, tested against the Section 9.5 fixture in `tests/fixtures/seed.json`. Open details decided in D-031 |
| P2-T05 | Theme in the shop script, cached 6 hours; admin `settings.get` returns the settings and theme | `apps-script/src/Theme.ts`, `Settings.ts`, script 0.4.0. A bad `accent_color` falls back to olive with one Log warning. Details in D-032 |
| P2-T03 | Every admin action refuses callers without a valid session | Tested for all admin actions in `apps-script/src/SetupData.test.ts` |
| P2-T06 | Saves for settings, categories, adjustments and blocked dates; `system.checkUpdate` | `apps-script/src/SetupData.ts`, `Settings.ts`, `src/logic/setupContracts.ts`, script 0.5.0. Details in D-033 |
| P3-T05 | Appearance: accent picker, light and dark preview, reset, light or dark per device; the admin repaints in the Sheet's accent | `src/admin/settings/AppearanceScreen.tsx`, `settingsApi.ts`, `saveShopTheme`. Logo and cover photos wait for Drive (P0-S5). Details in D-034 |
| P3-T04 | Schedule: pause switch, month calendar with order counts, day sheet with capacity used and block or unblock | `src/admin/schedule/`, `src/components/dates/`, `schedule.get` in `apps-script/src/Schedule.ts`, script 0.6.0. The day's order list, stock left and Print this day wait for P3-T02, P3-T01 and P4-T01. Details in D-035 |
| P3-T06 | Storefront content: About, Policies, FAQ, contact and social links | `src/admin/settings/StorefrontContentScreen.tsx`, `faq.list`, `faq.save`, `faq.reorder` in `apps-script/src/SetupData.ts`, script 0.7.0. The About photo waits for P0-S5. Details in D-036 |
| P3-T02 (part 1) | Orders list (Requests, Open, Complete, All, search, refresh) and read-only order detail | `src/admin/orders/`, `orders.list` and `orders.get` in `apps-script/src/Orders.ts`, script 0.8.0. The editor is part 2. Details in D-037 |
| P3-T02 (part 2) | Order editor: new and edit, customer suggestions, items with options, answers, adjustments, deposit, live totals, warnings with "Save anyway" | `src/admin/orders/OrderEditorScreen.tsx`, `orderForm.ts`, `orders.editorData` and `orders.save` in `apps-script/src/OrderEditor.ts`, script 0.9.0. Details in D-039 |
| UI-R01 | Responsive admin: side navigation from tablet size up | `NavLink` side navigation from 768 px, bottom tabs on phones, content capped at 960 px, wider storefront and invoice on tablets. `frontend-design` and UI/UX Pro Max skills added. Details in D-038 |
| UI-V01 | Visual refresh: "farmstand market sign" | Bitter heading font, soft badges, grouped Orders list, iOS-style tabs, frosted bars, radius by size. Details in D-042 |
| P3-T01 (part 1) | Goods list (search, category, status, for sale) and good editor (Overview and Sale settings: price, quantity, options, available days and dates, stock) | `src/admin/goods/`, `goods.list` and `goods.save` in `apps-script/src/Goods.ts`, script 0.10.0. Photos (part 2) and recipes (part 3) wait for the owner. Details in D-040 |
| P3-T01 (part 2) | Goods: add or replace a photo, saved in the baker's Drive; Test photo links screen for P0-S5 | `src/admin/goods/GoodPhoto.tsx`, `PhotoCheckScreen.tsx`, `photo.ts`, `goods.uploadImage` in `apps-script/src/GoodPhotos.ts`, `src/logic/drive.ts`, script 0.11.0. Details in D-041 |
| P3-T01 (part 3) | Goods: Recipe tab with ingredients scaled by batch, "Make recipe Doc" in the baker's Drive, and a cleaned preview | `src/admin/goods/RecipeTab.tsx`, `RecipePreview.tsx`, `recipeForm.ts`, `apps-script/src/Recipes.ts`, `DriveFolders.ts`, `src/logic/recipe.ts`, script 0.12.0. Details in D-044 |
| UI-R02 | Page tabs as nested side navigation links on tablets and wider | Orders lists (`?view=`), Goods lists (`?status=`) nest under their section; the good editor keeps its own tabs in `src/admin/shell/SideNav.tsx` (lazy); tabs only on phones. Details in D-043 |
| P3-T03 | Payments and status changes: Send invoice, record deposit or payment (with "Save anyway" above the balance), remove a payment, Mark complete, Change status, Cancel order | `src/logic/payments.ts`, `src/admin/orders/OrderActions.tsx`, `apps-script/src/Payments.ts`, script 0.13.0. Emailing the invoice waits for P5. Details in D-045. Follow-up (script 0.14.0): Record deposit / Mark as paid buttons and "Payment so far" on new orders (D-046) |
| P3-T07 | Featured goods and reorder: a star on each good and a Featured switch in the editor; Reorder mode with Move up / Move down for the storefront goods | `src/admin/goods/ReorderGoods.tsx`, `GoodsScreen.tsx`, `apps-script/src/Goods.ts` (`goods.reorder`, `goods.setFeatured`), script 0.15.0. No drag package (owner's choice). Details in D-048 |
| P4-T01 (part 1) | Print Center: Open Orders sheet with date presets, status and column switches, Print and Download CSV; Print this day on the Schedule | `src/admin/print/`, `src/logic/printCenter.ts`, `src/styles/print.css`, `reports.orders` in `apps-script/src/Reports.ts`, script 0.16.0. The Bake List is part 2. Details in D-049 |
| P4-T01 (part 2) | Print Center: Bake List with Split by day (then a range total), Order count, Pieces and Item notes switches, Print and Download CSV | `src/admin/print/BakeListSheet.tsx`, `bakeListCsv` in `src/logic/printCenter.ts`. Uses `goods.list`, so no script change. Details in D-050 |
| P4-T02 | Live report tabs in the Sheet: "Report: Open Orders" (one row per item) and "Report: Bake List", with From, To and include switches | `src/logic/sheetReports.ts`, `runSetup` in `apps-script/src/Setup.ts`, script 0.17.0. Details in D-051 |
| P5-T01 (part 1) | Storefront page: header, News, paused notice, Featured, Menu with category chips, About, Policies, FAQ, Contact; public `storefront.get` with a 1-minute cache | `src/storefront/Storefront.tsx`, `apps-script/src/Storefront.ts`, script 0.18.0. Details in D-052 |
| P5-T01 (part 2) | Good sheet (details, options, quantity, note, Add to request) and the request cart with a bottom bar and an estimated total | `src/storefront/RequestSheets.tsx`, `src/storefront/cart.ts`. Details in D-053 |
| P5-T01 (part 3) | Request form page (`#/request`: day, pickup or delivery, questions, contact, review) and public `order.submit` with spam limits; Ordering settings (pickup address, delivery, terms) | `src/storefront/RequestScreen.tsx`, `apps-script/src/OrderSubmit.ts`, script 0.19.0. Details in D-054 |
| P5-T01 (part 4) | Up to 3 inspiration photos on the request form (when a good allows them), saved in Drive by `order.submit`; shown on the order page, tap to zoom | `src/storefront/RequestPhotos.tsx`, `src/admin/orders/InspirationPhotos.tsx`, script 0.20.0. Details in D-056 |
| P5-T02 | Full `order.submit` rules: questions for certain goods or categories (storefront, script and order editor); every order that isn't canceled holds "total" stock, canceling gives it back. Question price add-ons skipped for now (owner's idea below in Later) | `src/logic/questions.ts`, `apps-script/src/Stock.ts`, script 0.21.0. Details in D-059 |
| P5-T03 (part 1) | Customer's private order page (`#/i/CODE`): status, items, estimate or invoice totals, Pay with Venmo, Cash App, PayPal or Zelle, "I sent payment", Cancel my order until something is paid; View your order after a request; Copy customer link and a Canceled by customer badge for the baker | `src/invoice/InvoiceScreen.tsx`, `src/logic/invoice.ts`, `apps-script/src/Invoice.ts`, script 0.22.0 (run setup for the new column). Details in D-061 |
| P5-T03 (part 2) | Payment methods screen under More: deposit (percent, flat or none), Venmo, Cash App, PayPal and Zelle, with a warning when a name can't make a pay button; Payment notes shown to customers on their order page | `src/admin/settings/PaymentMethodsScreen.tsx`, `apps-script/src/Invoice.ts`, script 0.23.0. Details in D-062 |
| P5-T03 (part 3) | Receipt print: "Print or save receipt" on the customer's order page and "Print receipt" on the baker's order screen, once any payment is recorded. Black on white, with items, totals, payments and balance | `src/components/Receipt.tsx`, `src/styles/print.css`. No script change. Details in D-063 |
| P5-T04 | Customer emails: "Send invoice" and "Record deposit"/"Mark as paid" can email the customer (a checkbox, on by default) from the baker's Gmail in the shop's accent color, with a link to their order page; "Text the link" opens Messages with the order link ready | `apps-script/src/Notify.ts`, `src/admin/orders/OrderActions.tsx`, script 0.24.1 (replace `appsscript.json`, run `authorize` to approve email). Details in D-064 |
| P6-T01 | Owner alerts: email and ntfy phone alerts for a new request, the first time a customer opens their invoice, and "I sent payment"; tapping one opens the order. Alerts screen under More with switches, ntfy setup steps and a private topic to copy, and Send a test alert. Phone alerts leave out customer names. Settles P0-S3 (ntfy; the owner's tap-through check is still due) | `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.25.1 (tap Save alerts to store the site address; optional ntfy access token). Details in D-065 |
| P6-T02 (part 1) | Weekly Sheet backup (Sunday 9 pm, keeps 4) and More > Backups with Back up now | `apps-script/src/Backups.ts`, `src/admin/settings/BackupScreen.tsx`, script 0.26.0 (paste the new `appsscript.json` and run `authorize`). Details in D-066 |
| UI-C01 | Chromagentic 1.0.0-beta.0: colors rebuilt on the engine's recommendations (lighter page, softer main text, engine shade steps, calmer tints; input borders kept at 3:1) | `vendor/chromagentic`, `src/logic/theme.ts`, regenerated default theme, script 0.26.1 (paste the new script). Details in D-067 |
| P6-T02 (part 2) | Customer reminders at 8 am: a balance reminder 2 days before the order date and a pickup or delivery reminder the day before (switches under More > Alerts, both on). Orders with no email show "Needs reminder" with Text reminder. Reminders keep the last 10 emails of the day for invoices and alerts, and the owner is told when some wait | `apps-script/src/Reminders.ts`, `src/logic/reminders.ts`, script 0.27.0 (paste, deploy, run `setup`). Details in D-068 |
| P6-T03 | Phone alerts by Telegram instead of ntfy: the owner pastes a bot token from @BotFather, taps Start in the bot, then Connect; the screen shows who it's connected to. No customer names. `setup` clears the old ntfy rows | `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.28.0 (paste, deploy, run `setup`). Details in D-069 |
| UI-L00 | UI library evaluation: Mantine against shadcn/ui. Keep Mantine and build a design layer; switch only if the UI-L01 trial fails | `docs/UI_LIBRARY_EVALUATION.md` (measurements, problem diagnosis, part-by-part comparison, restyle plan, shadcn migration guide). Details in D-070 |
| UI-L01 | Restyle: Caladea headings and Source Sans 3 body text, rust-red default accent with warm swatches, gray chrome, pill buttons, no outlines on cards or dividers; admin frame with a floating tab pill on phones and a floating page panel on wide screens; saving overlay covers the whole content area; main lists load in the background | `src/theme/` (`design.css`, `parts/`, `mantineTheme.ts`, `fonts.css`), `src/logic/theme.ts`, `src/admin/shell/`, `src/components/ContentBusy.tsx`, script 0.28.1. Details in D-071, D-072, D-073. **Owner check:** iPhone and desktop, light and dark; existing shops tap **Reset to rust red** on Appearance |
| BK-01 | Orders complete themselves: each morning, Paid and Confirmed orders whose date has passed become Complete; finished orders with money still owed show **Balance owed** | `src/logic/autoComplete.ts`, `apps-script/src/Reminders.ts` (`runAutoComplete`), Orders list and order screen, script 0.29.0 (paste and deploy). Details in D-075. **Owner check:** the morning after an order's date, it's under Complete |
| BK-04 | News banner gets optional **Show from** and **Show until** dates on Storefront content; it hides itself after the last day | `src/logic/banner.ts`, `apps-script/src/Settings.ts`, `apps-script/src/Storefront.ts`, `src/admin/settings/StorefrontContentScreen.tsx`, script 0.30.0 (paste and deploy). Details in D-077 |
| BK-05 | Clearer "when it's available" for goods: **Offer it on** Every open day, Certain days of the week or Certain dates; dates are picked by tapping the first and last day of a range | `src/admin/goods/GoodEditorScreen.tsx`, `src/admin/goods/goodForm.ts` (`addDateRange`), `src/components/dates/DateRangePicker.tsx` (loaded on its own). No script change. Details in D-078. **Owner check:** on iPhone, pick a range and remove one day |
| BK-02 | Drops: the baker sets up a drop (goods, order dates, pickup day, per-drop limits) on Settings > Drops; customers order and land on their order page to pay, with no review. It opens and closes on its own dates | `src/logic/drops.ts`, `apps-script/src/Drops.ts`, `apps-script/src/OrderSubmit.ts`, `src/admin/drops/`, `src/storefront/`, script 0.32.0 (paste, deploy, run setup). Details in D-082. **Owner check:** run a test drop on iPhone |
| BK-03 | Storefront as a gallery: every good shows **Order**, **Sold out** or **Message for availability**; customers send a short **Message to order**, saved on the Messages tab, shown on Settings > Messages and sent to the owner alert | `src/storefront/goodAction.ts`, `MessageForm.tsx`, `apps-script/src/Messages.ts`, `src/admin/messages/`, script 0.33.0 (paste, deploy, run setup). Details in D-083. **Owner check:** on iPhone, send a message from a good that's off its dates |
| BK-06 | Sold-out alerts: when a storefront request takes the last of a good (or of a day's number), the baker gets one email and phone alert; a switch on More > Alerts turns it off | `src/logic/soldOut.ts`, `apps-script/src/OrderSubmit.ts`, `apps-script/src/Alerts.ts`, `src/admin/settings/AlertsScreen.tsx`, script 0.31.0 (paste and deploy). Details in D-079. **Owner check:** sell out a test good and see the alert |
| UI-L07 | Desktop layout: storefront in full-width bands with a 72rem content column, edge-to-edge cover photo, About photo beside its text, Policies and FAQ beside Contact, wider goods grids; sheets become centered 36rem dialogs from tablet size up; inspiration photos open in a dialog on wide screens; admin forms stop at 44rem | `src/storefront/Storefront.tsx`, `src/components/StandalonePage.tsx`, `src/theme/parts/surfaces.module.css`, `src/admin/shell/AdminShell.module.css`. Details in D-076 |
| UI-L09 | One Save button pattern: every admin edit page uses `EditPage` (Save top right in a sticky header on wide screens; floating above the tab pill on phones until its place at the end of the form scrolls into view); Save greyed out until something changes; **Leave without saving?** prompt; sheet Saves pinned to the sheet's bottom edge; lint blocks other submit buttons in the admin | `src/components/EditPage.tsx`, `src/components/SheetSave.tsx`, `eslint.config.js`, Payment methods, Storefront content, Alerts, Appearance, good editor and order editor screens. No script change. Details in D-080. **Owner check:** on iPhone, scroll a long form and see Save float above the tab pill, then settle at the end (light and dark, larger text); on a computer, Save stays top right while scrolling; change something, tap another tab, and see the prompt |
| UI-L10 | Pure neutral grays for the app chrome (no warm tint); the More tab renamed **Settings**, and its screen turned into a grid of link cards (icon, title, one-line description; one to three columns by screen width) with Devices in its own card | `src/logic/theme.ts`, `src/theme/generated/`, `src/admin/settings/MoreScreen.tsx`, `DevicesSection.tsx`, `BackToMore.tsx`, `src/admin/shell/AdminShell.tsx`, docs. Script 0.32.1 (theme code only). Details in D-081. **Owner check:** paste script 0.32.1; look at the storefront and admin in light and dark and see neutral grays; open Settings on a computer (cards in a grid) and on iPhone (one column, nothing covered by the tab pill) |
| SF-01 | Storefront header and logo: the baker uploads a logo (Settings > Storefront content); the storefront has a sticky header bar with logo, name and tab-style section links (a menu button on phones); **Featured items** comes before the Menu; more space on desktop; the logo is the tab icon, while the iPhone Home Screen icon stays the static opaque PNG (D-205) | `src/storefront/StoreHeader.tsx`, `NavDrawer.tsx`, `src/admin/settings/ShopLogo.tsx`, `apps-script/src/ShopPhotos.ts`, `src/components/useShopIcon.ts`, script 0.34.0 (paste, deploy). Details in D-084 and D-205. **Owner check:** upload a see-through PNG logo and check the tab icon; add a fresh Home Screen shortcut to check the static opaque icon |
| UI-L11 | Order detail redesign: filled status colors per stage (none use the accent), customer name as the title, one action row with ⋯ for less common steps, customer link buttons in Contact, sections grouped by space, two columns on wide screens | `src/admin/orders/OrderDetailScreen.tsx`, `OrderActions.tsx`, `OrderStatusBadge.tsx`, tests, docs. Details in D-085. **Owner check:** open an order in each status on iPhone and a computer, light and dark; Pending Deposit reads clearly; Mark as paid is under ⋯ before the deposit |
| BK-07 | Categories and tags: Settings > **Categories and tags** adds, edits, hides and orders both; the good editor's Category list has **Add new category…**, and goods get tag chips with **Add new tag…** and a **Show ingredients on the storefront** switch | `apps-script/src/SetupData.ts`, `Goods.ts`, `src/logic/schema.ts` (Tags tab, `tag_ids`, `show_ingredients`; schema 5), `src/admin/settings/CategoriesScreen.tsx`, `NameSheet.tsx`, `categoriesApi.ts`, `src/admin/goods/GoodEditorScreen.tsx`, script 0.35.0 (paste, deploy, run setup). Details in D-087. **Owner check:** on iPhone, add a category from a good's Category list and a tag from its Tags, in light and dark |
| BK-08 | Each good on its own page (`#/good/GOOD_ID`): photo, price, tags, description, when it's offered, quantity available, allergens, ingredient names (when **Show ingredients** is on), then options, quantity, note and Add; the Menu filters by category and by tags (all must match), with **Clear filters**, and keeps its filters and scroll spot when you come back | `src/storefront/GoodScreen.tsx`, `menu.ts` (`filterMenu`), `goodLabels.ts`, `GoodCard.tsx`, `Storefront.tsx`, `src/routes.tsx`, `apps-script/src/Storefront.ts` (tags and ingredient names), script 0.36.0 (paste, deploy). Details in D-089. **Owner check:** on iPhone, open a good from the menu, add it, and check you land back at the same spot; pick a category and a tag, open a good, go back and check the filters stayed; light and dark |
| BK-09 | Request bar: the floating request button is now a full-width bar (Mantine `ActionBar`) at the bottom of the menu and good pages with the item count, total, **View request**, **Submit request** and **Cancel** (asks first); a drop order gets its own row above it (**View order**, **Place order**) | `src/storefront/RequestBar.tsx`, `RequestSheets.tsx` (Cancel dialog), `Storefront.tsx`, `GoodScreen.tsx`, `Storefront.module.css`. No script change. Details in D-090. **Owner check:** on iPhone (Home Screen app too), add a good and check the bar sits above the home bar and never hides the footer; tap View request, Submit request, and Cancel (both Keep it and Yes); with a drop order and a request, check both rows; light and dark |
| DR-01 | Drop-led storefront: one drop at a time (overlapping dates refused); the drop leads the page with its own hero (name, dates, message, optional **drop photo**, **Shop the drop**); while it is open the page shows only its goods and its own **Featured items** (a **Feature it** switch per good); an upcoming drop gets a teaser; outside a drop every good offers **Message to order** (storefront Requests off by the `storefront_requests` setting) | `src/logic/drops.ts`, `apps-script/src/Drops.ts`, `Storefront.ts`, `OrderSubmit.ts`, `src/admin/drops/DropPhoto.tsx`, `src/storefront/DropHero.tsx`, `goodAction.ts`; script 0.37.0, schema 6 (paste, deploy, run setup). Details in D-088. **Owner check:** a test drop with and without a photo on iPhone, light and dark |
| DR-02 | **Drop colors**: a drop can have its own accent, background tint and button colors (**Use special colors for this drop** in the drop editor, with a preview). Before it opens only the storefront's top strip uses them; while it's open every customer page does; after the closing day or **End drop now** the shop's colors return. Admin and emails keep the shop's colors | `src/admin/settings/ColorChoices.tsx`, `src/admin/drops/DropColorChoices.tsx`, `dropForm.ts`, `apps-script/src/Drops.ts`, `Storefront.ts`, `Invoice.ts`, `src/theme/ShopThemeProvider.tsx` (`useDropTheme`), `src/storefront/Storefront.tsx`; script 0.56.0, schema 10 (paste, deploy, run setup). Details in D-131. **Owner check:** a test drop with colors on iPhone, light and dark: strip before it opens, whole site while open, back to normal after |
| SF-02 | Storefront hero image: Settings > Storefront content > **Hero image** adds, replaces or removes a wide photo across the top of the storefront; it shows by default and an open drop's hero takes its place | `src/admin/settings/ShopHero.tsx`, `settingsApi.ts`, `apps-script/src/ShopPhotos.ts` (`settings.uploadHero`, `settings.removeHero`), `src/logic/setupContracts.ts`; script 0.38.0 (paste, deploy). Details in D-091. **Owner check:** on iPhone, add a hero image and see it on the storefront in light and dark; open a test drop and see the drop's hero replace it |
| SF-03 | Shopping words on the storefront: customers see **Add to order**, **Your cart**, **View cart** and **Submit order** instead of "request"; "Request" stays the baker's status in the admin | `src/storefront/` (GoodScreen, RequestBar, RequestSheets, RequestScreen, Storefront, requestForm), `src/invoice/InvoiceScreen.tsx`, `src/logic/storefrontContracts.ts`, `apps-script/src/OrderSubmit.ts`; script 0.38.0. Details in D-092. **Owner check:** on iPhone in light and dark, add a good, tap View cart, Submit order, and read the checkout, "Order sent" and invoice pages |
| SF-04 | Storefront display switches: **Dark mode** and **High contrast** buttons in the storefront header, saved on the device; high contrast uses Chromagentic's high-contrast colors and follows the device's Increase Contrast setting until changed | `src/storefront/DisplayToggles.tsx`, `StoreHeader.tsx`, `src/theme/contrast.ts`, `ShopThemeProvider.tsx`, `shopTheme.ts`, `src/logic/theme.ts`, `contracts.ts`; script 0.44.0 (paste, deploy). Details in D-104. **Owner check:** on iPhone, tap both switches in light and dark and check the header still fits with a long shop name; turn on iOS Increase Contrast and see the storefront follow it |
| GD-01 | Remove good options: no option groups or choices in the good editor, storefront or order editor; a variant is its own good. Old orders keep their saved choice in `variant`; `options_json` stays in the Sheet unused | `src/logic/` (model, totals, availability, goodsContracts, orderContracts, storefrontContracts, schema), `src/admin/goods/goodForm.ts`, `src/admin/orders/` (orderForm, OrderEditorScreen), `src/storefront/` (GoodScreen, cart, RequestScreen, RequestSheets, requestForm, goodAction), `apps-script/src/` (Goods, Storefront, OrderSubmit, OrderEditor); script 0.39.0 (paste, deploy). Details in D-093. **Owner check:** on iPhone, open a good on the storefront and add it (no choices shown); open an old order that had a choice and see it still listed, then save it and check the choice and price stay |
| GD-02 | Good editor redesign: photo, name, description and category above hug-width tabs (beside the photo on wider screens); full-width Save pages; roomier Sale settings and Recipe cards with stronger headings; paired and three-across fields; "When it's available" as a segmented control (picker on phones); no chosen-date list (tap a day off, or Clear all dates); Save good stays on the Recipe tab, disabled while editing ingredients; small helper buttons; app-wide small outlined switch; size-follows-importance rule | `src/admin/goods/` (GoodEditorScreen, GoodSection, GoodEditor.module.css, RecipeTab, GoodPhoto), `src/components/` (EditPage.module.css, dates/DateRangePicker), `src/theme/` (mantineTheme, parts/controls.module.css), AGENTS.md, `mantine-ui` skill. Details in D-094. **Owner check:** on iPhone at 390px, light and dark: the editor layout, a switch on and off (outline visible, no dot), Replace photo and Add new tag are small but easy to tap, the "Offer it on" picker, tapping a chosen day takes it off; on a laptop, the fields sit beside the photo and tabs hug their labels |
| GD-03 | Help text under fields app-wide; good editor: Tags under Category, Allergens and Show ingredients on the Recipe tab, no Overview tab, Your notes hidden (kept in the Sheet) | `src/theme/mantineTheme.ts`, `src/admin/goods/` (GoodEditorScreen, GoodEditor.module.css, goodsViewParam). Details in D-095. **Owner check:** on iPhone and a laptop, light and dark: Sale settings fields line up in rows; help text reads under each field on other screens too (Settings, order form); Tags under Category; Allergens and the switch at the top of Recipe and saved by Save good |
| SF-05 | Good panel: **Allergens** always shows ("None" when empty); ingredient names sit in a closed **Ingredients** disclosure (still only for goods with **Show ingredients** on) | `src/storefront/GoodSheet.tsx`, `Storefront.test.tsx`. No script change. **Owner check:** on iPhone, open a good with and without allergens, and open its Ingredients; light and dark |
| SF-06 | The spreadsheet's file name never shows: the script can't read it, the shop name falls back to "Your shop", and setup no longer copies the file name into **Shop name** | `apps-script/src/` (Env, Google, Settings, Setup, DriveFolders, Storefront, Invoice, Notify) and tests; script 0.46.0 (paste, deploy). Details in D-111. **Owner check:** after deploying, check **Settings > Brand > Shop name**, then the admin top bar and a printout |
| SF-07 | News banner: text left-aligned with the page column, a **Close news** button at the far right; it slides shut (no page jump) and stays closed for that text in this tab | `src/storefront/Storefront.tsx` (AnnouncementStrip), `Storefront.module.css`, `Storefront.test.tsx`. No script change. **Owner check:** on iPhone and desktop, close the banner and watch the page slide up smoothly; light and dark |
| SF-08 | The phone menu (side panel from the header's menu button) has square corners; other sheets and dialogs keep theirs | `src/storefront/NavDrawer.tsx`, `Storefront.test.tsx`. No script change. **Owner check:** on iPhone, open the menu; light and dark |
| SF-09 | On the customer order page, the shop logo and name link back to the storefront | `src/invoice/InvoiceScreen.tsx`, `InvoiceScreen.test.tsx`. No script change. **Owner check:** open an order link on iPhone and tap the logo |
| SF-11 | A good with fewer left than its smallest order (minimum, step or most per order) says **Sold out** on its card, badge and Quantity available, never "Only 1 left" next to "Sold out" | `src/storefront/goodLabels.ts` |
| SF-10 | The admin header shows only the logo on phones when one is saved, with the shop name as its accessible text. Desktop keeps the logo beside the name; without a logo, the name always shows | `src/admin/shell/AdminShell.tsx` (+ `.module.css`, test). No script change. **Owner check:** open the admin with and without a logo in iPhone Safari and the Home Screen app, light and dark, including larger text; check the header controls stay reachable and the notch stays clear. Desktop still shows the name |
| UI-H1 | One H1 per admin page (page title), section titles H2; heading sizes grow on larger phones, tablets and desktops | `src/theme/design.css`, `src/components/EditPage.tsx`, `ScreenPlaceholder.tsx`, `src/admin/shell/AdminShell.tsx`, admin screens. Details in D-096. **Owner check:** at 390 px, on a tablet and on a 1200 px+ desktop, light and dark: page titles are the largest text and step up in size; card titles stay modest; the shop name in the top bar still looks right and fits |
| UI-T01 | Background tint: Settings > Appearance > **Background tint** picks a barely visible tint for backgrounds, cards and borders, separate from the accent (ready-made tints or any color; None for pure gray); default Warm; buttons never change | `src/logic/theme.ts`, `src/logic/schema.ts`, `src/admin/settings/AppearanceScreen.tsx`, `apps-script/src/` (Theme, Settings, Invoice, Notify, Storefront); script 0.40.0 (paste, deploy). Details in D-097. **Owner check:** on iPhone in light and dark, try each ready-made tint and a custom color in the preview, check text stays easy to read and buttons don't change, save one and check the storefront and an invoice |
| UI-T02 | Button color: Settings > Appearance > **Button color** lets the baker keep their exact accent on buttons in light mode, dark mode or both (**Adjusted** or **My color**); button text still switches between dark and light to stay readable | `src/logic/theme.ts`, `src/logic/schema.ts`, `src/admin/settings/AppearanceScreen.tsx`, `apps-script/src/` (Theme, Settings); script 0.45.0 (paste, deploy). Details in D-108. **Owner check (iPhone, light and dark):** pick a yellow accent, set Light mode buttons to My color, check the preview, save, then look at the storefront and admin buttons and their text in both modes |
| UI-T03 | Brand page: Settings > Storefront > **Brand** holds the logo, shop name, Our story (renamed from About your shop) and its photo, contact and social links, moved out of Storefront content | `src/admin/settings/BrandScreen.tsx`, `StorefrontContentScreen.tsx`, `MoreScreen.tsx`, `src/routes.tsx`. No script change. Details in D-110. **Owner check (iPhone, light and dark):** open Brand, change the shop name and a link, save, and check the storefront |
| UI-T04 | Tab bar above the loading overlay: on phones the bottom tab bar now stays on top of the blurred loading cover instead of under it | `src/admin/shell/AdminShell.module.css` (footer layer 160: above the loading cover at 150, below sheets and dialogs at 200). **Owner check (iPhone):** open a slow page or save, and check the tab bar stays sharp and tappable |
| UI-SP01 | Section gap: major sections of related content are spaced about 3 times the default (48 px, 32 px on phones), stacked and side by side, on every screen that needed it; the rule is in AGENTS.md and the `mantine-ui` skill | `src/theme/mantineTheme.ts` (`section` spacing), `EditPage.module.css`, order details, order editor, Orders tab, good and drop editors, Schedule and its day sheet, Print, Settings pages, Appearance, invoice, storefront, request form, good sheet; no script change. Details in D-109. **Owner check (iPhone and a wide screen, light and dark):** open an order's details, a good, a drop, Schedule (tap a day), Print, each Settings page, Appearance, the storefront, a good's panel, the order form and an invoice, and check sections stand apart while the parts inside each section stay close |
| UI-SY01 | Saves show up right away: every screen and every open tab reloads after a save, the open storefront checks every 30 seconds, and one saved message says **Updating your storefront…** then **Your storefront is up to date.** | `src/logic/actionKinds.ts`, `src/api/client.ts` (`onShopAnswer`), `src/admin/shell/LiveUpdates.tsx`, `src/components/OtherTabSaves.tsx`, `src/components/savedToast.ts`, `src/AppProviders.tsx`, `src/storefront/storefrontApi.ts`, the admin screens' saved messages; no script change. Details in D-114. **Owner check (iPhone and a computer, light and dark):** with the storefront open in a second tab and on your phone, change a good's price in admin; the message should go from Updating to up to date within a few seconds, the second tab should change right away and the phone within 30 seconds. Save twice quickly: still one message |
| BUG-H01 | New hero, Our story and logo photos show up after upload: the preview shows "Getting your photo ready…" and tries again while Drive prepares the photo. The storefront no longer breaks on a storefront copy saved on the device by an older version (missing fields are filled in) | `src/components/DrivePhoto.tsx`, `src/admin/settings/ShopHero.tsx`, `src/admin/settings/ShopLogo.tsx`, `src/storefront/storefrontApi.ts`. No script change. **Owner check:** upload a new hero image, see the waiting note then the photo; open the storefront and check it loads |
| BUG-D01 | A drop ended early with End drop now opens again when the baker changes its open or close day, or taps **Reopen drop** on its page | `src/admin/drops/dropForm.ts`, `src/admin/drops/DropEditorScreen.tsx`. No script change. Details in D-106. **Owner check:** open the closed drop, move Orders close to a future day, save, and check it shows Open in Drops and on the storefront |
| SF-AF01 | The storefront's request bar is a Mantine Affix that slides up from the bottom when the cart or a drop order gets its first item, and slides away when emptied | `src/storefront/RequestBar.tsx`, `src/storefront/Storefront.module.css`. No script change. **Owner check:** on iPhone, add a good and watch the bar slide up clear of the home bar; cancel and watch it slide away; light and dark |
| SF-SH01 | Storefront shadows: the request bar casts a soft shadow upward onto the page, and the sticky header's shadow fades in once the customer scrolls (none at the top of the page) | `src/storefront/StoreHeader.tsx`, `src/storefront/RequestBar.tsx`, `src/storefront/Storefront.module.css`. **Owner check:** on iPhone in light and dark, scroll the storefront and watch the header shadow fade in and out; add a good and check the bar's shadow shows above it |
| BUG-G01 | A good's new photo showed as broken in the good editor and on the Goods list until reload (Drive needs a few seconds after upload). Both now use `DrivePhoto`, which waits and retries. The Featured star now has a tooltip saying what it does | `src/admin/goods/GoodPhoto.tsx`, `src/admin/goods/GoodsScreen.tsx`, `src/components/DrivePhoto.tsx`. **Owner check:** upload a photo to a good and see "Getting your photo ready…" turn into the photo; hover the star on the Goods list to read its tooltip |
| UI-S01 | Settings links grouped under Selling, Messaging, Storefront and Admin headings (D-105); Devices and the app version move into Admin | `src/admin/settings/MoreScreen.tsx`, `src/admin/settings/DevicesSection.tsx`. **Owner check:** open Settings on iPhone and a wide screen, in light and dark, and check each link is under the heading you'd expect |
| SC-01 | Schedule split into **Calendar** and **Drops** pages (Drops leaves Settings; old links still work). Calendar gets a Calendar/List switch: the List view shows unfinished orders by due date with overdue on top and drop pickups under their day. Day cells show colored counts, full and blocked days, and a dot on drop pickup days; the day sheet lists that day's orders and drop | `src/admin/schedule/` (`ScheduleScreen.tsx`, `ScheduleList.tsx`, `ScheduleHeader.tsx`, `scheduleGroups.ts`), `src/admin/orders/OrderRow.tsx`, `src/components/dates/MonthCalendar.tsx`, `src/admin/drops/DropsScreen.tsx`, `src/admin/shell/SideNav.tsx`, `src/routes.tsx`, `MoreScreen.tsx`; no script change. Details in D-107. **Owner check (iPhone, light and dark):** switch Calendar and List; tap a busy day and open an order from its sheet; check a drop's pickup day has a dot; go Schedule → Drops and open a drop; open an old Drops bookmark |
| SF-R01 | Storefront revamp: News banner as a thin accent strip at the very top; split hero with the tagline as the heading, the shop name above it, See the menu and Our story buttons and quick facts; larger, calmer section headings with small labels and more space; good cards with a square photo, short description and price line (3 across on tablets and up); menu search with counts on the category chips; Policies and FAQ in their own full-width bands (Policies hides when left blank); Contact in the footer; "Have something special in mind?" panel | `src/storefront/` (Storefront, StoreHero, StoreHeader, GoodCard, DropHero, menu, Storefront.module.css), `src/theme/fonts.css`, `src/admin/settings/StorefrontContentScreen.tsx`. No script change. Details in D-098. **Owner check:** on iPhone at 390 px and a laptop, light and dark, with and without a tagline, cover photo and banner: the hero reads well and the photo sits on top on the phone; chips scroll sideways; search "pie", open a good, go back and the search is kept; open a test drop and see its hero lead the page; try a larger iOS text size |
| SF-R06 | Storefront content edits everything the new storefront shows: headline and description at the top, show or hide the quick facts, days ahead to order, the special request panel's switch and wording, and the Our story photo | `src/admin/settings/` (StorefrontContentScreen, ShopHero, settingsApi), `src/storefront/` (StoreHero, Storefront), `src/logic/` (schema, storefrontContracts, setupContracts), `apps-script/src/` (Settings, Storefront, ShopPhotos, Main); script 0.41.0 (paste, deploy). Details in D-099. **Owner check:** on iPhone in light and dark, change the headline and description, turn each quick fact off, change the days ahead (and see the switch label and the Schedule follow), reword and then turn off the special request panel, add and remove an Our story photo; check each on the storefront |
| EM-01 | Branded emails: every subject starts with the shop name ("Annathan Farms: Invoice 2026-0006"); one shared, table-based layout in the storefront colors, fonts and spacing, with dark mode where the mail app supports it; shop name on top, logo, contact, social links and "Questions? Just reply" at the bottom. New **Settings > Messaging > Emails** page: header style, header color, button color, background (theme swatch or custom color) and sign-off, with a live light/dark preview and **Send me a test email** | `src/logic/email.ts`, `apps-script/src/Notify.ts`, `src/admin/settings/EmailsScreen.tsx`, `emails.test`, script 0.47.0, D-112 |
| AL-02 | Telegram phone alerts removed; alerts are email only. `setup` takes out the old Telegram Settings rows (schema version 7) | `apps-script/src/Alerts.ts`, `src/logic/alertContracts.ts`, `src/logic/schema.ts`, `src/admin/settings/AlertsScreen.tsx`, D-113 |
| OR-02 | **Text a reminder** on an order's page when the deposit isn't paid, money is still owed, the date is within 2 days or has passed; opens Messages with the reminder filled in and shows why | `src/logic/reminders.ts`, `src/admin/orders/OrderDetailScreen.tsx`, D-113 |
| OR-03 | **Payment hasn't arrived** on an order the customer marked as paid: clears the flag so their invoice asks for payment again, and can email them | `apps-script/src/Payments.ts`, `src/admin/orders/OrderActions.tsx`, `src/logic/email.ts`, D-115 |
| OR-04 | Editing an order whose invoice was sent can email the customer the updated invoice, listing what changed | `src/logic/orderChanges.ts`, `apps-script/src/OrderEditor.ts`, `src/admin/orders/OrderEditorScreen.tsx`, D-115 |
| SF-R07 | The baker sets the **Shop name** in Storefront content; the admin header, printouts, storefront, invoices and emails all use it instead of the spreadsheet file name | `src/admin/settings/StorefrontContentScreen.tsx`, `apps-script/src/` (Settings, Main, Storefront, Invoice, Notify); script 0.42.0 (paste, deploy). Details in D-100. **Owner check:** change the shop name, save, and see it in the admin header, a printout, the storefront and an invoice |
| SF-R08 | Drops fit the new storefront: an open drop takes over the split hero (dates as quick facts, drop photo or cover); an upcoming drop gets a slim Coming soon section; the News strip shows an automatic drop line unless the baker wrote her own; a drop's menu can be searched and filtered | `src/storefront/DropHero.tsx`, `Storefront.tsx`; no script change. Details in D-101. **Owner check (iPhone, light and dark):** open a drop and check the hero, dates and Shop the drop button; set a drop to upcoming and check Coming soon; add your own News and check it replaces the automatic line |
| SF-R09 | Tapping a good opens a side panel from the right instead of a new page; the cart uses the same panel. The panel is large, with double padding inside from tablet size up. The panel's title and its Add or Submit buttons stay put while the details scroll | `src/components/SidePanel.tsx`, `src/storefront/GoodSheet.tsx` (was `GoodScreen.tsx`), `RequestSheets.tsx`, `Storefront.tsx`, `GoodCard.tsx`, `src/routes.tsx`, `mantineTheme.ts`; no script change. Details in D-102. **Owner check (iPhone, light and dark):** tap a good and check the panel clears the notch and home bar; swipe back or tap outside to close it; open a good with a long description and check Add to order stays visible; open the cart with many items and check Submit order stays visible; open an old good link from a text message; on an iPad or computer, check the wider panel and its roomier padding |
| SF-R03 | Storefront **Gallery**: 3 to 6 photos before the FAQ, each named after a good (its own photo or a new upload), managed in Storefront content > Gallery with move up and down and remove; hides photos of goods no longer on the menu and the whole section below 3 | `src/admin/settings/` (GallerySection, galleryApi), `src/storefront/Storefront.tsx`, `src/logic/galleryContracts.ts`, `apps-script/src/Gallery.ts`; schema 8, script 0.48.0 (paste, deploy, run `setup`). Details in D-116. **Owner check (iPhone, light and dark):** add 3 photos (one from a good, one uploaded), reorder, archive one good and see the gallery hide until you add another |
| SF-R10 | **Customer reviews**: a Write a review button on the storefront (1 to 5 stars, 5 by default, name, review); the baker gets an email and sees every review on Settings > Reviews, best stars first; Show on storefront (up to 6), Delete, and a Take reviews switch | `src/storefront/` (ReviewForm, Storefront), `src/admin/reviews/`, `src/logic/reviewContracts.ts`, `apps-script/src/` (Reviews, Alerts, Storefront); schema 8, script 0.48.0. Details in D-116. **Owner check (iPhone):** send a review from the storefront, check the email arrives, show it and see it on the storefront, then delete it; turn Take reviews off and see the section go |
| PERF-01 | Faster page switching: a thin progress line at the top when a page takes over 0.15 s to open; a bakery loader (carrot, wheat, egg, bread, cake) on the admin's very first open only; the admin quietly downloads every screen's code after its lists; the storefront quietly downloads the good panel and order form once the menu shows; card and thumbnail photos load smaller (640 px and 200 px). Storefront to order form went from about 0.6 s to under 0.03 s on a slow phone connection. Details in D-117 |
| SF-12 | Shop location in the hero: **Show your location** under Settings > Storefront content > Top of your storefront adds a map pin and the baker's town (like Prescott Valley, AZ) to the quick facts on the shop and drop heroes. Off by default. Script 0.49.0. Details in D-118 |
| BUDGET-01 | Admin and storefront first-load size limits raised to 240 KB so the site deploys again (admin was 231.5 KB, storefront 226.6 KB). Details in D-119 |
| DRIVE-01 | Tidier Drive folders: "BakeDesk - {shop name}" (renamed with the shop name) holding **Goods/{good}/** (recipe Doc, plus **Photos/**; renamed with the good), **Customer inspiration/{order number}/**, **Storefront/** (logo, hero, Our story) with **Drops/** and **Gallery/**, and **Backups/**. Only one of each folder is made, so no more two "Photos" folders. New files only; existing files stay put | `apps-script/src/DriveFolders.ts` and its callers, `Goods.ts`, `Settings.ts`, `src/logic/schema.ts` (Goods `folder_id`, `photos_folder_id`; schema 9); script 0.50.0 (paste, deploy, run `setup`). Details in D-120. **Owner check:** upload a good photo and make a recipe, upload a hero and a drop photo, place a test order with an inspiration photo, rename a good and the shop, then check the folders in Drive |
| SF-13 | Phone hero photo goes edge to edge: below tablet width the store and drop hero photo has no side margin and square corners, touches the header bar, and is a fixed 20rem tall, cropped to fill (zoomed in, never shrunk). The corners and margins ease over 0.3 s when the window crosses tablet width (no motion with Reduce Motion on) | `src/storefront/Storefront.module.css` only; no script change. Details in D-121. **Owner check (iPhone, light and dark):** with a cover photo and with an open drop photo, the photo reaches both screen edges and the header with square corners; turn the phone sideways and check it still reaches past the notch; on a laptop drag the window across 768 px and see it ease |
| CAL-01 | Google Calendar sync: **Settings > Google Calendar** puts Confirmed, Paid and Complete orders and drops on a separate BakeDesk calendar (or the main one). Timed pickups and deliveries are Busy for an hour; orders with no time and drop windows are Free all-day reminders; a drop's pickup day is Busy. No phone numbers or money in events. Syncs after changes, every morning, and on **Sync now**. Off by default | `src/logic/calendar.ts`, `calendarContracts.ts`, `apps-script/src/Calendar.ts`, `Google.ts`, `appsscript.json` (calendar permission), `src/admin/settings/CalendarScreen.tsx`; script 0.51.0 (paste script and `appsscript.json`, run `authorize`, deploy). Details in D-122. **Owner check (iPhone, light and dark):** turn sync on, check a timed order shows Busy and a drop window shows Free in Google Calendar, edit an order's time and tap **Sync now**, switch to the main calendar and back, turn it off and see BakeDesk's events go |
| CAL-02 | Delivery routes: each day's deliveries in the shortest driving order from the pickup address and back, using Google Maps. The day's **Deliveries** calendar event lists stops in that order with a directions link; on the Schedule, a day with deliveries has **Plan delivery route** with numbered stops and **Open directions** (split into parts of 3 stops on long days). Falls back to time order if Google can't sort them | `src/logic/route.ts`, `routeContracts.ts`, `apps-script/src/Route.ts`, `Google.ts` (Maps, cached 6 hours), `src/admin/schedule/DeliveryRoute.tsx`; script 0.51.0. Details in D-122. **Owner check (iPhone):** with a pickup address set and 2 or more confirmed deliveries on one day, tap the day, tap **Plan delivery route**, check the order makes sense, and tap **Open directions** to open Google Maps |
| UI-LD01 | Whole-page loading shows the bakery loader instead of grey skeleton blocks: the storefront, order form and order (invoice) page cover the screen with it ("Getting the menu ready…", "Getting the order form ready…", "Finding your order…"), and admin pages show it in the page area ("Just a moment…"). It fades in after 0.3 s so quick pages don't flash it. Skeletons stay only for parts of a page that is already open (FAQ list, print report, delivery route, a day's orders, recipe preview, gallery) | `src/components/BakeryLoader.tsx`, `src/routes.tsx`, `src/storefront/`, `src/invoice/`, 21 admin screens; no script change. Details in D-123. **Owner check (iPhone, light and dark):** reload the storefront with a slow connection and see the loader instead of grey blocks; open an invoice link; on admin open Goods, an order and a Settings page after a fresh sign-in |
| HANDOFF-01 | Move the shop to the baker's Google account, and let a second account sign in: a private `admin_emails` row in Settings lists extra Google accounts allowed into admin (besides the account the script runs as); up to 6 devices stay signed in (was 3); sign-in screen wording updated. `docs/SETUP.md` gains "Move the shop to another Google account" (build as her, add your email, update `SHOP_URL`, switch off the old test shop) | `apps-script/src/Auth.ts`, `src/logic/schema.ts`, `src/admin/auth/SignInScreen.tsx`, `docs/SETUP.md`; script 0.52.0. Details in D-124. **Owner check (laptop and iPhone, light and dark):** follow the move steps, sign in with her account and with yours, check a third account is refused, pair both iPhones |

## Next

### T0-03 Cold-start test (owner)
- **Goal:** prove a fresh agent can work from `AGENTS.md` and the skills alone.
- **How:** start a new agent session with only the repo and the card "Add a Settings key and show it under More". Compare the result and its session report with the rules.
- **Acceptance:** the change follows the rules and the report is filled in. If not, fix `AGENTS.md` or the skills, not the code.
- **Human check needed:** yes, the owner reviews `AGENTS.md` and the skill list.
- **Depends on:** T0-01.

### P0-S1 Script round trip
- **Goal:** confirm the site can call a shop script from iPhone Safari and the installed app.
- **Spec:** 02, 06, 12. **Skills:** `apps-script-endpoint`, `ios-pwa-check`.
- **How:** deploy `dist-script/shop.gs` to a test Sheet (Execute as: Me, Access: Anyone), set it as `SHOP_URL` in `.env.local` and open `#/admin`.
- **Acceptance:** `ping` succeeds with no CORS errors in both. Result logged in `DECISIONS.md`.
- **Human check needed:** yes, on the owner's iPhone. **Depends on:** none.
- **Status (Nov 30):** `ping` works from the deployed site in Chrome on the iPhone, the installed app and the desktop browser. Still to confirm: iPhone Safari.

### P0-S2 Google sign-in
- **Goal:** pick a sign-in path that survives relaunch in the installed app.
- **Spec:** 05, 12. **Skills:** `security-review`.
- **Acceptance:** sign-in works in Safari and the installed app; the session survives relaunch; the pairing code works; `Session.getEffectiveUser().getEmail()` returns the owner inside the web app.
- **Human check needed:** yes; needs the `GOOGLE_CLIENT_ID` repository variable (see `docs/SETUP.md`). **Depends on:** P0-S1.
- **Status (Nov 30):** sign-in works on the deployed site and in the installed app (script 0.2.4), and `getEffectiveUser()` returns the owner. The owner confirmed the session survives closing and reopening the installed app. Still to confirm: a pairing code works on the iPhone.

### P0-S3 Push
- **Goal:** choose ntfy or OneSignal web push as the default alert method.
- **Acceptance:** a test alert reaches a real iPhone and taps through to a deep link. **Human check needed:** yes.

### P0-S4 Printing
- **Goal:** confirm `window.print()` and Save as PDF from the installed app, portrait and landscape, with the app in dark mode.
- **Acceptance:** a readable black-on-white printout with repeating header rows. **Human check needed:** yes.

### P0-S5 Drive assets
- **Goal:** choose a Drive image URL style and confirm uploads and Doc export.
- **Acceptance:** one URL style loads reliably in the installed app; a 1,600 px base64 JPEG uploads through `doPost`; a Doc exports to HTML. **Depends on:** P0-S1.
- **Status:** photo part done (2026-11-30): uploads work, and both link styles load in the Home Screen app, so the app keeps Style A (`drive.google.com/thumbnail`). The Doc export is built in P3-T01 part 3; the owner checks the recipe preview on the iPhone.

### P0-S6 Owner setup run-through (owner)
- **Goal:** time setup by following `docs/SETUP.md`. **Acceptance:** under 15 minutes, friction noted. **Depends on:** P0-S1.

### P0-S7 Bundle check in Apps Script
- **Goal:** confirm Zod and Chromagentic run inside Apps Script.
- **How:** paste the `build:script` output (with `buildShopTheme` added in P2) into a test project; time a cold and a cached theme build.
- **Acceptance:** `doGet` and `doPost` work; `buildShopTheme('#4F5D2F')` matches Node exactly; under 1 second cold. Otherwise use the S7 fallback in plan Section 12.
- **Depends on:** P0-S1.
- **Status:** done. Same colors as Node; first build 220 ms, from cache 45 ms; the 1 MB script pastes fine (D-026).

### P0-S8 Mantine and the storefront budget
- **Goal:** decide how the storefront and invoice pages meet their budget (D-017).
- **Today:** about 181 KB gzipped JS against 120 KB; CSS 41 KB.
- **Try in order:** `zod/mini`; move `ModalsProvider` and `DatesProvider` into admin routes; per-component Mantine CSS; then ask the owner whether to raise the budget.
- **Acceptance:** a recorded JS and CSS budget, enforced by `tools/check-budget.ts`. **Stop and ask** if 120 KB cannot be met.
- **Status:** done. The owner set 185 KB, now enforced; moving `ModalsProvider` to admin brought the storefront to 172 KB (D-027).

### P1-T07 Google sign-in, session and pairing ✅ Done
- **Goal:** the baker signs in with Google and stays signed in; a pairing code moves the session into the installed app.
- **Spec:** 05, 08, 11. **Skills:** `admin-screen`, `security-review`.
- **Acceptance:** plan Phase 1 "Done when": signs in and shows an empty Orders screen. Admin screens show only the sign-in screen until signed in; the storefront and invoice never need sign-in.
- **Note:** the shop script checks the sign-in token's `aud` against the client ID, so `npm run build:script` must read `VITE_GOOGLE_CLIENT_ID` (or the script reads a script property) and the owner re-pastes the script after setting it.
- **Depends on:** P0-S2. **Stop and ask** before changing anything in Section 5.
- **Done:** `auth.login`, `auth.pairRedeem` (public) and `auth.session`, `auth.logout`, `auth.pairCreate` (need a session) in the shop script; sign-in screen, admin gate, and Devices under More. Owner check on a real iPhone still to do (see the session report). Covers the session check part of P2-T03.

### P1-T08 Install banner ✅ Done
- **Goal:** on admin routes in Safari, a dismissible "Tap Share, then Add to Home Screen" banner, hidden when standalone and never on storefront or invoice routes.
- **Spec:** 11. **Skills:** `admin-screen`, `ios-pwa-check`.
- **Done:** `InstallBanner` in the admin frame, shown only on iPhone or iPad in Safari after sign-in; 'Got it' hides it for good on that device. Text also points to Pair a device. `ios-pwa-check` skill written. Owner check on a real iPhone still to do.

### P1-T09 Offline banner and persisted cache ✅ Done
- **Goal:** read-only offline mode from the persisted TanStack Query cache, with an offline banner.
- **Spec:** 11. **Note:** needs new packages (a TanStack persister); log them in `DECISIONS.md`.
- **Done:** `@tanstack/react-query-persist-client` with our own persister on `src/storage.ts` (D-024); saved for 7 days, cleared by a new version or sign-out; never saves the session check. `OfflineBanner` and `useOnline()` in `src/components/`; Pair a device is off while offline.

### P1-T10 Tab bar icons ✅ Done
- **Goal:** icons on the bottom tabs. Needs an icon source; pick a free icon set or inline SVGs and log it.
- **Done:** Tabler icons above each label (D-025).

### P1-AUDIT Sign-in and setup audit fixes ✅ Done
- **Goal:** fix the findings in `.impeccable/audit/2026-11-30T18-10-13Z__src-admin.md` that fit Phase 1.
- **Done:** no "Phase N" words in the app; standalone pages have an h1; plainer "This site isn't linked to your shop yet" copy; View storefront moved to the admin header; sign-out asks first; the pairing code has a Copy button and a live countdown; Orders shows a "Getting your shop ready" checklist until the shop script says setup is complete.
- **Not done, owner decision needed:** "Signed in as (email)". The shop script never sends the owner's email back (security rules), so showing it means changing that rule.

### GOODS-DELETE-01 Delete archived goods and boxes ✅ Done
- **Problem:** goods and boxes could only be archived, never deleted.
- **Done:** an archived good or box shows a **Delete** card at the bottom of Sale settings; it asks first, then removes it (D-141). The script (0.61.0, `apps-script/src/DeleteGood.ts`) refuses one still in a box, a drop that isn't over, or an unfinished order, and sends its photo and recipe Doc to the Drive trash. Tests in `DeleteGood.test.ts` and `Goods.test.tsx`.
- **Owner check:** paste script 0.61.0 and deploy. On iPhone, in light and dark mode: archive a test good, save, delete it, and confirm it leaves Goods and its photo is in the Drive trash.

### FIX-LEAVE No "Leave without saving?" after Save ✅ Done
- **Problem:** saving a change to a good, drop or order asked "Leave without saving?" even though the save went through. Save marked the form saved and moved to the list in the same moment, before the leave check caught up.
- **Done:** moves right after Save carry `AFTER_SAVE` (`src/components/EditPage.tsx`), and the leave check lets them through. Back with unsaved changes still asks. Tests in `EditPage.test.tsx` and `Goods.test.tsx`.

### P1-T11 Remaining skills ✅ Done
- **Goal:** write the skills not yet created: `sheet-schema-change`, `storefront-and-invoice`, `print-report`, `drive-and-docs-assets`, `security-review`, `onboarding-docs` (owner setup guide). Write each one just before the first card that needs it.
- **Done:** all six written in `.claude/skills/` and listed in `AGENTS.md`. Update each one when its first card starts if the code has moved on.

### DRIVE-02 Tidy existing Drive files (needs owner OK)
- **Why:** DRIVE-01 puts only new files in the new folders. Photos and recipes made before script 0.50.0 stay in the old Photos and Recipes folders.
- **Do:** an opt-in **Tidy my Drive folders** button that moves (never copies or deletes) each good's photo and recipe, the logo, hero, Our story, drop, gallery and inspiration photos into the new folders, then trashes the old folders only if they are empty. Links keep working because file IDs don't change.
- **Ask first:** this moves the baker's existing Drive files (AGENTS.md: stop and ask).

## Baker feedback (from Bakesy)

From the baker's interview (D-074). Protect `docs/BAKER_MUST_KEEP.md` in every card. Each card lists open questions; ask the owner at the start of the card.

BK-01 and BK-02 are done (see Done).

### BK-02 Drops (pre-orders)
BK-02 is done (see Done).

### BK-03 Storefront as a gallery when ordering is closed
BK-03 is done (see Done).

BK-04 is done (see Done).

### BK-05 Clearer "when it's available" for goods
BK-05 is done (see Done).

### BK-06 Sold-out alert to the baker
BK-06 is done (see Done).

### BK-07 Categories and tags
BK-07 is done (see Done).

### BK-08 Each good on its own page, and menu filters
BK-08 is done (see Done).

### BK-09 Request bar
BK-09 is done (see Done).

## Later phases (stubs)

| ID | Title | Depends on |
| --- | --- | --- |
| P5-T01 | Storefront (all Section 10.1 sections) and request form with abuse protection | P0-S8, P3-T01, P3-T06 |
| P7-T01 | Owner setup guide with screenshots, setup error messages, update checker, `CHANGELOG.md` | P2-T01 |
| P8-T01 | Extras by value (Section 12, Phase 8). "Instant-invoice goods" is replaced by Drops (BK-02, D-074) | P5-T04 |
| UI-L02 | Inputs and forms restyle: inputs, switches, segmented control, shared `Field` row (evaluation 8.4) | UI-L01 (owner keeps Mantine) |
| UI-L06 | Import only the Mantine CSS files in use instead of `styles.layer.css`; record CSS size before and after; check every screen in a browser for missing styles (D-071) | UI-L01 |
| UI-L03 | Feedback and overlays restyle: alerts, toasts, dialogs, confirm, sheets; decide swipe-to-close (evaluation 8.5) | UI-L01 |
| UI-L04 | Layout pass: `Page`, `Section`, `GroupedList` parts; remove hand-set spacing on every screen | UI-L02, UI-L03 |
| UI-L05 | Update spec 14, the `mantine-ui` skill and AGENTS.md for the design layer | UI-L04 |
| UI-L08 | Desktop follow-ups from the D-076 review: Orders list and order details side by side on wide screens; request form with the request summary beside the form on desktop; keyboard shortcut to save in the editors | UI-L07 |
| UI-S01 | Only if UI-L01 fails: switch to shadcn/ui following evaluation Section 9 (needs package and budget approval first) | UI-L01 (owner chooses shadcn) |
| SF-R02 | Subscribe for drops: customers leave an email on the storefront to hear about new drops; the baker taps a button to send the news; over Google's daily email limit it sends today's share and the rest the next day, keeping a reserve for order emails. Open question: double opt-in (D-098 follow-up) | SF-R01 |
| SF-R04 | Accepted payments strip (Venmo, Cash App, PayPal, Zelle) on the storefront | SF-R01 |
| SF-R05 | Baker-chosen badges on good cards (for example "New" or "Best seller") | SF-R01 |
| Idea | Add-ons as goods of their own, chosen per good, with suggestions such as a discount for 3 or more (owner, P5-T02; replaces question price add-ons) | P5-T02 |
