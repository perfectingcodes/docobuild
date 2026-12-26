/* DOCO "Our trainers" MOCK-UP: public trainer directory with a simple specialty filter. Sample data only. */
(function () {
  'use strict';
  var T = window.DocoTrainers, grid = document.getElementById('otGrid'), bar = document.getElementById('otFilter'), stack = document.getElementById('otStack');
  if (!T || !grid) return;
  var esc = T.esc, keys = Object.keys(T.SAMPLES), on = 'All';
  if (stack) stack.innerHTML = keys.map(function (k) { return '<img src="' + esc(T.SAMPLES[k].photo) + '" alt="" width="880" height="1168">'; }).join('');
  var specs = ['All']; keys.forEach(function (k) { T.SAMPLES[k].specialties.forEach(function (s) { if (specs.indexOf(s) < 0) specs.push(s); }); });
  function paint() {
    bar.innerHTML = specs.map(function (s) { return '<button type="button" data-spec="' + esc(s) + '" aria-pressed="' + (on === s) + '">' + esc(s) + '</button>'; }).join('');
    var list = keys.filter(function (k) { return on === 'All' || T.SAMPLES[k].specialties.indexOf(on) > -1; });
    grid.innerHTML = list.map(function (k) {
      var p = T.SAMPLES[k], c = p.course, th = T.THEMES[T.theme(p)];
      return '<li class="ot-card" style="--c:' + th.bg + ';--on:' + th.fg + '"><a class="ot-card__img" href="/trainer?t=' + k + '" tabindex="-1" aria-hidden="true"><img src="' + esc(p.photo) + '" alt="" loading="lazy" width="880" height="1168"></a>' +
        '<div class="ot-card__body"><p class="ot-card__city">' + esc(p.city) + '</p><h3><a href="/trainer?t=' + k + '">' + esc(p.name) + '</a></h3><p class="ot-card__line">' + esc(p.headline) + '</p>' +
        '<ul class="ot-card__tags">' + p.specialties.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
        '<p class="ot-card__price"><b>' + T.money(c.price) + '</b>/month' + (Number(c.trial) > 0 ? ' · ' + c.trial + ' days free' : '') + (p.inperson && p.inperson.on ? '<br>In person from ' + T.money(p.inperson.single) + ' a session' : '') + '</p>' +
        '<div class="ot-card__cta"><a class="btn btn--ink btn--sm" href="/trainer?t=' + k + '">See ' + esc(p.name.split(' ')[0]) + '’s program</a>' + (p.consult ? '<a class="tp-link" href="/trainer?t=' + k + '#consult">Free intro call</a>' : '') + '</div></div></li>';
    }).join('') || '<li class="ot-empty">No sample trainer for that yet.</li>';
  }
  bar.addEventListener('click', function (e) { var b = e.target.closest('[data-spec]'); if (!b) return; on = b.dataset.spec; paint(); bar.querySelector('[data-spec="' + on + '"]').focus(); });
  paint();
}());
