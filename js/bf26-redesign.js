/* Page-local presentation only. Campaign state and checkout remain owned by the existing scripts. */
(function () {
  'use strict';
  var page = document.body;
  if (!page.classList.contains('bf-page')) return;

  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var offerData = null;
  var offerSection = document.getElementById('bfOffers');
  var offerCards = document.getElementById('bfOfferCards');
  var sticky = document.querySelector('.bf-sticky-shop');
  var offerVisible = false;
  var phone = window.matchMedia('(max-width: 700px)');
  var titleBreak = document.querySelector('#bfTitle br');
  var titleSpace = null;
  function syncLiveHeadline() {
    if (!titleBreak) return;
    if (phone.matches) {
      if (titleSpace && titleSpace.parentNode) titleSpace.parentNode.removeChild(titleSpace);
      titleSpace = null;
      titleBreak.style.display = '';
      return;
    }
    if (!titleSpace && titleBreak.parentNode) {
      titleSpace = document.createTextNode(' ');
      titleBreak.parentNode.insertBefore(titleSpace, titleBreak.nextSibling);
    }
    titleBreak.style.display = 'none';
  }
  function liveOffersAreNear() {
    if (!page.classList.contains('bf-live-prototype') || !window.matchMedia('(max-width: 700px)').matches || !offerCards) return true;
    return offerCards.getBoundingClientRect().top <= window.innerHeight * 1.75;
  }

  function setLivePrototype() {
    page.classList.add('bf-live-prototype');
    syncLiveHeadline();
  }

  function renderSticky() {
    var suppressLiveSticky = page.classList.contains('bf-live-prototype') && liveOffersAreNear();
    if (sticky) sticky.classList.toggle('is-visible',
      page.classList.contains('bf-revealed-shop') && !suppressLiveSticky && !offerVisible && phone.matches);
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
    var presentationVisible = Boolean(state && (state.phase === 'reveal' || state.phase === 'active'));
    var price = document.querySelector('.bf-hero__deal');
    if (price) price.hidden = !(state && (state.phase === 'active' || state.phase === 'reveal'));
    page.classList.toggle('bf-revealed-shop', presentationVisible);
    page.classList.toggle('bf-live-shop', Boolean(state && state.active && state.phase === 'active'));
    setLivePrototype();
    renderSticky();
  }

  function initOfferPlacement() {
    var hero = document.querySelector('.bf-hero');
    if (hero && offerSection && offerSection.previousElementSibling !== hero) hero.after(offerSection);
  }

  function initSticky() {
    if (!offerCards || !sticky) return;
    sticky.addEventListener('click', function () {
      offerCards.scrollIntoView({ behavior: motion.matches ? 'auto' : 'smooth', block: 'start' });
    });
    function updateOfferVisibility(entries) {
      offerVisible = entries
        ? entries.some(function (entry) { return entry.isIntersecting; })
        : (function () {
          var bounds = offerCards.getBoundingClientRect();
          return bounds.top < window.innerHeight && bounds.bottom > 0;
        })();
      renderSticky();
    }
    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(updateOfferVisibility, { threshold: 0 });
      observer.observe(offerCards);
    } else {
      var updateFallback = function () { updateOfferVisibility(); };
      window.addEventListener('scroll', updateFallback, { passive: true });
      window.addEventListener('resize', updateFallback);
      updateFallback();
    }
    phone.addEventListener('change', renderSticky);
    window.addEventListener('scroll', renderSticky, { passive: true });
    window.addEventListener('resize', renderSticky);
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
    initOfferPlacement();
    setLivePrototype();
    initSticky();
    initEntrances();
    page.classList.add('bf-motion-ready');
    phone.addEventListener('change', syncLiveHeadline);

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
