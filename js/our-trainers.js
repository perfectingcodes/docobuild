/* DOCO "Our trainers": approved, live trainers with a simple specialty filter. */
(function () {
  'use strict';
  var T = window.DocoTrainers, grid = document.getElementById('otGrid'), bar = document.getElementById('otFilter'), stack = document.getElementById('otStack');
  if (!T || !grid) return;
  var esc = T.esc, all = [], specs = ['All'], on = 'All';
  if (stack) stack.innerHTML = ['assets/hero-lifestyle.webp', 'assets/home/art-multi-portrait.webp', 'assets/lifestyle-desk.webp'].map(function (x) { return '<img src="' + x + '" alt="" width="880" height="1168">'; }).join('');
  function paint() {
    bar.innerHTML = specs.map(function (s) { return '<button type="button" data-spec="' + esc(s) + '" aria-pressed="' + (on === s) + '">' + esc(s) + '</button>'; }).join('');
    var list = all.filter(function (p) { return on === 'All' || p.specialties.indexOf(on) > -1; });
    grid.innerHTML = list.map(function (p) {
      var th = T.THEMES[T.theme(p)], url = '/trainer/' + p.slug;
      return '<li class="ot-card" style="--c:' + th.bg + ';--on:' + th.fg + '"><a class="ot-card__img" href="' + url + '" tabindex="-1" aria-hidden="true"><img src="' + esc(T.photo(p.photo)) + '" alt="" loading="lazy" width="880" height="1168"></a>' +
        '<div class="ot-card__body"><p class="ot-card__city">' + esc(p.city) + '</p><h3><a href="' + url + '">' + esc(p.name) + '</a></h3><p class="ot-card__line">' + esc(p.headline) + '</p>' +
        '<ul class="ot-card__tags">' + p.specialties.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
        '<p class="ot-card__price"><b>' + T.money(p.price) + '</b>/month' + (p.trial > 0 ? ' · ' + p.trial + ' days free' : '') + (p.inperson ? '<br>In person from ' + T.money(p.inperson.single) + ' a session' : '') + '</p>' +
        '<div class="ot-card__cta"><a class="btn btn--ink btn--sm" href="' + url + '">See ' + esc(p.name.split(' ')[0]) + '’s program</a>' + (p.consult ? '<a class="tp-link" href="' + url + '#consult">Free intro call</a>' : '') + '</div></div></li>';
    }).join('');
  }
  bar.addEventListener('click', function (e) { var b = e.target.closest('[data-spec]'); if (!b) return; on = b.dataset.spec; paint(); bar.querySelector('[data-spec="' + on + '"]').focus(); });
  T.api('').then(function (r) {
    all = r.trainers;
    if (!all.length) { bar.hidden = true; grid.innerHTML = '<li class="ot-empty">Our first trainers are on the way. Want a hand now? <a href="/consult">Book a free DOCO consult</a>.</li>'; return; }
    all.forEach(function (p) { p.specialties.forEach(function (s) { if (specs.indexOf(s) < 0) specs.push(s); }); });
    paint();
  }, function (ex) { bar.hidden = true; grid.innerHTML = '<li class="ot-empty">' + esc(ex.message) + '</li>'; });
}());
