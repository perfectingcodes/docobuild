import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';

export const WELCOME_CODE = 'LETSGO10';

// Both forms share the email uniqueness constraint, including concurrent requests.
export function registerNewsletter(app, { pool, notify }) {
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
      if (inserted.rowCount) {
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
