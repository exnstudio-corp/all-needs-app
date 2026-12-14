# All Needs — Product Management System

A merchant-run storefront for phone accessories and repair parts, plus a
password-protected dashboard for managing stock, pricing, and incoming
client suggestions.

Stack: **HTML / CSS / vanilla JS** on the frontend, **Netlify Functions**
(Node) as the backend, **Supabase** (Postgres + Storage) for data and images.

---

## 1. Project layout

```
public/                  → deployed as the site root
  index.html              storefront (Stock / New / Misc + search + suggestions)
  dashboard.html           merchant dashboard (login-gated)
  css/style.css            shared styles
  css/dashboard.css        dashboard-only styles
  js/toast.js               toast notifications (no browser alert() anywhere)
  js/api.js                  fetch wrapper + session-token handling
  js/whatsapp.js              builds the "Order now" wa.me link
  js/main.js                   storefront logic
  js/dashboard.js               dashboard logic
  assets/logo.png                placeholder logo — swap for your own (keep it square)
  robots.txt / sitemap.xml

netlify/functions/       → serverless API (deployed automatically by Netlify)
  config.js                public, non-secret settings (WhatsApp number)
  login.js                  checks DASHBOARD_PASSWORD, issues a JWT session
  items-list.js               public: items for a given section
  items-search.js              public: exact-phrase search
  items-add.js                  dashboard: create an item
  items-remove.js                dashboard: delist or permanently delete
  pricing-list.js / pricing-set.js   dashboard: per-model pricing
  suggestions-add.js               public: the Misc suggestion box
  suggestions-list.js                dashboard: inbox (suggestions + low-stock alerts)
  upload-image.js                     dashboard: image upload with 15-bucket rotation
  models-list.js                       dashboard: known model names, for autocomplete
  _supabase.js / _auth.js / _buckets.js / _pricing.js / _respond.js   shared helpers

supabase-schema.sql      → run once in the Supabase SQL editor
netlify.toml              → build, redirects, and security headers
package.json               → @supabase/supabase-js + jsonwebtoken
```

---

## 2. Supabase setup

1. Create a new Supabase project.
2. Open the SQL editor and run **`supabase-schema.sql`** in full. It creates:
   - `items`, `pricing`, `suggestions`, `bucket_usage` tables (RLS enabled,
     no anon policies — only the service-role key used by the functions
     can read/write them)
   - 15 public-read storage buckets: `item-images-1` … `item-images-15`
3. From **Project Settings → API**, copy:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` secret key → `SUPABASE_SERVICE_ROLE_KEY` (never expose this to the browser)

---

## 3. Environment variables (Netlify)

Set these under **Site settings → Environment variables**:

| Key | Example | Notes |
|---|---|---|
| `SUPABASE_URL` | `https://xxxx.supabase.co` | from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...` | from Supabase — server-side only |
| `DASHBOARD_PASSWORD` | a strong passphrase | the merchant's login password |
| `JWT_SECRET` | a long random string | signs dashboard session tokens — generate with `openssl rand -hex 32` |
| `WHATSAPP_NUMBER` | `260971234567` | merchant's WhatsApp number, digits only, country code first, no `+` |

None of these are committed to the repo. `config.js` is the only function
that returns anything to the browser, and it only ever returns
`WHATSAPP_NUMBER` — never the password, JWT secret, or Supabase keys.

---

## 4. Deploy

1. Push this project to a Git repo (or drag-and-drop the folder into Netlify).
2. In Netlify: **Add new site → Import from Git**, or connect the repo.
3. Build settings are already defined in `netlify.toml`:
   - Publish directory: `public`
   - Functions directory: `netlify/functions`
   - Build command: `npm install`
4. Add the environment variables from step 3.
5. Deploy. Visit `/` for the storefront and `/dashboard.html` for the login.

Before going live, update the canonical URL in `index.html` and the `<loc>`
in `sitemap.xml` from `/` to your full production URL, and swap
`public/assets/logo.png` for the real logo (square image works best).

---

## 5. How a few of the trickier features work

**Automatic pricing.** Items don't store a fixed price. When items are
fetched, each one's `model_name` is matched (case-insensitively) against
the `pricing` table; if a match exists, that price is shown. Editing a
price in the dashboard's Pricing tab therefore updates every item sharing
that model name instantly, with nothing to re-save on the item itself. If
no pricing entry matches, an item's own optional `manual_price` is shown
instead.

