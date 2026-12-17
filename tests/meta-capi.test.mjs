import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  buildMetaPurchasePayload,
  createMetaPurchaseHook,
  metaCheckoutMetadata,
  META_API_VERSION,
  META_PIXEL_ID,
  META_EVENT_SOURCE_URL,
} from '../server/meta-capi.mjs';

const sha256 = v => createHash('sha256').update(v).digest('hex');

function sampleSession(extra = {}) {
  return {
    id: 'cs_test_meta_capi_123456',
    created: 1795810000,
    currency: 'usd',
    mode: 'payment',
    payment_status: 'paid',
    status: 'complete',
    livemode: false,
    amount_total: 5990,
    customer_details: {
      email: '  Chris@Example.COM ',
      phone: '(239) 555-0199',
      name: 'Chris Buyer',
    },
    metadata: {
      doco_checkout: 'true',
      content_ids: JSON.stringify(['mix2']),
      meta_fbp: 'fb.1.1700000000.123456789',
      meta_fbc: 'fb.1.1700000000.AbCdEfGh',
      meta_ip: '203.0.113.42',
      meta_ua: 'Mozilla/5.0 TestBrowser',
    },
    line_items: {
      data: [{
        id: 'li_1',
        description: 'Mix & Match 2',
        quantity: 2,
        price: { product: { metadata: { doco_sku: 'mix2' } } },
      }],
    },
    ...extra,
  };
}

test('metaCheckoutMetadata captures fbp/fbc/ip/ua safely, truncates long UA, and never stores raw email or phone', () => {
  const longUa = 'Mozilla/5.0 ' + 'x'.repeat(600);
  const md = metaCheckoutMetadata(
    {
      headers: {
        cookie: '_fbp=fb.1.111.222; _fbc=fb.1.111.click',
        'x-forwarded-for': '198.51.100.7, 10.0.0.1',
        'user-agent': longUa,
      },
      ip: '127.0.0.1',
    },
    { email: 'raw@example.com', phone: '5551234567' }
  );
  assert.equal(md.meta_fbp, 'fb.1.111.222');
  assert.equal(md.meta_fbc, 'fb.1.111.click');
  assert.equal(md.meta_ip, '198.51.100.7');
  assert.equal(md.meta_ua.length, 450);
  assert.equal(JSON.stringify(md).includes('raw@example.com'), false);
  assert.equal(JSON.stringify(md).includes('5551234567'), false);
});

test('buildMetaPurchasePayload hashes normalized em/ph, matches browser event_id, passes fbp/fbc/ip/ua, and honors test_event_code only when set', () => {
  const session = sampleSession();
  const webhookTime = 1795810999;
  const payload = buildMetaPurchasePayload(session, { eventTime: webhookTime });
  assert.equal(payload.test_event_code, undefined);
  assert.equal(payload.data.length, 1);
  const ev = payload.data[0];
  assert.equal(ev.event_name, 'Purchase');
  assert.equal(ev.event_id, session.id);
  assert.equal(ev.event_time, webhookTime);
  assert.equal(ev.action_source, 'website');
  assert.equal(ev.event_source_url, META_EVENT_SOURCE_URL);
  assert.deepEqual(ev.user_data, {
    em: [sha256('chris@example.com')],
    ph: [sha256('12395550199')],
    fbp: 'fb.1.1700000000.123456789',
    fbc: 'fb.1.1700000000.AbCdEfGh',
    client_ip_address: '203.0.113.42',
    client_user_agent: 'Mozilla/5.0 TestBrowser',
  });
  assert.deepEqual(ev.custom_data, {
    value: 59.9,
    currency: 'USD',
    content_ids: ['mix2'],
    content_type: 'product',
    num_items: 2,
  });

  const withTestCode = buildMetaPurchasePayload(session, { eventTime: webhookTime, testEventCode: 'TEST12345' });
  assert.equal(withTestCode.test_event_code, 'TEST12345');
});

test('createMetaPurchaseHook no-ops cleanly with a clear log when META_CAPI_ACCESS_TOKEN is absent', async () => {
  const logs = [];
  let called = false;
  const hook = createMetaPurchaseHook({
    env: {},
    logger: { info: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push(a.join(' ')) },
    fetchImpl: async () => { called = true; return { ok: true }; },
  });
  const result = await hook({ type: 'checkout.session.completed', created: 1795810999, data: { object: sampleSession() } });
  assert.equal(result, 'skipped');
  assert.equal(called, false);
  assert.ok(logs.some(line => line.includes('META_CAPI_ACCESS_TOKEN')));
});

test('createMetaPurchaseHook POSTs to Graph API with webhook time, respects guards, and never leaks token on failure', async () => {
  const requests = [], errors = [];
  const session = sampleSession();
  const stripe = {
    checkout: {
      sessions: {
        retrieve: async () => session,
        listLineItems: () => ({ autoPagingToArray: async () => session.line_items.data }),
      },
    },
  };
  const secretToken = 'EAAB_FAKE_SECRET_TOKEN_DO_NOT_LOG';
  const hook = createMetaPurchaseHook({
    stripe,
    env: { META_CAPI_ACCESS_TOKEN: secretToken, META_TEST_EVENT_CODE: 'TEST99' },
    logger: { info: () => {}, error: (...a) => errors.push(a.join(' ')) },
    fetchImpl: async (url, options) => {
      requests.push({ url, options });
      return { ok: true, json: async () => ({ events_received: 1 }) };
    },
  });
  const status = await hook({ type: 'checkout.session.completed', created: 1795811234, data: { object: session } });
  assert.equal(status, 'sent');
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, `https://graph.facebook.com/${META_API_VERSION}/${META_PIXEL_ID}/events`);
  const body = JSON.parse(requests[0].options.body);
  assert.equal(body.access_token, secretToken);
  assert.equal(body.test_event_code, 'TEST99');
  assert.equal(body.data[0].event_id, session.id);
  assert.equal(body.data[0].event_time, 1795811234);

  // Guard checks: unpaid, wrong env, non-DOCO checkout skip before fetch.
  for (const patch of [{ payment_status: 'unpaid' }, { livemode: true }, { metadata: {} }]) {
    const r = await hook({ type: 'checkout.session.completed', created: 1795811234, data: { object: sampleSession(patch) } });
    assert.equal(r, 'skipped');
  }
  assert.equal(requests.length, 1);

  // Meta error never throws and never logs the token.
  const failingHook = createMetaPurchaseHook({
    stripe,
    env: { META_CAPI_ACCESS_TOKEN: secretToken },
    logger: { info: () => {}, error: (...a) => errors.push(a.join(' ')) },
    fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { message: 'Invalid parameter' } }) }),
  });
  assert.equal(await failingHook({ type: 'checkout.session.completed', created: 1795811234, data: { object: session } }), 'failed');
  assert.ok(errors.some(line => line.includes('400') && line.includes('Invalid parameter')));
  assert.equal(errors.join('\n').includes(secretToken), false);
});
