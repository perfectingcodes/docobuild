import { randomUUID } from 'node:crypto';
import { buildCheckout } from './checkout.mjs';
import { normalizeCart } from './catalog.mjs';
import { bf26State, BF26_CHOICES, checkoutAttribution } from './bf26.mjs';
import { buildOfferCheckout, BF26_OFFERS } from './bf26-checkout.mjs';

export const RECOVERY_SHOP_URL = 'https://docostrips.com/shop';
export function validCheckoutSessionId(id) {
  return typeof id === 'string' && /^cs_(test_|live_)?[a-zA-Z0-9_]{10,220}$/.test(id);
}
export function recoveryLink(id) {
  if (!validCheckoutSessionId(id)) throw new Error('Invalid checkout session ID');
  return `https://docostrips.com/recover/${id}`;
}

// Always disable Stripe's price-preserving recovery, including on recovered
// checkouts. A recovery click must rebuild against today's approved catalog.
export function withCheckoutRecovery(params, now = Date.now()) {
  return {
    ...params,
    consent_collection: { ...params.consent_collection, promotions: 'auto' },
    after_expiration: {
      ...params.after_expiration,
      recovery: { enabled: false },
    },
    expires_at: Math.floor(now / 1000) + 2 * 60 * 60,
  };
}

export function eligibleForRecovery(session, now = Date.now(), production = false) {
  const scheduledExpiry = session?.expires_at * 1000;
  // Stripe's manual expire endpoint retains the future scheduled timestamp.
  // For an already-expired Session, use this request's time in that case.
  const expiredAt = session?.status === 'expired' && scheduledExpiry > now
    ? now : scheduledExpiry;
  return session?.status === 'expired' && session.payment_status === 'unpaid' &&
    ['payment', 'subscription'].includes(session.mode) &&
    session.metadata?.doco_checkout === 'true' && !!session.livemode === production &&
    Number.isFinite(expiredAt) && expiredAt <= now && now - expiredAt < 72 * 60 * 60 * 1000;
}

function campaignOffers(session) {
  if (session.metadata.bf26_version !== '2') throw new Error('Unsupported historical offer');
  return Object.keys(BF26_OFFERS).flatMap(offer => {
    const stored = session.metadata['offer_' + offer];
    if (!stored) return [];
    const selections = JSON.parse(stored);
    if (!Array.isArray(selections)) throw new Error('Invalid campaign packing manifest');
    return selections.map(line => ({ ...line, offer }));
  });
}

function regularCart(session, lines) {
  if (session.metadata.promo === 'bf26') {
    // After the sale, convert the actual physical contents to regular SKUs.
    // Even an originally free Sample Pack now uses its current regular price.
    if (session.metadata.bf26_version !== '2') throw new Error('Unsupported historical offer');
    const quantities = JSON.parse(session.metadata.formula_quantities);
    if (!quantities || typeof quantities !== 'object' || Array.isArray(quantities) ||
        Object.keys(quantities).some(sku => !Object.hasOwn(BF26_CHOICES, sku)) ||
        Object.values(quantities).some(qty => !Number.isInteger(qty) || qty < 0)) {
      throw new Error('Invalid campaign formula quantities');
    }
    const sampleQty = Number(session.metadata.sample_pack_qty);
    if (!Number.isInteger(sampleQty) || sampleQty < 0) throw new Error('Invalid sample quantity');
    return normalizeCart([
      ...Object.entries(quantities).filter(([, qty]) => qty > 0).map(([sku, qty]) => ({ sku, qty, mode: 'once' })),
      ...(sampleQty ? [{ sku: 'sample', qty: sampleQty, mode: 'once' }] : []),
    ]);
  }
  const cart = [];
  const mixQuantities = { mix2: { once: 0, sub: 0 }, mix3: { once: 0, sub: 0 }, stack: { once: 0, sub: 0 } };
  for (const line of lines) {
    const sku = line.price?.product?.metadata?.doco_sku;
    if (sku === '_shipping') continue; // Shipping is free on every order.
    const mode = line.price?.recurring || line.price?.type === 'recurring' ? 'sub' : 'once';
    if (mode === 'sub' && session.mode !== 'subscription') throw new Error('Inconsistent subscription');
    if (!Number.isInteger(line.quantity) || line.quantity < 1) throw new Error('Invalid item quantity');
    if (sku === 'stack' || sku === 'mix3' || sku === 'mix2') mixQuantities[sku][mode] += line.quantity;
    else cart.push({ sku, mode, qty: line.quantity });
  }
  for (const [sku, prefix] of [['mix2', 'mix2'], ['mix3', 'mix3'], ['stack', 'mix4']]) {
    if (!mixQuantities[sku].once && !mixQuantities[sku].sub) continue;
    const count = Number(session.metadata[`${prefix}_count`]);
    if (!Number.isInteger(count) || count < 1 || count > 20) throw new Error('Missing Mix & Match selections');
    const mixes = Array.from({ length: count }, (_, i) => JSON.parse(session.metadata[`${prefix}_${i}`]));
    for (const mode of ['once', 'sub']) {
      if (mixes.filter(mix => mix.mode === mode).reduce((sum, mix) => sum + mix.qty, 0) !== mixQuantities[sku][mode]) {
        throw new Error('Mix & Match quantities do not match');
      }
    }
    cart.push(...mixes.map(mix => ({ ...mix, sku })));
  }
  return normalizeCart(cart);
}

