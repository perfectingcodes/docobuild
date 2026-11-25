// Preview has no Stripe webhook endpoint. Replay the real API-retrieved paid
// sandbox event through the unchanged order handler; never forge a webhook.
import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { stripe, pool } from '../server/stripe.mjs';
import { initializeMailer, resendSend } from '../server/mailer.mjs';
import { createStudio } from '../server/studio.mjs';
const dir = 'generated-artifacts/mix4-subscription';
const { id } = JSON.parse(await readFile(`${dir}/session.json`, 'utf8'));
const session = await stripe.checkout.sessions.retrieve(id);
assert.equal(session.livemode, false);
assert.equal(session.payment_status, 'paid');
assert.equal(session.mode, 'subscription');
assert.equal(session.customer_details.email, 'joyce@docostrips.com');
const events = await stripe.events.list({ type: 'checkout.session.completed', limit: 100 });
const event = events.data.find(item => item.data.object.id === id);
assert.ok(event, 'An authentic completed Stripe event is required');
const accepted = [];
assert.equal(await initializeMailer(), true);
const studio = createStudio({ pool, stripe, sendEmail: async mail => {
  assert.equal(mail.to, 'joyce@docostrips.com');
  assert.match(mail.from, /joyce@docostrips\.com/);
  assert.match(mail.text, /2x Sleep, 2x Sports Energy/);
  assert.match(mail.text, /Mix & Match 4 \(monthly\)/);
  const providerId = await resendSend(mail);
  accepted.push({ providerId, from: mail.from, subject: mail.subject,
    packing: '1 × Mix & Match 4 (monthly) — per pack: 2x Sleep, 2x Sports Energy' });
  return providerId;
} });
try {
  await studio.onStripeEvent(event);
  const result = await pool.query('SELECT kind,status,provider_id,error FROM public.email_log WHERE ref=$1 ORDER BY ts', [id]);
  assert.equal(result.rows.filter(row => row.status === 'sent').length, 2, JSON.stringify(result.rows));
  const evidence = { eventId: event.id, session: id, method: 'Real sandbox Stripe event replayed through server order handler; preview has no webhook endpoint',
    emails: result.rows, accepted };
  await writeFile(`${dir}/email-evidence.json`, JSON.stringify(evidence, null, 2));
  console.log(JSON.stringify(evidence, null, 2));
} finally { await pool.end(); }
