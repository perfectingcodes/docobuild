/* 12 Days of DOCO Deals: live schedule from /api/christmas, countdown, doors, today's deal, email list. */
(function () {
  'use strict';
  var FALLBACK_FIRST = Date.UTC(2026, 11, 14, 14, 0, 0), DAY = 86400000;
  var count = document.getElementById('xmasCount'), doors = document.getElementById('xmasDoors'), today = document.getElementById('xmasToday'), kicker = document.getElementById('xmasKicker'), lead = document.getElementById('xmasLead'), bar = document.getElementById('xmasBar');
  var data = null, offset = 0, shownDay = null;
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function now() { return Date.now() + offset; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function dateLabel(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  function units(ms) { ms = Math.max(0, ms); return { d: Math.floor(ms / DAY), h: Math.floor(ms % DAY / 3600000), m: Math.floor(ms % 3600000 / 60000), s: Math.floor(ms % 60000 / 1000) }; }
  function setCount(ms, label) {
    if (!count) return; var u = units(ms);
    count.querySelector('[data-u="d"]').textContent = pad(u.d); count.querySelector('[data-u="h"]').textContent = pad(u.h);
    count.querySelector('[data-u="m"]').textContent = pad(u.m); count.querySelector('[data-u="s"]').textContent = pad(u.s);
    if (lead) lead.textContent = label;
  }
  function current() {
    var list = data ? data.doors : [], t = now();
    for (var i = 0; i < list.length; i++) if (t >= list[i].opensAt && t < list[i].closesAt) return list[i];
    return null;
  }
  function tick() {
    var t = now(), list = data ? data.doors : null;
    if (!list) { setCount(FALLBACK_FIRST - t, 'The first door opens in'); return; }
    var live = current(), day = live ? live.day : 0;
    if (shownDay !== null && shownDay !== day) { shownDay = day; load(); }
    var left = live && today ? today.querySelector('[data-left]') : null;
    if (left) { var u = units(live.closesAt - t); left.textContent = u.h + 'h ' + pad(u.m) + 'm ' + pad(u.s) + 's'; }
    if (live) { setCount(live.closesAt - t, 'Day ' + live.day + ' is open. Next door opens in'); return; }
    var next = null; for (var i = 0; i < list.length; i++) if (t < list[i].opensAt) { next = list[i]; break; }
    if (next) setCount(next.opensAt - t, next.day === 1 ? 'Day 1 opens in' : 'Day ' + next.day + ' opens in');
    else { setCount(0, 'The twelve days are done. Thank you.'); }
  }
  function render() {
    var list = data.doors, live = current(), t = now();
    shownDay = live ? live.day : 0;
    if (kicker) kicker.textContent = live ? 'Holiday 2026 · Day ' + live.day + ' of 12 is live' : t < list[0].opensAt ? 'Holiday 2026 · Day 1 opens ' + (list[0].opensAt - t < DAY ? 'tomorrow, 9am ET' : dateLabel(list[0].date)) : 'Holiday 2026';
    if (today) {
      if (live && live.deal) {
        var href = live.deal.link || '/shop';
        today.hidden = false;
        today.classList.remove('xmas-today--wait'); today.classList.toggle('has-img', !!live.deal.image); today.innerHTML = (live.deal.image ? '<img class="xmas-today__img" src="' + esc(live.deal.image) + '" alt="" width="880" height="1168">' : '') + '<div class="xmas-today__body"><p class="xmas-today__k">Today’s deal · Day ' + live.day + ' of 12</p><h2 class="xmas-today__t">' + esc(live.deal.title) + '</h2>' + (live.deal.text ? '<p class="xmas-today__p">' + esc(live.deal.text) + '</p>' : '') + '<a class="btn btn--solid btn--lg" href="' + esc(href) + '"' + (href === '#quiz' ? ' data-quiz-open' : '') + '>' + esc(live.deal.cta || 'Shop today’s deal') + ' <span class="arr">→</span></a><p class="xmas-today__ends"><span>Ends in</span> <b data-left></b></p></div>';
        if (bar) { bar.hidden = false; bar.querySelector('b').textContent = live.deal.title; bar.href = href; if (href === '#quiz') bar.setAttribute('data-quiz-open', ''); else bar.removeAttribute('data-quiz-open'); }
      } else if (live) {
        today.hidden = false; today.classList.remove('has-img', 'xmas-today--wait'); today.innerHTML = '<p class="xmas-today__k">Day ' + live.day + ' of 12</p><h2 class="xmas-today__t">Today’s deal drops this morning.</h2><p class="xmas-today__p">We post it here, on Instagram and by email the moment it opens.</p><a class="btn btn--solid btn--lg" href="/shop">Shop the formulas <span class="arr">→</span></a>';
      } else {
        var nxt = null; for (var k = 0; k < list.length; k++) if (t < list[k].opensAt) { nxt = list[k]; break; }
        today.hidden = false; today.classList.remove('has-img'); today.classList.add('xmas-today--wait');
        today.innerHTML = nxt
          ? '<div class="xmas-today__body"><p class="xmas-today__k">Day ' + nxt.day + ' of 12 \u00b7 ' + (nxt.opensAt - t < DAY ? 'opens tomorrow, 9am ET' : 'opens ' + dateLabel(nxt.date) + ', 9am ET') + '</p><h2 class="xmas-today__t">The first deal lands here.</h2><p class="xmas-today__p">Every deal covers all four formulas and the bundles. Join the list and it reaches your inbox the moment the door opens.</p><div class="xmas-today__acts"><a class="btn btn--solid btn--lg" href="#list">Get each deal first <span class="arr">\u2192</span></a><a class="btn btn--light" href="/shop">Shop the formulas</a></div></div>'
          : '<div class="xmas-today__body"><p class="xmas-today__k">The twelve days are done</p><h2 class="xmas-today__t">Thank you for doing more with us.</h2><div class="xmas-today__acts"><a class="btn btn--solid btn--lg" href="/shop">Shop the formulas <span class="arr">\u2192</span></a></div></div>';
      }
    }
    if (doors) {
      doors.innerHTML = list.map(function (x) {
        var lock = x.state === 'locked', isToday = x.state === 'today';
        var icon = lock ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>' : '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>';
        var body = lock ? '<span class="xmas-door__date">' + dateLabel(x.date) + '</span>'
          : x.deal ? '<span class="xmas-door__deal">' + esc(x.deal.title) + '</span><span class="xmas-door__date">' + (isToday ? 'Open now' : 'Closed ' + dateLabel(x.date)) + '</span>'
          : '<span class="xmas-door__date">' + (isToday ? 'Open now' : 'Opened ' + dateLabel(x.date)) + '</span>';
        var doorHref = x.deal && x.deal.link ? x.deal.link : '#today';
        var cta = isToday ? '<a class="xmas-door__cta" href="' + esc(doorHref) + '"' + (doorHref === '#quiz' ? ' data-quiz-open' : '') + '>' + (x.deal ? 'Get it →' : 'See today’s deal →') + '</a>' : '';
        return '<li class="xmas-door xmas-door--' + x.state + '"><span class="xmas-door__lock" aria-hidden="true">' + icon + '</span><span class="xmas-door__n">' + x.day + '</span>' + body + cta + '</li>';
      }).join('');
    }
  }
  function load() {
    fetch('/api/christmas', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (d) {
      if (!d || !d.doors) throw new Error('no data');
      data = d; if (d.now) offset = d.now - Date.now(); render(); tick();
    }).catch(function () {
      data = { doors: Array.apply(null, Array(12)).map(function (_, i) { var o = FALLBACK_FIRST + i * DAY, t = Date.now(); return { day: i + 1, date: new Date(Date.UTC(2026, 11, 14 + i)).toISOString().slice(0, 10), opensAt: o, closesAt: o + DAY, state: t >= o + DAY ? 'past' : t >= o ? 'today' : 'locked', deal: null }; }) };
      render(); tick();
    });
  }
  tick(); setInterval(tick, 1000); load(); setInterval(load, 5 * 60000);

  var form = document.getElementById('xmasForm');
  if (form) {
    var status = form.querySelector('.xmas-form__status'), input = form.querySelector('input[type="email"]');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var email = (input.value || '').trim();
      status.classList.remove('is-err');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { status.textContent = 'Please enter a valid email.'; status.classList.add('is-err'); input.focus(); return; }
      var btn = form.querySelector('button'); btn.disabled = true; status.textContent = 'Adding you…';
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, source: 'christmas' }) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Something went wrong'); return d; }); })
        .then(function (d) { form.classList.add('is-done'); status.textContent = 'You’re on the list. Each deal lands in your inbox the morning it opens' + (d.code ? ', and ' + d.code + ' takes 10% off your first box today.' : '.'); })
        .catch(function (ex) { status.textContent = ex.message; status.classList.add('is-err'); btn.disabled = false; });
    });
  }
})();
