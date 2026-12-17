import { mix4PackingDetails } from './mix4.mjs';
import { offerPackingDetails } from './bf26-checkout.mjs';
import { recoveryLink, validCheckoutSessionId } from './checkout-recovery.mjs';
import { CATALOG, cartTotals } from './catalog.mjs';

// Current stable revision, verified against Klaviyo's Events/Subscriptions docs.
export const KLAVIYO_REVISION = '2026-10-15';
const CHECKOUT_OPT_IN_LIST_ID = 'XkDgci';
const POUCHES = { multi: 'multi', sport: 'sport', calm: 'calm', sleep: 'sleep',
  mix2: 'stack', mix3: 'stack', stack: 'stack', 'duo-domore': 'duo-domore', 'duo-relax': 'duo-relax' };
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
function lineItems(lines, { withURL = false } = {}) {
  return lines.map(line => {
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
        'https://docostrips.com/assets/pouch-stack.webp'),
      ...(withURL ? { URL: product.url || (product.metadata?.offer
        ? 'https://docostrips.com/black-friday'
        : `https://docostrips.com/product?sku=${encodeURIComponent(sku === 'stack' ? 'mix-match-4' : sku === 'mix3' ? 'mix-match-3' : sku === 'mix2' || sku === 'duo-domore' || sku === 'duo-relax' ? 'mix-match-2' : sku)}`) } : {})
    };
  }).filter(Boolean);
}
function klaviyoEvent(session, profile, name, id, value, properties, time = session.created) {
  return { data: { type: 'event', attributes: {
    metric: { data: { type: 'metric', attributes: { name } } },
    profile: { data: { type: 'profile', attributes: profile } },
    unique_id: id, value, value_currency: (session.currency || 'usd').toUpperCase(),
    ...(time ? { time: new Date(time * 1000).toISOString() } : {}),
    properties
  } } };
}
function promoConsent(session) {
  return ['opt_in', 'opt_out'].includes(session.consent?.promotions) ? session.consent.promotions : null;
}
function buildCheckoutSubscribePayload(email, created) {
  return {
    data: {
      type: 'profile-subscription-bulk-create-job',
      attributes: {
        custom_source: 'Checkout opt-in',
        historical_import: true,
        profiles: {
          data: [{
            type: 'profile',
            attributes: {
              email,
              subscriptions: { email: { marketing: { consent: 'SUBSCRIBED', consented_at: new Date(created * 1000).toISOString() } } }
            }
          }]
        }
      },
      relationships: { list: { data: { type: 'list', id: CHECKOUT_OPT_IN_LIST_ID } } }
    }
  };
}
export function buildOrderEvents(session, lines = session.line_items?.data || [], { eventTime } = {}) {
  const profile = stripeProfile(session);
  if (!profile.email || session.payment_status !== 'paid') return [];
  const items = lineItems(lines);
  const packing = mix4PackingDetails(session) || offerPackingDetails(session);
  const properties = {
    OrderId: session.id, ItemNames: items.map(i => i.ProductName),
    DiscountCode: (session.discounts || []).map(d => d.promotion_code?.code).filter(Boolean).join(', '),
    Items: items, IsSubscription: session.mode === 'subscription' || !!session.subscription,
    PromoConsent: promoConsent(session),
    ...(packing ? { PackingDetails: packing } : {})
  };
  const occurredAt = Number.isFinite(eventTime) ? eventTime : Math.floor(Date.now() / 1000);
  function event(name, id, value, props) {
    return klaviyoEvent(session, profile, name, id, value, props, occurredAt);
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

export function parseKlaviyoIdentity({ email, klaId } = {}) {
  const cleanEmail = v => {
    const s = String(v || '').trim().toLowerCase();
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : '';
  };
  let resolvedEmail = cleanEmail(email);
  let anonymousId = '';
  const rawKla = String(klaId || '').trim();
  if (rawKla) {
    let decoded = null;
    try {
      const text = Buffer.from(decodeURIComponent(rawKla), 'base64').toString('utf8');
      if (text.startsWith('{')) decoded = JSON.parse(text);
    } catch { /* treat raw value as anonymous_id */ }
    if (decoded && typeof decoded === 'object') {
      if (!resolvedEmail && decoded.$email) resolvedEmail = cleanEmail(decoded.$email);
      const id = decoded.cid || decoded.$exchange_id || decoded.id;
      if (id) anonymousId = String(id).trim().slice(0, 200);
    }
    if (!anonymousId && !decoded) anonymousId = rawKla.slice(0, 200);
  }
  if (!resolvedEmail && !anonymousId) return null;
  return {
    ...(resolvedEmail ? { email: resolvedEmail } : {}),
    ...(anonymousId ? { anonymous_id: anonymousId } : {}),
  };
}

export function buildStartedCheckoutEvent({ session, cart = [], email, klaId, eventTime } = {}) {
  if (!session?.id || !session?.url) return null;
  const profile = parseKlaviyoIdentity({ email, klaId });
  if (!profile) return null;
  const items = cart.filter(item => item && Object.hasOwn(CATALOG, item.sku)).map(item => {
    const product = CATALOG[item.sku];
    const unitCents = product[item.mode] ?? product.once;
    const price = unitCents / 100;
    const slug = item.sku === 'stack' ? 'mix-match-4' : item.sku === 'mix3' ? 'mix-match-3' : item.sku === 'mix2' ? 'mix-match-2' : item.sku;
    return {
      ProductName: product.name,
      ProductID: item.sku,
      SKU: item.sku,
      Categories: [['mix2', 'mix3', 'stack'].includes(item.sku) ? 'Bundles' : 'Wellness Strips'],
      ImageURL: POUCHES[item.sku] ? `https://docostrips.com/assets/pouch-${POUCHES[item.sku]}.webp` : 'https://docostrips.com/assets/pouch-stack.webp',
      URL: `https://docostrips.com/product?sku=${encodeURIComponent(slug)}`,
      Price: price,
      ItemPrice: price,
      Quantity: item.qty,
      RowTotal: Math.round(unitCents * item.qty) / 100,
      IsSubscription: item.mode === 'sub',
      ...(item.mix ? { Mix: item.mix } : {}),
    };
  });
  const totalCents = Number.isInteger(session.amount_total) ? session.amount_total : cartTotals(cart).first;
  const value = Math.round(totalCents) / 100;
  const currency = (session.currency || 'usd').toUpperCase();
  const occurredAt = Number.isFinite(eventTime) ? eventTime : Math.floor(Date.now() / 1000);
  return klaviyoEvent(session, profile, 'Started Checkout', session.id, value, {
    $event_id: session.id,
    $value: value,
    Currency: currency,
    CheckoutURL: session.url,
    ItemNames: items.map(i => i.ProductName),
    Items: items,
  }, occurredAt);
}

export function createKlaviyoCheckoutTracker({ fetchImpl = fetch, env = process.env, logger = console } = {}) {
  return async function trackStartedCheckout({ session, cart, email, klaId, eventTime } = {}) {
    if (!env.KLAVIYO_PRIVATE_KEY) return 'skipped';
    const payload = buildStartedCheckoutEvent({ session, cart, email, klaId, eventTime });
    if (!payload) {
      (logger.info || logger.log || console.log)('Klaviyo Started Checkout skipped: no email or __kla_id');
      return 'skipped';
    }
    const headers = {
      Authorization: `Klaviyo-API-Key ${env.KLAVIYO_PRIVATE_KEY}`,
      revision: KLAVIYO_REVISION,
      'Content-Type': 'application/vnd.api+json',
      accept: 'application/vnd.api+json',
    };
    try {
      const response = await fetchImpl('https://a.klaviyo.com/api/events', {
        method: 'POST',
        signal: AbortSignal.timeout(5000),
        headers,
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        logger.error('Klaviyo Started Checkout rejected:', response.status);
        return 'failed';
      }
      return 'sent';
    } catch (error) {
      logger.error('Klaviyo Started Checkout failed:', error?.name || String(error));
      return 'failed';
    }
  };
}

export function canRecoverSession(session) {
  // Only the expired Session's own explicit consent and checkout email count.
  // A Customer object's email or newsletter membership is not a substitute.
  return session?.status === 'expired' && session.payment_status !== 'paid' &&
    promoConsent(session) === 'opt_in' &&
    !!(session.customer_details?.email || session.customer_email) &&
    validCheckoutSessionId(session.id);
}
export function buildAbandonedCheckoutEvent(session, lines = session.line_items?.data || []) {
  if (!canRecoverSession(session)) return null;
  const items = lineItems(lines, { withURL: true });
  const profile = { ...stripeProfile(session), email: session.customer_details?.email || session.customer_email };
  return klaviyoEvent(session, profile, 'Checkout Abandoned', session.id, (session.amount_total ?? 0) / 100, {
    RecoveryURL: recoveryLink(session.id),
    ItemNames: items.map(item => item.ProductName), Items: items,
    IsSubscription: session.mode === 'subscription' || !!session.subscription,
    Currency: (session.currency || 'usd').toUpperCase(),
  }, session.expires_at);
}

export function createKlaviyoOrderHook({ stripe, fetchImpl = fetch, env = process.env, logger = console } = {}) {
  return async function onStripeEvent(event) {
    if (!env.KLAVIYO_PRIVATE_KEY) return 'skipped';
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'checkout.session.expired'].includes(event?.type)) return 'skipped';
    const object = event.data?.object;
    const abandoned = event.type === 'checkout.session.expired';
    if (object?.metadata?.doco_checkout !== 'true' ||
        !!object.livemode !== (env.NODE_ENV === 'production')) return 'skipped';
    if (abandoned ? !canRecoverSession(object) : object.payment_status !== 'paid') return 'skipped';
    try {
      // Use the signature-verified expiry snapshot for consent and identity.
      const session = abandoned ? object : await stripe.checkout.sessions.retrieve(object.id, { expand: ['discounts.promotion_code', 'customer'] });
      const lines = await stripe.checkout.sessions.listLineItems(object.id, {
        limit: 100, expand: ['data.price.product']
      }).autoPagingToArray({ limit: 1000 });
      const eventTime = Number.isFinite(event?.created) ? event.created : Math.floor(Date.now() / 1000);
      const payloads = abandoned ? [buildAbandonedCheckoutEvent(session, lines)].filter(Boolean) : buildOrderEvents(session, lines, { eventTime });
      const headers = { Authorization: `Klaviyo-API-Key ${env.KLAVIYO_PRIVATE_KEY}`,
        revision: KLAVIYO_REVISION, 'Content-Type': 'application/vnd.api+json', accept: 'application/vnd.api+json' };
      const results = await Promise.all(payloads.map(async payload => {
        try {
          const response = await fetchImpl('https://a.klaviyo.com/api/events', {
            method: 'POST', signal: AbortSignal.timeout(8000), headers,
            body: JSON.stringify(payload)
          });
          if (!response.ok) {
            logger.error('Klaviyo event rejected:', response.status);
            return false;
          }
          return true;
        } catch (error) { logger.error('Klaviyo event failed:', error.name); return false; }
      }));
      const subscribeEmail = !abandoned && payloads.length && promoConsent(session) === 'opt_in' ? stripeProfile(session).email : null;
      if (subscribeEmail) {
        try {
          const response = await fetchImpl('https://a.klaviyo.com/api/profile-subscription-bulk-create-jobs', {
            method: 'POST', signal: AbortSignal.timeout(8000), headers,
            body: JSON.stringify(buildCheckoutSubscribePayload(subscribeEmail, session.created))
          });
          if (!response.ok) logger.error('Klaviyo subscribe rejected:', response.status);
        } catch (error) { logger.error('Klaviyo subscribe failed:', error.name); }
      }
      return results.every(Boolean) ? 'sent' : 'failed';
    } catch (error) { logger.error('Klaviyo order hook failed:', error.name); return 'failed'; }
  };
}
