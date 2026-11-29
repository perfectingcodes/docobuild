---
name: Stripe environment constraints
description: Connection boundaries and environment-specific Stripe integration behavior.
---

Stripe startup backfills must pace connector requests and respect temporary rate limits before the storefront begins listening.

**Why:** A production publish crash-looped when the full backfill exceeded the connector's per-repl request limit; the reported port timeout was a consequence, not the cause.

**How to apply:** Preserve startup pacing and bounded rate-limit retries when changing Stripe initialization. Do not remove account/catalog validation or treat a successful sandbox startup as proof that the production-only full backfill has passed.

Stripe promotional-email consent requires the account owner's prior agreement
to the promotional-email terms in Stripe Checkout settings, separately for the
account/environment being used.

**Why:** Real sandbox Session creation rejected `consent_collection.promotions=auto`
even though the payload and local tests were valid, and still rejected it after
the owner accepted terms on the live account. Accepting a provider's legal terms
is an owner action, not an automated setup step.

**How to apply:** Verify this prerequisite using an unpaid sandbox Session before
claiming recovery checkout works. If Stripe rejects it, report the blocker and
ask the owner to review the terms; do not silently omit consent or accept for them.
The live account's test-mode Dashboard is not the separate provisioned sandbox:
identify the actual runtime account and use its sandbox Dashboard settings.

Stripe's manual Checkout expire endpoint changes status to `expired` but retains
the original scheduled `expires_at`, which can still be in the future.

**Why:** A real unpaid expiry check failed recovery because the handler treated
that scheduled timestamp as the actual expiration time. Fixture sessions with
past timestamps did not expose the difference.

**How to apply:** Per the owner's chosen recovery rule, for an already-expired
Session with future `expires_at`, use the current webhook/request time as effective
expiry; otherwise retain `expires_at` and the 72-hour limit. Test the real expire
endpoint and label clock-controlled checks separately from real running-route checks.
Hosted consent can persist before payment, but a typed email need not appear in
the expired Session; use an explicitly prefilled reserved email when verifying
the email-required payload path without payment.

Agent access to a live Stripe account does not mean the website runtime is connected to it. The website integration was provisioned as a separate sandbox. Connect the live account through Publishing before enabling real sales; never infer live readiness from a successful agent-side Stripe query.

**Why:** The existing live Stripe MCP connection and newly connected website API integration resolved to different accounts. Both were valid, but only the sandbox authenticated website requests during development.

**How to apply:** Check account identity, live-mode prices and payment capability separately in production. Use sandbox checkout for testing; do not submit live test charges. Consult current Replit docs for Publishing's managed Stripe connection rather than combining manual API keys with the managed connector.

The current connectors integration uses authenticated proxy transport rather than exposing a secret key. Stripe sync supports a public Stripe-client property, allowing sync operations to share that proxy without extracting credentials.

**Why:** Generic Stripe setup examples expecting directly available API keys describe a different integration path.

**How to apply:** Follow the connected integration's own skill for runtime authentication instead of substituting older credential-fetch examples.

After live activation, the native Stripe integration legitimately lists both development and production connections in the same workspace. Select by the connection's environment rather than requiring a single connection globally or choosing the first result.

**Why:** Live authorization added a second healthy connection; a global single-connection assumption stopped the storefront even though both credentials were valid.

**How to apply:** Keep previews on the development connection and production on the production connection. Fail when the requested environment is absent or ambiguous, rather than silently using the other environment.

Stripe API and sync behavior must be verified against installed versions: the installed API rejects the former payment-method-types checkout parameter, and synced JSON null is not necessarily SQL NULL. Incremental product backfill follows creation time and can miss edits to older product metadata.

**Why:** These behaviors caused valid products or checkout requests to be rejected during integration.

**How to apply:** Use current Stripe API capabilities, distinguish price modes using their explicit type, and explicitly resync modified existing entities rather than relying only on incremental backfill.

Stripe's hosted portal can schedule cancellation at the period end by setting `cancel_at` to the subscription items' period end while leaving `cancel_at_period_end` false.

**Why:** A real sandbox portal cancellation succeeded, but an assertion based only on the legacy boolean incorrectly reported failure with the installed API version.

**How to apply:** Verify the scheduled end timestamp and cancellation reason, not just the legacy flag. Do not treat a false legacy flag as proof that the customer is still scheduled to renew.

Production-readiness audits run in the workspace can disturb the local sandbox catalog cache even though live Stripe is only read.

**Why:** A live-account audit succeeded, but the running preview subsequently lost its sandbox catalog matches until the complete sandbox catalog was synchronized again. Incremental backfill alone did not restore them.

**How to apply:** Treat the development database as shared mutable state during live audits. Restore the complete sandbox catalog afterward and confirm preview commerce readiness before finishing; a passing live audit alone is not sufficient.

Hosted Stripe Checkout can change its form structure independently of this app, including moving payment fields into a cross-origin embedded form.

**Why:** A previously working browser payment test could not find any fields even though Checkout visibly rendered and accepted sandbox payments. The failure was an obsolete test assumption, not a broken checkout.

**How to apply:** Inspect the current hosted page's frames and accessible fields before diagnosing missing selectors as a payment failure. Do not change storefront payment behavior to accommodate outdated test selectors. Embedded hosted forms can also appear mostly blank in headless screenshots despite exposing usable controls. Treat captures as diagnostic only: confirm actual paid status, a created subscription and its invoice through Stripe before reporting a successful subscription checkout.

A successful API attachment of a promotion by its ID does not prove that entering its public code works in hosted Checkout.

**Why:** An active live promotion could be attached successfully through the Stripe API while hosted Checkout rejected the same typed code. Checking activation or a direct API discount alone would have overstated verification.

**How to apply:** Test the customer-facing promotion field separately, report its actual result, and never alter an existing promotion's eligibility or duration just to make a test pass.

Checkout test instrumentation must capture a session-creation response before allowing the browser to navigate to hosted Stripe.

**Why:** The preview browser discarded the response body on navigation even with a response listener attached before clicking, so a successful checkout looked like a test failure.

**How to apply:** When a test needs the full creation response, forward the real API request through a browser route, read its response, then fulfill it unchanged. Do not delay or modify the production checkout flow to accommodate the test.

Stripe Checkout dropdown choices are not available when a session is created; fulfill gifts from the completed session's custom fields, then persist the validated choice before sending packing emails.

**Why:** A buyer makes the selection on Stripe's hosted page, after the website has already created its initial session metadata.

**How to apply:** Never assume a placeholder in creation-time metadata is a buyer selection. Validate against the approved choices, preserve the chosen label and pack quantities in both customer and owner confirmations, and keep sandbox preview overrides unavailable in production.
