# DOCO storefront

## Project
Existing HTML/CSS/vanilla JavaScript website, with a small Express payment backend. Preserve the existing frontend design and structure.

## Run on Replit
Use the **Start application** workflow (or the Run button).

Command: `bash build.sh && node server/index.mjs`

Requires Node 22, `npm ci`, Replit PostgreSQL, the connected Stripe integration, and SESSION_SECRET. Run rebuilds the public website into `dist/` and serves only that directory plus `/api`. Restart after source changes.

## Publish
Publishing is configured as **Autoscale** because checkout needs a backend. Build: `npm ci && bash build.sh`. Run: `node server/index.mjs`. Production uses NODE_ENV=production and refuses to start with the wrong Stripe account or payments disabled. The verified public domains are https://docostrips.com (primary) and https://docobuild.replit.app. If domains change, verify publishing information and update the explicit checkout-origin allowlist and managed webhook URL. Never derive approved redirect origins from untrusted request headers.

Use Replit's Publish action to put the site live. Changes to the source require republishing to update the live site.

## Pages
- Checkout origins allowed by `server/checkout-origin.mjs`: `https://docobuild.replit.app`, `https://docostrips.com`, `https://www.docostrips.com`. Add any new custom domain there or checkout returns 403.
- `/`: home page (clean URLs: `/shop`, `/product?sku=multi`, `/creators`, `/thanks`, `/admin`; any `*.html` address 301-redirects to its clean form)
- `/shop`: shop
- `/product?sku=multi`: example product

Styles are in `css/style.css`, behavior and product data in `js/main.js`, and images in `assets/`.

## Stripe checkout
- The user approved real one-time and monthly subscription purchases, superseding the original catalog-only launch.
- Development uses the Replit-managed Stripe sandbox. The separate Stripe MCP connection to the live DOCO account does not supply website runtime authentication.
- Connect the live DOCO account through the Publishing pane's Stripe setup before republishing. Do not mix manually copied API keys with the managed connector.
- The server uses the connectors SDK for credential-free transport of Stripe SDK requests. No Stripe API key enters the public website.
- Both environment connections coexist after live activation. The runtime explicitly selects the enabled development or production connection; never require exactly one Stripe connection across all environments.
- Stripe data is synced with stripe-replit-sync into its managed schema. Products/Prices are not duplicated into application tables.
- Startup validates existing catalog records and refreshes their local synchronized cache; it never creates or updates Stripe products, prices, coupons, or portal settings. Explicit sandbox setup is available through `npm run seed:stripe`; production seed is verification-only.
- Live catalog identities are explicit in `server/live-catalog.mjs`. The account contains both original separate subscription products and additional same-name/shared-price products. Names and SKU metadata are not unique. Startup and checkout share the same identity selection; do not pick by list order, silently substitute a copied record, or delete live products to resolve ambiguity. Verify approved replacement identities intentionally before editing the mapping.
- All prices are USD: individual formulas $29.99 / $25.49 monthly; duos $44.99 / $38.24 monthly; Variety Pack $79.99 / $71.99 monthly; Sample Pack is 4 strips for $11.99, one-time only, using the Variety Pack's first product image. Purchase modes are explicit per product; do not assume every SKU has a subscription. Missing, inactive, wrong-mode, wrong-amount, or wrong-environment mapped records fail closed. Sandbox supports shared or separate products, but unconfigured matching price duplicates remain errors.
- Shipping is US-only, $5.99, free when the shipment's non-Sample product subtotal is $44.99 or more (inclusive). Sample Packs always ship free and never count toward other products' free-shipping threshold. Subscription shipping renews monthly; mixed carts use a first-invoice shipping discount if the initial shipment qualifies but subsequent shipments do not.
- The browser sends SKU, purchase mode and quantity only. The server resolves active Stripe Price IDs and ignores client amounts, redirect URLs and price IDs.
- Checkout requests are idempotent. The thank-you page requires a server-verified paid Stripe session plus a signed confirmation proof before clearing the bag.
- Footer subscription management opens Stripe's secure email-login billing portal. Customers can cancel at period end, update payment methods and view invoices.
- Production registers the public `/api/stripe/webhook` using stripe-replit-sync; signatures are checked on raw request bodies. The private development preview is intentionally not a webhook destination.
- Fulfill physical orders and handle refunds in Stripe Dashboard/manual operations. No automatic shipping-label, inventory, tax collection or warehouse fulfillment service is connected; the website does not promise automatic receipts or tracking emails.
- Launch-update email links are manual mailto links, not an automated mailing list.

