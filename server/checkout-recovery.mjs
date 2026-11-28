// Applied at the single server-side Session creation boundary, after either
// regular-catalog or Black Friday parameters have been built.
export function withCheckoutRecovery(params, now = Date.now()) {
  return {
    ...params,
    consent_collection: { ...params.consent_collection, promotions: 'auto' },
    after_expiration: {
      ...params.after_expiration,
      recovery: { ...params.after_expiration?.recovery, enabled: true, allow_promotion_codes: true },
    },
    expires_at: Math.floor(now / 1000) + 2 * 60 * 60,
  };
}
