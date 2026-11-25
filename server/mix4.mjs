import { normalizeMix, mixSummary } from '../js/mix4.mjs';

// Reuse approved Price IDs. Rename only their regular bundle Product when the
// new picker actually checks out; never mutate campaign products or prices.
const namedProducts = new Set();
export async function ensureMix4Label(stripe, cart, prices) {
  for (const mode of new Set(cart.filter(item => item.sku === 'stack').map(item => item.mode))) {
    const row = prices.find(price => price.sku === 'stack' && price.mode === mode);
    if (!row) throw new Error('Mix & Match 4 price is unavailable.');
    const price = await stripe.prices.retrieve(row.id);
    const id = typeof price.product === 'string' ? price.product : price.product.id;
    if (namedProducts.has(id)) continue;
    const product = await stripe.products.retrieve(id);
    if (product.metadata?.doco_sku !== 'stack') throw new Error('Unrecognized Mix & Match 4 Stripe product.');
    if (product.name !== 'Mix & Match 4') await stripe.products.update(id, { name: 'Mix & Match 4' });
    namedProducts.add(id);
  }
}

export function mix4Metadata(cart) {
  const lines = cart.filter(item => item.sku === 'stack');
  if (!lines.length) return {};
  return Object.fromEntries([
    ['mix4_count', String(lines.length)],
    ...lines.map((item, i) => [`mix4_${i}`, JSON.stringify({
      mode: item.mode, qty: item.qty, mix: normalizeMix(item.mix),
    })]),
  ]);
}
export function mix4PackingDetails(session) {
  // Never reinterpret campaign orders or historical fixed Variety Packs.
  if (session.metadata?.promo === 'bf26' || !session.metadata?.mix4_count) return '';
  const count = Number(session.metadata.mix4_count);
  if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error('Invalid Mix & Match 4 fulfillment metadata.');
  return Array.from({ length: count }, (_, i) => {
    const line = JSON.parse(session.metadata[`mix4_${i}`]);
    if (!Number.isInteger(line.qty) || line.qty < 1 || line.qty > 20 || !['once', 'sub'].includes(line.mode)) {
      throw new Error('Invalid Mix & Match 4 packing quantity.');
    }
    return `${line.qty} × Mix & Match 4${line.mode === 'sub' ? ' (monthly)' : ''} — per pack: ${mixSummary(line.mix)}${line.qty > 1 ? ` (${line.qty * 4} boxes total)` : ''}`;
  }).join('\n');
}
