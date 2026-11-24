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
  var creatorCards = Array.from(document.querySelectorAll('[data-bf-creator]'));
  var heroStage = document.querySelector('.bf-box-stage');
  var heroFine = document.querySelector('.bf-hero__fine');
  var heroStats = document.querySelector('.bf-hero__stats');
  var titleBreak = document.querySelector('#bfTitle br');
  var titleSpace = null;
  var headerLogo = document.querySelector('#siteHeader .brand img');
  var originalHeaderLogo = headerLogo ? headerLogo.getAttribute('src') : null;
  var liveStageWrap = document.createElement('section');
  var liveStageContainer = document.createElement('div');
  var liveStageSlot = null;
  var liveFineSlot = null;
  var liveStatsSlot = null;
  liveStageWrap.className = 'bf-live-stage';
  liveStageWrap.setAttribute('aria-label', 'DOCO creator partner');
  liveStageContainer.className = 'container bf-live-stage__container';
  liveStageWrap.appendChild(liveStageContainer);

  function makeRestoreSlot(node) {
    if (!node || !node.parentNode) return null;
    var slot = document.createComment(' DOCO live layout restore point ');
    node.parentNode.insertBefore(slot, node);
    return slot;
  }

  function moveToLiveLayout(node, slot) {
    if (node && slot && slot.parentNode) liveStageContainer.appendChild(node);
  }

  function restoreFromLiveLayout(node, slot) {
    if (!node || !slot || !slot.parentNode) return;
    slot.parentNode.insertBefore(node, slot);
    slot.parentNode.removeChild(slot);
  }

  function liveOffersAreNear() {
    if (!page.classList.contains('bf-live-prototype') || !phone.matches || !offerCards) return true;
    return offerCards.getBoundingClientRect().top <= window.innerHeight * 1.75;
  }

  function syncLiveHeadline(active) {
    if (!titleBreak) return;
    if (!active || phone.matches) {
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

  function setLivePrototype(active) {
    var enabled = Boolean(active && new URLSearchParams(window.location.search).get('preview') === 'bf26');
    if (enabled === page.classList.contains('bf-live-prototype')) {
      syncLiveHeadline(enabled);
      return;
    }
    page.classList.toggle('bf-live-prototype', enabled);
    if (enabled) {
      if (headerLogo) headerLogo.setAttribute('src', '/assets/logo-orange.png');
      if (!liveStageSlot) liveStageSlot = makeRestoreSlot(heroStage);
      if (!liveFineSlot) liveFineSlot = makeRestoreSlot(heroFine);
      if (!liveStatsSlot) liveStatsSlot = makeRestoreSlot(heroStats);
      if (offerSection && offerSection.parentNode) offerSection.parentNode.insertBefore(liveStageWrap, offerSection.nextSibling);
      moveToLiveLayout(heroStage, liveStageSlot);
      moveToLiveLayout(heroFine, liveFineSlot);
      moveToLiveLayout(heroStats, liveStatsSlot);
      syncLiveHeadline(true);
      return;
    }
    restoreFromLiveLayout(heroStage, liveStageSlot);
    restoreFromLiveLayout(heroFine, liveFineSlot);
    restoreFromLiveLayout(heroStats, liveStatsSlot);
    liveStageSlot = liveFineSlot = liveStatsSlot = null;
    if (headerLogo && originalHeaderLogo) headerLogo.setAttribute('src', originalHeaderLogo);
    if (liveStageWrap.parentNode) liveStageWrap.parentNode.removeChild(liveStageWrap);
    syncLiveHeadline(false);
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
    setLivePrototype(Boolean(state && state.active && state.phase === 'active' && state.preview === 'bf26'));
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
    initOfferPlacement();
    initSticky();
    initCreatorVideos();
    initEntrances();
    page.classList.add('bf-motion-ready');
    phone.addEventListener('change', function () {
      syncLiveHeadline(page.classList.contains('bf-live-prototype'));
    });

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
