/* 12 Days of DOCO Deals: countdown, calendar doors, email list. Door times are 9:00 AM Eastern (UTC-5). */
(function () {
  'use strict';
  var FIRST = Date.UTC(2026, 11, 13, 14, 0, 0); // Dec 13, 9am ET
  var DAY = 86400000, YEAR = 2026;
  var count = document.getElementById('xmasCount'), doors = document.getElementById('xmasDoors');
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function tick() {
    if (!count) return;
    var left = FIRST - Date.now();
    if (left <= 0) {
      count.classList.add('is-live');
      var liveDay = Math.min(12, Math.floor((Date.now() - FIRST) / DAY) + 1);
      count.innerHTML = '<div class="xmas-count__unit" style="max-width:none;flex:none;padding:12px 18px"><b>Day ' + liveDay + '</b><span>' + (liveDay >= 12 ? 'Final deal is live' : 'Deal ' + liveDay + ' is live today') + '</span></div>';
      return;
    }
    var d = Math.floor(left / DAY), h = Math.floor(left % DAY / 3600000), m = Math.floor(left % 3600000 / 60000), s = Math.floor(left % 60000 / 1000);
    count.querySelector('[data-u="d"]').textContent = pad(d); count.querySelector('[data-u="h"]').textContent = pad(h);
    count.querySelector('[data-u="m"]').textContent = pad(m); count.querySelector('[data-u="s"]').textContent = pad(s);
  }
  tick(); setInterval(tick, 1000);

  if (doors) {
    var now = Date.now(), html = '';
    for (var i = 1; i <= 12; i++) {
      var opens = FIRST + (i - 1) * DAY, closes = opens + DAY, date = new Date(Date.UTC(YEAR, 11, 12 + i));
      var label = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
      var state = now >= opens && now < closes ? 'today' : now >= closes ? 'open' : 'locked';
      var icon = state === 'locked'
        ? '<svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'
        : '<svg viewBox="0 0 24 24"><path d="m5 12 5 5L20 7"/></svg>';
      html += '<li class="xmas-door xmas-door--' + state + '"><span class="xmas-door__lock" aria-hidden="true">' + icon + '</span><span class="xmas-door__n">' + i + '</span><span class="xmas-door__date">' + (state === 'today' ? 'Open now' : state === 'open' ? 'Opened ' + label : label) + '</span>' +
        (state === 'today' ? '<a class="xmas-door__cta" href="/shop">See today’s deal →</a>' : '') + '</li>';
    }
    doors.innerHTML = html;
  }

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
        .then(function (d) { form.classList.add('is-done'); status.textContent = 'You’re on the list. Every deal lands in your inbox the morning it opens' + (d.code ? ', and ' + d.code + ' takes 10% off your first box today.' : '.'); })
        .catch(function (ex) { status.textContent = ex.message; status.classList.add('is-err'); btn.disabled = false; });
    });
  }
})();
