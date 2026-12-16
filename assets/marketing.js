/* Ad pixels + dynamic SEO (shared platform file, synced to all stores).
   Shopify-style marketing connections: the owner pastes pixel/tag IDs in
   Admin -> Settings -> Marketing; nothing loads while an ID is empty.
   Standard events: PageView, ViewContent, InitiateCheckout, Purchase,
   Lead (message form) / Contact (WhatsApp click). Every call is wrapped
   so a blocked or broken pixel can never break ordering. */
(function () {
  "use strict";
  var G = typeof window !== "undefined" ? window : globalThis;

  /* Canonical ID formats — mirrored in store.js / api.mjs / admin.js. */
  var ID_RULES = {
    metaPixelId: { re: /^\d{10,20}$/, label: "Meta Pixel ID (10–20 digits)" },
    tiktokPixelId: { re: /^[A-Za-z0-9]{10,30}$/, label: "TikTok Pixel ID (letters/digits)" },
    snapchatPixelId: { re: /^[A-Za-z0-9-]{10,40}$/, label: "Snapchat Pixel ID" },
    ga4Id: { re: /^G-[A-Z0-9]{6,20}$/, label: "Google Analytics 4 ID (G-XXXXXXXXXX)" },
    googleAdsId: { re: /^AW-\d{6,15}(\/[A-Za-z0-9_-]+)?$/,
      label: "Google Ads conversion ID (AW-123456789, optionally /label)" },
    siteUrl: { re: /^https?:\/\/[^\s/]+(\/[^\s]*)?$/, label: "Site URL (https://yourstore.com)" },
  };
  function validateMarketing(m) {
    m = m || {};
    for (var k in ID_RULES) {
      var v = String(m[k] || "").trim();
      if (v && !ID_RULES[k].re.test(v))
        return { ok: false, field: k, message: "Invalid " + ID_RULES[k].label + "." };
    }
    return { ok: true };
  }
  function cleanMarketing(m) {
    m = m || {}; var out = {};
    for (var k in ID_RULES) out[k] = String(m[k] || "").trim();
    return out;
  }
  function anyPixel(m) {
    return !!(m && (m.metaPixelId || m.tiktokPixelId || m.snapchatPixelId ||
                    m.ga4Id || m.googleAdsId));
  }

  /* Standard event -> per-platform call. Pure mapping (unit-tested with
     stubbed fbq/ttq/snaptr/gtag). params: {value, currency, contentId,
     contentName, orderId, numItems}. */
  function dispatch(m, event, params, env) {
    params = params || {}; env = env || G;
    var value = Number(params.value) || 0;
    var currency = params.currency || "";
    var cid = params.contentId ? String(params.contentId) : "";
    var cname = params.contentName || "";
    var fired = [];
    function safe(name, fn) { try { fn(); fired.push(name); } catch (e) {} }
    if (m.metaPixelId && typeof env.fbq === "function") safe("meta", function () {
      var p = {};
      if (cid) { p.content_ids = [cid]; p.content_type = "product"; }
      if (cname) p.content_name = cname;
      if (value) p.value = value;
      if (currency) p.currency = currency;
      if (params.numItems) p.num_items = params.numItems;
      env.fbq("track", event, p);
    });
    if (m.tiktokPixelId && env.ttq) safe("tiktok", function () {
      if (event === "PageView") { if (env.ttq.page) env.ttq.page(); return; }
      var p = {};
      if (cid) p.content_id = cid;
      if (cname) p.content_name = cname;
      if (cid) p.content_type = "product";
      if (value) p.value = value;
      if (currency) p.currency = currency;
      if (params.numItems) p.quantity = params.numItems;
      env.ttq.track(event, p);
    });
    if (m.snapchatPixelId && typeof env.snaptr === "function") safe("snapchat", function () {
      var names = { PageView: "PAGE_VIEW", ViewContent: "VIEW_CONTENT",
        InitiateCheckout: "START_CHECKOUT", Purchase: "PURCHASE",
        Lead: "LEAD", Contact: "LEAD" };
      var p = {};
      if (cid) p.item_ids = [cid];
      if (value) p.price = value;
      if (currency) p.currency = currency;
      if (params.orderId) p.transaction_id = String(params.orderId);
      env.snaptr("track", names[event] || event, p);
    });
    if ((m.ga4Id || m.googleAdsId) && typeof env.gtag === "function") safe("google", function () {
      var names = { PageView: "page_view", ViewContent: "view_item",
        InitiateCheckout: "begin_checkout", Purchase: "purchase",
        Lead: "generate_lead", Contact: "contact" };
      var p = {};
      if (value) p.value = value;
      if (currency) p.currency = currency;
      if (params.orderId) p.transaction_id = String(params.orderId);
      if (cid) p.items = [{ item_id: cid, item_name: cname || cid,
        price: value || undefined, quantity: params.numItems || 1 }];
      if (m.ga4Id) env.gtag("event", names[event] || event, p);
      if (m.googleAdsId && (event === "Purchase" || event === "Lead"))
        env.gtag("event", "conversion",
          { send_to: m.googleAdsId, value: value, currency: currency,
            transaction_id: params.orderId ? String(params.orderId) : undefined });
    });
    return fired;
  }

  var state = { marketing: null, ready: false, queue: [], currency: "" };
  function track(event, params) {
    try {
      if (!state.ready) { state.queue.push([event, params || {}]); return; }
      if (!anyPixel(state.marketing)) return;
      var p = Object.assign({}, params || {});
      if (!p.currency) p.currency = state.currency;
      dispatch(state.marketing, event, p, G);
    } catch (e) { /* pixels must never break the store */ }
  }

  function loadScript(src) {
    try {
      var s = document.createElement("script");
      s.async = true; s.src = src;
      document.head.appendChild(s);
    } catch (e) {}
  }
  function initPixels(m) {
    try {
      if (m.metaPixelId && !G.fbq) {
        G.fbq = function () { G.fbq.callMethod
          ? G.fbq.callMethod.apply(G.fbq, arguments)
          : G.fbq.queue.push(arguments); };
        G.fbq.queue = []; G.fbq.loaded = true; G.fbq.version = "2.0";
        G._fbq = G.fbq;
        loadScript("https://connect.facebook.net/en_US/fbevents.js");
        G.fbq("init", m.metaPixelId);
      }
      if (m.tiktokPixelId && !G.ttq) {
        G.TiktokAnalyticsObject = "ttq";
        var ttq = G.ttq = G.ttq || [];
        ttq.methods = ["page", "track", "identify", "instances", "debug", "on",
          "off", "once", "ready", "alias", "group", "enableCookie",
          "disableCookie", "holdConsent", "revokeConsent", "grantConsent"];
        ttq.setAndDefer = function (t, e) {
          t[e] = function () { t.push([e].concat([].slice.call(arguments, 0))); }; };
        for (var i = 0; i < ttq.methods.length; i++) ttq.setAndDefer(ttq, ttq.methods[i]);
        ttq.load = function (id) {
          ttq._i = ttq._i || {}; ttq._i[id] = []; ttq._i[id]._u =
            "https://analytics.tiktok.com/i18n/pixel/events.js";
          loadScript("https://analytics.tiktok.com/i18n/pixel/events.js?sdkid=" +
            encodeURIComponent(id) + "&lib=ttq");
        };
        ttq.load(m.tiktokPixelId);
      }
      if (m.snapchatPixelId && !G.snaptr) {
        G.snaptr = function () { G.snaptr.handleRequest
          ? G.snaptr.handleRequest.apply(G.snaptr, arguments)
          : G.snaptr.queue.push(arguments); };
        G.snaptr.queue = [];
        loadScript("https://sc-static.net/scevent.min.js");
        G.snaptr("init", m.snapchatPixelId, {});
      }
      if ((m.ga4Id || m.googleAdsId) && !G.gtag) {
        G.dataLayer = G.dataLayer || [];
        G.gtag = function () { G.dataLayer.push(arguments); };
        loadScript("https://www.googletagmanager.com/gtag/js?id=" +
          encodeURIComponent(m.ga4Id || m.googleAdsId.split("/")[0]));
        G.gtag("js", new Date());
        if (m.ga4Id) G.gtag("config", m.ga4Id, { send_page_view: false });
        if (m.googleAdsId) G.gtag("config", m.googleAdsId.split("/")[0]);
      }
    } catch (e) { /* a blocked pixel script must not break checkout */ }
  }

  function productParams(p, qty) {
    if (!p) return {};
    return { contentId: p.code || p.id, contentName: p.name,
             value: Number(p.price) || 0, numItems: qty || 1 };
  }

  function dynamicSeo(products, settings) {
    try {
      if (!/(^|\/)product\.html$/.test(location.pathname)) return;
      var id = new URLSearchParams(location.search).get("id");
      var p = (products || []).find(function (x) { return x.id === id; });
      if (!p) return;
      var cfg = G.STORE_CONFIG || {};
      var base = (settings && settings.marketing && settings.marketing.siteUrl) || "";
      var url = base ? base.replace(/\/$/, "") + "/product.html?id=" + encodeURIComponent(p.id)
                     : location.href.split("#")[0];
      var img = /^https?:/.test(p.image || "") ? p.image
        : (base ? base.replace(/\/$/, "") + "/" + p.image : p.image);
      document.title = p.name + " — " + (cfg.brand || "");
      var setMeta = function (sel, attr, val) {
        var el = document.querySelector(sel);
        if (!el) { el = document.createElement("meta");
          el.setAttribute(attr === "property" ? "property" : "name",
            sel.match(/"([^"]+)"/)[1]); document.head.appendChild(el); }
        el.setAttribute("content", val);
      };
      setMeta('meta[property="og:title"]', "property", p.name + " — " + (cfg.brand || ""));
      setMeta('meta[property="og:description"]', "property",
        (p.description || p.name) + " " + p.price + " " + (cfg.currency || ""));
      setMeta('meta[property="og:image"]', "property", img);
      setMeta('meta[property="og:url"]', "property", url);
      setMeta('meta[property="og:type"]', "property", "product");
      var ld = { "@context": "https://schema.org", "@type": "Product",
        name: p.name, alternateName: p.nameAr || undefined, sku: p.code || p.id,
        image: img, description: p.description || p.name, url: url,
        brand: { "@type": "Brand", name: cfg.brand || "" },
        offers: { "@type": "Offer", priceCurrency: cfg.currency || "",
          price: Number(p.price) || 0, url: url,
          availability: Number(p.stock) > 0 ? "https://schema.org/InStock"
                                            : "https://schema.org/OutOfStock" } };
      var s = document.createElement("script");
      s.type = "application/ld+json"; s.id = "product-jsonld";
      s.textContent = JSON.stringify(ld);
      document.head.appendChild(s);
    } catch (e) {}
  }

  var checkoutFiredAt = 0;
  function init() {
    if (typeof document === "undefined") return;
    if (/(^|\/)admin\.html$/.test(location.pathname)) { state.ready = true; return; }
    var cfg = G.STORE_CONFIG || {};
    state.currency = cfg.currency || "";
    try { /* hreflang targets: ?lang=ar opens the Arabic version */
      var lp = new URLSearchParams(location.search).get("lang");
      if ((lp === "ar" || lp === "en") && typeof LANG !== "undefined" && LANG !== lp) {
        LANG = lp; if (typeof applyLang === "function") applyLang();
      }
    } catch (e) {}
    var start = function (settings, products) {
      state.marketing = cleanMarketing(settings && settings.marketing);
      state.ready = true;
      dynamicSeo(products || cfg.products || [], settings || {});
      if (anyPixel(state.marketing)) {
        initPixels(state.marketing);
        track("PageView", {});
        if (/(^|\/)product\.html$/.test(location.pathname)) {
          var id = new URLSearchParams(location.search).get("id");
          var p = (products || cfg.products || []).find(function (x) { return x.id === id; });
          if (p) track("ViewContent", productParams(p));
        }
      }
      var q = state.queue; state.queue = [];
      q.forEach(function (it) { track(it[0], it[1]); });
    };
    if (G.Store && G.Store.getStore) {
      G.Store.getStore().then(function (d) { start(d.settings, d.products); })
        .catch(function () { start((cfg.settings || {}), cfg.products); });
    } else start(cfg.settings || {}, cfg.products);
    document.addEventListener("click", function (ev) {
      try {
        var el = ev.target && ev.target.closest
          ? ev.target.closest("a,button,[data-open]") : null;
        if (!el) return;
        var href = el.getAttribute && el.getAttribute("href") || "";
        if (/wa\.me\//.test(href)) { track("Contact", {}); return; }
        var text = String(el.textContent || "").trim();
        var isOrder = (el.classList && el.classList.contains("order-btn")) ||
          /^(order now|اطلب الآن)/i.test(text);
        if (isOrder && Date.now() - checkoutFiredAt > 2000) {
          checkoutFiredAt = Date.now();
          var pid = el.dataset ? (el.dataset.open || "") : "";
          var m = (el.getAttribute && el.getAttribute("onclick") || "")
            .match(/openProduct\('([^']+)'\)/);
          if (!pid && m) pid = m[1];
          var p = (cfg.products || []).find(function (x) { return x.id === pid; });
          track("InitiateCheckout", p ? productParams(p) : {});
        }
      } catch (e) {}
    }, true);
  }

  /* Wrap order/message placement so Purchase/Lead fire on success only. */
  function wrapStore() {
    try {
      if (!G.Store || G.Store.__marketingWrapped) return;
      G.Store.__marketingWrapped = true;
      var place = G.Store.placeOrder.bind(G.Store);
      G.Store.placeOrder = function (order) {
        return place(order).then(function (r) {
          try {
            var o = (r && r.order) || {};
            track("Purchase", { value: Number(o.total) || 0,
              currency: o.currency || state.currency, orderId: o.id,
              contentId: o.productCode || o.productId,
              contentName: o.productName, numItems: o.qty || 1 });
          } catch (e) {}
          return r;
        });
      };
      var send = G.Store.sendMessage.bind(G.Store);
      G.Store.sendMessage = function (msg) {
        return send(msg).then(function (r) { track("Lead", {}); return r; });
      };
    } catch (e) {}
  }

  G.Marketing = { track: track, validateMarketing: validateMarketing,
    cleanMarketing: cleanMarketing, dispatch: dispatch, anyPixel: anyPixel,
    _state: state };
  if (typeof document !== "undefined") {
    wrapStore();
    if (document.readyState === "loading")
      document.addEventListener("DOMContentLoaded", init);
    else init();
  }
})();
