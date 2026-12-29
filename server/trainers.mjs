import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { ADMIN_COOKIE, parseCookies, verifyToken } from './admin-auth.mjs';
import { TRAINER_COOKIE, OWNER_EMAIL, REQUEST_KINDS, REQUEST_STATUSES, issueTrainerToken, readTrainerToken, trainerCookie, validEmail, cleanEmail, firstName,
  cleanPage, missingForReview, publicPage, publicCard, photoBytes, baseSlug, cleanRequest, whenText, detailLines } from './trainers-lib.mjs';

// Plain column types and explicit timestamps keep these statements identical in Postgres (live) and SQLite (tests, local preview).
export async function ensureTrainerTables(pool) {
  await pool.query(`CREATE TABLE IF NOT EXISTS public.trainers (
    id text PRIMARY KEY, slug text NOT NULL UNIQUE, email text NOT NULL UNIQUE, name text NOT NULL, cert text,
    status text NOT NULL, verified integer NOT NULL, code_active integer NOT NULL, note text,
    draft jsonb NOT NULL, pending jsonb, live jsonb, created_at text NOT NULL, updated_at text NOT NULL, submitted_at text, live_at text)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS public.trainer_requests (
    id text PRIMARY KEY, created_at text NOT NULL, kind text NOT NULL, trainer_id text, name text NOT NULL, email text NOT NULL,
    details jsonb NOT NULL, status text NOT NULL)`);
}
const json = v => (typeof v === 'string' ? JSON.parse(v) : v);
const stamp = () => new Date().toISOString();

