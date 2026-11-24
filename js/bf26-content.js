/* Presentation only: reuse the canonical Supplement Facts renderer. */
(function () {
  'use strict';
  if (!document.body.classList.contains('bf-page')) return;

  var dialog = document.getElementById('bfFactsDialog');
  var returnFocus = null;
  var previousOverflow = '';

  var panelTriggers = Array.from(document.querySelectorAll('[data-bf-panel]'));
  var sourceRoot = document.getElementById('shopIngredients');
  function initPanels() {
    if (!dialog || !panelTriggers.length || !panelTriggers.every(function (trigger) {
      return document.querySelector('#ingredients-' + trigger.dataset.bfPanel + ' .facts');
    })) return false;
    panelTriggers.forEach(function (trigger) {
      var source = document.getElementById('ingredients-' + trigger.dataset.bfPanel);
      var facts = source && source.querySelector('.facts');
      var title = source && source.querySelector('h3');
      var preview = trigger.querySelector('.bf-panel-preview');
      if (!facts || !title || !dialog) {
        if (trigger.tagName === 'BUTTON') trigger.disabled = true;
        return;
      }
      if (preview) preview.replaceChildren(facts.cloneNode(true));
      if (trigger.tagName === 'BUTTON') trigger.disabled = false;
      trigger.setAttribute('aria-haspopup', 'dialog');
      trigger.setAttribute('aria-controls', dialog.id);
      trigger.setAttribute('aria-label', 'View full Supplement Facts for ' + title.textContent);
      trigger.addEventListener('click', function (event) {
        event.preventDefault();
        document.getElementById('bfFactsTitle').textContent = title.textContent;
        document.getElementById('bfFactsBody').replaceChildren(facts.cloneNode(true));
        returnFocus = trigger;
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialog.showModal();
      });
    });
    return true;
  }
  // The shared engine awaits checkout readiness before rendering its canonical panels.
  // Watch the existing renderer instead of copying ingredients or racing that request.
  panelTriggers.forEach(function (trigger) {
    if (trigger.tagName === 'BUTTON') trigger.disabled = true;
  });
  if (!initPanels() && sourceRoot) {
    var observer = new MutationObserver(function () {
      if (initPanels()) observer.disconnect();
    });
    observer.observe(sourceRoot, { childList: true, subtree: true });
  }

  if (dialog) {
    var close = dialog.querySelector('[data-bf-panel-close]');
    if (close) close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (event) {
      if (event.target !== dialog) return;
      var rect = dialog.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right ||
          event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
    });
    dialog.addEventListener('close', function () {
      document.body.style.overflow = previousOverflow;
      if (returnFocus && returnFocus.isConnected && !returnFocus.closest('[hidden]')) returnFocus.focus();
    });
  }

  function update(state) {
    if (!state) return;
    var revealed = state.phase === 'reveal' || state.active;
    document.querySelectorAll('[data-bf-revealed]').forEach(function (section) {
      section.hidden = !revealed;
    });
    var footer = document.querySelector('.footer');
    if (footer) footer.hidden = state.phase === 'pre';
    document.querySelectorAll('.footer .signup').forEach(function (signup) {
      signup.hidden = Boolean(revealed);
    });
    var popup = document.getElementById('pop');
    if (popup && state.active) {
      popup.hidden = true;
      popup.classList.remove('is-on');
    }
    if (!revealed && dialog && dialog.open) dialog.close();
  }

  if (window.docoBF26) {
    window.docoBF26.ready.then(update).catch(function () { /* Keep unrevealed sections hidden on failure. */ });
    window.addEventListener('doco:bf26', function (event) { update(event.detail); });
  }
})();
