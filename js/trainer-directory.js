/* DOCO Trainer directory MOCK-UP: searchable list. Sample pages exist for the three full sample trainers; the rest are list-only sample entries. */
(function () {
  'use strict';
  var T = window.DocoTrainers, list = document.getElementById('dirList');
  if (!T || !list) return;
  var esc = T.esc, $ = function (id) { return document.getElementById(id); };
  var rows = Object.keys(T.SAMPLES).map(function (k) {
    var p = T.SAMPLES[k];
    return { slug: k, name: p.name, city: p.city, specs: p.specialties, price: p.course.price, trial: Number(p.course.trial) || 0, call: !!p.consult, ip: !!(p.inperson && p.inperson.on), photo: p.photo, line: p.headline };
  }).concat([
    ['Priya Shah', 'Chicago, IL', ['Pre and postnatal', 'Strength'], 15, 7, true, true, 'Strong, safe training through every stage.'],
    ['Marcus Hill', 'Atlanta, GA', ['HIIT', 'Fat loss'], 14, 7, true, true, 'Thirty minutes, all in.'],
    ['Lena Park', 'Seattle, WA', ['Yoga', 'Mobility'], 10, 14, false, false, 'Move slow, feel better.'],
    ['Dev Patel', 'Austin, TX', ['Running', 'Sport performance'], 18, 7, true, false, 'From first 5K to first marathon.'],
    ['Sam Ortiz', 'Phoenix, AZ', ['Beginners', 'Strength'], 9, 0, false, true, 'Never lifted? Start here.'],
    ['Grace Kim', 'New York, NY', ['Over 50', 'Mobility'], 16, 14, true, true, 'Keep doing what you love.'],
    ['Tyler Brooks', 'Denver, CO', ['Sport performance', 'HIIT'], 22, 7, true, false, 'Train like your season depends on it.']
  ].map(function (r) { return { name: r[0], city: r[1], specs: r[2], price: r[3], trial: r[4], call: r[5], ip: r[6], line: r[7] }; }));
  rows.sort(function (a, b) { return a.name.localeCompare(b.name); });
  var specs = []; rows.forEach(function (r) { r.specs.forEach(function (s) { if (specs.indexOf(s) < 0) specs.push(s); }); });
  specs.sort();
  $('dirSpec').insertAdjacentHTML('beforeend', specs.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join(''));
  function paint() {
    var q = $('dirQ').value.trim().toLowerCase(), sp = $('dirSpec').value, mx = Number($('dirPrice').value) || 0, call = $('dirCall').checked, ipo = $('dirIp').checked;
    var hit = rows.filter(function (r) {
      return (!q || (r.name + ' ' + r.city + ' ' + r.specs.join(' ')).toLowerCase().indexOf(q) > -1) && (!sp || r.specs.indexOf(sp) > -1) && (!mx || r.price <= mx) && (!call || r.call) && (!ipo || r.ip);
    });
    $('dirCount').textContent = hit.length + (hit.length === 1 ? ' trainer' : ' trainers');
    list.innerHTML = hit.map(function (r) {
      var pic = r.photo ? '<img src="' + esc(r.photo) + '" alt="" width="64" height="64" loading="lazy">' : '<span aria-hidden="true">' + esc(T.initials(r.name)) + '</span>';
      var name = r.slug ? '<a href="/trainer?t=' + r.slug + '">' + esc(r.name) + '</a>' : esc(r.name);
      return '<li class="dir-row"><div class="dir-pic">' + pic + '</div><div class="dir-main"><h2>' + name + '</h2><p class="dir-meta">' + esc(r.city) + ' · ' + esc(r.line) + '</p><ul class="dir-tags">' + r.specs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="dir-price"><b>' + T.money(r.price) + '</b>/mo<small>' + (r.trial ? r.trial + ' days free' : 'No free trial') + (r.call ? ' · Free intro call' : '') + (r.ip ? '<br><b class="dir-ip">Trains in person</b>' : '') + '</small></div>' +
        '<div class="dir-go">' + (r.slug ? '<a class="btn btn--ink btn--sm" href="/trainer?t=' + r.slug + '">View page</a>' : '<span class="dir-soon">Page coming soon</span>') + '</div></li>';
    }).join('') || '<li class="dir-empty">No trainers match. Try fewer filters.</li>';
  }
  ['dirQ', 'dirSpec', 'dirPrice', 'dirCall', 'dirIp'].forEach(function (id) { $(id).addEventListener('input', paint); $(id).addEventListener('change', paint); });
  paint();
}());