## Verification
`npm test` covers cart validation, server-authoritative prices, shipping boundaries, all seven SKUs and both purchase modes, recurring shipping and mixed-cart first-shipment discounts.
`npm run test:checkout` exercises the running sandbox API, including Stripe session totals, idempotency, invalid requests, confirmation proofs and private-file protection. `npm run test:browser` exercises the mobile cart and real Stripe redirect; set PLAYWRIGHT_CHROMIUM_EXECUTABLE to an available Chromium binary. Generated screenshots are excluded from Git and publishing.
`npm run stripe:check` audits the connected account, all product prices, shipping prices, and subscription management without modifying Stripe. `RUN_SANDBOX_PAYMENTS=yes npm run test:payments` completes representative sandbox payments and tests the hosted subscription cancellation portal, then cleans up test subscriptions.
`NODE_ENV=production npm run test:live-readiness` checks all approved live prices, shipping, the shipping-only coupon and the production commerce route privately. It refreshes local synced data but creates no live Stripe transaction and does not publish.
See `docs/stripe-readiness.md` for the product readiness matrix, test results, and live authorization checks still required. A sandbox test result must not be described as proof of live readiness.
Browser and API checks must use the sandbox only. Never submit a live charge as a test.

Google Fonts requires an internet connection.

## Admin dashboard (owner only)
- URL: `/admin` on the same site. Not linked publicly; `noindex`.
- Sign-in password comes from the `ADMIN_PASSWORD` secret. Until it is set the fallback is `domore` — set the secret in Replit Secrets before sharing the URL, then restart/republish.
- Sessions are signed cookies (`SESSION_SECRET`), 12 hours, HttpOnly, SameSite=Strict, Secure in production. Login is rate limited.
- Routes live in `server/admin.mjs` and are mounted in `server/app.mjs`; `ensureAdminTables()` creates `public.site_events` and `public.creator_applications` at startup (`server/index.mjs`).
- Orders and subscriptions are read live from Stripe through the existing connector (`checkout.sessions.list` with `doco_checkout` metadata, paid only, environment-matched; `subscriptions.list`), cached for 60 seconds. CSV export at `/api/admin/orders.csv`.
- Site analytics are first-party: the browser posts anonymous events (`pageview`, `add_to_cart`, `cart_update`, `checkout_start`, `quiz_complete`, `builder_pick`, `creator_apply`) to `POST /api/track` with a random session id; no names, emails or IPs are stored. "Carts" shows the latest cart snapshot per session over 7 days for sessions that have not started checkout.
- `tests/admin.test.mjs` covers token signing, password checks, event sanitizing and aggregation; it runs with `npm test`.

## Creators & partners page
- `/creators` with an application form posting to `POST /api/creators` (rate limited, stored in `public.creator_applications`); applications appear under the Admin → Creators tab with a status selector.
- Program terms shown on the page (20% commission, 15% audience code, free monthly box) are placeholders chosen for launch copy. Change them in `creators.html` (perks + steps copy) and `js/creators.js` (`TERMS` for the earnings illustration).

## Welcome offer popup
- First visit to the home page shows a 10%-off email popup (`js/main.js`, after 6 s or 35% scroll; remembered in localStorage). Emails post to `POST /api/subscribe` and are stored in `public.email_signups` (unique by email); they appear under Admin → Emails with CSV export.
- The welcome code is `LETSGO10`. Checkout sessions set `allow_promotion_codes: true` except for mixed carts that already carry the first-shipment coupon (Stripe does not allow both).
- New footer and popup signups share one welcome-email flow. Save the signup first; send once per normalized email, even across concurrent form submissions. Email failure must not undo the signup. Welcome emails use `joyce@docostrips.com`, the subject "Your 10% off code is inside", `LETSGO10`, and a reply-to-unsubscribe line. Other email automations keep their saved settings/templates.

