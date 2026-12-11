import { stripe, initializeStripe, pool, getStripeSync } from '../server/stripe.mjs';
import { CATALOG, purchaseModes } from '../server/catalog.mjs';
import { pathToFileURL } from 'node:url';
import { findCatalogProduct } from '../server/catalog-matching.mjs';
import { synchronizeCheckoutCatalog } from '../server/catalog-resolution.mjs';
import { LIVE_CATALOG } from '../server/live-catalog.mjs';

function resolveTargetProduct(products, sku, mode, isProduction) {
  if (isProduction) {
    const pinnedProductId = LIVE_CATALOG[sku]?.[mode]?.[0] || LIVE_CATALOG[sku]?.once?.[0];
    if (pinnedProductId && !pinnedProductId.startsWith('prod_PENDING_')) {
      const pinned = products.find(p => p.id === pinnedProductId);
      if (!pinned) throw new Error(`Pinned live product ${pinnedProductId} for ${sku}/${mode} was not found in active Stripe products.`);
      return pinned;
    }
  }
  return findCatalogProduct(products, sku, mode);
}

export async function ensureCatalog({ applyLive = false, dryRun = false } = {}) {
  const isProduction = process.env.NODE_ENV === 'production';
  // Never auto-create live replacements on startup or an accidental seed run.
  if (isProduction && !applyLive && !dryRun) {
    await synchronizeCheckoutCatalog({ stripe, sync: getStripeSync(), production: true });
    console.log('Verified existing live catalog; no Stripe records were changed. Pass --plan to preview or --apply-live to create new live prices.');
    return;
  }
  const products = await stripe.products.list({ active: true, limit: 100 }).autoPagingToArray({ limit: 10000 });
  const createdLiveIds = {};
  for (const [sku, item] of Object.entries(CATALOG)) {
    createdLiveIds[sku] = {};
    for (const mode of purchaseModes(item)) {
      let product = resolveTargetProduct(products, sku, mode, isProduction);
      if (!product) {
        if (dryRun) {
          console.log(`[PLAN] Create product: "${item.name}" (metadata.doco_sku="${sku}", shippable=true)`);
          console.log(`[PLAN] Create ${mode} price on new "${item.name}": $${(item[mode] / 100).toFixed(2)} USD${mode === 'sub' ? '/month' : ''}`);
          continue;
        }
        product = await stripe.products.create({
          name: item.name, shippable: true, metadata: { doco_sku: sku },
        }, { idempotencyKey: `doco-product-${sku}` });
        products.push(product);
        console.log(`Created product: ${item.name} (${product.id})`);
      } else if (product.metadata?.doco_sku !== sku || !product.shippable) {
        if (dryRun) {
          console.log(`[PLAN] Update product ${product.id} ("${product.name}"): metadata.doco_sku="${sku}", shippable=true`);
        } else {
          product = await stripe.products.update(product.id, {
            metadata: { doco_sku: sku }, shippable: true,
          });
          products[products.findIndex(p => p.id === product.id)] = product;
        }
      }
      if (!dryRun) {
        // Incremental backfill follows creation time, not metadata updates.
        await getStripeSync().syncSingleEntity(product.id);
      }
      const prices = await stripe.prices.list({ product: product.id, active: true, limit: 100 })
        .autoPagingToArray({ limit: 10000 });
      const existing = prices.find(p => p.unit_amount === item[mode] && p.currency === 'usd' &&
        (mode === 'sub' ? p.recurring?.interval === 'month' && p.recurring.interval_count === 1 : !p.recurring));
      if (existing) {
        createdLiveIds[sku][mode] = [product.id, existing.id];
        if (dryRun) console.log(`[PLAN] Keep existing ${sku}/${mode} price ${existing.id} on ${product.id} ($${(item[mode] / 100).toFixed(2)})`);
      } else if (dryRun) {
        console.log(`[PLAN] Create ${sku}/${mode} price on ${product.id} ("${product.name}"): $${(item[mode] / 100).toFixed(2)} USD${mode === 'sub' ? '/month' : ''}`);
      } else {
        const price = await stripe.prices.create({
          product: product.id, currency: 'usd', unit_amount: item[mode],
          ...(mode === 'sub' ? { recurring: { interval: 'month' } } : {}),
          metadata: { doco_mode: mode },
        }, { idempotencyKey: `doco-price-${sku}-${mode}-${item[mode]}` });
        createdLiveIds[sku][mode] = [product.id, price.id];
        console.log(`Created ${sku}/${mode} price ${price.id} on ${product.id} ($${(item[mode] / 100).toFixed(2)})`);
      }
      // Note: Old subscription prices are NEVER archived so existing subscribers
      // remain untouched. Old one-time prices are also left intact (checkout
      // matches by exact unit_amount) so historical records stay intact.
    }
    if (!dryRun) console.log(`Ready: ${item.name} (${purchaseModes(item).join(', ')})`);
  }
  if (dryRun) {
    console.log('[PLAN] No Stripe shipping product or shipping coupon is required (free US shipping on every order).');
    console.log('[PLAN] No subscription prices are modified or archived; existing subscribers are untouched.');
    return;
  }
  // Secure guest subscription management via Stripe's email-login portal.
  const configurations = await stripe.billingPortal.configurations.list({ active: true, limit: 100 });
  let portal = configurations.data.find(c => c.metadata?.doco_portal === 'true');
  if (!portal) portal = await stripe.billingPortal.configurations.create({
    business_profile: { headline: 'Manage your DOCO subscriptions' },
    login_page: { enabled: true },
    features: {
      customer_update: { enabled: true, allowed_updates: ['email'] },
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      subscription_cancel: { enabled: true, mode: 'at_period_end' },
    },
    metadata: { doco_portal: 'true' },
  }, { idempotencyKey: 'doco-portal-config' });
  else if (portal.features.customer_update.allowed_updates.includes('shipping')) {
    portal = await stripe.billingPortal.configurations.update(portal.id, {
      features: { customer_update: { enabled: true, allowed_updates: ['email'] } },
    });
  }
  console.log(`Subscription management ready: ${!!portal.login_page?.url}`);
  await getStripeSync().syncBackfill({ object: 'product' });
  await getStripeSync().syncBackfill({ object: 'price' });
  if (isProduction && applyLive) {
    console.log('Update server/live-catalog.mjs with these verified live IDs:');
    console.log(JSON.stringify(createdLiveIds, null, 2));
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const applyLive = process.argv.includes('--apply-live');
    const dryRun = process.argv.includes('--plan');
    const account = await initializeStripe();
    console.log(`Preparing catalog in connected account ${account.id}${dryRun ? ' (DRY RUN)' : ''}`);
    await ensureCatalog({ applyLive, dryRun });
  } catch (error) {
    console.error('Catalog setup failed:', error.message);
    process.exitCode = 1;
  } finally {
    await pool.end();
    process.exit(process.exitCode || 0);
  }
}
