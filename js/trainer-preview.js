/* Link list for the DOCO Trainers mock-up: one button to clear the demo state in this browser. */
(function () {
  var b = document.getElementById('lkReset'), m = document.getElementById('lkResetMsg');
  if (!b) return;
  b.addEventListener('click', function () {
    ['doco_trainer_mock', 'doco_trainer_unlocked', 'doco_trainer_done'].forEach(function (k) { try { localStorage.removeItem(k); } catch (e) {} });
    m.textContent = 'Done. The demo is back to the start.';
  });
}());
