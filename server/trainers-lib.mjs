// Pure helpers for DOCO Trainers: signed links and sessions, page clean-up, public view, request checks. No I/O.
import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

export const TRAINER_COOKIE = 'doco_trainer';
export const OWNER_EMAIL = 'joyce@docostrips.com';
const DAY = 86400000;
export const TTL = { session: 30 * DAY, link: DAY, adminlink: 7 * DAY };
const THEMES = ['black', 'white', 'gray', 'orange'], LAYOUTS = ['bold', 'split', 'minimal'], SECTIONS = ['program', 'inperson', 'consult', 'about'];
const PICKS = ['sport', 'multi', 'calm', 'sleep'], LEVELS = ['Beginner', 'Intermediate', 'Advanced', 'All levels'];
const SPECIALTIES = ['Strength', 'Fat loss', 'Mobility', 'Running', 'HIIT', 'Beginners', 'Over 50', 'Pre and postnatal', 'Yoga', 'Sport performance'];
const RESERVED = ['maya', 'jordan', 'ray', 'me', 'admin', 'doco', 'trainer', 'page', 'photo'];
export const REQUEST_KINDS = { consult: 'Wellness consult', call: 'Trainer intro call', inperson: 'In-person training', join: 'Membership list' };
export const REQUEST_STATUSES = ['new', 'contacted', 'booked', 'done', 'declined'];

function sign(payload) {
  if (!process.env.SESSION_SECRET) throw new Error('SESSION_SECRET is required');
  // The prefix keeps trainer tokens and admin tokens from ever being interchangeable.
  return createHmac('sha256', process.env.SESSION_SECRET).update('trainer.' + payload).digest('base64url');
}
export function issueTrainerToken(id, kind, now = Date.now()) {
  const payload = Buffer.from(JSON.stringify({ id, kind, exp: now + TTL[kind] })).toString('base64url');
  return `${payload}.${sign(payload)}`;
}
/** Returns { id, kind } when the token is genuine, unexpired and one of the allowed kinds; otherwise null. */
export function readTrainerToken(token, kinds, now = Date.now()) {
  if (typeof token !== 'string' || token.length > 500) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const a = Buffer.from(sign(payload)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const d = JSON.parse(Buffer.from(payload, 'base64url').toString());
    return typeof d.id === 'string' && Number.isFinite(d.exp) && d.exp > now && kinds.includes(d.kind) ? { id: d.id, kind: d.kind } : null;
  } catch { return null; }
}
export function trainerCookie(token, { secure, clear } = {}) {
  // Lax, so opening the studio from an email link still finds the session.
  return `${TRAINER_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${clear ? 0 : TTL.session / 1000}${secure ? '; Secure' : ''}`;
}

