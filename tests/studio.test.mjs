import test from 'node:test';
import assert from 'node:assert/strict';
import { fillVars, textToHtml, renderEmail, orderVars, validateTemplate, validateSocialPost, validateSettings, DEFAULT_TEMPLATES, DEFAULT_SETTINGS, EMAIL_KINDS, SAMPLE_VARS } from '../server/studio-lib.mjs';

test('placeholders fill, unknown ones vanish, html is escaped', () => {
  assert.equal(fillVars('Hi {{name}} {{ nope }}!', { name: 'Jo' }), 'Hi Jo !');
  const html = textToHtml('**Bold** <script>x</script>\nline2\n\nhttps://docostrips.com/shop');
  assert.match(html, /<strong>Bold<\/strong>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /<br>line2/);
  assert.match(html, /<a href="https:\/\/docostrips\.com\/shop"/);
});
test('every default template renders with the sample variables and no empty placeholders', () => {
  for (const kind of Object.keys(EMAIL_KINDS)) {
    const m = renderEmail(DEFAULT_TEMPLATES[kind], SAMPLE_VARS);
    assert.ok(m.subject.length > 5, kind);
    assert.doesNotMatch(m.text, /\{\{/, kind);
    assert.match(m.html, /Do More\. Be More\./);
  }
});
test('order variables summarise a Stripe order', () => {
  const v = orderVars({ name: 'Jordan Lee', reference: 'ABCD1234', total: 5998, mode: 'one-time', items: [{ qty: 2, name: 'Sleep', amount: 5998 }], shipping: { line1: '1 Main St', city: 'Providence', state: 'RI', postal: '02903' } });
  assert.equal(v.name, 'Jordan'); assert.equal(v.total, '$59.98'); assert.match(v.items, /2 × Sleep — \$59\.98/); assert.match(v.ship_to, /Providence RI 02903/);
});
test('template, post and settings validation reject junk and clamp values', () => {
  assert.throws(() => validateTemplate({ subject: 'x', body: 'long enough body' }), /Subject/);
  assert.throws(() => validateSocialPost({ title: 'Reel', scheduledAt: 'nope' }), /date/);
  assert.throws(() => validateSocialPost({ title: 'Reel', scheduledAt: '2026-11-05T10:00', link: 'ftp://x' }), /http/);
  const p = validateSocialPost({ title: 'Launch reel', scheduledAt: '2026-11-05T10:00:00Z', platform: 'Bogus', status: 'posted' });
  assert.equal(p.platform, 'Other'); assert.equal(p.status, 'posted');
  assert.throws(() => validateSettings({ driveUrl: 'http://insecure' }, DEFAULT_SETTINGS), /https/);
  const s = validateSettings({ driveUrl: 'https://drive.google.com/x', email: { fromEmail: 'hello@docostrips.com' }, reminders: { renewalDays: 99, reorderDays: 1 } }, DEFAULT_SETTINGS);
  assert.equal(s.driveUrl, 'https://drive.google.com/x'); assert.equal(s.reminders.renewalDays, 14); assert.equal(s.reminders.reorderDays, 7);
  assert.equal(s.email.replyTo, 'joyce@docostrips.com');
});
import { validateInfluencer } from '../server/studio-lib.mjs';
test('influencer records validate and normalise', () => {
  assert.throws(() => validateInfluencer({ name: 'A' }), /name/);
  assert.throws(() => validateInfluencer({ name: 'Ava Lin', email: 'nope' }), /Email/);
  const v = validateInfluencer({ name: 'Ava Lin', handle: '@avalin', platform: 'TikTok', followers: '42000', rate: '150', commissionPct: '20', code: 'ava15', status: 'negotiating', nextActionAt: '2026-11-10T10:00:00Z', link: 'https://tiktok.com/@avalin' });
  assert.equal(v.rateCents, 15000); assert.equal(v.code, 'AVA15'); assert.equal(v.followers, 42000); assert.equal(v.nextActionAt, '2026-11-10'); assert.equal(v.status, 'negotiating');
  assert.equal(validateInfluencer({ name: 'Bo', status: 'bogus' }).status, 'prospect');
});
import { summarizeOrders } from '../server/analytics-aggregate.mjs';
test('revenue sums mapped order totals', () => {
  const s = summarizeOrders([{ total: 5998 }, { total: 2999 }]);
  assert.equal(s.revenue, 8997); assert.equal(s.orders, 2); assert.equal(s.aov, 4499);
});
import { buildSocialPlan, PLAN_OPENERS, INFLUENCER_TARGETS } from '../server/studio-lib.mjs';
test('60-day plan opens red, blue, orange, purple then leaves open slots', () => {
  const plan = buildSocialPlan('2026-12-01T15:00:00Z', 60);
  assert.equal(plan.length, 60);
  assert.deepEqual(PLAN_OPENERS.map(o => o.f), ['sport', 'sport', 'sport', 'calm', 'calm', 'calm', 'multi', 'multi', 'multi', 'sleep', 'sleep', 'sleep']);
  assert.equal(plan[0].status, 'planned'); assert.match(plan[0].link, /art-sport-poster/); assert.equal(plan[11].status, 'planned');
  assert.match(plan[13].title, /Christmas countdown day 1$/); assert.match(plan[13].caption, /deal goes here/); assert.doesNotMatch(plan[13].title + plan[13].caption, /off|free shipping/i); assert.match(plan[24].title, /countdown day 12$/);
  assert.equal(plan[12].status, 'idea'); assert.equal(plan[26].status, 'idea'); assert.match(plan[26].title, /Day 27 · Open slot/);
  const jan = buildSocialPlan('2027-01-05T15:00:00Z', 20); assert.ok(jan.slice(12).every(p => p.status === 'idea'));
  assert.equal(new Date(plan[59].scheduledAt) - new Date(plan[0].scheduledAt), 59 * 86400000);
  assert.throws(() => buildSocialPlan('nope'), /start/);
  for (const t of INFLUENCER_TARGETS) { assert.ok(t.handle.startsWith('@')); assert.match(t.notes, /Verify/); }
});

import { christmasSchedule, validateChristmasDeals, publicChristmas, CHRISTMAS } from '../server/studio-lib.mjs';
test('christmas doors open one a day at 9am ET and never leak future deals', () => {
  const before = Date.UTC(2026, 11, 13, 12), day1 = Date.UTC(2026, 11, 14, 15), day3 = Date.UTC(2026, 11, 16, 15);
  assert.equal(CHRISTMAS.start, '2026-12-14');
  assert.ok(christmasSchedule(before).every(d => d.state === 'locked'));
  const s = christmasSchedule(day3); assert.deepEqual(s.slice(0, 4).map(d => d.state), ['past', 'past', 'today', 'locked']); assert.equal(s[0].date, '2026-12-14'); assert.equal(s[11].date, '2026-12-25');
  const deals = validateChristmasDeals([{ title: 'Free shipping', text: 'On everything', link: '/shop', image: '/assets/home/xmas-reindeer-sport.webp' }, {}, { title: 'Sleep day', link: 'https://docostrips.com/product?sku=sleep' }, { title: 'Secret', text: 'future' }]);
  assert.equal(deals.length, 12); assert.throws(() => validateChristmasDeals([{ title: 'x', link: 'http://insecure' }]), /https/); assert.throws(() => validateChristmasDeals([{ title: 'x', image: 'https://evil/x.png' }]), /site path/); assert.equal(deals[0].image, '/assets/home/xmas-reindeer-sport.webp');
  const pub = publicChristmas(deals, day3);
  assert.equal(pub.doors[0].deal.title, 'Free shipping'); assert.equal(pub.doors[1].deal, null); assert.equal(pub.doors[2].deal.title, 'Sleep day'); assert.equal(pub.doors[3].deal, null); assert.equal(pub.doors[3].hasDeal, undefined);
  assert.equal(publicChristmas(deals, day1).doors[0].state, 'today');
});
test('christmas day 5 (Dec 18) shows the GIFTSTACK Mix & Match 4 deal unless the studio saved its own', async () => {
  const { DEFAULT_SETTINGS } = await import('../server/studio-lib.mjs');
  const fb = DEFAULT_SETTINGS.christmas.deals, at = Date.UTC(2026, 11, 18, 15);
  const d5 = publicChristmas(validateChristmasDeals([]), at, fb).doors[4];
  assert.equal(d5.state, 'today'); assert.equal(d5.day, 5); assert.match(d5.deal.text, /GIFTSTACK/); assert.equal(d5.deal.link, '/product?sku=mix-match-4');
  assert.equal(publicChristmas(validateChristmasDeals([{}, {}, {}, {}, { title: 'Studio day 5' }]), at, fb).doors[4].deal.title, 'Studio day 5');
  assert.equal(publicChristmas(validateChristmasDeals([]), Date.UTC(2026, 11, 18, 13), fb).doors[4].deal, null);
});
test('christmas day 3 (Dec 16) shows the pinned STOCKING 3-box deal over saved studio text, and only once it opens', async () => {
  const { DEFAULT_SETTINGS } = await import('../server/studio-lib.mjs');
  const fb = DEFAULT_SETTINGS.christmas.deals, saved = validateChristmasDeals([{}, {}, { title: 'Saved day 3' }, { title: 'Saved day 4' }]);
  const pub = publicChristmas(saved, Date.UTC(2026, 11, 16, 17), fb);
  assert.equal(pub.doors[0].deal.title, '12% off everything'); assert.equal(pub.doors[1].state, 'past'); assert.match(pub.doors[1].deal.text, /FUEL20/);
  assert.equal(pub.doors[2].state, 'today'); assert.equal(pub.doors[2].day, 3); assert.match(pub.doors[2].deal.text, /STOCKING/); assert.match(pub.doors[2].deal.text, /\$78\.63/);
  assert.equal(pub.doors[2].deal.link, '/product?sku=mix-match-3'); assert.equal(pub.doors[2].deal.pinned, undefined); assert.equal(pub.doors[3].deal, null);
  assert.equal(publicChristmas(saved, Date.UTC(2026, 11, 17, 15), fb).doors[3].deal.title, 'Saved day 4');
  assert.equal(publicChristmas(saved, Date.UTC(2026, 11, 16, 13), fb).doors[2].deal, null);
});
