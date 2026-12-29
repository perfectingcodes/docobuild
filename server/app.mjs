import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { createHmac, createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripe, pool, account, getStripeSync } from './stripe.mjs';
import { listCheckoutPrices } from './storage.mjs';
import { normalizeCart } from './catalog.mjs';
import { buildCheckout } from './checkout.mjs';
import { ensureMix4Label } from './mix4.mjs';
import { catalogReadiness, portalReady } from './readiness.mjs';
import { registerAdmin } from './admin.mjs';
import { checkoutOrigin } from './checkout-origin.mjs';
import { cleanUrls } from './clean-urls.mjs';
import { createStudio } from './studio.mjs';
import { registerTrainers } from './trainers.mjs';
import { registerNewsletter, klaviyoSubscribe } from './newsletter.mjs';
import { bf26State, checkoutAttribution, bf26Choice } from './bf26.mjs';
import { validateOfferCheckout, buildOfferCheckout } from './bf26-checkout.mjs';
import { createKlaviyoOrderHook, createKlaviyoCheckoutTracker, KLAVIYO_REVISION, stripeProfile } from './klaviyo.mjs';
import { createMetaPurchaseHook, metaCheckoutMetadata } from './meta-capi.mjs';
import { createStripeWebhookHandler } from './stripe-webhook.mjs';
import { withCheckoutRecovery, createCheckoutRecoveryHandler } from './checkout-recovery.mjs';

export const studio = createStudio({ pool, stripe });

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
export const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(helmet({
  // Preserve the imported inline styling; card collection is hosted by Stripe.
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"], scriptSrc: ["'self'", 'https://connect.facebook.net', 'https://static.klaviyo.com', 'https://*.klaviyo.com'], scriptSrcAttr: ["'none'"],
      styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://static.klaviyo.com', 'https://*.klaviyo.com'],
      fontSrc: ["'self'", 'https://fonts.gstatic.com', 'https://static.klaviyo.com', 'https://*.klaviyo.com'],
      imgSrc: ["'self'", 'data:', 'https://www.facebook.com', 'https://*.klaviyo.com', 'https://*.klaviyo-services.com'],
      connectSrc: ["'self'", 'https://www.facebook.com', 'https://connect.facebook.net', 'https://*.klaviyo.com', 'https://*.klaviyo-services.com'],
      formAction: ["'self'"], frameAncestors: ["'self'", 'https://*.replit.dev', 'https://replit.com'],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
  frameguard: false,
}));
const trackStartedCheckout = createKlaviyoCheckoutTracker();
app.post('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }),
  createStripeWebhookHandler({ stripe, getSync: getStripeSync, fulfill: studio.onStripeEvent,
    trackOrder: createKlaviyoOrderHook({ stripe }),
    trackMetaPurchase: createMetaPurchaseHook({ stripe }) }));
