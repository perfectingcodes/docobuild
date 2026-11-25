(function () {
  'use strict';
  if (location.pathname !== '/' && location.pathname !== '/index.html') return;

  var stage = document.querySelector('.hero-box-stage');
  if (!stage) return;

  var boxes = Array.prototype.slice.call(stage.querySelectorAll('.hero-box'));
  var motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  var finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  function resetDepth() {
    boxes.forEach(function (box) {
      box.style.removeProperty('--parallax-x');
      box.style.removeProperty('--parallax-y');
    });
  }

  function handlePointerMove(event) {
    if (motionPreference.matches || !finePointer.matches || event.pointerType === 'touch') return;
    var bounds = stage.getBoundingClientRect();
    var x = ((event.clientX - bounds.left) / bounds.width - 0.5) * 2;
    var y = ((event.clientY - bounds.top) / bounds.height - 0.5) * 2;
    boxes.forEach(function (box, index) {
      var depth = 2 + index * 1.1;
      box.style.setProperty('--parallax-x', (x * depth).toFixed(1) + 'px');
      box.style.setProperty('--parallax-y', (y * depth).toFixed(1) + 'px');
    });
  }

  stage.addEventListener('pointermove', handlePointerMove);
  stage.addEventListener('pointerleave', resetDepth);
  function handleMotionChange() {
    resetDepth();
  }
  if (motionPreference.addEventListener) motionPreference.addEventListener('change', handleMotionChange);
  else if (motionPreference.addListener) motionPreference.addListener(handleMotionChange);
})();
