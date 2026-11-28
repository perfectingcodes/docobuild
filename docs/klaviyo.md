# Klaviyo tracking

Not published. The build injects the same two head scripts into every HTML page,
including generated campaign pages. The first is the official early-call object
snippet plus DOCO adapters; the second is Klaviyo's asynchronous onsite loader.
No visible HTML, CSS, pricing, or checkout payload is changed.

## Configuration before publishing

- Public site ID: `WpNWgs`.
- `KLAVIYO_PRIVATE_KEY`: private API key with `events:write`, in workspace /
  publishing Secrets. Never put it in browser code.
- `KLAVIYO_LIST_ID`: destination newsletter list ID, in the environment.
  `/api/klaviyo/config` exposes only this public ID and API revision.
- `STRIPE_WEBHOOK_SECRET`: signing secret for the Stripe dashboard destination
  described below, in Secrets. The existing managed Stripe destination continues
  to use its own stored signing secret.
- API revision: `2026-10-15`, checked against Klaviyo's stable documentation.

## Stripe destination

Path: **`/api/stripe/webhook`**. On the published store, configure the destination
on the store's published origin with this path.

Events needed for Klaviyo order tracking:

- `checkout.session.completed`
- `checkout.session.async_payment_succeeded` (delayed payment success)
- `checkout.session.expired` (opted-in abandoned-checkout recovery)

Keep the existing managed destination and its other events for synchronization
and fulfillment. Do not replace its signing secret or remove existing events.
The shared handler verifies either the explicitly configured signing secret or
the existing managed secret before doing any synchronization or order work.

The order hook only handles paid DOCO sessions in the matching live/test
environment. It paginates expanded Stripe line items; shipping contributes to
the order's total but is not an Ordered Product. Free sample lines are included.
Names, email and valid E.164 phone come from Stripe; they do not grant marketing
or SMS consent. Discount codes are expanded from Stripe promotion codes.

Placed Order IDs are the session ID; Ordered Product IDs are session ID + SKU.
When a SKU occurs on multiple distinct lines (e.g. one-time plus subscription,
or different custom mixes), a stable line-position suffix prevents deduplication
from dropping a line. Repeated webhook delivery uses the same IDs.

Klaviyo runs after the webhook acknowledgement, separately from existing order
emails. It catches/logs failures without customer details or keys and skips when
the key is absent. Delivery is best effort: provider/network failures are logged,
not persisted in an outbox or retried by returning a failure to Stripe.

## Abandoned checkout recovery

Every new server-created session (regular, subscription, bundle, sample and Black
Friday) requests promotional consent with `consent_collection.promotions=auto`,
enables Stripe recovery with promotion codes, and expires after two hours.
Stripe requires the account owner to agree to its promotional-email terms in
Dashboard → Settings → Checkout and Payment Links before accepting this consent
parameter. This is environment-specific: preview uses the sandbox account.
On 2026-11-28 the sandbox rejected real Session creation pending this agreement.
There is no silent fallback that omits promotional consent. Do not publish this
change until the owner has checked the live account's prerequisite too.
Existing prices, metadata, top-level discounts and fulfillment are retained.
The persisted checkout request timestamp keeps the expiry stable on idempotent
retries; stale requests receive the existing retryable 409 handling.

Only a signature-verified `checkout.session.expired` event whose session is
expired/unpaid, explicitly `consent.promotions=opt_in`, and has a checkout email
and recovery URL produces **Checkout Abandoned**. The event uses the session ID
for deduplication, its total/currency and expanded, paginated product line items.
It does not call a subscription endpoint or add the profile to any list.
Placed Order also includes `PromoConsent` as `opt_in`, `opt_out`, or null.

Stripe's recovery URLs are normally usable for 30 days and create a copy of the
original session. This includes Black Friday sessions as explicitly requested;
the recovery URL is not gated by the site's current sale window. No new
promotional discount is created by enabling code entry.

The live `stripe-sync` managed webhook was checked on 2026-11-28: it was enabled
at `https://docobuild.replit.app/api/stripe/webhook` and already included
`checkout.session.expired`. No live webhook configuration was changed.

No privacy-policy page or link was found in the project or live homepage.
The live `/privacy`, `/privacy-policy`, and `/policies/privacy-policy` URLs
returned 404 on 2026-11-28. No legal text was authored or site design changed.

## Browser behavior and limitations

- Product pages send Viewed Product and trackViewedItem.
- Successful regular and Black Friday additions send Added to Cart with the
  current bag's full items and merchandise subtotal.
- Started Checkout is queued after Stripe returns a valid session and immediately
  before redirect, with Stripe's authoritative total and checkout URL. A maximum
  500 ms grace period lets tracking leave without blocking payment navigation.
- Before a session exists, Added to Cart's CheckoutURL is the shop URL; the regular
  bag persists in this browser. It is not a cross-device cart-recovery URL.
- Valid email changes/submissions identify shoppers, including known form names.
  Only explicit newsletter/footer/popup forms call the **browser-only** client
  subscriptions API with email marketing SUBSCRIBED consent. No SMS consent is
  sent. Existing signup database storage, welcome email and success UI remain.
  List-level double opt-in settings still apply.
- Stripe's hosted domain cannot be inspected by site JavaScript. The email typed
  there is identified server-side on order completion and in the browser only on
  returning to the proof-verified confirmation page, not while typing on Stripe.
- Browser tracking may be blocked by privacy tools. Server order events are
  independent of browser tracking.

## Verification

Run `npm test` and `bash build.sh`. Tests cover order event payloads, signatures,
managed-secret compatibility, paid/environment filters, missing keys, provider
failure isolation, browser payloads, newsletter consent and head injection.
`node scripts/verify-checkout-recovery.mjs` verifies real unpaid sandbox Sessions
for six checkout types and immediately expires them. It requires Stripe's
promotional-email terms to be accepted first. It supplies no email or opt-in,
and therefore cannot send a Checkout Abandoned event.
Do not send preview test profiles/orders to a live Klaviyo account without
deliberately configuring it.
