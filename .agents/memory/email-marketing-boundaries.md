---
name: Email marketing boundaries
description: Owner's consent and fulfillment boundaries for Klaviyo tracking.
---

Klaviyo email capture must not add SMS consent, replace existing signup storage,
or disrupt the existing fulfillment emails and Stripe webhook.

**Why:** The owner explicitly required email-only newsletter consent, preservation
of signup storage and success messages, and marketing failures that never fail
the payment webhook.

**How to apply:** Keep marketing consent separate from shopper identification.
Changes to marketing delivery reliability must remain additive to payment and
fulfillment processing; do not silently switch the transactional email provider.

Abandoned-checkout events require the expired Stripe Session's explicit
`opt_in` promotional consent and a checkout email. They must not subscribe the
shopper to any list.

**Why:** The owner explicitly limited recovery to opted-in abandoned checkouts
and prohibited list subscriptions from these events.

**How to apply:** Do not substitute newsletter membership or a Customer object's
email for the expired Session's consent and checkout email.
