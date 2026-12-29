/* DOCO Trainer directory: searchable list of approved, live trainers. */
(function () {
  'use strict';
  var T = window.DocoTrainers, list = document.getElementById('dirList');
  if (!T || !list) return;
  var esc = T.esc, $ = function (id) { return document.getElementById(id); };
  var rows = [];
  function fill(all) {
  rows = all.map(function (r) { return { slug: r.slug, name: r.name, city: r.city, specs: r.specialties, price: r.price, trial: r.trial, call: r.consult, ip: !!r.inperson, photo: T.photo(r.photo), line: r.headline }; });
  rows.sort(function (a, b) { return a.name.localeCompare(b.name); });
  var specs = []; rows.forEach(function (r) { r.specs.forEach(function (s) { if (specs.indexOf(s) < 0) specs.push(s); }); });
  specs.sort();
  $('dirSpec').insertAdjacentHTML('beforeend', specs.map(function (s) { return '<option>' + esc(s) + '</option>'; }).join(''));
  paint();
  }
  function paint() {
    var q = $('dirQ').value.trim().toLowerCase(), sp = $('dirSpec').value, mx = Number($('dirPrice').value) || 0, call = $('dirCall').checked, ipo = $('dirIp').checked;
    var hit = rows.filter(function (r) {
      return (!q || (r.name + ' ' + r.city + ' ' + r.specs.join(' ')).toLowerCase().indexOf(q) > -1) && (!sp || r.specs.indexOf(sp) > -1) && (!mx || r.price <= mx) && (!call || r.call) && (!ipo || r.ip);
    });
    $('dirCount').textContent = hit.length + (hit.length === 1 ? ' trainer' : ' trainers');
    if (!rows.length) { list.innerHTML = '<li class="dir-empty">Our first trainers are on the way. <a href="/consult">Book a free DOCO consult</a> in the meantime.</li>'; return; }
    list.innerHTML = hit.map(function (r) {
      var pic = r.photo ? '<img src="' + esc(r.photo) + '" alt="" width="64" height="64" loading="lazy">' : '<span aria-hidden="true">' + esc(T.initials(r.name)) + '</span>';
      var name = '<a href="/trainer/' + r.slug + '">' + esc(r.name) + '</a>';
      return '<li class="dir-row"><div class="dir-pic">' + pic + '</div><div class="dir-main"><h2>' + name + '</h2><p class="dir-meta">' + esc([r.city, r.line].filter(Boolean).join(' · ')) + '</p><ul class="dir-tags">' + r.specs.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ul></div>' +
        '<div class="dir-price"><b>' + T.money(r.price) + '</b>/mo<small>' + (r.trial ? r.trial + ' days free' : 'No free trial') + (r.call ? ' · Free intro call' : '') + (r.ip ? '<br><b class="dir-ip">Trains in person</b>' : '') + '</small></div>' +
        '<div class="dir-go">' + '<a class="btn btn--ink btn--sm" href="/trainer/' + r.slug + '">View page</a>' + '</div></li>';
    }).join('') || '<li class="dir-empty">No trainers match. Try fewer filters.</li>';
  }
  document.querySelector('.dir-tools').addEventListener('submit', function (e) { e.preventDefault(); });
  ['dirQ', 'dirSpec', 'dirPrice', 'dirCall', 'dirIp'].forEach(function (id) { $(id).addEventListener('input', paint); $(id).addEventListener('change', paint); });
  T.api('').then(function (r) { fill(r.trainers); }, function (ex) { list.innerHTML = '<li class="dir-empty">' + esc(ex.message) + '</li>'; });
}());
