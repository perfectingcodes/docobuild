/* DOCO Trainers MOCK-UP: profile, course and picks builder with live preview, plus a sample affiliate dashboard. Saves in this browser only. */
(function () {
  'use strict';
  var T = window.DocoTrainers, main = document.getElementById('tsMain'), tabs = document.getElementById('tsTabs'), saved = document.getElementById('tsSaved');
  if (!T || !main) return;
  var esc = T.esc, d = T.draft(), tab = (location.hash || '#profile').slice(1), timer;
  var PHOTOS = ['assets/hero-lifestyle.webp', 'assets/home/art-multi-portrait.webp', 'assets/lifestyle-desk.webp', 'assets/home/art-calm-woman.webp'];
  function field(label, path, val, o) {
    o = o || {}; var at = ' data-f="' + path + '" placeholder="' + esc(o.ph || '') + '"' + (o.max ? ' maxlength="' + o.max + '"' : '');
    return '<label class="tr-field">' + label + (o.area ? '<textarea rows="' + o.area + '"' + at + '>' + esc(val) + '</textarea>' : '<input type="' + (o.type || 'text') + '" value="' + esc(val) + '"' + at + (o.type === 'number' ? ' min="' + (o.min || 0) + '" inputmode="numeric"' : '') + '>') + (o.hint ? '<small>' + o.hint + '</small>' : '') + '</label>';
  }
  function url() { return 'docostrips.com/trainer/' + T.slugify(d.name); }
  function code() { return d.code || 'YOURCODE'; }
  function steps() {
    return [
      ['Add your name and headline', !!(d.name && d.headline), 'profile'], ['Add a photo', !!d.photo, 'profile'], ['Write your bio', !!d.bio, 'profile'],
      ['Name and describe your course', !!(d.course.title && d.course.blurb), 'course'], ['Pick at least one DOCO formula', Object.keys(d.picks).length > 0, 'picks'], ['Choose your code', !!d.code, 'picks']
    ];
  }
  var V = {
    profile: function () {
      return '<header class="ts-head"><h1>Your profile</h1><p>This is the top of your page. Changes show in the preview as you type.</p></header>' +
        '<div class="ts-two">' + field('Name', 'name', d.name, { ph: 'Maya Reyes', max: 40 }) + field('City', 'city', d.city, { ph: 'Miami, FL', max: 40 }) + '</div>' +
        field('Headline', 'headline', d.headline, { ph: 'Strong in three sessions a week.', max: 70, hint: 'One line. What do people get from training with you?' }) +
        field('Bio', 'bio', d.bio, { area: 4, ph: 'Who you coach, how you work, and what a new client can expect.', max: 500 }) +
        field('Instagram', 'instagram', d.instagram, { ph: '@yourhandle', max: 40 }) +
        '<fieldset class="ts-set"><legend>Photo</legend><div class="ts-photos"><label class="ts-upload"><input type="file" accept="image/*" id="tsUpload"><span>Upload yours</span></label>' + PHOTOS.map(function (x, i) { return '<button type="button" data-photo="' + x + '" aria-label="Use sample photo ' + (i + 1) + '" aria-pressed="' + (d.photo === x) + '"><img src="' + x + '" alt=""></button>'; }).join('') + '</div></fieldset>' +
        '<label class="ts-switch"><input type="checkbox" id="tsMono"' + (d.mono === false ? '' : ' checked') + '>Show my photo in black and white</label>' +
        '<fieldset class="ts-set"><legend>Page color</legend><div class="ts-colors">' + Object.keys(T.THEMES).map(function (k) { return '<button type="button" data-theme="' + k + '" aria-pressed="' + (T.theme(d) === k) + '" style="--c:' + T.THEMES[k].bg + '"><i></i>' + T.THEMES[k].name + '</button>'; }).join('') + '</div></fieldset>' +
        '<fieldset class="ts-set"><legend>Specialties, up to four</legend><div class="ts-chips">' + T.SPECIALTIES.map(function (s) { return '<button type="button" data-spec="' + s + '" aria-pressed="' + (d.specialties.indexOf(s) > -1) + '">' + s + '</button>'; }).join('') + '</div></fieldset>' + next('course', 'Next: your course');
    },
    course: function () {
      var c = d.course, acc = [['free', 'Free', 'Anyone can start. Good for a short starter course.'], ['box', 'Free with a DOCO box', 'Opens when someone orders through your page.'], ['paid', 'One payment', 'You set the price.']];
      return '<header class="ts-head"><h1>Your course</h1><p>Build the outline here. Each lesson holds one video and your notes.</p></header>' +
        field('Course title', 'course.title', c.title, { ph: 'Three Day Strong', max: 60 }) + field('What it is', 'course.blurb', c.blurb, { area: 3, ph: 'Who it is for and what they will be able to do at the end.', max: 280 }) +
        '<div class="ts-two">' + field('Weeks', 'course.weeks', c.weeks, { type: 'number', min: 1 }) + '<label class="tr-field">Level<select data-f="course.level">' + ['Beginner', 'Intermediate', 'Advanced', 'All levels'].map(function (l) { return '<option' + (c.level === l ? ' selected' : '') + '>' + l + '</option>'; }).join('') + '</select></label></div>' +
        '<fieldset class="ts-set"><legend>How people get in</legend><div class="ts-access">' + acc.map(function (a) { return '<label><input type="radio" name="access" value="' + a[0] + '"' + (c.access === a[0] ? ' checked' : '') + '><span><b>' + a[1] + '</b>' + a[2] + '</span></label>'; }).join('') + '</div></fieldset>' +
        (c.access === 'paid' ? field('Price in dollars', 'course.price', c.price, { type: 'number', min: 1 }) : '') +
        field('What is included', 'includes', c.includes.join('\n'), { area: 3, hint: 'One item per line.' }) +
        '<div class="ts-outline"><h2>Outline</h2>' + c.modules.map(function (m, i) {
          return '<section class="ts-mod"><div class="ts-mod__head"><input aria-label="Section ' + (i + 1) + ' title" value="' + esc(m.title) + '" data-f="course.modules.' + i + '.title" placeholder="Section title">' + (i ? '<button type="button" data-up="' + i + '" aria-label="Move section up">↑</button>' : '') + '<button type="button" data-delmod="' + i + '" aria-label="Remove section">×</button></div>' +
            m.lessons.map(function (l, j) { return '<div class="ts-les"><input aria-label="Lesson title" value="' + esc(l.t) + '" data-f="course.modules.' + i + '.lessons.' + j + '.t" placeholder="Lesson title"><span class="ts-les__m"><input aria-label="Minutes" type="number" min="1" value="' + esc(l.m) + '" data-f="course.modules.' + i + '.lessons.' + j + '.m">min</span><button type="button" class="ts-les__v" data-video aria-label="Add a video">Add video</button><button type="button" data-delles="' + i + '.' + j + '" aria-label="Remove lesson">×</button></div>'; }).join('') +
            '<button type="button" class="ts-add" data-addles="' + i + '">+ Add a lesson</button></section>'; }).join('') + '<button type="button" class="btn btn--light btn--sm" data-addmod>Add a section</button></div>' + next('picks', 'Next: your DOCO picks');
    },
    picks: function () {
      return '<header class="ts-head"><h1>Your DOCO picks</h1><p>Choose the formulas you use. They show on your page and inside your course.</p></header><div class="ts-picks">' + Object.keys(T.PRODUCTS).map(function (k) {
        var x = T.PRODUCTS[k], on = k in d.picks; return '<div class="ts-pick' + (on ? ' is-on' : '') + '" style="--p:' + x.color + '"><label><input type="checkbox" data-pick="' + k + '"' + (on ? ' checked' : '') + '><img src="' + x.box + '" alt="" width="60" height="96"><span><b>' + x.name + '</b>' + x.fact + '</span></label>' + (on ? '<input aria-label="Your note about ' + x.name + '" data-f="picks.' + k + '" value="' + esc(d.picks[k]) + '" maxlength="90" placeholder="When do you use it? One honest line.">' : '') + '</div>'; }).join('') + '</div>' +
        field('Your code', 'code', d.code, { ph: 'MAYA15', max: 14, hint: 'Clients type this at checkout so the order counts as yours.' }) +
        '<p class="ts-note">Say only what is true for you. Skip medical claims and promised results. Your page adds the affiliate disclosure for you.</p>' + next('share', 'Next: publish');
    },
    share: function () {
      var s = steps(), left = s.filter(function (x) { return !x[1]; }).length;
      return '<header class="ts-head"><h1>' + (d.published ? 'Your page is ready to share' : 'Publish your page') + '</h1><p>' + (left ? 'Finish these and your page is ready.' : 'Everything is filled in.') + '</p></header><ul class="ts-check">' + s.map(function (x) { return '<li class="' + (x[1] ? 'is-done' : '') + '"><i aria-hidden="true">' + (x[1] ? '✓' : '') + '</i><span>' + x[0] + '</span>' + (x[1] ? '' : '<button type="button" data-go="' + x[2] + '">Add it</button>') + '</li>'; }).join('') + '</ul>' +
        '<div class="ts-linkbox"><label class="tr-field">Your link<input readonly value="' + esc(url()) + '"></label><button type="button" class="btn btn--ink" data-copy>Copy link</button></div>' +
        '<div class="ts-actions"><button type="button" class="btn btn--solid btn--lg" data-publish' + (left ? ' disabled' : '') + '>' + (d.published ? 'Published ✓' : 'Publish my page') + '</button><a class="btn btn--light btn--lg" href="/trainer?t=me" target="_blank" rel="noopener">Open my page</a></div><p class="ts-note">Mock-up: publishing only changes this screen. The link is an example and does not work yet.</p>';
    },
    dashboard: function () {
      var days = [14, 22, 18, 31, 27, 44, 39, 35, 52, 48, 61, 57, 73, 68], max = 80;
      return '<header class="ts-head"><h1>' + (d.name ? 'Hi, ' + esc(d.name.split(' ')[0]) : 'Your dashboard') + '</h1><p>All numbers here are made-up sample data, to show the layout.</p></header>' +
        '<div class="ts-money"><div><span>You earned this month</span><b>$1,116</b></div><ul><li><span>Course sales</span><b>$948</b></li><li><span>DOCO commission</span><b>$168</b></li><li><span>Next payout</span><b>Jan 5</b></li></ul></div>' +
        '<figure class="ts-chart"><figcaption><b>Visits to your page</b><span>Last 14 days, 589 in total</span></figcaption><div class="ts-bars" role="img" aria-label="Daily visits rose from 14 to 68 over 14 days">' + days.map(function (v, i) { return '<i style="height:' + v / max * 100 + '%" title="' + v + ' visits"><em>' + (i === 12 ? v : '') + '</em></i>'; }).join('') + '</div><div class="ts-bars__x"><span>14 days ago</span><span>Today</span></div></figure>' +
        '<div class="ts-split"><section><h2>Students</h2><table><thead><tr><th>Name</th><th>Progress</th></tr></thead><tbody>' + [['Sample student A', 90], ['Sample student B', 60], ['Sample student C', 40], ['Sample student D', 10]].map(function (r) { return '<tr><td>' + r[0] + '</td><td><span class="ts-meter"><b style="width:' + r[1] + '%"></b></span>' + r[1] + '%</td></tr>'; }).join('') + '</tbody></table></section>' +
        '<section><h2>DOCO orders with ' + esc(code()) + '</h2><table><thead><tr><th>Formula</th><th>Orders</th><th>You earn</th></tr></thead><tbody><tr><td>Sports Energy</td><td>12</td><td>$84</td></tr><tr><td>Multivitamin</td><td>7</td><td>$49</td></tr><tr><td>Sleep</td><td>2</td><td>$14</td></tr><tr><td>Mix &amp; Match 4</td><td>1</td><td>$21</td></tr></tbody></table></section></div>';
    }
  };
  function next(t, l) { return '<div class="ts-next"><button type="button" class="btn btn--solid" data-go="' + t + '">' + l + ' <span class="arr">→</span></button></div>'; }
  function render(top) {
    if (!V[tab]) tab = 'profile';
    main.innerHTML = V[tab](); document.body.dataset.tab = tab;
    tabs.querySelectorAll('[data-go]').forEach(function (b) { if (b.dataset.go === tab) { b.setAttribute('aria-current', 'page'); if (top) b.scrollIntoView({ block: 'nearest', inline: 'center' }); } else b.removeAttribute('aria-current'); });
    if (top) { scrollTo(0, 0); previewTo(); }
  }
  var frame = document.querySelector('.ts-prev iframe');
  function previewTo() {
    var w = frame && frame.contentWindow, el = w && w.document.getElementById(tab);
    if (w && w.document.body) w.scrollTo(0, el ? el.getBoundingClientRect().top + w.scrollY : 0);
  }
  if (frame) frame.addEventListener('load', previewTo);
  function save() {
    var ok = T.save(d); saved.textContent = ok ? 'Saved in this browser' : 'Could not save. Try a smaller photo.'; saved.classList.add('is-flash');
    clearTimeout(timer); timer = setTimeout(function () { saved.classList.remove('is-flash'); }, 900);
  }
  function setPath(path, v) {
    if (path === 'includes') { d.course.includes = v.split('\n').map(function (x) { return x.trim(); }).filter(Boolean); return; }
    if (path === 'code') v = v.toUpperCase().replace(/[^A-Z0-9]/g, '');
    var k = path.split('.'), o = d; while (k.length > 1) o = o[k.shift()]; o[k[0]] = v;
  }
  function go(t) { tab = t; history.replaceState(null, '', '#' + t); render(true); }
  main.addEventListener('input', function (e) {
    var t = e.target; if (!t.dataset.f) return;
    setPath(t.dataset.f, t.type === 'number' ? Math.max(Number(t.min) || 0, Number(t.value) || 0) : t.value); if (t.dataset.f === 'code') t.value = d.code; save();
  });
  main.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'access') { d.course.access = t.value; save(); render(); var r = main.querySelector('[name=access]:checked'); if (r) r.focus(); }
    else if (t.dataset.pick) { if (t.checked) d.picks[t.dataset.pick] = ''; else delete d.picks[t.dataset.pick]; save(); render(); var c = main.querySelector('[data-pick=' + t.dataset.pick + ']'); if (c) c.focus(); }
    else if (t.id === 'tsMono') { d.mono = t.checked; save(); }
    else if (t.id === 'tsUpload' && t.files[0]) shrink(t.files[0]);
  });
  function shrink(file) {
    var r = new FileReader(); r.onload = function () { var im = new Image(); im.onload = function () {
      var s = Math.min(1, 900 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      d.photo = c.toDataURL('image/jpeg', .82); save(); render(); };
      im.onerror = function () { saved.textContent = 'That file is not a photo we can read. Try a JPG or PNG.'; }; im.src = r.result; }; r.readAsDataURL(file);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return; var s = b.dataset, m = d.course.modules, i;
    if (s.go) { go(s.go); return; }
    if (b.id === 'tsSample') { if ((d.name || d.bio || d.course.title) && !confirm('Replace what you typed with the sample trainer?')) return; d = T.clone(T.SAMPLES.maya); delete d.sample; d.slug = 'me'; save(); render(); return; }
    if (b.id === 'tsReset') { if (!confirm('Clear this draft and start over?')) return; d = T.blank(); save(); go('profile'); return; }
    if (!main.contains(b)) return;
    if (s.photo) d.photo = s.photo;
    else if (s.theme) d.theme = s.theme;
    else if (s.spec) { i = d.specialties.indexOf(s.spec); if (i > -1) d.specialties.splice(i, 1); else if (d.specialties.length < 4) d.specialties.push(s.spec); else return; }
    else if ('addmod' in s) m.push({ title: '', lessons: [{ t: '', m: 10 }] });
    else if (s.addles) m[+s.addles].lessons.push({ t: '', m: 10 });
    else if (s.up) { i = +s.up; m.splice(i - 1, 0, m.splice(i, 1)[0]); }
    else if (s.delmod) { if (m.length > 1) m.splice(+s.delmod, 1); else return; }
    else if (s.delles) { var k = s.delles.split('.'); if (m[+k[0]].lessons.length > 1) m[+k[0]].lessons.splice(+k[1], 1); else return; }
    else if ('video' in s) { b.textContent = 'Upload comes later'; return; }
    else if ('publish' in s) d.published = true;
    else if ('copy' in s) { (navigator.clipboard ? navigator.clipboard.writeText(url()) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { b.textContent = 'Select and copy'; }); return; }
    else return;
    var sel = Object.keys(s)[0], val = s[sel]; save(); render();
    var again = main.querySelector('[data-' + sel + '="' + String(val).replace(/"/g, '') + '"]'); if (again) again.focus({ preventScroll: true });
  });
  addEventListener('hashchange', function () { tab = location.hash.slice(1); render(true); });
  render();
}());
