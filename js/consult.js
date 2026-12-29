/* DOCO wellness consult: four-step request for a free call with a DOCO specialist. DOCO confirms the time by email. */
(function () {
  'use strict';
  var T = window.DocoTrainers, form = document.getElementById('csForm');
  if (!T || !form) return;
  var esc = T.esc, $ = function (id) { return document.getElementById(id); };
  var GOALS = [['energy', 'Energy through the day', 'sport'], ['sleep', 'Sleep and wind-down', 'sleep'], ['stress', 'Stress and focus', 'calm'], ['training', 'Training and recovery', 'sport'], ['basics', 'Everyday basics', 'multi']];
  var ACTIVE = ['Mostly sitting right now', 'One or two workouts a week', 'Three or four workouts a week', 'Five or more'];
  var TIMES = ['7:00 am', '8:30 am', '12:00 pm', '5:30 pm', '7:00 pm', '8:30 pm'];
  var step = 1, picked = { goals: [], active: '', day: 0, time: '' };

  $('csGoals').innerHTML = GOALS.map(function (g) { return '<label><input type="checkbox" name="goal" value="' + g[0] + '"><span>' + g[1] + '</span></label>'; }).join('');
  $('csActive').innerHTML = ACTIVE.map(function (a, i) { return '<label><input type="radio" name="active" value="' + i + '"><span>' + a + '</span></label>'; }).join('');

  var days = []; for (var i = 1; i <= 6; i++) days.push(new Date(Date.now() + i * 86400000));
  function dayLabel(dt, long) { return dt.toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }); }
  function slots() {
    $('csDays').innerHTML = days.map(function (dt, i) { var p = dayLabel(dt).split(', '); return '<button type="button" data-day="' + i + '" aria-pressed="' + (picked.day === i) + '"><small>' + p[0] + '</small><b>' + p[1] + '</b></button>'; }).join('');
    $('csTimes').innerHTML = TIMES.map(function (t) { return '<button type="button" data-time="' + t + '" aria-pressed="' + (picked.time === t) + '">' + t + '</button>'; }).join('') + '<p class="cs-hint">Times are Eastern. We’ll confirm by email, or suggest the closest open time.</p>';
  }
  slots();

  function show(n) {
    step = n;
    form.querySelectorAll('[data-q]').forEach(function (f) { f.hidden = +f.dataset.q !== n; });
    form.querySelectorAll('.cs-prog li').forEach(function (li, i) { li.className = i < n ? 'is-on' : ''; });
    $('csBack').hidden = n === 1; $('csErr').hidden = true;
    $('csNext').innerHTML = n === 4 ? 'Request my consult <span aria-hidden="true">→</span>' : 'Continue <span aria-hidden="true">→</span>';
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
    if (step === 3) { if (!picked.time) return fail('Pick a time that works for you.', form.querySelector('[data-time]')); return show(4); }
    var nm = form.first.value.trim(), em = form.email.value.trim();
    if (!nm) return fail('Add your first name.', form.first);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fail('Add an email that looks like you@example.com.', form.email);
    var btn = $('csNext'); if (btn.disabled) return; btn.disabled = true; $('csErr').hidden = true;
    T.api('/requests', { kind: 'consult', name: nm, email: em, goals: picked.goals, active: picked.active, trainer: form.trainer.checked, day: T.isoDay(days[picked.day]), time: picked.time, note: form.note.value.trim() })
      .then(function () { btn.disabled = false; done(nm); }, function (ex) { btn.disabled = false; fail(ex.message); });
  });

  function done(nm) {
    var formulas = [], wantTrainer = form.trainer.checked;
    picked.goals.forEach(function (g) { var k = GOALS.filter(function (x) { return x[0] === g; })[0][2]; if (formulas.indexOf(k) < 0) formulas.push(k); });
    form.querySelectorAll('[data-q], .cs-nav, .cs-prog').forEach(function (x) { x.hidden = true; });
    var box = $('csDone');
    box.innerHTML = '<p class="cs-kick">Request sent, ' + esc(nm) + '</p><h3>' + esc(dayLabel(days[picked.day], true)) + ' at ' + esc(picked.time) + ' ET</h3><p>A DOCO wellness specialist will confirm this time by email and send your video link.</p>' +
      '<ul class="cs-check"><li>Find a quiet spot. Camera is optional.</li><li>Have a rough idea of your week: work, training, sleep, meals.</li><li>Your recommendations come by email after the call.</li></ul>' +
      '<p class="cs-hint">Formulas your specialist may talk through, based on your answers. Nothing to buy now.</p><ul class="cs-maybe">' + formulas.map(function (k) { var x = T.PRODUCTS[k]; return '<li style="--c:' + x.color + '"><img src="' + x.box + '" alt="" width="40" height="64"><div><b>' + x.name + '</b><span>' + x.fact + '</span></div><a href="/product?sku=' + k + '">Read about it</a></li>'; }).join('') + '</ul>' +
      (wantTrainer ? '<p class="cs-hint">You asked for a trainer match. Your specialist will suggest one after the call.</p>' : '') +
      '<button type="button" class="cs-link" id="csAgain">Send another request</button>';
    box.hidden = false; box.focus();
    $('csAgain').addEventListener('click', function () { box.hidden = true; form.reset(); picked = { goals: [], active: '', day: 0, time: '' }; form.querySelectorAll('.cs-nav, .cs-prog').forEach(function (x) { x.hidden = false; }); slots(); show(1); });
  }
  show(1);
  if (location.hash !== '#book') { var lg = form.querySelector('legend'); if (lg) lg.removeAttribute('tabindex'); scrollTo(0, 0); }
}());
