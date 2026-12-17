(function () {
  "use strict";

  var FORMULAS = ["sleep", "sport", "calm", "multi"];
  var NAMES = { sleep: "Sleep", sport: "Sports Energy", calm: "Calm + Stress", multi: "Multivitamin" };
  var OFFER_INFO = {
    mix5: { name: "MIX & MATCH 5", limit: 5, cents: 7999 },
    buy2get1: { name: "BUY 2, GET 1 FREE", limit: 3, cents: 5998 },
    single20: { name: "20% OFF ONE BOX", limit: 1, cents: 2399 }
  };
  var bag = [];
  var nextEntryId = 1;
  var phase = "pre";
  var promoState = null;
  var checkoutBusy = false;
  var retryKey = null;
  var pageUrl = new URL(window.location.href);
  var badgeQuantity = 0;
  var toastTimer;

  function track(name, payload) {
    if (typeof window.docoMeta === "function") window.docoMeta(name, payload);
  }

  function attribution() {
    var values = {};
    try {
      var saved = JSON.parse(sessionStorage.getItem("doco_attribution") || "{}");
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        Object.keys(saved).forEach(function (key) {
          if (/^utm_[a-z0-9_]+$/i.test(key)) values[key] = saved[key];
        });
      }
    } catch (_) {}
    pageUrl.searchParams.forEach(function (value, key) {
      if (/^utm_[a-z0-9_]+$/i.test(key)) values[key] = value;
    });
    return values;
  }

  function preservePreviewLinks(state) {
    var preview = state && state.preview;
    if (!preview) return;
    document.querySelectorAll("a[href]").forEach(function (link) {
      var href = link.getAttribute("href");
      if (!href || href.charAt(0) === "#" || /^(mailto:|tel:|https?:)/i.test(href)) return;
      var url;
      try { url = new URL(href, window.location.origin); } catch (_) { return; }
      if (url.origin !== window.location.origin) return;
      url.searchParams.set("preview", preview);
      link.href = url.pathname + url.search + url.hash;
    });
  }

  function readCounts(picker) {
    var counts = {};
    FORMULAS.forEach(function (key) {
      var row = picker.querySelector('[data-formula="' + key + '"]');
      var output = row && row.querySelector("output");
      counts[key] = output ? Number(output.value || output.textContent) : 0;
    });
    return counts;
  }

  function sum(counts) {
    return FORMULAS.reduce(function (total, key) { return total + Number(counts[key] || 0); }, 0);
  }

  function quantityFor(offer) {
    return bag.reduce(function (total, entry) {
      return total + (entry.offer === offer ? entry.quantity : 0);
    }, 0);
  }

  function sameConfiguration(left, right) {
    return FORMULAS.every(function (key) { return Number(left[key]) === Number(right[key]); });
  }

  function invalidateRetryKey() {
    retryKey = null;
  }

  function formulaLabel(counts) {
    return FORMULAS.filter(function (key) { return counts[key] > 0; })
      .map(function (key) { return counts[key] + " " + NAMES[key]; }).join(" · ");
  }

  function canSelect() {
    return (phase === "active" || phase === "reveal") && !checkoutBusy;
  }

  function renderPicker(picker) {
    var offer = picker.dataset.picker;
    var required = Number(picker.dataset.total);
    var counts = readCounts(picker);
    var total = sum(counts);
    var counter = picker.querySelector(".bf-pick-count");
    if (counter) counter.textContent = total + " of " + required + " selected";
    picker.querySelectorAll(".bf-formula").forEach(function (row) {
      var key = row.dataset.formula;
      var value = counts[key];
      row.querySelector("output").textContent = String(value);
      row.querySelector('[data-step="-1"]').disabled = !canSelect() || value <= 0;
      row.querySelector('[data-step="1"]').disabled = !canSelect() || total >= required || value >= required;
    });
    var addButton = document.querySelector('[data-add-offer="' + offer + '"]');
    if (addButton) {
      var canAdd = phase === "active" && !checkoutBusy && total === required && quantityFor(offer) < 3;
      addButton.disabled = !canAdd;
      addButton.textContent = phase === "reveal" ? "Unlocks Wed 12:00 AM ET" :
        (quantityFor(offer) >= 3 ? "Maximum 3 per checkout" :
          total < required ? "Pick " + (required - total) + " more" :
            "Add " + required + (required === 1 ? " box" : " boxes") + " to bag – " + money(OFFER_INFO[offer].cents));
      var wrap = addButton.parentElement;
      wrap.tabIndex = addButton.disabled && phase === "active" && !checkoutBusy && quantityFor(offer) < 3 ? 0 : -1;
      wrap.setAttribute("aria-label", addButton.textContent);
      if (total === required) wrap.querySelector(".bf-pick-help").textContent = "";
    }
  }

  function money(cents) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  }

  function estimatedTotals() {
    var subtotal = bag.reduce(function (total, entry) {
      return total + OFFER_INFO[entry.offer].cents * entry.quantity;
    }, 0);
    var hasOfferShipping = bag.some(function (entry) {
      return entry.offer === "mix5" || entry.offer === "buy2get1";
    });
    var shipping = !subtotal ? 0 : (hasOfferShipping || subtotal >= 4499 ? 0 : 599);
    return { subtotal: subtotal, shipping: shipping, total: subtotal + shipping };
  }

  function klaviyoItems() {
    return bag.map(function (entry) {
      var info = OFFER_INFO[entry.offer];
      return {
        ProductName: info.name, ProductID: "bf26-" + entry.offer, SKU: "bf26-" + entry.offer,
        Categories: ["Black Friday"], Quantity: entry.quantity,
        ItemPrice: info.cents / 100, Price: info.cents / 100, RowTotal: info.cents * entry.quantity / 100,
        ImageURL: new URL("/assets/pouch-stack.webp", location.origin).href,
        URL: new URL("/black-friday", location.origin).href,
        Formulas: Object.assign({}, entry.formulas), IncludesSamplePack: entry.offer === "mix5"
      };
    });
  }

  function renderBag() {
    var items = document.getElementById("bfBagItems");
    var checkout = document.getElementById("bfCheckout");
    var countNode = document.getElementById("bfBagCount");
    var quantity = bag.reduce(function (total, entry) { return total + entry.quantity; }, 0);
    countNode.textContent = String(quantity);
    items.innerHTML = "";
    if (!quantity) {
      items.innerHTML = '<p class="bf-bag__empty">Choose an offer and build your box mix.</p>';
    } else {
      bag.forEach(function (entry) {
        var offer = entry.offer;
        var row = document.createElement("div");
        row.className = "bf-bag__row";
        row.dataset.bagEntry = String(entry.id);
        var details = document.createElement("div");
        details.innerHTML = '<span class="bf-bag__name"></span><span class="bf-bag__meta"></span>';
        details.querySelector(".bf-bag__name").textContent = OFFER_INFO[offer].name;
        details.querySelector(".bf-bag__meta").textContent = formulaLabel(entry.formulas);
        if (offer === "mix5") {
          var bonus = document.createElement("span");
          bonus.className = "bf-bag__bonus";
          bonus.textContent = "FREE Sample Pack – $0.00" + (entry.quantity > 1 ? " × " + entry.quantity : "");
          details.appendChild(bonus);
        }

        var controls = document.createElement("div");
        controls.className = "bf-bag__qty";
        var dec = document.createElement("button");
        dec.type = "button";
        dec.textContent = "−";
        dec.setAttribute("aria-label", "Reduce " + OFFER_INFO[offer].name + " — " + formulaLabel(entry.formulas));
        dec.disabled = checkoutBusy || entry.quantity <= 1;
        dec.addEventListener("click", function () { changeQuantity(entry.id, -1); });
        var amount = document.createElement("strong");
        amount.textContent = String(entry.quantity);
        var inc = document.createElement("button");
        inc.type = "button";
        inc.textContent = "+";
        inc.setAttribute("aria-label", "Add " + OFFER_INFO[offer].name + " — " + formulaLabel(entry.formulas));
        inc.disabled = checkoutBusy || quantityFor(offer) >= 3;
        inc.addEventListener("click", function () { changeQuantity(entry.id, 1); });
        controls.append(dec, amount, inc);

        var remove = document.createElement("button");
        remove.type = "button";
        remove.className = "bf-bag__remove";
        remove.textContent = "Remove";
        remove.setAttribute("aria-label", "Remove " + OFFER_INFO[offer].name + " — " + formulaLabel(entry.formulas));
        remove.disabled = checkoutBusy;
        remove.addEventListener("click", function () { removeEntry(entry.id); });
        row.append(details, controls, remove);
        items.appendChild(row);
      });
    }

    checkout.disabled = !quantity || phase !== "active" || checkoutBusy;
    checkout.innerHTML = checkoutBusy ? "Opening secure checkout…" : 'Checkout <span aria-hidden="true">→</span>';
    var estimate = estimatedTotals();
    document.getElementById("bfBagTotal").textContent = quantity ?
      "Estimated total " + money(estimate.total) + " · Shipping " +
      (estimate.shipping ? money(estimate.shipping) : "FREE") + " · Subtotal " + money(estimate.subtotal) :
      "Estimated total — · Shipping —";
    document.dispatchEvent(new CustomEvent("doco:bf-cart"));
    if (badgeQuantity !== quantity) {
      var badge = document.getElementById("cartCount");
      if (badge) {
        badge.classList.remove("bf-badge-pop");
        void badge.offsetWidth;
        badge.classList.add("bf-badge-pop");
      }
      badgeQuantity = quantity;
    }
  }

  function changeQuantity(entryId, delta) {
    var entry = bag.find(function (item) { return item.id === entryId; });
    if (!entry) return;
    var next = entry.quantity + delta;
    if (next < 1) {
      removeEntry(entryId);
      return;
    }
    if (next > 3 || quantityFor(entry.offer) + delta > 3) return;
    entry.quantity = next;
    invalidateRetryKey();
    renderAll();
  }

  function removeEntry(entryId) {
    var next = bag.filter(function (entry) { return entry.id !== entryId; });
    if (next.length === bag.length) return;
    bag = next;
    invalidateRetryKey();
    renderAll();
  }

  function renderAll() {
    document.querySelectorAll(".bf-picker").forEach(renderPicker);
    renderBag();
  }

  function addOffer(offer) {
    var picker = document.querySelector('[data-picker="' + offer + '"]');
    if (!picker || !OFFER_INFO[offer]) return;
    var counts = readCounts(picker);
    if (phase !== "active" || sum(counts) !== OFFER_INFO[offer].limit || quantityFor(offer) >= 3) return;
    var existing = bag.find(function (entry) {
      return entry.offer === offer && sameConfiguration(entry.formulas, counts);
    });
    if (existing) existing.quantity += 1;
    else bag.push({ id: nextEntryId++, offer: offer, quantity: 1, formulas: counts });
    if (window.docoKlaviyo) {
      var trackedItems = klaviyoItems();
      var addedItem = Object.assign({}, trackedItems.find(function (item) {
        return item.SKU === "bf26-" + offer && sameConfiguration(item.Formulas, counts);
      }), { Quantity: 1, RowTotal: OFFER_INFO[offer].cents / 100 });
      window.docoKlaviyo.added(addedItem, trackedItems);
    }
    track("AddToCart", {
      content_ids: FORMULAS.filter(function (key) { return counts[key] > 0; }).concat(offer === "mix5" ? ["sample"] : []),
      content_type: "product",
      content_name: OFFER_INFO[offer].name,
      value: OFFER_INFO[offer].cents / 100,
      currency: "USD"
    });
    invalidateRetryKey();
    picker.querySelectorAll("output").forEach(function (output) { output.textContent = "0"; });
    renderAll();
    var message = document.getElementById("checkoutMessage");
    message.classList.remove("is-error");
    message.textContent = OFFER_INFO[offer].name + " added to your bag.";
    var toast = document.getElementById("bfAddToast");
    var title = { mix5: "Mix & Match 5", buy2get1: "Buy 2 Get 1 Free", single20: "20% Off One Box" };
    toast.textContent = "Added: " + title[offer] + " – " + money(OFFER_INFO[offer].cents);
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, 4000);
    document.dispatchEvent(new CustomEvent("doco:bf-bag-open", { detail: { checkout: true } }));
  }

  function targetEpoch(state) {
    if (!state) return NaN;
    var target = state.active ? state.endsAt : state.startsAt;
    return target ? new Date(target).getTime() : NaN;
  }

  function updateClock(state, now) {
    var label = document.querySelector(".bf-countdown__label");
    var clock = document.getElementById("bfClock");
    var readable = document.getElementById("bfClockReadable");
    if (!state || !label || !clock) return;
    label.textContent = state.active ? "Ends in…" : "Goes live in…";
    document.querySelector(".bf-countdown__note").textContent = state.active
      ? "Sale ends Mon, Nov 30 at 11:59 PM ET"
      : state.phase === "reveal"
        ? "Deals unlock Wed, Nov 25 at 12:00 AM ET"
        : "Deals revealed Tuesday, Nov 24";
    var timestamp = targetEpoch(state);
    if (typeof window.docoBF26.formatCountdown === "function" && Number.isFinite(timestamp)) {
      clock.textContent = window.docoBF26.formatCountdown(timestamp);
    } else {
      var seconds = Math.max(0, Math.floor((timestamp - now) / 1000));
      var days = Math.floor(seconds / 86400);
      var hours = Math.floor((seconds % 86400) / 3600);
      var minutes = Math.floor((seconds % 3600) / 60);
      var secs = seconds % 60;
      clock.textContent = [days, hours, minutes, secs].map(function (x) { return String(x).padStart(2, "0"); }).join(":");
    }
    if (readable && Number.isFinite(timestamp)) {
      // Keep exactly the same server-anchored ticks as the original clock.
      var units = clock.textContent.split(":");
      var targetDate = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York",
        weekday: "short",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true
      }).formatToParts(new Date(state.active ? timestamp - 60000 : timestamp));
      var part = function (type) {
        var item = targetDate.find(function (value) { return value.type === type; });
        return item ? item.value : "";
      };
      readable.textContent = (state.active ? "Ends in " : "Starts in ") +
        units[0] + "d " + units[1] + "h " + units[2] + "m " + units[3] + "s · " +
        part("weekday") + ", " + part("month") + " " + part("day") + ", " +
        part("hour") + ":" + part("minute") + " " + part("dayPeriod") + " ET";
    }
  }

  function renderState(state, now) {
    if (!state) return;
    promoState = state;
    phase = state.active ? "active" : state.phase;
    var countdown = document.getElementById("bfCountdownWrap");
    var deals = document.getElementById("bfOffers");
    var pre = document.getElementById("bfPreMessage");
    var ended = document.getElementById("bfEnded");
    var reveal = document.getElementById("bfRevealNote");
    var heroState = document.getElementById("promoState");
    var heroCta = document.getElementById("promoCheckout");
    var heroText = heroState && heroState.querySelector(".bf-state__text");
    document.querySelector('.bf-hero').hidden = phase === "after";
    countdown.hidden = phase === "after";
    deals.hidden = phase === "pre" || phase === "after" || phase === "loading";
    pre.hidden = phase !== "pre";
    ended.hidden = phase !== "after";
    reveal.hidden = phase !== "reveal";
    if (heroState) {
      heroState.hidden = phase === "after";
      heroState.dataset.phase = phase;
    }
    if (heroCta) {
      heroCta.hidden = phase === "after";
      heroCta.disabled = false;
    }
    if (heroText) {
      heroText.textContent = phase === "active" ? "Live now · choose your lineup" :
        phase === "reveal" ? "Deals revealed Tuesday · unlocks Wednesday" :
          phase === "after" ? "Black Friday has ended" : "Black Friday deals arrive soon";
    }
    document.querySelectorAll(".bf-formula button").forEach(function (button) {
      button.disabled = phase === "pre" || phase === "after" || phase === "loading";
    });
    document.querySelectorAll(".bf-add-offer").forEach(function (button) {
      if (phase === "reveal") button.textContent = "Unlocks Wed 12:00 AM ET";
    });
    preservePreviewLinks(state);
    updateClock(state, now || (window.docoBF26 && window.docoBF26.now ? window.docoBF26.now() : Date.now()));
    renderAll();
  }

  function showAvailabilityError(api) {
    var state = document.getElementById("promoState");
    state.dataset.phase = "error";
    state.hidden = false;
    state.querySelector(".bf-state__text").textContent = "Offer availability couldn't be confirmed";
    if (!api || typeof api.refresh !== "function") return;
    var retry = document.getElementById("bfRetryAvailability");
    if (!retry) {
      retry = document.createElement("button");
      retry.id = "bfRetryAvailability";
      retry.type = "button";
      retry.className = "bf-retry";
      retry.textContent = "Try again";
      state.insertAdjacentElement("afterend", retry);
      retry.addEventListener("click", function () {
        retry.disabled = true;
        retry.textContent = "Checking…";
        api.refresh().finally(function () {
          retry.disabled = false;
          retry.textContent = "Try again";
        }).catch(function () {});
      });
    }
  }

  function createKey() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) {
      var r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 3 | 8)).toString(16);
    });
  }

  function checkoutPayload() {
    return {
      offers: bag.map(function (entry) {
        return {
          offer: entry.offer,
          quantity: entry.quantity,
          formulas: Object.assign({}, entry.formulas)
        };
      }),
      preview: promoState && promoState.preview ? promoState.preview : undefined,
      attribution: attribution(),
      klaviyo: window.docoKlaviyo && typeof window.docoKlaviyo.context === "function" ? window.docoKlaviyo.context() : undefined,
      meta: typeof window.docoMetaContext === "function" ? window.docoMetaContext() : undefined
    };
  }

  function selectedProducts() {
    var chosen = {};
    var boxes = 0;
    bag.forEach(function (entry) {
      var unitCount = sum(entry.formulas);
      boxes += unitCount * entry.quantity;
      FORMULAS.forEach(function (key) {
        if (entry.formulas[key]) chosen[key] = true;
      });
      if (entry.offer === "mix5") {
        chosen.sample = true;
        boxes += entry.quantity;
      }
    });
    return { boxes: boxes, ids: Object.keys(chosen) };
  }

  async function startCheckout() {
    if (phase !== "active" || checkoutBusy || !bag.length) return;
    checkoutBusy = true;
    if (!retryKey) retryKey = createKey();
    var message = document.getElementById("checkoutMessage");
    message.classList.remove("is-error");
    message.textContent = "";
    renderAll();
    try {
      var response = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": retryKey },
        body: JSON.stringify(checkoutPayload()),
        credentials: "include"
      });
      var result = await response.json();
      if (!response.ok) throw new Error(result && result.error ? result.error : "Checkout could not be started. Please try again.");
      if (!result || typeof result.url !== "string" || !/^https:\/\/checkout\.stripe\.com\//.test(result.url) || !Number.isFinite(Number(result.total))) {
        throw new Error("We couldn't verify the secure checkout link. Please try again.");
      }
      var products = selectedProducts();
      track("InitiateCheckout", {
        value: Number(result.total),
        currency: "USD",
        content_ids: products.ids,
        content_type: "product",
        num_items: products.boxes
      });
      window.location.assign(result.url);
    } catch (error) {
      checkoutBusy = false;
      renderAll();
      message.textContent = error && error.message ? error.message : "Checkout couldn't be opened. Please try again.";
      message.classList.add("is-error");
    }
  }

  function init() {
    var highlightTimer;
    document.addEventListener("doco:bf-bag-open", function (event) {
      var target = document.getElementById("bfBag");
      target.classList.add("is-highlighted");
      target.tabIndex = -1;
      target.focus({ preventScroll: true });
      var destination = event.detail && event.detail.checkout ? document.querySelector(".bf-bag__checkout") : target;
      destination.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: event.detail && event.detail.checkout ? "center" : "start" });
      clearTimeout(highlightTimer);
      highlightTimer = setTimeout(function () { target.classList.remove("is-highlighted"); }, 2000);
    });
    document.querySelectorAll(".bf-picker").forEach(function (picker) {
      var counter = document.createElement("p");
      counter.className = "bf-pick-count";
      counter.setAttribute("aria-live", "polite");
      picker.querySelector("p").after(counter);
      picker.addEventListener("click", function (event) {
        var button = event.target.closest("button[data-step]");
        if (!button || !canSelect()) return;
        var row = button.closest(".bf-formula");
        var output = row.querySelector("output");
        var counts = readCounts(picker);
        var next = Number(output.textContent) + Number(button.dataset.step);
        var required = Number(picker.dataset.total);
        if (next < 0 || next > required || (Number(button.dataset.step) > 0 && sum(counts) >= required)) return;
        output.textContent = String(next);
        renderPicker(picker);
      });
    });
    document.querySelectorAll("[data-add-offer]").forEach(function (button) {
      var wrap = document.createElement("div");
      wrap.className = "bf-add-wrap";
      button.before(wrap);
      wrap.appendChild(button);
      var help = document.createElement("p");
      help.className = "bf-pick-help";
      help.id = "bf-pick-help-" + button.dataset.addOffer;
      help.setAttribute("aria-live", "polite");
      button.setAttribute("aria-describedby", help.id);
      wrap.setAttribute("aria-describedby", help.id);
      wrap.appendChild(help);
      function explain() {
        var info = OFFER_INFO[button.dataset.addOffer];
        if (button.disabled && phase === "active" && !checkoutBusy && quantityFor(button.dataset.addOffer) < 3) {
          help.textContent = "Choose exactly " + info.limit + (info.limit === 1 ? " box" : " boxes") + " to continue";
        }
      }
      wrap.addEventListener("click", explain);
      wrap.addEventListener("keydown", function (event) {
        if (event.target === wrap && (event.key === "Enter" || event.key === " ")) { event.preventDefault(); explain(); }
      });
      button.addEventListener("click", function () { addOffer(button.dataset.addOffer); });
    });
    var toast = document.createElement("div");
    toast.id = "bfAddToast";
    toast.className = "bf-add-toast";
    toast.setAttribute("role", "status");
    toast.hidden = true;
    document.body.appendChild(toast);
    document.getElementById("bfCheckout").addEventListener("click", startCheckout);
    var heroCta = document.getElementById("promoCheckout");
    heroCta.addEventListener("click", function () {
      if (heroCta.disabled) return;
      var target = document.getElementById("bfOffers");
      var countdown = document.getElementById("bfCountdownWrap");
      (target.hidden ? countdown : target).scrollIntoView({ behavior: "smooth", block: "start" });
    });
    track("ViewContent", {
      value: 79.99, currency: "USD", content_name: "DOCO Black Friday 2026 offers",
      content_ids: ["bf26"], content_type: "product"
    });
    renderAll();

    var api = window.docoBF26;
    if (!api) {
      showAvailabilityError(null);
      return;
    }
    api.ready.then(function (state) { renderState(state, api.now()); }).catch(function () { showAvailabilityError(api); });
    window.addEventListener("doco:bf26", function (event) { renderState(event.detail, api.now()); });
    window.addEventListener("doco:bf26-tick", function (event) {
      if (event.detail) updateClock(event.detail.state, event.detail.now);
    });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
}());