## SEO / GEO (Oct 28, 2026)
- Every page has a canonical link, Open Graph + Twitter meta (`assets/og.jpg`, 1200x630) and JSON-LD: Organization + WebSite + FAQPage + product ItemList on the home page, CollectionPage + ItemList on `/shop`, WebPage on `/creators`. Product pages fill `#pdpLd` (Product + Offer + BreadcrumbList), the title, description, canonical and OG tags from the catalog in `js/main.js` (`seoProduct`).
- `robots.txt` (disallows /admin, /api/, /thanks), `sitemap.xml` and `llms.txt` (plain-language brand + product facts for AI answer engines) live in the repo root and are copied by `build.sh`. `/thanks` is `noindex`.
- Unknown paths get the branded `404.html` (served by the handler after `express.static` in `server/app.mjs`).
- The site's public domain is https://docostrips.com; keep canonical/sitemap URLs on that host.

## Admin studio (Nov 3, 2026): Social, Email, Design
- New server module `server/studio.mjs` (+ pure helpers in `server/studio-lib.mjs`, Resend transport in `server/mailer.mjs`). Tables are created additively by `ensureStudioTables()`: `admin_settings`, `social_posts`, `email_templates`, `email_log`. Checkout code is untouched.
- **Design**: `/admin` → Design. The Google Drive folder link and extra links live in `admin_settings.studio` (`driveUrl`, `designLinks`). Only `https://` links are accepted.
- **Social**: schedule posts (platform, date/time, title, caption, asset link, notes, status idea/planned/scheduled/posted/skipped). Routes: `GET/POST /api/admin/social`, `POST/DELETE /api/admin/social/:id`. Overview shows posts due today.
- **Email portal** (Resend): nothing sends until the Resend integration is connected **and** a From email on a Resend-verified domain is saved under Sender & timing. Authentication uses the connectors SDK proxy, not a manually stored API key. Automations: order confirmation (fires from the Stripe `checkout.session.completed` webhook, after the existing sync succeeds, fire-and-forget), welcome code (new popup signup), creator application received, creator approved (status change in People), subscription renewal reminder (N days before `current_period_end`) and restock reminder (N days after a one-time order). Reminders run every 6 hours in production (`startSweeps`) and on demand via "Run reminders now". Every send/skip/failure is written to `email_log`; `(kind, ref)` is unique so nothing double-sends. Templates are plain text with `{{placeholders}}`, `**bold**` and paragraphs; `renderEmail()` wraps them in the branded HTML layout. Routes under `/api/admin/email*` and `/api/admin/settings`.
- Owner setup for email: verify `docostrips.com` in Resend → connect Resend in Replit Integrations → restart → set From email in the admin → send a test. A sending-only Resend credential cannot list or verify domains; check domain status in Resend instead.
- Paid checkout notifications: a separate `owner_order` email goes to joyce@docostrips.com with the order items, quantities, paid total, customer details and full shipping address. It covers paid one-time and initial subscription checkouts, including delayed payment success; it does not notify about subsequent subscription invoices. The template is editable/toggleable in the existing admin email portal. Owner sends have a stable Resend idempotency key and separate email-log deduplication from customer confirmations.
- **Influencers** (Nov 3, 2026): a deals database in `public.influencers` (name, handle, platform, followers, niche, contact, profile link, status prospect→contacted→negotiating→active/paused/declined, flat rate, commission %, their code, free product, deal terms, next action + date, last contact, notes). Routes `GET/POST /api/admin/influencers`, `POST/DELETE /api/admin/influencers/:id`. Creator applications have an "Add to influencer deals" button that pre-fills a record and links it by `application_id`. Follow-ups due show as a badge and in "Needs a look".
- Overview revenue fix: `summarizeOrders` was reading `amount_total` while orders are mapped to `total`, so revenue and AOV showed $0.00 even with paid orders.
- **Social 60-day plan** (Nov 30, 2026): `POST /api/admin/social/plan` (`start`, `days`, `platform`, `replace`) builds one post per day via `buildSocialPlan()` in `server/studio-lib.mjs`. Days 1–12 are filled from `PLAN_OPENERS` (3× Sports Energy, 3× Calm + Stress, 3× Multivitamin, 3× Sleep, each with caption + asset link); days 13+ are `idea` posts titled "Day N · Open slot" to fill in. Posts carry `plan_day` (added with `ALTER TABLE … ADD COLUMN IF NOT EXISTS`). Rebuilding with `replace` keeps anything already marked posted/scheduled/skipped.
- **Influencer targets**: `POST /api/admin/influencers/seed` inserts `INFLUENCER_TARGETS` (source `research`, skipped if the handle already exists) and `GET /api/admin/influencers/playbook` returns `DEAL_PLAYBOOK`. Every target came from third-party lists (Feedspot, Collabstr, Orbitvibe, Afluencer) and is tagged "verify" in the UI; follower counts and handles must be checked on-platform before outreach.
- New campaign photos live in `assets/home/art-*.webp` and lead the product galleries (calm, sleep, multi, bundles), the shop hero and the creators hero. The home "Meet the lineup" rail is pinned by `tests/shop-lineup.test.mjs`, so it was left as is.
- **Mobile product page (Nov 30, 2026):** below the buy-first purchase card, phones get a swipeable `.pdp__rail` (4 curated images per formula, 3 per bundle, 4:5, snap scrolling, dots via IntersectionObserver); the desktop main image + thumbs are hidden on phones. Thumbnails everywhere use `assets/thumbs/<name>.webp` (200 px, `thumbOf()` in main.js), the first image is `fetchpriority="high"`, every other product-page image is `loading="lazy"`. Initial load on a 375 px phone went from ~3.8 MB / 29 images to ~0.8 MB / 7 images. The fold rule from `scripts/verify-product-mobile.mjs` (h1, price, mode, shipping, Add to bag all above 660 px) still holds; its image-src check now accepts `assets/home/art-*` too.
- **Christmas countdown (Nov 30, 2026):** `buildSocialPlan` fills the 12 days before Dec 25 (when the plan covers them and they are not opener days) from `COUNTDOWN_DEALS` — twelve numbered "Christmas countdown day N" posts whose caption holds a `[Today’s deal goes here]` placeholder (deals are decided separately; `COUNTDOWN_ASSETS` supplies the photo) — plus `CHRISTMAS_POST` on Dec 25.
- **Influencer fit score + gym targets (Nov 30, 2026):** `fitScore()` in js/admin.js scores each record 0–10 (gym/fitness niche 4, wellness 3; 10K–100K followers 3; reachable +1; deal terms set +1; active +1) and shows a Fit badge; "Best fits" and "Gym & fitness" filters sort by it. `INFLUENCER_TARGETS` now has 20 gym/fitness creators (TikTok from insense.pro's 2026 list, Instagram from virev.ai's tiered list with engagement rates) ahead of the sleep/wellness ones — all tagged `verify`.
- **Christmas promo page (Nov 30, 2026):** `/christmas` (`christmas.html` + `css/christmas.css` + `js/christmas.js`, copied by build.sh, in sitemap and `clean-urls` PAGES). Hero countdown to the first deal (Dec 13, 9am ET, hard-coded in christmas.js as `FIRST`), 12 calendar doors that unlock one per day (locked → "Open now" with a Shop link → opened), a gift guide using the three Santa/Grinch photos (`assets/home/xmas-*.webp`), and an email form posting to `/api/subscribe` with `source: 'christmas'` (same welcome flow as the popup). No deals are written on the page: each day's offer is announced in the social plan, by email and on Instagram. Footer "Shop" column links to it on every page.

## DOCO Trainers and wellness consults (Dec 29, 2026)
- Pages: `/trainers`, `/trainer-signup`, `/trainer-studio`, `/trainer/<name>`, `/our-trainers`, `/trainer-directory`, `/consult`. `noindex` and not linked from the store navigation until launch.
- `server/trainers.mjs` + `server/trainers-lib.mjs`; tables `public.trainers` and `public.trainer_requests` are created at startup. A failure there is logged and never stops the store.
- Trainers sign in with an emailed link (no passwords). Drafts, the version waiting for review and the live version are stored separately; only an admin approval changes the live page.
- Admin → People → Trainers / Requests: read, approve, ask for changes, pause, show a code (create it in Stripe first), copy a sign-in link, work requests.
- No payments: "Join the list" collects interest. Memberships and in-person payments need a decision on revenue share and trainer payouts before any Stripe work. Checkout code is untouched.
- The studio and sign-up pages carry no third-party scripts (`PRIVATE_PAGES` in `scripts/build-klaviyo.mjs`).
- `scripts/preview-server.mjs` runs all of this locally on in-memory SQLite; emails print to the console.
