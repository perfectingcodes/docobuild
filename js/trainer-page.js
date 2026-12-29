/* DOCO Trainers: one trainer's own page (three layouts), monthly membership sign-up, member area, and the small DOCO sidebar. */
(function () {
  'use strict';
  var T = window.DocoTrainers, root = document.getElementById('trainerRoot'), dlg = document.getElementById('accessDialog');
  if (!T || !root) return;
  var esc = T.esc, qs = new URLSearchParams(location.search), want = (location.pathname.match(/^\/trainer\/([a-z0-9-]+)/) || [])[1] || qs.get('t') || '', mine = want === 'me' || !!qs.get('preview');
  // Three kinds of page: a labelled sample, the signed-in trainer's own draft (me), or a real page from the server.
  var sample = !mine && (!want || !!T.SAMPLES[want]), review = qs.get('review') === '1', slug = mine ? 'me' : sample ? want || 'maya' : want;
  var preview = qs.get('preview') === '1', p = mine || sample ? T.get(slug) : T.blank(), lesson = 0, playing = false;
  var rail = document.getElementById('tpRail'), railBtn = document.getElementById('tpRailBtn');
  if (preview) document.body.classList.add('is-preview');

  function first() { return (p.name || 'Your name').split(' ')[0]; }
  function member() { return sample && T.unlocked(slug); }
  function join() { var c = p.course; if (!sample) return 'Join the list'; return member() ? 'Open my program' : Number(c.trial) > 0 ? 'Start ' + c.trial + ' days free' : 'Join for ' + T.money(c.price) + '/mo'; }
  function photo(cls) { var s = T.photo(p.photo); return s ? '<img class="' + cls + '" src="' + esc(s) + '" alt="' + esc(p.name || 'Trainer') + '">' : '<span class="' + cls + ' tp-initials" aria-hidden="true">' + esc(T.initials(p.name)) + '</span>'; }
  function paint() {
    var th = T.THEMES[T.theme(p)];
    root.dataset.theme = T.theme(p); root.dataset.layout = T.layout(p); delete root.dataset.word;
    root.classList.toggle('is-mono', p.mono === true); root.style.setProperty('--c', th.bg); root.style.setProperty('--on', th.fg);
  }

  /* ---- the trainer's own top bar: their name, their sections, their button ---- */
  function bar(order) {
    var labels = { program: 'Program', inperson: 'In person', consult: 'Intro call', about: 'About' };
    return '<header class="tp-bar"><div class="container tp-bar__in"><a class="tp-bar__name" href="#top">' + esc(p.name || 'Your name') + '</a>' +
      '<nav class="tp-bar__nav" aria-label="' + esc(first()) + '’s page">' + order.map(function (k) { return '<a href="#' + k + '">' + labels[k] + '</a>'; }).join('') + '</nav>' +
      '<button type="button" class="tp-bar__cta" data-access>' + (member() ? 'My program' : 'Join') + '</button></div></header>';
  }

  function hero() {
    var words = (p.name || 'Your name').trim().split(/\s+/), lay = T.layout(p);
    var who = '<p class="tp-hero__who">DOCO Trainer' + (p.city ? ' / ' + esc(p.city) : '') + '</p>';
    var line = '<p class="tp-hero__line">' + esc(p.headline || 'Your one line promise goes here.') + '</p>';
    var cta = '<div class="tp-hero__cta"><button type="button" class="btn btn--lg tp-cta" data-access>' + join() + ' <span class="arr">→</span></button>' +
      (p.consult ? '<button type="button" class="tp-link" data-call>Book a free intro call</button>' : '<a class="tp-link" href="#program">See the program</a>') + '</div>' +
      (!sample ? '<p class="tp-hero__then">' + T.money(p.course.price) + ' a month when memberships open. Free to join the list.</p>' : Number(p.course.trial) > 0 && !member() ? '<p class="tp-hero__then">Then ' + T.money(p.course.price) + ' a month. Cancel anytime.</p>' : '');
    var tags = p.specialties.length ? '<ul class="tp-tags">' + p.specialties.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '';
    if (lay === 'split') return '<section class="tp-hero tp-hero--split" id="top"><div class="container tp-split"><div class="tp-split__pic">' + photo('tp-split__img') + '</div><div class="tp-split__text">' + who + '<h1 class="tp-split__name">' + esc(p.name || 'Your name') + '</h1>' + line + cta + tags + '</div></div></section>';
    if (lay === 'minimal') return '<section class="tp-hero tp-hero--min" id="top"><div class="container tp-min">' + photo('tp-min__img') + who + '<h1 class="tp-min__line">' + esc(p.headline || 'Your one line promise goes here.') + '</h1><p class="tp-min__name">with ' + esc(p.name || 'Your name') + '</p>' + cta + tags + '</div></section>';
    return '<section class="tp-hero" id="top"><div class="tp-hero__photo">' + photo('tp-hero__img') + '</div><div class="container"><div class="tp-hero__text">' + who +
      '<h1 class="tp-hero__name" style="--len:' + Math.max(4, Math.max.apply(null, words.map(function (w) { return w.length; }))) + '">' + words.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join(' ') + '</h1>' + line + cta + tags + '</div></div></section>';
  }

  var BLOCKS = {
    program: function () {
      var c = p.course, ls = T.lessons(c), n = 0;
      return '<section class="tp-score" aria-label="Program at a glance"><dl class="container"><div><dd>' + T.money(c.price) + '</dd><dt>A month</dt></div><div><dd>' + ls.length + '</dd><dt>' + (ls.length === 1 ? 'Session' : 'Sessions') + ' now</dt></div><div><dd>' + T.minutes(c) + '</dd><dt>Minutes of video</dt></div><div class="tp-score__lvl"><dd>' + esc(c.level) + '</dd><dt>Level</dt></div></dl></section>' +
        '<section class="tp-course" id="program"><div class="container tp-course__grid"><div class="tp-course__main"><p class="tp-kick">The membership</p><h2 class="tr-h2">' + esc(c.title || 'Your program name') + '</h2>' +
        '<p class="tp-course__blurb">' + esc(c.blurb || 'Say who it is for and what members get each month.') + '</p><p class="tp-inside"><a class="tp-link" href="#inside">Look inside the member area →</a></p>' +
        '<div class="tp-mods">' + c.modules.map(function (m, i) {
          return '<details' + (i === 0 ? ' open' : '') + '><summary><span>' + esc(m.title || 'Untitled block') + '</span><small>' + m.lessons.length + (m.lessons.length === 1 ? ' session' : ' sessions') + '</small></summary><ol>' + m.lessons.map(function (l) {
            var free = n++ === 0; return '<li><span>' + esc(l.t || 'Untitled session') + '</span>' + (free && (sample || l.v) ? '<button type="button" class="tp-peek" data-peek>Watch free</button>' : '<small>' + esc(l.m) + ' min</small>') + '</li>'; }).join('') + '</ol></details>'; }).join('') + '</div></div>' +
        '<aside class="tp-buy" aria-label="Membership price"><div class="tp-buy__card"><p class="tp-buy__price">' + T.money(c.price) + '<small>/month</small></p><p class="tp-buy__note">' + (Number(c.trial) > 0 ? 'First ' + c.trial + ' days free. ' : '') + (sample ? 'Billed monthly. Cancel anytime.' : 'Billed monthly once memberships open. Nothing to pay now.') + '</p>' +
        '<button type="button" class="btn btn--ink btn--lg btn--block" data-access>' + join() + ' <span class="arr">→</span></button><ul>' + c.includes.filter(Boolean).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></aside></div></section>';
    },
    consult: function () {
      return '<section class="tp-consult" id="consult"><div class="container tp-consult__grid"><div><p class="tp-kick">Free 20 minute intro call</p><h2 class="tr-h2">Not sure where to start? Talk to ' + esc(first()) + '.</h2>' +
        '<p>Ask for a short video call. You’ll talk through your week, your training and your sleep, and leave with a starting plan. If DOCO strips fit your routine, ' + esc(first()) + ' will tell you which ones and why.</p>' +
        '<button type="button" class="btn btn--lg tp-cta" data-call>Pick a time <span class="arr">→</span></button></div>' +
        '<ol class="tp-consult__steps"><li><b>Answer three questions</b><span>Your goal, your schedule, what you’ve tried.</span></li><li><b>Pick a time</b><span>Video call, about 20 minutes.</span></li><li><b>Leave with a plan</b><span>Your first week, written down.</span></li></ol></div></section>';
    },
    inperson: function () {
      var ip = p.inperson;
      return '<section class="tp-ip" id="inperson"><div class="container"><p class="tp-kick">In-person training</p><h2 class="tr-h2">Train with ' + esc(first()) + ' in person</h2>' +
        (ip.area ? '<p class="tp-ip__where"><b>Where:</b> ' + esc(ip.area) + '</p>' : '') +
        '<div class="tp-ip__grid"><div class="tp-ip__card"><p class="tp-ip__name">Single session</p><p class="tp-ip__price">' + T.money(ip.single) + '</p><p>' + esc(ip.length) + ' minutes, one on one. Good for a first session or a form check.</p><button type="button" class="btn btn--light btn--block" data-ip="single">Book a session</button></div>' +
        '<div class="tp-ip__card is-best"><span class="tp-ip__tag">Best value</span><p class="tp-ip__name">In person monthly</p><p class="tp-ip__price">' + T.money(ip.monthly) + '<small>/month</small></p><p>Four ' + esc(ip.length) + ' minute sessions a month, plus the online program. Cancel anytime.</p><button type="button" class="btn btn--ink btn--block" data-ip="monthly">Start in person monthly</button></div></div>' +
        '<p class="tp-ip__fine">Nothing is charged when you send a request. ' + esc(first()) + ' confirms the time, place and payment with you.</p></div></section>';
    },
    about: function () {
      return '<section class="tp-about" id="about"><div class="container tp-about__grid">' + photo('tp-about__img') + '<div><p class="tp-kick">About</p><h2 class="tr-h2">Meet ' + esc(first()) + '</h2><p>' + esc(p.bio || 'Your story goes here. Who do you coach, how do you work, and what should a new member expect?') + '</p>' + (p.instagram ? '<p class="tp-about__ig">Instagram <b>' + esc(p.instagram) + '</b></p>' : '') + '</div></div></section>';
    }
  };

  function profile() {
    var order = T.order(p);
    document.title = (p.name || 'Your name') + ' · DOCO Trainer';
    paint();
    root.innerHTML = bar(order) + hero() + order.map(function (k) { return BLOCKS[k](); }).join('');
    railFill();
  }

  /* ---- the DOCO sidebar: small, on the side, never above the trainer ---- */
  function railFill() {
    var box = document.getElementById('tpRailPicks'), note = document.getElementById('tpRailNote');
    var picks = Object.keys(T.PRODUCTS).filter(function (k) { return k in p.picks; });
    if (box) box.innerHTML = picks.length ? '<p class="tp-rail__k">' + esc(first()) + '’s DOCO picks</p><ul class="tp-rail__picks">' + picks.map(function (k) {
      var x = T.PRODUCTS[k]; return '<li style="--p:' + x.color + '"><img src="' + x.box + '" alt="" width="40" height="64"><div><b>' + x.name + '</b>' + (p.picks[k] ? '<span>“' + esc(p.picks[k]) + '”</span>' : '<span>' + x.fact + '</span>') + '</div><button type="button" data-add="' + k + '" data-mode="once" aria-label="Add ' + x.name + ' to bag, ' + T.money(x.price) + '">+ ' + T.money(x.price) + '</button></li>'; }).join('') + '</ul>' +
      (p.code ? '<p class="tp-rail__code">Use code <b>' + esc(p.code) + '</b>' + (sample ? ' <small>Sample code, not active.</small>' : mine ? ' <small>Shows once DOCO turns it on.</small>' : '') + '</p>' : '') : '<p class="tp-rail__k">DOCO strips</p>';
    if (note) note.textContent = picks.length ? first() + ' is a DOCO affiliate and may earn a commission on orders from this page.' : '';
  }
  function railOpen(on) {
    document.body.classList.toggle('rail-open', on); if (railBtn) railBtn.setAttribute('aria-expanded', on);
    if (on) { var x = rail.querySelector('[data-rail-close]'); if (x) x.focus(); } else if (railBtn && matchMedia('(max-width:1100px)').matches) railBtn.focus();
  }
  if (railBtn) railBtn.addEventListener('click', function () { railOpen(!document.body.classList.contains('rail-open')); });
  if (rail) rail.addEventListener('click', function (e) { if (e.target.closest('[data-rail-close]') || e.target.closest('a')) railOpen(false); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.body.classList.contains('rail-open')) railOpen(false); });

  /* ---- member area ---- */
  var tourDone = [];
  function tour() { return location.hash === '#inside' && !member(); }
  function getDone() { return tour() ? tourDone.slice() : T.done(slug); }
  function putDone(d) { if (tour()) tourDone = d; else T.setDone(slug, d); }
  function player() {
    var c = p.course, ls = T.lessons(c), done = getDone(), tv = tour();
    if (!ls.length) { location.hash = ''; return; }
    lesson = Math.min(lesson, ls.length - 1);
    var got = done.filter(function (i) { return i < ls.length; }).length, pct = Math.round(got / ls.length * 100), n = 0, pick = Object.keys(p.picks)[0], x = T.PRODUCTS[pick];
    document.title = (c.title || 'Program') + ' · ' + (p.name || 'DOCO Trainer');
    paint();
    root.innerHTML = '<header class="tp-bar"><div class="container tp-bar__in"><a class="tp-bar__name" href="#program">← ' + esc(p.name || 'Your name') + '</a>' + (tv ? '<button type="button" class="tp-bar__cta" data-access>Join</button>' : '<span class="tp-bar__member">Member · ' + T.money(c.price) + '/mo</span>') + '</div></header>' +
      (tv ? '<p class="tl__tour"><span><b>Preview:</b> this is what members see. Click around; nothing is saved.</span><button type="button" class="btn btn--ink btn--sm" data-access>' + join() + '</button></p>' : '') +
      '<section class="tl"><div class="container"><div class="tl__top"><p class="tp-kick">' + esc(c.title || 'Your program') + '</p><div class="tl__prog"><span>' + got + ' of ' + ls.length + ' sessions done this month</span><i role="progressbar" aria-label="Program progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><b style="width:' + pct + '%"></b></i></div></div>' +
      '<div class="tl__grid"><div><div class="tl__screen' + (playing ? ' is-playing' : '') + '">' + (T.photo(p.photo) ? '<img src="' + esc(T.photo(p.photo)) + '" alt="">' : '') + '<button type="button" class="tl__play" data-play aria-label="' + (playing ? 'Pause' : 'Play') + ' session">' + (playing ? '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>' : '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true"><path d="M8 4.5v15l12-7.5z"/></svg>') + '</button><span class="tl__cap">' + (playing ? 'The session video plays here for members.' : esc(ls[lesson].m) + ' min session') + '</span></div>' +
      '<div class="tl__row"><h1 class="tl__title">' + esc(ls[lesson].t || 'Untitled session') + '</h1><button type="button" class="btn ' + (done.indexOf(lesson) > -1 ? 'btn--light' : 'btn--ink') + '" data-done>' + (done.indexOf(lesson) > -1 ? 'Done ✓' : lesson < ls.length - 1 ? 'Mark done, next session' : 'Finish this month') + '</button></div>' +
      '<p class="tl__notes">Coach notes, session sheets and links for this session show up here.</p>' +
      (x ? '<div class="tl__pick" style="--p:' + x.color + '"><img src="' + x.box + '" alt="" width="60" height="96"><div><b>' + esc(first()) + '’s pick: ' + x.name + '</b><span>' + (p.picks[pick] ? esc(p.picks[pick]) : x.fact) + '</span></div><button type="button" class="btn btn--ink btn--sm" data-add="' + pick + '" data-mode="once">Add to bag</button></div>' : '') + '</div>' +
      '<nav class="tl__list" aria-label="Sessions">' + c.modules.map(function (m) { return '<h2>' + esc(m.title || 'Untitled block') + '</h2><ol>' + m.lessons.map(function (l) { var i = n++, d = done.indexOf(i) > -1; return '<li><button type="button" data-lesson="' + i + '" class="' + (i === lesson ? 'is-on ' : '') + (d ? 'is-done' : '') + '"' + (i === lesson ? ' aria-current="true"' : '') + '><i aria-hidden="true">' + (d ? '✓' : i + 1) + '</i><span>' + esc(l.t || 'Untitled session') + (d ? '<em class="tr-sr"> done</em>' : '') + '</span><small>' + esc(l.m) + ' min</small></button></li>'; }).join('') + '</ol>'; }).join('') +
      (tv ? '<div class="tl__acct"><b>Like what you see?</b><span>' + T.money(c.price) + ' a month' + (Number(c.trial) > 0 ? ', first ' + c.trial + ' days free' : '') + '. Cancel anytime.</span><button type="button" class="btn btn--ink btn--sm" data-access>' + join() + '</button></div>' : '<div class="tl__acct"><b>Your membership</b><span>' + T.money(c.price) + ' a month' + (Number(c.trial) > 0 ? ', after your free days' : '') + '. Cancel anytime.</span><button type="button" class="tl__reset" data-lock>Cancel membership (resets this demo)</button></div>') + '</nav></div></div></section>';
    railFill();
  }

  function render() { if ((location.hash === '#learn' && member()) || location.hash === '#inside') player(); else profile(); }
  function open() {
    if (!sample) return joinList();
    if (member()) { location.hash = '#learn'; return; }
    var c = p.course, trial = Number(c.trial) > 0;
    dlg.innerHTML = '<form method="dialog" class="tp-dlg"><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><p class="tp-kick">Monthly membership</p><h2>' + esc(c.title || 'Your program name') + '</h2>' +
      '<p class="tp-dlg__price"><b>' + T.money(c.price) + '</b> a month' + (trial ? ', first ' + c.trial + ' days free' : '') + '</p>' +
      '<ul class="tp-dlg__list"><li>' + (trial ? 'Nothing is charged until day ' + (Number(c.trial) + 1) + '.' : 'Billed today, then every month.') + '</li><li>New sessions every month.</li><li>Cancel anytime from your member page.</li></ul>' +
      '<label class="tr-field">Email<input type="email" name="email" placeholder="you@example.com" autocomplete="off"></label><button type="submit" class="btn btn--ink btn--lg btn--block">' + (trial ? 'Start my free days' : 'Join for ' + T.money(c.price) + '/mo') + ' <span class="arr">→</span></button><p class="tp-dlg__mock">This is a sample page. Nothing is charged, sent or saved. Press the button to see the member area.</p></form>';
    dlg.showModal();
  }
  dlg.addEventListener('submit', function (e) {
    e.preventDefault();
    if (e.target.hasAttribute('data-joinform')) return joinDone(e.target);
    if (e.target.hasAttribute('data-callform')) return callDone(e.target);
    if (e.target.hasAttribute('data-ipform')) return ipDone(e.target);
    dlg.close(); T.setUnlocked(slug, true); lesson = 0; location.hash = '#learn';
  });
  // The trainer's own free intro call (separate from DOCO's specialist consult at /consult).
  var WHO = '<label class="tr-field">Your first name<input name="nm" autocomplete="given-name" maxlength="60"></label><label class="tr-field">Email<input name="em" type="email" autocomplete="email" maxlength="120" placeholder="you@example.com"></label><p class="tp-call__err" role="alert" hidden></p>';
  function fine() { return sample ? 'Sample page: nothing is booked, sent or charged.' : 'We share this with ' + esc(first()) + ' so they can reply. Nothing is charged. <a href="/privacy" target="_blank" rel="noopener">Privacy</a>'; }
  // Checks name and email, then sends. Sample pages and the trainer's own preview never send anything.
  function submit(f, body, done) {
    var err = f.querySelector('.tp-call__err'), btn = f.querySelector('[type=submit]');
    function bad(m, el) { err.textContent = m; err.hidden = false; if (el) el.focus(); }
    body.name = f.nm.value.trim(); body.email = f.em.value.trim(); body.slug = slug; err.hidden = true;
    if (!body.name) return bad('Add your first name.', f.nm);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.email)) return bad('Add an email that looks like you@example.com.', f.em);
    if (sample || mine || review) return done(body.name);
    btn.disabled = true;
    T.api('/requests', body).then(function () { done(body.name); }, function (ex) { btn.disabled = false; bad(ex.message); });
  }
  function finished(kick, title, text) {
    dlg.innerHTML = '<div class="tp-dlg"><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><p class="tp-kick">' + kick + '</p><h2>' + title + '</h2><p>' + text + '</p>' + (sample || mine || review ? '<p class="tp-dlg__mock">' + (sample ? 'Sample page' : 'Preview') + ': nothing was sent.</p>' : '') + '<button type="button" class="btn btn--ink btn--block" data-close>Done</button></div>';
  }
  function joinList() {
    var c = p.course;
    dlg.innerHTML = '<form class="tp-dlg tp-call" data-joinform novalidate><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><p class="tp-kick">Monthly membership</p><h2>' + esc(c.title || 'Your program name') + '</h2><p class="tp-dlg__price"><b>' + T.money(c.price) + '</b> a month' + (Number(c.trial) > 0 ? ', first ' + c.trial + ' days free' : '') + '</p><p>Memberships open soon. Join the list and we’ll email you when you can start. No card needed.</p>' + WHO +
      '<button type="submit" class="btn btn--ink btn--lg btn--block">Join the list <span class="arr">→</span></button><p class="tp-dlg__mock">' + fine() + '</p></form>';
    dlg.showModal();
  }
  function joinDone(f) { submit(f, { kind: 'join' }, function (nm) { finished('You’re on the list, ' + esc(nm), 'We’ll email you when it opens', esc(first()) + ' knows you’re interested. Nothing has been charged.'); }); }
  var callDays = [];
  for (var cd = 1; cd <= 5; cd++) callDays.push(new Date(Date.now() + cd * 86400000));
  function dayName(dt, long) { return dt.toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', day: 'numeric' }); }
  function call() {
    dlg.innerHTML = '<form class="tp-dlg tp-call" data-callform novalidate><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><p class="tp-kick">Free 20 minute intro call</p><h2>Talk to ' + esc(first()) + '</h2><p>A short video call about your goals and your week, to see if the program fits you.</p>' +
      '<fieldset><legend>Day</legend><div class="tp-call__opts">' + callDays.map(function (dt, i) { return '<label><input type="radio" name="day" value="' + i + '"' + (i ? '' : ' checked') + '><span>' + esc(dayName(dt)) + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<fieldset><legend>Time (Eastern)</legend><div class="tp-call__opts">' + ['7:00 am', '12:00 pm', '5:30 pm', '7:30 pm'].map(function (t, i) { return '<label><input type="radio" name="time" value="' + t + '"' + (i ? '' : ' checked') + '><span>' + t + '</span></label>'; }).join('') + '</div></fieldset>' +
      WHO +
      '<button type="submit" class="btn btn--ink btn--lg btn--block">Ask for this time <span class="arr">→</span></button><p class="tp-dlg__mock">' + fine() + '</p></form>';
    dlg.showModal();
  }
  // In-person training request.
  function inPerson(kind) {
    var ip = p.inperson, opt = function (n, v, label, on) { return '<label><input type="radio" name="' + n + '" value="' + esc(v) + '"' + (on ? ' checked' : '') + '><span>' + label + '</span></label>'; };
    dlg.innerHTML = '<form class="tp-dlg tp-call" data-ipform novalidate><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><p class="tp-kick">In-person training</p><h2>Train with ' + esc(first()) + '</h2>' + (ip.area ? '<p>' + esc(ip.area) + '</p>' : '') +
      '<fieldset><legend>Option</legend><div class="tp-call__opts">' + opt('kind', 'single', 'Single session · ' + T.money(ip.single), kind !== 'monthly') + opt('kind', 'monthly', '4 a month · ' + T.money(ip.monthly) + '/mo', kind === 'monthly') + '</div></fieldset>' +
      '<fieldset><legend>Where</legend><div class="tp-call__opts">' + opt('where', 'At ' + first() + '’s gym', 'At ' + esc(first()) + '’s gym', true) + opt('where', 'At your home or building gym', 'Your home or building gym') + opt('where', 'Outdoors', 'Outdoors') + '</div></fieldset>' +
      '<fieldset><legend>' + (kind === 'monthly' ? 'First session' : 'Day') + '</legend><div class="tp-call__opts">' + callDays.map(function (dt, i) { return opt('day', i, esc(dayName(dt)), !i); }).join('') + '</div></fieldset>' +
      '<fieldset><legend>Time (local)</legend><div class="tp-call__opts">' + ['6:00 am', '7:30 am', '12:00 pm', '5:30 pm', '7:00 pm'].map(function (t, i) { return opt('time', t, t, !i); }).join('') + '</div></fieldset>' +
      WHO +
      '<button type="submit" class="btn btn--ink btn--lg btn--block">Request this time <span class="arr">→</span></button><p class="tp-dlg__mock">' + fine() + '</p></form>';
    dlg.showModal();
  }
  function ipDone(f) {
    var monthly = f.kind.value === 'monthly', ip = p.inperson, dt = callDays[+f.day.value], when = dayName(dt, true) + ' at ' + f.time.value, where = f.where.value;
    submit(f, { kind: 'inperson', day: T.isoDay(dt), time: f.time.value, option: f.kind.value, where: where }, function (nm) {
      finished('Request sent, ' + esc(nm), esc(when), esc(where) + '. ' + (monthly ? 'In person monthly, ' + T.money(ip.monthly) + ' a month for four sessions. ' : 'Single session, ' + T.money(ip.single) + '. ') + esc(first()) + ' confirms the time, exact spot and payment with you by email.');
    });
  }
  function callDone(f) {
    var dt = callDays[+f.day.value], when = dayName(dt, true) + ' at ' + f.time.value + ' ET';
    submit(f, { kind: 'call', day: T.isoDay(dt), time: f.time.value }, function (nm) { finished('Request sent, ' + esc(nm), esc(when), esc(first()) + ' confirms by email and sends the video link.'); });
  }
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-access')) open();
    else if (b.hasAttribute('data-call')) call();
    else if (b.dataset.ip) inPerson(b.dataset.ip);
    else if (b.hasAttribute('data-peek')) peek();
    else if (b.hasAttribute('data-play')) { playing = !playing; player(); root.querySelector('[data-play]').focus(); }
    else if (b.dataset.lesson) { lesson = +b.dataset.lesson; playing = false; player(); if (matchMedia('(max-width:900px)').matches) scrollTo(0, 0); }
    else if (b.hasAttribute('data-done')) {
      var d = getDone(), i = d.indexOf(lesson), total = T.lessons(p.course).length;
      if (i > -1) d.splice(i, 1); else { d.push(lesson); if (lesson < total - 1) lesson++; }
      playing = false; putDone(d); player();
    } else if (b.hasAttribute('data-lock')) { T.setUnlocked(slug, false); T.setDone(slug, []); location.hash = '#program'; }
  });
  function peek() {
    var l = T.lessons(p.course)[0];
    if (!sample) { if (/^https:\/\//.test(l.v || '')) window.open(l.v, '_blank', 'noopener'); return; }
    dlg.innerHTML = '<div class="tp-dlg"><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><div class="tl__screen">' + (T.photo(p.photo) ? '<img src="' + esc(T.photo(p.photo)) + '" alt="">' : '') + '<span class="tl__cap">Your free preview video goes here</span></div><h2>' + esc(l.t) + '</h2><p>Anyone can watch the first session before they join.</p><button type="button" class="btn btn--ink btn--block" data-go>' + join() + ' <span class="arr">→</span></button></div>';
    dlg.querySelector('[data-go]').addEventListener('click', function () { dlg.close(); open(); });
    dlg.showModal();
  }
  addEventListener('hashchange', function () { playing = false; var learn = location.hash === '#learn' || location.hash === '#inside'; render(); if (learn) scrollTo(0, 0); else { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); } });
  if (sample || review) { var tag = document.createElement('p'); tag.className = 'tr-mock'; tag.textContent = sample ? 'Sample page' : 'Review copy, not public'; document.body.appendChild(tag); }
  addEventListener('storage', function (e) { if (e.key === T.KEY && slug === 'me') { p = T.get('me'); render(); } });
  function missing(msg) {
    document.title = 'Trainer page · DOCO'; if (railBtn) railBtn.hidden = true;
    root.innerHTML = '<section class="tp-gone"><div class="container"><h1 class="tr-h2">This trainer page isn’t available</h1><p>' + esc(msg) + '</p><a class="btn btn--ink" href="/trainer-directory">See all trainers</a></div></section>';
  }
  if (mine || sample) render();
  else {
    root.innerHTML = '<p class="tp-gone" role="status">Loading…</p>';
    T.api(review ? '/../admin/trainers/page/' + encodeURIComponent(slug) : '/page/' + encodeURIComponent(slug)).then(function (r) { p = T.upgrade(r.page); if (review) reviewBox(); render(); var el = location.hash && document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }, function (ex) { missing(ex.status === 404 ? 'The link may be old, or the page is taking a break.' : ex.message); });
  }
  // The reviewer sees every session's video link in one list.
  function reviewBox() {
    var box = document.createElement('details'); box.className = 'tp-review'; box.open = true;
    box.innerHTML = '<summary>Videos to check</summary><ol>' + T.lessons(p.course).map(function (l) { return '<li>' + esc(l.t || 'Untitled') + ': ' + (/^https:\/\//.test(l.v || '') ? '<a href="' + esc(l.v) + '" target="_blank" rel="noopener noreferrer">' + esc(l.v) + '</a>' : 'no video') + '</li>'; }).join('') + '</ol>';
    root.parentNode.insertBefore(box, root);
  }
}());
