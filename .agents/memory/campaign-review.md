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

Keep the Black Friday videos, posters and box images in the site's normal static assets and committed to the project. Do not use App Storage for this campaign's media. Keep the existing three sandbox preview modes; no ended-state preview is needed.

**Why:** The user explicitly chose normal publishing of this small media set over App Storage and declined an additional preview mode.

**How to apply:** Preserve the normal static build path and existing preview allowlist when revising campaign media.

Keep the Black Friday hero and offer cards full-size; do not shrink them to fit extra offers above the fold.

**Why:** The user said the owner does not want anything shrunk and explicitly rejected the compact hero deal strip.

**How to apply:** Preserve the restored hero sizes on desktop and mobile. Improve access through section order, spacing and the mobile shop button instead.

The owner approved applying the campaign design to every state where its sections exist. Reveal and live share the design, with state-specific copy and purchase availability. Later owner revisions removed the standalone phone video, full-label section and testimonial section, and kept the countdown only in the top announcement bar.

**Why:** The user approved the staged live-sale prototype, then explicitly authorized applying the entire approved design to reveal, pre-reveal and ended states.

**How to apply:** Keep the pre-reveal price/offer hiding and ended-state removal intact. Presentation is no longer sandbox-preview-only. The owner's latest revision supersedes the homepage header and navy announcement bar: use a near-black header with the white logo, a teal announcement bar, and no lineup banner or hero description. Preserve teal deal controls and the orange value section with near-black cards, original Ethan/Jessica/Amelia clips and their product-received disclosure. Keep Supplement Facts accessible from deal cards. Do not restore removed sections or publish without explicit authorization.

When changing the offer cards from side-by-side to stacked, remove inherited percentage image heights and verify the actual WebKit engine with touch—not just narrow desktop Chromium.

**Why:** iPhone Safari resolved the old image `min-height: 100%` against the whole column-flex card and clipped every picker outside its overflow boundary. Narrow Chromium did not reproduce it.

**How to apply:** Keep stacked media intrinsically sized and non-shrinking. Assert that picker bounds fit inside each card and test five actual taps through to sandbox Stripe on an iPhone profile.
