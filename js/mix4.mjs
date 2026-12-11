// Shared validation keeps the regular mix-and-match bundles separate from BF offers.
export const FORMULAS = Object.freeze({
  sleep: 'Sleep', sport: 'Sports Energy', calm: 'Calm + Stress', multi: 'Multivitamin',
});
export function mixTarget(sku) {
  return sku === 'mix2' ? 2 : sku === 'mix3' ? 3 : sku === 'stack' ? 4 : null;
}
export function normalizeMix(mix, target = 4) {
  if (!Number.isInteger(target) || target < 1 || target > 12) {
    throw new Error('Invalid mix pack size.');
  }
  if (!mix || typeof mix !== 'object' || Array.isArray(mix) ||
      Object.keys(mix).some(sku => !Object.hasOwn(FORMULAS, sku))) {
    throw new Error(`Choose exactly ${target} boxes from the four formulas.`);
  }
  const result = {};
  let total = 0;
  for (const sku of Object.keys(FORMULAS)) {
    const qty = Object.hasOwn(mix, sku) ? mix[sku] : 0;
    if (!Number.isInteger(qty) || qty < 0 || qty > target) throw new Error(`Invalid Mix & Match ${target} quantity.`);
    if (qty) result[sku] = qty;
    total += qty;
  }
  if (total !== target) throw new Error(`Choose exactly ${target} boxes.`);
  return result;
}
export function mixKey(mix, target = 4) { return JSON.stringify(normalizeMix(mix, target)); }
export function mixSummary(mix, target = 4) {
  return Object.entries(normalizeMix(mix, target)).map(([sku, qty]) => `${qty}x ${FORMULAS[sku]}`).join(', ');
}
export function mountPicker(root, onChange, target = 4) {
  const mix = Object.fromEntries(Object.keys(FORMULAS).map(sku => [sku, 0]));
  root.className = 'mix4-picker';
  root.setAttribute('aria-label', `Choose exactly ${target} boxes`);
  root.innerHTML = `<strong>Choose exactly ${target} boxes · repeats welcome</strong>` +
    Object.entries(FORMULAS).map(([sku, name]) =>
      `<div class="mix4-row"><img src="/assets/pouch-${sku}.webp" alt=""><label id="mix4-${sku}">${name}</label><button type="button" data-mix-sku="${sku}" data-mix-step="-1" aria-label="Remove ${name}">−</button><output class="mix4-count" aria-labelledby="mix4-${sku}" data-mix-count="${sku}">0</output><button type="button" data-mix-sku="${sku}" data-mix-step="1" aria-label="Add ${name}">+</button></div>`).join('') +
    `<div class="mix4-total" role="status" aria-live="polite"><span>Your mix</span><strong data-mix-total>0 / ${target} boxes</strong></div><p class="mix4-summary" data-mix-summary></p>`;
  function paint() {
    const total = Object.values(mix).reduce((a, b) => a + b, 0);
    root.querySelector('[data-mix-total]').textContent = `${total} / ${target} boxes`;
    root.querySelector('[data-mix-summary]').textContent = Object.entries(mix).filter(([, qty]) => qty).map(([sku, qty]) => `${qty}x ${FORMULAS[sku]}`).join(', ');
    root.querySelectorAll('[data-mix-count]').forEach(el => { el.textContent = mix[el.dataset.mixCount]; });
    root.querySelectorAll('[data-mix-step]').forEach(button => {
      button.disabled = +button.dataset.mixStep === 1 ? total >= target : !mix[button.dataset.mixSku];
    });
    onChange(total === target ? normalizeMix(mix, target) : null);
  }
  root.addEventListener('click', event => {
    const button = event.target.closest('[data-mix-step]');
    if (!button || button.disabled) return;
    mix[button.dataset.mixSku] += +button.dataset.mixStep;
    paint();
  });
  paint();
}