**Remove vs. delete.** The Remove button on Stock/New/Misc in the
dashboard "delists" an item — it clears its target sections, stock count,
and images, but keeps the `items` row (and any matching `pricing` row) so
the model can be relisted later without re-entering its name or price. A
full permanent delete is available via the `items-remove` function's
`"delete"` mode for cases where a model/name record itself should be
removed — this is intentionally not wired to a dashboard button by
default, since the brief calls for Remove to spare model/name data unless
explicitly edited or deleted.

**15-bucket image rotation.** `bucket_usage` tracks bytes used per bucket.
Each upload picks the first bucket (in order 1→15) with room for the file;
once a bucket passes ~45MB it's skipped in favor of the next one. If all
15 are full, uploads are rejected with a clear toast rather than failing
silently.

**Low-stock alerts.** The Inbox tab combines client suggestions with a
live query for any listed item where `stock_count < 2`, surfaced as
`"Low on [name]. Remaining in stock [number]."` — no separate table to
keep in sync.

**Misc warning.** A `localStorage` counter shows the caution banner/modal
for a visitor's first two visits to Misc, then stops.

---

## 6. What's new in this update

**Sticky, full-width nav that adapts to screen size.**
- Phone: top bar, sticky, full width (unchanged look).
- Tablet/iPad (768–1023px): sticky **bottom** bar, icon + label.
- Laptop and up (1024px+): **left sidebar**, icon + label, collapsible via
  the arrow button at the bottom of the nav (state persists in
  `localStorage`). The dashboard's Stock/New/Misc/Manage/Add item/Pricing/Inbox
  tabs live in the same nav and follow the same behavior.

**Light mode.** The circle-half icon button in the header toggles a
grayish light theme (`data-theme="light"` on `<html>`), persisted in
`localStorage`. Dark stays the default.

**Dashboard → Manage.** Lists every item currently listed on Stock, New,
and/or Misc — one row per item, since an item is a single database row
even when its `target` covers more than one section, so nothing repeats.
Each row has an editable "In stock" number, defaulted to the current
value; the Update button only enables once you actually change it.
Setting stock to **0** does not delete the item — it simply stops
appearing on Stock/New/Misc (the dashboard nav itself never changes) until
it's restocked above 0 from the same Manage screen.

**Inbox — 48-hour alerts, 3-week suggestions, Create Inquiry.**
- Depleted/low-stock alerts (stock < 2) now disappear from the Inbox on
  their own 48 hours after the item first dropped low — no manual
  dismissal needed.
- Suggestions are kept for 3 weeks; a daily scheduled function
  (`cleanup-suggestions.js`, `@daily`) permanently deletes anything older,
  and the Inbox query also hides them defensively in the meantime.
- **Create Inquiry** (button in the Inbox panel) opens a small dialog to
  pick a start date & time, then downloads a `.txt` file listing every
  *stock item* (never suggestion messages) that has been depleted or under
  5 units since that moment, one line per item as `Model name: count`.

These all rely on a new `items.low_stock_since` column — see the
migration block at the bottom of `supabase-schema.sql` if you're updating
an existing database rather than starting fresh.

## 7. Notes

- No `alert()`/`confirm()` anywhere — all feedback goes through the toast
  system (`js/toast.js`).
- The dashboard's Remove button asks for one extra click ("Confirm
  remove") within 4 seconds, rather than using a browser `confirm()`.
- Images are capped client-side and server-side at 200KB and only accepted
  for `phone`-type items, per the brief.
- Content-Security-Policy in `netlify.toml` locks scripts to same-origin;
  Font Awesome and Google Fonts are the only external origins allowed, and
  only for CSS/fonts.

## 8. Latest round — Gallery, ordering quantity, announcements, bug fixes

