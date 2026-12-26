/* DOCO consult landing MOCK-UP: coach list and a four-step booking form. Nothing is sent or saved. */
(function () {
  'use strict';
  var T = window.DocoTrainers, form = document.getElementById('csForm');
  if (!T || !form) return;
  var esc = T.esc, $ = function (id) { return document.getElementById(id); };
  var GOALS = [['energy', 'Energy through the day', 'sport'], ['sleep', 'Sleep and wind-down', 'sleep'], ['stress', 'Stress and focus', 'calm'], ['training', 'Training and recovery', 'sport'], ['basics', 'Everyday basics', 'multi']];
  var ACTIVE = ['Mostly sitting right now', 'One or two workouts a week', 'Three or four workouts a week', 'Five or more'];
  var TIMES = ['7:00 am', '8:30 am', '12:00 pm', '5:30 pm', '7:00 pm', '8:30 pm'];
  var coaches = Object.keys(T.SAMPLES), want = new URLSearchParams(location.search).get('with'), step = 1, picked = { goals: [], active: '', day: 0, time: '' };
  if (want === 'me') { var me = T.draft(); if (me.name) { T.SAMPLES.me = me; coaches.unshift('me'); } else want = null; }
  if (coaches.indexOf(want) < 0) want = null;

  function first(c) { return (T.SAMPLES[c].name || 'Your coach').split(' ')[0]; }
  if (want) {
    $('csKick').textContent = 'Free 20-minute consult with ' + T.SAMPLES[want].name;
    $('csTitle').innerHTML = 'Talk to ' + esc(first(want)) + '.<br><span>Leave with a plan.</span>';
    document.title = 'Free consult with ' + T.SAMPLES[want].name + ' · DOCO';
  }

  $('csCoaches').innerHTML = coaches.map(function (k) {
    var c = T.SAMPLES[k], img = T.photo(c.photo);
    return '<li>' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy" width="880" height="1168">' : '<span class="cs-coach__ini" aria-hidden="true">' + esc(T.initials(c.name)) + '</span>') +
      '<div><b>' + esc(c.name) + '</b><span>' + esc(c.city || '') + '</span><p>' + esc(c.headline || '') + '</p><ul>' + (c.specialties || []).slice(0, 3).map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul>' +
      '<button type="button" class="cs-link" data-with="' + k + '">Book with ' + esc(first(k)) + '</button></div></li>';
  }).join('');

  $('csGoals').innerHTML = GOALS.map(function (g) { return '<label><input type="checkbox" name="goal" value="' + g[0] + '"><span>' + g[1] + '</span></label>'; }).join('');
  $('csActive').innerHTML = ACTIVE.map(function (a, i) { return '<label><input type="radio" name="active" value="' + i + '"><span>' + a + '</span></label>'; }).join('');
  $('csCoach').innerHTML = '<option value="">First available coach</option>' + coaches.map(function (k) { return '<option value="' + k + '"' + (k === want ? ' selected' : '') + '>' + esc(T.SAMPLES[k].name) + '</option>'; }).join('');

  var days = []; for (var i = 1; i <= 6; i++) days.push(new Date(Date.now() + i * 86400000));
  function dayLabel(dt, long) { return dt.toLocaleDateString('en-US', long ? { weekday: 'long', month: 'long', day: 'numeric' } : { weekday: 'short', month: 'short', day: 'numeric' }); }
  function taken(d, t) { return (d * 7 + t * 3 + ($('csCoach').value.length)) % 5 === 0; }
  function slots() {
    $('csDays').innerHTML = days.map(function (dt, i) { var p = dayLabel(dt).split(', '); return '<button type="button" data-day="' + i + '" aria-pressed="' + (picked.day === i) + '"><small>' + p[0] + '</small><b>' + p[1] + '</b></button>'; }).join('');
    $('csTimes').innerHTML = TIMES.map(function (t, j) { var off = taken(picked.day, j); if (off && picked.time === t) picked.time = ''; return '<button type="button" data-time="' + t + '" aria-pressed="' + (picked.time === t) + '"' + (off ? ' disabled aria-label="' + t + ', taken"' : '') + '>' + t + '</button>'; }).join('') + '<p class="cs-hint">Times are Eastern.</p>';
  }
  slots();
  $('csCoach').addEventListener('change', slots);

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
    if (b.dataset.with) { $('csCoach').value = b.dataset.with; slots(); document.getElementById('book').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    if (!form.contains(b)) return;
    if (b.dataset.day) { picked.day = +b.dataset.day; slots(); form.querySelector('[data-day="' + picked.day + '"]').focus(); }
    else if (b.dataset.time) { picked.time = b.dataset.time; slots(); form.querySelector('[data-time="' + picked.time + '"]').focus(); }
    else if (b.id === 'csBack') show(step - 1);
  });

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (step === 1) { picked.goals = [].map.call(form.querySelectorAll('[name=goal]:checked'), function (x) { return x.value; }); if (!picked.goals.length) return fail('Pick at least one so your coach can prepare.', form.querySelector('[name=goal]')); return show(2); }
    if (step === 2) { var a = form.querySelector('[name=active]:checked'); if (!a) return fail('Pick the one closest to your week.', form.querySelector('[name=active]')); picked.active = a.value; return show(3); }
    if (step === 3) { if (!picked.time) return fail('Pick a time that works for you.', form.querySelector('[data-time]:not([disabled])')); return show(4); }
    var nm = form.first.value.trim(), em = form.email.value.trim();
    if (!nm) return fail('Add your first name.', form.first);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(em)) return fail('Add an email that looks like you@example.com.', form.email);
    done(nm);
  });

  function done(nm) {
    var who = $('csCoach').value, coach = who ? T.SAMPLES[who].name : 'the first available coach', formulas = [];
    picked.goals.forEach(function (g) { var k = GOALS.filter(function (x) { return x[0] === g; })[0][2]; if (formulas.indexOf(k) < 0) formulas.push(k); });
    form.querySelectorAll('[data-q], .cs-nav, .cs-prog').forEach(function (x) { x.hidden = true; });
    var box = $('csDone');
    box.innerHTML = '<p class="cs-kick">You’re booked, ' + esc(nm) + '</p><h3>' + esc(dayLabel(days[picked.day], true)) + ' at ' + esc(picked.time) + ' ET</h3><p>With ' + esc(coach) + '. A video link would arrive by email.</p>' +
      '<ul class="cs-check"><li>Find a quiet spot. Camera is optional.</li><li>Have a rough idea of your week: work, training, sleep.</li><li>Your plan comes by email after the call.</li></ul>' +
      '<p class="cs-hint">Formulas your coach may talk through, based on your answers. Nothing to buy now.</p><ul class="cs-maybe">' + formulas.map(function (k) { var x = T.PRODUCTS[k]; return '<li style="--c:' + x.color + '"><img src="' + x.box + '" alt="" width="40" height="64"><div><b>' + x.name + '</b><span>' + x.fact + '</span></div><a href="/product?sku=' + k + '">Read about it</a></li>'; }).join('') + '</ul>' +
      '<p class="cs-mocknote">Mock-up: nothing was booked or sent.</p><button type="button" class="cs-link" id="csAgain">Start over</button>';
    box.hidden = false; box.focus();
    $('csAgain').addEventListener('click', function () { box.hidden = true; form.reset(); picked = { goals: [], active: '', day: 0, time: '' }; form.querySelectorAll('.cs-nav, .cs-prog').forEach(function (x) { x.hidden = false; }); slots(); show(1); });
  }
  show(1);
  if (location.hash !== '#book') { var lg = form.querySelector('legend'); if (lg) lg.removeAttribute('tabindex'); scrollTo(0, 0); }
}());
