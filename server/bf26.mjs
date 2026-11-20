// Midnight EST Nov 25 through the end of Nov 30, America/New_York.
export const BF26_START = Date.parse('2026-11-25T00:00:00-05:00');
export const BF26_END = Date.parse('2026-12-01T00:00:00-05:00');
export const BF26_REVEAL = Date.parse('2026-11-24T08:00:00-05:00');
export const BF26_CHOICES = {
  sleep: 'Sleep', sport: 'Sports Energy', calm: 'Calm + Stress', multi: 'Multivitamin',
};

export function bf26State({ now = Date.now(), preview, production = false } = {}) {
  const selectedPreview = !production && ['bf26', 'bf26-pre', 'bf26-reveal'].includes(preview) ? preview : false;
  // A preview uses a server-selected simulated instant, never the device clock.
  const serverNow = selectedPreview === 'bf26' ? BF26_START + 12 * 3600000
    : selectedPreview === 'bf26-pre' ? BF26_REVEAL - 24 * 3600000
    : selectedPreview === 'bf26-reveal' ? BF26_REVEAL + 3600000 : now;
  const phase = serverNow < BF26_REVEAL ? 'pre' : serverNow < BF26_START ? 'reveal'
    : serverNow < BF26_END ? 'active' : 'after';
  return { phase, active: phase === 'active', preview: selectedPreview, serverNow,
    startsAt: new Date(BF26_START).toISOString(), endsAt: new Date(BF26_END).toISOString(),
    revealsAt: new Date(BF26_REVEAL).toISOString() };
}

export function bf26Choice(session) {
  if (session.metadata?.promo !== 'bf26' || session.metadata?.bf26_version === '2') return null;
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
