# Changelog

## Several authors on the blog (BLOG-AUTHORS-01)

- **Add each person who writes for your blog.** Under the blog admin's **Settings > About the author**, tap **Add author** and give them a name, a few words and, if you like, a photo.
- **Pick who wrote a post.** Once you have an author, the post editor has an **Author** menu. Readers see that person's name and photo at the top of the post, and their About the author section under it.
- **A new post starts with the author you last picked on that device.** Posts you already saved keep the author they have.
- **Your existing About the author section is now the default author.** Posts with no author picked still show it, so nothing changes until you pick someone.
- **Deleting an author** first tells you how many posts it changes. Those posts go back to the default author; the writing stays.
- **Update the shop script to 0.132.0.** No setup run is needed.

## A new landing page for blog readers and neighbors (LANDING-01)

- **`annathanfarms.com` no longer looks like the shop.** It opens with one wide photo behind your logo and its own headline, then two equal buttons: **Read the blog** and **Visit the farmstand**.
- **The three newest blog posts are on the page**, with **See all posts**. Before your first post it says what the blog is.
- **The farmstand has its own section for neighbors**, with whether it's open, three goods and **View all farmstand items**. About and your contact details follow.
- **The landing page stays put while a drop is open.** A line at the very top names the drop, with **See the drop**. It used to send everyone to the shop, blog readers too.
- **You write it.** Set the headline, words and photo under **Settings > Storefront content > Landing page**. It works before you add a photo, with example words.
- The gallery, the short menu and the farmstand strip are no longer on the landing page. They're still on the shop.
- **Links to the shop's farmstand now open right at that section**, and sharing `annathanfarms.com` shows the landing page's own words and photo.
- **Update the shop script to 0.131.0.** No setup run is needed.

## No menu link is marked while you're in the hero (NAV-04)

- **At the top of a page, none of the menu's section links look selected.** Before, the first one did (like Farmstand on the farmstand page), as if you were already there. Each link is marked once you scroll or jump to its section.
- While a drop is open, the farmstand page has no hero and starts right in Farmstand, so Farmstand is still marked there. No shop script update is needed.

## Pickup and delivery in Ordering rules (DELIVERY-02)

- **Your pickup address and delivery settings are now in Settings > Ordering rules**, with pausing orders and blocked days. The separate Pickup and delivery page is gone.
- **The switch that shows “Pickup only” on your storefront now sits under Offer delivery.** Its words change as soon as you turn delivery on or off. No shop script update is needed.

## Delivery, a private pickup address, and thank-you emails (DELIVERY-01)

- **You can offer delivery.** Under **Settings > Ordering rules**, draw the area you deliver to, block out spots that are hard to reach, and set a fee, a limit and friendly delivery notes. Each drop can use those or have its own.
- **Customers check their address before choosing delivery.** If you don't deliver there, they can still choose pickup. They can change the address on the last screen.
- **Your pickup address is no longer on the website.** Customers get it, with a maps link and your pickup instructions, only once a pickup order is paid in full.
- **A thank-you email goes out the morning after pickup or delivery**, with a **Leave a review** button and a small tip line. You write the words under **Settings > Emails**. It's off until you turn it on.
- **Orders you enter can have a delivery fee**, and goods can be marked **Hand to customer in person**.
- **Update the shop script to 0.130.0 and run `setup` once.** Test an address before you turn delivery on.

## Change or delete several blog posts at once (BLOG-BULK-01)

- **The blog admin's Posts page has a new Select button**, like Goods in the shop admin. Tick posts or tap **Select all shown**, then open **Actions** to publish, schedule, set as draft or delete them together.
- **Schedule gives all the selected posts the same day and time.** They publish by themselves then.
- **Each action asks first.** Deleting shows how many posts and lists their titles under "These posts will be deleted".
- **Posts that can't change are left as they were**, and the page tells you which and why, such as a post with no writing yet.
- **Each post has a Delete post button at the bottom of its page, and each page has Delete page.** Our story can't be deleted, but you can set it as a draft to hide it.
- **Deleting is for good.** Photos that nothing else on the blog uses move to your Drive trash, where you can restore them for 30 days.
- **Update the shop script to 0.129.0.** No setup run is needed. With an older script these actions ask you to update.

## Pickup times, and emailing a drop's customers (DROP-PICKUP-01)

- **A drop can now have a pickup time or time range.** Fill in **Pickup from** and **Pickup until** under the drop's dates, or only Pickup from for one set time. Customers see it on the drop, at checkout, on their order page and in pickup emails.
- **Customers get a "Pickup is ready" email around 8 am on the drop's pickup day**, once their order is fully paid. It follows the **Pickup and delivery reminders** switch in Settings > Alerts.
- **A new Email customers button on each drop's page** sends a pickup reminder, a pickup is ready email or your own message, with any extra instructions you type. Everyone who has paid is ticked; untick anyone who shouldn't get it.
- **Nothing goes out until you've checked it.** After Send you see the full email, who gets it and how many emails you have left today, then Go back or send it.
- **Update the shop script to 0.128.0.** No setup run is needed. With an older script the times don't stay after saving and Email customers asks you to update.

## Roomier small cards with shorter photos (FS-DROP-03)

- **The small cards in the drop page's farmstand preview have the same inner spacing as the regular cards**, so the name and price no longer sit tight against the edges.
- **Their photos are now wider than tall (4:3) instead of square**, which makes the cards shorter so they stay quieter than the drop's own goods.

## An accent background for the blog's front page top (HOME-BG-01)

- **The blog admin's Home page has a new Accent background switch.** Turned on, the top of the blog's front page is filled with the same light accent color as the headings on posts and pages. It's a nice way to make the top stand out when it has no photo.
- It's off unless you turn it on, so the blog looks the same until then.
- **Update the shop script to 0.127.0.** No setup run is needed. With an older script the switch doesn't stay on after saving.

## The farmstand page during a drop starts with the farmstand (FS-PAGE-01)

- **While a drop is open, the farmstand page no longer has the big welcome section at the top.** It starts straight with the farmstand and its full list of goods.
- **Then comes the open drop, then About, then the footer.** The menu reads Farmstand, Drop, About, Contact, and Drop scrolls to the open drop section.
- The top banner and the drop page itself are unchanged.

## A smaller farmstand preview on the drop page (FS-DROP-02)

- **The drop page's Farmstand section now shows 3 goods on small cards**, so they don't compete with the drop's own goods.
- **The fourth spot is a filled View all farmstand items card** that opens the farmstand page. It's always there, even when the farmstand has only a few goods.
- **On phones the four sit in a 2 by 2 grid; on wider screens they sit in one row.**

## The farmstand is back on the drop page (FS-DROP-01)

- **While a drop is open, its page has a short Farmstand section again, where the farmstand used to be.** It says whether the farmstand is open and where it is, and shows up to 4 of its goods (ones still for sale first). A **See all … at the farmstand** button opens the farmstand page.
- **The drop page's menu has a Farmstand jump again** that scrolls to this section. The top banner still opens the farmstand page, as before.
- Drops set to hide the farmstand still show none of this.

## Separate menus for the shop and the blog (NAV-03)

- **The shop's menu only jumps around the page you're on** (Menu or Farmstand, About, Contact), then ends with **Blog**.
- **The blog's menu goes page to page:** Home, each category, then Our story. It no longer links to the shop.
- **The farmstand and drops show on the blog only in the footer.** The footer's "Shop" link is now **Farmstand**.
- **Every link between the shop and the blog opens in a new tab** and shows a small "opens another site" icon, so customers never lose their place. Links within one site stay in the same tab.
- **The blog's About, Our story and Privacy pages no longer have a "Visit the shop" link.**

## Preview a post before you publish it (PREVIEW-01)

- **New Preview button in the post editor.** It shows your post full screen, exactly as readers will see it, including changes you haven't saved yet.
- **Ad spaces show as empty boxes labelled "Ad space"**, so you can see where ads will go once they're on. Posts with No ads show none.
- **Nothing is published or saved by previewing,** and search engines never see it. Links in the preview are switched off; tap **Back to editing** to carry on.

## Blog saves keep going when you leave the page (SAVE-APP-01)

- **Publishing, switching to draft and other saves in the blog admin now finish even if you move to another screen.** The header shows "Saving…" until they're done, and you still see the "saved" message.
- **If a save fails after you've left the page,** a message says what didn't save and why, and stays until you close it.
- **The Posts list no longer shows a post's old state** when it loaded while a save was still finishing.
- **Closing the app or tab while something is still saving asks first.**

## Fewer "Something went wrong" pages right after a site update (LOAD-02)

- **Right after an update, a page could ask for a new file before it reached every server**, and show "Something went wrong". The page now waits up to about 15 seconds for the file before it reloads by itself.

## Google learns you're a bakery (LOCAL-01)

- **The blog's front page, About page and Our story page now tell Google and AI search that Annathan Farms is a bakery**, with your name, logo, contact email, phone and social pages from Brand. Your street address is never included.
- **New in the setup guide:** how to make a free Google Business Profile, so you show up on Google Maps and in "bakery near me" searches.

## Matching footers on every site (FOOTER-01)

