import { randomUUID } from 'node:crypto';
import { rateLimit } from 'express-rate-limit';

// Capture only: deliberately separate from the existing welcome-code automation.
export function registerNewsletter(app, { pool }) {
  app.post('/api/newsletter', rateLimit({
    windowMs: 3600000, limit: 12, standardHeaders: 'draft-8', legacyHeaders: false,
  }), async (req, res) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    try {
      await pool.query(
        'INSERT INTO public.email_signups(id,email,source,code) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING',
        [randomUUID(), email, 'footer', null],
      );
      res.json({ ok: true, message: 'Thank you! You’re on the list.' });
    } catch (error) {
      console.error('Newsletter signup failed:', error.code || error.name);
      res.status(503).json({ error: 'We couldn’t save your email. Please try again.' });
    }
  });
}
