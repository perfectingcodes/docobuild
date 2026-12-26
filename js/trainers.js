/* DOCO Trainers MOCK-UP: landing page (sample trainers and earnings example). */
(function () {
  'use strict';
  var T = window.DocoTrainers, list = document.getElementById('trList'); if (!T) return;
  if (list) list.innerHTML = Object.keys(T.SAMPLES).map(function (k) {
    var s = T.SAMPLES[k], th = T.THEMES[s.theme];
    return '<li><a class="tr-card" href="/trainer?t=' + k + '" style="--c:' + th.bg + ';--on:' + th.fg + '"><img src="' + s.photo + '" alt="" loading="lazy" width="880" height="1168"><span class="tr-card__body"><b>' + T.esc(s.name) + '</b><span>' + T.esc(s.course.title) + '</span><small>' + T.esc(T.accessLabel(s.course)) + '</small></span></a></li>';
  }).join('');
  var a = document.getElementById('calcStudents'), b = document.getElementById('calcPrice'), c = document.getElementById('calcBoxes');
  if (!a) return;
  var RATE = .2, BOX = 34.95;
  function set(id, v) { document.getElementById(id).textContent = v; }
  function calc() {
    var course = a.value * b.value, boxes = c.value * BOX * RATE;
    set('calcStudentsV', a.value); set('calcPriceV', T.money(b.value) + '/mo'); set('calcBoxesV', c.value);
    set('calcCourse', T.money(Math.round(course))); set('calcDoco', T.money(Math.round(boxes))); set('calcTotal', T.money(Math.round(course) + Math.round(boxes)));
  }
  [a, b, c].forEach(function (i) { i.addEventListener('input', calc); }); calc();
}());
