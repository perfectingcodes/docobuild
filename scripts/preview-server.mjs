// Local preview of the built site (dist/) for the Claude browser pane. No Stripe, no email, no real database.
// Trainer sign-up, studio, requests and admin review run for real on an in-memory database that empties on restart;
// emails (with their sign-in links) are printed here instead of sent.
// Clean URLs work like the live site; /api/christmas uses the built-in deal list; other APIs answer "not available".
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanUrls } from '../server/clean-urls.mjs';
import { randomBytes } from 'node:crypto';
import { passwordMatches, issueToken, cookieHeader, verifyToken, parseCookies, ADMIN_COOKIE } from '../server/admin-auth.mjs';
import { registerTrainers, ensureTrainerTables } from '../server/trainers.mjs';
import { renderEmail, DEFAULT_TEMPLATES } from '../server/studio-lib.mjs';
import { sqlitePool } from './sqlite-pool.mjs';
import { publicChristmas, DEFAULT_SETTINGS } from '../server/studio-lib.mjs';

const app = express(), dist = join(process.cwd(), 'dist'), port = Number(process.env.PORT) || 8790;
process.env.SESSION_SECRET ||= randomBytes(32).toString('hex');
const pool = sqlitePool();
await ensureTrainerTables(pool);
app.use(express.json({ limit: '800kb' }));
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
app.use(cleanUrls);
app.post('/api/admin/login', (req, res) => { if (!passwordMatches(req.body?.password)) return res.status(401).json({ error: 'Wrong password.' }); res.set('Set-Cookie', cookieHeader(issueToken())).json({ ok: true }); });
app.get('/api/admin/session', (req, res) => { const ok = verifyToken(parseCookies(req.headers.cookie)[ADMIN_COOKIE]); res.status(ok ? 200 : 401).json({ ok, testMode: true }); });
registerTrainers(app, { pool, site: 'http://localhost:' + port, notify: async (kind, vars, { to }) => { const m = renderEmail(DEFAULT_TEMPLATES[kind], vars); console.log(`\n[email to ${to}] ${m.subject}\n${m.text}`); return 'sent'; } });
app.get('/api/christmas', (_req, res) => res.json(publicChristmas([], Date.now(), DEFAULT_SETTINGS.christmas.deals)));
app.get('/api/commerce', (_req, res) => res.json({ enabled: false }));
app.all('/api/*splat', (_req, res) => res.status(503).json({ error: 'Not available in local preview.' }));
app.use('/promo', express.static(join(process.cwd(), 'promo')));
app.use(express.static(dist, { extensions: ['html'] }));
app.use((req, res) => { const f = join(dist, '404.html'); res.status(404); existsSync(f) ? res.sendFile(f) : res.send('Not found'); });
app.listen(port, () => console.log('DOCO preview on http://localhost:' + port + ' (start at /trainer-preview)'));
