import test from 'node:test';
import assert from 'node:assert/strict';
import { createConnectorTransport } from '../server/connector-transport.mjs';

function clock() {
  let time = 0;
  return { now: () => time, wait: async ms => { time += ms; } };
}

test('startup requests are paced, normal checkout requests are not', async () => {
  const timing = clock();
  const starts = [];
  const transport = createConnectorTransport(async () => {
    starts.push(timing.now());
    return new Response('ok');
  }, timing);
  await Promise.all(Array.from({ length: 12 }, () => transport()));
  assert.deepEqual(starts, Array.from({ length: 12 }, (_, i) => i * 200));
  transport.finishStartup();
  await transport();
  await transport();
  assert.equal(starts.at(-1), 2200);
});

test('429 retries honor Retry-After and preserve request arguments', async () => {
  const timing = clock();
  let calls = 0;
  const transport = createConnectorTransport(async (...args) => {
    assert.deepEqual(args, ['stripe', '/v1/products', { method: 'GET' }]);
    return ++calls === 1
      ? new Response('limited', { status: 429, headers: { 'Retry-After': '3' } })
      : new Response('ok');
  }, timing);
  const response = await transport('stripe', '/v1/products', { method: 'GET' });
  assert.equal(await response.text(), 'ok');
  assert.equal(calls, 2);
  assert.equal(timing.now(), 3000);
});

test('persistent rate limits stop retrying and surface the error', async () => {
  let calls = 0;
  const transport = createConnectorTransport(async () => {
    calls++;
    return new Response('limited', { status: 429 });
  }, { ...clock(), maxRetries: 2 });
  assert.equal((await transport()).status, 429);
  assert.equal(calls, 3);
});

test('other errors are not retried or hidden', async () => {
  let calls = 0;
  const transport = createConnectorTransport(async () => {
    calls++;
    return new Response('unauthorized', { status: 401 });
  }, clock());
  assert.equal((await transport()).status, 401);
  assert.equal(calls, 1);
});
