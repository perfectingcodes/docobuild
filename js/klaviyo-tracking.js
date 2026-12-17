/* Official Klaviyo early-call object initialization, loaded synchronously in head.
   https://developers.klaviyo.com/en/docs/introduction_to_the_klaviyo_object */
!function(){if(!window.klaviyo){window._klOnsite=window._klOnsite||[];try{window.klaviyo=new Proxy({},{get:function(n,i){return"push"===i?function(){var n;(n=window._klOnsite).push.apply(n,arguments)}:function(){for(var n=arguments.length,o=new Array(n),w=0;w<n;w++)o[w]=arguments[w];var t="function"==typeof o[o.length-1]?o.pop():void 0,e=new Promise((function(n){window._klOnsite.push([i].concat(o,[function(i){t&&t(i),n(i)}]))}));return e}}})}catch(n){window.klaviyo=window.klaviyo||[],window.klaviyo.push=function(){var n;(n=window._klOnsite).push.apply(n,arguments)}}}}();

(function () {
  'use strict';
  function call(method, args) {
    try {
      var k = window.klaviyo;
      var result = typeof k[method] === 'function' ? k[method].apply(k, args) : k.push([method].concat(args));
      if (result && typeof result.catch === 'function') return result.catch(function () { console.warn('Klaviyo tracking unavailable'); });
      return result;
    } catch (_) { console.warn('Klaviyo tracking unavailable'); }
  }
  function absolute(path) { return new URL(path, location.origin + '/').href; }
  var lastEmail = '';
  function readCookie(name) {
    try {
      var parts = String(document.cookie || '').split(';');
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (part.indexOf(name + '=') === 0) return decodeURIComponent(part.slice(name.length + 1));
      }
    } catch (_) {}
    return '';
  }
  function identify(profile) {
    if (profile && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(profile.email || '')) {
      lastEmail = String(profile.email).trim().toLowerCase();
      try { sessionStorage.setItem('doco_klaviyo_email', lastEmail); } catch (_) {}
      call('identify', [profile]);
    }
  }
  function context() {
    var email = lastEmail;
    if (!email) { try { email = sessionStorage.getItem('doco_klaviyo_email') || ''; } catch (_) {} }
    var klaId = readCookie('__kla_id');
    return {
      ...(klaId ? { kla_id: klaId } : {}),
      ...(email ? { email: email } : {})
    };
  }
  function item(sku, product, quantity, price, extra) {
    return Object.assign({
      ProductName: product.name, ProductID: sku, SKU: sku,
      Categories: [product.kind === 'bundle' ? 'Bundles' : 'Wellness Strips'],
      ImageURL: absolute(product.pouch || product.img),
      URL: absolute('/product?sku=' + (sku === 'stack' ? 'mix-match-4' : sku === 'mix3' ? 'mix-match-3' : sku === 'mix2' ? 'mix-match-2' : sku)),
      Price: price, ItemPrice: price, Quantity: quantity,
      RowTotal: Math.round(price * quantity * 100) / 100
    }, extra || {});
  }
  function track(name, properties) { return call('track', [name, properties]); }
  function cartValue(items) { return Math.round(items.reduce(function (sum, i) { return sum + i.RowTotal; }, 0) * 100) / 100; }
  function added(addedItem, items) {
    track('Added to Cart', {
      $value: cartValue(items), Currency: 'USD',
      AddedItemProductName: addedItem.ProductName, AddedItemProductID: addedItem.ProductID,
      AddedItemSKU: addedItem.SKU, AddedItemPrice: addedItem.ItemPrice,
      AddedItemQuantity: addedItem.Quantity, AddedItemImageURL: addedItem.ImageURL, AddedItemURL: addedItem.URL,
      ItemNames: items.map(function (i) { return i.ProductName; }), CheckoutURL: absolute('/shop'), Items: items
    });
  }
  // Give the network call a bounded opportunity to leave before navigation;
  // a blocked script must never prevent checkout.
  function started(items, url, total, cartId) {
    var result = track('Started Checkout', {
      $event_id: cartId + ':' + Date.now(), $value: total, Currency: 'USD',
      ItemNames: items.map(function (i) { return i.ProductName; }), CheckoutURL: url, Items: items
    });
    return Promise.race([Promise.resolve(result), new Promise(function (resolve) { setTimeout(resolve, 500); })]);
  }
  window.docoKlaviyo = {
    identify: identify, context: context, item: item, added: added, started: started,
    viewed: function (product) {
      track('Viewed Product', product);
      call('trackViewedItem', [Object.assign({}, product, {
        $id: product.ProductID, $title: product.ProductName, $image_url: product.ImageURL, $url: product.URL
      })]);
    }
  };
  var config;
  function getConfig() {
    if (!config) config = fetch('/api/klaviyo/config').then(function (r) {
      if (!r.ok) throw new Error('Configuration unavailable');
      return r.json();
    }).catch(function (error) { config = null; throw error; });
    return config;
  }
  async function subscribe(email, source) {
    try {
      var settings = await getConfig();
      if (!settings.listId) { console.warn('Klaviyo list ID is not configured; signup remains saved by DOCO'); return; }
      var response = await fetch('https://a.klaviyo.com/client/subscriptions?company_id=WpNWgs', {
        method: 'POST', headers: { 'Content-Type': 'application/vnd.api+json', revision: settings.revision },
        body: JSON.stringify({ data: { type: 'subscription', attributes: {
          custom_source: source,
          profile: { data: { type: 'profile', attributes: {
            email: email, subscriptions: { email: { marketing: { consent: 'SUBSCRIBED' } } }
          } } }
        }, relationships: { list: { data: { type: 'list', id: settings.listId } } } } })
      });
      if (!response.ok) throw new Error('Subscription rejected');
    } catch (_) { console.warn('Klaviyo subscription unavailable; signup remains saved by DOCO'); }
  }
  function profileFrom(input) {
    var email = input.value.trim().toLowerCase(), form = input.form;
    var profile = { email: email };
    function value(selector) { var field = form && form.querySelector(selector); return field && field.value.trim(); }
    var first = value('[name="first_name"],[autocomplete="given-name"]');
    var last = value('[name="last_name"],[autocomplete="family-name"]');
    var full = value('[name="name"],[autocomplete="name"]');
    if (!first && full) { var names = full.split(/\s+/); first = names.shift(); last = last || names.join(' '); }
    if (first) profile.first_name = first;
    if (last) profile.last_name = last;
    return profile;
  }
  document.addEventListener('change', function (event) {
    if (event.target.matches('input[type="email"]')) identify(profileFrom(event.target));
  }, true);
  document.addEventListener('submit', function (event) {
    var form = event.target, input = form.querySelector('input[type="email"]');
    if (!input || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(input.value.trim())) return;
    var profile = profileFrom(input); identify(profile);
    // Only explicit newsletter forms grant marketing consent. Checkout and
    // creator application emails are identified, never auto-subscribed.
    if (form.matches('.signup__form,.pop__form')) subscribe(profile.email, form.matches('.pop__form') ? 'DOCO welcome popup' : 'DOCO footer newsletter');
  }, true);
})();
