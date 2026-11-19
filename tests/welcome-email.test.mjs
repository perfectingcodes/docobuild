import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudio } from '../server/studio.mjs';

test('welcome uses the approved sender, subject, offer, unsubscribe and provider deduplication', async () => {
  const mails = [], logs = [];
  const pool = { query: async (sql, params) => {
    if (sql.includes('SELECT value')) return { rows: [{ value: { email: { fromEmail: 'other@example.com' } } }] };
    if (sql.includes('FROM public.email_templates')) return { rows: [
      { kind: 'welcome', enabled: false, subject: '[Test] Old subject', body: 'Old code' },
    ] };
    if (sql.startsWith('SELECT 1')) return { rows: logs.filter(x => x[1] === params[0] && x[5] === params[1] && x[4] === 'sent') };
    if (sql.startsWith('INSERT INTO public.email_log')) { logs.push(params); return { rows: [] }; }
    throw new Error('Unexpected query');
  } };
  const studio = createStudio({ pool, stripe: {}, mailConnected: () => true,
    sendEmail: async mail => { mails.push(mail); return 'resend-id'; } });
  const options = { to: 'signup@example.com', ref: 'signup@example.com' };
  assert.equal(await studio.notify('welcome', { code: 'OLD' }, options), 'sent');
  assert.equal(await studio.notify('welcome', { code: 'OLD' }, options), 'duplicate');
  assert.equal(mails.length, 1);
  assert.equal(mails[0].from, 'DOCO <joyce@docostrips.com>');
  assert.equal(mails[0].replyTo, 'joyce@docostrips.com');
  assert.equal(mails[0].subject, 'Your 10% off code is inside');
  assert.match(mails[0].text, /LETSGO10/);
  assert.match(mails[0].text, /To unsubscribe, reply to this email/);
  assert.match(mails[0].html, /LETSGO10/);
  assert.match(mails[0].html, /unsubscribe/);
  assert.match(mails[0].idempotencyKey, /^doco-welcome-[a-f0-9]{64}$/);
});
