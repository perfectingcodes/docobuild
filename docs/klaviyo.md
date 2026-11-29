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
sets `after_expiration.recovery.enabled=false`, and expires after two hours.
Stripe-hosted recovery is intentionally disabled because it preserves old prices.
Stripe requires the account owner to agree to its promotional-email terms in
Dashboard → Settings → Checkout and Payment Links before accepting this consent
parameter. This is environment-specific: preview uses the sandbox account.
On 2026-11-28 the sandbox rejected real Session creation pending this agreement.
There is no silent fallback that omits promotional consent. Do not publish this
change until the owner has checked the live account's prerequisite too.
The owner subsequently reported accepting the terms on the live account.
A new sandbox-only API attempt still returned the same terms error. The runtime
identified its separate account as `docobuild Sandbox`
(`acct_1UTlRwQ7BLS2zgRt`), US. The error directs that sandbox to
`https://dashboard.stripe.com/settings/checkout`. The live account's test-mode
page is not the separate sandbox's settings page. Stripe documents opening
**Sandboxes** in the account picker; if needed, Replit documents **Publishing →
Adjust settings → Claim your Stripe sandbox** to gain sandbox Dashboard access.
The owner then accepted the terms in that sandbox. Real unpaid Session creation
now succeeds with consent enabled for all six verification variants. The hosted
Checkout checkbox was rendered, selected, and persisted as `opt_in` without payment.
Existing prices, metadata, top-level discounts and fulfillment are retained.
The persisted checkout request timestamp keeps the expiry stable on idempotent
retries; stale requests receive the existing retryable 409 handling.

Only a signature-verified `checkout.session.expired` event whose session is
expired/unpaid, explicitly `consent.promotions=opt_in`, and has a checkout email
and valid session ID produces **Checkout Abandoned**. The event uses the session ID
for deduplication, its total/currency and expanded, paginated product line items.
It does not call a subscription endpoint or add the profile to any list.
Placed Order also includes `PromoConsent` as `opt_in`, `opt_out`, or null.

`RecoveryURL` is always `https://docostrips.com/recover/SESSION_ID`, never the old
Stripe recovery URL. GET `/recover/:sessionId` retrieves the original from Stripe
and only recovers DOCO sessions from the correct live/test environment that are
expired, unpaid, and less than 72 hours past `expires_at`.

Every recovery creates a fresh Session using today's approved catalog Price IDs,
quantities, purchase modes, shipping thresholds, and bundle packing selections.
Known checkout email is prefilled. Old Price IDs, amounts, discounts, and preview
sale overrides are never copied. The new Session asks for promotional consent
again, expires in two hours, and also has Stripe-hosted recovery disabled.
Confirmation uses a new request ID and the existing signed confirmation proof.

For a Black Friday offer, the current campaign builder is used only while the
sale is genuinely active. After the sale, its physical formula quantities and
Sample Packs are rebuilt as regular catalog SKUs at current prices. A previously
free Sample Pack is therefore charged its current regular price, rather than
preserving an expired gift offer. Unsupported historical bundles or discontinued
purchase modes are not guessed: they fall back to the shop.

Paid, too-old, invalid, missing, or otherwise unrecoverable sessions and all
provider/catalog errors redirect to `https://docostrips.com/shop`. Recovery
responses are uncached, suppress referrers, and reveal no customer information.
The route is rate-limited; it does not subscribe any profile or preserve an
earlier opt-in as a new checkout consent decision.

The live `stripe-sync` managed webhook was checked on 2026-11-28: it was enabled
at `https://docobuild.replit.app/api/stripe/webhook` and already included
`checkout.session.expired`. No live webhook configuration was changed.

The `/privacy` page now builds from the owner's verbatim policy in
`content/privacy-policy.txt`, using the existing shop header, footer, fonts and
scripts. A build transform adds the Privacy Policy footer link to every HTML
page and the requested privacy disclosure beside each footer newsletter form.
The email is a mailto link. This is an unpublished change; adding the preview
page does not make `https://docostrips.com/privacy` live.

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
After sandbox terms acceptance, all six real unpaid checkout variants passed
consent settings, disabled Stripe recovery, and approximately two-hour expiration.
All created verification Sessions were expired without payment.

A real hosted Checkout opt-in with a prefilled reserved example.com email was
expired through Stripe's expire endpoint. Its actual Stripe-generated expiry event
passed through the webhook handler using a test signature and intercepted Klaviyo
transport: exactly one Checkout Abandoned payload used the first-party recovery URL.
A real non-opted-in expiry event produced no Klaviyo request. This was an isolated
handler test, not proof of automatic Stripe delivery to the private preview;
managed sync and fulfillment were stubbed and no marketing request was sent.

**Manual-expiry recovery was fixed and verified:** Stripe's manual expire endpoint
leaves `expires_at` at the original future scheduled time. For an already-expired
Session with that future timestamp, recovery now uses the current request time
as effective expiry; otherwise it retains `expires_at`. The 72-hour cutoff, unpaid
and identity checks, and current-price rebuild are unchanged.

A fresh unpaid sandbox Checkout was manually expired and the actual preview
`/recover` URL immediately returned a redirect to a different newly created Stripe
Checkout, with no simulated clock or mocked Stripe calls. The fresh Session used
the current $29.99 Multivitamin price, quantity one, and $5.99 shipping ($35.98 total),
with promotional consent enabled, Stripe recovery disabled, the same payment mode,
and a new two-hour expiry. Both verification Sessions were expired without payment
or email/consent, so no Klaviyo event was sent.

Actual preview requests correctly redirected real older-than-72-hour and paid
sandbox Sessions, malformed IDs, and nonexistent IDs to `/shop`. Existing fixture
tests additionally cover 72-hour boundaries, current sale pricing, Mix & Match
packing, and provider errors. All 154 tests passed, including the new future-dated
manual-expiry regression and the existing 72-hour, paid, and invalid-ID checks.
Do not send preview test profiles/orders to a live Klaviyo account without
deliberately configuring it.
