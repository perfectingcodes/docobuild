import assert from 'node:assert/strict';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { stripe } from '../server/stripe.mjs';
import { mix4PackingDetails } from '../server/mix4.mjs';
const dir = 'generated-artifacts/mix4-subscription';
await mkdir(dir, { recursive: true });
const base = `https://${process.env.REPLIT_DEV_DOMAIN}`;
const file = `${dir}/session.json`;
if (!process.argv.includes('--inspect')) {
  const readiness = await (await fetch(base + '/api/commerce')).json();
  assert.equal(readiness.testMode, true, 'Sandbox required');
  assert.equal(readiness.enabled, true);
  const response = await fetch(base + '/api/create-checkout-session', {
    method: 'POST', headers: { Origin: base, 'Content-Type': 'application/json', 'Idempotency-Key': randomUUID() },
    body: JSON.stringify({ items: [{ sku: 'stack', mode: 'sub', qty: 1, mix: { sleep: 2, sport: 2 } }] }),
  });
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  const id = result.url.match(/cs_test_[a-zA-Z0-9]+/)?.[0];
  assert.ok(id);
  const session = await stripe.checkout.sessions.retrieve(id);
  assert.equal(session.livemode, false);
  assert.equal(session.mode, 'subscription');
  assert.equal(session.amount_total, 7199);
  assert.deepEqual(JSON.parse(session.metadata.mix4_0).mix, { sleep: 2, sport: 2 });
  await writeFile(file, JSON.stringify({ id, url: result.url, status: session.status, metadata: session.metadata }, null, 2));
  console.log(JSON.stringify({ id, total: 71.99, status: session.status, metadata: session.metadata }));
} else {
  const { id } = JSON.parse(await readFile(file, 'utf8'));
  const session = await stripe.checkout.sessions.retrieve(id, { expand: ['subscription', 'invoice'] });
  assert.equal(session.livemode, false);
  const result = { id, status: session.status, payment_status: session.payment_status,
    amount_total: session.amount_total, sessionMetadata: session.metadata,
    subscription: session.subscription ? { id: session.subscription.id, status: session.subscription.status,
      metadata: session.subscription.metadata } : null,
    invoice: session.invoice ? { id: session.invoice.id, status: session.invoice.status,
      subscription_details: session.invoice.parent?.subscription_details || session.invoice.subscription_details } : null };
  if (session.subscription) {
    assert.equal(session.subscription.metadata.mix4_0, session.metadata.mix4_0);
    result.packing = mix4PackingDetails({ metadata: session.subscription.metadata });
    try {
      const preview = await stripe.invoices.createPreview({ subscription: session.subscription.id });
      result.renewalInvoicePreview = { amount_due: preview.amount_due, billing_reason: preview.billing_reason,
        subscription_details: preview.parent?.subscription_details || preview.subscription_details,
        lines: preview.lines.data.map(line => ({ description: line.description, quantity: line.quantity, amount: line.amount })) };
    } catch (error) { result.renewalPreviewError = error.message; }
    if (process.argv.includes('--cancel')) {
      const canceled = await stripe.subscriptions.cancel(session.subscription.id);
      assert.equal(canceled.status, 'canceled');
      result.cleanupStatus = canceled.status;
      result.cleanup = 'Test subscription canceled immediately; no future test renewals';
    }
  }
  await writeFile(`${dir}/evidence.json`, JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
}