- **The shop, drop, farmstand, landing and blog pages now share the same footer links:** Shop, Blog, Our story (once it's published), Privacy and Baker sign-in.
- **The blog footer now has Baker sign-in**, which opens the blog admin. On the shop it still opens the shop admin.
- **The blog footer's About link is gone**, so the footer is the same everywhere. The About page is still linked from each post's byline.

## Blog admin: This device (BLOG-ADMIN-DEVICE-01)

- **Settings in the blog admin now has a This device section**, the same as the shop admin: **Pair a device** makes a one-time code to sign in on another device (like the Home Screen app), and **Sign out of this device** is there too.
- **App version and Check for updates** sit under it, so you can pull the newest version without waiting.
- **On iPhone in Safari, a short note explains how to add the blog admin to your Home Screen.**

## Pages, starting with Our story (PAGES-01)

- **New: Pages in the blog admin**, next to Posts. It starts with **Our story** already there as a draft. Open it, write your story with the same editor as posts (photos, videos, cover photo), then tap **Publish**. It lives at annathanfarms.com/blog/our-story/.
- **Add more pages with New page**, like a WordPress site. Pages have no date, category or recipe card, and don't show in Latest posts or the blog's feed. Ads start off on pages; untick **No ads on this page** to show them.
- **Show in menu** adds a published page to the menu on the shop, farmstand, drop pages, landing page and blog. Our story starts with it on.
- **Read our full story now finds Our story by itself** once it's published, and stays hidden until then. The **Full story link** box is gone from Settings > Brand. The blog's **More about us** link goes to Our story too.
- **The short About sections now say "Who we are"** above the About heading, so "Our story" means the full page.
- **Update the shop script to 0.126.0** (it includes 0.125.0). No setup run is needed.

## Blog recipe cards show the good's photo (RECIPE-PHOTO-01)

- **The recipe card now opens with the good's main photo** (its first photo in Goods), edge to edge at the top. The post editor's card preview shows it too.
- **Change or reorder a good's photos in Goods and linked posts update by themselves**, within a few minutes.
- **The card is roomier**, with a thinner, softer border and no colored stripe on top.
- **Print recipe leaves the photo off** to save ink.
- **Update the shop script to 0.125.0** (it includes 0.124.0).

## Blog recipe cards now come from your goods (RECIPE-LINK-01)

- **A post's recipe card now comes straight from one of your goods.** In the blog admin's post editor, under **Recipe card**, pick the good in **Recipe** (or None). Below it you see the card exactly as readers will, read-only, with **Edit in Goods** to change the recipe in the shop admin. Nothing to type twice.
- **It stays up to date by itself.** Change the good's ingredients, steps, notes, name or description in Goods and every published post that uses it updates, and the blog rebuilds.
- **Prep time and Bake time** are new, optional boxes next to the yield on a good's **Recipe** tab (Edit ingredients). They show on the blog card.
- A good needs at least one ingredient and one step for its card to show. If its steps are only in its recipe Google Doc, the post editor says so: open the good's Recipe tab and bring the steps in from the Doc first.
- The typed recipe card and **Start from a recipe** are gone. Any card typed before (like on the **test-recipe** post) no longer shows; open the post, pick its good in **Recipe** and press **Update**.
- **Update your shop script** to version 0.124.0 (paste the new shop script and redeploy, as in the setup guide). The **Recipe** picker shows only once the new script is in. No setup to run.

## Google ads on blog posts, switched off until Google approves (BLOG-23)

- **You can now earn from the blog with Google AdSense** (free to join). In the blog admin open **Settings > Ads**: paste your **Publisher ID** and **Ad unit ID** from AdSense. **Show ads on blog posts** is off to start, and nothing from Google loads while it's off. Switch it on once Google approves the site.
- Ads only show on blog posts: never on the shop, the landing page, the blog's front page, category pages, About or Privacy. A post gets at most 4, fewer on short posts and none on very short ones: one after the intro, about one every 3 phone screens, and one at the end (before a recipe card). Never inside a recipe card or next to Jump to recipe or Print recipe. Each one is labeled "Advertisement" and its space is held so the words don't jump.
- **No ads on this post** in the post editor keeps ads off one post.
- As soon as you save a publisher ID, the site publishes its `ads.txt` (at `annathanfarms.com/ads.txt`), which Google checks while it reviews your site, even with ads still off.
- **A new Privacy page** at `annathanfarms.com/blog/privacy/`, linked at the bottom of every blog page, says in plain words what the site collects. Once you've saved a publisher ID it also explains Google's ads.
- Google's own consent message, for visitors in Europe, the UK and Switzerland, is set up in AdSense (**Privacy & messaging**), not in BakeDesk. The setup guide shows how.
- **Update your shop script** to version 0.123.0 (paste the new shop script and redeploy, as in the setup guide). **Settings > Ads** and **No ads on this post** show only once the new script is in. Nothing else to run: the Posts tab gets its new column by itself.

## Pages start at the top (SCROLL-01)

- **Moving to another page of the shop now starts it at the top.** Before, tapping Farmstand, Shop or a drop from partway down a page opened the new page at the same scroll spot. Going back (the browser's Back, or **Back to the menu** from the request form) still returns you to where you were. No shop script change.

## Recipe cards on blog posts: Start from a recipe, Jump to recipe, Print recipe (BLOG-24)

- **A blog post can now carry one recipe card.** In the blog admin, open a post and tick **Add a recipe card** (under the writing). Fill in the **Recipe name**, a **Short description**, what it **Makes** ("1 loaf"), **Prep time** and **Cook time** in minutes, the **Ingredients** and **Steps** (one per line) and any **Notes**. To split a list into parts, put a line like "## For the crust" above them.
- **Start from a recipe:** pick one of your goods that has a recipe and tap **Fill the card**. It copies that good's ingredients and steps into the card, then you can change anything. It's a copy: your shop's recipe never changes, and only what's on the card is ever shown on the blog. An older good whose steps are only in its recipe Google Doc gets the words from the Doc.
- **On the blog,** a post with a recipe card shows a **Jump to recipe** button under the title, so a returning reader can skip the story and go straight to the card at the end of the post. The card shows the times, what it makes, the ingredients, numbered steps and notes.
- **Print recipe** on the card prints just the card, black on white, without the story, photos or the rest of the page.
- **Search engines** now get the recipe's details (times, ingredients, steps, the cover photo), so Google can show the post as a recipe in its results.
- To remove a card, untick **Add a recipe card** and save.
- **Update your shop script** to version 0.122.0 (paste the new shop script and redeploy, as in the setup guide). **Add a recipe card** shows only once the new script is in. Nothing else to run: the Posts tab gets its new column by itself.

## Add category sits beside the Categories title (CAT-HEADER-01)

- In the blog admin, **Add category** now sits at the right of the Categories title, the same as **New post** on Posts. The short description moved under them. No shop script change.

## Schedule a blog post for later (BLOG-22)

- **Write a post now and have it go live by itself later.** In the blog admin, open a draft, tick **Publish later**, pick a **Day** and **Time**, then tap **Schedule**. Times are in your shop's time zone (the same as your Google Sheet's).
- The post stays private until then: it isn't on the blog, its category pages, Latest posts or the landing page's From the blog. In the Posts list it shows **Scheduled** and "Scheduled for Tue, Dec 30, 9:00 AM".
- At that time the shop script publishes it (dated the time you picked) and updates the blog. It can take up to 10 minutes, plus the usual few minutes for the blog to update. If several posts are due together, the blog updates once.
- To change the time, open the post, pick a new day or time and tap **Schedule**. To publish straight away, tap **Publish now**. To cancel, untick **Publish later** and tap **Save draft**.
- You can't schedule a time that has passed, and a post needs some writing first, the same as publishing.
- If the blog can't update by itself (GitHub isn't set up, or its key has expired), the post is still published, and the shop script's Log or Problems says why. Tap **Update the blog** in the Posts list.
- **Update your shop script** to version 0.121.0 (paste the new shop script and redeploy, as in the setup guide). Nothing else to run: it uses the timer that already checks your menu copy every 10 minutes. **Publish later** shows only once the new script is in.

## Pages no longer get stuck on "Something went wrong" (FIX-LOAD-01)

- **Typing the site's address no longer shows "Something went wrong" over and over.** The cause: when the browser asked for a piece of the app that wasn't on Cloudflare yet (for a moment during each site update), Cloudflare answered with the home page instead of "not found". The browser saved that wrong answer for up to 4 hours and kept reusing it, so only a hard refresh helped.
- The site now answers "not found" for missing pieces, so a wrong answer is never saved. The app's pieces are saved for good (their names change with every update), and the files that check for updates are never saved.
- If a browser already holds a wrong copy, the error screen now fetches that piece fresh before it reloads, both when it reloads by itself and when you tap **Reload**.
- **Two steps in Cloudflare** (once): Caching > Configuration > **Purge Everything**, and set **Browser Cache TTL** to **Respect existing headers**. No shop script change.

## Keep reading at the end of each post (BLOG-29)

- **At the end of every blog post, after About the author, there's now a Keep reading section**: up to three other posts from the same category, newest first. It hides when the category has no other posts.
- Under it, a **More from (category name) →** link opens that category's page. A post with no category shows See all posts instead.
- **Post cards name their category** in quiet words beside the date, where posts from different categories sit together: Latest posts on the blog's front page and From the blog on the landing page. Category pages and Keep reading leave it out, since every card there shares one category. It's plain words, not a button: the whole card is still one link.
- **Update your shop script** to version 0.120.0 for the category names on the landing page (paste the new shop script and redeploy, as in the setup guide). If you pasted it before this update, paste it once more. Everything on the blog itself works without it.

