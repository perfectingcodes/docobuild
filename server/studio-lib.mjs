// Pure helpers for the admin "studio" (design links, social schedule, email automations). No I/O here.
const SITE = 'https://docostrips.com';

export const PLATFORMS = ['Instagram', 'TikTok', 'YouTube', 'Facebook', 'X', 'Pinterest', 'Email', 'Other'];
export const POST_STATUSES = ['idea', 'planned', 'scheduled', 'posted', 'skipped'];

export const EMAIL_KINDS = {
  owner_order: { name: 'New paid order — owner notification', trigger: 'Sent to joyce@docostrips.com when a DOCO checkout is paid.', vars: ['customer_name', 'customer_email', 'reference', 'items', 'total', 'ship_to', 'mode'] },
  order_confirmation: { name: 'Order confirmation', trigger: 'Sent the moment a Stripe checkout is paid.', vars: ['name', 'reference', 'items', 'total', 'ship_to', 'mode'] },
  welcome: { name: 'Welcome offer', trigger: 'Sent when someone enters their email in the welcome popup.', vars: ['code'] },
  creator_received: { name: 'Creator application received', trigger: 'Sent when a creator submits the application form.', vars: ['name'] },
  creator_approved: { name: 'Creator approved', trigger: 'Sent when you mark a creator application as approved.', vars: ['name', 'handle'] },
  renewal_reminder: { name: 'Subscription renewal reminder', trigger: 'Sent a few days before a subscription renews (checked every few hours).', vars: ['name', 'items', 'renews_on', 'amount'] },
  trainer_link: { name: 'Trainer sign-in link', trigger: 'Sent when a trainer signs up or asks to sign in. Turning this off locks trainers out.', vars: ['name', 'link'] },
  trainer_live: { name: 'Trainer page approved', trigger: 'Sent when you approve a trainer page.', vars: ['name', 'link'] },
  trainer_changes: { name: 'Trainer page needs changes', trigger: 'Sent when you send a trainer page back with a note.', vars: ['name', 'note', 'link'] },
  trainer_request: { name: 'New request for a trainer', trigger: 'Sent to a trainer when someone asks for a call, a session or their membership.', vars: ['name', 'summary', 'link'] },
  trainer_owner: { name: 'Trainer program — owner notification', trigger: 'Sent to joyce@docostrips.com for sign-ups, pages to review, consults and requests.', vars: ['subject', 'summary'] },
  request_received: { name: 'Consult or trainer request received', trigger: 'Sent to the person who asked for a consult, call, session or membership.', vars: ['name', 'request', 'next'] },
  reorder: { name: 'Time to restock', trigger: 'Sent to one-time buyers about three weeks after their order.', vars: ['name', 'items', 'reference'] },
};

export const DEFAULT_TEMPLATES = {
  owner_order: { enabled: true, subject: 'New paid DOCO order — #{{reference}}',
    body: 'A new DOCO order has been paid.\n\n**Order #{{reference}}**\nPurchase type: {{mode}}\nCustomer: {{customer_name}}\nCustomer email: {{customer_email}}\n\n{{items}}\n\n**Order total: {{total}}**\n\nShipping to:\n{{ship_to}}\n\nReview the order in your DOCO admin or Stripe before fulfillment.' },
  order_confirmation: { enabled: true, subject: 'Your DOCO order is in — #{{reference}}',
    body: 'Hi {{name}},\n\nThanks for doing more with us. Your order is confirmed and we are getting it ready.\n\n**Order #{{reference}}**\n{{items}}\nTotal: {{total}}\n\nShipping to:\n{{ship_to}}\n\nYou will get another note when it ships. Questions? Just reply to this email.\n\nDo more. Be more.\nThe DOCO team' },
  welcome: { enabled: true, subject: 'Your 10% off code is inside',
    body: 'Welcome to DOCO.\n\nHere is your code for 10% off your first order:\n\n**{{code}}**\n\nEnter it at checkout. Four clean formulas, dissolves on your tongue in seconds, no water needed.\n\nShop the formulas: ' + SITE + '/shop\n\nDo more. Be more.\n\nTo unsubscribe, reply to this email with “unsubscribe”.' },
  creator_received: { enabled: true, subject: 'We got your DOCO creator application',
    body: 'Hi {{name}},\n\nThanks for applying to partner with DOCO. We read every application and reply within a few days.\n\nIn the meantime, find your formula: ' + SITE + '/\n\nTalk soon,\nThe DOCO team' },
  creator_approved: { enabled: true, subject: 'You are in — welcome to the DOCO creator program',
    body: 'Hi {{name}},\n\nGood news: you are approved. We will follow up shortly with your personal code, tracked link and your first box.\n\nQuestions in the meantime? Reply to this email.\n\nDo more. Be more.\nThe DOCO team' },
  renewal_reminder: { enabled: true, subject: 'Your DOCO strips renew on {{renews_on}}',
    body: 'Hi {{name}},\n\nA quick heads-up: your subscription renews on {{renews_on}} for {{amount}}.\n\n{{items}}\n\nWant to change or pause it? Reply to this email and we will sort it out.\n\nDo more. Be more.\nThe DOCO team' },
  trainer_link: { enabled: true, subject: 'Your DOCO Trainer studio link',
    body: 'Hi {{name}},\n\nOpen your trainer studio with this link:\n{{link}}\n\nIt works for 24 hours. If you did not ask for this, you can ignore this email.\n\nThe DOCO team' },
  trainer_live: { enabled: true, subject: 'Your DOCO Trainer page is live',
    body: 'Hi {{name}},\n\nYour page is approved and live:\n{{link}}\n\nShare it with your clients. Requests for calls and sessions show up in your studio and by email.\n\nWhen you post about DOCO, say that you may earn a commission.\n\nThe DOCO team' },
  trainer_changes: { enabled: true, subject: 'A few changes before your page goes live',
    body: 'Hi {{name}},\n\nWe read your page. Please change this and send it again:\n\n{{note}}\n\nOpen your studio: {{link}}\n\nThe DOCO team' },
  trainer_request: { enabled: true, subject: 'New request from your DOCO Trainer page',
    body: 'Hi {{name}},\n\nYou have a new request:\n\n{{summary}}\n\nReply to them directly within one business day, then update it in your studio: {{link}}\n\nThe DOCO team' },
  trainer_owner: { enabled: true, subject: 'DOCO Trainers: {{subject}}',
    body: '{{summary}}\n\nSee everything under People in your DOCO admin.' },
  request_received: { enabled: true, subject: 'We got your request',
    body: 'Hi {{name}},\n\nWe got your request: {{request}}\n\n{{next}}\n\nQuestions? Reply to this email.\n\nThe DOCO team' },
  reorder: { enabled: true, subject: 'Running low? Restock your DOCO strips',
    body: 'Hi {{name}},\n\nIt has been about three weeks since your order #{{reference}}, so your box is probably getting light.\n\n{{items}}\n\nRestock here: ' + SITE + '/shop\nOr subscribe and save 15% every month.\n\nDo more. Be more.\nThe DOCO team\n\nReply to this email if you would rather not get restock reminders.' },
};


