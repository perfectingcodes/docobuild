---
name: Campaign review boundaries
description: User constraints for seasonal promotion checkout and preview review.
---

For this website's Black Friday work, do not publish or republish; show the preview for review.

**Why:** The user repeated “Do NOT publish” and requested preview links before reviewing the promotion.

**How to apply:** Keep campaign changes in the development preview until the user explicitly authorizes publishing.

Seasonal mix-and-match offers are one-time purchases only, separate from normal checkout. Do not change subscriptions, existing regular prices or the $44.99 free-shipping rule.

**Why:** The user explicitly protected those parts of the regular store while replacing the seasonal offers.

**How to apply:** Limit campaign pricing to explicitly selected offer checkout. Sandbox overrides must not unlock sale checkout in production; use server time for scheduling and countdowns.

For layout-only Black Friday revisions, keep changes on `/black-friday`. Preserve existing checkout, reveal timing, countdowns, order emails and Pixel deduplication.

**Why:** The user explicitly limited the redesign to the landing page and listed these behaviors as protected.

**How to apply:** Add page-local presentation behavior rather than changing shared storefront or payment code. Treat unrelated content inconsistencies as separate work for approval.
