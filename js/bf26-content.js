/* Presentation only: reuse canonical facts and the existing server-anchored sale clock. */
(function () {
  'use strict';
  if (!document.body.classList.contains('bf-page')) return;

  var dialog = document.getElementById('bfFactsDialog');
  var returnFocus = null;
  var previousOverflow = '';

  var panelButtons = Array.from(document.querySelectorAll('[data-bf-panel]'));
  var sourceRoot = document.getElementById('shopIngredients');
  function initPanels() {
    if (!dialog || !panelButtons.length || !panelButtons.every(function (button) {
      return document.querySelector('#ingredients-' + button.dataset.bfPanel + ' .facts');
    })) return false;
    panelButtons.forEach(function (button) {
      var source = document.getElementById('ingredients-' + button.dataset.bfPanel);
      var facts = source && source.querySelector('.facts');
      var title = source && source.querySelector('h3');
      var preview = button.querySelector('.bf-panel-preview');
      if (!facts || !title || !preview || !dialog) {
        button.disabled = true;
        return;
      }
      preview.replaceChildren(facts.cloneNode(true));
      button.disabled = false;
      button.setAttribute('aria-haspopup', 'dialog');
      button.setAttribute('aria-controls', dialog.id);
      button.setAttribute('aria-label', 'View full Supplement Facts for ' + title.textContent);
      button.addEventListener('click', function () {
        document.getElementById('bfFactsTitle').textContent = title.textContent;
        document.getElementById('bfFactsBody').replaceChildren(facts.cloneNode(true));
        returnFocus = button;
        previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialog.showModal();
      });
    });
    return true;
  }
  // The shared engine awaits checkout readiness before rendering its canonical panels.
  // Watch the existing renderer instead of copying ingredients or racing that request.
  panelButtons.forEach(function (button) { button.disabled = true; });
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
      signup.hidden = Boolean(state.active);
    });
    var popup = document.getElementById('pop');
    if (popup && state.active) {
      popup.hidden = true;
      popup.classList.remove('is-on');
    }
    if (!revealed && dialog && dialog.open) dialog.close();
    updateDeadline(state);
  }

  function updateDeadline(state) {
    var api = window.docoBF26;
    if (!state || !api || typeof api.formatCountdown !== 'function') return;
    var target = Date.parse(state.active ? state.endsAt : state.startsAt);
    var readable = api.formatCountdown(target).split(':').map(function (part, i) {
      return Number(part) + ['d', 'h', 'm', 's'][i];
    }).join(' ');
    document.querySelectorAll('[data-bf-deadline-clock]').forEach(function (clock) {
      clock.textContent = (state.active ? 'Ends in ' : 'Starts in ') + readable;
    });
  }

  if (window.docoBF26) {
    window.docoBF26.ready.then(update).catch(function () { /* Keep unrevealed sections hidden on failure. */ });
    window.addEventListener('doco:bf26', function (event) { update(event.detail); });
    window.addEventListener('doco:bf26-tick', function (event) {
      if (event.detail) updateDeadline(event.detail.state);
    });
  }
})();
