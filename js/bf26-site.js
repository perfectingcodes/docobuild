/* Server-anchored campaign clock, shared by every built HTML page. */
(function () {
  'use strict';
  var state = null, anchor = 0, anchorAt = 0, pending = null, bar;
  var preview = new URLSearchParams(location.search).get('preview');
  if (['bf26', 'bf26-pre', 'bf26-reveal'].indexOf(preview) === -1) preview = '';
  function now() { return anchor + (performance.now() - anchorAt); }
  function formatCountdown(target) {
    var seconds = Math.max(0, Math.ceil((Number(target) - now()) / 1000));
    return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24,
      Math.floor(seconds / 60) % 60, seconds % 60]
      .map(function (n) { return String(n).padStart(2, '0'); }).join(':');
  }
  function link() { return '/black-friday' + (state && state.preview ? '?preview=' + state.preview : ''); }
  function updateProductBanner() {
    var crumbs = document.querySelector('#pdp .pdp__crumbs');
    var banner = document.querySelector('.bf26-product-banner');
    if (!state || !state.active) { if (banner) banner.remove(); return; }
    if (crumbs && !banner) {
      banner = document.createElement('aside'); banner.className = 'bf26-product-banner container';
      var a = document.createElement('a'); a.href = link();
      a.textContent = 'Black Friday: 3 one-time deals. Mix, match & save →';
      banner.appendChild(a); crumbs.after(banner);
    }
  }
  function paint() {
    if (!state) return;
    if (!bar) {
      bar = document.createElement('a'); bar.id = 'bf26SiteCountdown'; bar.className = 'bf26-site-countdown';
      bar.setAttribute('aria-label', 'Black Friday sale countdown');
      document.body.prepend(bar);
      if (!document.querySelector('.site-header')) document.body.classList.add('bf26-no-header');
    }
    bar.hidden = state.phase === 'after';
    document.documentElement.classList.toggle('bf26-countdown-visible', !bar.hidden);
    bar.href = link();
    bar.textContent = (state.active ? 'Black Friday ends in ' : 'Black Friday starts in ') +
      formatCountdown(Date.parse(state.active ? state.endsAt : state.startsAt)).split(':')
        .map(function (value, index) { return Number(value) + ['d', 'h', 'm', 's'][index]; }).join(' ') +
      (state.active ? ' — Shop the deals' : '');
    updateProductBanner();
  }
  function tick() {
    if (!state) return;
    var time = now();
    var phase = time < Date.parse(state.revealsAt) ? 'pre' : time < Date.parse(state.startsAt) ? 'reveal'
      : time < Date.parse(state.endsAt) ? 'active' : 'after';
    if (state.phase !== phase) {
      state = Object.assign({}, state, { phase: phase, active: phase === 'active' });
      window.dispatchEvent(new CustomEvent('doco:bf26', { detail: state }));
      refresh().catch(function () {});
    }
    paint();
    window.dispatchEvent(new CustomEvent('doco:bf26-tick', { detail: { state: state, now: time } }));
  }
  function refresh() {
    if (pending) return pending;
    pending = fetch('/api/promo/bf26' + (preview ? '?preview=' + preview : ''), {
      cache: 'no-store', signal: AbortSignal.timeout(10000),
    }).then(function (r) { if (!r.ok) throw new Error('Could not verify sale availability.'); return r.json(); })
      .then(function (next) {
        if (!Number.isFinite(next.serverNow) || !['pre', 'reveal', 'active', 'after'].includes(next.phase)) throw new Error('Invalid sale clock.');
        // Preserve elapsed time across fixed-state preview refreshes.
        if (!state || !next.preview || state.preview !== next.preview) {
          anchor = next.serverNow; anchorAt = performance.now();
        }
        state = next; paint();
        window.dispatchEvent(new CustomEvent('doco:bf26', { detail: state }));
        return state;
      }).finally(function () { pending = null; });
    return pending;
  }
  var api = { getState: function () { return state; }, now: now, formatCountdown: formatCountdown, refresh: refresh };
  window.docoBF26 = api;
  api.ready = refresh();
  api.ready.catch(function () { /* No confirmed state means no sale controls. */ });
  window.setInterval(tick, 1000);
  window.setInterval(function () { refresh().catch(function () {}); }, 60000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) refresh().catch(function () {}); });
  document.addEventListener('click', function (event) {
    if (!state || !state.preview) return;
    var a = event.target.closest('a[href]');
    if (!a || a.getAttribute('href').startsWith('#')) return;
    var url = new URL(a.href, location.href);
    if (url.origin !== location.origin || url.pathname.startsWith('/api/')) return;
    url.searchParams.set('preview', state.preview); a.href = url.href;
  }, true);
}());
