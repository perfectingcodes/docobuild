// Midnight EST Nov 25 through the end of Nov 30, America/New_York.
export const BF26_START = Date.parse('2026-11-25T00:00:00-05:00');
export const BF26_END = Date.parse('2026-12-01T00:00:00-05:00');
export const BF26_CHOICES = {
  sleep: 'Sleep', sport: 'Sports Energy', calm: 'Calm + Stress', multi: 'Multivitamin',
};

export function bf26State({ now = Date.now(), preview, production = false } = {}) {
  const phase = now < BF26_START ? 'before' : now >= BF26_END ? 'after' : 'active';
  const isPreview = !production && preview === 'bf26';
  return { phase, active: phase === 'active' || isPreview, preview: isPreview, endsAt: new Date(BF26_END).toISOString() };
}

export function bf26Checkout(cart, options = {}) {
  const state = bf26State(options);
  const quantity = cart.filter(i => i.sku === 'stack' && i.mode === 'once').reduce((n, i) => n + i.qty, 0);
  if (!state.active || !quantity) return null;
  if (quantity > 3) throw new Error('Black Friday Variety Packs are limited to 3 per checkout.');
  return { ...state, quantity };
}

export function bf26Fields() {
  return [{
    key: 'free_box', type: 'dropdown', optional: false,
    label: { type: 'custom', custom: 'Choose your FREE 5th box' },
    dropdown: { options: Object.entries(BF26_CHOICES).map(([value, label]) => ({ value, label })) },
  }];
}

export function bf26Choice(session) {
  if (session.metadata?.promo !== 'bf26') return null;
  const choice = session.custom_fields?.find(f => f.key === 'free_box')?.dropdown?.value;
  if (!Object.hasOwn(BF26_CHOICES, choice || '')) throw new Error('BF26 order is missing its required free-box selection.');
  return choice;
}

export function bf26PackingLine(session) {
  const choice = bf26Choice(session);
  if (!choice) return '';
  const quantity = Number(session.metadata?.promo_qty);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 3) throw new Error('Invalid BF26 pack quantity.');
  return `BF26: + 1 free ${BF26_CHOICES[choice]} + 1 Sample Pack` +
    (quantity > 1 ? ` per Variety Pack (${quantity} packs: ${quantity} free ${BF26_CHOICES[choice]} boxes + ${quantity} Sample Packs total)` : '');
}

export function checkoutAttribution(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  return Object.fromEntries(Object.entries(input)
    .filter(([key, value]) => /^utm_[a-z0-9_]{1,40}$/.test(key) && typeof value === 'string' && value.trim())
    .sort(([a], [b]) => a.localeCompare(b)).slice(0, 10)
    .map(([key, value]) => [key, value.trim().slice(0, 200)]));
}
