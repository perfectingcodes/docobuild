// Shared validation keeps the regular four-box bundle separate from BF offers.
export const FORMULAS = Object.freeze({
  sleep: 'Sleep', sport: 'Sports Energy', calm: 'Calm + Stress', multi: 'Multivitamin',
});
export function normalizeMix(mix) {
  if (!mix || typeof mix !== 'object' || Array.isArray(mix) ||
      Object.keys(mix).some(sku => !Object.hasOwn(FORMULAS, sku))) {
    throw new Error('Choose exactly 4 boxes from the four formulas.');
  }
  const result = {};
  let total = 0;
  for (const sku of Object.keys(FORMULAS)) {
    const qty = Object.hasOwn(mix, sku) ? mix[sku] : 0;
    if (!Number.isInteger(qty) || qty < 0 || qty > 4) throw new Error('Invalid Mix & Match 4 quantity.');
    if (qty) result[sku] = qty;
    total += qty;
  }
  if (total !== 4) throw new Error('Choose exactly 4 boxes.');
  return result;
}
export function mixKey(mix) { return JSON.stringify(normalizeMix(mix)); }
export function mixSummary(mix) {
  return Object.entries(normalizeMix(mix)).map(([sku, qty]) => `${qty}x ${FORMULAS[sku]}`).join(', ');
}
export function mountPicker(root, onChange) {
  const mix = Object.fromEntries(Object.keys(FORMULAS).map(sku => [sku, 0]));
  root.className = 'mix4-picker';
  root.setAttribute('aria-label', 'Choose exactly 4 boxes');
  root.innerHTML = '<strong>Choose exactly 4 boxes · repeats welcome</strong>' +
    Object.entries(FORMULAS).map(([sku, name]) =>
      `<div class="mix4-row"><img src="/assets/pouch-${sku}.webp" alt=""><label id="mix4-${sku}">${name}</label><button type="button" data-mix-sku="${sku}" data-mix-step="-1" aria-label="Remove ${name}">−</button><output class="mix4-count" aria-labelledby="mix4-${sku}" data-mix-count="${sku}">0</output><button type="button" data-mix-sku="${sku}" data-mix-step="1" aria-label="Add ${name}">+</button></div>`).join('') +
    '<div class="mix4-total" role="status" aria-live="polite"><span>Your mix</span><strong data-mix-total>0 / 4 boxes</strong></div><p class="mix4-summary" data-mix-summary></p>';
  function paint() {
    const total = Object.values(mix).reduce((a, b) => a + b, 0);
    root.querySelector('[data-mix-total]').textContent = `${total} / 4 boxes`;
    root.querySelector('[data-mix-summary]').textContent = Object.entries(mix).filter(([, qty]) => qty).map(([sku, qty]) => `${qty}x ${FORMULAS[sku]}`).join(', ');
    root.querySelectorAll('[data-mix-count]').forEach(el => { el.textContent = mix[el.dataset.mixCount]; });
    root.querySelectorAll('[data-mix-step]').forEach(button => {
      button.disabled = +button.dataset.mixStep === 1 ? total >= 4 : !mix[button.dataset.mixSku];
    });
    onChange(total === 4 ? normalizeMix(mix) : null);
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-mix-step]');
    if (!button || button.disabled) return;
    mix[button.dataset.mixSku] += +button.dataset.mixStep;
    paint();
  });
  paint();
}