## An invitation for each blog category (BLOG-28)

- **New Invitation** box when you add or change a blog category (blog admin > Categories). Write one short line that invites readers in, like "Pull up a chair and bake along." It counts your characters as you type, up to 140.
- The invitation shows in quieter words under the category's name, on its card on the blog's front page (up to two lines) and at the top of its page. Leave it blank and nothing shows.
- **Update your shop script** to version 0.120.0 to save invitations (paste the new shop script and redeploy, as in the setup guide). If you already did for BLOG-26 or BLOG-27, there's nothing more to do.

## A Featured story on the blog's front page (BLOG-27)

- **New Featured story** on the blog admin's **Settings > Home page**. Pick one published post (or None), and give its section an eyebrow, a heading and a sentence or two of introduction. It starts as "Start here" and "A good place to begin".
- On the blog's front page it gets its own section right under the top, before Categories: your words, then the post shown large (photo beside the words on a tablet or computer, photo on top on a phone) with its category, date, title, first lines and Read more.
- The featured post isn't repeated in Latest posts. If the post goes back to a draft, the section hides until it's published again.
- The sections on the front page now take turns between your card color and the page color, so they stay easy to tell apart.
- **Update your shop script** to version 0.120.0 to save the Featured story (paste the new shop script and redeploy, as in the setup guide). If you already did for the Full story link, there's nothing more to do.

## The shop's menu is one list again (NAV-02)

- **Your shop's menu is back to Menu, About, Reviews, Contact**, with **Farmstand** (while a drop is open) and **Blog** added at the end in the same style. No divider, no second underline: only the section you're looking at is underlined.
- **On phones, the menu is one list** with no "On this page" heading: the page's sections, then Farmstand and Blog.
- The same goes for drop pages, the farmstand page and the landing page (they list Shop instead, since you're not on it). The blog's menu is unchanged.
- No shop script update needed.

## Our story on the blog, and a Full story link (BLOG-26)

- **Our story now shows on the blog's front page**, at the end after Latest posts. It's the same words and photo as the About section of your shop, so you only write it once. It's hidden while Our story is blank.
- **New Full story link** in your admin's **Settings > Brand**, under Our story. Put in the web address of a page with your whole story (for example an About us page on annathanfarms.com later). When it's filled in, a **Read our full story** button shows under Our story on your shop, the landing page, the blog's front page and the blog's About page. Leave it blank for no button. It must start with https://.
- **Update your shop script** to version 0.120.0 to save the Full story link (paste the new shop script and redeploy, as in the setup guide). Until then, everything else on Brand saves as before.

## A lighter blog admin (BLOG-21)

- The blog admin, your shop admin and customer pages download less before they first show: blog admin about 32 KB less, shop admin about 16 KB, invoice page about 13 KB and shop about 7 KB. This leaves room for the next blog features.
- On the blog admin's Posts page, the title and New post button show at once, with the bakery loader for a moment while your posts list loads.
- Nothing else looks or works differently. No shop script update needed.

## Quieter blog post cards (BLOG-25)

- Blog post cards (on the blog and in the landing page's "From the blog" section) no longer look like goods you can order: no card color, border or shadow, just the photo with rounded corners, the date, title and first lines.
- "Read more" is now a bold link in your accent color with an arrow, instead of a pill button. With a mouse, hovering a post underlines it, nudges the arrow and zooms the photo a touch.
- No shop script update needed.

## Card photos sit flush with the top edge (CARD-01)

- Card photos now reach the card's top edge everywhere, with no strip of card color above them: blog category cards, post cards, goods cards on the shop, and goods cards in your admin.
- No shop script update needed.

## Blog front page section headings (BLOG-19b)

- The two sections under the blog's hero now read **Browse by interest / Categories** and **See what's new / Latest posts** (small script line, then the heading).
- No shop script update needed.

## Faster shop visits after an update (PERF-01)

- **Customers no longer wait for updates.** Before, after each new version of the site, a customer who had visited before saw the loading screen for up to 15 seconds while the whole app downloaded, then the page reloaded. Now customer pages (the shop, the request page, the farmstand page, drop pages, the landing page and order pages) never cover the screen or reload for an update. Each time a customer opens the shop they get the newest version straight away.
- **Customers' phones download less.** The part of the app kept on a customer's phone for offline use is now only what customer pages need: 126 files (about 0.8 MB) instead of 271 (about 1.3 MB).
- **Your admin works as before.** In the admin, the "Getting the newest version…" cover and the reload rules are unchanged, and the admin still opens offline. The first time you open the admin after this update, your phone or computer quietly downloads the rest of the app for offline use.
- **Publishing a blog post no longer counts as a new app version.** The app's version number now counts the site's code changes, so a blog Publish rebuilds the same version and nobody is sent an update. Version numbers jump forward once (from about 0.1.237 to about 0.1.270) and keep going up from there.
- After this update reaches a phone, there's one last update in the old style (loader, then reload). From then on, customers update quietly.
- No shop script update needed.

## Blog front page: its own top section (BLOG-20)

- **New Home page screen** in the blog's **Settings**. It sets the top of your blog's front page: an **eyebrow** (a short script line), a **heading**, a few words of **content**, an optional **hero photo**, an optional arc of up to **3 icons** (like on category pages) and up to **two buttons**.
- Each button has its words and where it goes: one of your **categories**, **See what's new** (your newest posts further down the page), **your shop**, or **a web address** (it must start with https://). The first button is filled, the second outlined. A button with no words isn't shown.
- **The blog no longer borrows your shop's top section.** Until you fill this in, the blog's front page just says **From the farm**, with no photo, icons or buttons. Your shop's own top section hasn't changed.
- Saving rebuilds the blog, like saving About the author.
- **Update your shop script** to version 0.119.0 to use the Home page screen (paste the new script and redeploy, as in the setup guide). Until then, saving says the script needs updating.

## Blog front page: two sections (BLOG-19)

- **The blog's front page now has two separate sections** under the hero: **Browse by topic** (your category cards, on a raised band with the "From the farm" heading above it) and **See what's new** (your 6 newest posts, on its own band below).
- When no category has posts yet, only **See what's new** shows.
- No shop script update needed.

## One site menu on every customer page (NAV-01)

- **The same menu everywhere:** the shop, the farmstand page, drop pages, the landing page and the blog now share one header with **Shop**, **Blog** and, while a drop is open, **Farmstand**. The page you're on is marked with a line in your accent color.
- **On phones**, the menu button opens those pages first, then **On this page** with jumps to the page's sections (only sections with something in them).
- **On tablets and computers**, Shop, Farmstand and Blog sit in the header bar. On large screens the section jumps are in the bar too; on tablets they're in the menu.
- **Drop pages** (including ended drops) and the **farmstand page** now have a menu, with jumps to their own sections.
- **On the blog**, the menu lists your categories, then Shop and Blog. Farmstand shows on the blog when a drop was open the last time the blog updated.
- On the landing page, the jump to your latest posts is now called **From the blog**, and there's a jump to **Contact**.
- No shop script update needed.

## Blog Posts list: cover photos, category filter and New post (BLOG-18)

- **Each post on Posts shows its cover photo** on the left, like the goods in a drop's list. A post without a cover shows a soft colored square with an article icon.
- **Filter posts by category.** Use **Category** at the top: **All categories**, one of your categories, or **No category** (shown when a post has none). When a category has no posts yet, **Show all posts** brings the full list back.
- **New post** (it was Write a post) now sits on the right of the Posts title, like **New drop** on Drops.
- No shop script update needed.

## Shop script update (0.118.0): category pages, category cards and Read more (BLOG-17)

- **Each blog category can have a cover photo, three icons and a heading background.** Open **Categories**, tap a category and add a **Cover photo**, turn on **Show icons** and pick three, and choose **Heading background**: **Page background** (the usual) or **Dark accent** (a deep shade of your accent color with light words, in light and dark mode).
- **Category pages have a bigger heading.** The category's name sits large at the top with its description and how many posts it has, with your icons in a faint arc on the right (behind the words on phones). Its posts follow as cards, then links to your other categories.
- **The blog's front page** now shows a **Browse by category** card for each category with posts (its cover photo, or its icons when there's no photo), then your 6 **Latest posts**. Every post is still reachable from its category's page.
- **Post cards end with Read more.** When a post has no summary, the card shows the first few lines of the post instead.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**), then use **Update the blog** on Posts. Until you do, the new category settings aren't saved and the cards without a summary stay short.

## Shop script update (0.117.0): blog admin navigation and Settings (BLOG-16)

- **The blog admin now looks and moves like the shop admin.** Its main pages are **Posts**, **Categories** and **Settings**: in a side menu on computers and tablets, and in the floating tab bar at the bottom on phones. The header shows your uploaded logo, and the browser tab uses it too.
- **Settings** has cards for **About the author**, **Brand** and **Appearance**. Brand and Appearance are the same screens as in the shop admin, so a change in either admin shows on the storefront and the blog. The old address `/admin/author` still works.
- **Changing Brand or Appearance now updates the blog** (when at least one post is published), because the blog's pages have your shop name, story, logo and colors built in. This happens from either admin. Contact details and links don't show on the blog, so they don't start an update.
- The Shape picker for photos uses chips instead of a sliding switch.
- The small browser-tab icon now loads on every admin page of both sites (it was missing under `/admin/`).
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**). Until you do, Brand and Appearance changes don't update the blog on their own; use **Update the blog** on Posts.

