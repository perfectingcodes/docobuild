/* DOCO Trainers MOCK-UP: one trainer's public page, course access and course player. */
(function () {
  'use strict';
  var T = window.DocoTrainers, root = document.getElementById('trainerRoot'), dlg = document.getElementById('accessDialog');
  if (!T || !root) return;
  var esc = T.esc, qs = new URLSearchParams(location.search), slug = T.SAMPLES[qs.get('t')] ? qs.get('t') : qs.get('t') === 'me' || qs.get('preview') ? 'me' : 'maya';
  var preview = qs.get('preview') === '1', p = T.get(slug), lesson = 0, playing = false;
  if (preview) document.body.classList.add('is-preview');

  function first() { return (p.name || 'Your name').split(' ')[0]; }
  function ctaLabel() { return T.unlocked(slug) ? 'Open my course' : p.course.access === 'free' ? 'Start free' : p.course.access === 'box' ? 'Unlock with a box' : 'Get the course'; }
  function photo(cls) { var s = T.photo(p.photo); return s ? '<img class="' + cls + '" src="' + esc(s) + '" alt="' + esc(p.name || 'Trainer') + '">' : '<span class="' + cls + ' tp-initials" aria-hidden="true">' + esc(T.initials(p.name)) + '</span>'; }

  function profile() {
    var c = p.course, ls = T.lessons(c), n = 0, th = T.THEMES[T.theme(p)];
    var picks = Object.keys(T.PRODUCTS).filter(function (k) { return k in p.picks; });
    var words = (p.name || 'Your name').trim().split(/\s+/);
    document.title = (p.name || 'Your name') + ' · DOCO Trainer';
    root.dataset.theme = T.theme(p); if (p.course.access === 'box') root.dataset.word = '1'; else delete root.dataset.word; root.classList.toggle('is-mono', p.mono === true); root.style.setProperty('--c', th.bg); root.style.setProperty('--on', th.fg);
    root.innerHTML =
      '<section class="tp-hero"><div class="tp-hero__photo">' + photo('tp-hero__img') + '</div><div class="container"><div class="tp-hero__text">' +
      '<p class="tp-hero__who">DOCO Trainer' + (p.city ? ' / ' + esc(p.city) : '') + '</p>' +
      '<h1 class="tp-hero__name" style="--len:' + Math.max(4, Math.max.apply(null, words.map(function (w) { return w.length; }))) + '">' + words.map(function (w) { return '<span>' + esc(w) + '</span>'; }).join(' ') + '</h1><p class="tp-hero__line">' + esc(p.headline || 'Your one line promise goes here.') + '</p>' +
      '<div class="tp-hero__cta"><button type="button" class="btn btn--lg tp-cta" data-access>' + ctaLabel() + ' <span class="arr">→</span></button>' + (picks.length ? '<a class="tp-link" href="#picks">See my DOCO picks</a>' : '') + '</div>' +
      (p.specialties.length ? '<ul class="tp-tags">' + p.specialties.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' : '') + '</div></div></section>' +
      '<section class="tp-score" aria-label="Course at a glance"><dl class="container"><div><dd>' + esc(c.weeks) + '</dd><dt>' + (Number(c.weeks) === 1 ? 'Week' : 'Weeks') + '</dt></div><div><dd>' + ls.length + '</dd><dt>' + (ls.length === 1 ? 'Lesson' : 'Lessons') + '</dt></div><div><dd>' + T.minutes(c) + '</dd><dt>Minutes of video</dt></div><div class="tp-score__lvl"><dd>' + esc(c.level) + '</dd><dt>Level</dt></div></dl></section>' +

      '<section class="tp-course" id="course"><div class="container tp-course__grid"><div class="tp-course__main"><h2 class="tr-h2">' + esc(c.title || 'Your course title') + '</h2>' +
      '<p class="tp-course__blurb">' + esc(c.blurb || 'Describe who the course is for and what they will be able to do at the end.') + '</p>' +
      '<div class="tp-mods">' + c.modules.map(function (m, i) {
        return '<details' + (i === 0 ? ' open' : '') + '><summary><span>' + esc(m.title || 'Untitled section') + '</span><small>' + m.lessons.length + (m.lessons.length === 1 ? ' lesson' : ' lessons') + '</small></summary><ol>' + m.lessons.map(function (l) {
          var free = n++ === 0; return '<li><span>' + esc(l.t || 'Untitled lesson') + '</span>' + (free ? '<button type="button" class="tp-peek" data-peek>Watch free</button>' : '<small>' + esc(l.m) + ' min</small>') + '</li>'; }).join('') + '</ol></details>'; }).join('') + '</div></div>' +
      '<aside class="tp-buy"><div class="tp-buy__card"><p class="tp-buy__price">' + esc(T.accessLabel(c)) + '</p><p class="tp-buy__note">' + (c.access === 'paid' ? 'One payment. Keep it for good.' : c.access === 'box' ? 'Order any box from this page and the course opens.' : 'No payment needed.') + '</p>' +
      '<button type="button" class="btn btn--ink btn--lg btn--block" data-access>' + ctaLabel() + ' <span class="arr">→</span></button><ul>' + c.includes.filter(Boolean).map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul></div></aside></div></section>' +

      (picks.length ? '<section class="tp-picks" id="picks"><div class="container"><div class="tp-picks__head"><h2 class="tr-h2">What ' + esc(first()) + ' keeps in the bag</h2><p>Example code <b>' + esc(p.code || 'YOURCODE') + '</b> for 15% off. It is not active in this mock-up.</p></div><ul class="tp-picks__list">' + picks.map(function (k) {
        var x = T.PRODUCTS[k]; return '<li style="--p:' + x.color + '"><a href="/product?sku=' + k + '" class="tp-pick__img"><img src="' + x.img + '" alt="DOCO ' + x.name + '" loading="lazy" width="900" height="884"></a><div class="tp-pick__body"><h3>' + x.name + '</h3><p class="tp-pick__fact">' + x.fact + '</p>' + (p.picks[k] ? '<p class="tp-pick__note">' + esc(p.picks[k]) + '</p>' : '') + '<div class="tp-pick__buy"><b>' + T.money(x.price) + '</b><button type="button" class="btn btn--ink btn--sm" data-add="' + k + '" data-mode="once">Add to bag</button></div></div></li>'; }).join('') +
        '</ul><p class="tp-disclose">' + esc(first()) + ' is a DOCO affiliate and may earn a commission when you order through this page. These statements have not been evaluated by the Food and Drug Administration. These products are not intended to diagnose, treat, cure, or prevent any disease.</p></div></section>' : '') +

      '<section class="tp-about"><div class="container tp-about__grid">' + photo('tp-about__img') + '<div><h2 class="tr-h2">About ' + esc(first()) + '</h2><p>' + esc(p.bio || 'Your story goes here. Who do you coach, how do you work, and what should a new client expect?') + '</p>' + (p.instagram ? '<p class="tp-about__ig">Instagram <b>' + esc(p.instagram) + '</b></p>' : '') + '</div></div></section>';
  }

  function player() {
    var c = p.course, ls = T.lessons(c), done = T.done(slug), th = T.THEMES[T.theme(p)];
    if (!ls.length) { location.hash = ''; return; }
    lesson = Math.min(lesson, ls.length - 1);
    var got = done.filter(function (i) { return i < ls.length; }).length, pct = Math.round(got / ls.length * 100), n = 0, pick = Object.keys(p.picks)[0], x = T.PRODUCTS[pick];
    document.title = (c.title || 'Course') + ' · ' + (p.name || 'DOCO Trainer');
    root.dataset.theme = T.theme(p); if (p.course.access === 'box') root.dataset.word = '1'; else delete root.dataset.word; root.classList.toggle('is-mono', p.mono === true); root.style.setProperty('--c', th.bg); root.style.setProperty('--on', th.fg);
    root.innerHTML = '<section class="tl"><div class="container"><div class="tl__top"><a class="tp-link" href="#course">← ' + esc(first()) + '’s page</a><div class="tl__prog"><span>' + got + ' of ' + ls.length + ' lessons done</span><i role="progressbar" aria-label="Course progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + pct + '"><b style="width:' + pct + '%"></b></i></div></div>' +
      '<div class="tl__grid"><div><div class="tl__screen' + (playing ? ' is-playing' : '') + '">' + (T.photo(p.photo) ? '<img src="' + esc(T.photo(p.photo)) + '" alt="">' : '') + '<button type="button" class="tl__play" data-play aria-label="' + (playing ? 'Pause' : 'Play') + ' lesson">' + (playing ? '<svg viewBox="0 0 24 24" width="30" height="30" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>' : '<svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor"><path d="M8 4.5v15l12-7.5z"/></svg>') + '</button><span class="tl__cap">' + (playing ? 'Playing sample. Your lesson video goes here.' : esc(ls[lesson].m) + ' min lesson') + '</span></div>' +
      '<div class="tl__row"><h1 class="tl__title">' + esc(ls[lesson].t || 'Untitled lesson') + '</h1><button type="button" class="btn ' + (done.indexOf(lesson) > -1 ? 'btn--light' : 'btn--ink') + '" data-done>' + (done.indexOf(lesson) > -1 ? 'Done ✓' : lesson < ls.length - 1 ? 'Mark done, next lesson' : 'Finish the course') + '</button></div>' +
      '<p class="tl__notes">Coach notes, session sheets and links for this lesson show up here.</p>' +
      (x ? '<div class="tl__pick" style="--p:' + x.color + '"><img src="' + x.box + '" alt="" width="60" height="96"><div><b>' + esc(first()) + '’s pick: ' + x.name + '</b><span>' + (p.picks[pick] ? esc(p.picks[pick]) : x.fact) + '</span></div><button type="button" class="btn btn--ink btn--sm" data-add="' + pick + '" data-mode="once">Add to bag</button></div>' : '') + '</div>' +
      '<nav class="tl__list" aria-label="Lessons">' + c.modules.map(function (m) { return '<h2>' + esc(m.title || 'Untitled section') + '</h2><ol>' + m.lessons.map(function (l) { var i = n++, d = done.indexOf(i) > -1; return '<li><button type="button" data-lesson="' + i + '" class="' + (i === lesson ? 'is-on ' : '') + (d ? 'is-done' : '') + '"' + (i === lesson ? ' aria-current="true"' : '') + '><i aria-hidden="true">' + (d ? '✓' : i + 1) + '</i><span>' + esc(l.t || 'Untitled lesson') + (d ? '<em class="tr-sr"> done</em>' : '') + '</span><small>' + esc(l.m) + ' min</small></button></li>'; }).join('') + '</ol>'; }).join('') +
      '<button type="button" class="tl__reset" data-lock>Reset this demo</button></nav></div></div></section>';
  }

  function render() { if (location.hash === '#learn' && T.unlocked(slug)) player(); else profile(); }
  function open() {
    if (T.unlocked(slug)) { location.hash = '#learn'; return; }
    var c = p.course, paid = c.access === 'paid', box = c.access === 'box';
    dlg.innerHTML = '<form method="dialog" class="tp-dlg"><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><h2>' + esc(c.title || 'Your course title') + '</h2><p>' + (paid ? 'One payment of <b>' + T.money(c.price) + '</b>, then every lesson opens.' : box ? 'Order any DOCO box and every lesson opens.' : 'Tell us where to send your access link.') + '</p>' +
      (box ? '<div class="tp-dlg__boxes">' + Object.keys(T.PRODUCTS).map(function (k, i) { var x = T.PRODUCTS[k]; return '<label><input type="radio" name="box" value="' + k + '"' + (i === 0 ? ' checked' : '') + '><span><img src="' + x.box + '" alt="" width="60" height="96">' + x.name + '</span></label>'; }).join('') + '</div>' : '') +
      '<label class="tr-field">Email<input type="email" name="email" placeholder="you@example.com" autocomplete="off"></label><button type="submit" class="btn btn--ink btn--lg btn--block">' + (paid ? 'Pay ' + T.money(c.price) + ' and start' : box ? 'Order and start' : 'Start the course') + ' <span class="arr">→</span></button><p class="tp-dlg__mock">This is a mock-up. Nothing is charged, ordered, sent or saved. Press the button to see the course.</p></form>';
    dlg.showModal();
  }
  dlg.addEventListener('submit', function (e) { e.preventDefault(); dlg.close(); T.setUnlocked(slug, true); lesson = 0; location.hash = '#learn'; });
  dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.hasAttribute('data-access')) open();
    else if (b.hasAttribute('data-peek')) peek();
    else if (b.hasAttribute('data-play')) { playing = !playing; player(); root.querySelector('[data-play]').focus(); }
    else if (b.dataset.lesson) { lesson = +b.dataset.lesson; playing = false; player(); if (matchMedia('(max-width:900px)').matches) scrollTo(0, 0); }
    else if (b.hasAttribute('data-done')) {
      var d = T.done(slug), i = d.indexOf(lesson), total = T.lessons(p.course).length;
      if (i > -1) d.splice(i, 1); else { d.push(lesson); if (lesson < total - 1) lesson++; }
      playing = false; T.setDone(slug, d); player();
    } else if (b.hasAttribute('data-lock')) { T.setUnlocked(slug, false); T.setDone(slug, []); location.hash = '#course'; }
  });
  function peek() {
    var l = T.lessons(p.course)[0];
    dlg.innerHTML = '<div class="tp-dlg"><button type="button" class="tp-dlg__x" data-close aria-label="Close">×</button><div class="tl__screen">' + (T.photo(p.photo) ? '<img src="' + esc(T.photo(p.photo)) + '" alt="">' : '') + '<span class="tl__cap">Your free preview video goes here</span></div><h2>' + esc(l.t) + '</h2><p>Anyone can watch the first lesson before they sign up.</p><button type="button" class="btn btn--ink btn--block" data-go>' + ctaLabel() + ' <span class="arr">→</span></button></div>';
    dlg.querySelector('[data-go]').addEventListener('click', function () { dlg.close(); open(); });
    dlg.showModal();
  }
  addEventListener('hashchange', function () { playing = false; var learn = location.hash === '#learn'; render(); if (learn) scrollTo(0, 0); else { var el = document.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); } });
  addEventListener('storage', function (e) { if (e.key === T.KEY && slug === 'me') { p = T.get('me'); render(); } });
  render();
}());
