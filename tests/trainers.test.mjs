import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
process.env.SESSION_SECRET = 'test-secret';
const { registerTrainers, ensureTrainerTables } = await import('../server/trainers.mjs');
const { issueTrainerToken, readTrainerToken, cleanPage, publicPage, baseSlug, firstName, cleanRequest } = await import('../server/trainers-lib.mjs');
const { issueToken, verifyToken } = await import('../server/admin-auth.mjs');
const { cleanRedirect } = await import('../server/clean-urls.mjs');
// The live server uses Postgres; Node's built-in SQLite runs the same statements here when this Node has it.
const sqlite = await import('../scripts/sqlite-pool.mjs').catch(() => null);

const PHOTO = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==';
const PAGE = { name: 'Tess Morgan', headline: 'Lift well.', bio: 'I coach.', photo: PHOTO, code: 'tess15', consult: true, sections: ['program', 'consult', 'inperson', 'about'], inperson: { on: true, single: 80 }, picks: { sport: 'Before class.' },
  course: { title: 'Start Strong', blurb: 'Three a week.', price: 19, trial: 7, includes: ['Video'], modules: [{ title: 'Week 1', lessons: [{ t: 'One', m: 10, v: 'https://example.com/one' }, { t: 'Two', m: 12, v: 'https://example.com/two' }] }] } };
const day = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

test('trainer tokens expire, keep their purpose and never work as admin tokens', () => {
  const link = issueTrainerToken('abc', 'link', 1000);
  assert.deepEqual(readTrainerToken(link, ['link'], 2000), { id: 'abc', kind: 'link' });
  assert.equal(readTrainerToken(link, ['session'], 2000), null);
  assert.equal(readTrainerToken(link, ['link'], 1000 + 25 * 3600000), null);
  assert.equal(readTrainerToken(link.slice(0, -2) + 'xx', ['link'], 2000), null);
  assert.equal(verifyToken(issueTrainerToken('abc', 'session')), false);
  assert.equal(readTrainerToken(issueToken(), ['session', 'link']), null);
});
test('pages keep known fields only and hide paid videos and codes that are off', () => {
  const p = cleanPage({ ...PAGE, evil: 1, theme: 'x', picks: { sport: 'a', other: 'b' }, photo: 'data:image/svg+xml;base64,AAAA', course: { ...PAGE.course, price: 9999, modules: [{ title: 'W', lessons: [{ t: 'a', v: 'javascript:alert(1)' }, { t: 'b', v: 'https://example.com/b' }] }] } });
  assert.equal(p.evil, undefined); assert.equal(p.theme, 'black'); assert.deepEqual(Object.keys(p.picks), ['sport']); assert.equal(p.photo, ''); assert.equal(p.course.price, 99);
  assert.equal(p.course.modules[0].lessons[0].v, '');
  const pub = publicPage('tess', p);
  assert.equal(pub.code, ''); assert.equal(JSON.stringify(pub).includes('example.com/b'), false);
  assert.equal(cleanPage({ name: 'A' }, { photo: PHOTO }).photo, PHOTO);
  assert.doesNotThrow(() => cleanPage(null));
});
test('slugs, greeting names, request checks and /trainer/name links', () => {
  assert.equal(baseSlug('José Núñez'), 'jose-nunez'); assert.equal(baseSlug('Maya'), 'maya-1'); assert.equal(baseSlug('李'), 'trainer-1');
  assert.equal(firstName('http://evil.com/x'), 'httpevilcomx');
  assert.throws(() => cleanRequest({ kind: 'consult', name: 'A', email: 'nope' }));
  assert.throws(() => cleanRequest({ kind: 'call', name: 'A', email: 'a@b.co', day: '2020-01-01', time: '7:00 am' }));
  assert.equal(cleanRedirect('/trainer/tess-morgan'), '/trainer?t=tess-morgan');
  assert.equal(cleanRedirect('/trainer?t=tess-morgan'), null);
});

