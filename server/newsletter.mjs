import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';

export const WELCOME_CODE = 'LETSGO10';

// Adds a site signup to the Klaviyo list that starts the welcome emails. Returns true on success.
export async function klaviyoSubscribe(email, source, env = process.env, fetchImpl = fetch) {
  if (!env.KLAVIYO_PRIVATE_KEY || !env.KLAVIYO_LIST_ID) return false;
  const res = await fetchImpl('https://a.klaviyo.com/api/profile-subscription-bulk-create-jobs', {
    method: 'POST',
    headers: { Authorization: 'Klaviyo-API-Key ' + env.KLAVIYO_PRIVATE_KEY, revision: '2026-10-15', 'Content-Type': 'application/vnd.api+json', Accept: 'application/vnd.api+json' },
    body: JSON.stringify({ data: { type: 'profile-subscription-bulk-create-job', attributes: { custom_source: 'docostrips.com ' + source + ' signup', profiles: { data: [{ type: 'profile', attributes: { email, subscriptions: { email: { marketing: { consent: 'SUBSCRIBED' } } } } }] } }, relationships: { list: { data: { type: 'list', id: env.KLAVIYO_LIST_ID } } } } }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) console.error('Klaviyo subscribe failed:', res.status);
  return res.ok;
}

// Both forms share the email uniqueness constraint, including concurrent requests.
export function registerNewsletter(app, { pool, notify, subscribe = async () => false }) {
  const limit = rateLimit({
    windowMs: 3600000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
  });
  const signup = source => async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    try {
      const inserted = await pool.query(
        'INSERT INTO public.email_signups(id,email,source,code) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id',
        [randomUUID(), email, source, WELCOME_CODE],
      );
      // Save first and await sending before responding (no background task lost
      // when an autoscaled instance stops). A mail failure never loses the signup.
      // Klaviyo first: when it succeeds, Klaviyo sends the welcome emails, so skip the site welcome email.
      let inKlaviyo = false;
      try { inKlaviyo = await subscribe(email, source); } catch (error) { console.error('Klaviyo subscribe failed:', error.code || error.name); }
      if (inserted.rowCount && !inKlaviyo && source !== 'footer') { // Footer: the browser-side Klaviyo signup sends the welcome emails
        try {
          const result = await notify('welcome', { code: WELCOME_CODE }, { to: email, ref: email });
          if (result !== 'sent') console.error('Welcome email not sent:', result);
        } catch (error) {
          console.error('Welcome email failed:', error.code || error.name);
        }
      }
      res.json({ ok: true, ...(source === 'popup' ? { code: WELCOME_CODE } : { message: 'Thank you! You’re on the list.' }) });
    } catch (error) {
      console.error('Newsletter signup failed:', error.code || error.name);
      res.status(503).json({ error: 'We couldn’t save your email. Please try again.' });
    }
  };
  app.post('/api/newsletter', limit, signup('footer'));
  app.post('/api/subscribe', limit, signup('popup'));
}