**Order quantity.** "Order now" opens a small dialog asking how many the
client wants (capped at the item's current stock) before building the
WhatsApp message. The message includes the chosen quantity and no longer
mentions how many are left in stock.

**Announcements.** A reserved item type, added from the same "Type"
dropdown in Add Item. Announcements only ever list on New, have no price
or stock, can't take images, and are excluded from Manage, low-stock
alerts, and Create Inquiry (none of those concepts apply to them).

**Item / announcement detail dialog.** Clicking any card opens a modal
with the full description and, for phone items, a small clickable photo
thumbnail. Clicking that thumbnail opens the full-screen viewer described
below.

**Gallery.** New nav item, on both the storefront and dashboard.
- Dashboard → Gallery: upload a standalone shop photo (model/item name,
  optional manual price, optional description, one image up to 500KB).
  These live in their own rotating pool of 20 storage buckets
  (`gallery-images-1..20`), separate from the 15 used for phone item
  photos — same spill-to-the-next-bucket logic, just a second pool
  (`_bucket-pool.js` now backs both; see `_buckets.js` vs
  `_gallery-buckets.js`).
- Any phone item's own photos automatically also show up in the Gallery
  (`gallery-list.js` merges standalone uploads with every listed phone
  item's `images`) — no need to re-upload them.
- Storefront → Gallery: a labeled photo grid. Clicking a photo opens it
  full screen with Close and Download. The downloaded file is named
  `Model name@price.ext` (price omitted if the entry has none).

**Bug fixes.**
- *Announcements still showing "Order now" in the detail dialog*: this
  was a genuine CSS bug, not a logic bug — `.btn { display: inline-flex }`
  was silently overriding the browser's own `[hidden] { display: none }`
  rule, because author stylesheets always beat the User-Agent stylesheet
  regardless of selector specificity or order. Fixed with one global rule
  in `style.css`: `[hidden] { display: none !important; }`. This also
  quietly fixed a couple of other elements that used `.hidden = true/false`
  in JS but had their own explicit `display` set in CSS (the layout
  toggle, the Manage batch action bar).
- *Phone photo not appearing as an expandable thumbnail*: the detail
  dialog now shows a small clickable thumbnail instead of a large hero
  image; clicking it opens the same full-screen lightbox used by the
  Gallery.

**Keyboard navigation & tooltips.** Every icon-only button and nav tab now
has a `title` (hover tooltip) and matching `aria-label`, including on the
collapsed sidebar where the text label is visually hidden. All cards and
gallery tiles are real, tab-reachable `<button>`/interactive elements
with Enter/Space support. A single global `Escape` handler closes
whichever modal or overlay is currently open (search, detail dialog,
lightbox, order-quantity dialog, misc warning, inquiry, batch price) on
both pages. This is a solid baseline (native focusable elements, visible
focus rings already in `:focus-visible`, Escape-to-close, hover+SR
labels) rather than a full WCAG modal focus-trap implementation — tabbing
through a modal will cycle through the rest of the page too, it just
won't get stuck.

## 9. Latest round — dashboard search, Sort (demand priority), PWA, UX polish

**Dashboard-wide search.** A search bar sits above every tab except Add
Item. It filters and re-renders whatever's already loaded on the current
tab, in that tab's own layout — cards for Stock/New/Misc, table rows for
Manage/Sort/Pricing, tiles for Gallery, list items for Inbox. Matching is
case-insensitive substring ("exact phrase"), not fuzzy. Switching tabs
clears the search so a stale filter never lingers.

**Sort (per-model demand priority).** Every place the app used to hardcode
"low stock" at a fixed number (2 for the Inbox alert, 5 for Create
Inquiry and the LOW badge) now reads a single per-model value instead,
stored in the new `stock_thresholds` table via `_thresholds.js`. Unset
models fall back to 5. The Sort tab lists every non-announcement item
across Stock/New/Misc, with "Select more" → pick items → "Proceed" →
enter a value → "Save changes" — this also immediately recomputes
`low_stock_since` for every affected item against the new threshold
(`thresholds-batch-set.js`), so the Inbox reflects the change right away
instead of waiting for the next stock edit.

**Floating scroll-to-bottom button.** Appears while the page is scrolling
and fades out 3 seconds after it stops. Icon-only on phones, icon + label
on tablet and desktop, with a subtle hover lift on desktop; on tablet it
sits above the bottom nav bar rather than overlapping it. Scrolls to the
footer (or the end of the page, on the dashboard, which has none).

**Mouse-wheel horizontal scroll.** A plain vertical wheel now scrolls
horizontally-overflowing strips — the mobile nav row, Manage/Sort/Pricing
tables, the detail-modal photo thumbnail strip — without needing Shift.
It steps aside automatically for trackpad input that's already scrolling
sideways on its own.

**Smaller grid cards.** Storefront, dashboard, and Gallery grids all
switched from a fixed 4-column layout to a fluid `auto-fill` grid with
smaller cards, tighter padding, and smaller type — the same content,
noticeably less bulky per item.

**Logout, fixed for good this time.** Rather than trust another hand-written
class/state reset, logout now calls `Api.clearToken()` and does a hard
`window.location.reload()`. A full reload can't leave any stale in-memory
state behind — modals, select-mode, cached lists, anything a future
feature adds — because everything re-initializes from a clean slate and
reads the now-cleared token.

**PWA (installable, works offline for the app shell).** `manifest.json`
(storefront) and a separate `dashboard-manifest.json` (so installing from
`/dashboard.html` reopens the dashboard, not the storefront), a service
worker (`sw.js`) that precaches the app shell but always goes to the
network for `/api/*` and cross-origin requests, an `offline.html`
fallback, a full icon set (192/512/512-maskable/apple-touch-icon), and an
"Install app" button that only shows up where the browser actually
supports native install prompting (`pwa.js`). Note: `connect-src` in
`netlify.toml` now includes `https://*.supabase.co` — the Gallery
lightbox's download button does a cross-origin `fetch()` against Supabase
Storage, which the previous `connect-src 'self'` would have silently
blocked.

**AEO / crawler-friendliness.** `robots.txt` explicitly welcomes AI/answer-
engine crawlers (GPTBot, ClaudeBot, PerplexityBot, Google-Extended,
OAI-SearchBot, CCBot) alongside standard search bots. `index.html` has
expanded JSON-LD (`Store` + `WebSite` with a SearchAction + `FAQPage`)
and a `<noscript>` fallback with real shop info for crawlers that don't
execute JavaScript.

## 10. Latest round — second branch, PWA offline fix, 404 page, security

**Two shops, one database.** A new `branch` column (`main` / `new_station`)
on `items` and `gallery_images` lets a second physical shop share the same
Supabase project without mixing up whose stock is whose:

- Logging into `/dashboard.html` with `DASHBOARD_PASSWORD_BRANCH2` (new
  env var — see `.env.example`) opens the exact same dashboard UI, backed
  by the exact same database, but scoped entirely to that branch: Manage,
  Sort, and the Gallery's management view only ever show what THAT
  dashboard has added — brand new and empty the first time it's used. A
  small badge next to "All Needs" in the header shows which branch you're
  in.
- The branch a dashboard operates as is encoded in its login token
  (`_auth.js`) and is never trusted from a request body — every
  branch-aware endpoint (`items-add`, `items-manage-list`, `sort-list`,
  `items-update-stock`, `items-remove`, `items-batch-remove`,
  `gallery-add`, `gallery-remove`) reads it server-side, so one branch's
  dashboard cannot see or edit the other's rows even by guessing an id.
- The **public storefront merges both branches into one display**, exactly
  as before, with items and gallery photos from the new station carrying
  a small "New Station" badge (item cards, the detail dialog, and gallery
  tiles).
- Pricing, demand-priority thresholds (Sort), and the model-name
  autocomplete are deliberately left **global**, shared by both branches —
  the same model costs the same and is "low" at the same point everywhere,
  which seemed like the more useful default than forcing the merchant to
  configure both branches separately. Easy to change later if that
  assumption turns out wrong.
- Client suggestions are shared between both dashboards' Inboxes too
  (a suggestion isn't submitted to a specific branch), while low-stock
  alerts and Create Inquiry are branch-specific, since those are about a
  branch's own inventory.
- Run the migration block near the end of `supabase-schema.sql` against
  your existing database — it's additive and safe to re-run, and every
  existing row defaults to `'main'` automatically.

**PWA offline fix.** Found the actual bug behind "offline doesn't work
after installing": `sw.js` was precaching its app shell with
`cache.addAll()`, which is all-or-nothing — if even one of the ~15 listed
files had failed to fetch during install, for any reason, the *entire*
precache would silently never happen, leaving the service worker
registered but with nothing actually cached. It now caches each file
individually (`Promise.allSettled`, not `cache.addAll`), so one failure
can't sink the rest, and cache lookups now use `{ignoreSearch: true}` (some
browsers/launchers append a query string to an installed app's start URL,
which would otherwise miss an exact-match cache lookup and silently fall
through to the network). Cache version bumped to `v2` so anyone who
already installed the broken v1 gets the fix automatically.

**404 page.** `404.html`, styled like the rest of the site, added to the
service worker's precache list so it's available offline too. Netlify
serves it automatically for any unmatched path — no redirect rule needed.

**Security hardening.**
- `items-search.js` no longer builds a raw PostgREST filter string by
  interpolating the search phrase into it (`.or('model_name.ilike.%…%')`)
  — a real, if narrow, injection surface into Postgrest's own filter
  syntax via commas/dots/parentheses in the search box. It now fetches the
  same scoped result set items-list already uses and matches the phrase in
  plain JS, which can't be parsed as anything but a string.
- Login now uses a constant-time comparison (`crypto.timingSafeEqual`) for
  both dashboard passwords, and returns an identical error whether the
  password was wrong for branch 1, branch 2, or made up entirely — a
  failed guess can't reveal which password list it was checked against.
- Audited every `innerHTML` assignment across the frontend: none inject
  unescaped dynamic content — item names, descriptions, and suggestion
  text always go through `textContent` or the `escapeText()` helper, never
  directly into markup, so there's no reflected/stored XSS path through
  user- or merchant-entered data.
- `netlify.toml` gained `Strict-Transport-Security`, `Permissions-Policy`
  (camera/mic/geolocation/payment/usb all denied — none of these are
  used), and `frame-ancestors 'none'` in the CSP (a modern-browser
  reinforcement of the existing `X-Frame-Options: DENY`).
- Every dashboard write endpoint already validated its inputs server-side
  before this round; that didn't change, but is worth restating: the
  Supabase client's query builder (`.eq()`, `.insert()`, `.update()`, etc.)
  parameterizes values rather than concatenating raw SQL, so standard SQL
  injection was never a realistic risk here — the search-endpoint issue
  above was a PostgREST *filter-string* injection, a narrower and
  different thing, now closed too.

## 11. Third branch — Left Corner

Added exactly the way the New Station was, with the branch plumbing made
generic so a fourth is a few lines instead of a project.

- **Login:** a third password, `DASHBOARD_PASSWORD_BRANCH3` (see
  `.env.example`), opens the same dashboard scoped to `left_corner` —
  empty until it stocks something, tagged "Left Corner" in the header.
  Leave it unset and that branch simply can't log in.
- **Storefront:** Left Corner items and gallery photos merge into the same
  display as everything else, with a violet "Left Corner" badge (New
  Station stays blue, so the two are distinguishable at a glance).
- **Nothing else needed changing server-side.** Every branch-aware
  endpoint already read the branch generically from the login token, so
  only `_auth.js` (the allowed values), `login.js` (now loops over a list
  of password env vars instead of hardcoding two), and the schema's
  `branch` CHECK constraint needed to learn about the new value.
- **Run the migration block** near the end of `supabase-schema.sql` before
  anyone logs in as Left Corner — it re-creates the CHECK constraint to
  allow `'left_corner'`. Until it runs, inserts from that branch will be
  rejected by the database. Safe to re-run.
- **Adding a fourth branch later:** add its value to `BRANCHES` and
  `BRANCH_LABELS` in `_auth.js`, one line to `BRANCH_PASSWORD_ENV_VARS` in
  `login.js`, widen the CHECK constraint in the schema, add a label to
  `BRANCH_LABELS` in both `main.js` and `dashboard.js`, and copy the
  `left_corner` color block in `style.css`.

## 12. Batch and duplicate handling

- **Pending batch.** Items added from *Add item* now wait in a batch list
  until **Finish batch**. Each row can be edited or removed before then.
  Edits take effect only when the batch is finished, so the list reflects
  exactly what gets saved. **Discard batch** clears it and saves nothing.
- **Duplicates merge.** Adding a model that already exists in the same
  branch with the same type (case and extra spaces ignored) adds to the
  existing row instead of creating a second one. Stock values are summed,
  targets are combined, and photos are capped at three. Announcements are
  never merged, and a different branch is never merged into.

## 13. Signup, merchant accounts and legal pages (first stage)

- **Signup page** (`signup.html`) has three parts: about you and your
  business; branches and WhatsApp contact; and plan, payment and
  confirmations. Validation runs on the server (`_signup-rules.js`), so the
  browser form can't be bypassed. A hidden honeypot field catches simple bots.
- **Plans.** Basic is $19/month. Premium is $50/month or $500/year (about
  17% off yearly). Dollar amounts are shown with a kwacha equivalent using
  `KWACHA_PER_USD` from Netlify. Bank payment is shown as "coming soon" and
  is rejected by the server.
- **Payment.** Customers see the MTN or Airtel number and account name from
  the environment variables (`MTN_NUMBER`, `AIRTEL_NUMBER`, and the matching
  account names). A copy button copies the number. Customers are told they
  will receive login details by email once payment is confirmed. Payments
  are non-refundable, and the signup page says so.
- **Admin inbox.** Only the main dashboard shows the "New merchant signups"
  section, and it keeps requests for 30 days. Branch dashboards never see it.
  Requests are stored without any password.
- **Email drafts** are in `EMAIL_DRAFTS.md` for you to send manually.
- **Terms, Privacy and About** pages are drafts. They should be reviewed by
  a lawyer before going live. Replace the `[add your contact email]`
  placeholders. About credits EXN Studio with a link to exn-studio.netlify.app.
- **Login screen** has a "Create a merchant account" link to the signup page.

**Not built yet (later stages):** subscription plan enforcement; admin tools
to create branches and merchant accounts; suspension, closure and the
$0.20/day fee; renewal reminders; the unread-notifications badge; browser push
notifications; the custom-type confirmation for the main account; and moving
branch passwords from environment variables into the database as hashes
(`_passwords.js` is ready for this).

## 14. Client accounts, plans and admin tools (second stage)

- **Approving a signup** (main dashboard → Inbox → *Create account*) creates a
  client account with its own id (`m_…`). The password is generated once,
  shown once in the admin's inbox card with a copy button, and stored only as a
  scrypt hash. Approving the same request twice is refused.
- **Client login** uses the same password box. A client's password is checked
  against stored hashes. Suspended or closed accounts cannot log in.
- **Plan limits are enforced on the server** (`_plans.js`). Basic accounts
  cannot upload phone photos, Gallery photos, or custom item types. Premium
  accounts can. Attempts are refused before anything is written.
- **Data separation.** Each client's items and Gallery photos are stored under
  its own id and are only visible to its own login. The public storefront and
  Gallery show house branches only, so client listings never appear there.
- **House-only tools.** Pricing, demand thresholds, the model-name list and the
  Inbox suggestions remain shared, so client logins are refused access to them
  (403). These must be scoped per client before client accounts can use them.
  Until then, client merchants do not get per-model pricing.
- **Plan changes** (main dashboard → Client accounts) switch a client between
  Basic and Premium, monthly or yearly. Yearly is only available on Premium.
- **Deploy notes:** run the updated `supabase-schema.sql`. It adds the
  `merchants` table and replaces the branch check constraints so merchant ids
  are accepted. Existing house data is unaffected.

**Still to build:** suspension with the 48-day countdown, the $0.20/day fee and
the closed page; renewal and expiry reminders; creating branches under a client;
messages from the admin to clients; the unread badge; browser push notifications;
the custom-type confirmation for the main account; per-area permissions; and
per-client pricing and thresholds.

## 15. Per-client pricing and demand thresholds (third stage)

- **Scoped pricing and thresholds.** Model prices and demand-priority
  thresholds are now stored per scope. The three house branches share one
  scope named `house`, so house behaviour is unchanged. A client account
  uses its own id as its scope. Prices and thresholds set by one client
  never affect house items or another client's items.
- **Scoped item endpoints.** Item lists, adds, stock updates, the Sort
  recalculation and the Inbox alerts all read the caller's own scope.
  Changing a threshold only recalculates that caller's own items.
- **Basic accounts** cannot use per-model pricing (pricing-set and batch price
  return 403). They set a price on each item. Premium accounts can use
  per-model pricing.
- **Autocomplete** suggests only the caller's own model names.
- **Deploy notes:** run the updated `supabase-schema.sql`. It adds a `scope`
  column to `pricing` and `stock_thresholds` and changes their unique keys.
  Every existing row becomes `house`, so current prices and thresholds are
  unchanged.

**Still to build:** suspension with the 48-day countdown, the $0.20/day fee and
the closed page; renewal and expiry reminders; creating branches under a client;
messages from you to clients and the unread badge; browser push notifications;
the custom-type confirmation for the main account; per-area permissions; and
hiding the Pricing tab from Basic accounts (they currently see a clear
"Premium" message when they try to use it).

## 16. Suspension, closure, fees, renewals and messages (fourth stage)

- **Suspend / unsuspend** (main dashboard → Inbox → Client accounts). Every
  change asks for an explicit Yes or No. A suspended account has 48 days.
- **Closed after 48 days.** The rule is applied at login straight away, and the
  daily job writes it to the record. A closed client gets an activation fee of
  $0.20 per full day from the closure date.
- **Reinstating a closed account** needs the fee cleared first. The Yes
  confirmation asks you to confirm the fee was paid, and the amount is recorded
  as paid.
- **Login for suspended or closed accounts** goes to `closed.html`, which
  explains the 48 days and the fee.
- **Renewals.** Choosing a plan sets the renewal date: one month for monthly
  and one year for yearly. Month ends are clamped (31 Jan + 1 month = 28/29 Feb).
- **Daily job** (`subscription-sweep.js`, scheduled @daily):
  - closes accounts whose 48 days have run out, and sends a notice;
  - sends a renewal reminder when a plan is 3 days or less from renewing (once per period);
  - sends an "expired" notice once the period has passed (once per period);
  - does **not** suspend expired accounts automatically. That stays an admin decision.
  - deletes messages after one month.
- **Messages.** The main dashboard can message one or more selected clients.
  Clients see their messages in their Inbox, and the list is kept for one month.
- **Client Inbox** shows their own low-stock alerts. Shop-wide suggestions stay
  with the house inbox.

**Still to build:** creating branches under a client; the unread badge and browser
push notifications (including the iPhone home-screen step); the confirmation before
a custom type is added to everyone's dropdown; per-area permissions; hiding the
Pricing tab from Basic accounts.

## 17. Custom types, Basic pricing, unread badge (fifth stage)

- **Custom types.** When the main account adds a custom type, it asks Yes or No:
  "Add X permanently to the item type list for all stores?" Yes adds it to
  every branch's dropdown. Client accounts cannot add shared types.
- **Basic accounts** no longer see the Pricing tab or the uniform-price action.
  The plan comes back at login and is stored in the browser for the menu.
- **Unread badge** on the Inbox tab. The main account counts new signups,
  suggestions and one notification for any low stock. Client accounts count
  new messages and one notification for low stock. Opening the Inbox clears it.
- **Fixed:** the model autocomplete could crash if the server's reply was missing
  its list. It now always uses a list.

**Still to build:** browser push notifications (with the iPhone home-screen
steps); creating branches under a client; per-area permissions for branch logins.

## 18. Branch staff, per-branch permissions, push notifications (sixth stage)

- **Branches under a client** (Premium clients only). The main dashboard
  creates a branch with a unique name. A 12-character password is generated,
  shown once, and stored only as a hash. Every staff member at that branch uses
  the same password.
- **Branch permissions.** For each area (Stock, New, Misc, Gallery, Manage,
  Sort, Add item, Pricing, Inbox) the main account sets *Hidden*, *View only* or
  *Full access*. New branches start with full access. Hidden areas disappear
  from the branch's menu. The server enforces every level, so a branch cannot
  act on an area it isn't allowed, even by calling the API directly.
- **A branch uses its client's plan**, and is refused if the client is
  suspended or closed.
- **Push notifications** use the `web-push` library, declared in `package.json`.
  Alerts go to every device a branch has turned notifications on for:
  - a new signup (main account);
  - an admin message and renewal reminders (the client and all its branches);
  - low stock (that branch).
  Devices that return 404 or 410 are removed automatically.
- **Turning notifications on** is a button in the dashboard's Inbox. On iPhone,
  the steps to add All Needs to the home screen appear first, because iOS only
  delivers push to home-screen apps.
- **Setup:** generate keys once with `npx web-push generate-vapid-keys`, then set
  `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` and `VAPID_SUBJECT` in Netlify. Without
  these, the site works and simply sends no notifications.

**Not tested against real push services.** The sandbox could not reach the
package registry, so `web-push` was tested with a stand-in. The real delivery
path needs a live check: enable notifications on an Android phone and a
desktop browser, then send a test message.

**Still to build:** creating more than one branch from the client's own login
(branch management stays with the main account for now).

## 19. Login by name, and unique account names (seventh stage)

- **Login now needs a name and a password.** The name is the house account name,
  a client's username, or a branch name. Names are not case-sensitive.
- **House account names come from Netlify.** Set `DASHBOARD_USERNAME`,
  `DASHBOARD_USERNAME_BRANCH2` and `DASHBOARD_USERNAME_BRANCH3`. **Until these are
  set, the three house logins will not work.** Set them before you deploy.
- **Client usernames** are set by the main account when it approves a signup.
  Existing clients were given their id as a temporary username, so rename them
  before those clients try to log in.
- **Branch names** are the branch login. They are chosen when a branch is created.
- **Names are unique** across house names, client usernames and branch names.
- **Same answer for every failure.** A wrong name, a wrong password, or both
  return the same message in the same time, so a login attempt can't reveal
  which names exist.

**Run the updated `supabase-schema.sql`.** It adds the username column and the
unique-name indexes.

## 20. Billing page, plan changes, bulk add (eighth stage)

- **billing.html** (linked from the dashboard). Shows the current plan and renewal,
  then lets a client request a plan. The payment steps match the signup page.
- **When a plan can change.** Only when 3 days or less remain, or after expiry.
  The server enforces this; the page only reflects it.
- **Admin approval.** A plan change appears in the Inbox as "Plan change". Approving
  it after payment changes the plan and sets a new renewal date. No new account is created.
- **Bulk add** (Add item). Enter one model and the number of pieces. The number is
  added to the model's current stock, so the total is always correct. Duplicate rows
  of the same model are folded into one.
- **Fixed:** the Airtel-style oversized radio box on the signup and billing pages.

**Set `KWACHA_PER_USD` in Netlify** or the prices show "Kwacha rate not set yet".

## 21. Editing rules and premium labels (ninth stage)

- **Who may change an item.** Each item belongs to the login that posted it.
  - A **branch** changes only its own items. Items from its sibling branches
    appear read-only, marked "View only".
  - A **client** changes its own items and every item posted by its branches.
  - The **main (admin)** account changes the three house branches' items.
- **Browsing** (Stock, New, Misc) and **Manage** now use the same rule. Client
  accounts no longer see house stock in their own browse tabs; this was a leak
  through the public storefront list, now closed.
- **Premium features** stay visible, carry a yellow *Premium* label, and send
  a Basic account to `billing.html` when used: Pricing, custom item types,
  adding phone photos, uploading to the Gallery, and the uniform-price action.
  The server refuses these for Basic accounts as well.
- **Contact email** on the Terms, Privacy, About and closed pages is set to
  exnstudiocorp@gmail.com.

**Not yet built:** the Overview (item 6), the Sell feature (item 8), and the
pricing and thresholds that a branch sets (they still apply to the whole
client, not to one branch).

## 22. Overview, Sell, sales reports, owner-based prices (tenth stage)

- **Overview** (Overview tab). Each model with its total across the items you
  can see, and each owner's share listed separately. A branch sees its own
  items and sibling branches (view only). A client sees its own and its
  branches. The main account sees the house branches, plus a list of client
  accounts and their branches, with no stock counts for clients.
- **Sell** (`sell.html`, linked from the dashboard). Requires a login. Search
  your items, then Sell: 1 the item, 2 model and units, 3 price per unit,
  4 confirm. Only items in your own jurisdiction can be sold, including by the
  main account. Stock never goes below zero.
- **After a sale.** Stock goes down, the sale is recorded, and only the owning
  branch's devices get a push notification (a client's sales go to all its
  devices).
- **Sales inbox.** The main account's Inbox lists every sale. Other logins see
  sales of their own items. Use the From and To dates to show them.
- **Sales report.** Choose the dates and download a text report (Zambia dates).
  Each line shows the price sold at and the percent difference from the listed
  price (+ above, − below). The report ends with *Cash expected* (from the listed
  prices, left blank if any sold item had no price) and *Cash at hand* (what was
  actually charged).
- **Daily notice.** At 08:00 Zambia time, owners who sold yesterday and the main
  account get a notification that the report is ready. Reports can be downloaded
  at any time.
- **Prices follow the owner.** A branch's item uses the branch's own price, or
  its client's price if the branch has none. The client's and house items use
  their own. A client sees its branch's item at the branch's price.
- **Permission note:** selling uses the Manage area's write permission.

**Set `KWACHA_PER_USD` in Netlify** as before. Run the updated `supabase-schema.sql`
for the sales table.

## 23. Type first, branch ownership (eleventh stage)

- **Type first, then model.** Every item has a type. Add item asks for the type
  first; the model field stays locked until then and offers only that type's
  models. A new name can still be typed under the chosen type. Filters follow
  the same rule: choosing a type narrows the model list to that type.
- **Search is unrestricted.** Searching finds a model under any type.
- **Stock is counted per type and model.** P37 as a screen and P37 as a housing
  are separate, and "add to the existing total" only adds under the same type.
- **Branches see only their own items.** New Station and Left Corner see and
  change only their own stock. The Main account sees its own items plus the
  other houses' items, each tagged "From <branch>". Main can sell those items,
  and each sale is recorded under the owning branch.
- **Type list** now includes the main categories: LCD, Back cover, Housing,
  Battery, Charger, Cable, Speaker, Headset, Memory card and Glue.