const str = (v, max) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '').replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max).toWellFormed();
const int = (v, min, max, dflt) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt; };
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const arr = v => (Array.isArray(v) ? v : []);
const uniq = list => [...new Set(list)];
export const validEmail = v => /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/.test(v);
export const cleanEmail = v => str(v, 120).toLowerCase();
const httpsLink = v => { const s = str(v, 300); try { return new URL(s).protocol === 'https:' ? s : ''; } catch { return ''; } };
/** First name for greeting lines in emails: letters only, so a name field can never carry a link. */
export const firstName = v => str(v, 60).split(/\s+/)[0].replace(/[^\p{L}\p{M}'’-]/gu, '').slice(0, 30) || 'there';

const PHOTO = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
export const PHOTO_MAX = 600000;

/** Rebuilds a page draft from known fields only. An absent photo keeps the one already saved. */
export function cleanPage(input, current = {}) {
  const d = input && typeof input === 'object' ? input : {}, c = d.course && typeof d.course === 'object' ? d.course : {}, ip = d.inperson && typeof d.inperson === 'object' ? d.inperson : {};
  const photo = d.photo === undefined ? current.photo || '' : typeof d.photo === 'string' && d.photo.length <= PHOTO_MAX && PHOTO.test(d.photo) ? d.photo : '';
  const sections = uniq(arr(d.sections).filter(x => SECTIONS.includes(x))), order = uniq(arr(d.order).filter(x => SECTIONS.includes(x)));
  const modules = arr(c.modules).slice(0, 30).map(m => ({
    title: str(m?.title, 80),
    lessons: arr(m?.lessons).slice(0, 40).map(l => ({ t: str(l?.t, 100), m: int(l?.m, 1, 300, 10), v: httpsLink(l?.v) })),
  })).filter(m => m.lessons.length);
  return {
    name: str(d.name, 40), headline: str(d.headline, 90), city: str(d.city, 40), bio: str(d.bio, 900), instagram: str(d.instagram, 40),
    theme: pick(d.theme, THEMES, 'black'), layout: pick(d.layout, LAYOUTS, 'bold'), layoutPicked: d.layoutPicked === true, mono: d.mono === true, photo,
    specialties: uniq(arr(d.specialties).filter(x => SPECIALTIES.includes(x))).slice(0, 4),
    code: str(d.code, 40).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 14),
    consult: d.consult === true, sections: sections.length ? sections : ['program', 'about'], order: order.length ? order : undefined,
    inperson: { on: ip.on === true, area: str(ip.area, 120), single: int(ip.single, 20, 1000, 75), monthly: int(ip.monthly, 50, 4000, 260), length: pick(Number(ip.length), [30, 45, 60, 90], 60) },
    course: {
      title: str(c.title, 60), blurb: str(c.blurb, 280), level: pick(c.level, LEVELS, 'Beginner'), weeks: int(c.weeks, 1, 52, 4), price: int(c.price, 5, 99, 15), trial: pick(Number(c.trial), [0, 7, 14, 30], 0),
      includes: arr(c.includes).map(x => str(x, 90)).filter(Boolean).slice(0, 8), modules: modules.length ? modules : [{ title: 'Start here', lessons: [{ t: 'Welcome', m: 3, v: '' }] }],
    },
    picks: Object.fromEntries(PICKS.filter(k => d.picks && Object.hasOwn(Object(d.picks), k)).map(k => [k, str(d.picks[k], 90)])),
  };
}
/** What still has to be filled in before a page can be sent for review. */
export function missingForReview(p) {
  return [[p.name && p.headline, 'your name and headline'], [p.photo, 'a photo'], [p.bio, 'your bio'], [p.course.title && p.course.blurb, 'your program name and description'],
    [Object.keys(p.picks).length, 'at least one DOCO formula'], [p.code, 'your code']].filter(x => !x[0]).map(x => x[1]);
}
/** The page as visitors may see it: no private fields, no paid video links, no code that is not switched on yet. */
export function publicPage(slug, live, { codeActive, photoPath = '/api/trainers/photo/' } = {}) {
  const { photo, layoutPicked, order, course, ...rest } = live;
  let n = 0;
  return {
    ...rest, slug, code: codeActive ? live.code : '',
    photo: photo ? `${photoPath}${slug}?v=${createHash('sha256').update(photo).digest('hex').slice(0, 10)}` : '',
    course: { ...course, modules: course.modules.map(m => ({ title: m.title, lessons: m.lessons.map(l => (n++ === 0 && l.v ? { t: l.t, m: l.m, v: l.v } : { t: l.t, m: l.m })) })) },
  };
}
export function publicCard(slug, live) {
  const p = publicPage(slug, live);
  return { slug, name: p.name, city: p.city, headline: p.headline, theme: p.theme, photo: p.photo, specialties: p.specialties, consult: p.consult && p.sections.includes('consult'),
    inperson: p.inperson.on && p.sections.includes('inperson') ? { single: p.inperson.single } : null, price: p.course.price, trial: p.course.trial };
}
export function photoBytes(dataUrl) { return PHOTO.test(dataUrl || '') ? Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64') : null; }
export function baseSlug(name) {
  const s = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
  return !s ? 'trainer-1' : RESERVED.includes(s) ? s + '-1' : s;
}

const GOALS = { energy: 'Energy through the day', sleep: 'Sleep and wind-down', stress: 'Stress and focus', training: 'Training and recovery', basics: 'Everyday basics' };
const ACTIVE = ['Mostly sitting', '1 or 2 workouts a week', '3 or 4 workouts a week', '5 or more workouts a week'];
/** Checks one public request. Throws an Error with a message people can read. */
export function cleanRequest(b, now = Date.now()) {
  const kind = Object.hasOwn(REQUEST_KINDS, b?.kind) ? b.kind : null, name = str(b?.name, 60), email = cleanEmail(b?.email), details = {};
  if (!kind) throw new Error('Unknown request.');
  if (!name) throw new Error('Add your first name.');
  if (!validEmail(email)) throw new Error('Add an email that looks like you@example.com.');
  if (kind !== 'join') {
    const day = str(b.day, 10), at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? Date.parse(day + 'T12:00:00Z') : NaN;
    if (!(at > now - DAY && at < now + 45 * DAY)) throw new Error('Pick a day.');
    if (!/^\d{1,2}:\d{2} (am|pm)$/.test(b.time || '')) throw new Error('Pick a time.');
    details.day = day; details.time = b.time + (kind === 'inperson' ? ' local' : ' ET');
  }
  if (kind === 'consult') {
    details.goals = uniq(arr(b.goals).filter(g => Object.hasOwn(GOALS, g))).map(g => GOALS[g]).join(', ');
    details.active = ACTIVE[Number(b.active)] || ''; details.trainer = b.trainer === true ? 'Yes, match me' : 'No'; details.note = str(b.note, 400);
  }
  if (kind === 'inperson') { details.option = b.option === 'monthly' ? '4 sessions a month' : 'Single session'; details.where = str(b.where, 80); }
  return { kind, name, email, slug: kind === 'consult' ? null : str(b.slug, 60), details };
}
export function whenText(d) {
  return d.day ? new Date(d.day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }) + ' at ' + d.time : '';
}
const LABELS = { option: 'Option', where: 'Where', goals: 'Goals', active: 'Activity', trainer: 'Trainer match', note: 'Note' };
export function detailLines(d) {
  return [d.day && 'Time asked for: ' + whenText(d), ...Object.keys(LABELS).filter(k => d[k]).map(k => LABELS[k] + ': ' + d[k])].filter(Boolean).join('\n') || 'No extra details.';
}