export function registerTrainers(app, { pool, notify, site = 'https://docostrips.com' }) {
  const secure = process.env.NODE_ENV === 'production';
  const send = async (kind, vars, opts) => { try { return typeof notify === 'function' ? await notify(kind, vars, opts) : 'not-connected'; } catch { return 'failed'; } };
  const limit = (n, ms) => rateLimit({ windowMs: ms, limit: n, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many tries. Please wait a bit and try again.' } });
  const q = async (sql, args = []) => (await pool.query(sql, args)).rows;
  const row = r => r && { ...r, draft: json(r.draft), pending: r.pending ? json(r.pending) : null, live: r.live ? json(r.live) : null };
  const route = fn => async (req, res) => {
    try { await fn(req, res); } catch (error) {
      console.error('Trainer request failed:', error.code || error.name);
      if (!res.headersSent) res.status(503).json({ error: `Something went wrong on our side. Try again, or email ${OWNER_EMAIL}.` });
    }
  };
  const admin = fn => route(async (req, res) => {
    if (!verifyToken(parseCookies(req.headers.cookie)[ADMIN_COOKIE])) return res.status(401).json({ error: 'Sign in required.' });
    return fn(req, res);
  });
  const signedIn = fn => route(async (req, res) => {
    const t = readTrainerToken(parseCookies(req.headers.cookie)[TRAINER_COOKIE], ['session']);
    const me = t && row((await q('SELECT * FROM public.trainers WHERE id=$1', [t.id]))[0]);
    if (!me) return res.status(401).json({ error: 'Sign in to open your studio.' });
    return fn(req, res, me);
  });
  const startSession = (res, id) => res.set('Set-Cookie', trainerCookie(issueTrainerToken(id, 'session'), { secure }));
  // The token sits after the # so it never reaches server logs or link scanners.
  const linkFor = (id, kind) => `${site}/trainer-studio#signin=${issueTrainerToken(id, kind)}`;
  const emailLink = t => send('trainer_link', { name: firstName(t.name), link: linkFor(t.id, 'link') }, { to: t.email });
  const requestOut = r => ({ id: r.id, ts: r.created_at, kind: r.kind, label: REQUEST_KINDS[r.kind], name: r.name, email: r.email, when: whenText(json(r.details)), details: detailLines(json(r.details)), status: r.status });
  const mine = t => ({ slug: t.slug, email: t.email, status: t.status, inReview: !!t.pending, submittedAt: t.submitted_at, note: t.note || '', codeActive: !!t.code_active, live: t.status === 'live' && !!t.live });

  /* ---- sign-up and sign-in (no passwords) ---- */
  app.post('/api/trainers/signup', limit(8, 3600000), route(async (req, res) => {
    const email = cleanEmail(req.body?.email), page = cleanPage(req.body?.page), cert = String(req.body?.cert ?? '').slice(0, 40), now = stamp();
    page.photo = '';
    if (page.name.length < 2 || !validEmail(email)) return res.status(400).json({ error: 'Please add your name and a valid email.' });
    const base = baseSlug(page.name);
    for (let i = 0; i < 8; i++) {
      const id = randomUUID(), slug = i === 0 ? base : i < 5 ? `${base}-${i + 1}` : `${base}-${id.slice(0, 6)}`;
      const made = (await q(`INSERT INTO public.trainers(id,slug,email,name,cert,status,verified,code_active,draft,created_at,updated_at)
        VALUES($1,$2,$3,$4,$5,'draft',0,0,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id`, [id, slug, email, page.name, cert, JSON.stringify(page), now, now]))[0];
      if (made) {
        startSession(res, id);
        const emailed = await emailLink({ id, name: page.name, email });
        send('trainer_owner', { subject: 'New trainer sign-up', summary: `${page.name} (${email}) signed up as a DOCO Trainer.\nCity: ${page.city || 'not given'}\nCertification: ${cert || 'not given'}` }, { to: OWNER_EMAIL, ref: id });
        return res.json({ ok: true, slug, emailed: emailed === 'sent' });
      }
      const old = (await q('SELECT id,name,email FROM public.trainers WHERE email=$1', [email]))[0];
      // Never open an existing account from the sign-up form; the owner of the inbox gets a link instead.
      if (old) { await emailLink(old); return res.json({ ok: true, existing: true }); }
    }
    res.status(503).json({ error: 'We could not create your page. Please try again.' });
  }));
  app.post('/api/trainers/link', limit(8, 3600000), route(async (req, res) => {
    const email = cleanEmail(req.body?.email);
    if (!validEmail(email)) return res.status(400).json({ error: 'Add an email that looks like you@example.com.' });
    const t = (await q('SELECT id,name,email FROM public.trainers WHERE email=$1', [email]))[0];
    if (t) emailLink(t);
    res.json({ ok: true });
  }));
  app.post('/api/trainers/session', limit(30, 900000), route(async (req, res) => {
    const t = readTrainerToken(req.body?.token, ['link', 'adminlink']);
    const found = t && (await q('SELECT id FROM public.trainers WHERE id=$1', [t.id]))[0];
    if (!found) return res.status(401).json({ error: 'That sign-in link has expired. Enter your email for a new one.' });
    // Only a link that arrived by email proves the inbox is theirs.
    if (t.kind === 'link') await q('UPDATE public.trainers SET verified=1 WHERE id=$1', [t.id]);
    startSession(res, t.id); res.json({ ok: true });
  }));
  app.post('/api/trainers/logout', (_req, res) => { res.set('Set-Cookie', trainerCookie('', { secure, clear: true })); res.json({ ok: true }); });

  /* ---- the trainer's own studio ---- */
  app.get('/api/trainers/me', signedIn(async (_req, res, me) => {
    const requests = await q('SELECT * FROM public.trainer_requests WHERE trainer_id=$1 ORDER BY created_at DESC LIMIT 200', [me.id]);
    res.json({ trainer: mine(me), page: me.draft, requests: requests.map(requestOut) });
  }));
  app.put('/api/trainers/me', signedIn(async (req, res, me) => {
    const page = cleanPage(req.body?.page, me.draft);
    await q('UPDATE public.trainers SET draft=$1, name=$2, updated_at=$3 WHERE id=$4', [JSON.stringify(page), page.name || me.name, stamp(), me.id]);
    res.json({ ok: true });
  }));
  app.post('/api/trainers/me/submit', signedIn(async (_req, res, me) => {
    const missing = missingForReview(me.draft);
    if (missing.length) return res.status(400).json({ error: 'Still needed: ' + missing.join(', ') + '.' });
    const at = stamp();
    const t = row((await q('UPDATE public.trainers SET pending=draft, submitted_at=$1, note=NULL WHERE id=$2 RETURNING *', [at, me.id]))[0]);
    send('trainer_owner', { subject: 'Trainer page to review', summary: `${t.name} (${t.email}) sent a page for review.\nOpen Admin, People, Trainers to read and approve it: ${site}/admin` }, { to: OWNER_EMAIL, ref: `${me.id}:${at}` });
    res.json({ trainer: mine(t) });
  }));
  app.post('/api/trainers/me/requests/:id', signedIn(async (req, res, me) => {
    if (!REQUEST_STATUSES.includes(req.body?.status)) return res.status(400).json({ error: 'Invalid update.' });
    const r = await q('UPDATE public.trainer_requests SET status=$1 WHERE id=$2 AND trainer_id=$3 RETURNING id', [req.body.status, req.params.id, me.id]);
    res.status(r.length ? 200 : 404).json(r.length ? { ok: true } : { error: 'Request not found.' });
  }));

  /* ---- public pages ---- */
  const liveBySlug = async slug => row((await q("SELECT * FROM public.trainers WHERE slug=$1 AND status='live' AND live IS NOT NULL", [String(slug)]))[0]);
  app.get('/api/trainers', route(async (_req, res) => {
    const rows = await q("SELECT slug,live FROM public.trainers WHERE status='live' AND live IS NOT NULL ORDER BY live_at DESC LIMIT 300");
    res.json({ trainers: rows.map(r => publicCard(r.slug, json(r.live))) });
  }));
  app.get('/api/trainers/page/:slug', route(async (req, res) => {
    const t = await liveBySlug(req.params.slug);
    if (!t) return res.status(404).json({ error: 'This trainer page is not available.' });
    res.json({ page: publicPage(t.slug, t.live, { codeActive: !!t.code_active }) });
  }));
  const sendPhoto = (res, dataUrl, cache) => {
    const bytes = photoBytes(dataUrl);
    if (!bytes) return res.status(404).json({ error: 'Not found' });
    res.set({ 'Content-Type': 'image/jpeg', 'Cache-Control': cache, 'X-Content-Type-Options': 'nosniff' }); res.send(bytes);
  };
  app.get('/api/trainers/photo/:slug', route(async (req, res) => sendPhoto(res, (await liveBySlug(req.params.slug))?.live.photo, 'public, max-age=86400')));

  app.post('/api/trainers/requests', limit(12, 3600000), route(async (req, res) => {
    let r; try { r = cleanRequest(req.body); } catch (error) { return res.status(400).json({ error: error.message }); }
    const t = r.slug === null ? null : await liveBySlug(r.slug);
    if (r.slug !== null && !t) return res.status(404).json({ error: 'This trainer page is not available.' });
    if (t && ((r.kind === 'call' && !t.live.consult) || (r.kind === 'inperson' && !t.live.inperson.on))) return res.status(400).json({ error: 'This trainer is not taking those requests right now.' });
    const id = randomUUID(), first = firstName(r.name), label = REQUEST_KINDS[r.kind];
    await q("INSERT INTO public.trainer_requests(id,created_at,kind,trainer_id,name,email,details,status) VALUES($1,$2,$3,$4,$5,$6,$7,'new')",
      [id, stamp(), r.kind, t?.id || null, r.name, r.email, JSON.stringify(r.details)]);
    res.json({ ok: true, when: whenText(r.details) });
    const who = t ? firstName(t.live.name) : 'A DOCO wellness specialist';
    const summary = `${label}${t ? ' with ' + t.live.name : ''}\nFrom: ${r.name} (${r.email})\n${detailLines(r.details)}`;
    // The confirmation goes to an address we have not verified, so it carries no free text from the form.
    send('request_received', { name: first, request: label + (r.details.day ? ', ' + whenText(r.details) : ''), next: r.kind === 'join' ? `We will email you when ${who}'s membership opens. Nothing has been charged.` : `${who} will confirm the time by email. Nothing has been charged.` }, { to: r.email, ref: id });
    send('trainer_owner', { subject: 'New request: ' + label, summary }, { to: OWNER_EMAIL, ref: id });
    if (t) send('trainer_request', { name: who, summary, link: site + '/trainer-studio#dashboard' }, { to: t.email, ref: id });
  }));

  /* ---- DOCO admin ---- */
  const adminOut = t => ({ id: t.id, slug: t.slug, name: t.name, email: t.email, cert: t.cert || '', city: t.draft.city, code: (t.live || t.pending || t.draft).code, status: t.status, inReview: !!t.pending, submittedAt: t.submitted_at,
    createdAt: t.created_at, verified: !!t.verified, codeActive: !!t.code_active, hasLive: !!t.live, note: t.note || '', price: (t.pending || t.draft).course.price });
  app.get('/api/admin/trainers', admin(async (_req, res) => {
    const names = new Map(), trainers = (await q('SELECT * FROM public.trainers ORDER BY created_at DESC LIMIT 500')).map(row);
    trainers.forEach(t => names.set(t.id, t.name));
    const requests = await q('SELECT * FROM public.trainer_requests ORDER BY created_at DESC LIMIT 500');
    res.json({ trainers: trainers.map(adminOut), requests: requests.map(r => ({ ...requestOut(r), trainer: names.get(r.trainer_id) || '' })), statuses: REQUEST_STATUSES });
  }));
  // What a trainer sent for review (or their current draft), for the admin only.
  const reviewCopy = async slug => { const t = row((await q('SELECT * FROM public.trainers WHERE slug=$1', [slug]))[0]); return t && { t, page: t.pending || t.draft }; };
  app.get('/api/admin/trainers/page/:slug', admin(async (req, res) => {
    const r = await reviewCopy(req.params.slug);
    if (!r) return res.status(404).json({ error: 'Not found' });
    const page = publicPage(r.t.slug, r.page, { codeActive: true, photoPath: '/api/admin/trainers/photo/' });
    page.course.modules = r.page.course.modules; // the reviewer needs every video link
    res.json({ page });
  }));
  app.get('/api/admin/trainers/photo/:slug', admin(async (req, res) => sendPhoto(res, (await reviewCopy(req.params.slug))?.page.photo, 'no-store')));
  app.post('/api/admin/trainers/:id/link', admin(async (req, res) => {
    const t = (await q('SELECT id FROM public.trainers WHERE id=$1', [req.params.id]))[0];
    if (!t) return res.status(404).json({ error: 'Not found' });
    res.json({ link: linkFor(t.id, 'adminlink') });
  }));
  app.post('/api/admin/trainers/:id', admin(async (req, res) => {
    const id = req.params.id, action = req.body?.action, t = row((await q('SELECT * FROM public.trainers WHERE id=$1', [id]))[0]);
    if (!t) return res.status(404).json({ error: 'Not found' });
    let out;
    if (action === 'approve') {
      if (!t.pending) return res.status(409).json({ error: 'There is nothing waiting for review.' });
      // A new code has to be set up in Stripe again before it shows on the page.
      const keep = t.live && t.live.code === t.pending.code ? t.code_active : 0;
      out = await q("UPDATE public.trainers SET live=pending, pending=NULL, status='live', note=NULL, code_active=$1, live_at=$2 WHERE id=$3 AND pending IS NOT NULL AND submitted_at=$4 RETURNING *", [keep, stamp(), id, String(req.body.submittedAt || '')]);
      if (!out.length) return res.status(409).json({ error: 'This page was sent again after you opened it. Refresh and review the newest version.' });
      send('trainer_live', { name: firstName(t.name), link: `${site}/trainer/${t.slug}` }, { to: t.email, ref: `${id}:${t.submitted_at}` });
    } else if (action === 'changes') {
      const note = String(req.body.note || '').trim().slice(0, 600);
      if (!note) return res.status(400).json({ error: 'Write what needs to change.' });
      out = await q('UPDATE public.trainers SET pending=NULL, note=$1 WHERE id=$2 RETURNING *', [note, id]);
      send('trainer_changes', { name: firstName(t.name), note, link: site + '/trainer-studio#share' }, { to: t.email });
    } else if (action === 'pause') out = await q("UPDATE public.trainers SET status='paused' WHERE id=$1 RETURNING *", [id]);
    else if (action === 'resume' && t.live) out = await q("UPDATE public.trainers SET status='live' WHERE id=$1 RETURNING *", [id]);
    else if (action === 'code' && t.live) {
      const on = req.body.on === true ? 1 : 0;
      if (on && (await q('SELECT live FROM public.trainers WHERE code_active=1 AND id<>$1', [id])).some(r => json(r.live)?.code === t.live.code)) return res.status(409).json({ error: `${t.live.code} is already in use by another trainer.` });
      out = await q('UPDATE public.trainers SET code_active=$1 WHERE id=$2 RETURNING *', [on, id]);
    } else return res.status(400).json({ error: 'Invalid update.' });
    res.json({ trainer: adminOut(row(out[0])) });
  }));
  app.post('/api/admin/trainer-requests/:id', admin(async (req, res) => {
    if (!REQUEST_STATUSES.includes(req.body?.status)) return res.status(400).json({ error: 'Invalid update.' });
    const r = await q('UPDATE public.trainer_requests SET status=$1 WHERE id=$2 RETURNING id', [req.body.status, req.params.id]);
    res.status(r.length ? 200 : 404).json(r.length ? { ok: true } : { error: 'Not found' });
  }));
}
