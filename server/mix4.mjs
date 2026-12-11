import { normalizeMix, mixSummary } from '../js/mix4.mjs';

// Reuse approved Price IDs. Rename only their regular bundle Product when the
// new picker actually checks out; never mutate campaign products or prices.
const MIX_SPECS = [
  { sku: 'mix2', prefix: 'mix2', target: 2, name: 'Mix & Match 2' },
  { sku: 'mix3', prefix: 'mix3', target: 3, name: 'Mix & Match 3' },
  { sku: 'stack', prefix: 'mix4', target: 4, name: 'Mix & Match 4' },
];
const namedProducts = new Set();
export async function ensureMix4Label(stripe, cart, prices) {
  for (const spec of MIX_SPECS) {
    for (const mode of new Set(cart.filter(item => item.sku === spec.sku).map(item => item.mode))) {
      const row = prices.find(price => price.sku === spec.sku && price.mode === mode);
      if (!row) throw new Error(`${spec.name} price is unavailable.`);
      const price = await stripe.prices.retrieve(row.id);
      const id = typeof price.product === 'string' ? price.product : price.product.id;
      if (namedProducts.has(id)) continue;
      const product = await stripe.products.retrieve(id);
      if (product.metadata?.doco_sku !== spec.sku) throw new Error(`Unrecognized ${spec.name} Stripe product.`);
      if (product.name !== spec.name) await stripe.products.update(id, { name: spec.name });
      namedProducts.add(id);
    }
  }
}

export function mix4Metadata(cart) {
  const entries = [];
  for (const spec of MIX_SPECS) {
    const lines = cart.filter(item => item.sku === spec.sku);
    if (!lines.length) continue;
    entries.push([`${spec.prefix}_count`, String(lines.length)]);
    lines.forEach((item, i) => {
      entries.push([`${spec.prefix}_${i}`, JSON.stringify({
        mode: item.mode, qty: item.qty, mix: normalizeMix(item.mix, spec.target),
      })]);
    });
  }
  return Object.fromEntries(entries);
}
export function mix4PackingDetails(session) {
  // Never reinterpret campaign orders or historical fixed Variety Packs.
  if (session.metadata?.promo === 'bf26') return '';
  const parts = [];
  for (const spec of MIX_SPECS) {
    if (!session.metadata?.[`${spec.prefix}_count`]) continue;
    const count = Number(session.metadata[`${spec.prefix}_count`]);
    if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error(`Invalid ${spec.name} fulfillment metadata.`);
    for (let i = 0; i < count; i++) {
      const line = JSON.parse(session.metadata[`${spec.prefix}_${i}`]);
      if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 20 || !['once', 'sub'].includes(line.mode)) {
        throw new Error(`Invalid ${spec.name} packing quantity.`);
      }
      parts.push(`${line.qty} × ${spec.name}${line.mode === 'sub' ? ' (monthly)' : ''} — per pack: ${mixSummary(line.mix, spec.target)}${line.qty > 1 ? ` (${line.qty * spec.target} boxes total)` : ''}`);
    }
  }
  return parts.join('\n');
}
