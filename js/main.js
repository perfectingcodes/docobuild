/* ============================================================
   DOCO — shared site engine (home · shop · product)
   catalog · overlays (bag / checkout / quiz / toast) · header
   showcase (scroll-pinned + pointer tilt) · product grid · PDP
   ============================================================ */
(async function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var money = function (n) { return '$' + n.toFixed(2); };
  var CFG = window.DOCO_COMMERCE || {};
  // Start checkout readiness check immediately without blocking initial page render.
  var commerce = { enabled: false, testMode: false };
  var COMMERCE_READY = false, COMMERCE_ENABLED = false;
  var readinessPromise = fetch('/api/commerce', { signal: AbortSignal.timeout(12000) })
    .then(function (r) { if (!r.ok) throw new Error('Checkout is unavailable'); return r.json(); })
    .then(function (data) { commerce = data || commerce; })
    .catch(function () { /* Fail closed: keep the catalog usable when checkout is down. */ });
  var MIX4 = await import('/js/mix4.mjs');
  var selectedMix = null;
  function productUrl(sku) { return '/product?sku=' + (sku === 'stack' ? 'mix-match-4' : sku === 'mix3' ? 'mix-match-3' : sku === 'mix2' ? 'mix-match-2' : sku); }
  function validMix(mix, sku) { try { return MIX4.normalizeMix(mix, MIX4.mixTarget(sku || 'stack')); } catch (_) { return null; } }
  function isMixSku(sku) { return sku === 'mix2' || sku === 'mix3' || sku === 'stack'; }
  // The footer must work even while checkout readiness is still loading.
  bindNewsletter();
  var reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var promoQuery = new URLSearchParams(location.search);
  var attribution = {};
  try { attribution = JSON.parse(sessionStorage.getItem('doco_attribution') || '{}') || {}; } catch (_) {}
  promoQuery.forEach(function (value, key) {
    if (/^utm_[a-z0-9_]{1,40}$/.test(key) && value) attribution[key] = value.slice(0, 200);
  });
  try { sessionStorage.setItem('doco_attribution', JSON.stringify(attribution)); } catch (_) {}
  var notice = $('.launch-notice');
  if (!notice) {
    notice = document.createElement('p'); notice.className = 'launch-notice';
    notice.textContent = 'Free US shipping on every order';
    document.body.prepend(notice);
  }
  var slowNoticeTimer = setTimeout(function () {
    if (!COMMERCE_READY) notice.textContent = 'Checking secure checkout availability.';
  }, 1500);
  var esc = function (s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'); };

  /* ---------- first-party analytics: anonymous session id, no personal data ---------- */
  var SID = ''; try { SID = localStorage.getItem('doco_sid') || ''; if (!/^[a-zA-Z0-9-]{8,64}$/.test(SID)) { SID = (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2)); localStorage.setItem('doco_sid', SID); } } catch (_) { SID = 'anon-' + Math.random().toString(36).slice(2, 14); }
  function track(type, meta) {
    try {
      var w = window.innerWidth, device = w < 700 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop', ref = '';
      try { ref = document.referrer ? new URL(document.referrer).host : ''; } catch (_) {}
      if (ref === location.host) ref = '';
      var body = JSON.stringify({ type: type, sid: SID, path: location.pathname + (location.search.indexOf('sku=') > -1 ? location.search : ''), ref: ref, device: device, meta: meta || {} });
      if (navigator.sendBeacon) navigator.sendBeacon('/api/track', new Blob([body], { type: 'application/json' }));
      else fetch('/api/track', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: body, keepalive: true }).catch(function () {});
    } catch (_) {}
  }
  track('pageview');

  /* ---------- type preview switcher: ?font=bricolage|unbounded|syne|space|anton (sticks for the session; ?font=default clears) ---------- */
  (function () {
    var FONTS = { unbounded: 'Unbounded:wght@700;800', syne: 'Syne:wght@700;800', space: 'Space+Grotesk:wght@700', anton: 'Anton' };
    var q = new URLSearchParams(location.search).get('font'), f;
    try { if (q) { if (q === 'default' || q === 'bricolage') localStorage.removeItem('doco_font'); else localStorage.setItem('doco_font', q); } f = localStorage.getItem('doco_font'); } catch (_) { f = q; }
    if (!f || !FONTS[f]) return;
    document.documentElement.dataset.font = f;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=' + FONTS[f] + '&display=swap'; document.head.appendChild(l);
  })();

  /* ---------- catalog ---------- */
  $$('.slide__inside ul').forEach(function (list) {
    list.tabIndex = 0;
    list.setAttribute('aria-label', 'Active ingredients and amounts; scroll to see the complete list');
  });
  var P = {
    multi: { kind: 'formula', name: 'Multivitamin', eyebrow: 'The daily foundation', tag: 'From someday to every day.', flavor: 'Cranberry', price: 34.95, sub: 29.71, color: '#ef8120', img: 'assets/multivitamin-tall.jpg', pouch: 'assets/pouch-multi.webp', strip: 'assets/strip-multi.webp',
      desc: 'Ten vitamins and minerals in one cranberry-flavored strip. 30 strips per full-size box.',
      pills: ['10 nutrients', '30 strips', 'Cranberry'], callouts: ['10 nutrients', 'D3 800 IU', 'B12 1,500 mcg'],
      benefits: ['Vitamins A, D3 and K2', 'Vitamin B5, vitamin B6, biotin, folate and vitamin B12', 'Iodine and manganese'],
      ingredients: [['Vitamin A', '900 mcg', 'Supports normal vision and immune function'], ['Vitamin D3', '800 IU', 'Helps calcium absorption'], ['Vitamin K2', '120 mcg', 'Supports normal bone health'], ['Vitamin B5', '5 mg', 'Energy metabolism'], ['Vitamin B6', '2 mg', 'Energy metabolism'], ['Biotin', '300 mcg', 'Energy metabolism'], ['Folate', '400 mcg', 'Supports DNA formation'], ['Vitamin B12', '1,500 mcg', 'Nerve function and red blood cell formation'], ['Iodine', '150 mcg', 'Helps make thyroid hormones'], ['Manganese', '2 mg', 'Cellular support']], other: 'Pullulan, cellulose, natural cranberry flavor, lecithin, mannitol, sorbitol syrup, erythritol, steviol glycosides.', chooseIf: 'you want an easy-to-carry vitamin habit with nutrients that support everyday functions.', strips: 30,
      inside: 'A daily blend of essential vitamins and minerals in a fast-dissolving oral strip. Cranberry flavored. The full panel is printed on every box.',
      gallery: ['assets/home/art-multi-poster.webp', 'assets/home/xmas-grinch-multi.webp', 'assets/home/art-multi-sky.webp', 'assets/home/art-multi-woman.webp', 'assets/home/art-multi-ribbon.webp', 'assets/home/art-multi-portrait.webp'] },
    sport: { kind: 'formula', name: 'Sports Energy', eyebrow: 'Caffeine + L-theanine', tag: '80 mg caffeine + L-theanine. No drink to carry.', flavor: 'Strawberry + mint', price: 34.95, sub: 29.71, color: '#d63a30', img: 'assets/sports-energy.jpg', pouch: 'assets/pouch-sport.webp', strip: 'assets/strip-sport.webp',
      desc: 'A labeled 80 mg of natural caffeine with L-theanine and B12 — a measured option for the gym, the office, the next move. No drink to carry.',
      pills: ['80 mg caffeine', 'L-theanine', 'Strawberry-mint'], callouts: ['80 mg caffeine', 'L-theanine 30 mg', 'Vitamin B12'],
      benefits: ['Natural caffeine 80 mg per strip', 'L-theanine 30 mg per strip', 'Vitamin B12 1,500 mcg per strip'],
      ingredients: [['Natural caffeine', '80 mg', 'The formula’s stimulant for alertness'], ['L-theanine', '30 mg', 'A tea-associated amino acid included alongside caffeine'], ['Vitamin B12', '1,500 mcg', 'Supports normal nerves and red blood cells — not a stimulant']], other: 'Pullulan, cellulose, mannitol, monk fruit extract, erythritol, natural strawberry flavor, sunflower lecithin, menthol crystals, spearmint flavor, peppermint flavor, steviol glycosides.', chooseIf: 'you want a portable caffeine option for your active-day routine.', strips: 30,
      inside: '80 mg caffeine paired with 30 mg L-theanine and vitamin B12 in a strawberry + mint strip. Follow the directions and warnings on the box.',
      gallery: ['assets/home/art-sport-poster.webp', 'assets/home/xmas-reindeer-sport.webp', 'assets/home/art-sport-sky.webp', 'assets/home/art-sport-ribbon.webp', 'assets/box-sport-berries.jpg', 'assets/box-sport-sky.jpg'] },
    calm: { kind: 'formula', name: 'Calm + Stress', eyebrow: 'L-theanine + botanicals', tag: '50 mg L-theanine + 5 botanicals.', flavor: 'Lemon', price: 34.95, sub: 29.71, color: '#2592c9', img: 'assets/calm-stress.jpg', pouch: 'assets/pouch-calm.webp', strip: 'assets/strip-calm.webp',
      desc: 'A lemon strip with SunTheanine® L-theanine, holy basil, passionflower, lemon balm, ashwagandha and chamomile.',
      pills: ['L-theanine 50 mg', '5 botanicals', 'Lemon'], callouts: ['L-theanine 50 mg', 'Holy basil 30 mg', 'Lemon flavor'],
      benefits: ['SunTheanine® L-theanine 50 mg — a tea-associated amino acid', 'Holy basil 30 mg, passionflower 10 mg and lemon balm 10 mg per strip', 'Ashwagandha 5 mg and chamomile flower extract 5 mg per strip'],
      ingredients: [['SunTheanine® L-theanine', '50 mg', 'A tea-associated amino acid'], ['Holy basil', '30 mg', 'Botanical ingredient in this formula'], ['Passionflower', '10 mg', 'Botanical ingredient in this formula'], ['Lemon balm', '10 mg', 'Botanical ingredient in this formula'], ['Ashwagandha', '5 mg', 'Botanical ingredient in this formula'], ['Chamomile flower extract (Matricaria chamomilla)', '5 mg', 'Botanical ingredient in this formula']], other: 'Pullulan, cellulose, monk fruit extract, medium-chain triglycerides, pectin, natural lemon flavor, sunflower lecithin, steviol glycosides.', chooseIf: 'you want a portable addition to your pause-and-reset ritual.', strips: 30,
      inside: 'L-theanine and five botanicals in a lemon-flavored strip. Responses vary; follow the directions and warnings on the box.',
      gallery: ['assets/home/art-calm-poster.webp', 'assets/home/xmas-stocking-calm.webp', 'assets/home/art-calm-sky.webp', 'assets/home/art-calm-woman.webp', 'assets/home/art-calm-lemon-ice.webp', 'assets/home/art-calm-ribbon.webp'] },
    sleep: { kind: 'formula', name: 'Sleep', eyebrow: 'Tart cherry + saffron', tag: 'Tart cherry, saffron and B6. No added melatonin.', flavor: 'Cranberry', price: 34.95, sub: 29.71, color: '#6a4fc9', img: 'assets/sleep.jpg', pouch: 'assets/pouch-sleep.webp', strip: 'assets/strip-sleep.webp',
      desc: 'Tart cherry 50 mg, saffron 14 mg and vitamin B6 1.4 mg in a cranberry strip. No added melatonin.',
      pills: ['Tart cherry', 'Saffron', 'No added melatonin'], callouts: ['Tart cherry 50 mg', 'Saffron 14 mg', 'No added melatonin'],
      benefits: ['Tart cherry 50 mg per strip', 'Saffron 14 mg per strip', 'Vitamin B6 1.4 mg per strip — no added melatonin'],
      ingredients: [['Tart cherry', '50 mg', 'Botanical ingredient in this formula'], ['Saffron', '14 mg', 'Botanical ingredient in this formula'], ['Vitamin B6', '1.4 mg', 'Supports normal nervous system function and neurotransmitter production']], other: 'Pullulan, cellulose, mannitol, sunflower lecithin, pectin, natural cranberry flavor, steviol glycosides.', chooseIf: 'you want to make winding down a more intentional part of your day.', strips: 30, note: 'No added melatonin in the formula.',
      inside: 'Tart cherry, saffron and vitamin B6 in a cranberry strip. No added melatonin. Follow the directions and warnings on the box.',
      gallery: ['assets/home/art-sleep-poster.webp', 'assets/home/xmas-santa-sleep.webp', 'assets/home/art-sleep-sky.webp', 'assets/home/art-sleep-lavender.webp', 'assets/home/art-sleep-ribbon.webp', 'assets/box-sleep-sky.jpg'] },
    mix2: { kind: 'bundle', includes: ['multi', 'sport', 'calm', 'sleep'], boxes: 2, name: 'Mix & Match 2', eyebrow: '2-box bundle', tag: 'Two boxes. Your mix.', strips: 60, price: 59.90, sub: 50.92, color: '#2592c9', img: 'assets/crew-mockup.jpg', pouch: 'assets/pouch-stack.webp',
      desc: 'Choose any 2 full-size boxes in any combination of Sleep, Sports Energy, Calm + Stress and Multivitamin. Repeats welcome. 60 strips total.',
      pills: ['Choose 2 boxes', '$29.95/box', '2 boxes · 60 strips'], benefits: ['Two full-size boxes in your chosen mix', '$29.95/box — save $10.00 vs. buying 2 singles', '2 boxes · 60 strips · Save 15% with Subscribe & Save'],
      inside: 'Choose 2 boxes from Sleep, Sports Energy, Calm + Stress and Multivitamin. Choose any combination, including repeats.', gallery: ['assets/home/art-four-fan.webp', 'assets/home/xmas-tree-four.webp', 'assets/home/art-four-sky.webp', 'assets/box-grass-four.jpg'] },
    mix3: { kind: 'bundle', includes: ['multi', 'sport', 'calm', 'sleep'], boxes: 3, name: 'Mix & Match 3', eyebrow: '3-box bundle', tag: 'Three boxes. Your mix.', strips: 90, price: 84.85, sub: 72.12, color: '#ef8120', img: 'assets/crew-mockup.jpg', pouch: 'assets/pouch-stack.webp',
      desc: 'Choose any 3 full-size boxes in any combination of Sleep, Sports Energy, Calm + Stress and Multivitamin. Repeats welcome. 90 strips total.',
      pills: ['Choose 3 boxes', '$28.28/box', '3 boxes · 90 strips'], benefits: ['Three full-size boxes in your chosen mix', '$28.28/box — save $20.00 vs. buying 3 singles', '3 boxes · 90 strips · Save 15% with Subscribe & Save'],
      inside: 'Choose 3 boxes from Sleep, Sports Energy, Calm + Stress and Multivitamin. Choose any combination, including repeats.', gallery: ['assets/home/art-four-sky.webp', 'assets/home/art-four-fan.webp', 'assets/box-grass-four.jpg'] },
    stack: { kind: 'bundle', includes: ['multi', 'sport', 'calm', 'sleep'], boxes: 4, badge: '1 box free', name: 'Mix & Match 4', eyebrow: '4-box bundle', tag: 'Four boxes. Your mix.', strips: 120, price: 104.85, sub: 89.12, color: '#17130d', img: 'assets/crew-mockup.jpg', pouch: 'assets/pouch-stack.webp',
      desc: 'Choose exactly 4 full-size boxes in any combination of Sleep, Sports Energy, Calm + Stress and Multivitamin. Repeats welcome. 120 strips total.',
      pills: ['1 box free', '$26.21/box', '4 boxes · 120 strips'], benefits: ['Four full-size boxes in your chosen mix', '1 box free vs. buying 4 singles ($26.21/box)', '4 boxes · 120 strips · Save 15% with Subscribe & Save'],
      inside: 'Choose 4 boxes from Sleep, Sports Energy, Calm + Stress and Multivitamin. Choose any combination, including repeats.', gallery: ['assets/home/art-four-sky.webp', 'assets/home/art-four-fan.webp', 'assets/box-grass-four.jpg'] },
    sample: { kind: 'bundle', includes: ['multi', 'sport', 'calm', 'sleep'], name: 'Sample Pack', eyebrow: 'Try DOCO', tag: 'Start small. Find your favorites.', strips: 4, price: 11.99, color: '#ef8120', img: 'assets/pouch-stack.webp', pouch: 'assets/pouch-stack.webp',
      desc: 'Try DOCO with a 4-strip Sample Pack for $11.99. A simple way to explore the collection before choosing a full-size pack.',
      pills: ['4 strips', 'Sample size', 'One-time purchase'], benefits: ['Try DOCO before choosing a full-size pack', '4 strips per pack', 'One-time purchase — no subscription'],
      inside: '4 sample strips. This is a sample-size pack, not four full-size boxes.', gallery: ['assets/pouch-stack.webp'] }
  };
  var ORDER = ['multi', 'sport', 'calm', 'sleep', 'mix2', 'mix3', 'stack', 'sample'];
  var FREE_SHIP = (CFG.freeShippingOver != null ? CFG.freeShippingOver : 0), SHIP_FEE = (CFG.shippingFee != null ? CFG.shippingFee : 0);

  /* ---------- overlays (injected so every page has them) ---------- */
  document.body.insertAdjacentHTML('beforeend',
    '<div class="bag-scrim" id="bagScrim" hidden></div>' +
    '<aside class="bag" id="bag" aria-hidden="true" aria-label="Your bag">' +
      '<div class="bag__head"><h3>Your bag <span class="bag__count" id="bagCount">0</span></h3><button type="button" class="bag__close" data-bag-close aria-label="Close bag">&times;</button></div>' +
      '<div class="bag__ship"><div class="bag__shipbar"><i id="shipBar"></i></div><p id="shipMsg"></p></div>' +
      '<div class="bag__items" id="bagItems"></div>' +
      '<div class="bag__foot"><div class="bag__totals">' +
      '<div class="bag__row bag__row--meta"><span>Subtotal</span><span id="bagSub">$0.00</span></div>' +
      '<div class="bag__row bag__row--meta"><span>Shipping</span><span>Free</span></div>' +
      '<div class="bag__row bag__row--total"><span>Total</span><b id="bagTotal">$0.00</b></div></div>' +
      '<p class="bag__note">Free US shipping on every order. Subscriptions ship monthly &mdash; cancel anytime.</p>' +
      '<button type="button" class="btn btn--solid btn--block btn--lg" id="checkoutBtn">Checkout <span class="arr">&rarr;</span></button>' +
      '<button type="button" class="btn btn--text btn--block" data-bag-close>Continue shopping</button></div></aside>' +
    '<div class="modal modal--quiz" id="quiz-modal" aria-hidden="true" role="dialog" aria-label="Find your formula"><div class="modal__scrim"></div><div class="modal__panel modal__panel--quiz">' +
      '<div class="qm__head"><div class="qm__brand"><img src="assets/mark-orange.png" alt=""><span>Find your formula</span></div><span class="qm__count" id="qCount">1 / 5</span><button type="button" class="modal__close" data-modal-close aria-label="Close">&times;</button></div>' +
      '<div class="qm__bar"><i id="qBar"></i></div><div class="qm__step" id="qStep"></div><div class="qm__foot"><button type="button" class="qm__back" id="qBack" hidden>&larr; Back</button><button type="button" class="qm__next" id="qNext" hidden>Continue &rarr;</button></div></div></div>' +
    '<div class="toast" id="toast" role="status" aria-live="polite"></div>');

  /* ---------- scroll lock · toast · header · drawer ---------- */
  var locks = 0;
  function lock(on) { locks = Math.max(0, locks + (on ? 1 : -1)); document.body.style.overflow = locks ? 'hidden' : ''; document.body.classList.toggle('is-locked', !!locks); document.dispatchEvent(new CustomEvent('doco:lock')); }
  var toastEl = $('#toast'), toastT;
  function toast(html) { toastEl.innerHTML = html; toastEl.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(function () { toastEl.classList.remove('show'); }, 2800); }
  var header = $('#siteHeader');
  if (header) { var onScroll = function () { header.classList.toggle('is-solid', window.scrollY > 40); }; onScroll(); window.addEventListener('scroll', onScroll, { passive: true }); }
  var burger = $('#burger'), drawer = $('#drawer'), scrim = $('#scrim');
  function openDrawer() { drawer.classList.add('open'); drawer.setAttribute('aria-hidden', 'false'); scrim.hidden = false; requestAnimationFrame(function () { scrim.classList.add('show'); }); burger.setAttribute('aria-expanded', 'true'); lock(true); }
  function closeDrawer() { if (!drawer || !drawer.classList.contains('open')) return; drawer.classList.remove('open'); drawer.setAttribute('aria-hidden', 'true'); scrim.classList.remove('show'); burger.setAttribute('aria-expanded', 'false'); lock(false); setTimeout(function () { if (!scrim.classList.contains('show')) scrim.hidden = true; }, 400); }
  if (burger) { burger.addEventListener('click', function () { drawer.classList.contains('open') ? closeDrawer() : openDrawer(); }); scrim.addEventListener('click', closeDrawer); $$('[data-drawer-close]', drawer).forEach(function (b) { b.addEventListener('click', closeDrawer); }); $$('a', drawer).forEach(function (a) { a.addEventListener('click', closeDrawer); }); }

  /* ---------- purchase-mode toggles ---------- */
  function initModes(root) {
    var cards = $$('[data-sku]', root); if (root !== document && root.matches && root.matches('[data-sku]')) cards.unshift(root);
    cards.forEach(function (card) {
      if (card.dataset.modeInit) return; card.dataset.modeInit = '1';
      var p = P[card.dataset.sku]; if (!p) return;
      if (p.sub == null) { card.dataset.mode = 'once'; $$('[data-mode="sub"]', card).forEach(function (button) { button.remove(); }); }
      else { card.dataset.mode = card.dataset.mode || 'sub'; }
      var priceEls = $$('[data-price]', card), btns = $$('.mode__opt', card);
      function paint() {
        var sub = card.dataset.mode === 'sub' && p.sub != null, q = +(card.dataset.qty || 1);
        priceEls.forEach(function (el) { el.innerHTML = money((sub ? p.sub : p.price) * q) + (sub ? '<small>/mo</small>' : ''); });
        btns.forEach(function (b) { var on = b.dataset.mode === card.dataset.mode; b.classList.toggle('is-on', on); b.setAttribute('aria-checked', on); });
      }
      btns.forEach(function (b) { b.addEventListener('click', function () { card.dataset.mode = b.dataset.mode; paint(); }); });
      $$('[data-qty-step]', card).forEach(function (b) { b.addEventListener('click', function () { card.dataset.qty = Math.max(1, Math.min(10, (+(card.dataset.qty || 1)) + Number(b.dataset.qtyStep))); var v = $('[data-qty-val]', card); if (v) v.textContent = card.dataset.qty; paint(); }); });
      paint();
    });
  }
  initModes(document);

  /* ---------- cart ---------- */
  var cart = [], mixNeedsSelection = false;
  function loadCart() {
    cart = []; mixNeedsSelection = false;
    if (!COMMERCE_ENABLED) return;
    try {
      var stored = JSON.parse(localStorage.getItem('doco_cart') || '[]');
      if (Array.isArray(stored)) cart = stored.filter(function (l) {
        if (l && isMixSku(l.sku) && !validMix(l.mix, l.sku)) { mixNeedsSelection = true; return false; }
        return l && ORDER.indexOf(l.sku) >= 0 && ['once', 'sub'].indexOf(l.mode) >= 0 && (l.mode !== 'sub' || P[l.sku].sub != null) && Number.isInteger(l.qty) && l.qty > 0 && l.qty <= 20;
      }).slice(0, 20);
    } catch (e) {}
  }
  var bag = $('#bag'), bagScrim = $('#bagScrim'), bagItems = $('#bagItems'), bagSub = $('#bagSub'), bagTotal = $('#bagTotal'), bagCount = $('#bagCount'), headCount = $('#cartCount'), shipBar = $('#shipBar'), shipMsg = $('#shipMsg'), checkoutBtn = $('#checkoutBtn');
  function save() { try { localStorage.setItem('doco_cart', JSON.stringify(cart)); } catch (e) {} track('cart_update', { items: cart.map(function (l) { return { sku: l.sku, mode: l.mode, qty: l.qty }; }) }); }
  function linePrice(l) { return l.mode === 'sub' ? P[l.sku].sub : P[l.sku].price; }
  function subtotal() { return cart.reduce(function (s, l) { return s + linePrice(l) * l.qty; }, 0); }
  function shippingSubtotal() { return 0; }
  function count() { return cart.reduce(function (s, l) { return s + l.qty; }, 0); }
  function klaviyoCart() {
    return window.docoKlaviyo ? cart.map(function (line) {
      return window.docoKlaviyo.item(line.sku, P[line.sku], line.qty, linePrice(line),
        { IsSubscription: line.mode === 'sub', ...(line.mix ? { Mix: line.mix } : {}) });
    }) : [];
  }
  function blackFridayCount() { var node = $('#bfBagCount'); return node ? Number(node.textContent) || 0 : 0; }
  function renderCart() {
    if (!COMMERCE_ENABLED) return;
    var c = count(), sub = subtotal();
    if (headCount) { headCount.textContent = c; headCount.classList.toggle('has', c > 0); }
    var cartButton = $('#cartBtn');
    if (cartButton) cartButton.setAttribute('aria-label', 'Open your bag');
    bagCount.textContent = c; bagSub.textContent = money(sub); if (bagTotal) bagTotal.textContent = money(sub);
    shipBar.style.width = '100%';
    shipMsg.innerHTML = '<b>Free US shipping on every order.</b>';
    var recurring = cart.reduce(function (sum, l) { return sum + (l.mode === 'sub' ? Math.round(linePrice(l) * 100) * l.qty : 0); }, 0);
    $('.bag__note').textContent = recurring
      ? 'Free US shipping on every order. Renews at ' + money(recurring / 100) + '/month until canceled. Manage or cancel via the footer link.'
      : 'Free US shipping on every order. US only. Final total shown in Stripe checkout.';
    checkoutBtn.disabled = c === 0;
    if (!cart.length) { bagItems.innerHTML = '<div class="bag__empty"><img src="assets/mark-orange.png" alt=""><h4>Your bag is empty</h4><p>Pick a formula and start doing more.</p><a class="btn btn--solid btn--sm" href="/shop">Shop the formulas →</a></div>'; return; }
    bagItems.innerHTML = cart.map(function (l, i) {
      var p = P[l.sku];
      var upgradeBtn = p.sub != null
        ? '<div class="line__plan" role="group" aria-label="Plan"><button type="button" class="line__plan-opt' + (l.mode === 'once' ? ' is-on' : '') + '"' + (l.mode === 'once' ? ' aria-pressed="true"' : ' data-line-once="' + i + '"') + '><b>One-time</b><span>' + money(p.price) + '</span></button><button type="button" class="line__plan-opt' + (l.mode === 'sub' ? ' is-on' : '') + '"' + (l.mode === 'sub' ? ' aria-pressed="true"' : ' data-line-sub="' + i + '"') + '><b>Subscribe &amp; Save</b><span>' + money(p.sub) + '/mo · 15% off</span></button></div>'
        : '';
      return '<div class="line" style="--c:' + p.color + '"><div class="line__img"><img src="' + p.img + '" alt=""></div><div class="line__body"><div class="line__top"><b>' + p.name + '</b><span class="line__price">' + money(linePrice(l) * l.qty) + '</span></div><p class="line__meta">' + (l.mode === 'sub' ? 'Renews monthly · cancel anytime' : p.strips + ' strips · ships once') + '</p>' + (isMixSku(l.sku) ? '<p class="line__mix">Per pack: ' + esc(MIX4.mixSummary(l.mix, MIX4.mixTarget(l.sku))) + '</p>' : '') + upgradeBtn + '<div class="line__ctl"><div class="qty"><button type="button" aria-label="Decrease" data-line-qty="-1" data-i="' + i + '">−</button><span>' + l.qty + '</span><button type="button" aria-label="Increase" data-line-qty="1" data-i="' + i + '">+</button></div><button type="button" class="line__rm" data-rm="' + i + '">Remove</button></div></div></div>';
    }).join('');
  }
  function addToCart(sku, mode, qty, quiet, mix) {
    if (!COMMERCE_ENABLED) return;
    if (isMixSku(sku)) {
      mix = validMix(mix || selectedMix, sku);
      if (!mix) { location.href = productUrl(sku); return false; }
    }
    if (ORDER.indexOf(sku) < 0 || (mode === 'sub' && P[sku].sub == null)) return; mode = mode === 'sub' ? 'sub' : 'once'; qty = Math.min(20, Math.max(1, qty || 1));
    var target = MIX4.mixTarget(sku);
    if (cart.length >= 20 && !cart.some(function (line) { return line.sku === sku && line.mode === mode && (!target || MIX4.mixKey(line.mix, target) === MIX4.mixKey(mix, target)); })) {
      toast('<div><b>Your bag is full</b><span>Check out or remove an item before adding another mix.</span></div>'); return false;
    }
    var i = -1; cart.forEach(function (l, k) { if (l.sku === sku && l.mode === mode && (!target || MIX4.mixKey(l.mix, target) === MIX4.mixKey(mix, target))) i = k; });
    var previousQty = i > -1 ? cart[i].qty : 0;
    if (i > -1) cart[i].qty = Math.min(20, cart[i].qty + qty); else cart.push({ sku: sku, mode: mode, qty: qty, ...(mix ? { mix: mix } : {}) });
    var addedQty = (i > -1 ? cart[i].qty : qty) - previousQty;
    if (addedQty && window.docoKlaviyo) {
      window.docoKlaviyo.added(window.docoKlaviyo.item(sku, P[sku], addedQty,
        mode === 'sub' ? P[sku].sub : P[sku].price, { ...(mix ? { Mix: mix } : {}), IsSubscription: mode === 'sub' }), klaviyoCart());
    }
    track('add_to_cart', { sku: sku, mode: mode, qty: qty });
    if (window.docoMeta) window.docoMeta('AddToCart', { content_ids: [sku], content_type: 'product', value: (mode === 'sub' ? P[sku].sub : P[sku].price) * qty, currency: 'USD' });
    save(); renderCart();
    if (!quiet) { closeDrawer(); openBag(); }
    if (headCount) { headCount.classList.remove('pop'); void headCount.offsetWidth; headCount.classList.add('pop'); }
    return true;
  }
  function openBag() { if (!COMMERCE_ENABLED) return; bag.classList.add('open'); bag.setAttribute('aria-hidden', 'false'); bagScrim.hidden = false; requestAnimationFrame(function () { bagScrim.classList.add('show'); }); lock(true); $('.bag__close', bag).focus(); }
  function closeBag() { if (!bag.classList.contains('open')) return; bag.classList.remove('open'); bag.setAttribute('aria-hidden', 'true'); bagScrim.classList.remove('show'); lock(false); setTimeout(function () { bagScrim.hidden = true; }, 400); }
  bagScrim.addEventListener('click', closeBag);
  renderCart();
  document.addEventListener('doco:bf-cart', renderCart);

  /* ---------- checkout (demo) ---------- */
  function openModal(m) { m.classList.add('open'); m.setAttribute('aria-hidden', 'false'); lock(true); var f = $('input, button', m); if (f) setTimeout(function () { f.focus(); }, 50); }
  function closeModal(m) { if (!m.classList.contains('open')) return; m.classList.remove('open'); m.setAttribute('aria-hidden', 'true'); lock(false); }
  /* Stripe Checkout handoff: POST the cart to the Replit endpoint, redirect to the session URL */
  function stripeCheckout() {
    track('checkout_start', { items: cart.map(function (l) { return { sku: l.sku, mode: l.mode, qty: l.qty }; }) });
    var items = cart.map(function (l) { return { sku: l.sku, mode: l.mode, qty: l.qty, ...(l.mix ? { mix: l.mix } : {}) }; });
    var checkoutBody = { items: items, attribution: attribution };
    var requestKey = 'doco_checkout_request', bodyKey = JSON.stringify(checkoutBody), pending;
    try { pending = JSON.parse(sessionStorage.getItem(requestKey) || 'null'); } catch (_) {}
    if (!pending || pending.body !== bodyKey) pending = { body: bodyKey, key: crypto.randomUUID() };
    try { sessionStorage.setItem(requestKey, JSON.stringify(pending)); } catch (_) {}
    var payload = Object.assign({}, checkoutBody);
    if (window.docoKlaviyo && typeof window.docoKlaviyo.context === 'function') payload.klaviyo = window.docoKlaviyo.context();
    if (typeof window.docoMetaContext === 'function') payload.meta = window.docoMetaContext();
    checkoutBtn.disabled = true; var orig = checkoutBtn.innerHTML; checkoutBtn.innerHTML = 'Taking you to secure checkout\u2026';
    return fetch(CFG.checkoutEndpoint, { method: 'POST', signal: AbortSignal.timeout(45000), headers: { 'Content-Type': 'application/json', 'Idempotency-Key': pending.key }, body: JSON.stringify(payload) })
      .then(async function (r) {
        var data = await r.json();
        if (!r.ok) {
          if (r.status === 409) { try { sessionStorage.removeItem(requestKey); } catch (_) {} }
          throw new Error(data.error || 'Checkout failed');
        }
        return data;
      })
      .then(async function (d) { if (!d || !/^https:\/\/checkout\.stripe\.com\//.test(d.url)) throw new Error('Invalid checkout URL');
        if (window.docoMeta) window.docoMeta('InitiateCheckout', { content_ids: cart.map(function (l) { return l.sku; }), content_type: 'product', value: d.total, currency: 'USD', num_items: count() });
        location.href = d.url; })
      .catch(function (err) { checkoutBtn.disabled = false; checkoutBtn.innerHTML = orig; toast('<div><b>Checkout is unavailable right now</b><span>Please try again in a moment. (' + esc(err.message) + ')</span></div>'); });
  }
  checkoutBtn.addEventListener('click', function () {
    if (!COMMERCE_ENABLED || !cart.length) return;
    stripeCheckout();
  });

  /* ---------- order confirmation page (Stripe success_url) ---------- */
  if ($('.thanks')) {
    var confirmationParams = new URLSearchParams(location.search), sid = confirmationParams.get('session_id');
    var title = $('.thanks h1'), message = $('.thanks__p'), kicker = $('.thanks .eyebrow');
    if (sid) {
      try {
        var response = await fetch('/api/checkout-status?' + confirmationParams.toString(), { signal: AbortSignal.timeout(15000) });
        var status = await response.json();
        if (!response.ok) throw new Error('Unable to verify this checkout.');
        if (status.paid) {
          if (window.docoMetaPurchase) window.docoMetaPurchase(status);
          if (window.docoKlaviyo && status.profile) window.docoKlaviyo.identify(status.profile);
          cart = []; save(); renderCart();
          try { sessionStorage.removeItem('doco_checkout_request'); } catch (_) {}
          kicker.textContent = status.testMode ? 'Test payment confirmed' : 'Payment confirmed';
          title.textContent = status.testMode ? 'Test complete.' : 'Thank you.';
          message.textContent = (status.testMode ? 'This was a sandbox payment. No real charge or shipment was made.' : 'Stripe has confirmed your payment. Contact DOCO with any order or shipping questions.') + ' Reference: ' + status.reference.toUpperCase();
        } else {
          kicker.textContent = 'Not confirmed'; title.textContent = 'Payment not completed.';
          message.textContent = 'We have not confirmed payment. Your bag has been kept. You can return to the shop and try checkout again.';
        }
      } catch (_) {
        kicker.textContent = 'Confirmation unavailable'; title.textContent = 'We could not verify payment.';
        message.textContent = 'Your bag has been kept. If you already paid, do not pay again; contact DOCO or refresh this confirmation link.';
      }
    } else {
      kicker.textContent = 'No checkout found'; title.textContent = 'No payment confirmed.';
      message.textContent = 'Complete Stripe checkout to receive a verified payment confirmation.';
    }
  }
  if (new URLSearchParams(location.search).get('checkout') === 'canceled') {
    try { sessionStorage.removeItem('doco_checkout_request'); } catch (_) {}
    toast('<div><b>Checkout canceled</b><span>No payment was completed here. Your bag has been kept.</span></div>');
  }

  /* ---------- product grid + tabs ---------- */
  var cardHoverPhotos = {
    multi: 'assets/home/lineup-multi.webp',
    sport: 'assets/home/lineup-energy.webp',
    calm: 'assets/home/lineup-calm.webp',
    sleep: 'assets/home/lineup-sleep.webp',
    mix2: 'assets/home/lineup-duo.webp',
    mix3: 'assets/home/lineup-variety.webp',
    stack: 'assets/home/lineup-variety.webp'
  };
  function cardHTML(sku, tagline) {
    var p = P[sku], hoverPhoto = cardHoverPhotos[sku], url = productUrl(sku);
    var media = (p.pouch ? '<img class="pcard__pouch" src="' + p.pouch + '" alt="' + esc(p.name) + '" loading="lazy">' : '<img src="' + p.img + '" alt="' + esc(p.name) + '" loading="lazy">') + (hoverPhoto ? '<img class="pcard__photo" src="' + hoverPhoto + '" alt="" loading="lazy">' : '');
    var panelLinks = p.kind === 'bundle' && $('#shopIngredients') ? '<div class="pcard__contents"><span>' + (sku === 'sample' ? 'Explore formula ingredient panels' : 'Formula ingredient panels') + '</span><div>' + p.includes.map(function (s) { return '<a href="#ingredients-' + s + '">' + esc(P[s].name) + '</a>'; }).join('') + '</div></div>' : '';
    var hasSub = p.sub != null;
    var perBox = p.boxes ? money(p.price / p.boxes) + '/box' : '';
    var priceHtml = hasSub
      ? '<span class="pcard__price pcard__price--sub"><b>' + money(p.sub) + '/mo</b> <small>Subscribe &amp; Save · Save 15%</small></span><span class="pcard__once">or ' + money(p.price) + ' one-time' + (perBox ? ' (' + perBox + ')' : '') + '</span>'
      : '<span class="pcard__price">' + money(p.price) + (perBox ? ' <small class="pcard__perbox">' + perBox + '</small>' : '') + '</span>';
    var subText = (COMMERCE_READY && !COMMERCE_ENABLED) ? 'Checkout unavailable'
      : hasSub ? 'Save 15% · Free US shipping · Cancel anytime'
      : perBox ? 'One-time · ' + perBox
      : 'One-time purchase · Free shipping';
    var badgeHtml = p.badge ? '<span class="pcard__badge">' + esc(p.badge) + '</span>' : '';
    var showAdd = !COMMERCE_READY || COMMERCE_ENABLED;
    return '<article class="pcard pcard--' + p.kind + (hoverPhoto ? ' pcard--photo-hover' : '') + '" data-kind="' + p.kind + '" style="--c:' + p.color + '">' +
      '<a class="pcard__media" href="' + url + '">' + media + '<span class="pcard__tag">' + esc(p.eyebrow) + '</span>' + badgeHtml + '</a>' +
      '<div class="pcard__body"><div class="pcard__top"><h3><a href="' + url + '">' + esc(p.name) + '</a></h3><div class="pcard__prices">' + priceHtml + '</div></div>' +
      '<p class="pcard__tagline">' + esc(typeof tagline === 'string' && tagline ? tagline : p.tag) + '</p>' + panelLinks +
      '<div class="pcard__foot"><span class="pcard__sub">' + subText + '</span><span class="pcard__acts">' + (showAdd ? isMixSku(sku) ? '<a class="pcard__add" href="' + url + '">Choose boxes</a>' : '<button type="button" class="pcard__add' + (COMMERCE_READY ? '' : ' is-checking') + '" data-add="' + sku + '" data-mode="' + (hasSub ? 'sub' : 'once') + '"' + (COMMERCE_READY ? '' : ' disabled aria-busy="true"') + '>Add to bag</button>' : '') + '<a class="pcard__link" href="' + url + '">View &rarr;</a></span></div></div></article>';
  }
  $$('[data-product-grid]').forEach(function (g) {
    var list = ORDER.filter(function (s) { return (!g.dataset.kind || P[s].kind === g.dataset.kind) && s !== g.dataset.exclude; });
    if (g.dataset.limit) list = list.slice(0, +g.dataset.limit);
    g.innerHTML = list.map(cardHTML).join('');
  });
  var ingredientsGrid = $('#shopIngredients');
  if (ingredientsGrid) {
    ingredientsGrid.innerHTML = ['multi', 'sport', 'calm', 'sleep'].map(function (sku, i) {
      var p = P[sku];
      return '<article class="ingredient-panel" id="ingredients-' + sku + '" style="--c:' + p.color + '" aria-labelledby="ingredient-title-' + sku + '">' +
        '<div class="ingredient-panel__top"><img src="' + p.pouch + '" alt="' + esc(p.name) + ' pouch" loading="lazy"><div><p class="eyebrow">Formula 0' + (i + 1) + '</p><h3 id="ingredient-title-' + sku + '">' + esc(p.name) + '</h3><a href="/product?sku=' + sku + '">View product <span aria-hidden="true">→</span></a></div></div>' +
        factsHTML(p) + '</article>';
    }).join('');
  }
  $$('[data-filter]').forEach(function (t) {
    t.addEventListener('click', function () {
      var wrap = t.closest('.tabs'); $$('[data-filter]', wrap).forEach(function (x) { x.classList.toggle('is-on', x === t); });
      var grid = $(wrap.dataset.target || '[data-product-grid]');
      $$('.pcard', grid).forEach(function (c) { c.classList.toggle('is-hidden', t.dataset.filter !== 'all' && c.dataset.kind !== t.dataset.filter); });
    });
  });

  /* ---------- product detail page ---------- */
  /* ---------- product page v2: ingredient-first ---------- */
  var OTHER = [
    ['pullulan', 'Pullulan', 'A plant-based film made by fermentation — it is what forms the strip itself.'],
    ['cellulose', 'Cellulose', 'Plant fiber that gives the strip its structure.'],
    ['mannitol', 'Mannitol', 'A sugar alcohol for gentle sweetness and a smooth mouthfeel.'],
    ['erythritol', 'Erythritol', 'A low-calorie sugar alcohol used for sweetness.'],
    ['sorbitol', 'Sorbitol syrup', 'A sugar alcohol that keeps the strip flexible.'],
    ['steviol', 'Steviol glycosides', 'Sweetener from the stevia leaf.'],
    ['monk fruit', 'Monk fruit extract', 'Fruit-derived sweetener with no sugar.'],
    ['lecithin', 'Lecithin', 'Helps the ingredients blend evenly through the strip.'],
    ['pectin', 'Pectin', 'Fruit fiber that supports the strip’s texture.'],
    ['medium-chain', 'Medium-chain triglycerides', 'A carrier oil that helps disperse the botanicals.'],
    ['menthol', 'Menthol crystals', 'The cooling note in the mint flavor.'],
    ['spearmint', 'Spearmint flavor', 'Adds spearmint flavor.'],
    ['peppermint', 'Peppermint flavor', 'Adds peppermint flavor.'],
    ['cranberry', 'Natural cranberry flavor', 'Adds cranberry flavor.'],
    ['strawberry', 'Natural strawberry flavor', 'Adds strawberry flavor.'],
    ['lemon', 'Natural lemon flavor', 'Adds lemon flavor.']
  ];
  var TIMING = {
    multi: { when: 'Any time of day', how: 'Make it part of a routine you already keep — with breakfast, at your desk, or on the way out the door. One strip a day.' },
    sport: { when: 'Your active-day routine', how: 'Follow the directions and warnings on the box. Each strip contains 80 mg caffeine; include it in your daily caffeine total and consider your sensitivity.' },
    calm: { when: 'Your pause-and-reset routine', how: 'Follow the directions and warnings on the box. Drowsiness and other responses can vary; do not assume this formula will not make you sleepy.' },
    sleep: { when: 'Your evening routine', how: 'Follow the directions and warnings on the box. Make space to wind down — phone away, lights lower. No added melatonin.' }
  };
  var PFAQ = {
    multi: [['Can I take it with food?', 'Yes. Take it whenever it fits your routine; a consistent time each day is what makes the habit stick.'], ['Is it a replacement for a balanced diet?', 'No. It is a convenient daily addition that supports everyday functions alongside the food you eat.']],
    sport: [['How much caffeine is in one strip?', 'A labeled 80 mg of natural caffeine per strip — roughly a small cup of coffee. Count it toward your daily caffeine, and skip it late in the day if you are sensitive.'], ['Why L-theanine?', 'L-theanine is a tea-associated amino acid included alongside caffeine in many focus formulas. It is not a stimulant.']],
    calm: [['Will it make me drowsy?', 'It may. Responses vary, so do not assume it is non-sedating. Follow the box warnings and ask a health professional about medications or activities that require alertness.'], ['What is SunTheanine®?', 'The branded L-theanine ingredient in this formula, at 50 mg per strip. Research on an ingredient does not establish the effects of this finished product.']],
    sleep: [['Does it contain melatonin?', 'No melatonin is added to the formula. It contains tart cherry, saffron and vitamin B6; no added melatonin is not a claim that naturally occurring melatonin is absent.'], ['Can I take it every night?', 'Follow the directions and warnings on your box. Ask a health professional about suitability, particularly if you take medication or have persistent sleep concerns.']]
  };
  function factsHTML(p) {
    return '<div class="facts"><div class="facts__h">Supplement Facts</div><div class="facts__serv"><span>Serving size: 1 strip</span><span>Servings per box: ' + p.strips + '</span></div>' +
      '<table><thead><tr><th scope="col">Active ingredient</th><th scope="col">Amount per strip</th></tr></thead><tbody>' + p.ingredients.map(function (r) { return '<tr><th scope="row">' + esc(r[0]) + '</th><td>' + esc(r[1]) + '</td></tr>'; }).join('') + '</tbody></table>' +
      (p.other ? '<p class="facts__other"><b>Other ingredients:</b> ' + esc(p.other) + '</p>' : '') +
      '<p class="facts__legal">These statements have not been evaluated by the Food and Drug Administration. This product is not intended to diagnose, treat, cure, or prevent any disease.</p></div>';
  }
  function otherHTML(p) {
    var parts = (p.other || '').toLowerCase(), seen = {}, items = [];
    OTHER.forEach(function (o) { if (parts.indexOf(o[0]) > -1 && !seen[o[1]]) { seen[o[1]] = 1; items.push('<li><b>' + o[1] + '</b><span>' + o[2] + '</span></li>'); } });
    return items.join('');
  }
  function seoProduct(sku, p) {
    var SITE = 'https://docostrips.com', url = SITE + productUrl(sku), desc = (p.desc || p.inside || p.tag || '').replace(/\s+/g, ' ').trim();
    function meta(sel, v) { var el = $(sel); if (el) el.setAttribute('content', v); }
    meta('meta[name="description"]', desc); meta('#ogTitle', document.title); meta('#ogDesc', desc); meta('#ogUrl', url); meta('#ogImg', SITE + '/' + p.pouch); meta('meta[name="twitter:title"]', document.title); meta('meta[name="twitter:description"]', desc); meta('meta[name="twitter:image"]', SITE + '/' + p.pouch);
    var canon = $('#canon'); if (canon) canon.href = url;
    var ld = $('#pdpLd'); if (!ld) return;
    var imgs = [SITE + '/' + p.pouch].concat((p.gallery || []).map(function (g) { return SITE + '/' + g; }));
    ld.textContent = JSON.stringify({ '@context': 'https://schema.org', '@graph': [
      { '@type': 'Product', name: 'DOCO ' + p.name + ' Strips', sku: sku, url: url, image: imgs, description: desc, brand: { '@type': 'Brand', name: 'DOCO' },
        offers: [{ '@type': 'Offer', url: url, priceCurrency: 'USD', price: p.price.toFixed(2), availability: (!COMMERCE_READY || COMMERCE_ENABLED) ? 'https://schema.org/InStock' : 'https://schema.org/PreOrder', itemCondition: 'https://schema.org/NewCondition', shippingDetails: { '@type': 'OfferShippingDetails', shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'US' } } }] },
      { '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: SITE + '/' }, { '@type': 'ListItem', position: 2, name: 'Shop', item: SITE + '/shop' }, { '@type': 'ListItem', position: 3, name: p.name, item: url }] }
    ] });
  }
  function howHTML() {
    return '<ol class="hsteps"><li class="hstep"><img src="assets/step-peel.webp" alt="" loading="lazy"><b>Peel</b><span>Open one strip when you’re ready.</span></li><li class="hstep"><img src="assets/step-place.webp" alt="" loading="lazy"><b>Place</b><span>Rest it on your tongue. No water.</span></li><li class="hstep"><img src="assets/step-go.webp" alt="" loading="lazy"><b>Go</b><span>It dissolves in about 15 seconds.</span></li></ol>';
  }
  var pdp = $('#pdp');
  if (pdp) {
    var sku = (new URLSearchParams(location.search).get('sku') || 'multi');
    if (sku === 'mix-match-4') sku = 'stack';
    if (sku === 'mix-match-3') sku = 'mix3';
    if (sku === 'mix-match-2' || sku === 'duo-domore' || sku === 'duo-relax') sku = 'mix2';
    if (ORDER.indexOf(sku) < 0) sku = 'multi';
    var p = P[sku], isB = p.kind === 'bundle', isSample = sku === 'sample', isMix = isMixSku(sku), hasSub = p.sub != null;
    var boxCountPerUnit = p.boxes || (isB ? p.includes.length : 1);
    var perBoxText = p.boxes ? money(p.price / p.boxes) + '/box' : '';
    var subUnitNote = hasSub ? (p.boxes ? money(p.sub / p.boxes) + '/box · ' + p.boxes + ' boxes (' + p.strips + ' strips)/month' : money(p.sub / 30) + '/day · ' + p.strips + ' strips/month') : '';
    var onceUnitNote = hasSub ? (p.boxes ? money(p.price / p.boxes) + '/box · ' + p.boxes + ' boxes (' + p.strips + ' strips) · Free shipping' : money(p.price / 30) + '/day · ' + p.strips + ' strips · Free shipping') : '';
    document.title = 'DOCO ' + p.name + ' Strips — ' + money(hasSub ? p.sub : p.price) + (hasSub ? '/mo' : '') + ' · ' + p.strips + ' strips';
    seoProduct(sku, p);
    if (window.docoMeta) window.docoMeta('ViewContent', { content_ids: [sku], content_type: 'product', value: hasSub ? p.sub : p.price, currency: 'USD' });
    if (window.docoKlaviyo) window.docoKlaviyo.viewed(window.docoKlaviyo.item(sku, p, 1, p.price));
     pdp.style.setProperty('--c', p.color); pdp.dataset.sku = sku; pdp.dataset.mode = hasSub ? 'sub' : 'once'; pdp.classList.toggle('pdp--sample', isSample); pdp.classList.toggle('pdp--buy-first', !isSample);
     var keys = isSample ? [] : isB ? [{ a: boxCountPerUnit, n: isMix ? 'boxes' : 'formulas' }, { a: p.strips, n: 'strips' }, { a: sku === 'stack' ? '1 box free' : 'Save ' + money(boxCountPerUnit * P.multi.price - p.price), n: 'vs. singles' }] : p.ingredients.slice(0, 3).map(function (r) { return { a: r[1], n: r[0] }; });
     var first = isB ? P[p.includes[0]] : p, timing = TIMING[isB ? p.includes[0] : sku];
     var useBoxPhoto = !isSample;
     var galleryMarkup = '<div class="pdp__gallery"><div class="pdp__main"><div class="pstage' + (isB ? ' pstage--bundle' : '') + '" id="pdpStage"' + (useBoxPhoto ? ' hidden' : '') + '><div class="pstage__pattern"></div><img class="pstage__pouch" src="' + p.pouch + '" alt="' + esc(p.name) + '" loading="lazy" decoding="async">' + (p.strip ? '<img class="pstage__strip" src="' + p.strip + '" alt="" loading="lazy" decoding="async">' : '') +
       keys.map(function (k, i) { return '<span class="pstage__key pstage__key--' + (i + 1) + '"><b>' + esc(k.a) + '</b><span>' + esc(k.n) + '</span></span>'; }).join('') + '</div><img class="pdp__blur" id="pdpBlur" src="' + p.gallery[0] + '" alt="" hidden loading="lazy"><img id="pdpMain" src="' + p.gallery[0] + '" alt="' + esc(isSample ? p.name : p.name + ' retail box') + '" fetchpriority="high" decoding="async"' + (useBoxPhoto ? '' : ' hidden') + '></div>' +
       '<div class="pdp__thumbs">' + (useBoxPhoto
         ? p.gallery.map(function (g, i) { return '<button type="button" class="' + (i === 0 ? 'is-on ' : '') + '" data-thumb="' + g + '" aria-label="Image ' + (i + 1) + '"><img src="' + thumbOf(g) + '" alt="" loading="lazy" decoding="async" width="84" height="84"></button>'; }).join('') + '<button type="button" data-thumb="stage" aria-label="Product render"><img src="' + thumbOf(p.pouch) + '" alt="" loading="lazy" decoding="async" width="84" height="84"></button>'
         : '<button type="button" class="is-on is-stage" data-thumb="stage" aria-label="Product"><img src="' + thumbOf(p.pouch) + '" alt="" loading="lazy" decoding="async" width="84" height="84"></button>' + p.gallery.map(function (g, i) { return '<button type="button" class="" data-thumb="' + g + '" aria-label="Image ' + (i + 2) + '"><img src="' + thumbOf(g) + '" alt="" loading="lazy" decoding="async" width="84" height="84"></button>'; }).join('')) +
       '</div>' + (useBoxPhoto ? '<div class="pdp__rail" aria-label="Product photos"><ul class="pdp__rail-track">' + p.gallery.map(function (g, i) { return '<li><img src="' + g + '" alt="' + esc(p.name) + (i ? ' photo ' + (i + 1) : ' retail box') + '"' + (i ? ' loading="lazy" decoding="async"' : ' fetchpriority="high" decoding="async"') + ' width="880" height="1168"></li>'; }).join('') + '</ul><div class="pdp__rail-dots" aria-hidden="true">' + p.gallery.map(function (_, i) { return '<i' + (i ? '' : ' class="is-on"') + '></i>'; }).join('') + '</div></div>' : '') + '</div>';
     var purchaseCardsHtml = hasSub
       ? '<div class="mode mode--cards" role="radiogroup" aria-label="Purchase option">' +
           '<button type="button" class="mode__opt mode__card mode__card--sub is-on" data-mode="sub" role="radio" aria-checked="true">' +
             '<span class="mode__badge">Most popular · Save 15%</span>' +
             '<span class="mode__head">' +
               '<span class="mode__title"><i class="mode__radio" aria-hidden="true"></i>Subscribe &amp; Save</span>' +
               '<span class="mode__price"><b class="mode__now">' + money(p.sub) + '<small>/mo</small></b><s class="mode__was">' + money(p.price) + '</s></span>' +
             '</span>' +
             '<span class="mode__perday">' + subUnitNote + '</span>' +
             '<ul class="mode__checks"><li>Save 15%</li><li>Free shipping</li><li>Cancel or skip anytime</li></ul>' +
           '</button>' +
           '<button type="button" class="mode__opt mode__card mode__card--once" data-mode="once" role="radio" aria-checked="false">' +
             '<span class="mode__head">' +
               '<span class="mode__title"><i class="mode__radio" aria-hidden="true"></i>One-Time Purchase</span>' +
               '<span class="mode__price"><b class="mode__now">' + money(p.price) + '</b></span>' +
             '</span>' +
             '<span class="mode__perday">' + onceUnitNote + '</span>' +
           '</button>' +
         '</div>'
       : '<div class="pdp__onetime-summary">' +
           '<p class="pdp__selected-price"><span data-price>' + money(p.price) + '</span><small>USD</small>' + (p.badge ? ' <span class="pdp__badge">' + esc(p.badge) + '</span>' : '') + '</p>' +
           (perBoxText ? '<p class="pdp__perbox">' + perBoxText + ' · ' + boxCountPerUnit + ' boxes (' + p.strips + ' strips) · One-time purchase</p>' : '') +
         '</div>';
    var trustHtml = '<ul class="sample-trust"><li>Free US shipping</li><li>Ships in 1 business day from Fort Myers, FL</li><li>Not for you? Email us within 30 days for a refund.</li><li>Questions? Call or text 401-217-9740</li></ul>';
    var html =
      '<div class="pdp__hero"><div class="container pdp__crumbs"><a href="/">Home</a> / <a href="/shop">Shop</a> / <span>' + esc(p.name) + '</span></div>' +
      '<div class="container pdp__grid">' + galleryMarkup +
       '<div class="pdp__info"><p class="eyebrow">' + esc(p.eyebrow) + '</p><h1 class="display">' + esc(p.name) + '</h1>' + (isSample ? '' : '<p class="serif-accent">' + esc(p.tag) + '</p>') +
        (isSample ? '<p class="pdp__desc sample-price"><b>$11.99</b></p><p class="sample-inventory">1 strip of each: Multivitamin, Sports Energy, Calm + Stress, Sleep</p><p class="sample-reassure">Dissolves on your tongue in ~15 seconds. No pills, no water. One-time purchase &mdash; no subscription.</p>' : '<div class="pdp__purchase-first">' + purchaseCardsHtml + '<div class="pdp__buy"><div class="qty qty--lg"><button type="button" data-qty-step="-1" aria-label="Decrease">−</button><span data-qty-val>1</span><button type="button" data-qty-step="1" aria-label="Increase">+</button></div><button type="button" class="btn btn--solid btn--lg" data-add="' + sku + '">ADD TO BAG</button></div>' + (hasSub ? '<p class="pdp__renewal" aria-live="polite">Renews at ' + money(p.sub) + ' every month. Cancel anytime.</p>' : '') + trustHtml + '</div>') +
       (isSample ? '' : '<div class="pdp__details"><ul class="pdp__chips">' + chips(p).map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul><p class="pdp__desc">' + p.desc + '</p><div class="pdp__keys">' + keys.map(function (k) { return '<div class="pdp__key"><b>' + esc(k.a) + '</b><span>' + esc(k.n) + '</span></div>'; }).join('') + '</div><a class="pdp__more" href="#inside">See the full panel ↓</a></div>') +
       (isSample ? '<div class="pdp__buy"><button type="button" class="btn btn--solid btn--lg" data-add="' + sku + '">ADD TO BAG</button></div>' + trustHtml : '<ul class="pdp__perks"><li>Dissolves in ~15 seconds</li><li>No water needed</li><li>' + (isMix ? boxCountPerUnit + ' boxes · ' + p.strips + ' strips' : p.strips + ' strips per box') + '</li></ul>') + '</div></div></div>';
    /* inside your strip */
    if (!isB) {
      html += '<section class="psec psec--tint" id="inside"><div class="container"><div class="psec__head"><div><p class="eyebrow">Inside your strip</p><h2 class="display">What’s in ' + esc(p.name) + '</h2></div><p>' + esc(p.inside) + '</p></div>' +
        '<div class="spots' + (p.ingredients.length > 6 ? ' spots--many' : '') + '">' + p.ingredients.map(function (r, i) { return '<div class="spot"><span class="spot__idx">' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</span><span class="spot__amt">' + r[1] + '</span><span class="spot__name">' + r[0] + '</span><span class="spot__note">' + r[2] + '</span></div>'; }).join('') + '</div>' +
        (p.note ? '<p class="ingr__note" style="margin-top:18px">✓ ' + p.note + '</p>' : '') + '</div></section>';
      html += '<section class="psec"><div class="container facts-wrap">' + factsHTML(p) +
        '<div class="facts-note"><h3>Read the label with us</h3><p>Every amount above is printed on the box. We list actives in plain numbers so you know exactly what you are choosing — nothing hidden in a blend.</p><ul>' + p.benefits.map(function (b) { return '<li>' + b + '</li>'; }).join('') + '</ul></div></div></section>';
      html += '<section class="psec psec--tint"><div class="container"><div class="psec__head"><div><p class="eyebrow">The rest of the strip</p><h2 class="display">Other ingredients, explained</h2></div><p>The supporting ingredients that form, sweeten, flavor and stabilize a strip — and why each one is there.</p></div><ul class="oth">' + otherHTML(p) + '</ul></div></section>';
    } else {
      html += '<section class="psec psec--tint" id="inside"><div class="container"><div class="psec__head"><div><p class="eyebrow">' + (isSample ? 'Sample size' : 'What’s in the box') + '</p><h2 class="display">' + (isSample ? '4 strips to try DOCO' : isMix ? boxCountPerUnit + ' boxes, your mix' : p.includes.length + ' formulas, one box') + '</h2></div><p>' + esc(p.inside) + '</p></div>' +
        '<div class="bundle-inc">' + p.includes.map(function (s) { var q = P[s]; return '<div class="inc" style="--c:' + q.color + '"><img src="' + q.pouch + '" alt="" loading="lazy"><div><b>' + esc(q.name) + '</b><span>' + q.ingredients.slice(0, 3).map(function (r) { return r[0] + ' ' + r[1]; }).join(' · ') + '</span><a href="/product?sku=' + s + '">Full panel →</a></div></div>'; }).join('') + '</div></div></section>';
      html += '<section class="psec"><div class="container"><div class="psec__head"><div><p class="eyebrow">Supplement facts</p><h2 class="display">Every panel, side by side</h2></div><p>Each formula’s full label, exactly as printed on its box.</p></div>' + (isSample ? '<details class="sample-facts"><summary>See full ingredient panels</summary>' : '') + '<div class="facts-grid">' + p.includes.map(function (s) { return '<div style="--c:' + P[s].color + '"><p class="eyebrow" style="margin-bottom:8px">' + esc(P[s].name) + '</p>' + factsHTML(P[s]) + '</div>'; }).join('') + '</div>' + (isSample ? '</details>' : '') + '</div></section>';
    }
    /* when & how */
    html += '<section class="psec"><div class="container when"><div class="when__tile"><p class="eyebrow">When to take it</p><h3>' + esc(timing.when) + '</h3><p>' + timing.how + '</p><p class="ingr__meta">Ask a health professional before starting a supplement if pregnant, nursing, taking medication, or managing a health condition. Use only as directed on the box.</p></div><div><div class="psec__head" style="margin-bottom:18px"><div><p class="eyebrow">How to take it</p><h2 class="display">Peel. Place. Go.</h2></div></div>' + howHTML() + '</div></div></section>';
    /* why a strip */
    html += '<section class="psec psec--dark"><div class="container"><div class="psec__head"><div><p class="eyebrow eyebrow--light">Why a strip</p><h2 class="display display--light">Built for your routine</h2></div><p>A portable format without water or pills. Follow the directions on each box.</p></div><ul class="whystrip"><li><b>~15s</b><span>Dissolves in about 15 seconds. No water or pill to swallow.</span></li><li><b>30 strips</b><span>Per full-size formula box. The Sample Pack has four strips.</span></li><li><b>1 strip</b><span>Ingredient amounts are listed per strip. Follow the box directions.</span></li></ul></div></section>';
    /* pair it & save */
     function thumbOf(src) { return 'assets/thumbs/' + src.split('/').pop().replace(/\.(jpg|jpeg|png|webp)$/i, '') + '.webp'; }
    function chips(p) { var out = [], seen = {}; function add(c) { var k = String(c).toLowerCase().replace(/\s*flavor$/, ''); if (!c || seen[k]) return; seen[k] = 1; out.push(c); } if (p.flavor) add(p === P.sport ? 'Strawberry + Mint' : p.flavor + ' flavor'); add(p.strips + ' strips'); p.pills.forEach(function (x) { if (!/^\d+ strips$/i.test(x) && !(p === P.sport && x === 'Strawberry-mint')) add(x); }); return out; }
    function dealHTML(s, k) { var d = P[s], boxes = d.boxes || d.includes.length, full = boxes * P.multi.price, saveLabel = d.badge || ('Save ' + money(full - d.price)); return '<a class="deal" href="' + productUrl(s) + '" style="--c:' + d.color + '"><span class="deal__save">' + esc(saveLabel) + '</span><div class="deal__media"><img src="' + d.pouch + '" alt="" loading="lazy"></div><div><p class="deal__k">' + esc(k) + '</p><h3>' + esc(d.name) + '</h3><p class="deal__inc">' + (d.boxes ? 'Pick any ' + d.boxes + ' boxes · ' + money(d.price / d.boxes) + '/box' : d.includes.map(function (x) { return P[x].name; }).join(' + ')) + ' · ' + d.strips + ' strips</p><div class="deal__price"><b>' + money(d.price) + '</b><s>' + money(full) + '</s>' + (d.sub == null ? '' : '<small>or ' + money(d.sub) + '/mo subscribed</small>') + '</div><span class="btn btn--chip">View the deal →</span></div></a>'; }
    var dealList = sku === 'stack' ? [['mix3', 'Want 3 boxes?'], ['mix2', 'Prefer 2 boxes?']] : sku === 'mix3' ? [['stack', '1 box free'], ['mix2', 'Prefer 2 boxes?']] : sku === 'mix2' ? [['mix3', 'Want 3 boxes?'], ['stack', '1 box free']] : [['mix2', 'Pick any 2 boxes'], ['stack', '1 box free']];
     if (!isSample) html += '<section class="psec"><div class="container"><div class="psec__head"><div><p class="eyebrow">Combo deals</p><h2 class="display">Bundle &amp; save</h2></div><p>Build your own 2-box, 3-box or 4-box pack in any combination — Mix &amp; Match 4 gives you 1 box free, and Subscribe &amp; Save takes an extra 15% off.</p></div><div class="deals">' + dealList.map(function (d) { return dealHTML(d[0], d[1]); }).join('') + '</div></div></section>';
    /* compare the four */
    var F = ['multi', 'sport', 'calm', 'sleep'], cur = isB ? p.includes : [sku];
    function cell(s, v) { return '<td' + (cur.indexOf(s) > -1 ? ' class="is-cur"' : '') + '>' + v + '</td>'; }
    html += '<section class="psec psec--tint"><div class="container"><div class="psec__head"><div><p class="eyebrow">Compare</p><h2 class="display">The four formulas, side by side</h2></div><p>Every DOCO strip dissolves on the tongue in about 15 seconds. Here is how the formulas differ.</p></div><div class="cmp-wrap"><table class="cmp"><thead><tr><th></th>' + F.map(function (s) { return '<th' + (cur.indexOf(s) > -1 ? ' class="is-cur"' : '') + '><span class="cmp__name"><img src="' + P[s].pouch + '" alt="" loading="lazy" decoding="async">' + esc(P[s].name) + '</span></th>'; }).join('') + '</tr></thead><tbody>' +
      '<tr><td>Best for</td>' + F.map(function (s) { return cell(s, esc(P[s].eyebrow)); }).join('') + '</tr>' +
      '<tr><td>Key actives</td>' + F.map(function (s) { return cell(s, P[s].ingredients.slice(0, 3).map(function (r) { return r[0] + ' <b>' + r[1] + '</b>'; }).join('<br>')); }).join('') + '</tr>' +
      '<tr><td>Flavor</td>' + F.map(function (s) { return cell(s, esc(P[s].flavor)); }).join('') + '</tr>' +
      '<tr><td>When</td>' + F.map(function (s) { return cell(s, TIMING[s].when); }).join('') + '</tr>' +
      '<tr><td>Caffeine</td>' + F.map(function (s) { return cell(s, s === 'sport' ? '80 mg natural caffeine' : 'No added caffeine'); }).join('') + '</tr>' +
      '<tr><td>Price</td>' + F.map(function (s) { return cell(s, '<b>' + money(P[s].sub) + '/mo</b> subscribed<br><small>or ' + money(P[s].price) + ' one-time · ' + P[s].strips + ' strips</small><br><a href="/product?sku=' + s + '">' + (cur.indexOf(s) > -1 && !isB ? 'This page' : 'View') + ' →</a>'); }).join('') + '</tr></tbody></table></div></div></section>';
    /* good to know */
    var faqs = isB ? [].concat.apply([], p.includes.map(function (s) { return PFAQ[s].slice(0, 1); })) : PFAQ[sku];
      html += '<section class="psec psec--tint"><div class="container pfaq"><div><p class="eyebrow">Good to know</p><h2 class="display" style="font-size:clamp(1.9rem,3.6vw,3rem)">Questions about ' + esc(p.name) + '</h2></div><div class="faq__list">' + faqs.map(function (f) { return '<details class="qa"><summary>' + f[0] + '<span class="qa__ic"></span></summary><p>' + f[1] + '</p></details>'; }).join('') + '<details class="qa"><summary>Can I combine it with other DOCO formulas?<span class="qa__ic"></span></summary><p>Check each label and ask a health professional before combining supplements or medications.</p></details></div></div></section>';
     if (sku === 'sport') html += '<section class="pdp-creator"><div class="container"><p class="eyebrow">From our creators</p><figure class="pdp-creator__card"><blockquote>Gotten me through my day a thousand percent.</blockquote><figcaption>DOCO creator partner</figcaption></figure><p class="pdp-creator__disclaimer">Creators received DOCO product. Individual experiences vary.</p></div></section>';
     if (sku === 'sleep') html += '<section class="pdp-creator"><div class="container"><p class="eyebrow">From our creators</p><figure class="pdp-creator__card"><blockquote>Woke up without feeling groggy.</blockquote><figcaption>Jessica, DOCO creator partner</figcaption></figure><p class="pdp-creator__disclaimer">Creators received DOCO product. Individual experiences vary.</p></div></section>';
    pdp.innerHTML = html;
    if (!isSample) {
      var supporting = document.createElement('div');
      supporting.className = 'container pdp__supporting';
      var details = $('.pdp__details', pdp), perks = $('.pdp__perks', pdp);
      if (details) supporting.appendChild(details);
      if (perks) supporting.appendChild(perks);
      $('.pdp__hero', pdp).appendChild(supporting);
    }
    initModes(pdp);
      var bar = document.createElement('div'); bar.className = 'pdp__sticky' + (isSample ? ' pdp__sticky--sample' : ' pdp__sticky--purchase'); bar.setAttribute('aria-hidden', 'true'); bar.innerHTML = '<img src="' + thumbOf(p.pouch) + '" alt="" width="34" height="54"><div><b>' + esc(p.name) + '</b>' + (isSample ? '<small>$11.99 · free shipping</small>' : '<small class="pdp__sticky-price">' + money(hasSub ? p.sub : p.price) + (hasSub ? '/mo' : '') + ' · ' + p.strips + ' strips</small>') + '</div><button type="button" class="btn btn--solid btn--sm" data-add="' + sku + '"' + (isSample ? '' : ' data-mode="' + (hasSub ? 'sub' : 'once') + '" data-qty="1"') + '>ADD TO BAG</button>'; document.body.appendChild(bar);
     function updatePdpPurchase() {
       if (isSample) return;
       var mode = pdp.dataset.mode || (hasSub ? 'sub' : 'once'), qty = Math.max(1, +(pdp.dataset.qty || 1));
       var unit = mode === 'sub' && hasSub ? p.sub : p.price;
       var renewalEl = $('.pdp__renewal', pdp);
       if (renewalEl) {
         renewalEl.hidden = mode !== 'sub';
         renewalEl.textContent = 'Renews at ' + money(unit * qty) + ' every month. Cancel anytime.';
       }
       var shippingEl = $('.pdp__shipping', pdp);
       if (shippingEl) shippingEl.textContent = 'Free US shipping on every order';
       var sticky = $('.pdp__sticky-price', bar), stickyButton = $('[data-add]', bar);
       var boxCount = qty * boxCountPerUnit;
       sticky.textContent = money(unit * qty) + (mode === 'sub' ? '/mo' : '') + ' · ' + boxCount + (boxCount === 1 ? ' box' : ' boxes');
       stickyButton.dataset.mode = mode; stickyButton.dataset.qty = String(qty);
     }
     if (!isSample) {
       updatePdpPurchase();
       pdp.addEventListener('click', function (event) {
         if (event.target.closest('.mode__opt') || event.target.closest('[data-qty-step]')) updatePdpPurchase();
       });
       document.addEventListener('click', function (event) {
         if (event.target.closest('[data-add], [data-line-qty], [data-rm], [data-line-sub], [data-line-once]')) {
           setTimeout(updatePdpPurchase, 0);
         }
       });
     }
     if (isMix) {
       var mixStyle = document.createElement('link'); mixStyle.rel = 'stylesheet'; mixStyle.href = '/css/mix4.css'; document.head.appendChild(mixStyle);
       var picker = document.createElement('div'); $('.pdp__buy', pdp).before(picker);
       MIX4.mountPicker(picker, function (mix) {
         selectedMix = mix;
         $$('[data-add="' + sku + '"]').forEach(function (button) { button.disabled = !mix || !COMMERCE_ENABLED; });
       }, MIX4.mixTarget(sku));
     }
     var buyBox = $('.pdp__buy', pdp), pastBuy = false, nearFooter = false;
     function paintSticky() {
       var show = pastBuy && !nearFooter && !document.body.classList.contains('is-locked');
       bar.classList.toggle('is-on', show);
       bar.setAttribute('aria-hidden', String(!show));
     }
     paintSticky();
     if (buyBox && 'IntersectionObserver' in window) {
       new IntersectionObserver(function (es) { pastBuy = !es[0].isIntersecting && es[0].boundingClientRect.top < 0; paintSticky(); }).observe(buyBox);
       var pageFoot = $('.footer');
       if (pageFoot) new IntersectionObserver(function (es) { nearFooter = es[0].isIntersecting; paintSticky(); }).observe(pageFoot);
     }
     document.addEventListener('doco:lock', paintSticky);
    var rail = $('.pdp__rail-track', pdp);
    if (rail && 'IntersectionObserver' in window) { var dots = $$('.pdp__rail-dots i', pdp), slides = $$('li', rail); var railIo = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { var i = slides.indexOf(en.target); dots.forEach(function (d, k) { d.classList.toggle('is-on', k === i); }); } }); }, { root: rail, threshold: 0.6 }); slides.forEach(function (s) { railIo.observe(s); }); }
    pdp.addEventListener('click', function (e) { var t = e.target.closest('[data-thumb]'); if (!t) return; var st = t.dataset.thumb === 'stage', m = $('#pdpMain'), bl = $('#pdpBlur'); $('#pdpStage').hidden = !st; m.hidden = st; bl.hidden = st; if (!st) { m.src = t.dataset.thumb; bl.src = t.dataset.thumb; } $$('[data-thumb]', pdp).forEach(function (x) { x.classList.toggle('is-on', x === t); }); });
     var rel = $('[data-related]'); if (rel) { var list = isMix ? ['sample'] : ORDER.filter(function (s) { return s !== sku; }); if (p.kind === 'bundle' && !isMix) list = p.includes.concat(list.filter(function (s) { return p.includes.indexOf(s) < 0; })); rel.innerHTML = list.slice(0, isMix ? 1 : 3).map(function (item) { return cardHTML(item, isMix ? 'Gift one to a friend' : ''); }).join(''); if (isMix) { var relatedGrid = rel.closest('.pdp__related'); if (relatedGrid) { var title = $('.lineup__head .display', relatedGrid); if (title) title.innerHTML = 'A little something <span class="accent">extra.</span>'; var allLink = $('.lineup__head .btn', relatedGrid); if (allLink) allLink.hidden = true; } rel.classList.add('pgrid--gift'); } }
  }

  /* ---------- global clicks ---------- */
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-add]');
    if (t) { e.preventDefault(); var card = t.closest('[data-sku]') || (t.closest('.pdp__sticky') && $('#pdp')); if (!addToCart(t.dataset.add, t.dataset.mode || (card && card.dataset.mode) || 'once', +(t.dataset.qty || (card && card.dataset.qty) || 1))) return;
      t.classList.add('is-added'); var orig = t.innerHTML; t.innerHTML = 'Added ✓'; setTimeout(function () { t.innerHTML = orig; t.classList.remove('is-added'); }, 1400); return; }
    if (e.target.closest('[data-bf-bag-open]') || (e.target.closest('#cartBtn') && blackFridayCount())) {
      e.preventDefault(); closeDrawer(); closeBag(); document.dispatchEvent(new CustomEvent('doco:bf-bag-open')); return;
    }
    if (e.target.closest('[data-bag-open], [data-regular-bag-open]')) { e.preventDefault(); closeDrawer(); openBag(); return; }
    if (e.target.closest('[data-bag-close]')) { e.preventDefault(); closeBag(); return; }
    var q = e.target.closest('[data-line-qty]'); if (q) { var i = +q.dataset.i; if (!cart[i]) return; cart[i].qty = Math.min(20, Math.max(0, cart[i].qty + Number(q.dataset.lineQty))); if (!cart[i].qty) cart.splice(i, 1); save(); renderCart(); return; }
    var subDown = e.target.closest('[data-line-once]'); if (subDown) {
      var di = +subDown.dataset.lineOnce, dl = cart[di]; if (!dl) return;
      var dt = MIX4.mixTarget(dl.sku);
      var dex = cart.findIndex(function (l, k) { return k !== di && l.sku === dl.sku && l.mode === 'once' && (!dt || MIX4.mixKey(l.mix, dt) === MIX4.mixKey(dl.mix, dt)); });
      if (dex > -1) { cart[dex].qty = Math.min(20, cart[dex].qty + dl.qty); cart.splice(di, 1); } else { dl.mode = 'once'; }
      save(); renderCart(); return;
    }
    var subUp = e.target.closest('[data-line-sub]'); if (subUp) {
      var idx = +subUp.dataset.lineSub, line = cart[idx];
      if (!line || P[line.sku].sub == null) return;
      var target = MIX4.mixTarget(line.sku);
      var existing = cart.findIndex(function (l, k) { return k !== idx && l.sku === line.sku && l.mode === 'sub' && (!target || MIX4.mixKey(l.mix, target) === MIX4.mixKey(line.mix, target)); });
      if (existing > -1) { cart[existing].qty = Math.min(20, cart[existing].qty + line.qty); cart.splice(idx, 1); }
      else { line.mode = 'sub'; }
      save(); renderCart(); return;
    }
    var r = e.target.closest('[data-rm]'); if (r) { cart.splice(+r.dataset.rm, 1); save(); renderCart(); return; }
    var mc = e.target.closest('[data-modal-close]'); if (mc) { closeModal(mc.closest('.modal')); var sc = mc.dataset.scroll; if (sc) setTimeout(function () { var el = $(sc); if (el) el.scrollIntoView({ behavior: 'smooth' }); }, 300); return; }
  });
  $$('.modal__scrim').forEach(function (s) { s.addEventListener('click', function () { closeModal(s.closest('.modal')); }); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { closeDrawer(); closeBag(); $$('.modal.open').forEach(closeModal); } });

  /* ---------- quiz v2: multi-select where it makes sense → a recommended stack ---------- */
  var QUESTIONS = [
    { q: 'What would you like to explore?', sub: 'Pick everything that applies.', multi: true, opts: [
      { t: 'Training routine', d: '80 mg caffeine + 30 mg L-theanine', s: { sport: 3, multi: 1 } }, { t: 'Workday routine', d: 'Caffeine, L-theanine and B12', s: { sport: 2, calm: 1 } },
      { t: 'Calm + Stress', d: '50 mg L-theanine + 5 botanicals', s: { calm: 3 } }, { t: 'Sleep', d: 'Tart cherry, saffron and B6', s: { sleep: 3 } }, { t: 'Multivitamin', d: '10 vitamins and minerals', s: { multi: 3 } } ] },
    { q: 'When does your day hit a wall?', sub: 'Choose one or more.', multi: true, opts: [ { t: 'First thing in the morning', s: { sport: 2, multi: 1 } }, { t: 'The mid-afternoon slump', s: { sport: 2 } }, { t: 'Evening — I can’t switch off', s: { calm: 2, sleep: 1 } }, { t: 'At night — I can’t fall asleep', s: { sleep: 2 } }, { t: 'I prefer a consistent routine', s: { multi: 2 } } ] },
    { q: 'How’s your sleep lately?', opts: [ { t: 'Great, honestly', s: { multi: 1 } }, { t: 'Fine, but it could be deeper', s: { sleep: 1, calm: 1 } }, { t: 'Rough — I lie awake', s: { sleep: 3 } }, { t: 'Short — I’m up early by choice', s: { sport: 1, multi: 1 } } ] },
    { q: 'Describe your typical day.', opts: [ { t: 'Nonstop & physical', s: { sport: 2, multi: 1 } }, { t: 'Nonstop & mental', s: { calm: 2, sport: 1 } }, { t: 'Steady — I want to do more', s: { multi: 2, sport: 1 } }, { t: 'Honestly, overwhelming', s: { calm: 3 } } ] },
    { q: 'How do you feel about caffeine?', opts: [ { t: 'Love it', s: { sport: 2 } }, { t: 'A little is fine', s: { sport: 1, multi: 1 } }, { t: 'No thanks — jitters', s: { calm: 2, sleep: 1, sport: -4 } } ] }
  ];
  var ROLE = { multi: 'your daily nutrient routine', sport: 'a portable caffeine option', calm: 'your pause-and-reset routine', sleep: 'your evening routine' };
  var QWHEN = { multi: 'Follow box directions', sport: 'Follow box directions', calm: 'Follow box directions', sleep: 'Follow box directions' };
  var quiz = $('#quiz-modal'), qStep = $('#qStep'), qBar = $('#qBar'), qCount = $('#qCount'), qBack = $('#qBack'), qNext = $('#qNext'), qi = 0, answers = [];
  function picked(k) { var a = answers[k]; return a == null ? [] : (Array.isArray(a) ? a : [a]); }
  function renderQ(dir) {
    var q = QUESTIONS[qi], sel = picked(qi);
    qBar.style.width = (qi / QUESTIONS.length * 100) + '%'; qCount.textContent = (qi + 1) + ' / ' + QUESTIONS.length; qBack.hidden = qi === 0;
    qNext.hidden = !q.multi; qNext.disabled = q.multi && !sel.length; qNext.textContent = sel.length ? 'Continue →' : 'Pick at least one';
    qStep.innerHTML = '<div class="q' + (dir ? ' q--' + dir : '') + '"><p class="q__kicker">Question ' + (qi + 1) + (q.multi ? ' · multiple choice' : '') + '</p><h3 class="q__title">' + q.q + '</h3>' + (q.sub ? '<p class="q__sub">' + q.sub + '</p>' : '') +
      '<div class="q__opts' + (q.multi ? ' q__opts--multi' : '') + '" role="' + (q.multi ? 'group' : 'radiogroup') + '">' + q.opts.map(function (o, k) { var on = sel.indexOf(k) > -1; return '<button type="button" class="q__opt' + (on ? ' is-on' : '') + '" data-opt="' + k + '" role="' + (q.multi ? 'checkbox' : 'radio') + '" aria-checked="' + on + '"><span class="q__n">' + (q.multi ? '' : String.fromCharCode(65 + k)) + '</span><span><b>' + o.t + '</b>' + (o.d ? '<small>' + o.d + '</small>' : '') + '</span></button>'; }).join('') + '</div></div>';
    qStep.scrollTop = 0;
  }
  function renderResult() {
    var s = { multi: 0, sport: 0, calm: 0, sleep: 0 };
    answers.forEach(function (a, k) { picked(k).forEach(function (i) { var o = QUESTIONS[k].opts[i]; for (var key in o.s) s[key] += o.s[key]; }); });
    var order = Object.keys(s).sort(function (a, b) { return s[b] - s[a]; }), top = order[0], topS = Math.max(1, s[top]);
    var picks = order.filter(function (k, i) { return i === 0 || (s[k] >= 3 && s[k] >= topS * 0.55); }).slice(0, 4);
    var sku = null;
    if (picks.length === 4) sku = 'stack'; else if (picks.length === 3) sku = 'mix3'; else if (picks.length === 2) sku = 'mix2'; else sku = top;
    if (sku === 'stack') picks = ['multi', 'sport', 'calm', 'sleep'].sort(function (a, b) { return s[b] - s[a]; });
    var full = picks.length * P.multi.price, price = sku ? P[sku].price : full, bundle = sku && P[sku].kind === 'bundle';
    var name = sku ? P[sku].name : picks.map(function (k) { return P[k].name; }).join(' + ');
    var lead = P[top], line = picks.length === 1 ? lead.tag : picks.slice(0, 3).map(function (k, i) { return (i ? P[k].name : P[k].name) + ' for ' + ROLE[k]; }).join(', ') + '.';
    qBar.style.width = '100%'; qCount.textContent = 'Your match'; qBack.hidden = false; qNext.hidden = true;
    var ctaSku = sku || top, tweak = '/?stack=' + picks.join(',') + '#stack';
    var canSub = P[ctaSku].sub != null, defaultMode = canSub ? 'sub' : 'once';
    track('quiz_complete', { sku: ctaSku, picks: picks });
    var nowMs = Date.now();
    var quizPromoHtml = (nowMs >= Date.UTC(2026, 11, 24, 14, 0, 0) && nowMs < Date.UTC(2026, 11, 25, 14, 0, 0))
      ? '<p class="result__promo"><b>Code MATCH12</b> — 12% off your match — $30.76 instead of $34.95. Ends 9am tomorrow.</p>'
      : '';
    qStep.innerHTML = '<div class="q q--in result" style="--c:' + lead.color + '" data-sku="' + ctaSku + '" data-mode="' + defaultMode + '">' +
      '<div class="result__head"><p class="q__kicker">' + (picks.length > 1 ? 'Your stack' : 'Your match') + '</p><h3 class="result__name">' + name + '</h3><p class="result__tag">' + line + '</p></div>' +
      quizPromoHtml +
      '<ul class="rstack">' + picks.map(function (k, i) { var f = P[k]; return '<li style="--c:' + f.color + '"><img src="' + f.pouch + '" alt=""><div><b>' + f.name + '</b><small>' + QWHEN[k] + '</small></div><span class="rstack__badge">' + (i ? 'Support' : 'Lead') + '</span></li>'; }).join('') + '</ul>' +
      '<div class="result__price"><div class="result__pricebox"><span class="result__k">' + (bundle ? P[sku].strips + ' strips · bundle price' : picks.length * 30 + ' strips') + '</span><b data-price>' + money(canSub ? P[ctaSku].sub : price) + (canSub ? '<small>/mo</small>' : '') + '</b>' + (price < full ? '<s>' + money(full) + '</s><i>' + (sku === 'stack' ? '1 box free' : 'Save ' + money(full - price)) + '</i>' : '') + '</div>' +
      (canSub ? '<div class="mode mode--light" role="radiogroup" aria-label="Purchase option"><button type="button" class="mode__opt is-on" data-mode="sub" role="radio" aria-checked="true">Subscribe &amp; Save (Save 15%) <b>' + money(P[ctaSku].sub) + '/mo</b></button><button type="button" class="mode__opt" data-mode="once" role="radio" aria-checked="false">One-time <b>' + money(P[ctaSku].price) + '</b></button></div>' : '') + '</div>' +
      '<ul class="result__why">' + lead.benefits.slice(0, 3).map(function (w) { return '<li>' + w + '</li>'; }).join('') + '</ul>' +
      '<div class="result__cta">' + (COMMERCE_ENABLED ? isMixSku(sku) ? '<button type="button" class="btn btn--solid btn--lg" data-quiz-checkout>Choose your ' + MIX4.mixTarget(sku) + ' boxes <span class="arr">→</span></button>' : '<button type="button" class="btn btn--solid btn--lg" data-quiz-checkout>Checkout with ' + (picks.length > 1 ? 'this stack' : 'it') + ' <span class="arr">→</span></button><button type="button" class="btn btn--chip" data-quiz-add>Add to bag</button>' : '<a class="btn btn--solid btn--lg" href="' + productUrl(ctaSku) + '">View ' + (bundle ? P[sku].name : lead.name) + ' →</a>') + '<a class="btn btn--chip" href="' + productUrl(ctaSku) + '">Details</a>' + (picks.length > 1 ? '<a class="btn btn--chip" href="' + tweak + '">Tweak</a>' : '') + '</div>' +
      '<button type="button" class="result__retake" data-retake>Retake the quiz</button></div>';
    quizSkus = sku ? [sku] : picks.slice();
    initModes(qStep);
    applyCatalogMode(qStep);
  }
  var quizSkus = [];
  function advance() { if (qi < QUESTIONS.length - 1) { qi++; renderQ('in'); } else renderResult(); }
  document.addEventListener('click', function (e) {
    var qo = e.target.closest('[data-quiz-open]');
    if (qo && quiz) { e.preventDefault(); closeDrawer(); qi = 0; answers = []; renderQ(); openModal(quiz); }
  });
  // Links like /#quiz (from the link-in-bio page or the Christmas deal) open the quiz straight away.
  if (quiz && location.hash === '#quiz') { qi = 0; answers = []; renderQ(); openModal(quiz); }
  var holidayPill = $('.holiday-pill');
  if (holidayPill) {
    fetch('/api/christmas', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var live = d && d.doors && d.doors.find(function (x) { return x.state === 'today' && x.deal; });
      if (!live) return;
      holidayPill.href = live.deal.link || '/christmas';
      if (live.deal.link === '#quiz') holidayPill.setAttribute('data-quiz-open', '');
      holidayPill.innerHTML = '<span class="holiday-pill__dot"></span>' + esc(live.deal.title) + '<span class="arr">→</span>';
    }).catch(function () {});
  }
  qStep.addEventListener('click', function (e) {
    var o = e.target.closest('[data-opt]');
    if (o) {
      var q = QUESTIONS[qi], k = +o.dataset.opt;
      if (q.multi) { var sel = picked(qi), at = sel.indexOf(k); if (at > -1) sel.splice(at, 1); else sel.push(k); answers[qi] = sel; o.classList.toggle('is-on', at < 0); o.setAttribute('aria-checked', at < 0); qNext.disabled = !sel.length; qNext.textContent = sel.length ? 'Continue →' : 'Pick at least one'; return; }
      answers[qi] = k; $$('[data-opt]', qStep).forEach(function (x) { x.classList.toggle('is-on', x === o); }); setTimeout(advance, 240); return;
    }
    if (e.target.closest('[data-retake]')) { qi = 0; answers = []; renderQ('in'); }
    var qc = e.target.closest('[data-quiz-checkout],[data-quiz-add]');
    if (qc) { var res = $('.result', qStep), mode = (res && res.dataset.mode) || 'sub'; if (quizSkus.some(isMixSku)) { location.href = productUrl(quizSkus.find(isMixSku)); return; } quizSkus.forEach(function (k) { addToCart(k, mode, 1, true); }); closeModal(quiz); openBag(); if (qc.hasAttribute('data-quiz-checkout')) setTimeout(function () { checkoutBtn.click(); }, 400); else toast('<div><b>Added to your bag</b><span>' + quizSkus.map(function (k) { return P[k].name; }).join(' + ') + '</span></div>'); }
  });
  qNext.addEventListener('click', advance);
  qBack.addEventListener('click', function () { if (qCount.textContent === 'Your match') qi = QUESTIONS.length - 1; else if (qi > 0) qi--; renderQ('back'); });

  /* ---------- showcase v3: scroll-pinned stage · scroll-scrubbed spin · drag-to-spin spring · pointer tilt · ingredient reveals ---------- */
  (function () {
    var sc = $('#showcase'); if (!sc) return;
    var stage = $('.showcase__stage', sc), slides = $$('.slide', sc), dots = $$('.showcase__dots button, .showcase__tabs button', sc), cur = $('.showcase__cur', sc), wipe = $('.showcase__wipe', sc), n = slides.length, active = -1, ticking = false;
    var KEYS = [0.08, 0.26, 0.44];            /* sub-progress at which ingredient 1 / 2 / 3 pop in */
    var scrollSpin = 0, lift = 0;
    var drag = { on: false, x0: 0, last: 0, start: 0, rot: 0, vel: 0, raf: null, el: null };
    if (reduced) { slides.forEach(function (s) { s.classList.add('is-active', 'is-k1', 'is-k2', 'is-k3'); }); return; }
    function metrics() { return { top: sc.getBoundingClientRect().top + window.scrollY, scrub: sc.offsetHeight - window.innerHeight }; }
    function paint() { var s = slides[active]; if (!s) return; var a = Math.max(-84, Math.min(84, scrollSpin + drag.rot)); s.style.setProperty('--spin', a.toFixed(2) + 'deg'); s.style.setProperty('--lift', lift.toFixed(1) + 'px'); }
    function set(i) {
      if (i === active) return;
      var prev = active;
      if (active > -1) { slides[active].style.removeProperty('--spin'); slides[active].style.removeProperty('--lift'); }
      active = i;
      slides.forEach(function (s, k) { s.classList.toggle('is-active', k === i); s.classList.toggle('is-before', k < i); s.classList.toggle('is-after', k > i); });
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === i); });
      if (wipe && prev > -1) { wipe.style.background = slides[i].dataset.color; wipe.classList.remove('is-run'); void wipe.offsetWidth; wipe.classList.add('is-run'); }
      stage.style.setProperty('--stage', slides[i].dataset.color); if (cur) cur.textContent = (i + 1 < 10 ? '0' : '') + (i + 1);
      var mn = $('.showcase__mini-name', sc); if (mn) { mn.textContent = $('.slide__name', slides[i]).textContent; $$('.showcase__mini-bars i', sc).forEach(function (b, k) { b.classList.toggle('is-on', k <= i); }); }
    }
    function update() {
      ticking = false;
      var m = metrics(), p = Math.max(0, Math.min(0.9999, (window.scrollY - m.top) / Math.max(1, m.scrub))), i = Math.floor(p * n), q = p * n - i;
      set(i);
      var s = slides[i];
      scrollSpin = (q - 0.5) * -58;            /* the pouch turns ~58° across its own scroll span */
      lift = (0.5 - q) * 34;                   /* …and drifts upward as it goes */
      var st = Math.max(0, Math.min(1, (q - 0.08) / 0.42)); st = 1 - Math.pow(1 - st, 2);   /* the strip comes forward out of the pouch */
      s.style.setProperty('--st', st.toFixed(3));
      s.classList.toggle('is-k1', q > KEYS[0]); s.classList.toggle('is-k2', q > KEYS[1]); s.classList.toggle('is-k3', q > KEYS[2]);
      paint();
    }
    function req() { if (!ticking) { ticking = true; requestAnimationFrame(update); } }
    function goTo(i) { i = Math.max(0, Math.min(n - 1, i)); var m = metrics(); window.scrollTo({ top: m.top + (i + 0.62) * (m.scrub / n), behavior: 'smooth' }); }
    $$('.showcase__arrow', sc).forEach(function (b) { b.addEventListener('click', function () { goTo(active + Number(b.dataset.dir)); }); });
    dots.forEach(function (d) { d.addEventListener('click', function () { goTo(Number(d.dataset.go)); }); });
    window.addEventListener('scroll', req, { passive: true }); window.addEventListener('resize', req); update();

    /* pointer tilt: the pouch leans toward the cursor, the glare tracks it, the ingredient keys drift in parallax */
    function applyTilt(px, py) { var s = slides[active]; if (!s) return; var st = $('.slide__stage', s), r = st.getBoundingClientRect(); var x = (px - r.left) / r.width - .5, y = (py - r.top) / r.height - .5; x = Math.max(-.6, Math.min(.6, x)); y = Math.max(-.6, Math.min(.6, y));
      s.style.setProperty('--ry', (x * 22).toFixed(2) + 'deg'); s.style.setProperty('--rx', (-y * 16).toFixed(2) + 'deg'); s.style.setProperty('--px', (x * 26).toFixed(1) + 'px'); s.style.setProperty('--py', (y * 26).toFixed(1) + 'px'); s.style.setProperty('--gx', (42 + x * 80).toFixed(1) + '%'); s.style.setProperty('--gy', (30 + y * 80).toFixed(1) + '%'); s.classList.add('is-tilting'); }
    function clearTilt() { slides.forEach(function (s) { ['--ry', '--rx', '--px', '--py', '--gx', '--gy'].forEach(function (v) { s.style.removeProperty(v); }); s.classList.remove('is-tilting'); }); }

    /* drag-to-spin with a spring: grab the pouch, throw it, and it swings back to its scroll position */
    function spring() {
      drag.raf = null; if (drag.on) return;
      drag.vel += -drag.rot * 0.07; drag.vel *= 0.84; drag.rot += drag.vel;
      if (Math.abs(drag.rot) < 0.08 && Math.abs(drag.vel) < 0.08) { drag.rot = 0; drag.vel = 0; paint(); return; }
      paint(); drag.raf = requestAnimationFrame(spring);
    }
    stage.addEventListener('pointerdown', function (e) {
      var pouch = e.target.closest('.pouch'); if (!pouch || e.button > 0) return;
      if (drag.raf) { cancelAnimationFrame(drag.raf); drag.raf = null; }
      drag.on = true; drag.el = pouch; drag.x0 = e.clientX; drag.last = e.clientX; drag.start = drag.rot; drag.vel = 0;
      pouch.classList.add('is-drag'); clearTilt(); try { pouch.setPointerCapture(e.pointerId); } catch (_) {} e.preventDefault();
    });
    stage.addEventListener('pointermove', function (e) {
      if (drag.on) { var r = drag.start + (e.clientX - drag.x0) * 0.55, lim = 75; if (Math.abs(r) > lim) r = Math.sign(r) * (lim + (Math.abs(r) - lim) * 0.22); drag.vel = Math.max(-14, Math.min(14, (e.clientX - drag.last) * 0.55)); drag.last = e.clientX; drag.rot = r; paint(); return; }
      if (e.pointerType === 'touch') return; applyTilt(e.clientX, e.clientY);
    });
    function endDrag(e) { if (!drag.on) return; drag.on = false; if (drag.el) { drag.el.classList.remove('is-drag'); try { drag.el.releasePointerCapture(e.pointerId); } catch (_) {} } if (!drag.raf) drag.raf = requestAnimationFrame(spring); }
    stage.addEventListener('pointerup', endDrag); stage.addEventListener('pointercancel', endDrag);
    stage.addEventListener('pointerleave', function () { if (!drag.on) clearTilt(); });
  })();

  /* ---------- build your stack: pick formulas → Mix & Match pricing ---------- */
  (function () {
    var b = $('[data-builder]'); if (!b) return;
    var picks = $$('.pick', b), UNIT = P.multi.price;
    var el = { name: $('[data-b-name]', b), count: $('[data-b-count]', b), strips: $('[data-b-strips]', b), price: $('[data-b-price]', b), was: $('[data-b-was]', b), save: $('[data-b-save]', b), note: $('[data-b-note]', b), cta: $('[data-b-cta]', b) };
    function calc() {
      var on = picks.filter(function (p) { return p.classList.contains('is-on'); }).map(function (p) { return p.dataset.pick; }), n = on.length, sku = null;
      if (n === 4) sku = 'stack';
      else if (n === 3) sku = 'mix3';
      else if (n === 2) sku = 'mix2';
      else if (n === 1) sku = on[0];
      var full = n * UNIT, price = sku ? P[sku].price : full, bundle = sku && P[sku].kind === 'bundle';
      el.name.textContent = n === 0 ? 'Nothing picked yet' : sku ? P[sku].name : n + ' formulas, your way';
      el.count.textContent = n; el.strips.textContent = n * 30;
      el.price.textContent = n ? money(price) : '$0';
      el.was.hidden = !(price < full); el.was.textContent = money(full);
      el.save.hidden = !(price < full); el.save.textContent = sku === 'stack' ? '1 box free' : 'Save ' + money(full - price);
      el.note.textContent = n === 0 ? 'tap a formula above' : sku === 'stack' ? '1 box free · $26.21/box · Save 15% with Subscribe & Save' : sku === 'mix3' ? '$28.28/box · add a 4th for 1 box free' : sku === 'mix2' ? '$29.95/box · Save 15% with Subscribe & Save' : 'pick 2+ boxes to unlock Mix & Match bundle savings';
      el.cta.href = sku ? productUrl(sku) : '/shop';
      var purchaseNote = $('.builder__launch', b);
      if (purchaseNote && COMMERCE_ENABLED) purchaseNote.textContent = 'Free US shipping on every order';
      if (calc.ran) track('builder_pick', { picks: on, sku: sku }); calc.ran = true;
      el.cta.innerHTML = (sku ? 'View ' + esc(P[sku].name) : n ? 'Shop these formulas' : 'Browse all formulas') + ' <span class="arr">&rarr;</span>';
    }
    var pre = new URLSearchParams(location.search).get('stack');
    if (pre) { var want = pre.split(','); picks.forEach(function (p) { var on = want.indexOf(p.dataset.pick) > -1; p.classList.toggle('is-on', on); p.setAttribute('aria-pressed', on); }); }
    picks.forEach(function (p) { p.addEventListener('click', function () { p.classList.toggle('is-on'); p.setAttribute('aria-pressed', p.classList.contains('is-on')); calc(); }); });
    calc();
  })();

  /* ---------- FAQ: show four, expand the rest ---------- */
  if (!document.body.classList.contains('bf-page')) {
    function upgradeMixLinks(root) {
      $$('a[href*="product?sku=stack"]', root).forEach(function (link) {
        link.href = link.href.replace('product?sku=stack', 'product?sku=mix-match-4');
      });
      $$('a[href*="product?sku=mix3"]', root).forEach(function (link) {
        link.href = link.href.replace('product?sku=mix3', 'product?sku=mix-match-3');
      });
      $$('a[href*="product?sku=mix2"]', root).forEach(function (link) {
        link.href = link.href.replace('product?sku=mix2', 'product?sku=mix-match-2');
      });
    }
    upgradeMixLinks(document);
    new MutationObserver(function (records) {
      if (records.some(function (record) { return record.addedNodes.length; })) upgradeMixLinks(document);
    }).observe(document.body, { childList: true, subtree: true });
  }
  $$('[data-faq-more]').forEach(function (b) { b.addEventListener('click', function () { var wrap = b.closest('.faq__list'); wrap.classList.add('is-open'); b.remove(); }); });

  /* ---------- welcome offer popup: first visit to the home page ---------- */
  (function () {
    return; // Site 'Let's go' popup turned off Dec 10 2026: replaced by the Klaviyo 'Find Your Formula' popup
    if (!$('.hero') || !$('.faq')) return;
    var seen = ''; try { seen = localStorage.getItem('doco_popup') || ''; } catch (_) {}
    if (seen) return;
    var pop = document.createElement('div'); pop.className = 'pop'; pop.id = 'pop'; pop.hidden = true; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', 'Welcome offer');
    pop.innerHTML = '<div class="pop__scrim" data-pop-close></div><div class="pop__card"><button type="button" class="pop__close" data-pop-close aria-label="Close">&times;</button><div class="pop__pattern" aria-hidden="true"></div><img class="pop__bolt" src="assets/step-go.webp" alt="" width="885" height="900">' +
      '<div class="pop__body"><p class="eyebrow eyebrow--light">Your first order</p><h3 class="pop__title">Let’s go.<br><span>10% off.</span></h3><p class="pop__sub">Drop your email and we’ll send a code for 10% off your first box.</p>' +
      '<form class="pop__form" novalidate><input type="email" name="email" required placeholder="you@example.com" autocomplete="email" inputmode="email" aria-label="Email"><button type="submit" class="btn btn--solid">Get my 10% <span class="arr">→</span></button></form><p class="pop__err" hidden></p><p class="pop__fine">One welcome email. No spam, unsubscribe anytime.</p></div>' +
      '<div class="pop__done" hidden><p class="eyebrow eyebrow--light">Your code</p><b class="pop__code">LETSGO10</b><p class="pop__sub">Enter it at checkout on your first order.</p><a class="btn btn--solid" href="/shop">Shop the formulas <span class="arr">→</span></a></div></div>';
    document.body.appendChild(pop);
    var shown = false;
    function show() { if (shown) return; shown = true; pop.hidden = false; requestAnimationFrame(function () { pop.classList.add('is-on'); }); track('popup_view'); }
    function close(mark) { pop.classList.remove('is-on'); setTimeout(function () { pop.hidden = true; }, 350); try { localStorage.setItem('doco_popup', mark || '1'); } catch (_) {} }
    setTimeout(show, 6000);
    window.addEventListener('scroll', function onS() { if (window.scrollY > window.innerHeight * 0.35) { window.removeEventListener('scroll', onS); setTimeout(show, 600); } }, { passive: true });
    pop.addEventListener('click', function (e) { if (e.target.closest('[data-pop-close]')) close('1'); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !pop.hidden) close('1'); });
    $('.pop__form', pop).addEventListener('submit', function (e) {
      e.preventDefault(); var input = $('input', pop), err = $('.pop__err', pop), btn = $('button[type=submit]', pop), email = input.value.trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'Please enter a valid email.'; err.hidden = false; input.focus(); return; }
      err.hidden = true; btn.disabled = true; btn.textContent = 'Sending…';
      fetch('/api/subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, source: 'popup' }) })
        .then(function (r) { return r.json().then(function (d) { if (!r.ok) throw new Error(d.error || 'Could not sign you up'); return d; }); })
        .then(function (d) { if (d.code) $('.pop__code', pop).textContent = d.code; $('.pop__body', pop).hidden = true; $('.pop__done', pop).hidden = false; try { localStorage.setItem('doco_popup', 'done'); } catch (_) {} track('email_signup', { source: 'popup' }); })
        .catch(function (ex) { btn.disabled = false; btn.innerHTML = 'Get my 10% <span class="arr">→</span>'; err.textContent = ex.message; err.hidden = false; });
    });
  })();

  /* ---------- footer newsletter signup ---------- */
  function bindNewsletter() {
  $$('.signup__form').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var input = $('input[type="email"]', form), status = $('.signup__status', form), button = $('button[type="submit"]', form), email = input.value.trim();
      status.textContent = '';
      status.classList.remove('is-error');
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        status.textContent = 'Please enter a valid email address.';
        status.classList.add('is-error');
        input.focus();
        return;
      }
      button.disabled = true;
      button.textContent = 'Submitting…';
      fetch('/api/newsletter', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email }) })
        .then(function (r) {
          return r.json().catch(function () { return {}; }).then(function (data) {
            if (!r.ok || data.ok !== true) throw new Error(data.message || data.error || 'We couldn’t add you right now. Please try again.');
            return data;
          });
        })
        .then(function (data) {
          status.textContent = data.message || 'Thanks for signing up.';
          form.reset();
          if (SID) track('email_signup', { source: 'footer' });
        })
        .catch(function (err) {
          status.textContent = err.message || 'We couldn’t add you right now. Please try again.';
          status.classList.add('is-error');
        })
        .finally(function () {
          button.disabled = false;
          button.textContent = 'Join the list';
        });
    });
  });
  }

  /* ---------- home: sticky conversion bar on phones ---------- */
  (function () {
    var hero = $('.hero'); if (!hero || !window.matchMedia('(max-width:700px)').matches) return;
    var bar = document.createElement('div'); bar.className = 'mcta';
    bar.innerHTML = '<a class="btn btn--solid" href="#lineup">Shop formulas <span class="arr">\u2192</span></a><button type="button" class="btn btn--ink" data-quiz-open>Quiz</button>';
    document.body.appendChild(bar);
    var pastHero = false, nearEnd = false, inShow = false;
    function paint() { bar.classList.toggle('is-on', pastHero && !nearEnd && !inShow && !document.body.classList.contains('is-locked')); }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) { pastHero = !es[0].isIntersecting && es[0].boundingClientRect.bottom < 0; paint(); }).observe(hero);
      var end = $('.footer'); if (end) new IntersectionObserver(function (es) { nearEnd = es[0].isIntersecting; paint(); }).observe(end);
      var show = $('#showcase'); if (show) new IntersectionObserver(function (es) { inShow = es[0].isIntersecting; paint(); }, { rootMargin: '-40% 0px -40% 0px' }).observe(show);
    }
    document.addEventListener('doco:lock', paint);
  })();

  /* ---------- scroll reveal ---------- */

  /* ---------- "In the wild": draggable, always-moving photo rail + lightbox ---------- */
  (function () {
    var sc = $('.wild__scroller'), track = sc && $('.wild__track', sc); if (!track) return;
    var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    track.style.animation = 'none'; $$('img', track).forEach(function (i) { i.draggable = false; });
    var x = 0, vel = 0, auto = reduce ? 0 : (innerWidth < 700 ? 0.55 : 0.75), dragging = false, moved = 0, lastX = 0, lastT = 0, hover = false, half = 0, raf = 0;
    function measure() { half = track.scrollWidth / 2; }
    measure(); window.addEventListener('resize', measure);
    function tick() {
      if (!dragging) { if (Math.abs(vel) > 0.08) { x -= vel; vel *= 0.94; } else if (!hover) x -= auto; }
      if (half) { if (x <= -half) x += half; if (x > 0) x -= half; }
      track.style.transform = 'translate3d(' + x.toFixed(1) + 'px,0,0)'; raf = requestAnimationFrame(tick);
    }
    new IntersectionObserver(function (en) { en.forEach(function (e) { if (e.isIntersecting) { measure(); if (!raf) raf = requestAnimationFrame(tick); } else { cancelAnimationFrame(raf); raf = 0; } }); }).observe(sc);
    sc.addEventListener('pointerdown', function (e) { if (e.pointerType === 'mouse' && e.button) return; dragging = true; moved = 0; lastX = e.clientX; lastT = performance.now(); vel = 0; sc.classList.add('is-drag'); try { sc.setPointerCapture(e.pointerId); } catch (_) {} });
    sc.addEventListener('pointermove', function (e) { if (!dragging) return; var dx = e.clientX - lastX, now = performance.now(); x += dx; moved += Math.abs(dx); vel = -dx / Math.max(1, now - lastT) * 16; lastX = e.clientX; lastT = now; });
    function up() { if (!dragging) return; dragging = false; sc.classList.remove('is-drag'); }
    sc.addEventListener('pointerup', up); sc.addEventListener('pointercancel', up); sc.addEventListener('lostpointercapture', up);
    sc.addEventListener('mouseenter', function () { hover = true; }); sc.addEventListener('mouseleave', function () { hover = false; });
    var lb = document.createElement('div'); lb.className = 'lb'; lb.id = 'lb'; lb.hidden = true; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', 'Photo');
    lb.innerHTML = '<button type="button" class="lb__close" aria-label="Close">&times;</button><figure class="lb__fig"><img alt=""><figcaption></figcaption></figure>'; document.body.appendChild(lb);
    function closeLb() { if (lb.hidden) return; lb.classList.remove('is-on'); lock(false); setTimeout(function () { lb.hidden = true; }, 250); }
    sc.addEventListener('click', function (e) { var img = e.target.closest('img'); if (!img || moved > 8) return; $('img', lb).src = img.currentSrc || img.src; $('figcaption', lb).textContent = img.alt; lb.hidden = false; lock(true); requestAnimationFrame(function () { lb.classList.add('is-on'); }); });
    lb.addEventListener('click', closeLb); document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLb(); });
  })();

  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window && reveals.length && !reduced) { var io = new IntersectionObserver(function (es) { es.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); } }); }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' }); reveals.forEach(function (el) { io.observe(el); }); }
  else reveals.forEach(function (el) { el.classList.add('in'); });

  /* Gate purchase buttons with a subtle loading state while checkout availability is checked. */
  function setCheckingState(root) {
    $$('[data-add]', root).forEach(function (el) {
      el.disabled = true;
      el.classList.add('is-checking');
      el.setAttribute('aria-busy', 'true');
    });
    if (checkoutBtn) checkoutBtn.disabled = true;
  }
  /* Keep purchase controls unavailable when checkout is genuinely down. */
  function applyCatalogMode(root) {
    if (COMMERCE_ENABLED) return;
    $$('[data-add]', root).forEach(function (el) {
      var sku = el.dataset.add;
      el.removeAttribute('data-add');
      el.classList.remove('is-checking');
      el.removeAttribute('aria-busy');
      el.disabled = true;
      el.textContent = sku === 'sample' || el.closest('.pdp--sample') ? 'ADD TO BAG' : 'Temporarily unavailable';
      el.setAttribute('aria-label', sku === 'sample' ? 'Add to bag; checkout is currently unavailable' : 'Temporarily unavailable');
    });
    $$('.pcard__sub', root).forEach(function (el) { el.textContent = 'Checkout unavailable'; });
    $$('.mode, .qty, [data-bag-open], #bag, #bagScrim, #checkout', root).forEach(function (el) { el.remove(); });
  }
  setCheckingState(document);
  await readinessPromise;
  clearTimeout(slowNoticeTimer);
  COMMERCE_READY = true;
  COMMERCE_ENABLED = !!(CFG.enabled && CFG.checkoutEndpoint && commerce.enabled);
  notice.textContent = COMMERCE_ENABLED
    ? 'Free US shipping on every order'
    : 'Checkout is currently unavailable. Browse the collection or contact us.';
  if (COMMERCE_ENABLED) {
    var actions = $('.site-header__actions');
    if ($('#cartBtn')) $('#cartBtn').hidden = false;
    if (actions && !$('#cartBtn')) actions.insertAdjacentHTML('beforeend',
      '<button type="button" class="btn btn--chip btn--sm" id="cartBtn" data-bag-open aria-label="Open your bag">Bag (<span id="cartCount">0</span>)</button>');
    headCount = $('#cartCount');
    $$('.slide[data-sku]').forEach(function (slide) {
      var button = $('.slide__foot button', slide);
      if (button) { button.disabled = false; button.dataset.add = slide.dataset.sku; button.textContent = 'Add to bag →'; }
    });
    $$('.builder__launch').forEach(function (el) { el.textContent = 'Free US shipping on every order'; });
    $$('.shophero .serif-accent').forEach(function (el) { el.textContent = 'Pick your edge. Free US shipping on every order.'; });
    if (commerce.portalUrl && /^https:\/\/billing\.stripe\.com\//.test(commerce.portalUrl)) {
      $$('.footer__col').filter(function (el) { return $('h5', el)?.textContent === 'Support'; }).forEach(function (el) {
        var link = document.createElement('a'); link.href = commerce.portalUrl; link.textContent = 'Manage subscriptions'; el.appendChild(link);
      });
    }
    $$('[data-add]').forEach(function (el) {
      el.classList.remove('is-checking');
      el.removeAttribute('aria-busy');
      el.disabled = isMixSku(el.dataset.add) && !selectedMix;
    });
    loadCart();
    renderCart();
    if (mixNeedsSelection) {
      save();
      toast('<div><b>Your custom pack needs a mix</b><span>Please choose your boxes again.</span></div><a href="' + productUrl('stack') + '">Choose boxes</a>');
    }
  } else {
    applyCatalogMode(document);
    if (pdp && pdp.dataset.sku && P[pdp.dataset.sku]) seoProduct(pdp.dataset.sku, P[pdp.dataset.sku]);
  }
})();