## A page left open during a site update fixes itself (UPDATE-04)
- If a page was opened before a site update, it could ask for a piece of the old app and show "Something went wrong: Failed to fetch dynamically imported module". It now reloads once by itself and picks up the new version. If that doesn't help, the usual error page shows. D-238.

## Faster blog updates (BLOG-15)

- **Publishing now updates the blog in about 3 minutes instead of about 10.** A Publish only rebuilds the site; the full set of checks still runs whenever the code changes. No shop script update needed.

## Shop script update (0.116.0): your own About the author (BLOG-14)

- **About the author is now a full-width section under each post**, laid out like the shop's About section, instead of the small box.
- **Blog admin > About the author** (button on the Posts screen) sets its words and photo. The photo also shows small next to your name at the top of each post. Leave either blank to use the shop's Our story words or photo.
- Two Settings rows are added on their own: `blog_author_text` and `blog_author_image_file_id`.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**).

## Shop script update (0.115.1): Publish updates the blog again

- **Publishing now starts the blog update.** The script copied from your computer didn't know which GitHub repository the site lives in, so it couldn't use your `GITHUB_DEPLOY_KEY`. It does now.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**).

## Shop script update (0.115.0): photo rows, videos and the affiliate disclosure (BLOG-08 to BLOG-10)

- **Post pages look like the big recipe blogs:** a colored header with breadcrumbs, the title, your byline and photo, and Pin, Share and Email buttons; a table of contents on long posts; an author box; and related posts. The column is wider on computers.
- **Photos button** in the writing toolbar: one photo with a caption, or 2 or 3 side by side for steps. Pick a shape (original, square, wide, tall) and crop each new photo. To change a block, tap it, then the Photos button.
- **Video button:** paste a YouTube link. The blog shows it with YouTube's privacy-enhanced player.
- **Show the affiliate disclosure** checkbox under Category puts a short note at the top of the post. The Posts tab gets a `disclosure` column on its own.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**). Until you do, the disclosure box doesn't stay ticked.

## Shop script update (0.114.0): an easier post editor (BLOG-07)

- **Save draft and Publish buttons** replace the Draft/Published switch. A published post has **Switch to draft** and **Update**.
- **View post** is now at the top of a published post.
- **The editor reads top to bottom like WordPress:** title, web address, cover photo, writing, then summary and category.
- **Add a cover photo before the first save.** It goes on the post when you save or publish.
- **The writing toolbar stays in view** while you scroll a long post.
- **A blog post that isn't built yet** now says so on the blog, instead of sending you to the shop.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**). Until you do, cover photos chosen in the editor aren't saved, and the editor tells you.

## Shop script update (0.113.0): the blog adds its own tabs

- **Fixes "Couldn't load your posts".** A shop set up before the blog arrived had no **Posts** or **BlogCategories** tabs, so every blog request failed. The blog now adds those two tabs (with Homesteading and Recipes) the first time it's used. Nothing else is changed.
- **The blog admin's sign-in now says "Blog sign-in"** and links back to the blog.
- Update the shop script as usual (paste the new script, then **Deploy > Manage deployments > Edit > New version**). Or, without updating, run **setup** once in the Apps Script editor.

## Shop script update (needed now): publishing updates the blog (BLOG-06, D-233)

- **Publishing now updates the blog by itself.** Save a published post (or its cover, or a category) and the blog's pages rebuild in about 10 minutes. Drafts never change the blog. The message after saving says when it will show.
- **Update the blog** on the Posts page starts an update by hand if one didn't start.
- **Post photos now load from the blog itself** instead of Google Drive, so pages open faster and share previews are more reliable.
- **To turn it on, once:**
  1. On GitHub, signed in as NateBaldwinDesign, open **Settings > Developer settings > Personal access tokens > Fine-grained tokens > Generate new token**. Name it "BakeDesk blog", pick the longest expiration offered, choose **Only select repositories > Bakedesk**, and under **Repository permissions** set **Actions** to **Read and write**. Generate it and copy the key (it starts with `github_pat_`).
  2. Open the shop script, then **Project Settings (gear) > Script properties > Add script property**. Property: `GITHUB_DEPLOY_KEY`. Value: the key. Save.
  3. Update the shop script to 0.112.0: paste the new script from `shop.annathanfarms.com/script/shop.gs`, then **Deploy > Manage deployments > Edit > New version**.
  4. When the key expires, GitHub emails you. Make a new one the same way and replace the value.

## Shop script update (needed now): write blog posts (BLOG-05, D-232)

- **You can now write blog posts at `annathanfarms.com/admin`.** It's a separate, simple admin just for the blog: a list of posts, a writing page with headings, lists, links and photos, a cover photo for each post, and your categories (Recipes, Homesteading, or add your own). Add it to your Home Screen from Safari and it becomes its own "Blog" app. The shop admin hasn't changed.
- **Drafts stay private.** Set a post to Published and save; its page shows on the blog after the next site update.
- **To start, once:**
  1. In Google Cloud, open **Google Auth Platform > Clients**, open the BakeDesk web client, add `https://annathanfarms.com` under **Authorized JavaScript origins**, and save.
  2. Update the shop script to 0.111.0: paste the new script from `shop.annathanfarms.com/script/shop.gs`, then **Deploy > Manage deployments > Edit > New version**. If the blog admin says it couldn't load your posts, run **setup** once (fixed for good in 0.113.0). A **Blog** folder appears in your shop's Drive folder with the first photo.
  3. Open `annathanfarms.com/admin` and sign in with Google. It keeps its own sign-in, separate from the shop admin.

## Site update: the blog is ready for search and sharing (BLOG-04, D-231)

- **Blog links now show a picture, title and summary** when pasted into Messages, Facebook, Pinterest and similar apps.
- **Google gets the details it looks for** on each post (title, picture, dates, category), plus a sitemap listing every page, so new posts are found sooner.
- **Readers can follow the blog** in a feed reader at `annathanfarms.com/rss.xml`.
- No shop script change.

## Site update: the farmstand strip matches everywhere

- **The "Farmstand is closed" strip at the top of the shop now has the same letter spacing as on the landing page.** On the shop, the strip is a button (it scrolls to the Farmstand section), and buttons were ignoring the strip's spacing. No shop script change.

## Shop script update (not needed yet): blog pages and newest posts (BLOG-03, D-230)

- **The blog now has a page for every post, a page for each category, and an About page.** Each post's writing is cleaned of pasted formatting, and empty, hidden spaces are saved for ads later (no ads show).
- **The landing page shows your 3 newest posts** under "From the blog", once you have posts.
- Nothing to do yet: pages appear once you can write posts (BLOG-05) and we update the shop script then.

## Shop script update (not needed yet): blog posts and categories (BLOG-02, D-229)

- **The shop can now store blog posts and categories.** Setup adds two tabs, **BlogCategories** (starting with Homesteading and Recipes) and **Posts**, backed up to your Sheet like everything else. Published posts are copied where the blog can read them.
- There's no screen for writing posts yet (that's BLOG-05). You don't need to update the shop script until then; we'll do it once for the whole blog.

## Site update: blog header switches (BLOG-01, D-228)

- **The blog now uses your shop's own header, with the Dark mode and High contrast buttons.** Each reader's saved choice is honored, and the logo takes them to the blog's front page. A **Shop** link sits beside the buttons.
- Nothing to set up and no shop script change.

## Site update: the first blog page (BLOG-01)

- **`annathanfarms.com/blog/` now shows a simple blog front page (D-227).** It uses your shop's header, hero, colors and footer, and says stories are on their way. It's a plain, fast page: no app loading, and light or dark follows each reader's choice.
- It's rebuilt every time the site deploys, from your published menu. No shop script change and nothing to set up.

## Site update: the landing page (SITE-04)

- **There's now a landing page for `annathanfarms.com` (D-226).** It shows your shop's hero, the coming drop with a **See the drop** button, the farmstand strip, a short menu (6 goods, featured first) with **See everything**, About, the Gallery and the footer. Everything on it opens the shop.
- While a drop is open, people who visit `annathanfarms.com` go straight to the shop.
- Preview it now at `shop.annathanfarms.com/landing`. It is live on `annathanfarms.com` and `www.annathanfarms.com` (SITE-05, done).
- Site switches are in `site.config.json` (for example, set `redirectToOpenDrop` to `false` to always show the landing page). No shop script change.
- Steps to move `annathanfarms.com` to Cloudflare are in the setup guide (SITE-05).

## Site update: drop links show the drop when shared (SITE-03)

- **A drop page link now shows the drop's name, photo and dates when you paste it into Messages, Instagram or Facebook (D-225).** Before, every link showed the same plain "Order from Annathan Farms" card. Ended drops say "This drop has ended" in the preview.
- This runs on Cloudflare, free. Nothing to set up and no shop script change. A new drop's preview appears within about 5 minutes of the menu updating.

## Shop script 0.108.1 (ended drop pages look like drop pages)

- **An ended drop's page now uses the same design as the drop page (SITE-02, D-224).** Same hero with the photo beside the words, the drop's own colors, and the drop's goods underneath. Customers can look at the goods but can't order them. The hero says **This drop has ended**, gives the pickup date, and links to the current drop and the shop.
- Pages stay up for the 24 most recent ended drops. Links to older drops go to the home page.
- Paste, save and redeploy as a **New version**. No `setup` run and no new permission.

