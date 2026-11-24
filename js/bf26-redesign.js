/* Page-local presentation only. Campaign state and checkout remain owned by the existing scripts. */
(function () {
  'use strict';
  var page = document.body;
  if (!page.classList.contains('bf-page')) return;

  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var offerData = null;
  var offerSection = document.getElementById('bfOffers');
  var sticky = document.querySelector('.bf-sticky-shop');
  var offerVisible = false;
  var live = false;
  var phone = window.matchMedia('(max-width: 700px)');
  var creatorCards = Array.from(document.querySelectorAll('[data-bf-creator]'));

  function renderSticky() {
    if (sticky) sticky.classList.toggle('is-visible', live && !offerVisible && phone.matches);
  }

  function money(cents) {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
  }

  function renderSavings() {
    document.querySelectorAll('[data-offer-savings]').forEach(function (badge) {
      var key = badge.dataset.offerSavings;
      var info = offerData && offerData.offers && offerData.offers[key];
      if (info && Number.isFinite(info.savingsCents) && info.savingsCents > 0) {
        badge.textContent = 'SAVE ' + money(info.savingsCents);
        badge.dataset.savingsSource = 'site-data';
        return;
      }
      badge.textContent = badge.dataset.fallback || 'BEST VALUE';
      badge.dataset.savingsSource = 'fallback';
    });
  }

  function setLiveState(state) {
    live = Boolean(state && state.active && state.phase === 'active');
    var presentationVisible = Boolean(state && (state.phase === 'reveal' || state.phase === 'active'));
    var price = document.querySelector('.bf-hero__deal');
    var strip = document.querySelector('.bf-deal-strip');
    if (price) price.hidden = !(state && (state.phase === 'active' || state.phase === 'reveal'));
    if (strip) strip.hidden = !presentationVisible;
    renderSticky();
    page.classList.toggle('bf-live-shop', live);
    page.classList.toggle('bf-revealed-shop', presentationVisible);
  }

  function initOfferNavigation() {
    var hero = document.querySelector('.bf-hero');
    var strip = document.querySelector('.bf-deal-strip');
    if (hero && offerSection && offerSection.previousElementSibling !== hero) hero.after(offerSection);
    if (!strip) return;
    var highlighted = null;
    var highlightTimer = null;
    strip.querySelectorAll('[data-offer-jump]').forEach(function (button) {
      button.addEventListener('click', function () {
        if (!page.classList.contains('bf-revealed-shop')) return;
        var target = document.querySelector('[data-offer="' + button.dataset.offerJump + '"]');
        if (!target) return;
        if (highlightTimer) window.clearTimeout(highlightTimer);
        if (highlighted) highlighted.classList.remove('is-jump-highlight');
        highlighted = target;
        target.classList.add('is-jump-highlight');
        target.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'center' });
        highlightTimer = window.setTimeout(function () {
          target.classList.remove('is-jump-highlight');
          highlighted = null;
          highlightTimer = null;
        }, 2200);
      });
    });
  }

  function initSticky() {
    if (!offerSection || !sticky) return;
    sticky.addEventListener('click', function () {
      offerSection.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'start' });
    });
    if (!('IntersectionObserver' in window)) return;
    var observer = new IntersectionObserver(function (entries) {
      offerVisible = entries.some(function (entry) { return entry.isIntersecting; });
      renderSticky();
    }, { threshold: 0 });
    observer.observe(offerSection);
    phone.addEventListener('change', renderSticky);
  }

  function initCreatorVideos() {
    function stopOthers(except) {
      creatorCards.forEach(function (card) {
        if (card === except) return;
        var video = card.querySelector('video');
        if (!video) return;
        video.pause();
        card.classList.remove('is-playing');
        video.controls = false;
      });
    }
    creatorCards.forEach(function (card) {
      var button = card.querySelector('.bf-creator-play');
      var video = card.querySelector('video');
      if (!button || !video) return;
      button.addEventListener('click', function () {
        stopOthers(card);
        if (!video.getAttribute('src')) {
          video.src = video.dataset.src;
          video.load();
        }
        video.muted = false;
        video.defaultMuted = false;
        video.controls = true;
        var request = video.play();
        if (request && typeof request.catch === 'function') {
          request.catch(function () {
            video.controls = false;
            card.classList.remove('is-playing');
            button.focus();
          });
        }
      });
      video.addEventListener('play', function () { stopOthers(card); });
      video.addEventListener('playing', function () { card.classList.add('is-playing'); });
      video.addEventListener('pause', function () {
        if (video.ended) card.classList.remove('is-playing');
      });
      video.addEventListener('ended', function () {
        card.classList.remove('is-playing');
        video.controls = false;
        button.focus();
      });
      video.addEventListener('error', function () {
        card.classList.remove('is-playing');
        video.controls = false;
        video.removeAttribute('src');
        video.load();
      });
    });
    motion.addEventListener('change', function (event) {
      if (!event.matches) return;
      creatorCards.forEach(function (card) {
        var video = card.querySelector('video');
        if (!video) return;
        video.pause();
        video.removeAttribute('src');
        video.load();
        video.controls = false;
        card.classList.remove('is-playing');
      });
    });
  }

  function initEntrances() {
    if (motion.matches || !('IntersectionObserver' in window)) return;
    var targets = Array.from(document.querySelectorAll('.bf-page [data-bf-enter]'));
    if (!targets.length) return;
    var observer = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('bf-entered');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08 });
    targets.forEach(function (target) { observer.observe(target); });
    motion.addEventListener('change', function (event) {
      if (event.matches) {
        targets.forEach(function (target) { target.classList.remove('bf-entered'); });
        observer.disconnect();
      }
    });
  }

  function boot() {
    initOfferNavigation();
    initSticky();
    initCreatorVideos();
    initEntrances();
    page.classList.add('bf-motion-ready');

    var api = window.docoBF26;
    if (!api) return;
    if (typeof api.getState === 'function') setLiveState(api.getState());
    if (api.ready && typeof api.ready.then === 'function') {
      api.ready.then(setLiveState).catch(function () { setLiveState(null); });
    }
    window.addEventListener('doco:bf26', function (event) { setLiveState(event.detail); });
    window.addEventListener('doco:bf26-tick', function (event) {
      if (event.detail) setLiveState(event.detail.state);
    });
  }

  fetch('/assets/bf26-visual-data.json', { credentials: 'same-origin', cache: 'no-cache' })
    .then(function (response) {
      if (!response.ok) throw new Error('Visual offer data unavailable');
      return response.json();
    })
    .then(function (data) { offerData = data; renderSavings(); })
    .catch(function () { renderSavings(); });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
