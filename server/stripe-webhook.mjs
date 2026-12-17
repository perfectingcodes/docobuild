// Preserve managed Stripe sync and fulfillment; optional explicitly configured
// dashboard endpoints may use STRIPE_WEBHOOK_SECRET on the same URL.
export function createStripeWebhookHandler({ stripe, getSync, fulfill, trackOrder, trackMetaPurchase, env = process.env }) {
  return async (req, res) => {
    const signature = req.headers['stripe-signature'];
    if (!signature) return res.status(400).json({ error: 'Missing signature' });
    let event;
    try {
      const sync = getSync();
      if (env.STRIPE_WEBHOOK_SECRET) {
        try { event = stripe.webhooks.constructEvent(req.body, signature, env.STRIPE_WEBHOOK_SECRET); }
        catch { /* The existing managed endpoint retains its own signing secret. */ }
      }
      if (event) await sync.processEvent(event);
      else {
        await sync.processWebhook(req.body, signature);
        event = JSON.parse(req.body.toString('utf8'));
      }
    } catch {
      return res.status(400).json({ error: 'Webhook signature or processing failed' });
    }
    res.json({ received: true });
    // Neither marketing nor email provider latency/failure holds up Stripe.
    for (const hook of [fulfill, trackOrder, trackMetaPurchase].filter(Boolean)) {
      Promise.resolve().then(() => hook(event)).catch(error => console.error('Stripe post-processing failed:', error?.message || error?.name || String(error)));
    }
  };
}
