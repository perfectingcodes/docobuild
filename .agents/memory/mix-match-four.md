---
name: Regular Mix & Match 4
description: Merchant-approved regular bundle selection and fulfillment boundaries
---

The former Variety Pack is “Mix & Match 4”: customers choose exactly four boxes from Sleep, Sports Energy, Calm + Stress and Multivitamin, with repeats allowed. Keep its existing price, shipping and savings rather than introducing new deals.

**Why:** The user specifically wants combinations such as “2 Sleep + 2 Energy,” not a fixed one-of-each pack. The selected mix must reach the cart, Stripe session and customer/owner order emails so fulfillment knows what to pack.

**How to apply:** Never infer that every pack contains all four formulas. Preserve distinct selections when multiple packs are ordered, retain legacy product links, and keep this regular bundle independent of Black Friday offers.

Mix & Match 4 is one-time purchase only for now. Do not start the proposed renewal-fulfillment flow or re-enable this bundle's subscription without a new instruction from the owner. Other products' subscriptions remain available.

**Why:** The owner disabled this subscription while automatic renewal packing notifications and fulfillment orders are not ready.

**How to apply:** Keep the recurring option out of all purchase surfaces and reject new subscription checkouts for this bundle server-side. Do not cancel existing customer subscriptions as part of hiding new purchases.
