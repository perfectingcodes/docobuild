---
name: Homepage media boundaries
description: Static publishing, independent campaign media, and homepage performance review.
---

Homepage replacement media must ship from the normal static assets, not depend on a separate storage setup. Keep the original Black Friday media unchanged and use homepage-only derivatives when optimization is necessary.

**Why:** The user asked for normal publishing of the homepage uploads and explicitly said not to touch `/black-friday`.

**How to apply:** Keep homepage presentation and optimized derivatives isolated from shared storefront code and campaign source assets.

Keep videos off the homepage and retain the original 3D sachet images and interactive behavior rather than replacing them with flat cutouts.

**Why:** The user rejected the homepage videos as too blurry and said the new flat sachet images “lose the 3D look.” They requested the original tongue and story images restored, with full-resolution Black Friday retail-box images for the homepage hero instead.

**How to apply:** Preserve those restorations during future homepage edits unless the user asks otherwise. Do not reintroduce the removed video treatments or flat sachets from the earlier media experiment.

Compare both initial-load LCP and full-scroll transfer size for homepage media updates.

**Why:** The user requires a before/after mobile speed check. Lazy loading can improve the initial render while still increasing bandwidth substantially once the visitor scrolls; existing photo reuse also means replacing one section does not necessarily remove its old downloads.

**How to apply:** Use the same cold-cache mobile conditions before and after, include lazy media in a full-page traversal, and report initial transfer separately from full-visit transfer. Do not describe a custom browser lab check as a Google PageSpeed result.
