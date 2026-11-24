---
name: Visual readiness boundaries
description: Independent campaign and storefront readiness can create transient visual-test differences.
---

Wait for both campaign presentation and shared storefront readiness, then settled fonts and layout, before comparing page geometry.

**Why:** Campaign availability can already be displayed while the presentation is still settling or shared storefront setup has not yet inserted account links into the footer. Capturing at that point produced false hero and footer size regressions during a color-only change.

**How to apply:** Use both readiness boundaries in visual checks rather than assuming the campaign response or initial page load means every part of the page has finished rendering. Do not change layout code to compensate for a transient capture.
