(function () {
  'use strict';
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;

  var motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  var reducedMotion = motionQuery.matches;
  var pouchMap = {
    'pouch-multi.webp': 'assets/home/sachet-multi.webp',
    'pouch-sport.webp': 'assets/home/sachet-sport.webp',
    'pouch-calm.webp': 'assets/home/sachet-calm.webp',
    'pouch-sleep.webp': 'assets/home/sachet-sleep.webp'
  };

  function mapped(value) {
    if (!value) return value;
    var result = value;
    Object.keys(pouchMap).forEach(function (oldPath) {
      result = result.replace(new RegExp('(?:assets/)?' + oldPath.replace('.', '\\.'), 'g'), pouchMap[oldPath]);
    });
    return result;
  }

  function replacePouchImage(img) {
    var src = img.getAttribute('src');
    var next = mapped(src);
    if (next && next !== src) img.setAttribute('src', next);
    if (/assets\/home\/sachet-(multi|sport|calm|sleep)\.webp/.test(next || src || '')) {
      img.width = 640;
      img.height = 800;
    }
    var srcset = img.getAttribute('srcset');
    if (srcset) {
      var nextSet = mapped(srcset);
      if (nextSet !== srcset) img.setAttribute('srcset', nextSet);
    }
  }

  function replacePouchMask(el) {
    var style = el.getAttribute('style');
    if (!style || !/pouch-(multi|sport|calm|sleep)\.webp/.test(style)) return;
    var next = mapped(style);
    if (next !== style) el.setAttribute('style', next);
  }

  function replacePouchAssets(root) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches('img')) replacePouchImage(root);
    if (root.matches && root.matches('[style]')) replacePouchMask(root);
    root.querySelectorAll('img').forEach(replacePouchImage);
    root.querySelectorAll('[style]').forEach(replacePouchMask);
  }

  replacePouchAssets(document);
  new MutationObserver(function (records) {
    records.forEach(function (record) {
      if (record.type === 'childList') {
        record.addedNodes.forEach(function (node) {
          if (node.nodeType === 1) replacePouchAssets(node);
        });
      } else if (record.type === 'attributes') {
        if (record.target.matches('img')) replacePouchImage(record.target);
        else if (record.attributeName === 'style') replacePouchMask(record.target);
      }
    });
  }).observe(document.documentElement, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ['src', 'srcset', 'style']
  });

  var videos = [].slice.call(document.querySelectorAll('[data-home-video]'));
  if (!videos.length) return;
  function start(video) {
    if (reducedMotion) return;
    var frame = video.closest('.home-video-frame');
    if (!frame || frame.classList.contains('is-failed')) return;
    if (video.dataset.started === '1') {
      var resumed = video.play();
      if (resumed && resumed.catch) resumed.catch(function () {});
      return;
    }
    var src = video.getAttribute('data-video-src');
    if (!src) return;
    video.dataset.started = '1';
    video.src = src;
    video.load();
    var playback = video.play();
    if (playback && playback.catch) playback.catch(function () {});
  }
  function pause(video) {
    if (!video.paused) video.pause();
  }
  videos.forEach(function (video) {
    video.preload = 'none';
    video.muted = true;
    video.playsInline = true;
    video.addEventListener('playing', function () {
      var frame = video.closest('.home-video-frame');
      if (frame) frame.classList.add('is-playing');
    });
    video.addEventListener('error', function () {
      var frame = video.closest('.home-video-frame');
      if (frame) {
        frame.classList.remove('is-playing');
        frame.classList.add('is-failed');
      }
      pause(video);
    });
  });

  if (!('IntersectionObserver' in window)) return;
  var pageLoaded = document.readyState === 'complete';
  window.addEventListener('load', function () { pageLoaded = true; attemptHero(); }, { once: true });
  var hero = document.querySelector('[data-home-video="hero"]');
  var heroVisible = false;
  function attemptHero() {
    if (hero && pageLoaded && heroVisible && hero.posterReady) start(hero);
  }
  if (hero) {
    var heroPoster = hero.closest('.home-video-frame').querySelector('.home-video-poster');
    hero.posterReady = !!(heroPoster && heroPoster.complete && heroPoster.naturalWidth);
    if (heroPoster && !hero.posterReady) {
      heroPoster.addEventListener('load', function () { hero.posterReady = true; attemptHero(); }, { once: true });
    }
  }
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      var video = entry.target;
      if (video === hero) {
        heroVisible = entry.isIntersecting;
        if (heroVisible) attemptHero();
        else pause(video);
        return;
      }
      if (entry.isIntersecting) start(video);
      else pause(video);
    });
  }, { threshold: 0.18, rootMargin: '0px' });
  function observeVideos() {
    videos.forEach(function (video) { observer.observe(video); });
  }
  if (!reducedMotion) observeVideos();
  var onMotionChange = function (event) {
    reducedMotion = event.matches;
    if (reducedMotion) {
      videos.forEach(function (video) {
        observer.unobserve(video);
        pause(video);
        var frame = video.closest('.home-video-frame');
        if (frame) frame.classList.remove('is-playing');
        video.removeAttribute('src');
        video.dataset.started = '';
        video.load();
      });
    } else {
      observeVideos();
    }
  };
  if (motionQuery.addEventListener) motionQuery.addEventListener('change', onMotionChange);
  else if (motionQuery.addListener) motionQuery.addListener(onMotionChange);
})();
