import { CATALOG } from './catalog.mjs';
import { BF26_OFFERS } from './bf26-checkout.mjs';

// Presentation only. Checkout continues to use the existing server offer rules.
// Savings compare individual full-size boxes; no invented Sample Pack valuation.
export function bf26VisualData(catalog = CATALOG, offers = BF26_OFFERS) {
  const regular = ['multi', 'sport', 'calm', 'sleep'].map(sku => catalog[sku]?.once);
  const knownUniformPrice = regular.every(value => Number.isSafeInteger(value) && value > 0) &&
    new Set(regular).size === 1 ? regular[0] : null;
  return {
    offers: Object.fromEntries(Object.entries(offers).map(([key, offer]) => [key, {
      boxes: offer.boxes,
      cents: offer.cents,
      savingsCents: knownUniformPrice === null ? null :
        Math.max(0, knownUniformPrice * offer.boxes - offer.cents),
    }])),
  };
}
