import { mix4PackingDetails } from './mix4.mjs';
import { offerPackingDetails } from './bf26-checkout.mjs';

// Current stable revision, verified against Klaviyo's Events/Subscriptions docs.
export const KLAVIYO_REVISION = '2026-10-15';
const POUCHES = { multi: 'multi', sport: 'sport', calm: 'calm', sleep: 'sleep',
  stack: 'stack', 'duo-domore': 'duo-domore', 'duo-relax': 'duo-relax' };
export function stripeProfile(session) {
  const details = session.customer_details || {};
  const customer = typeof session.customer === 'object' && session.customer || {};
  const names = (details.name || customer.name || '').trim().split(/\s+/).filter(Boolean);
  const phone = (details.phone || customer.phone || '').replace(/[^\d+]/g, '');
  return {
    email: details.email || session.customer_email || customer.email,
    ...(names[0] ? { first_name: names[0] } : {}),
    ...(names.length > 1 ? { last_name: names.slice(1).join(' ') } : {}),
    ...(/^\+[1-9]\d{6,14}$/.test(phone) ? { phone_number: phone } : {})
  };
}
export function buildOrderEvents(session, lines = session.line_items?.data || []) {
  const profile = stripeProfile(session);
  if (!profile.email || session.payment_status !== 'paid') return [];
  const items = lines.map(line => {
    const product = typeof line.price?.product === 'object' && line.price.product || {};
    const sku = product.metadata?.doco_sku || (product.metadata?.offer ? 'bf26-' + product.metadata.offer : product.id || line.id);
    if (sku === '_shipping' || /^US shipping$/i.test(line.description || '')) return null;
    const quantity = line.quantity || 1;
    const subtotal = line.amount_subtotal ?? line.amount_total ?? (line.price?.unit_amount || 0) * quantity;
    return {
      ProductName: line.description || product.name || 'DOCO strips', SKU: sku,
      Quantity: quantity, ItemPrice: subtotal / quantity / 100,
      RowTotal: (line.amount_total ?? subtotal) / 100,
      ImageURL: product.images?.[0] || (POUCHES[sku] ? `https://docostrips.com/assets/pouch-${POUCHES[sku]}.webp` :
        'https://docostrips.com/assets/pouch-stack.webp')
    };
  }).filter(Boolean);
  const packing = mix4PackingDetails(session) || offerPackingDetails(session);
  const properties = {
    OrderId: session.id, ItemNames: items.map(i => i.ProductName),
    DiscountCode: (session.discounts || []).map(d => d.promotion_code?.code).filter(Boolean).join(', '),
    Items: items, IsSubscription: session.mode === 'subscription' || !!session.subscription,
    ...(packing ? { PackingDetails: packing } : {})
  };
  function event(name, id, value, props) {
    return { data: { type: 'event', attributes: {
      metric: { data: { type: 'metric', attributes: { name } } },
      profile: { data: { type: 'profile', attributes: profile } },
      unique_id: id, value, value_currency: (session.currency || 'usd').toUpperCase(),
      ...(session.created ? { time: new Date(session.created * 1000).toISOString() } : {}),
      properties: props
    } } };
  }
  return [
    event('Placed Order', session.id, session.amount_total / 100, properties),
    ...items.map((item, index) => {
      // Same SKU can occur on separate one-time/subscription or custom-mix
      // lines. Preserve one event per line without colliding at Klaviyo.
      const repeated = items.filter(i => i.SKU === item.SKU).length > 1;
      return event('Ordered Product', `${session.id}:${item.SKU}${repeated ? ':' + index : ''}`,
        item.RowTotal, { ...properties, ...item });
    })
  ];
}

export function createKlaviyoOrderHook({ stripe, fetchImpl = fetch, env = process.env, logger = console } = {}) {
  return async function onStripeEvent(event) {
    if (!env.KLAVIYO_PRIVATE_KEY) return 'skipped';
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event?.type)) return 'skipped';
    const object = event.data?.object;
    if (object?.metadata?.doco_checkout !== 'true' || object.payment_status !== 'paid' ||
        !!object.livemode !== (env.NODE_ENV === 'production')) return 'skipped';
    try {
      const session = await stripe.checkout.sessions.retrieve(object.id, { expand: ['discounts.promotion_code', 'customer'] });
      const lines = await stripe.checkout.sessions.listLineItems(object.id, {
        limit: 100, expand: ['data.price.product']
      }).autoPagingToArray({ limit: 1000 });
      const payloads = buildOrderEvents(session, lines);
      const results = await Promise.all(payloads.map(async payload => {
        try {
          const response = await fetchImpl('https://a.klaviyo.com/api/events', {
            method: 'POST', signal: AbortSignal.timeout(8000),
            headers: { Authorization: `Klaviyo-API-Key ${env.KLAVIYO_PRIVATE_KEY}`,
              revision: KLAVIYO_REVISION, 'Content-Type': 'application/vnd.api+json', accept: 'application/vnd.api+json' },
            body: JSON.stringify(payload)
          });
          if (!response.ok) {
            logger.error('Klaviyo event rejected:', response.status);
            return false;
          }
          return true;
        } catch (error) { logger.error('Klaviyo event failed:', error.name); return false; }
      }));
      return results.every(Boolean) ? 'sent' : 'failed';
    } catch (error) { logger.error('Klaviyo order hook failed:', error.name); return 'failed'; }
  };
}