export function buildRecoveredCheckout(session, lines, prices, {
  now = Date.now(), production = false, requestId, successUrl, cancelUrl = RECOVERY_SHOP_URL,
} = {}) {
  if (!eligibleForRecovery(session, now, production)) throw new Error('Checkout is not recoverable');
  const options = { requestId, successUrl, cancelUrl, promoOptions: { now, production },
    attribution: checkoutAttribution(session.metadata) };
  // Never pass old price IDs, amounts, coupons or preview sale overrides.
  const params = session.metadata.promo === 'bf26' && bf26State({ now, production }).active
    ? buildOfferCheckout(campaignOffers(session), options)
    : buildCheckout(regularCart(session, lines), prices, options);
  if (params.mode !== session.mode) throw new Error('Original subscription mode is no longer available');
  const email = session.customer_details?.email || session.customer_email;
  return withCheckoutRecovery({ ...params, ...(email ? { customer_email: email } : {}) }, now);
}

// Dependencies are injected so all recovery behavior can be tested without
// contacting Stripe, sending email or creating real checkout sessions.
export function createCheckoutRecoveryHandler({
  stripe, listPrices, createSession, confirmationProof,
  production = false, now = Date.now, logger = console,
}) {
  return async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('X-Robots-Tag', 'noindex, nofollow');
    try {
      const id = req.params.sessionId;
      if (!validCheckoutSessionId(id)) return res.redirect(302, RECOVERY_SHOP_URL);
      const session = await stripe.checkout.sessions.retrieve(id);
      if (!eligibleForRecovery(session, now(), production)) return res.redirect(302, RECOVERY_SHOP_URL);
      const lines = await stripe.checkout.sessions.listLineItems(id, {
        limit: 100, expand: ['data.price.product'],
      }).autoPagingToArray({ limit: 1000 });
      const prices = await listPrices();
      const requestId = randomUUID();
      const params = buildRecoveredCheckout(session, lines, prices, {
        now: now(), production, requestId,
        successUrl: `https://docostrips.com/thanks.html?session_id={CHECKOUT_SESSION_ID}&proof=${confirmationProof(requestId)}`,
      });
      const fresh = await createSession(params, requestId);
      const url = new URL(fresh.url);
      if (url.protocol !== 'https:' || url.hostname !== 'checkout.stripe.com') throw new Error('Invalid checkout redirect');
      return res.redirect(302, url.href);
    } catch (error) {
      // Session IDs, emails, recovery links and provider messages stay out of logs.
      logger.error('Checkout recovery failed:', error.name);
      return res.redirect(302, RECOVERY_SHOP_URL);
    }
  };
}
