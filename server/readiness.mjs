import { CATALOG, purchaseModes } from './catalog.mjs';

// Test and live prices can share an account ID. Never decide readiness from
// just one live price or from account.charges_enabled alone.
export function catalogReadiness(prices, { production = false } = {}) {
  const expectedLive = production;
  const products = Object.entries(CATALOG).map(([sku, item]) => ({
    sku, name: item.name,
    ...Object.fromEntries(purchaseModes(item).map(mode => [mode,
      prices.some(p => p.sku === sku && p.mode === mode &&
        p.unit_amount === item[mode] && p.livemode === expectedLive)])),
  }));
  return {
    ready: products.every(p => purchaseModes(CATALOG[p.sku]).every(mode => p[mode])),
    products, shipping: { free: true },
  };
}

export function portalReady(portal) {
  return !!(portal?.active && portal.login_page?.enabled && portal.login_page?.url &&
    portal.features?.subscription_cancel?.enabled &&
    portal.features.subscription_cancel.mode === 'at_period_end' &&
    portal.features?.payment_method_update?.enabled);
}