app.use('/api', rateLimit({ windowMs: 60000, limit: 100, standardHeaders: 'draft-8', legacyHeaders: false }));
// Trainer drafts can carry one resized photo; every other body stays small.
app.use('/api/trainers/me', express.json({ limit: '800kb' }));
app.use(express.json({ limit: '16kb' }));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.get('/api/klaviyo/config', (_req, res) => {
  // The list ID is public client configuration, never the private API key.
  res.json({ listId: process.env.KLAVIYO_LIST_ID || null, revision: KLAVIYO_REVISION });
});
function approvedOrigin(req) {
  return checkoutOrigin(req.get('origin'), {
    production: process.env.NODE_ENV === 'production',
    devDomain: process.env.REPLIT_DEV_DOMAIN,
  });
}
function proof(requestId) {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is required');
  return createHmac('sha256', process.env.SESSION_SECRET).update(requestId).digest('hex');
}
app.get('/api/commerce', async (_req, res, next) => {
  try {
    const prices = await listCheckoutPrices();
    const production = process.env.NODE_ENV === 'production';
    const complete = catalogReadiness(prices, { production }).ready;
    const portals = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
    const portal = portals.data.find(p => p.metadata?.doco_portal === 'true');
    res.json({
      enabled: complete && portalReady(portal) && (!production || account.charges_enabled),
      testMode: !production,
      portalUrl: portal?.login_page?.url || null,
    });
  } catch (error) { next(error); }
});
app.get('/api/promo/bf26', (_req, res) => {
  // Black Friday is offline until next year.
  res.json({ phase: 'after', active: false, preview: false, offline: true, serverNow: Date.now() });
});
app.post('/api/create-checkout-session', async (req, res, next) => {
  const origin = approvedOrigin(req);
  if (!origin) return res.status(403).json({ error: 'Unrecognized checkout origin.' });
  let cart, offers;
  const promoOptions = { preview: req.body?.preview, production: process.env.NODE_ENV === 'production' };
  const attribution = checkoutAttribution(req.body?.attribution);
  let promotion;
  const isOffer = Object.hasOwn(req.body || {}, 'offers');
  try {
    if (isOffer) {
      throw new Error('Black Friday offers are closed until next year.');
    } else cart = normalizeCart(req.body?.items);
  }
  catch (e) { return res.status(400).json({ error: e.message }); }
  const requestId = req.get('Idempotency-Key') || randomUUID();
  if (!/^[a-zA-Z0-9-]{16,80}$/.test(requestId)) return res.status(400).json({ error: 'Invalid checkout request.' });
  try {
    const prices = await listCheckoutPrices();
    if (!catalogReadiness(prices, { production: process.env.NODE_ENV === 'production' }).ready) {
      return res.status(503).json({ error: 'The payment catalog is not ready. Please contact DOCO.' });
    }
    const cartHash = createHash('sha256').update(JSON.stringify({ origin, cart, offers, promo: promotion ? 'bf26-v2' : null, attribution })).digest('hex');
    await pool.query(
      'INSERT INTO public.checkout_requests(id,cart_hash) VALUES($1,$2) ON CONFLICT(id) DO NOTHING',
      [requestId, cartHash]);
    const previous = (await pool.query('SELECT cart_hash,session_id,created_at FROM public.checkout_requests WHERE id=$1',
      [requestId])).rows[0];
    if (previous.cart_hash !== cartHash) return res.status(409).json({ error: 'Your bag changed. Please retry checkout.' });
    if (previous.session_id) {
      const old = await stripe.checkout.sessions.retrieve(previous.session_id);
      if (old.status === 'open' && old.url) return res.json({ url: old.url, total: old.amount_total / 100 });
      return res.status(409).json({ error: 'That checkout has finished or expired. Start a new checkout.' });
    }
    const utmQuery = new URLSearchParams(attribution).toString();
    const metaMetadata = metaCheckoutMetadata(req, req.body?.meta);
    const checkoutOptions = {
      successUrl: `${process.env.NODE_ENV === 'production' ? 'https://docostrips.com' : origin}/thanks.html?session_id={CHECKOUT_SESSION_ID}&proof=${proof(requestId)}${utmQuery ? '&' + utmQuery : ''}`,
      cancelUrl: `${origin}/${promotion ? 'black-friday' : 'shop.html'}?checkout=canceled${promotion?.preview ? '&preview=' + promotion.preview : ''}${utmQuery ? '&' + utmQuery : ''}`,
      requestId, promoOptions, attribution, metaMetadata,
    };
    // Keep expiration stable across retries with the same Stripe idempotency key.
    const params = withCheckoutRecovery(isOffer ? buildOfferCheckout(offers, checkoutOptions) : buildCheckout(cart, prices, checkoutOptions),
      new Date(previous.created_at).getTime());
    if (params.expires_at < Math.floor(Date.now() / 1000) + 1800) {
      return res.status(409).json({ error: 'That checkout request timed out. Please retry checkout.' });
    }
    if (!isOffer) await ensureMix4Label(stripe, cart, prices);
    const session = await stripe.checkout.sessions.create(params, { idempotencyKey: `doco-${requestId}` });
    await pool.query('UPDATE public.checkout_requests SET session_id=$1 WHERE id=$2', [session.id, requestId]);
    // Fire-and-forget server-side Started Checkout so tracking latency/failure never blocks redirect.
    const cookieKlaId = String(req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith('__kla_id='))?.slice('__kla_id='.length);
    Promise.resolve().then(() => trackStartedCheckout({
      session, cart,
      email: req.body?.klaviyo?.email,
      klaId: req.body?.klaviyo?.kla_id || cookieKlaId,
    })).catch(error => console.error('Klaviyo Started Checkout hook failed:', error?.message || error?.name || String(error)));
    res.json({ url: session.url, total: session.amount_total / 100 });
  } catch (error) { next(error); }
});
app.get('/recover/:sessionId', rateLimit({ windowMs: 60000, limit: 20,
  standardHeaders: 'draft-8', legacyHeaders: false,
  handler: (_req, res) => res.set('Cache-Control', 'no-store').redirect(302, 'https://docostrips.com/shop') }),
createCheckoutRecoveryHandler({
  stripe, listPrices: listCheckoutPrices, confirmationProof: proof,
  production: process.env.NODE_ENV === 'production',
  createSession: async (params, requestId) => {
    const hash = createHash('sha256').update(JSON.stringify(params)).digest('hex');
    await pool.query('INSERT INTO public.checkout_requests(id,cart_hash) VALUES($1,$2)', [requestId, hash]);
    const session = await stripe.checkout.sessions.create(params, { idempotencyKey: `doco-${requestId}` });
    await pool.query('UPDATE public.checkout_requests SET session_id=$1 WHERE id=$2', [session.id, requestId]);
    return session;
  },
}));
app.get('/api/checkout-status', async (req, res, next) => {
  const { session_id: id, proof: supplied } = req.query;
  if (typeof id !== 'string' || !/^cs_(test_|live_)?[a-zA-Z0-9_]{10,220}$/.test(id) ||
      typeof supplied !== 'string' || !/^[a-f0-9]{64}$/.test(supplied)) {
    return res.status(400).json({ error: 'A valid checkout confirmation link is required.' });
  }
  try {
    const session = await stripe.checkout.sessions.retrieve(id);
    const requestId = session.metadata?.checkout_request_id;
    if (!requestId || session.metadata?.doco_checkout !== 'true' ||
        !timingSafeEqual(Buffer.from(supplied, 'hex'), Buffer.from(proof(requestId), 'hex'))) {
      return res.status(404).json({ error: 'Checkout confirmation not found.' });
    }
    const paid = session.status === 'complete' && session.payment_status === 'paid';
    if (paid && session.metadata?.promo === 'bf26' && session.metadata?.bf26_version !== '2') {
      const choice = bf26Choice(session);
      if (session.metadata.free_box !== choice) await stripe.checkout.sessions.update(id, { metadata: { free_box: choice } });
    }
    let contentIds = [];
    if (paid) {
      const lines = await stripe.checkout.sessions.listLineItems(id, { limit: 100, expand: ['data.price.product'] });
      contentIds = [...new Set(lines.data.map(line => line.price?.product?.metadata?.doco_sku)
        .filter(sku => sku && sku !== '_shipping'))];
      if (session.metadata?.bf26_version === '2') contentIds = JSON.parse(session.metadata.content_ids);
    }
    res.json({ paid, status: session.status, testMode: !session.livemode, reference: paid ? session.id.slice(-8) : null,
      ...(paid ? { sessionId: session.id, amount_total: session.amount_total, currency: session.currency, content_ids: contentIds,
        profile: stripeProfile(session) } : {}) });
  } catch (error) { next(error); }
});
registerNewsletter(app, { pool, notify: studio.notify, subscribe: klaviyoSubscribe });
registerAdmin(app, { pool, stripe, notify: studio.notify });
registerTrainers(app, { pool, notify: studio.notify });
studio.register(app);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Not found' }));
app.get(['/black-friday', '/black-friday.html', '/bf26', '/bf26.html'], (_req, res) => res.redirect(302, '/shop'));
app.use(cleanUrls);
app.use(express.static(root, { dotfiles: 'deny', etag: true, extensions: ['html'], setHeaders(res, file) {
  if (/\.(html|js|css)$/.test(file)) res.set('Cache-Control', 'no-cache');
} }));
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) return next();
  res.status(404).sendFile(path.join(root, '404.html'));
});
app.use((error, _req, res, _next) => {
  // Do not log Stripe request bodies, customer details, or credential responses.
  console.error('Request failed:', error.type || error.code || error.name);
  const badInput = error.type === 'entity.parse.failed';
  res.status(badInput ? 400 : 503).json({
    error: badInput ? 'Invalid request body.' : 'Checkout is temporarily unavailable. Please try again or contact DOCO.',
  });
});
