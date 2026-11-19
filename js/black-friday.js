(function () {
  "use strict";

  var BF_VALUE = 79.99;
  var BF_CONTENT = {
    value: BF_VALUE,
    currency: "USD",
    content_name: "Variety Pack BF26",
    content_ids: ["stack"],
    content_type: "product"
  };
  var pageUrl = new URL(window.location.href);
  var isPreview = pageUrl.searchParams.get("preview") === "bf26";
  var checkoutButtons = [];
  var phase = "loading";
  var checkoutBusy = false;
  var initiationTracked = false;

  function track(event, payload) {
    if (typeof window.docoMeta === "function") window.docoMeta(event, payload);
  }

  function appendPreview(href) {
    if (!isPreview) return href;
    var destination = new URL(href, window.location.origin);
    destination.searchParams.set("preview", "bf26");
    return destination.pathname + destination.search + destination.hash;
  }

  function setupPreviewLinks() {
    document.querySelectorAll("[data-preserve-preview]").forEach(function (link) {
      link.href = appendPreview(link.getAttribute("href"));
    });
  }

  function setMessages(message, isError) {
    document.querySelectorAll("#checkoutMessage, [data-checkout-message]").forEach(function (node) {
      node.textContent = message || "";
      node.classList.toggle("is-error", Boolean(isError));
    });
  }

  function setButtonState(button, state, label) {
    if (state === "after") {
      button.hidden = true;
      return;
    }
    button.hidden = false;
    button.disabled = state !== "active" || checkoutBusy;
    button.classList.toggle("is-working", checkoutBusy);
    var text = button.querySelector(".bf-buy__label");
    if (text) text.textContent = checkoutBusy ? "Opening secure checkout" : (label || "Get the Variety Pack");
    button.setAttribute("aria-busy", checkoutBusy ? "true" : "false");
  }

  function renderPhase(promo) {
    phase = promo.active ? "active" : promo.phase;
    var state = document.getElementById("promoState");
    var stateText = state && state.querySelector(".bf-state__text");
    var bottomLink = document.querySelector("[data-after-link]");
    if (state) {
      state.dataset.phase = promo.phase;
      state.hidden = false;
    }
    if (bottomLink) bottomLink.hidden = promo.phase !== "after";
    if (promo.active === true) {
      if (stateText) stateText.textContent = promo.preview ? "Preview · Live Nov 25–30" : "Offer is live · Ends Monday, Nov 30";
      checkoutButtons.forEach(function (button) { setButtonState(button, "active"); });
      setMessages("", false);
      if (bottomLink) bottomLink.hidden = true;
    } else if (promo.phase === "before") {
      if (stateText) stateText.textContent = "Black Friday starts Nov 25";
      checkoutButtons.forEach(function (button) { setButtonState(button, "before"); });
      setMessages("", false);
    } else if (promo.phase === "after") {
      if (stateText) stateText.textContent = "Black Friday has ended";
      checkoutButtons.forEach(function (button) { setButtonState(button, "after"); });
      setMessages("", false);
    } else {
      setErrorState("The offer is not available right now. Please try again shortly.");
    }
  }

  function setErrorState(message) {
    phase = "error";
    var state = document.getElementById("promoState");
    if (state) {
      state.dataset.phase = "error";
      state.hidden = false;
      var text = state.querySelector(".bf-state__text");
      if (text) text.textContent = "Offer availability couldn't be confirmed";
    }
    checkoutButtons.forEach(function (button) { setButtonState(button, "error"); });
    setMessages(message, true);
  }

  function getAttribution() {
    var attribution = {};
    try {
      var saved = JSON.parse(window.sessionStorage.getItem("doco_attribution") || "{}");
      if (saved && typeof saved === "object" && !Array.isArray(saved)) {
        Object.keys(saved).forEach(function (key) {
          if (/^utm_[a-z0-9_]+$/i.test(key)) attribution[key] = saved[key];
        });
      }
    } catch (_) {}
    pageUrl.searchParams.forEach(function (value, key) {
      if (/^utm_[a-z0-9_]+$/i.test(key)) attribution[key] = value;
    });
    return attribution;
  }

  function createIdempotencyKey() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
    var bytes = new Uint8Array(16);
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      window.crypto.getRandomValues(bytes);
    } else {
      for (var i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    }
    bytes[6] = (bytes[6] & 15) | 64;
    bytes[8] = (bytes[8] & 63) | 128;
    var hex = Array.prototype.map.call(bytes, function (byte) { return byte.toString(16).padStart(2, "0"); }).join("");
    return hex.slice(0, 8) + "-" + hex.slice(8, 12) + "-" + hex.slice(12, 16) + "-" + hex.slice(16, 20) + "-" + hex.slice(20);
  }

  async function startCheckout() {
    if (phase !== "active" || checkoutBusy) return;
    checkoutBusy = true;
    checkoutButtons.forEach(function (button) { setButtonState(button, "active"); });
    setMessages("", false);
    if (!initiationTracked) {
      initiationTracked = true;
      track("InitiateCheckout", Object.assign({}, BF_CONTENT, { num_items: 1 }));
    }
    var payload = {
      items: [{ sku: "stack", mode: "once", qty: 1 }],
      attribution: getAttribution()
    };
    if (isPreview) payload.preview = "bf26";
    try {
      var response = await fetch("/api/create-checkout-session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": createIdempotencyKey()
        },
        body: JSON.stringify(payload),
        credentials: "include"
      });
      if (!response.ok) throw new Error("Checkout could not be started. Please try again.");
      var result = await response.json();
      if (!result || typeof result.url !== "string" || !result.url.startsWith("https://checkout.stripe.com/")) {
        throw new Error("We couldn't verify the secure checkout link. Please try again.");
      }
      window.location.assign(result.url);
    } catch (error) {
      checkoutBusy = false;
      checkoutButtons.forEach(function (button) { setButtonState(button, phase); });
      setMessages(error && error.message ? error.message : "Checkout couldn't be opened. Please try again.", true);
    }
  }

  async function loadPromoState() {
    var endpoint = "/api/promo/bf26" + (isPreview ? "?preview=bf26" : "");
    try {
      var response = await fetch(endpoint, { method: "GET", credentials: "include", headers: { "Accept": "application/json" } });
      if (!response.ok) throw new Error("Offer availability could not be checked.");
      var promo = await response.json();
      if (!promo || !["before", "active", "after"].includes(promo.phase)) throw new Error("Offer status was unavailable.");
      renderPhase(promo);
    } catch (_) {
      setErrorState("We couldn't check the offer status. Refresh the page to try again.");
    }
  }

  function init() {
    checkoutButtons = Array.prototype.slice.call(document.querySelectorAll("#promoCheckout, [data-checkout-trigger]"));
    setupPreviewLinks();
    track("ViewContent", BF_CONTENT);
    checkoutButtons.forEach(function (button) {
      button.addEventListener("click", startCheckout);
    });
    loadPromoState();
    window.setInterval(loadPromoState, 60000);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
}());