test('sign-up to live page to request, end to end', { skip: !sqlite && 'node:sqlite is not available' }, async t => {
  const pool = sqlite.sqlitePool(), mails = [], app = express();
  await ensureTrainerTables(pool); await ensureTrainerTables(pool);
  app.use(express.json({ limit: '800kb' }));
  registerTrainers(app, { pool, notify: async (kind, vars, opts) => { mails.push({ kind, vars, ...opts }); return 'sent'; } });
  const server = app.listen(0); await new Promise(r => server.once('listening', r)); t.after(() => server.close());
  const call = async (path, { method, body, cookie } = {}) => {
    const r = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method: method || (body ? 'POST' : 'GET'), headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body && JSON.stringify(body) });
    return { status: r.status, cookie: (r.headers.get('set-cookie') || '').split(';')[0], data: (r.headers.get('content-type') || '').includes('json') ? await r.json() : null, type: r.headers.get('content-type') };
  };
  const adminCookie = 'doco_admin=' + issueToken();

  const up = await call('/trainers/signup', { body: { email: 'Tess@Example.com', page: PAGE } });
  assert.equal(up.data.slug, 'tess-morgan'); assert.match(up.cookie, /^doco_trainer=/);
  const again = await call('/trainers/signup', { body: { email: 'tess@example.com', page: PAGE } });
  assert.equal(again.data.existing, true); assert.equal(again.cookie, '', 'an existing account is never opened by the form');
  const other = await call('/trainers/signup', { body: { email: 'other@example.com', page: PAGE } });
  assert.equal(other.data.slug, 'tess-morgan-2');

  assert.equal((await call('/trainers/me')).status, 401);
  assert.equal((await call('/trainers/me/submit', { body: {}, cookie: up.cookie })).status, 400, 'a photo is required');
  await call('/trainers/me', { method: 'PUT', body: { page: PAGE }, cookie: up.cookie });
  const { photo, ...noPhoto } = PAGE;
  await call('/trainers/me', { method: 'PUT', body: { page: noPhoto }, cookie: up.cookie });
  assert.equal((await call('/trainers/me/submit', { body: {}, cookie: up.cookie })).data.trainer.inReview, true);
  assert.equal((await call('/trainers/page/tess-morgan')).status, 404, 'nothing is public before approval');

  assert.equal((await call('/admin/trainers')).status, 401);
  assert.equal((await call('/admin/trainers', { cookie: up.cookie })).status, 401);
  const row = (await call('/admin/trainers', { cookie: adminCookie })).data.trainers.find(x => x.slug === 'tess-morgan');
  assert.equal(row.verified, false);
  const link = mails.find(m => m.kind === 'trainer_link' && m.to === 'tess@example.com').vars.link;
  assert.match((await call('/trainers/session', { body: { token: link.split('#signin=')[1] } })).cookie, /^doco_trainer=/);
  assert.equal((await call('/admin/trainers/page/tess-morgan', { cookie: adminCookie })).data.page.course.modules[0].lessons[1].v, 'https://example.com/two');
  const act = body => call('/admin/trainers/' + row.id, { body, cookie: adminCookie });
  assert.equal((await act({ action: 'approve', submittedAt: 'old' })).status, 409);
  const ok = await act({ action: 'approve', submittedAt: row.submittedAt });
  assert.equal(ok.data.trainer.status, 'live'); assert.equal(ok.data.trainer.verified, true);

  const pub = await call('/trainers/page/tess-morgan');
  assert.equal(pub.data.page.code, ''); assert.equal(JSON.stringify(pub.data).includes('example.com/two'), false); assert.equal(JSON.stringify(pub.data).includes('tess@example.com'), false);
  assert.equal((await call('/trainers/photo/tess-morgan')).type, 'image/jpeg');
  await act({ action: 'code', on: true });
  assert.equal((await call('/trainers/page/tess-morgan')).data.page.code, 'TESS15');
  assert.deepEqual((await call('/trainers')).data.trainers.map(x => x.slug), ['tess-morgan']);
  await call('/trainers/me', { method: 'PUT', body: { page: { ...noPhoto, headline: 'Unreviewed' } }, cookie: up.cookie });
  assert.equal((await call('/trainers/page/tess-morgan')).data.page.headline, 'Lift well.', 'edits wait for review');

  for (const body of [{ kind: 'call', slug: 'tess-morgan', day, time: '7:00 am' }, { kind: 'inperson', slug: 'tess-morgan', day, time: '6:00 am', option: 'monthly', where: 'Outdoors' }, { kind: 'join', slug: 'tess-morgan' }, { kind: 'consult', goals: ['sleep'], active: '1', trainer: true, day, time: '12:00 pm', note: 'http://spam.example' }]) {
    assert.equal((await call('/trainers/requests', { body: { ...body, name: 'Sam Lee', email: 'sam@example.com' } })).status, 200);
  }
  assert.equal((await call('/trainers/requests', { body: { kind: 'join', slug: 'tess-morgan-2', name: 'Sam', email: 'sam@example.com' } })).status, 404);
  assert.equal(JSON.stringify(mails.filter(m => m.kind === 'request_received')).includes('spam.example'), false);
  assert.equal(mails.filter(m => m.kind === 'trainer_request' && m.to === 'tess@example.com').length, 3);
  const mine = (await call('/trainers/me', { cookie: up.cookie })).data.requests;
  assert.equal(mine.length, 3, 'trainers never see DOCO consults');
  assert.equal((await call('/trainers/me/requests/' + mine[0].id, { body: { status: 'booked' }, cookie: other.cookie })).status, 404);
  assert.equal((await call('/trainers/me/requests/' + mine[0].id, { body: { status: 'booked' }, cookie: up.cookie })).status, 200);
  assert.equal((await call('/admin/trainers', { cookie: adminCookie })).data.requests.length, 4);
  await act({ action: 'pause' });
  assert.equal((await call('/trainers/page/tess-morgan')).status, 404);
});
