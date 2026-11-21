/* Page-local media enhancement. Photos remain usable without JavaScript or video. */
(function () {
  'use strict';
  var motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  var frames = Array.from(document.querySelectorAll('[data-bf-video]'));
  if (!frames.length) return;

  function fail(frame) {
    frame.classList.add('is-failed');
    frame.classList.remove('is-playing');
    var video = frame.querySelector('video');
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  function stop(frame) {
    var video = frame.querySelector('video');
    frame.classList.remove('is-playing');
    video.pause();
    if (motion.matches) {
      video.removeAttribute('src');
      video.load();
    }
  }
  function play(frame) {
    if (motion.matches || frame.classList.contains('is-failed') || document.hidden) return;
    var video = frame.querySelector('video');
    if (!video.getAttribute('src')) {
      video.muted = true;
      video.defaultMuted = true;
      video.src = video.dataset.src;
      video.load();
    }
    var request = video.play();
    if (request) request.catch(function (error) {
      // Battery-saving/autoplay policies should leave the poster, not a blank frame.
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') fail(frame);
    });
  }
  frames.forEach(function (frame) {
    var poster = frame.querySelector('.bf-video-poster');
    var video = frame.querySelector('video');
    function posterReady() {
      if (poster.naturalWidth) frame.classList.add('has-poster');
    }
    poster.addEventListener('load', posterReady);
    poster.addEventListener('error', function () { frame.classList.remove('has-poster'); });
    posterReady();
    video.addEventListener('playing', function () {
      if (motion.matches) return stop(frame);
      frame.classList.add('is-playing');
    });
    video.addEventListener('error', function () {
      if (video.getAttribute('src')) fail(frame);
    });
  });
  // Observe actual visibility: hidden, unrevealed cards never request video bytes.
  var observer = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      entry.target.dataset.inView = entry.isIntersecting ? 'true' : 'false';
      if (entry.isIntersecting) play(entry.target);
      else stop(entry.target);
    });
  }, { threshold: 0.05 });
  frames.forEach(function (frame) { observer.observe(frame); });
  function refresh() {
    frames.forEach(function (frame) {
      if (!motion.matches && !document.hidden && frame.dataset.inView === 'true') play(frame);
      else stop(frame);
    });
  }
  motion.addEventListener('change', refresh);
  document.addEventListener('visibilitychange', refresh);
})();