## Shop script 0.108.0 (each drop gets its own page)

- **Every drop now has its own address, like `shop.annathanfarms.com/drops/holiday-pies-2026` (SITE-02, D-224).** The short name is made from the drop's name and pickup year, and stays the same if you rename the drop. You can change it in the drop's new **Page address** box (changing it stops old links working). Open a drop to see its **Drop page** link and tap **Copy link** to share it. Test drops don't show one.
- **Fixed: a drop's address no longer sends you to the home page when this device has an older saved menu (SITE-02).** The page now waits for the shop's latest menu before deciding the address is unknown.
- While the drop is open (or coming soon), its page looks just like the home page. **Once it's over, the page stays up** and says the drop has ended, with its photo and pickup date and buttons to the current drop and the shop. Older drops, like the Holiday Drop, get a page too. To send ended drops' links to your home page instead, turn off **Keep ended drop pages up** on the Drops screen.
- Paste, save and redeploy as a **New version**, then run `setup` once. It adds the Drops column `slug`, saves a page address for each older drop, and adds the setting `ended_drop_pages_on`. No new permission, package or service. BakeDesk still opens with 0.102.0 or later.

## Site update: the farmstand gets its own page while a drop is open (SITE-01)

- **While a drop is open, the home page shows only the drop (D-223).** The farmstand moves to its own page, `/farmstand`. The strip at the top ("Farmstand is currently open!") now opens that page instead of scrolling down. The farmstand page has a short "Now taking orders" box with a **See the drop** button back to the drop.
- With no drop open, nothing changes: the farmstand stays on the home page. If a drop hides the farmstand, the strip doesn't link anywhere, as before.
- No shop script change.

## Shop script 0.107.1 (BakeDesk is the only place recipes are written)

- **The Copy from Google Doc button is gone (D-221).** Recipes are written only in BakeDesk, and Docs are only made from them. Instead, run `copyRecipesFromDocs` once from the editor to bring in the steps from your existing Docs. It leaves out the ingredients, fills only goods with no method or notes yet, and doesn't change the Docs.
- Paste, save and redeploy as a **New version**. No new permission. If you already ran `setup` for 0.107.0, you don't need to run it again.

## Shop script 0.107.0 (recipes kept in BakeDesk; Google Docs only when you print)

