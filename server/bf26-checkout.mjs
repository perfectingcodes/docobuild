import { bf26State, BF26_CHOICES, checkoutAttribution, bf26PackingLine } from './bf26.mjs';
import { shippingForSubtotal } from './catalog.mjs';

export const BF26_OFFERS = {
  mix5: { name: 'MIX & MATCH 5 — BEST VALUE', boxes: 5, cents: 7999, sample: true },
  buy2get1: { name: 'BUY 2, GET 1 FREE', boxes: 3, cents: 5998, sample: false },
  single20: { name: '20% OFF ONE BOX', boxes: 1, cents: 2399, sample: false },
};

export function normalizeOffers(input) {
  if (!Array.isArray(input) || input.length < 1 || input.length > 9) throw new Error('Choose between 1 and 9 Black Friday offers.');
  const limits = {}, grouped = new Map();
  for (const selection of input) {
    if (!selection || !Object.hasOwn(BF26_OFFERS, selection.offer) ||
        !Number.isInteger(selection.quantity) || selection.quantity < 1 || selection.quantity > 3 ||
        (selection.mode !== undefined && selection.mode !== 'once')) {
      throw new Error('Invalid offer or quantity. Black Friday offers are one-time only, maximum 3 of each.');
    }
    const definition = BF26_OFFERS[selection.offer], raw = selection.formulas;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) ||
        Object.keys(raw).some(sku => !Object.hasOwn(BF26_CHOICES, sku)) ||
        Object.values(raw).some(q => !Number.isInteger(q))) throw new Error('Choose only the four available formulas with whole-number quantities.');
    const formulas = Object.fromEntries(Object.keys(BF26_CHOICES).map(sku => [sku, raw[sku] ?? 0]));
    if (Object.values(formulas).some(q => !Number.isInteger(q) || q < 0 || q > definition.boxes) ||
        Object.values(formulas).reduce((a, b) => a + b, 0) !== definition.boxes) {
      throw new Error(`${definition.name}: choose exactly ${definition.boxes} boxes.`);
    }
    limits[selection.offer] = (limits[selection.offer] || 0) + selection.quantity;
    if (limits[selection.offer] > 3) throw new Error('Maximum 3 of each Black Friday offer per checkout.');
    const key = selection.offer + ':' + JSON.stringify(formulas);
    const previous = grouped.get(key);
    if (previous) previous.quantity += selection.quantity;
    else grouped.set(key, { offer: selection.offer, quantity: selection.quantity, formulas });
  }
  return [...grouped.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
}

export function validateOfferCheckout(input, options) {
  const state = bf26State(options);
  if (!state.active) throw new Error('Black Friday offer checkout is closed. Sale runs Nov 25–30, America/New_York.');
  return { offers: normalizeOffers(input), state };
}

function formulaText(formulas, multiplier = 1) {
  return Object.entries(formulas).filter(([, qty]) => qty > 0)
    .map(([sku, qty]) => `${qty * multiplier} × ${BF26_CHOICES[sku]}`).join(', ');
}

export function buildOfferCheckout(input, { successUrl, cancelUrl, requestId, promoOptions, attribution } = {}) {
  const { offers } = validateOfferCheckout(input, promoOptions);
  const subtotal = offers.reduce((total, line) => total + BF26_OFFERS[line.offer].cents * line.quantity, 0);
  const shipping = shippingForSubtotal(subtotal);
  const quantities = Object.fromEntries(Object.keys(BF26_CHOICES).map(sku => [sku, 0]));
  let samples = 0;
  const line_items = offers.map(line => {
    const offer = BF26_OFFERS[line.offer];
    for (const [sku, qty] of Object.entries(line.formulas)) quantities[sku] += qty * line.quantity;
    if (offer.sample) samples += line.quantity;
    return {
      quantity: line.quantity,
      // This campaign deliberately uses server-owned price_data. Regular catalog
      // prices and subscription checkout continue using their existing Price IDs.
      price_data: { currency: 'usd', unit_amount: offer.cents, product_data: {
        name: 'BF26: ' + offer.name, description: formulaText(line.formulas),
        metadata: { promo: 'bf26', offer: line.offer },
      } },
    };
  });
  if (samples) line_items.push({ quantity: samples, price_data: { currency: 'usd', unit_amount: 0,
    product_data: { name: 'FREE Sample Pack', metadata: { doco_sku: 'sample', promo: 'bf26' } } } });
  if (shipping) line_items.push({ quantity: 1, price_data: { currency: 'usd', unit_amount: shipping,
    product_data: { name: 'US shipping', metadata: { doco_sku: '_shipping' } } } });
  const metadata = {
    doco_checkout: 'true', checkout_request_id: requestId, promo: 'bf26', bf26_version: '2',
    offer: [...new Set(offers.map(o => o.offer))].join(','),
    formula_quantities: JSON.stringify(quantities), sample_pack_qty: String(samples),
    content_ids: JSON.stringify([...Object.keys(quantities).filter(sku => quantities[sku]), ...(samples ? ['sample'] : [])]),
    ...checkoutAttribution(attribution),
  };
  // Stripe metadata values are limited to 500 characters. Each offer type has
  // at most three configurations, so split the full packing manifest by type.
  for (const key of Object.keys(BF26_OFFERS)) {
    const lines = offers.filter(o => o.offer === key).map(o => ({ quantity: o.quantity, formulas: o.formulas }));
    if (lines.length) metadata['offer_' + key] = JSON.stringify(lines);
  }
  return {
    mode: 'payment', customer_creation: 'always', line_items, metadata,
    shipping_address_collection: { allowed_countries: ['US'] }, billing_address_collection: 'required',
    phone_number_collection: { enabled: true }, success_url: successUrl, cancel_url: cancelUrl,
    custom_text: { submit: { message: 'Black Friday one-time purchase. Ships within the United States.' } },
  };
}

export function offerPackingDetails(session) {
  if (session.metadata?.promo !== 'bf26') return '';
  // Already-paid orders from the earlier offer must remain fulfillable.
  if (session.metadata.bf26_version !== '2') return bf26PackingLine(session);
  const raw = [];
  for (const offer of Object.keys(BF26_OFFERS)) {
    const stored = session.metadata['offer_' + offer];
    if (!stored) continue;
    const lines = JSON.parse(stored);
    if (!Array.isArray(lines)) throw new Error('Invalid Black Friday packing manifest.');
    raw.push(...lines.map(line => ({ ...line, offer })));
  }
  const offers = normalizeOffers(raw);
  return 'BF26 packing details\n' + offers.map(line => {
    const definition = BF26_OFFERS[line.offer];
    return `${line.quantity} × ${definition.name}\n${formulaText(line.formulas, line.quantity)}` +
      (definition.sample ? `\n${line.quantity} × FREE Sample Pack` : '');
  }).join('\n\n');
}
