// Local preview of the built site (dist/) for the Claude browser pane. No database, no Stripe, no email.
// Clean URLs work like the live site; /api/christmas uses the built-in deal list; other APIs answer "not available".
import express from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { cleanUrls } from '../server/clean-urls.mjs';
import { publicChristmas, DEFAULT_SETTINGS } from '../server/studio-lib.mjs';

const app = express(), dist = join(process.cwd(), 'dist'), port = Number(process.env.PORT) || 8790;
app.use(cleanUrls);
app.get('/api/christmas', (_req, res) => res.json(publicChristmas([], Date.now(), DEFAULT_SETTINGS.christmas.deals)));
app.get('/api/commerce', (_req, res) => res.json({ enabled: false }));
app.all('/api/*splat', (_req, res) => res.status(503).json({ error: 'Not available in local preview.' }));
app.use('/promo', express.static(join(process.cwd(), 'promo')));
app.use(express.static(dist, { extensions: ['html'] }));
app.use((req, res) => { const f = join(dist, '404.html'); res.status(404); existsSync(f) ? res.sendFile(f) : res.send('Not found'); });
app.listen(port, () => console.log('DOCO preview on http://localhost:' + port + ' (start at /trainer-preview)'));
