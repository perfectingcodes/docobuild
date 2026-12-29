/* DOCO Trainers: three-step trainer sign-up. Creates the trainer's draft page on the server and signs them in. */
(function () {
  'use strict';
  var T = window.DocoTrainers, form = document.getElementById('suForm');
  if (!T || !form) return;
  var step = 1, d = T.blank(), specs = [], layout = 'bold', theme = 'black';
  var $ = function (id) { return document.getElementById(id); };
  $('suSpecs').innerHTML = T.SPECIALTIES.map(function (s) { return '<button type="button" data-spec="' + s + '" aria-pressed="false">' + s + '</button>'; }).join('');
  function paintChoices() {
    $('suLayouts').innerHTML = Object.keys(T.LAYOUTS).map(function (k) { var L = T.LAYOUTS[k]; return '<button type="button" data-layout="' + k + '" aria-pressed="' + (layout === k) + '"><span class="ts-lay ts-lay--' + k + '" aria-hidden="true"><i></i><i></i><i></i></span><b>' + L.name + '</b><small>' + L.note + '</small></button>'; }).join('');
    $('suColors').innerHTML = Object.keys(T.THEMES).map(function (k) { return '<button type="button" data-theme="' + k + '" aria-pressed="' + (theme === k) + '" style="--c:' + T.THEMES[k].bg + '"><i></i>' + T.THEMES[k].name + '</button>'; }).join('');
  }
  paintChoices();
  function price() { var v = Number(form.price.value) || 15, t = Number(form.trial.value) || 0; $('suPriceV').textContent = T.money(v) + '/mo'; $('suCalc').textContent = T.money(v * 25) + ' a month'; return [v, t]; }
  form.price.addEventListener('input', price); price();
  function show(n) {
    step = n;
    form.querySelectorAll('[data-pane]').forEach(function (p) { p.hidden = +p.dataset.pane !== n; });
    document.querySelectorAll('.su-steps li').forEach(function (li) { var k = +li.dataset.step; li.className = k < n ? 'is-done' : k === n ? 'is-on' : ''; if (k === n) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); });
    $('suBack').hidden = n === 1 || n === 4; $('suNav').hidden = n === 4;
    $('suNext').innerHTML = n === 3 ? 'Create my page <span class="arr">→</span>' : 'Continue <span class="arr">→</span>';
    var h = form.querySelector('[data-pane="' + n + '"] .su-h'); if (h) h.focus();
    scrollTo(0, 0);
  }
  form.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    if (b.dataset.spec) { var i = specs.indexOf(b.dataset.spec); if (i > -1) specs.splice(i, 1); else if (specs.length < 4) specs.push(b.dataset.spec); b.setAttribute('aria-pressed', specs.indexOf(b.dataset.spec) > -1); }
    else if (b.dataset.layout) { layout = b.dataset.layout; paintChoices(); form.querySelector('[data-layout="' + layout + '"]').focus(); }
    else if (b.dataset.theme) { theme = b.dataset.theme; paintChoices(); form.querySelector('[data-theme="' + theme + '"]').focus(); }
    else if (b.id === 'suBack') show(step - 1);
  });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (step === 1) {
      var err = $('suErr1'), name = form.name.value.trim(), mail = form.email.value.trim();
      var msg = !name ? 'Add your name to continue.' : !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(mail) ? 'Add an email that looks like you@example.com.' : '';
      err.hidden = !msg; err.textContent = msg;
      form.name.setAttribute('aria-invalid', !name); form.email.setAttribute('aria-invalid', !!name && !!msg);
      if (msg) { (name ? form.email : form.name).focus(); return; }
      return show(2);
    }
    if (step === 2) return show(3);
    var pr = price(), name2 = form.name.value.trim();
    d.name = name2; d.city = form.city.value.trim(); d.specialties = specs.slice(); d.layout = layout; d.layoutPicked = true; d.theme = theme;
    d.consult = form.consult.checked; d.sections = ['program'].concat(form.inperson.checked ? ['inperson'] : [], d.consult ? ['consult'] : [], ['about']);
    d.inperson = { on: form.inperson.checked, area: form.area.value.trim(), single: 75, monthly: 260, length: 60 };
    d.course.price = pr[0]; d.course.trial = pr[1]; 
    d.code = name2.split(/\s+/)[0].toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10) + '15';
    var btn = $('suNext'), err3 = $('suErr3'); btn.disabled = true; err3.hidden = true;
    T.api('/signup', { email: form.email.value.trim(), cert: form.cert.value, page: d }).then(function (r) {
      if (r.existing) {
        $('suDoneH').textContent = 'You already have a page.';
        $('suDoneP').textContent = 'We emailed a sign-in link to ' + form.email.value.trim() + '. Open it to get back to your studio. What you just entered was not saved over your page.';
        $('suDoneBtns').hidden = $('suDoneList').hidden = $('suDoneNote').hidden = true;
      } else {
        T.save(d); $('suFirst').textContent = name2.split(/\s+/)[0];
        if (!r.emailed) $('suDoneNote').textContent = 'You are signed in on this device. To come back later, use “Sign in” on the studio page with the same email.';
      }
      btn.disabled = false; show(4);
    }).catch(function (ex) { btn.disabled = false; err3.textContent = ex.message; err3.hidden = false; err3.scrollIntoView({ block: 'center' }); });
  });
  show(1);
  form.inperson.addEventListener('change', function () { form.querySelector('.su-ip').hidden = !form.inperson.checked; });
}());
