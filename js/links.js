/* DOCO link in bio: shows today's 12 Days deal from /api/christmas at the top, with code copy and an ends-in timer. */
(function () {
  'use strict';
  var box = document.getElementById('lkDeal'), xmasRow = document.getElementById('lkXmas'), timer = null, offset = 0;
  var UTM = 'utm_source=linkinbio&utm_medium=social&utm_campaign=12days';
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function tag(href) { if (!href || href.charAt(0) === '#') return '/christmas?' + UTM + (href || ''); if (!/^\//.test(href)) return href; var h = href.split('#'); return h[0] + (h[0].indexOf('?') < 0 ? '?' : '&') + UTM + (h[1] ? '#' + h[1] : ''); }
  function left(ms) { ms = Math.max(0, ms); var h = Math.floor(ms / 3600000), m = Math.floor(ms % 3600000 / 60000), s = Math.floor(ms % 60000 / 1000); return h + 'h ' + (m < 10 ? '0' : '') + m + 'm ' + (s < 10 ? '0' : '') + s + 's'; }
  function show(door) {
    var d = door.deal, code = (/\bcode\s+([A-Z0-9]{3,20})\b/.exec(d.text || '') || [])[1] || '';
    box.innerHTML = (d.image ? '<img class="lk-deal__img" src="' + esc(d.image) + '" alt="" width="880" height="550">' : '') +
      '<span class="lk-deal__badge">Today only</span><div class="lk-deal__body"><p class="lk-deal__k">Today’s deal · Day ' + door.day + ' of 12</p>' +
      '<h1 class="lk-deal__t">' + esc(d.title) + '</h1>' + (d.text ? '<p class="lk-deal__p">' + esc(d.text) + '</p>' : '') +
      (code ? '<div class="lk-code"><span>Code</span><b>' + esc(code) + '</b><button type="button" data-copy="' + esc(code) + '">Copy</button></div>' : '') +
      '<a class="lk-deal__cta" href="' + esc(tag(d.link)) + '">' + esc(d.cta || 'Shop today’s deal') + ' <span aria-hidden="true">→</span></a>' +
      '<p class="lk-deal__ends">Ends in <b data-left></b></p></div>';
    box.hidden = false;
    var out = box.querySelector('[data-left]'), btn = box.querySelector('[data-copy]');
    clearInterval(timer);
    timer = setInterval(function () { var ms = door.closesAt - (Date.now() + offset); out.textContent = left(ms); if (ms <= 0) { clearInterval(timer); load(); } }, 1000);
    out.textContent = left(door.closesAt - (Date.now() + offset));
    if (btn) btn.addEventListener('click', function () {
      var done = function () { btn.textContent = 'Copied'; setTimeout(function () { btn.textContent = 'Copy'; }, 2000); };
      if (navigator.clipboard) navigator.clipboard.writeText(code).then(done, done); else done();
    });
  }
  function load() {
    fetch('/api/christmas', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (data) {
      offset = (data.now || Date.now()) - Date.now();
      var doors = data.doors || [], today = doors.filter(function (x) { return x.state === 'today'; })[0];
      var over = doors.length && doors.every(function (x) { return x.state === 'past'; });
      if (over && xmasRow) xmasRow.hidden = true;
      if (today && today.deal) show(today); else box.hidden = true;
    }).catch(function () { box.hidden = true; });
  }
  load();
})();