- **Each good's method and notes now live in BakeDesk (FB-11, D-221).** The good's **Recipe** tab has a new **Method and notes** section: one step per line, and a line starting with `## ` becomes a heading. BakeDesk is now the only place you write recipes. To bring the steps from your existing recipe Docs in, run `copyRecipesFromDocs` once from the editor; it fills only goods with no method or notes yet, leaves out the ingredients (they're already in the ingredient list) and doesn't change the Docs.
- **Google Docs are made only when you ask.** **Print recipe** makes or updates the good's private Doc and gives you its PDF to print. **Make Google Doc** / **Update Google Doc** does the same without printing. Each good keeps one Doc, rewritten each time, so Drive doesn't fill up. A Doc whose steps aren't in BakeDesk yet is never rewritten.
- **Recipe imports save the method and notes in BakeDesk** and no longer make a Doc.
- Paste, save and redeploy as a **New version**, then run `setup` once to add two Goods columns (`recipe_method`, `recipe_notes`). No new permission, package or service. BakeDesk still opens with 0.102.0 or later.

## Shop script 0.106.0 (the whole shop saved in Firestore first)

- **Goods, drops, Settings and every other shop tab can now be saved in Firestore first (FB-09, D-220).** Nothing changes until you run `switchShopToFirestore` once from the editor. It copies and checks every tab first and changes nothing if one doesn't match. It also moves orders and payments if you haven't run `switchOrdersToFirestore` yet. After that, saving a good, a drop or a setting no longer waits on the Sheet.
- **The Sheet becomes a backup copy (FB-10).** Those tabs are refreshed every 10 minutes and show a warning if you try to edit them. The weekly backup and **Back up now** now copy from Firestore. Sign-in sessions and the Log stay in the Sheet. To go back, run `switchShopToSheet`; it writes everything back to the Sheet first.
- Paste, save and redeploy as a **New version**. No new permission, package or service. BakeDesk still opens with 0.102.0 or later.

## Shop script 0.105.0 (orders and payments saved in Firestore first)

- **Orders and payments can now be saved in Firestore first (FB-08 step 4, D-219).** Nothing changes until you run `switchOrdersToFirestore` once from the editor. It checks that every order, item and payment in Firestore matches the Sheet, and changes nothing if any don't. After that, saving or paying for an order no longer waits on the Sheet, and the admin fetches only the orders that changed.
- **The Sheet's Orders, OrderItems and Payments tabs become a copy**, refreshed every 10 minutes. Don't edit those three tabs by hand while this is on: edits there are replaced. To go back, run `switchOrdersToSheet`; it writes everything back to the Sheet first.
- Paste, save and redeploy as a **New version**. No new permission, package or service. BakeDesk still opens with 0.102.0 or later.

## Shop script 0.104.0 (order and payment records, behind the scenes)

- **Orders and payments now also get one Firestore record each (FB-08 step 2, D-218).** The Sheet is still the main copy and nothing you see changes. After you save an order or payment, the 10-minute job copies just the changed ones into records; the 2 am copy checks them all. This gets Firestore ready for phones to save orders directly in a later update.
- **The admin can now fetch only the orders that changed (FB-08 step 3).** It stays switched off until that later update, so for now the admin reads orders exactly as before.
- **Once that's switched on, the admin also keeps its copy of orders and payments on your phone between app opens** (you approved this on 2026-12-27), so the Orders screen opens straight away. Signing out wipes it.
- Paste, save and redeploy as a **New version**. No new permission, package or service. Optional: run `copyToFirestore` once from the editor to make the records straight away; its log ends with a line like "Order and payment records: 57 saved".

## Shop script 0.103.1 (removes the temporary permission)

- **The read-only Drive permission from 0.103.0 is gone again (D-217).** `adoptOldFiles` copied every old file across on 2026-12-27, so the script is back to opening only files it made. Replace the code and `appsscript.json`, click **Save**, then run `checkFiles` once: every line should say everything opens. **Don't redeploy.**

## Shop script 0.103.0 (one-time, temporary permission)

- **New `adoptOldFiles` step (ACCOUNT-MOVE-01, D-217).** It copies the recipe Docs, goods photos, storefront pictures and gallery photos that the old Google account still owns into this account's BakeDesk folders, and points the Sheet at the copies. The old files stay where they are, and running it twice is safe.
- **This version adds a temporary read-only Drive permission** (`drive.readonly`) so the script can read the old files. Replace `appsscript.json` as well as the code. **Don't redeploy.** The next script version removes the permission again.

## Shop script 0.102.1

- **New `checkFiles` check (ACCOUNT-MOVE-01).** Run it from the Apps Script editor to see which recipe Docs, photos and folders the shop script can open while it runs as your account. It only reads; it changes nothing. Paste and save is enough; no redeploy, new permission, package or service.

## Shop script 0.102.0 and site update

- **A faster admin (Phase 1a of the Firebase move).**
  - **New changes show up sooner.** The admin checks for changes every 15 seconds with one quick Firestore read, instead of asking the shop script every minute (FB-06).
  - **New goods, drops and orders appear at once.** They get their ID on your phone, show up straight away and save in the background, even offline. New orders with options, add-ons or per-date stock still wait for the script, which checks them.
  - **Photos for goods and drops upload in the background.** Add a photo and keep working: it shows "Uploading…" (or "Waiting to upload when you’re back online") until Drive has it. It stays on this device until it's saved.
  - **Customer order pages open faster.** Each order page has a fast copy in Firestore; if the copy isn't there, the page asks the shop script as before (FB-07).
  - **Emails left today.** Settings > Emails shows how many customer emails Gmail still allows today, and Orders warns you when 20 or fewer are left (D-215).
- Follow **Faster admin (script 0.102.0)** in `docs/SETUP.md`: paste, save and redeploy as a **New version**, then run `setup` once. No new permission, package or service. The minimum script is now 0.102.0, so BakeDesk asks for this update before it opens the admin.

## Shop script 0.101.0 and site update

- **Closed notice for the farmstand.** On the Farmstand tab, **Close for weather or an event** lets you pick a reason (Too windy, Rain, Storms, Snow or ice, Weather, An event, We’re away or Other with your own icon), add a short message and choose the last day it's closed. The storefront banner turns a soft warning color and says, for example, "Farmstand closed today: too windy", and the Farmstand section shows the reason and your message in a box with the same tint. It ends by itself after the last day; **End notice** or Open ends it sooner, and **Extend or change** picks a later day (FS-NOTICE-01, D-213).
- Follow **Farmstand closed notice (script 0.101.0)** in `docs/SETUP.md`: paste, save and redeploy as a **New version**. No setup run, new permission, package or service. The minimum script is now 0.101.0, so BakeDesk asks for this update before it opens the admin.

## Shop script 0.100.0 and site update

- **Enter no longer saves.** On admin pages with a Save button, Enter (or Go on iPhone) in a one-line field does nothing. It still adds a line in a notes box, and still presses Save when Save is selected.
- **Manual orders email the customer.** A new order has **Email the customer their order**, on by default. It sends the same Order received email customers get from the shop, with a link to their order. Edits offer **Email the customer the updated invoice** even before the invoice was sent.
- **You're asked first.** Before an email goes out, BakeDesk asks **Send the customer an email?** with **Send email and save**, **Save without email** or **Cancel**. If nothing the customer sees changed, no email is sent and the saved message says so (ORDER-EMAIL-01, D-210).
- Follow **Manual order emails (script 0.100.0)** in `docs/SETUP.md`: paste, save and redeploy as a **New version**. No setup run, new permission, package or service. The minimum script is now 0.100.0, so BakeDesk asks for this update before it opens the admin.

## Shop script 0.99.0 and site update

- **One-off orders with any good.** When you add an order, the **Drop** list has **No drop (one-off order)**, and **Add a good** lists Hidden and not-for-sale goods too (marked "· Hidden" or "· Not for sale"). They save without a "not for sale" warning; other warnings still offer **Save anyway**. When editing, you can move an order into another drop or out of its drop (ORDER-ONEOFF-01, D-209).
- Follow **One-off orders (script 0.99.0)** in `docs/SETUP.md`: paste, save and redeploy as a **New version**. No setup run, new permission, package or service. The minimum script is now 0.99.0, so BakeDesk asks for this update before it opens the admin.

## Shop script 0.98.0 and site update

- **Total sales on each drop.** Drop cards on the Drops list and each drop's details show the money recorded as paid for that drop, less refunds (DROP-SALES-01, D-208).
- **Clearer Bake List.** The Bake List shows only Qty (and Orders). Boxes get their own **Boxes to pack** table, and their goods count in the bake rows (BAKE-LIST-01, D-207).
- Follow **Drop total sales (script 0.98.0)** in `docs/SETUP.md`: paste, save and redeploy as a **New version**. No setup run, new permission, package or service. The minimum script stays 0.96.0.

## Site update: static iPhone Home Screen icon

- Every page keeps the opaque 180x180 PNG Home Screen icon, including after JavaScript loads. Uploaded shop logos still change the browser tab icon, but no longer generate a JPEG data URI for the Home Screen icon (BRAND-03, D-205).
- Site-only update: no shop script redeployment is needed. After the site is published, add a fresh Home Screen shortcut to check the new icon; existing shortcuts may retain their old icon.

## Shop script 0.97.0 and site update

- **Photos beside goods in admin orders.** New and edited orders show each good's cover photo on the left, like the Drop editor, with the existing placeholder when there is no photo. Goods with saved options have a required dropdown on new lines; existing choices and prices stay until deliberately changed (ADMIN-ORDER-GOODS-01).
- **Customer email item names match checkout.** Order-received and updated-invoice emails show `Christmas wreath focaccia (Oregano)` instead of repeating `Option:`. Saved choices, quantities, add-ons and printed reports are unchanged (D-204).
- Follow **Order photos and email option names (script 0.97.0)** in `docs/SETUP.md`: paste, save and redeploy the existing web app as a **New version**, keeping its URL. No setup run, new permission, package or service. The minimum script stays 0.96.0; older replies still open safely but do not supply order photos or the corrected email names.

## Shop script 0.95.0 and site update

- **Options are back on goods.** In a good's **Sale settings**, add one option per line under **Options**. Customers choose one before adding the good. All options use the same price, recipe, ingredients, stock and quantity limits.
- Different choices stay separate in the cart, orders, invoices, emails and production reports. The baker can choose options in the order editor. Renaming or removing an option never changes saved order choices or their agreed prices (GOOD-OPTIONS-01, D-202).
- The site needs script 0.95.0. Follow **Options on goods (script 0.95.0)** in `docs/SETUP.md`: paste, save and redeploy the existing web app as a **New version**. No setup run, new permission, package or service. Older unused option groups stay inactive; no live data is migrated.

## Shop script 0.94.0 and site update

- **No free-form notes at checkout unless a good allows customization.** The checkout's first step (order questions, notes, inspiration photos) only shows when a good in the cart has **Allow customization requests** on. Otherwise the shop script saves no notes or photos (SF-CHECKOUT-01, D-199).
- **Payment terms on "How to reach you".** A **Payment terms** heading shows the payment deadline before the customer places the order (SF-CHECKOUT-02).
- **Hide the farmstand during a drop.** A drop's new **Hide farmstand while this drop is open** switch hides the storefront's Farmstand section and its link while the drop is open. The farmstand banner stays (SF-DROP-FARMSTAND-01, D-200).
- **Faded sold-out photos and a Copy button for the payment note** (SF-SOLDOUT-01, SF-COPY-01).
- **About sits between a drop's menu and the Farmstand** while a drop is open, so the two menus aren't confused (SF-LAYOUT-01).
- **Orders is the first tab again.** It starts on the drop that's open, with a **Filter by drop** picker beside search and a badge on each drop order. **Bake & print** is a button on Orders. A drop's page now shows just its details, with **See orders** (ADMIN-ORDERS-02, D-201).
- The site needs script 0.94.0. Follow **Checkout and drop updates (script 0.94.0)** in `docs/SETUP.md`: paste, save, run **setup** once for additive schema 22, then redeploy as a **New version**. No new permission, package or service.

## Shop script 0.93.0 and site update

- **Archive messages and reviews first.** Inbox now has a shared **Archived** tab. **Archive** moves an item there immediately; **Restore** brings it back. Archiving a review also hides it from the storefront, and restoring does not publish it again. Archived messages no longer count toward the Inbox badge (INBOX-ARCHIVE-01, D-198).
- **Delete only from Archived.** **Delete** asks **You want to delete this?**, with **Delete** and **Cancel**. The script refuses permanent deletion of an active item, even from an older app.
- The site needs script 0.93.0. Follow **Archive messages and reviews (script 0.93.0)** in `docs/SETUP.md`: paste, save, run **setup** once for additive schema 21, then redeploy the existing web app as a **New version**. Existing messages and reviews stay active. No new permission, package or service.

## Shop script 0.92.1 and site update

- **Fix valid photos being refused by the shop script.** Photo-link validation no longer needs the browser's `URL` API, which Google Apps Script does not provide. This affected reading existing photos and adding further photos (GOOD-PHOTOS-02).
- Publish the site update, paste the updated script into the existing `shop.gs` (or `Code.gs`), click **Save**, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No new permission or schema change. If you already ran **setup** for 0.92.0, you do not need to run it again.

## Shop script 0.92.0 and site update

- **Up to six photos for each good, box or add-on.** In the item's editor, add photos, move them earlier or later, and remove them. The first is the cover everywhere. Removing a photo only takes it off that item; its file stays in Drive (GOOD-PHOTOS-01, D-197).
- **Swipe through the details.** Customers can swipe or use quiet arrows and position dots in good, box-content and add-on details. Keyboard controls work too. There is no automatic slideshow; menu cards still show only the cover.
- Publish the site update, then follow **Multiple item photos (script 0.92.0)** under **Updating the script later** in `docs/SETUP.md`: paste the new script, click **Save**, run **setup** once for additive schema 20, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. Existing photos remain the covers. No new permission, package or service.

## Shop script 0.91.2 and site update

- **Invoice headers follow your email logo position.** The logo link now sits in a full-width flex wrapper and follows **Emails > Logo position** (Left or Center). The header stack has a `3rem` gap; the existing logo appearance and link back to the storefront stay unchanged (INV-HEADER-02).
- Publish the site and paste the updated script into the existing `shop.gs` (or `Code.gs`), click **Save**, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run or new permission is needed. Until the script is updated, invoice logos stay left-aligned.

## Site update

- **Add-ons look like part of the good's list.** In the good panel, each add-on now shows like a box item, with its photo, name and a tap to see more, set in behind a **+** so it reads as an extra. A free gift sits under an **Add-on** heading marked **Free**; optional add-ons keep their tick box. On a box, add-ons come right after **In this box**, and **Ingredients** moves to the very bottom, below the note. Site only; no script update (ADDON-03, D-193).

## Shop script 0.90.0 and site update

- **Customer notes are your choice for each good.** In **Goods > edit a good > Sale settings**, turn on **Allow customer notes** only for goods that accept them. It is off for all existing and new goods by default, including boxes. Customers otherwise see no **Note for the baker** field. Past orders and the separate order-level notes are unchanged (GOOD-NOTES-01, D-194).
- Paste the new script, click **Save**, run `setup` once (or tap **Set up my Sheet**) to add the new Goods column, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. Publish the site update too; it needs script 0.90.0.

## Shop script 0.89.0 and site update

- **Free gifts with a good.** An add-on can now be **Always included (free gift)**, like a free ornament with a box. Customers see it as a free gift with a gift icon and can't untick it; it shows under its good on the cart, checkout, receipt and invoice at no charge (ADDON-02, D-193).
- Paste the new script, click **Save**, run `setup` once (or tap **Set up my Sheet**) to add the new Goods column, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. The site needs 0.89.0.

## Site update

- **Switching tabs keeps your place.** Goods/Boxes/Add-ons and Sale settings/Recipe no longer jump to the top when tapped. Opening another admin page or record still starts at the top, and Back keeps its existing behavior. No shop script update needed (SCROLL-TABS-01).
- **App updates are picked up more reliably.** The storefront and admin now check for a new app on opening, returning to a tab or Home Screen app, reconnecting, and every minute while visible. Tabs also catch updates activated by another tab. Reloading still waits if something has been typed on the current screen. Offline devices update when they reconnect and resume; publishing may take time to reach the host's caches. No shop script update or reinstall is required (UPDATE-03, D-191).

## Shop script 0.87.0 and site update

- **Payment options appear as soon as the order is saved.** **Place order and pay** now gets the payment details back with the order, instead of asking the shop a second time. While it works, the dialog shows the bakery loader: "Saving your order and writing up your invoice…". Your own checkout no longer sends you a false "customer opened the invoice" alert (PAY-CHECKOUT-03, D-189).
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run, new permission or package. Until you update, the site still works, just with the older, slower step.

## Shop script 0.86.0 and site update

- **The admin is built around drops.** The tabs are now **Drops**, **Farmstand**, **Goods**, **Inbox** and **Settings**. Opening the admin takes you to the current drop. Each drop has its own page with **Orders**, **Bake & print** and **Details** tabs, so printing only ever covers that drop. **Find an order** and **Orders without a drop** are on the Drops list. Every new order picks a drop. Pause and blocked days moved to **Settings › Ordering rules**; Messages and Reviews share the **Inbox** tab. Old links still work (NAV-DROPS-01, D-190).
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run, new permission or package. The site needs script 0.86.0 or later.

## Shop script 0.85.0 and site update

- **Customer emails no longer hold you up.** **Confirm payment received** with **Email a receipt**, **Send invoice** and **Payment hasn't arrived** now change the order at once, like other quick saves, and work offline. The email goes out in the background. You only see a pop-up if an email didn't go out (no address, Gmail's daily limit, or a send problem); it stays until you close it (SYNC-02, D-188).
- **I sent payment is instant for customers.** **Let them know** shows "Payment reported - awaiting verification" right away and finishes sending even if the customer closes the page. If the shop refuses it, the form comes back with the reason.
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same URL. No `setup` run, new permission or package. The new script makes sure a retried invoice or "payment hasn't arrived" note is never emailed twice.

## Site update

- **Payment prompt opens immediately.** Pressing **Place order and pay** opens the dialog on the order screen while the order and invoice are prepared in the background. Payment links fill in with the accepted order's final amount and reference. **View invoice** uses the prepared invoice instead of starting another loading step; retrying payment preparation never places another order. No script update or payment-policy change (PAY-CHECKOUT-02, D-187).
- **Checkout goes straight to payment.** **Place order and pay** opens the private invoice and its **Payment required** prompt, with the amount, deadline and configured payment methods. **View invoice** only closes the prompt; it does not confirm payment. Payment stays above pickup and items, and unpaid invoices no longer say **Order received**. No new script update, service or payment integration (PAY-CHECKOUT-01, D-185).
- **The test code stays in the address again.** When you open your test link, `?test=` and the code now stay in the address bar, even on the request form, so it's clear you're on a test page. **Leave test mode** removes it. Don't share an address copied while testing; if you do, make a new test link on the Drops screen (TEST-02).

## Shop script 0.84.0 and site update

- **Pay now, fulfill only after full payment.** Regular, drop and manual orders offer the full balance without waiting for review. Unpaid/partly paid, zero and unpriced work stays in **Requests**; only verified full payment makes it **Open**. **I sent payment** remains an unverified claim. No Pay Later button or payment-provider integration (PAY-WORKFLOW-01, D-184).
- **Payment deadlines:** **Settings > Payment methods** starts at 3 days before pickup/delivery. Each order keeps its saved deadline even if policy or pickup changes. One reminder before the deadline, persistent overdue warnings and an owner alert replace automatic cancellation: check payment and cancel by hand. Unpaid stock stays held until canceled.
- Production reports, calendars, routes, pickup reminders and completion require full recorded payment. Existing Complete/Canceled history, private links, payment handles and deposit data are preserved; Farmstand is unchanged.
- Coordinate the site/script release with ordering paused; paste the script, run **setup** for additive schema 16, then **Deploy > Manage deployments > Edit > New version > Deploy** with the same URL. Review legacy unpaid orders with no deadline. Customized Sheet report tabs are not overwritten: use the app's **Print** tab until following **Refresh the Sheet reports for paid-only orders** in `docs/SETUP.md`. No new package, permission or service.

## Site update

- **Simpler goods filters.** Menu and Farmstand now have one **Category** picker that picks a single category, and the **Tags** picker is gone. Instead, the search box also finds goods by their tags, so typing "vegan" shows goods tagged Vegan, as well as matching names and descriptions (SF-FILTER-02, D-182). No script update needed.

## Shop script 0.83.0 and site update

- **Resize and position your email heading logo.** Under **Settings > Messaging > Emails**, choose a logo, set **Logo height (pixels)** from 32 to 192, and choose **Left** or **Center** under **Logo position**. The preview updates as you adjust it. The default is 96 pixels and Left; the footer logo and shop-name alt text are unchanged (EM-03, D-181).
- Publish the site update, paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions or required `setup` run: saving adds the private settings.

## Site update

- **Pay-in-full orders now say Confirm payment received** instead of **Record deposit**. When an order's deposit is its whole total (drops, or a 100% deposit), the main button on the order records the full payment and **Mark as paid** no longer repeats under More. Orders with a partial deposit are unchanged (PAY-FULL-01).

## Shop script 0.82.0 and site update

- **Customers can now see a cash option on their order page.** **Settings > Payment methods** has a new **Cash** box: type how you take cash, for example "Cash at pickup", and it shows under **Pay** once you send the invoice. Leave it blank if you don't take cash (PAY-CASH-01, D-179).
- **The order page now uses your storefront header**: the same header logo (light and dark, tinted or not) and the same "show shop name" setting from Brand, instead of only the main logo (INV-HEADER-01, D-179).
- Venmo, Cash App, PayPal and Zelle only appear when you fill in their boxes in **Settings > Payment methods**.
- Publish the site update, paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions or required `setup` run: saving Payment methods adds the new setting.

## Shop script 0.81.0

- **One email address gets at most 4 "Order request received" emails a day.** The 5th request in 24 hours is still saved and you still get your alert; the customer just doesn't get another confirmation, and the Log notes it. This stops strangers using the order form to flood someone's inbox. Invoices, receipts, payment notes, updated invoices and reminders you send are never blocked. Test orders don't count (REQ-EMAIL-02, D-178).
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions, Sheet changes or `setup` run.

## Shop script 0.80.0

- **Customers now get an "Order request received" email** as soon as they send any order request, drop orders included. It lists the day, the items and the estimated total, says you'll review it and send the invoice, and links to their order page. Test orders get it too, marked **Test order**, so you can check it with the test link. Requests with only a phone number get no email. Your own new-order alert is unchanged (REQ-EMAIL-01, D-177).
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions, Sheet changes or `setup` run.

## Shop script 0.79.0 and site update

- **Settings > Messaging > Emails > Email heading** now lets you use your **Main logo**, **Header logo** or **Second header logo** from Brand instead of the shop name. The logo's alt text is the shop name when images don't load. If the chosen logo is removed, the heading returns to the shop name. Customer emails and owner alerts use the same choice; the footer is unchanged (EM-02, D-176).
- Publish the site update, paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions or required `setup` run: saving adds the new private setting.

## Shop script 0.78.2 and site update

- **All new orders need your review, including drops and test drops.** They arrive in **Requests**, not Open. Review the order and choose **Send invoice** before customers can pay; drops still owe the full amount. Existing orders are unchanged (ORDER-REVIEW-01, D-175).
- Drop checkout explains the review and links to **View your order**. Owner emails say **View the order**, not **Open the order**.
- Publish the site update, paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**, keeping the same deployment URL. No new permissions or Sheet changes for this update; if coming from before 0.78.0, run its Test mode setup too. Test with a new order.

## Shop script 0.78.1

- Order-alert emails now say **View the order**, not **Open the order**. Following the link views the record; it does not approve it or change its status (ORDER-REVIEW-01).
- Paste the new script, then **Deploy > Manage deployments > Edit > New version > Deploy**. No additional permissions or Sheet changes are needed for this wording update. The approval change is included in 0.78.2 above.

## Site update: customer order links

- Fixed **Pay for your order** and **View your order** after checkout opening **Page not found**. Both now use the existing private `/#/i/CODE` order-page address. Publish the site update; no shop script update or data change is needed (ORDER-LINK-01).

## Shop script 0.78.0

- **Test mode.** Turn on **Test drop** on a drop to hide it from customers. Open the **Test link** on the Drops screen on any phone to see test drops and place test orders, even while requests are off. Test orders send real invoices and emails marked **Test order**, but stay out of your stock, reports and prints. **Delete test orders** on the Orders list clears them. Turn the drop's Test switch off to go live (TEST-01, D-174).
- Paste the new script, run `setup` (adds the Test columns), then update the existing deployment (**Deploy > Manage deployments > Edit > New version**). No new permissions are needed.

## Shop script 0.77.0

- **Settings > Brand** has a new **Business details** box for things like your cottage food license number, your LLC name or a notice your state asks you to show. It appears in small print at the bottom of your storefront, one item per line (BRAND-DETAILS-01, D-170).
- Paste the new script, then update the existing deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed and no new permissions.

## Shop script 0.76.0

- Gets the admin ready to load straight from Firebase. Each signed-in device gets its own Firebase sign-in, and the script keeps a private list of them; signing out removes the device. The script also installs your Firestore rules for you: anyone can read only the storefront copy, only listed devices can read your shop's data, and no browser can write (FB-04, D-168).
- Paste the new script **and the new `appsscript.json`** (it adds the Firebase permission), run `authorize` and approve the new Firebase permission, then update the existing deployment (**Deploy > Manage deployments > Edit > New version**). Then follow **Let admin devices sign in to Firebase** in the setup guide.

## Shop script 0.75.0

- If you've set up Firebase (**Make the storefront load fast** in the setup guide), the script now keeps a copy of your shop's tabs in your own Firestore: after every save, and every night at 2 am for edits made straight in the Sheet. Your Sheet stays the main copy and nothing in it changes. This prepares a faster admin (FB-03, D-167).
- Paste the new script, run `setup` (adds the nightly job), run `copyToFirestore` once and check its log, then update the existing deployment (**Deploy > Manage deployments > Edit > New version**). No new permissions are needed.

## Shop script 0.74.0

- **Settings > Storefront content > Gallery** accepts photos not tied to a good, such as your farm or farmstand. Choose **Upload a photo not tied to a good**, add a caption and choose a photo. Good-linked photos still work as before; the gallery still shows 3 to 6 photos (SF-GALLERY-02, D-162).
- Paste the new script, run `setup` to add the Gallery caption column, then update the existing deployment (**Deploy > Manage deployments > Edit > New version**). Existing photos and Sheet cells stay intact; the shop link stays the same. No new permissions are needed.

## Shop script 0.73.0

- The **Farmstand**: a new admin page to list goods for the farm stand with Available, Sold out or Coming soon and an optional count, a small photo, where to find it and a usual closing time. One tap opens or closes it; it closes itself at the closing time, and no one gets reminders (FS-01, FS-02, FS-03, D-155). The storefront shows a Farmstand section after the menu, marked **Buy in person only**.
- The banner across the top of the storefront now only says whether the farmstand is open or closed; the News banner is gone, and an open drop shows a **Now taking orders** badge in its hero instead (BANNER-02, D-157).
- **Visible sections**: every storefront section has a **Show on storefront** switch, also gathered under **Settings > Storefront content** (VIS-01, D-158).
- Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.72.0

- An SVG header logo can be shown in one color the baker picks, one for light mode and one for dark mode, under **Settings > Storefront content > Header** (SF-HEADER-03, D-152). The app saves a small outline of each SVG logo when it's uploaded, so add an SVG logo again under **Settings > Brand** if it was added before this update. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.71.0

- A second header logo under **Settings > Brand**, and separate header logo choices for light and dark mode under **Settings > Storefront content > Header** (SF-HEADER-02). Dark mode uses the light mode logo unless the baker picks another. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.70.0

- The baker can upload a second, header-only logo under **Settings > Brand**, then pick which logo shows at the top of the storefront and whether the shop name shows beside it under **Settings > Storefront content > Header** (SF-HEADER-01). Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.69.1

- 31 more hero icons to pick from, such as a Christmas tree, gift, menorah, wood and sports balls (SF-HEROICONS-02). Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.69.0

- The baker can pick the three faint icons behind the top of the storefront under **Settings > Storefront content**, and give a drop its own with **Use special hero icons for this drop** in the drop editor (SF-HEROICONS-01, D-151). Paste the new script, update the deployment (**Deploy > Manage deployments > Edit > New version**), then run `setup` once: it adds a `hero_icons` column to the **Drops** tab.

## Shop script 0.68.0

- Keeps a ready copy of your storefront in your own free Firebase database, so customers see the menu at once instead of waiting about 3 seconds for the script to start (STORE-FAST-01, D-149). It refreshes after every save and new order, and every 10 minutes for edits made straight in the Sheet, writing only when something changed. New `publishStorefront` runs it by hand. Paste the script, run `authorize` once (it turns on the 10-minute check), and update the deployment (**Deploy > Manage deployments > Edit > New version**). Set up Firebase first: see **Make the storefront load fast** in the setup guide. Without the `FIREBASE_PROJECT_ID` script property, nothing changes.

## Shop script 0.67.0

- Adds `checkFirestore`, a one-time test for a faster storefront (STORE-FAST-01, D-149): it checks that the script can save a copy of the menu in your own free Firebase project, and that customers' phones can read it. The new `appsscript.json` adds permission to use Firestore, so paste the script and the manifest, run `authorize` and approve it, then update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.66.0

- The baker can set how light the background is in light and dark mode, and how much cards stand out from it, under **Settings > Appearance > Background** (D-147). Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.65.0

- The baker can show the shop logo on the bottom edge of the storefront cover photo, as a circle, rounded square or square (D-146). Set it under **Settings > Storefront content**. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the settings.

## Shop script 0.64.0

- The small line above the storefront headline (the **Eyebrow**) can be the baker's own words, set under **Settings > Storefront content** (D-145). Blank keeps the shop name. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed: saving adds the setting.

## Shop script 0.63.0

- A shop can have a **secondary color** for section labels and their icons on the storefront (D-144). Adds the `secondary_color` setting and a `secondary_color` column on the **Drops** tab. Paste the new script, update the deployment (**Deploy > Manage deployments > Edit > New version**), then run `setup` once. Until you do, section labels stay gray.

## Shop script 0.62.0

- Boxes open on the storefront like any good, and each good in a box has its own preview with **Back to box** (D-142). The **Part of a box** cards are gone. A drop that is upcoming or open shows and sells its goods even when they are Hidden or not for sale, and the script refuses changes to their Status, For sale and Offer it on until the drop is over. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.61.0

- Archived goods and boxes can be deleted for good (D-141). The script refuses one still in a box, a drop that isn't over, or an order that isn't finished. Its photo and recipe Doc go to the Drive trash. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.60.0

- Goods inside a box that aren't sold on their own now show on the storefront to look at, marked **Part of a box**, with nothing to order or message (D-139). Goods and boxes whose dates all start later, and every good in an upcoming drop, are marked **Coming soon**. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.57.0

- Instant saves (D-134): the script refuses a change to something that was changed on another device after this one loaded it, and says so. Paste the new script and update the deployment (**Deploy > Manage deployments > Edit > New version**). No `setup` needed.

## Shop script 0.56.0

- A drop can have its own colors (D-131). Adds four columns to the **Drops** tab. Paste the new script, update the deployment (**Deploy > Manage deployments > Edit > New version**), then run `setup` once.

## Shop script 0.53.4

- Allow an independently confirmed destination on recipe preview, checked before reading shop rows. Existing unpinned preview remains compatible.
- Add `--sheet-id` to private batch generation so both preview and apply refuse a different spreadsheet. No manual copying of an ID from a previous run is needed.
- Clarify old-versus-new spreadsheet confirmation during migration. Recovery belongs to its original Sheet; a fresh import into a confirmed new shop never edits or deletes the old shop's records or Docs.
- No new permissions, Sheet columns or HTTP actions. Open the intended Sheet's **Extensions > Apps Script**, replace the general script, run the private preview/apply, remove the private file after reconciliation, then update the existing deployment using **Deploy > Manage deployments > Edit > New version**.

## Shop script 0.53.3

- Add explicitly approved, editor-only recovery for a stopped recipe import: check exact existing Good/Doc IDs, preserve completed recipes and fill only untouched, missing recipe details.
- Recovery preview makes no changes. Apply rechecks the entire plan under the lock and records a one-attempt reservation before creating anything; uncertain writes cannot be retried automatically.
- No new Goods are created by recovery, and existing recipe content is never replaced. Requested publication happens only after the whole recovered batch verifies.
- No new permissions, Sheet columns or HTTP actions. Run the separate private recovery preview/apply functions from the editor, remove that private file, then update the existing deployment using **Deploy > Manage deployments > Edit > New version**.

## Shop script 0.53.2

- Fix recipe Doc verification when Google exports a degree symbol as `&deg;`. Actual temperature changes and missing text still block the import.
- Warn that Goods may already be Active only if publication was attempted.
- This fixes verification, not recovery of a previously stopped batch. Do not rerun a partial import or delete existing records.
- No new permissions or Sheet layout. For new imports, update the script using **Setup > Updating the script later**, steps 1 and 4; an already-current Sheet does not need `setup` again.

## Shop script 0.53.1

- Add explicit owner-approved publication for recipe imports. Goods still start Hidden; `publish: true` makes them Active only after every recipe verifies. Their recipe Docs remain private.
- Preview reports the publication choice. Interrupted publication reports uncertainty, clears the storefront cache and never retries or overwrites old Goods.
- No new permissions, Sheet layout or HTTP action. Update the script using **Setup > Updating the script later**, steps 1 and 4; no `setup` rerun is needed for an already-current Sheet.

## Shop script 0.53.0

- Add an editor-only recipe batch importer for reviewed image extractions. It previews without changing data, checks the destination Sheet, and creates only new Hidden Goods, ingredient rows and private recipe Docs.
- Existing names and repeat import keys are blocked. Interrupted imports report known IDs for reconciliation instead of overwriting records or retrying uncertain writes.
- No new Sheet columns, permissions, public API actions or sign-in changes. Existing Goods saves and starter recipe Docs keep their behavior.
- Update the shop script using **Setup > Updating the script later**, steps 1 and 4. No additional authorization or `setup` run is needed for an already-current Sheet. Follow **Import recipe images with an agent** before running any batch.