/* ---- 12 Days of DOCO Deals: dates, schedule and the owner-entered deals ---- */
export const CHRISTMAS = { start: '2026-12-14', days: 12, openHourUTC: 14 }; // doors open 9am ET
export function christmasSchedule(now = Date.now()) {
  const [y, m, d] = CHRISTMAS.start.split('-').map(Number);
  const first = Date.UTC(y, m - 1, d, CHRISTMAS.openHourUTC);
  return Array.from({ length: CHRISTMAS.days }, (_, i) => {
    const opensAt = first + i * 86400000, closesAt = opensAt + 86400000;
    const date = new Date(Date.UTC(y, m - 1, d + i));
    return { day: i + 1, date: date.toISOString().slice(0, 10), opensAt, closesAt, state: now >= closesAt ? 'past' : now >= opensAt ? 'today' : 'locked' };
  });
}
export function validateChristmasDeals(input) {
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const list = Array.isArray(input) ? input : [];
  return Array.from({ length: CHRISTMAS.days }, (_, i) => {
    const d = list[i] || {};
    const link = str(d.link, 300);
    if (link && !/^(https:\/\/|\/|#)/.test(link)) throw new Error('Deal links must start with https://, / or #');
    const image = str(d.image, 200); if (image && !/^\/assets\/[\w\-\/.]+\.(webp|jpg|png)$/i.test(image)) throw new Error('Deal images must be a site path under /assets/');
    return { title: str(d.title, 120), text: str(d.text, 280), link, cta: str(d.cta, 40), image };
  });
}
export function publicChristmas(deals, now = Date.now(), fallback = []) {
  const sched = christmasSchedule(now);
  return { start: CHRISTMAS.start, days: CHRISTMAS.days, now, days_: undefined,
    doors: sched.map((x, i) => { const fb = fallback[i], pick = fb && fb.pinned ? fb : deals && deals[i] && deals[i].title ? deals[i] : fb, deal = pick && { ...pick, pinned: undefined }; const open = x.state !== 'locked';
      return { day: x.day, date: x.date, opensAt: x.opensAt, closesAt: x.closesAt, state: x.state, deal: open && deal && deal.title ? deal : null, hasDeal: open ? !!(deal && deal.title) : undefined }; }) };
}
export const DEFAULT_SETTINGS = {
  driveUrl: '', designLinks: [],
  email: { fromName: 'DOCO', fromEmail: '', replyTo: 'joyce@docostrips.com' },
  reminders: { renewalDays: 3, reorderDays: 24 },
  // pinned: shows on the live page even if the studio has its own text saved for that day
  christmas: { deals: [
    { title: '12% off everything', text: 'Day 1 only: 12% off every box and bundle.', link: '/shop', image: '/assets/home/xmas-tree-four.webp' },
    { title: '20% off Sports Energy', text: 'Today only: use code FUEL20 at checkout for 20% off Sports Energy strips. Ends when Day 3 opens at 9am ET.', link: '/product?sku=sport', cta: 'Shop Sports Energy', image: '/assets/home/xmas-reindeer-sport.webp' },
    { pinned: true, title: '9 days left · Any 3 boxes at $26.21 each · Code STOCKING', text: '25% off when 3 or more single full-size boxes are in your bag — $78.63 for three instead of $104.85. Code STOCKING. Ends 9am tomorrow.', link: '/shop', cta: 'Shop single boxes', image: '/assets/home/xmas-stocking-calm.webp' },
    { pinned: true, title: '8 days left · 20% off Calm + Stress · $27.96 · Code PAUSE20', text: '20% off Calm + Stress single boxes — $27.96 instead of $34.95. Code PAUSE20. Ends 9am tomorrow.', link: '/product?sku=calm', cta: 'Shop Calm + Stress', image: '/assets/home/xmas-stocking-calm.webp' },
    { pinned: true, title: '7 days left · Mix & Match 4 + free Sample Pack + gift note · Last order day for Christmas', text: 'Add Mix & Match 4 and a Sample Pack to your bag and code GIFTSTACK makes the Sample Pack free; we’ll write your gift note by hand. Ends 9am tomorrow.', link: '/product?sku=mix-match-4', cta: 'Build Mix & Match 4', image: '/assets/home/xmas-tree-four.webp' },
    { pinned: true, title: '6 days left · 20% off any two boxes · $55.92 · Code DUO20', text: '20% off 2 or more single boxes — $55.92 for two instead of $69.90. Code DUO20. Ends 9am tomorrow.', link: '/shop', cta: 'Shop single boxes', image: '/assets/home/xmas-grinch-multi.webp' },
    { pinned: true, title: '5 days left · Tag your doer to win · Details on Instagram', text: 'Giveaway. Tag your doer on Instagram: one winner gets a Mix & Match 4 for themselves and one for the person they tag. Follow to enter, winner drawn tomorrow, no purchase necessary.', link: 'https://www.instagram.com/docostrips/', cta: 'Details on Instagram', image: '/assets/home/xmas-reindeer-sport.webp' },
    { pinned: true, title: '4 days left · 20% off Sleep · $27.96 · Code REST20', text: '20% off Sleep single boxes — $27.96 instead of $34.95. Code REST20. Ends 9am tomorrow.', link: '/product?sku=sleep', cta: 'Shop Sleep', image: '/assets/home/xmas-santa-sleep.webp' },
    { pinned: true, title: '3 days left · $5 from every order goes to a Southwest Florida charity', text: 'For every order placed before 9am tomorrow we send $5 to a Southwest Florida charity; we’ll post the total in the morning.', link: '/shop', cta: 'Shop DOCO', image: '/assets/home/xmas-tree-four.webp' },
    { pinned: true, title: '2 days left · 25% off your first subscription month · $22.28 · Code START25', text: '25% off the first month of any subscription ($22.28 for a single box), renews at $29.71, skip or cancel anytime. Code START25. Ends 9am tomorrow.', link: '/shop', cta: 'Shop subscriptions', image: '/assets/home/xmas-grinch-multi.webp' },
    { pinned: true, title: '1 day left · Take the quiz, get 12% off your match · $30.76', text: 'Take the 60-second quiz to reveal your code for 12% off your match ($30.76 instead of $34.95). Ends 9am tomorrow.', link: '#quiz', cta: 'Take the quiz', image: '/assets/home/xmas-santa-sleep.webp' },
    { pinned: true, title: 'Christmas Day · 25% off every box · $26.21 · Code DOMORE25', text: '25% off every single box ($26.21 instead of $34.95); bundles stay at everyday price. Code DOMORE25. Ends 9am Dec 26.', link: '/shop', cta: 'Shop single boxes', image: '/assets/home/xmas-tree-four.webp' },
  ] },
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function money(cents) { return '$' + (Number(cents || 0) / 100).toFixed(2); }

export function fillVars(text, vars) {
  return String(text ?? '').replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, k) => (vars && vars[k] != null ? String(vars[k]) : ''));
}

/** Turns the plain-text template (with **bold** and blank-line paragraphs) into safe HTML. */
export function textToHtml(text) {
  const paras = String(text).split(/\n{2,}/).map(p => p.split('\n').map(line => {
    let h = esc(line);
    h = h.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
    h = h.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" style="color:#ec8229;font-weight:700">$1</a>');
    return h;
  }).join('<br>'));
  return paras.map(p => '<p style="margin:0 0 16px;line-height:1.6">' + p + '</p>').join('');
}

export function wrapHtml(innerHtml, { preheader = '' } = {}) {
  return '<!doctype html><html><body style="margin:0;padding:0;background:#f3f3f1;font-family:Inter,Helvetica,Arial,sans-serif;color:#111">' +
    (preheader ? '<div style="display:none;max-height:0;overflow:hidden">' + esc(preheader) + '</div>' : '') +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f3f1"><tr><td align="center" style="padding:28px 14px">' +
    '<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:18px;overflow:hidden;border:1px solid #e6e6e2">' +
    '<tr><td style="background:#f7941d;padding:22px 28px"><a href="' + SITE + '" style="text-decoration:none"><img src="' + SITE + '/assets/logo-stacked-black.png" alt="DOCO" height="44" style="display:block;height:44px"></a></td></tr>' +
    '<tr><td style="padding:28px 28px 8px;font-size:15.5px">' + innerHtml + '</td></tr>' +
    '<tr><td style="background:#0b0b0b;color:#fff;padding:18px 28px;font-size:12px;line-height:1.6"><strong style="font-size:13px">Do More. Be More.</strong><br>DOCO — The Do Company · <a href="mailto:joyce@docostrips.com" style="color:#f7941d">joyce@docostrips.com</a> · 401-217-9740<br><span style="color:#9a9a9a">These statements have not been evaluated by the FDA. Products are not intended to diagnose, treat, cure or prevent any disease.</span></td></tr>' +
    '</table></td></tr></table></body></html>';
}

export function renderEmail(template, vars) {
  const subject = fillVars(template.subject, vars).replace(/\s+/g, ' ').trim().slice(0, 200);
  const text = fillVars(template.body, vars);
  return { subject, text, html: wrapHtml(textToHtml(text), { preheader: text.split('\n').find(l => l.trim()) || '' }) };
}

export function orderVars(order) {
  const s = order.shipping;
  return {
    name: (order.name || '').split(' ')[0] || 'there', reference: order.reference,
    items: [(order.items || []).map(i => `${i.qty} × ${i.name} — ${money(i.amount)}`).join('\n'), order.packing || ''].filter(Boolean).join('\n\n'),
    total: money(order.total), mode: order.mode,
    ship_to: s ? [order.name, s.line1, s.line2, [s.city, s.state, s.postal].filter(Boolean).join(' ')].filter(Boolean).join('\n') : 'Address on file with Stripe',
  };
}

export function ownerOrderVars(session, order) {
  const shipping = session.collected_information?.shipping_details || session.shipping_details;
  const address = shipping?.address || order.shipping;
  return {
    ...orderVars(order),
    customer_name: order.name || shipping?.name || 'Not provided',
    customer_email: order.email || 'Not provided',
    ship_to: address ? [
      shipping?.name || order.name, address.line1, address.line2,
      [address.city, address.state, address.postal_code || address.postal].filter(Boolean).join(' '),
      address.country,
    ].filter(Boolean).join('\n') : 'Address on file with Stripe',
  };
}

export const SAMPLE_VARS = {
  customer_name: 'Jordan Lee', customer_email: 'customer@example.com',
  name: 'Jordan', reference: 'A1B2C3D4', items: '1 × Multivitamin DOCO Strips — $29.99\n1 × Sleep DOCO Strips — $29.99', total: '$59.98', mode: 'one-time',
  ship_to: 'Jordan Lee\n1 Main St\nProvidence RI 02903', code: 'LETSGO10', handle: '@jordan', renews_on: 'Nov 28', amount: '$29.71',
  link: 'https://docostrips.com/trainer-studio', note: 'Please add a recent photo.', summary: 'Trainer intro call\nFrom: Jordan Lee (customer@example.com)', subject: 'New request', request: 'Wellness consult', next: 'We will confirm the time by email.',
};

export function validateTemplate(input) {
  const subject = String(input?.subject ?? '').trim().slice(0, 200), body = String(input?.body ?? '').trim().slice(0, 12000);
  if (subject.length < 3) throw new Error('Subject is too short.');
  if (body.length < 10) throw new Error('Body is too short.');
  return { subject, body, enabled: input?.enabled !== false && input?.enabled !== 'false' };
}

export function validateSocialPost(input) {
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const platform = PLATFORMS.includes(input?.platform) ? input.platform : 'Other';
  const status = POST_STATUSES.includes(input?.status) ? input.status : 'planned';
  const when = new Date(input?.scheduledAt || '');
  if (Number.isNaN(when.getTime())) throw new Error('Pick a date and time.');
  const title = str(input?.title, 120);
  if (title.length < 2) throw new Error('Give the post a short title.');
  const link = str(input?.link, 500);
  if (link && !/^https?:\/\//i.test(link)) throw new Error('Links must start with http:// or https://');
  return { platform, status, scheduledAt: when.toISOString(), title, caption: str(input?.caption, 2200), link, notes: str(input?.notes, 1000) };
}

export function validateSettings(input, current) {
  const out = JSON.parse(JSON.stringify(current || DEFAULT_SETTINGS));
  const url = v => { const s = String(v ?? '').trim().slice(0, 500); if (s && !/^https:\/\//i.test(s)) throw new Error('Links must start with https://'); return s; };
  if (input.driveUrl !== undefined) out.driveUrl = url(input.driveUrl);
  if (Array.isArray(input.designLinks)) out.designLinks = input.designLinks.slice(0, 20).map(l => ({ label: String(l?.label ?? '').trim().slice(0, 60) || 'Link', url: url(l?.url) })).filter(l => l.url);
  if (input.email) {
    const e = input.email;
    if (e.fromName !== undefined) out.email.fromName = String(e.fromName).trim().slice(0, 60) || 'DOCO';
    if (e.fromEmail !== undefined) { const v = String(e.fromEmail).trim().toLowerCase().slice(0, 120); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new Error('From email is not valid.'); out.email.fromEmail = v; }
    if (e.replyTo !== undefined) { const v = String(e.replyTo).trim().toLowerCase().slice(0, 120); if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) throw new Error('Reply-to email is not valid.'); out.email.replyTo = v; }
  }
  if (input.christmas && input.christmas.deals !== undefined) out.christmas = { deals: validateChristmasDeals(input.christmas.deals) };
  if (!out.christmas) out.christmas = { deals: [] };
  if (input.reminders) {
    const r = input.reminders, n = (v, lo, hi, d) => { const x = parseInt(v, 10); return Number.isFinite(x) ? Math.min(hi, Math.max(lo, x)) : d; };
    if (r.renewalDays !== undefined) out.reminders.renewalDays = n(r.renewalDays, 1, 14, 3);
    if (r.reorderDays !== undefined) out.reminders.reorderDays = n(r.reorderDays, 7, 60, 24);
  }
  return out;
}

export function validEmail(v) { return typeof v === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) && v.length <= 120; }

/* ---- influencer deals ---- */
export const INF_STATUSES = ['prospect', 'contacted', 'negotiating', 'active', 'paused', 'declined'];
export function validateInfluencer(input) {
  const str = (v, max) => String(v ?? '').trim().slice(0, max);
  const name = str(input?.name, 80); if (name.length < 2) throw new Error('Add the influencer’s name.');
  const email = str(input?.email, 120).toLowerCase(); if (email && !validEmail(email)) throw new Error('Email is not valid.');
  const link = str(input?.link, 500); if (link && !/^https?:\/\//i.test(link)) throw new Error('Profile link must start with http:// or https://');
  const num = (v, lo, hi) => { if (v === '' || v == null) return null; const n = Number(v); if (!Number.isFinite(n)) return null; return Math.min(hi, Math.max(lo, Math.round(n))); };
  const date = v => { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10); };
  return {
    name, handle: str(input?.handle, 80), platform: PLATFORMS.includes(input?.platform) ? input.platform : 'Instagram',
    followers: num(input?.followers, 0, 1e9), niche: str(input?.niche, 80), email, phone: str(input?.phone, 40), link, location: str(input?.location, 80),
    status: INF_STATUSES.includes(input?.status) ? input.status : 'prospect',
    rateCents: num(input?.rate, 0, 1e7) == null ? null : Math.round(Number(input.rate) * 100), commissionPct: num(input?.commissionPct, 0, 100), code: str(input?.code, 30).toUpperCase(), freeProduct: str(input?.freeProduct, 120),
    dealNotes: str(input?.dealNotes, 2000), notes: str(input?.notes, 4000), nextAction: str(input?.nextAction, 160), nextActionAt: date(input?.nextActionAt), lastContactAt: date(input?.lastContactAt),
    source: ['application', 'research'].includes(input?.source) ? input.source : 'manual', applicationId: /^[0-9a-f-]{36}$/.test(String(input?.applicationId || '')) ? input.applicationId : null,
  };
}

/* ---- 60-day social plan ---- */
const A = 'https://docostrips.com/assets/';
export const PLAN_OPENERS = [
  { f: 'sport', title: 'Sports Energy · the no-drink pre-workout', asset: 'home/art-sport-poster.webp', caption: 'Red box, real lift. 80 mg natural caffeine + L-theanine in one strawberry-mint strip. No can, no shaker, no water. Place it on your tongue and go.\n\n#DoMoreBeMore #DOCO #SportsEnergy #preworkout #wellnessstrips' },
  { f: 'sport', title: 'Sports Energy · gym bag essential', asset: 'home/art-sport-ribbon.webp', caption: 'What’s in the red box: natural caffeine 80 mg, L-theanine 30 mg, vitamin B12. Thirty strips, pocket-sized, zero liquid to carry.\n\n#DoMoreBeMore #DOCO #gymessentials #cleanenergy' },
  { f: 'sport', title: 'Sports Energy · sky shot', asset: 'box-sport-sky.jpg', caption: 'Energy for the days that start early and run late. Strawberry + mint. Dissolves on your tongue.\n\nShop the red box at docostrips.com\n\n#DoMoreBeMore #DOCO #energy #morningroutine' },
  { f: 'calm', title: 'Calm + Stress · less stress, more you', asset: 'home/art-calm-poster.webp', caption: 'Less stress. More you. The blue box: SunTheanine® L-theanine 50 mg with holy basil, passionflower, lemon balm, ashwagandha and chamomile. Lemon flavored.\n\n#DoMoreBeMore #DOCO #calm #stressrelief #ltheanine' },
  { f: 'calm', title: 'Calm + Stress · lemon drop', asset: 'home/art-calm-lemon-ice.webp', caption: 'Six botanicals, one lemon strip, no water needed. Keep the blue box where the stress happens: desk drawer, car, bag.\n\n#DoMoreBeMore #DOCO #calmstrips #wellness' },
  { f: 'calm', title: 'Calm + Stress · garden stillness', asset: 'home/art-calm-ribbon.webp', caption: 'Composure you can carry. Calm + Stress, thirty strips, $29.99 or $25.49 a month subscribed.\n\nFind your formula with the 60-second quiz at docostrips.com\n\n#DoMoreBeMore #DOCO #calm #selfcare' },
  { f: 'multi', title: 'Multivitamin · the daily foundation', asset: 'home/art-multi-poster.webp', caption: 'The vitamin habit you can actually keep. Ten nutrients, one cranberry strip, no pills, no water. The orange box is the daily foundation.\n\n#DoMoreBeMore #DOCO #multivitamin #dailyroutine' },
  { f: 'multi', title: 'Multivitamin · what’s inside', asset: 'home/art-multi-ribbon.webp', caption: 'Inside every orange strip: vitamins A, D3, K2, B5, B6, B12, biotin, folate, iodine and manganese. Thirty strips per box.\n\n#DoMoreBeMore #DOCO #vitamins #wellnessstrips' },
  { f: 'multi', title: 'Multivitamin · pocket-sized', asset: 'home/art-multi-woman.webp', caption: 'Pocket-sized. Goes anywhere. Place one strip on your tongue each morning and that’s the routine.\n\nShop at docostrips.com\n\n#DoMoreBeMore #DOCO #multivitamin #habits' },
  { f: 'sleep', title: 'Sleep · from restless to rested', asset: 'home/art-sleep-poster.webp', caption: 'The purple box. Tart cherry, saffron and B6 in a cranberry strip. No added melatonin.\n\n#DoMoreBeMore #DOCO #sleep #nightroutine #tartcherry' },
  { f: 'sleep', title: 'Sleep · the bedtime strip', asset: 'home/art-sleep-ribbon.webp', caption: 'Thirty nights in one box. Dissolves on your tongue, no glass of water on the nightstand.\n\n#DoMoreBeMore #DOCO #sleepstrips #winddown' },
  { f: 'sleep', title: 'Sleep · meet the Relaxation Duo', asset: 'home/art-sleep-lavender.webp', caption: 'Calm for the day, Sleep for the night. The Relaxation Duo pairs the blue and purple boxes for $44.99 (save $15).\n\nShop at docostrips.com\n\n#DoMoreBeMore #DOCO #sleep #relaxationduo' },
];
/* Christmas countdown: twelve numbered posts before Dec 25. The deal for each day is decided separately and typed in by hand. */
export const COUNTDOWN_ASSETS = ['home/art-four-sky.webp', 'home/art-sleep-poster.webp', 'home/art-calm-ribbon.webp', 'home/art-calm-poster.webp', 'home/art-four-fan.webp', 'home/art-sport-poster.webp', 'home/art-multi-ribbon.webp', 'home/art-multi-poster.webp', 'home/art-four-sky.webp', 'home/art-sleep-ribbon.webp', 'home/art-sport-ribbon.webp', 'home/art-multi-woman.webp'];
export const CHRISTMAS_POST = { title: 'Merry Christmas from DOCO', caption: 'Merry Christmas from all of us at DOCO. Thank you for doing more with us this year. Rest up, we’ll see you in the new year.\n\n#DoMoreBeMore #DOCO #MerryChristmas', asset: 'home/art-four-sky.webp' };
function countdownDay(d) {
  const [y, m, dd] = CHRISTMAS.start.split('-').map(Number);
  const n = Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(y, m - 1, dd)) / 86400000) + 1;
  return n >= 1 && n <= CHRISTMAS.days ? n : 0;
}
export function buildSocialPlan(startIso, days = 60, platform = 'Instagram') {
  const start = new Date(startIso);
  if (Number.isNaN(start.getTime())) throw new Error('Pick a start date and time.');
  days = Math.min(120, Math.max(1, parseInt(days, 10) || 60));
  const out = [];
  for (let i = 0; i < days; i++) {
    const at = new Date(start.getTime() + i * 86400000), when = at.toISOString(), o = PLAN_OPENERS[i], left = 0;
    const countdown = !o ? countdownDay(at) : 0;
    if (o) out.push({ planDay: i + 1, platform, status: 'planned', scheduledAt: when, title: `Day ${i + 1} · ${o.title}`, caption: o.caption, link: A + o.asset, notes: 'Opening sequence · ' + ({ sport: 'red', calm: 'blue', multi: 'orange', sleep: 'purple' }[o.f]) + ' box' });
    else if (countdown) out.push({ planDay: i + 1, platform, status: 'planned', scheduledAt: when, title: `Day ${i + 1} · 🎄 Christmas countdown day ${countdown}`, caption: `12 Days of DOCO Deals · day ${countdown} of ${CHRISTMAS.days}.\n\n[Today’s deal goes here]\n\n#DoMoreBeMore #DOCO`, link: A + COUNTDOWN_ASSETS[countdown - 1], notes: 'Christmas countdown · add the deal for this day, then set it up in Stripe before it posts.' });
    else if (countdown === 0 && at.toISOString().slice(5, 10) === '12-25') out.push({ planDay: i + 1, platform, status: 'planned', scheduledAt: when, title: `Day ${i + 1} · 🎄 ${CHRISTMAS_POST.title}`, caption: CHRISTMAS_POST.caption, link: A + CHRISTMAS_POST.asset, notes: 'Christmas Day · no deal, just the thank-you.' });
    else out.push({ planDay: i + 1, platform, status: 'idea', scheduledAt: when, title: `Day ${i + 1} · Open slot`, caption: '', link: '', notes: 'Open slot — tap Edit to plug in the post.' });
  }
  return out;
}

