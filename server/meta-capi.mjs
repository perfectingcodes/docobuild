import { createHash } from 'node:crypto';

export const META_PIXEL_ID = '1743915574010251';
export const META_API_VERSION = 'v21.0';
export const META_EVENT_SOURCE_URL = 'https://docostrips.com/thanks';

function sha256(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function normalizeEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean) ? clean : '';
}

export function normalizePhone(phone) {
  let digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 10) digits = '1' + digits;
  return digits.length >= 7 && digits.length <= 15 ? digits : '';
}

function readCookie(cookieHeader, name) {
  if (!cookieHeader) return '';
  for (const part of String(cookieHeader).split(';')) {
    const idx = part.indexOf('=');
    if (idx < 0) continue;
    if (part.slice(0, idx).trim() === name) {
      try { return decodeURIComponent(part.slice(idx + 1).trim()); }
      catch { return part.slice(idx + 1).trim(); }
    }
  }
  return '';
}

/**
 * Extract safe Meta click/browser/network signals at checkout creation for
 * Stripe session metadata. Never stores raw email or phone in metadata.
 */
export function metaCheckoutMetadata(req, bodyMeta = {}) {
  const cookieHeader = req?.headers?.cookie || '';
  const fbp = String(bodyMeta?.fbp || readCookie(cookieHeader, '_fbp') || '').trim().slice(0, 200);
  const fbc = String(bodyMeta?.fbc || readCookie(cookieHeader, '_fbc') || '').trim().slice(0, 200);
  const forwarded = String(req?.headers?.['x-forwarded-for'] || '').split(',')[0].trim();
  const ip = String(forwarded || req?.ip || req?.socket?.remoteAddress || '').trim().slice(0, 100);
  const ua = String(req?.headers?.['user-agent'] || '').trim().slice(0, 450);
  return {
    ...(fbp ? { meta_fbp: fbp } : {}),
    ...(fbc ? { meta_fbc: fbc } : {}),
    ...(ip ? { meta_ip: ip } : {}),
    ...(ua ? { meta_ua: ua } : {}),
  };
}

function extractContentIds(session, lines = []) {
  if (session?.metadata?.content_ids) {
    try {
      const parsed = JSON.parse(session.metadata.content_ids);
      if (Array.isArray(parsed) && parsed.length) return parsed.map(String);
    } catch { /* fall back to line items */ }
  }
  return [...new Set(lines
    .map(line => line.price?.product?.metadata?.doco_sku)
    .filter(sku => sku && sku !== '_shipping'))];
}

function extractNumItems(lines = [], contentIds = []) {
  const count = lines.reduce((sum, line) => {
    const sku = line.price?.product?.metadata?.doco_sku;
    if (sku === '_shipping' || /^US shipping$/i.test(line.description || '')) return sum;
    return sum + (Number.isInteger(line.quantity) ? line.quantity : 1);
  }, 0);
  if (count > 0) return count;
  return contentIds.length > 0 ? contentIds.length : undefined;
}

export function buildMetaPurchasePayload(session, { lines = session?.line_items?.data || [], eventTime, testEventCode } = {}) {
  if (!session?.id || session.payment_status !== 'paid' || !Number.isInteger(session.amount_total)) return null;
  const details = session.customer_details || {};
  const customer = typeof session.customer === 'object' && session.customer || {};
  const email = normalizeEmail(details.email || session.customer_email || customer.email);
  const phone = normalizePhone(details.phone || customer.phone);
  const md = session.metadata || {};
  const user_data = {
    ...(email ? { em: [sha256(email)] } : {}),
    ...(phone ? { ph: [sha256(phone)] } : {}),
    ...(md.meta_fbp ? { fbp: md.meta_fbp } : {}),
    ...(md.meta_fbc ? { fbc: md.meta_fbc } : {}),
    ...(md.meta_ip ? { client_ip_address: md.meta_ip } : {}),
    ...(md.meta_ua ? { client_user_agent: md.meta_ua } : {}),
  };
  const content_ids = extractContentIds(session, lines);
  const num_items = extractNumItems(lines, content_ids);
  const occurredAt = Number.isFinite(eventTime) ? Math.floor(eventTime) : Math.floor(Date.now() / 1000);
  const eventData = {
    event_name: 'Purchase',
    event_time: occurredAt,
    event_id: session.id,
    action_source: 'website',
    event_source_url: META_EVENT_SOURCE_URL,
    user_data,
    custom_data: {
      value: session.amount_total / 100,
      currency: (session.currency || 'usd').toUpperCase(),
      content_ids,
      content_type: 'product',
      ...(num_items !== undefined ? { num_items } : {}),
    },
  };
  const testCode = String(testEventCode || '').trim();
  return {
    data: [eventData],
    ...(testCode ? { test_event_code: testCode } : {}),
  };
}

export function createMetaPurchaseHook({ stripe, fetchImpl = fetch, env = process.env, logger = console } = {}) {
  return async function onStripeEvent(event) {
    if (!['checkout.session.completed', 'checkout.session.async_payment_succeeded'].includes(event?.type)) return 'skipped';
    const object = event.data?.object;
    if (object?.metadata?.doco_checkout !== 'true' ||
        !!object.livemode !== (env.NODE_ENV === 'production') ||
        object.payment_status !== 'paid') return 'skipped';
    const token = String(env.META_CAPI_ACCESS_TOKEN || '').trim();
    if (!token) {
      (logger.info || logger.log || console.log)('Meta CAPI Purchase skipped: META_CAPI_ACCESS_TOKEN is not set');
      return 'skipped';
    }
    try {
      const session = stripe?.checkout?.sessions?.retrieve
        ? await stripe.checkout.sessions.retrieve(object.id, { expand: ['customer'] })
        : object;
      const lines = stripe?.checkout?.sessions?.listLineItems
        ? await stripe.checkout.sessions.listLineItems(object.id, { limit: 100, expand: ['data.price.product'] }).autoPagingToArray({ limit: 1000 })
        : (session.line_items?.data || []);
      const payload = buildMetaPurchasePayload(session, {
        lines,
        eventTime: Number.isFinite(event?.created) ? event.created : Math.floor(Date.now() / 1000),
        testEventCode: env.META_TEST_EVENT_CODE,
      });
      if (!payload) return 'skipped';
      const url = `https://graph.facebook.com/${META_API_VERSION}/${META_PIXEL_ID}/events`;
      const response = await fetchImpl(url, {
        method: 'POST',
        signal: AbortSignal.timeout(8000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, access_token: token }),
      });
      const body = await response.json?.().catch(() => ({})) || {};
      if (!response.ok) {
        const summary = body?.error?.message || body?.error?.type || `HTTP ${response.status}`;
        logger.error('Meta CAPI Purchase rejected:', response.status, String(summary).slice(0, 200));
        return 'failed';
      }
      return 'sent';
    } catch (error) {
      logger.error('Meta CAPI Purchase failed:', error?.message || error?.name || String(error));
      return 'failed';
    }
  };
}
