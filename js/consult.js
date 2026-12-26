/* DOCO wellness consult landing MOCK-UP: four-step booking with a DOCO specialist; recommends strips and, if asked, a trainer. Nothing is sent or saved. */
(function () {
  'use strict';
  var T = window.DocoTrainers, form = document.getElementById('csForm');
  if (!T || !form) return;
  var esc = T.esc, $ = function (id) { return document.getElementById(id); };
  var GOALS = [['energy', 'Energy through the day', 'sport'], ['sleep', 'Sleep and wind-down', 'sleep'], ['stress', 'Stress and focus', 'calm'], ['training', 'Training and recovery', 'sport'], ['basics', 'Everyday basics', 'multi']];
  var ACTIVE = ['Mostly sitting right now', 'One or two workouts a week', 'Three or four workouts a week', 'Five or more'];
  var TIMES = ['7:00 am', '8:30 am', '12:00 pm', '5:30 pm', '7:00 pm', '8:30 pm'];
  var step = 1, picked = { goals: [], active: '', day: 0, time: '' };
  // Trainer match by goal: shown only when the person asks for one.
  var MATCH = { training: 'maya', energy: 'maya', stress: 'jordan', sleep: 'jordan', basics: 'ray' };

  $('csGoals').innerHTML = GOALS.map(function (g) { return '<label><input type="checkbox" name="goal" value="' + g[0] + '"><span>' + g[1] + '</span></label>'; }).join('');
  $('csActive').innerHTML = ACTIVE.map(function (a, i) { return '<label><input type="radio" name="active" value="' + i + '"><span>' + a + '</span></label>'; }).join('');

  var days = []; for (var i = 1; i <= 6; i++) days.push(new Date(Date.now() + i * 86400000));
  function dayLabel(dt, long) { return dt.toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }); }
  function taken(d, t) { return (d * 7 + t * 3) % 5 === 0; }
  function slots() {
    $('csDays').innerHTML = days.map(function (dt, i) { var p = dayLabel(dt).split(', '); return '<button type="button" data-day="' + i + '" aria-pressed="' + (picked.day === i) + '"><small>' + p[0] + '</small><b>' + p[1] + '</b></button>'; }).join('');
    $('csTimes').innerHTML = TIMES.map(function (t, j) { var off = taken(picked.day, j); if (off && picked.time === t) picked.time = ''; return '<button type="button" data-time="' + t + '" aria-pressed="' + (picked.time === t) + '"' + (off ? ' disabled aria-label="' + t + ', taken"' : '') + '>' + t + '</button>'; }).join('') + '<p class="cs-hint">Times are Eastern.</p>';
  }
  slots();

  function show(n) {
    step = n;
    form.querySelectorAll('[data-q]').forEach(function (f) { f.hidden = +f.dataset.q !== n; });
    form.querySelectorAll('.cs-prog li').forEach(function (li, i) { li.className = i < n ? 'is-on' : ''; });
    $('csBack').hidden = n === 1; $('csErr').hidden = true;
    $('csNext').innerHTML = n === 4 ? 'Book my consult <span aria-hidden="true">→</span>' : 'Continue <span aria-hidden="true">→</span>';
    var lg = form.querySelector('[data-q="' + n + '"] legend'); if (lg) { lg.setAttribute('tabindex', '-1'); lg.focus(); }
  }
  function fail(msg, el) { var e = $('csErr'); e.textContent = msg; e.hidden = false; if (el) el.focus(); }

  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (!form.contains(b)) return;
    if (b.dataset.day) { picked.day = +b.dataset.day; slots(); form.querySelector('[data-day="' + picked.day + '"]').focus(); }
    else if (b.dataset.time) { picked.time = b.dataset.time; slots(); form.querySelector('[data-time="' + picked.time + '"]').focus(); }
    else if (b.id === 'csBack') show(step - 1);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (step === 1) { picked.goals = [].map.call(form.querySelectorAll('[name=goal]:checked'), function (x) { return x.value; }); if (!picked.goals.length) return fail('Pick at least one so your specialist can prepare.', form.querySelector('[name=goal]')); return show(2); }
    if (step === 2) { var a = form.querySelector('[name=active]:checked'); if (!a) return fail('Pick the one closest to your week.', form.querySelector('[name=active]')); picked.active = a.value; return show(3); }
    if (step === 3) { if (!picked.time) return fail('Pick a time that works for you.', form.querySelector('[data-time]:not([disabled])')); return show(4); }
    var nm = form.first.value.trim(), em = form.email.value.trim();
    if (!nm) return fail('Add your first name.', form.first);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fail('Add an email that looks like you@example.com.', form.email);
    done(nm);
  });

  function done(nm) {
    var formulas = [], wantTrainer = form.trainer.checked, tk = MATCH[picked.goals[0]] || 'maya', tr = T.SAMPLES[tk];
    picked.goals.forEach(function (g) { var k = GOALS.filter(function (x) { return x[0] === g; })[0][2]; if (formulas.indexOf(k) < 0) formulas.push(k); });
    form.querySelectorAll('[data-q], .cs-nav, .cs-prog').forEach(function (x) { x.hidden = true; });
    var box = $('csDone');
    box.innerHTML = '<p class="cs-kick">You’re booked, ' + esc(nm) + '</p><h3>' + esc(dayLabel(days[picked.day], true)) + ' at ' + esc(picked.time) + ' ET</h3><p>With a DOCO wellness specialist. A video link would arrive by email.</p>' +
      '<ul class="cs-check"><li>Find a quiet spot. Camera is optional.</li><li>Have a rough idea of your week: work, training, sleep, meals.</li><li>Your recommendations come by email after the call.</li></ul>' +
      '<p class="cs-hint">Formulas your specialist may talk through, based on your answers. Nothing to buy now.</p><ul class="cs-maybe">' + formulas.map(function (k) { var x = T.PRODUCTS[k]; return '<li style="--c:' + x.color + '"><img src="' + x.box + '" alt="" width="40" height="64"><div><b>' + x.name + '</b><span>' + x.fact + '</span></div><a href="/product?sku=' + k + '">Read about it</a></li>'; }).join('') + '</ul>' +
      (wantTrainer ? '<div class="cs-match"><img src="' + esc(tr.photo) + '" alt="" width="64" height="64"><div><span class="cs-hint">A trainer who may fit (sample)</span><b>' + esc(tr.name) + '</b><span>' + esc(tr.specialties.join(', ')) + ' · ' + T.money(tr.course.price) + '/mo</span></div><a href="/trainer?t=' + tk + '">See their page</a></div>' : '') +
      '<p class="cs-mocknote">Mock-up: nothing was booked or sent.</p><button type="button" class="cs-link" id="csAgain">Start over</button>';
    box.hidden = false; box.focus();
    $('csAgain').addEventListener('click', function () { box.hidden = true; form.reset(); picked = { goals: [], active: '', day: 0, time: '' }; form.querySelectorAll('.cs-nav, .cs-prog').forEach(function (x) { x.hidden = false; }); slots(); show(1); });
  }
  show(1);
  if (location.hash !== '#book') { var lg = form.querySelector('legend'); if (lg) lg.removeAttribute('tabindex'); scrollTo(0, 0); }
}());