/* ---- influencer targets from research (verify every figure before outreach) ---- */
export const INFLUENCER_TARGETS = [
  /* ---- gym & fitness targets (priority: active gym-goers) ---- */
  { name: 'Jhelisa Dionne', handle: '@jheldior', platform: 'TikTok', followers: 31500, niche: 'Gym & fitness · women\'s weightlifting', link: 'https://www.tiktok.com/@jheldior', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Has done supplement deals (Applied Nutrition) and activewear (Oner Active). Source: insense.pro TikTok fitness list 2026. Verify US audience.' },
  { name: 'Lorie Almanza', handle: '@loriealmanza_', platform: 'TikTok', followers: 24300, niche: 'Gym & fitness · strength training', link: 'https://www.tiktok.com/@loriealmanza_', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Supplement deal history (EHPlabs) + AYBL. Source: insense.pro 2026. Verify.' },
  { name: 'Savanna Jackson', handle: '@savannanikkol', platform: 'TikTok', followers: 34000, niche: 'Gym & fitness · workouts & motivation', link: 'https://www.tiktok.com/@savannanikkol', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Partnered with MiniBeast (apparel + supplements), BuffBunny. Source: insense.pro 2026. Verify.' },
  { name: 'Nick Cox', handle: '@nickcox', platform: 'TikTok', followers: 50200, niche: 'Gym & fitness · gym humor', link: 'https://www.tiktok.com/@nickcox', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Supplement deal history (1UP Nutrition). Humor format suits the strip-on-tongue reveal. Source: insense.pro 2026. Verify.' },
  { name: 'Arianne Deveau', handle: '@ariannedeveau', platform: 'TikTok', followers: 67800, niche: 'Gym & fitness · gym fashion, healthy eating', link: 'https://www.tiktok.com/@ariannedeveau', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Supplement deal history (Shop Santé) + AYBL. Source: insense.pro 2026. Verify location (may be Canada).' },
  { name: 'Jean', handle: '@jeaniusuwu', platform: 'TikTok', followers: 41500, niche: 'Gym & fitness · funny gym content', link: 'https://www.tiktok.com/@jeaniusuwu', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Gym + lifestyle, comedic. Source: insense.pro 2026. Verify.' },
  { name: 'Prosper Fitness', handle: '@prosper.fitness', platform: 'TikTok', followers: 65300, niche: 'Gym & fitness · strength training (male audience)', link: 'https://www.tiktok.com/@prosper.fitness', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Strength + grooming deals. Male gym audience = Sports Energy pitch. Source: insense.pro 2026. Verify.' },
  { name: 'Vanessa Berimbau', handle: '@vanessaberimbauu', platform: 'TikTok', followers: 12000, niche: 'Gym & fitness · online coaching', link: 'https://www.tiktok.com/@vanessaberimbauu', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Nano-micro coach; AYBL, DFYNE deals. Source: insense.pro 2026. Verify.' },
  { name: 'Dr. Emily Dow', handle: '@dremilydow', platform: 'Instagram', followers: 83478, niche: 'Gym & fitness · dietitian + strength coach', link: 'https://www.instagram.com/dremilydow', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Registered dietitian: credible voice for a supplement. ER 2.7%. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Kipping It Real (Grant Hooper)', handle: '@kippingitrealcrossfit', platform: 'Instagram', followers: 58322, niche: 'Gym & fitness · CrossFit / HYROX memes', link: 'https://www.instagram.com/kippingitrealcrossfit', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Meme account = cheap reach into the CrossFit crowd. ER 2.8%. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Chris Green\'s Garage Gym', handle: '@greensgaragegym', platform: 'Instagram', followers: 22504, niche: 'Gym & fitness · home gym, dads', link: 'https://www.instagram.com/greensgaragegym', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'Home-gym training for fathers; Multivitamin + Sports Energy pitch. ER 2.8%. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Ce Clerger', handle: '@clerge.fitness', platform: 'Instagram', followers: 16128, niche: 'Gym & fitness · online coach, training splits', link: 'https://www.instagram.com/clerge.fitness', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'ER 5.6%, growing fast (31.9K by Oct). Source: virev.ai 2026 (US). Verify.' },
  { name: 'Derrick Mathy', handle: '@derrickmathy', platform: 'Instagram', followers: 14448, niche: 'Gym & fitness · kettlebell coach', link: 'https://www.instagram.com/derrickmathy', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'SFG kettlebell coach, Chicago. ER 2.7%. Source: virev.ai 2026. Verify.' },
  { name: 'Power Hour with Ilona Maher', handle: '@powerhourilona', platform: 'Instagram', followers: 57833, niche: 'Gym & fitness · weekly workout show', link: 'https://www.instagram.com/powerhourilona', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Gift Sports Energy + Multivitamin, personal code, 20% commission; offer $150–$400 per reel only after a gifted post performs.', notes: 'ER 29% (exceptional). Hosted by Ilona Maher; likely managed, treat as a long shot. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Reece Fallon', handle: '@reecefallon', platform: 'Instagram', followers: 9982, niche: 'Gym & fitness · HYROX ambassador (N. America)', link: 'https://www.instagram.com/reecefallon', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'Official HYROX ambassador for North America. ER 5.6%. Source: virev.ai 2026. Verify.' },
  { name: 'Lane Peters', handle: '@_coachlp', platform: 'Instagram', followers: 3438, niche: 'Gym & fitness · former Army Ranger, home-gym sessions', link: 'https://www.instagram.com/_coachlp', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'ER 11.5% (very high). Nano: gift only. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Kyle Townsend', handle: '@ktown327', platform: 'Instagram', followers: 8599, niche: 'Gym & fitness · ISSA trainer, bodybuilding coach', link: 'https://www.instagram.com/ktown327', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'ER 6.9%. Nano: gift only. Source: virev.ai 2026 (US). Verify.' },
  { name: 'Quinn Robinson', handle: '@_quinnrobinson', platform: 'Instagram', followers: 8618, niche: 'Gym & fitness · 3x CrossFit Games athlete', link: 'https://www.instagram.com/_quinnrobinson', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'Nashville. ER 7.4%. Source: virev.ai 2026. Verify.' },
  { name: 'Johnathan Gonzales', handle: '@jackedup_johnny', platform: 'Instagram', followers: 2010, niche: 'Gym & fitness · IFBB Pro, coach', link: 'https://www.instagram.com/jackedup_johnny', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'Already runs supplement codes; Texas. ER 7.8%. Source: virev.ai 2026. Verify.' },
  { name: 'Dalton Rodgers', handle: '@drodgers013', platform: 'Instagram', followers: 4531, niche: 'Gym & fitness · CrossFit Games team athlete, nutrition coaching', link: 'https://www.instagram.com/drodgers013', status: 'prospect', commissionPct: 20, freeProduct: 'Sports Energy + Multivitamin (gift)', dealNotes: 'Nano tier: gift Sports Energy + Multivitamin, personal code, 20% commission. No fee.', notes: 'ER 6.4%. Nano: gift only. Source: virev.ai 2026. Verify.' },
  { name: 'Raised to Flourish', handle: '@raisedtoflourish', platform: 'TikTok', followers: 61800, niche: 'Sleep', link: 'https://www.tiktok.com/@raisedtoflourish', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep + Calm boxes (gift)', dealNotes: 'Gift Relaxation Duo + personal 15% code; offer 20% commission. Ask for one TikTok + story mention.', notes: 'Source: Feedspot sleep TikTok list (micro tier). Infant-sleep content leans parent audience; pitch Sleep for tired parents. Verify count and audience before outreach.' },
  { name: 'Goodnight Sweethardt', handle: '@goodnight.sweethardt', platform: 'TikTok', followers: 60600, niche: 'Sleep', link: 'https://www.tiktok.com/@goodnight.sweethardt', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep box (gift)', dealNotes: 'Gift + code first; paid reel ($150–$300) only if first post performs.', notes: 'Source: Feedspot sleep TikTok list. Verify before outreach.' },
  { name: 'The Sleep Concierge', handle: '@thesleepconcierge', platform: 'TikTok', followers: 44200, niche: 'Sleep', link: 'https://www.tiktok.com/@thesleepconcierge', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep box (gift)', dealNotes: 'Gift + 15% audience code + 20% commission.', notes: 'Source: Feedspot sleep TikTok list. Sleep-consultant positioning fits the no-melatonin story. Verify.' },
  { name: 'Talkin Sleep', handle: '@talkin.sleep', platform: 'TikTok', followers: 40100, niche: 'Sleep', link: 'https://www.tiktok.com/@talkin.sleep', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep box (gift)', dealNotes: 'Gift + code; no flat fee at first.', notes: 'Source: Feedspot sleep TikTok list. Verify.' },
  { name: 'Cozy Baby Sleep', handle: '@cozybabysleep', platform: 'TikTok', followers: 33700, niche: 'Sleep (parents)', link: 'https://www.tiktok.com/@cozybabysleep', status: 'prospect', commissionPct: 20, freeProduct: 'Relaxation Duo (gift)', dealNotes: 'Pitch: Calm by day, Sleep by night for exhausted parents.', notes: 'Source: Feedspot sleep TikTok list. Verify.' },
  { name: 'Official Sleeping Beauties', handle: '@officialsleepingbeauties', platform: 'TikTok', followers: 23500, niche: 'Sleep', link: 'https://www.tiktok.com/@officialsleepingbeauties', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep box (gift)', dealNotes: 'Nano/micro gifting tier: product + code only.', notes: 'Source: Feedspot sleep TikTok list. Verify.' },
  { name: 'Izabela (stress ASMR)', handle: '@izabelastress', platform: 'Instagram', followers: 48000, niche: 'Stress / ASMR', link: 'https://www.instagram.com/izabelastress', status: 'prospect', commissionPct: 20, freeProduct: 'Calm + Stress box (gift)', dealNotes: 'Gift Calm + Stress; ASMR unboxing of the strip dissolving is a natural format.', notes: 'Source: Orbitvibe ASMR micro list 2026. Verify handle and count.' },
  { name: 'Novo Slimes', handle: '@novoslimes', platform: 'Instagram', followers: 63000, niche: 'Anxiety / stress relief', link: 'https://www.instagram.com/novoslimes', status: 'prospect', commissionPct: 20, freeProduct: 'Calm + Stress box (gift)', dealNotes: 'Gift + code. Audience is stress-relief focused; Calm is the pitch.', notes: 'Source: Orbitvibe ASMR micro list 2026. Verify.' },
  { name: 'Emma Van Der Welle', handle: '@emmavanderwelle', platform: 'Instagram', followers: 50000, niche: 'Wellness (UK)', link: 'https://www.instagram.com/emmavanderwelle', status: 'prospect', commissionPct: 20, freeProduct: 'Variety Pack (gift)', dealNotes: 'Known to partner with supplement brands. UK-based: shipping is US-only, so treat as awareness, not conversions.', notes: 'Source: Afluencer top wellness influencers (dated). Verify handle, count and location.' },
  { name: 'Dyshon Family Sleep', handle: '@dyshonfamilysleep', platform: 'TikTok', followers: 62700, niche: 'Sleep (family)', link: 'https://www.tiktok.com/@dyshonfamilysleep', status: 'prospect', commissionPct: 20, freeProduct: 'Sleep box (gift)', dealNotes: 'Gift + code. 9.2K on Instagram, 62.7K on TikTok.', notes: 'Source: Collabstr sleep influencer list. Verify.' },
];
export const DEAL_PLAYBOOK = [
  { tier: 'Nano (1K–10K)', offer: 'Free box + personal 15% code + 20% commission. No flat fee.', why: 'Highest engagement per follower; cheap to test many at once. Expect 3–5% of gifted creators to post without being asked.' },
  { tier: 'Micro (10K–100K)', offer: 'Free Variety Pack + code + 20% commission, plus $150–$400 per reel only after a first gifted post performs. Ask for 90-day usage rights for ads.', why: 'Industry benchmarks put micro Instagram/TikTok posts at roughly $100–$1,250. Paying after a proven post keeps spend tied to results.' },
  { tier: 'Mid (100K–500K)', offer: '$500–$2,000 per deliverable or a revenue share; negotiate a 3-post package instead of single posts.', why: 'Only worth it for awareness pushes (launch week, Black Friday). Measure with their code, not likes.' },
  { tier: 'Any tier', offer: 'Require #ad / #DOCOpartner disclosure in the caption AND spoken or on-screen in video.', why: 'FTC rules; a 2026 category review found brands disclosing in captions but not in the video itself.' },
];
