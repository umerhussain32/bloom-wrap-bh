/* Shared data layer: Netlify Functions when live, localStorage local mode otherwise.
   Accounts/roles/audit mirror netlify/functions/api.mjs exactly in local mode:
   one owner, invited colleagues, customer accounts,
   append-only audit log. Local passwords: WebCrypto SHA-256 + per-user salt
   (same record shape as the server's scrypt records). */
const CFG = window.STORE_CONFIG;
const LS_KEY = "demo-store-" + CFG.slug;
const MAX_VIDEOS = 2, MAX_VIDEO_MB = 50;
let MODE = "demo"; // "live" | "demo"
let TOKEN = sessionStorage.getItem("admin-token-" + CFG.slug) || "";
let SESSION = null; // admin {id, role, email, name}
try { SESSION = JSON.parse(sessionStorage.getItem("admin-session-" + CFG.slug) || "null"); } catch (e) {}
let CUST_TOKEN = sessionStorage.getItem("customer-token-" + CFG.slug) || "";
let CUSTOMER = null; // {id, name, email, whatsapp, address}
try { CUSTOMER = JSON.parse(sessionStorage.getItem("customer-session-" + CFG.slug) || "null"); } catch (e) {}

/* Product images: images[] is the gallery (first = main photo, mirrored in
   image for cards/orders). The store hero video is never a product video. */
function productImages(p) {
  const list = [];
  for (const src of [...(Array.isArray(p && p.images) ? p.images : []),
                     p && p.image])
    if (src && !list.includes(src)) list.push(src);
  return list;
}
function normalizeProduct(p) {
  if (!p || typeof p !== "object") return p;
  const images = productImages(p);
  return { featured: false, ...p, images,
    image: images[0] || p.image || "",
    videos: (p.videos || []).filter(v => v && v.url &&
      !/(^|\/)hero\.mp4($|\?)/i.test(v.url)).slice(0, MAX_VIDEOS) };
}
const normalizeProducts = list => (list || []).map(normalizeProduct);
/* Categories travel as {id,name,nameAr,sort} objects — always render the
   name (Arabic name in Arabic mode), never the raw object. */
function categoryName(c) { return !c ? "" : typeof c === "string" ? c : (c.name || ""); }
function categoryLabel(c, lang) {
  if (!c) return "";
  if (typeof c === "string") return c;
  return (lang === "ar" && c.nameAr) ? c.nameAr : (c.name || "");
}
function categoryNames(list) {
  return [...new Set((list || []).map(categoryName).filter(Boolean))];
}

/* Expanded settings defaults — merged under saved settings, never wiping them. */
function defaultSettings(settings) {
  const s = settings || {};
  return {
    storeNameAr: CFG.brandAr || "", tagline: CFG.tagline || "",
    taglineAr: CFG.taglineAr || "", logo: "assets/logo.png",
    email: "", address: "", hours: "", deliveryZones: [], codEnabled: CFG.paymentMode !== "bank-transfer",
    seoTitle: "", seoDescription: "",
    ...s,
    deliveryZones: Array.isArray(s.deliveryZones) ? s.deliveryZones : [],
    socialLinks: { instagram: "", facebook: "", tiktok: "", ...(s.socialLinks || {}) },
    marketing: { metaPixelId: "", tiktokPixelId: "", snapchatPixelId: "",
      ga4Id: "", googleAdsId: "", siteUrl: "", ...(s.marketing || {}) },
  };
}
/* Marketing pixel/tag IDs (Admin -> Settings -> Marketing, owner-only).
   Canonical formats mirrored in assets/marketing.js + api.mjs + admin.js. */
const MARKETING_RULES = {
  metaPixelId: [/^\d{10,20}$/, "Meta Pixel ID (10-20 digits)"],
  tiktokPixelId: [/^[A-Za-z0-9]{10,30}$/, "TikTok Pixel ID (letters/digits)"],
  snapchatPixelId: [/^[A-Za-z0-9-]{10,40}$/, "Snapchat Pixel ID"],
  ga4Id: [/^G-[A-Z0-9]{6,20}$/, "Google Analytics 4 ID (G-XXXXXXXXXX)"],
  googleAdsId: [/^AW-\d{6,15}(\/[A-Za-z0-9_-]+)?$/,
    "Google Ads conversion ID (AW-123456789, optionally /label)"],
  siteUrl: [/^https?:\/\/[^\s/]+(\/[^\s]*)?$/, "Site URL (https://yourstore.com)"],
};
function validateMarketing(m) {
  m = m || {};
  for (const k in MARKETING_RULES) {
    const v = String(m[k] || "").trim();
    if (v && !MARKETING_RULES[k][0].test(v))
      return { ok: false, field: k, message: "Invalid " + MARKETING_RULES[k][1] + "." };
  }
  return { ok: true };
}
function seedDB() {
  const settings = defaultSettings(JSON.parse(JSON.stringify(CFG.settings)));
  const products = normalizeProducts(JSON.parse(JSON.stringify(CFG.products)));
  return {
    products,
    categories: normalizeCategories(null, products, CFG.categories),
    coupons: [],
    orders: [],
    demoOrdersSeeded: true,
    messages: [], teamNotes: [], settings,
    customers: [], team: [], invites: [], auditLog: [], feedback: [],
    analytics: emptyAnalytics(), analyticsSeeded: true, spins: [],
  };
}
function loadLocal() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const db = JSON.parse(raw);
      for (const k of ["customers", "team", "invites", "auditLog", "coupons", "feedback", "spins"])
        db[k] = db[k] || [];
      db.analytics = normalizeAnalytics(db.analytics);
      if (!db.analyticsSeeded || db.analytics.events.some(e => e.demo)) {
        db.analytics = rebuildAnalytics(db.analytics.events.filter(e => !e.demo));
        db.analyticsSeeded = true;
        saveLocal(db);
      }
      db.settings = defaultSettings(db.settings);
      db.products = normalizeProducts(db.products);
      db.categories = normalizeCategories(db.categories, db.products, CFG.categories);
      for (const o of db.orders || []) { // backfill timeline/items on old orders
        if (!Array.isArray(o.timeline) || !o.timeline.length)
          o.timeline = [{ status: "new", at: o.createdAt, by: "customer" },
            ...(o.status && o.status !== "new"
              ? [{ status: o.status, at: o.handledAt || o.createdAt,
                   by: o.handledBy || "" }] : [])];
        if (!Array.isArray(o.items) || !o.items.length)
          o.items = [{ productId: o.productId, productCode: o.productCode,
            productName: o.productName, productImage: o.productImage,
            price: o.price, qty: o.qty }];
        if (o.discount === undefined) o.discount = 0;
        if (o.couponCode === undefined) o.couponCode = null;
      }
      if (!db.demoOrdersSeeded ||
          (db.orders || []).some(o => String(o.id).startsWith("demo-order-"))) {
        db.orders = (db.orders || []).filter(o => !String(o.id).startsWith("demo-order-"));
        db.demoOrdersSeeded = true;
        saveLocal(db);
      }
      return db;
    }
  } catch (e) {}
  const db = seedDB(); saveLocal(db); return db;
}

/* ---- Accounts helpers (demo mirror of api.mjs) ---- */
const normEmail = e => String(e || "").trim().toLowerCase();
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normEmail(e));
const uid = p => p + "-" + Date.now().toString(36).toUpperCase() + Math.random().toString(36).slice(2, 5).toUpperCase();
async function sha256hex(s) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(String(s)));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
}
async function hashPasswordDemo(password) {
  const salt = [...crypto.getRandomValues(new Uint8Array(16))]
    .map(b => b.toString(16).padStart(2, "0")).join("");
  return { salt, hash: await sha256hex(salt + ":" + password), algo: "sha256" };
}
async function verifyPasswordDemo(password, rec) {
  return !!rec && (await sha256hex(rec.salt + ":" + password)) === rec.hash;
}
const stripSecrets = rec => { const { salt, hash, tokenHash, ...rest } = rec; return rest; };
const pubCustomer = c => ({ id: c.id, name: c.name, email: c.email,
                            whatsapp: c.whatsapp || "", address: c.address || "" });
function errStatus(message, status) { const e = new Error(message); e.status = status; return e; }
const ownerRecordOf = db => db.team.find(m => m.role === "owner") || null;
const transferredOwnerOf = db => { const o = ownerRecordOf(db); return o && o.viaTransfer ? o : null; };
/* Current demo admin actor, re-checked against the team list (removal bites at once). */
function demoActor(db) {
  if (!SESSION) return null;
  if (SESSION.id === "owner") {
    if (transferredOwnerOf(db)) return null;
    const o = ownerRecordOf(db);
    return { id: o ? o.id : "owner", role: "owner", email: o ? o.email : "owner", name: o ? o.name : "Owner" };
  }
  const rec = db.team.find(m => m.id === SESSION.id);
  if (!rec || rec.active === false) return null; // removed or deactivated
  return { id: rec.id, role: rec.role, email: rec.email, name: rec.name,
           jobTitle: rec.jobTitle || "Staff" };
}
function requireAdmin(db) {
  const actor = demoActor(db);
  if (!actor) throw errStatus("Session expired — log in again.", 401);
  return actor;
}
function requireOwner(db) {
  const actor = requireAdmin(db);
  if (actor.role !== "owner") throw errStatus("Only the store owner can do this.", 403);
  return actor;
}
/* Role-based tabs: owner sees all; each job sees only its own areas.
   Mirrored in admin.js (UI) and netlify/functions/api.mjs (server 403). */
const ROLE_TABS = {
  owner: ["dashboard","products","categories","orders","customers","coupons",
    "messages","feedback","reports","visitors","media","team","audit","settings","winners"],
  manager: ["dashboard","products","categories","orders","customers","coupons",
    "messages","feedback","reports","visitors","media","audit","winners"],
  support: ["messages","feedback","orders","customers"],
  orders: ["orders","customers","messages"],
  products: ["products","categories","media"],
  sales: ["dashboard","orders","customers","coupons","reports","visitors"],
  staff: ["orders","products","messages"],
};
const jobKeyOf = actor => !actor ? "staff"
  : actor.role === "owner" ? "owner"
  : (ROLE_TABS[String(actor.jobTitle || "Staff").trim().toLowerCase()]
     ? String(actor.jobTitle || "Staff").trim().toLowerCase() : "staff");
const tabsForActor = actor => ROLE_TABS[jobKeyOf(actor)] || ROLE_TABS.staff;
const canTab = (actor, tab) => tabsForActor(actor).includes(tab);
function requireJob(db, jobs) {
  const actor = requireAdmin(db);
  if (actor.role !== "owner" && !jobs.includes(jobKeyOf(actor)))
    throw errStatus("Your role (" + (actor.jobTitle || "Staff") +
      ") does not include this action — ask the store owner.", 403);
  return actor;
}
function requireTab(db, tab) {
  const actor = requireAdmin(db);
  if (!canTab(actor, tab))
    throw errStatus("Your role (" + (actor.jobTitle || "Staff") +
      ") does not include this area — ask the store owner.", 403);
  return actor;
}
/* Append-only: no Store method edits or deletes audit entries. */
function logAuditDemo(db, actor, action, target, details) {
  db.auditLog.push({ id: uid("AUD"), ts: new Date().toISOString(),
    actorEmail: actor ? actor.email : "", actorRole: actor ? actor.role : "",
    action, target: target || "", details: details || "" });
}
function setAdminSession(token, actor) {
  TOKEN = token; SESSION = actor;
  sessionStorage.setItem("admin-token-" + CFG.slug, TOKEN);
  sessionStorage.setItem("admin-session-" + CFG.slug, JSON.stringify(SESSION));
}
function setCustomerSession(token, customer) {
  CUST_TOKEN = token; CUSTOMER = customer;
  if (token) {
    sessionStorage.setItem("customer-token-" + CFG.slug, token);
    sessionStorage.setItem("customer-session-" + CFG.slug, JSON.stringify(customer));
  } else {
    sessionStorage.removeItem("customer-token-" + CFG.slug);
    sessionStorage.removeItem("customer-session-" + CFG.slug);
  }
}
function saveLocal(db) { try { localStorage.setItem(LS_KEY, JSON.stringify(db)); } catch (e) { alert("Storage full — file too large. Use a video link instead."); } }

async function api(action, payload = {}, admin = false) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 6000);
  const res = await fetch("/.netlify/functions/api", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, token: admin ? TOKEN : undefined, ...payload }),
    signal: ctrl.signal,
  }).finally(() => clearTimeout(t));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || ("Server error " + res.status));
    Object.assign(err, data); // keeps requiresConfirmation / chargeUSD for the Domains panel
    throw err;
  }
  return data;
}

/* Detect live backend once (cached promise: every caller waits for the
   same answer, so storefront feedback/orders never read local data on a
   live site just because they ran before detection finished). */
let MODE_PROMISE = null;
function detectMode() {
  if (!MODE_PROMISE) MODE_PROMISE = (async () => {
    try {
      const data = await api("getStore");
      MODE = "live"; return data; // {products, settings, categories, feedback}
    } catch (e) {
      MODE = "demo";
      const db = loadLocal();
      return { products: db.products, settings: db.settings,
               categories: db.categories, feedback: publicFeedback(db.feedback) };
    }
  })();
  return MODE_PROMISE;
}

/* ---- Domains panel (demo mirror of the server logic in netlify/functions/api.mjs) ---- */
const DOMAIN_TLD_PRICES = { com: 12.99, store: 9.99, shop: 9.99, co: 14.99, net: 13.99,
  ae: 29.99, sa: 29.99, qa: 39.99, bh: 34.99, om: 29.99 };
const DOMAIN_TLDS = Object.keys(DOMAIN_TLD_PRICES);
const round2 = n => Math.round(Number(n) * 100) / 100;
function parseDomain(input, tldHint) {
  let s = String(input || "").trim().toLowerCase()
    .replace(/^https?:\/\//, "").replace(/^www\./, "").split("/")[0].trim();
  let name = s, tld = String(tldHint || "com").toLowerCase().replace(/^\./, "");
  if (s.includes(".")) { const parts = s.split("."); tld = parts.pop(); name = parts.join("-"); }
  name = name.replace(/[^a-z0-9-]/g, "-").replace(/-+/g, "-").replace(/^-|-$/g, "");
  if (!/^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/.test(name))
    throw new Error("Type a valid domain name, e.g. mystore (letters, numbers, hyphens).");
  if (!/^[a-z]{2,24}$/.test(tld)) throw new Error("That domain ending (." + tld + ") is not valid.");
  return { name, tld, domain: name + "." + tld };
}
function domainSettingsOf(settings) {
  return { includedDomains: 1, extraDomainFeeUSD: 5, includedAllowanceUSD: 20,
           ...((settings && settings.domainSettings) || {}) };
}
function includedUsedOf(settings) {
  return ((settings && settings.domains) || []).filter(d => d.included && d.status !== "failed").length;
}
function domainChargeFor(settings, price) {
  const ds = domainSettingsOf(settings);
  const included = includedUsedOf(settings) < Number(ds.includedDomains || 1);
  const chargeUSD = included
    ? round2(Math.max(0, price - Number(ds.includedAllowanceUSD || 20)))
    : round2(price + Number(ds.extraDomainFeeUSD || 5));
  return { included, chargeUSD, extraFeeUSD: Number(ds.extraDomainFeeUSD || 5),
           allowanceUSD: Number(ds.includedAllowanceUSD || 20) };
}
function demoDomainCheck(name, tld) {
  const takenWords = ["taken", "google", "amazon", "facebook", "instagram", "shopify",
    "netlify", "microsoft", "apple", "youtube", "whatsapp"];
  const generic = ["shop", "store", "buy", "sale", "online", "web", "site", "home", "best", "top", "free"];
  const available = name.length > 3 && !generic.includes(name) &&
    !takenWords.some(w => name.includes(w));
  const premium = name.includes("premium");
  const base = DOMAIN_TLD_PRICES[tld] ?? 19.99;
  return { available, premium, price: premium ? 499 : base, regularPrice: premium ? 499 : base,
           source: "demo" };
}
function domainListOf(settings) {
  const ds = domainSettingsOf(settings);
  return { domains: settings.domains || [], domainCharges: settings.domainCharges || [],
           includedDomains: Number(ds.includedDomains || 1), includedUsed: includedUsedOf(settings),
           extraDomainFeeUSD: Number(ds.extraDomainFeeUSD || 5),
           includedAllowanceUSD: Number(ds.includedAllowanceUSD || 20),
           liveMode: false, netlifyLive: false,
           subscriptionActive: subscriptionActive(settings) };
}

/* ---- Platform: categories, coupons, customers, media, audit filter ----
   Mirrored exactly in netlify/functions/api.mjs (live). Products reference a
   category by NAME; renaming a category cascades to its products. */
const digitsOf = s => String(s || "").replace(/\D/g, "");
const last9 = s => digitsOf(s).slice(-9);
const CAT_NAME_AR = {"Dresses": "فساتين", "Tops": "بلوزات", "Co-ords": "أطقم", "Abayas": "عبايات", "Perfumes": "عطور", "Oud & Oils": "عود وزيوت", "Gift Sets": "أطقم هدايا", "Beauty": "الجمال", "Toys & Kids": "ألعاب وأطفال", "Fashion": "أزياء", "Cakes": "كيكات", "Slices": "شرائح", "Cupcakes": "كب كيك", "Brownies": "براونيز", "Juices": "عصائر", "Coffee": "قهوة", "Mocktails": "موكتيلات", "Tea & Matcha": "شاي وماتشا", "Desserts": "حلويات", "Brunch": "برانش", "Signature Desserts": "حلويات مميزة", "Custom Cakes": "كيك حسب الطلب", "Boba Tea": "شاي بوبا", "Breakfast": "فطور", "Chai & Coffee": "شاي وقهوة", "Mojitos & Shakes": "موكتيلات وميلك شيك", "Snacks": "وجبات خفيفة"};
function normalizeCategories(list, products, fallbackNames) {
  const out = [];
  const seen = new Set();
  const push = (name, nameAr, id) => {
    name = String(name || "").trim();
    if (!name || seen.has(name.toLowerCase())) return;
    seen.add(name.toLowerCase());
    out.push({ id: id || ("cat-" + (out.length + 1) + "-" +
      name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")),
      name, nameAr: nameAr || CAT_NAME_AR[name] || "", sort: out.length });
  };
  if (Array.isArray(list) && list.length)
    [...list].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0))
      .forEach(c => push(c.name, c.nameAr, c.id));
  else {
    (fallbackNames || []).forEach(n => push(n));
    (products || []).forEach(p => push(p.category));
  }
  out.forEach((c, i) => c.sort = i);
  return out;
}
function couponDiscount(coupon, subtotal) {
  const sub = Math.max(0, Number(subtotal) || 0);
  const raw = coupon.type === "percent" ? sub * Number(coupon.value || 0) / 100
                                        : Number(coupon.value || 0);
  return round2(Math.min(sub, Math.max(0, raw)));
}
/* -> {ok, discount, message, coupon?} — never throws for a bad code. */
function validateCouponIn(coupons, code, subtotal) {
  const sub = Math.max(0, Number(subtotal) || 0);
  const wanted = String(code || "").trim().toUpperCase();
  if (!wanted) return { ok: false, discount: 0, message: "Type a coupon code." };
  const c = (coupons || []).find(x => String(x.code).toUpperCase() === wanted);
  if (!c || c.active === false)
    return { ok: false, discount: 0, message: "This coupon code is not valid." };
  if (c.expiry && new Date(c.expiry + "T23:59:59") < new Date())
    return { ok: false, discount: 0, message: "This coupon has expired." };
  if (Number(c.usageLimit) > 0 && Number(c.usedCount || 0) >= Number(c.usageLimit))
    return { ok: false, discount: 0, message: "This coupon has reached its usage limit." };
  if (Number(c.minSubtotal) > 0 && sub < Number(c.minSubtotal))
    return { ok: false, discount: 0,
      message: "This coupon needs a subtotal of at least " + c.minSubtotal + "." };
  const discount = couponDiscount(c, sub);
  return { ok: true, discount,
    message: "Coupon applied — you save " + discount + ".",
    coupon: { code: c.code, type: c.type, value: c.value } };
}
/* Registered accounts + guest order customers, merged by email/WhatsApp.
   orderCount counts every order; totalSpend excludes cancelled orders. */
function mergeCustomers(customers, orders) {
  const byKey = new Map();
  const entry = (key, base) => {
    if (!byKey.has(key)) byKey.set(key, { orderCount: 0, totalSpend: 0,
      lastOrderAt: null, ...base });
    return byKey.get(key);
  };
  for (const c of customers || [])
    entry("id:" + c.id, { id: c.id, name: c.name, email: c.email,
      whatsapp: c.whatsapp || "", address: c.address || "",
      registered: true, createdAt: c.createdAt || null });
  const findForOrder = o => {
    if (o.customerId && byKey.has("id:" + o.customerId))
      return byKey.get("id:" + o.customerId);
    const email = normEmail((o.customer && o.customer.email) || o.customerEmail);
    const wa = digitsOf(o.customer && o.customer.whatsapp);
    for (const e of byKey.values())
      if ((email && normEmail(e.email) === email) ||
          (wa && digitsOf(e.whatsapp) === wa)) return e;
    const c = o.customer || {};
    return entry("guest:" + (email || wa || o.id),
      { id: null, name: c.name || "", email: email || "",
        whatsapp: c.whatsapp || "", address: c.address || "",
        registered: false, createdAt: null });
  };
  for (const o of orders || []) {
    const e = findForOrder(o);
    e.orderCount++;
    if (o.status !== "cancelled") e.totalSpend = round2(e.totalSpend + (Number(o.total) || 0));
    if (!e.lastOrderAt || o.createdAt > e.lastOrderAt) {
      e.lastOrderAt = o.createdAt;
      if (!e.registered && o.customer) { // freshest guest details win
        e.name = o.customer.name || e.name;
        e.address = o.customer.address || e.address;
        e.whatsapp = o.customer.whatsapp || e.whatsapp;
      }
    }
  }
  return [...byKey.values()].sort((a, b) =>
    String(b.lastOrderAt || "").localeCompare(String(a.lastOrderAt || "")));
}
const isUploadedMedia = url => String(url || "").startsWith("data:") ||
  String(url || "").includes("/.netlify/functions/api?media=");
/* All product/settings media + orphan uploads. Only uploaded + unused is deletable;
   linked external URLs (TeraBox/YouTube/Drive/assets) are listed, never deleted. */
function mediaListOf(products, settings, orphanUrls) {
  const byUrl = new Map();
  const add = (url, kind, usedBy) => {
    if (!url) return;
    if (!byUrl.has(url)) byUrl.set(url, { url, kind, usedBy: [],
      uploaded: isUploadedMedia(url) });
    const m = byUrl.get(url);
    if (usedBy && !m.usedBy.includes(usedBy)) m.usedBy.push(usedBy);
  };
  for (const p of products || []) {
    for (const src of (Array.isArray(p.images) && p.images.length ? p.images : [p.image]))
      add(src, "image", p.code);
    for (const v of p.videos || []) add(v && v.url, "video", p.code);
  }
  if (settings && settings.logo) add(settings.logo, "image", "(store logo)");
  for (const u of orphanUrls || []) add(u, /\.(mp4|webm|mov)(\?|$)/i.test(u) ? "video" : "image", null);
  return [...byUrl.values()].map(m => ({ ...m,
    deletable: m.uploaded && m.usedBy.length === 0 }));
}
function filterAudit(list, f) {
  f = f || {};
  return (list || []).filter(e =>
    (!f.user || String(e.actorEmail).toLowerCase().includes(String(f.user).toLowerCase())) &&
    (!f.action || String(e.action).toLowerCase().includes(String(f.action).toLowerCase())) &&
    (!f.from || new Date(e.ts) >= new Date(f.from + "T00:00:00")) &&
    (!f.to || new Date(e.ts) <= new Date(f.to + "T23:59:59.999")));
}
/* Public order tracking view — no address/email leaked. */
function trackView(o) {
  return { id: o.id, status: o.status, createdAt: o.createdAt,
    items: o.items || [], productName: o.productName, productCode: o.productCode,
    qty: o.qty, subtotal: o.subtotal, discount: o.discount || 0,
    couponCode: o.couponCode || null, deliveryFee: o.deliveryFee,
    total: o.total, currency: o.currency || "",
    timeline: o.timeline || [{ status: o.status, at: o.createdAt, by: "" }] };
}

/* ---- Visitor analytics (privacy-friendly, first-party) ----
   Anonymous random visitor ID in localStorage (no fingerprinting, no
   third-party trackers, Do Not Track respected), 30-minute sessions.
   Events: pageview / product_view / add_to_order_click / order_placed.
   Live: POST action "track" -> Netlify Blobs (daily counters + capped raw
   events). Local preview: same shape in localStorage. */
const ANALYTICS_TYPES = ["pageview", "product_view", "add_to_order_click", "order_placed"];
const ANALYTICS_EVENT_CAP = 2000;
function emptyAnalytics() { return { events: [], daily: {}, visitors: {} }; }
function normalizeAnalytics(a) {
  a = a && typeof a === "object" ? a : {};
  return { events: Array.isArray(a.events) ? a.events : [],
           daily: a.daily && typeof a.daily === "object" ? a.daily : {},
           visitors: a.visitors && typeof a.visitors === "object" ? a.visitors : {} };
}
const analyticsPad2 = n => String(n).padStart(2, "0");
function analyticsDateKey(d) {
  return d.getFullYear() + "-" + analyticsPad2(d.getMonth() + 1) + "-" +
    analyticsPad2(d.getDate());
}
function analyticsShortHash(str) { // FNV-1a; links a visitor to a WhatsApp without storing it
  let h = 0x811c9dc5;
  for (const ch of String(str || "")) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, "0");
}
const analyticsCleanId = v => /^[A-Za-z0-9_-]{8,80}$/.test(String(v || "")) ? String(v) : "";
function sanitizeAnalyticsEvent(input, nowMs) {
  const e = input || {};
  if (!ANALYTICS_TYPES.includes(e.type)) return null;
  const visitorId = analyticsCleanId(e.visitorId);
  const sessionId = analyticsCleanId(e.sessionId);
  if (!visitorId || !sessionId) return null;
  if (/(^|\/)admin(\.html)?$/.test(String(e.path || ""))) return null;
  nowMs = nowMs || Date.now();
  let ts = Date.parse(e.ts || "");
  if (!Number.isFinite(ts) || ts > nowMs + 5 * 60e3 || ts < nowMs - 180 * 864e5) ts = nowMs;
  let date = /^\d{4}-\d{2}-\d{2}$/.test(String(e.date || "")) ? String(e.date) : "";
  if (!date || Math.abs(Date.parse(date + "T12:00:00") - ts) > 2 * 864e5)
    date = analyticsDateKey(new Date(ts));
  const hour = Number.isInteger(e.hour) && e.hour >= 0 && e.hour <= 23
    ? e.hour : new Date(ts).getHours();
  let path = String(e.path || "/").split(/[?#]/)[0].slice(0, 120);
  if (!/^\/[A-Za-z0-9._~\/-]*$/.test(path)) path = "/";
  const host = String(e.referrerHost || "").toLowerCase().slice(0, 80);
  return { id: analyticsCleanId(e.id) || ("EVT-" + ts.toString(36).toUpperCase() +
             Math.random().toString(36).slice(2, 7).toUpperCase()),
    ts: new Date(ts).toISOString(), date, hour, type: e.type, visitorId, sessionId,
    path, referrerHost: /^[a-z0-9.-]+$/.test(host) ? host : "",
    device: e.device === "mobile" ? "mobile" : "desktop",
    lang: e.lang === "ar" ? "ar" : "en",
    productId: String(e.productId || "").slice(0, 80),
    productCode: String(e.productCode || "").slice(0, 40),
    productName: String(e.productName || "").slice(0, 120),
    orderId: String(e.orderId || "").slice(0, 60),
    customerId: analyticsCleanId(e.customerId),
    whatsappHash: /^[a-f0-9]{8,32}$/.test(String(e.whatsappHash || ""))
      ? String(e.whatsappHash) : "",
    demo: !!e.demo };
}
function applyAnalyticsEvent(analytics, event) {
  const a = normalizeAnalytics(analytics);
  const e = event;
  a.events.push(e);
  if (a.events.length > ANALYTICS_EVENT_CAP)
    a.events.splice(0, a.events.length - ANALYTICS_EVENT_CAP);
  let v = a.visitors[e.visitorId];
  if (!v) v = a.visitors[e.visitorId] = { id: e.visitorId, firstSeen: e.ts,
    firstDate: e.date, lastSeen: e.ts, lastDate: e.date, days: [],
    pageviews: 0, productViews: 0, orderClicks: 0, orders: 0,
    device: e.device, lang: e.lang, referrerHost: e.referrerHost,
    customerId: "", whatsappHash: "" };
  const day = a.daily[e.date] || (a.daily[e.date] = { date: e.date, pageviews: 0,
    productViews: 0, orderClicks: 0, orders: 0, visitorIds: [], sessionIds: [],
    newVisitors: 0, returningVisitors: 0, devices: { mobile: 0, desktop: 0 } });
  if (!day.visitorIds.includes(e.visitorId)) {
    day.visitorIds.push(e.visitorId);
    if (v.firstDate === e.date) day.newVisitors++; else day.returningVisitors++;
    day.devices[e.device] = (day.devices[e.device] || 0) + 1;
  }
  if (!day.sessionIds.includes(e.sessionId)) day.sessionIds.push(e.sessionId);
  if (!v.days.includes(e.date)) v.days.push(e.date);
  if (e.ts < v.firstSeen) { v.firstSeen = e.ts; v.firstDate = e.date; }
  if (e.ts >= v.lastSeen) { v.lastSeen = e.ts; v.lastDate = e.date;
    v.device = e.device; v.lang = e.lang;
    if (e.referrerHost) v.referrerHost = e.referrerHost; }
  if (e.customerId) v.customerId = e.customerId;
  if (e.whatsappHash) v.whatsappHash = e.whatsappHash;
  if (e.type === "pageview") { day.pageviews++; v.pageviews++; }
  else if (e.type === "product_view") { day.productViews++; v.productViews++; }
  else if (e.type === "add_to_order_click") { day.orderClicks++; v.orderClicks++; }
  else if (e.type === "order_placed") { day.orders++; v.orders++; }
  const cutoff = analyticsDateKey(new Date(Date.parse(e.date + "T12:00:00") - 180 * 864e5));
  for (const d of Object.keys(a.daily)) if (d < cutoff) delete a.daily[d];
  const ids = Object.keys(a.visitors);
  if (ids.length > 5000)
    ids.sort((x, y) => String(a.visitors[x].lastSeen).localeCompare(String(a.visitors[y].lastSeen)))
       .slice(0, ids.length - 5000).forEach(id => delete a.visitors[id]);
  return a;
}
function rebuildAnalytics(events) {
  const a = emptyAnalytics();
  [...(events || [])].sort((x, y) => String(x.ts).localeCompare(String(y.ts)))
    .forEach(e => applyAnalyticsEvent(a, e));
  return a;
}
/* Session: 30 minutes of inactivity starts a new session. Pure + testable. */
function analyticsSessionFor(stored, nowMs, makeId) {
  let s = null;
  try { s = typeof stored === "string" ? JSON.parse(stored) : stored; } catch (e) {}
  if (!s || !analyticsCleanId(s.id) || !(nowMs - Number(s.lastAt || 0) <= 30 * 60e3))
    return { id: makeId(), startedAt: nowMs, lastAt: nowMs, isNew: true };
  return { id: s.id, startedAt: s.startedAt || nowMs, lastAt: nowMs, isNew: false };
}
function analyticsUuid() {
  try { if (crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
  return "v-" + Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6);
}
function analyticsVisitorId() {
  try {
    let id = localStorage.getItem("visitor-id-" + CFG.slug);
    if (!analyticsCleanId(id)) {
      id = analyticsUuid();
      localStorage.setItem("visitor-id-" + CFG.slug, id);
    }
    return id;
  } catch (e) { return analyticsUuid(); }
}
function analyticsSession() {
  const key = "analytics-session-" + CFG.slug;
  let stored = null;
  try { stored = sessionStorage.getItem(key); } catch (e) {}
  const s = analyticsSessionFor(stored, Date.now(), analyticsUuid);
  try { sessionStorage.setItem(key, JSON.stringify(s)); } catch (e) {}
  return s;
}
async function sendAnalyticsEvent(event) {
  const local = typeof location !== "undefined" &&
    (location.protocol === "file:" || ["localhost", "127.0.0.1"].includes(location.hostname));
  if (!local) {
    try {
      const res = await fetch("/.netlify/functions/api", { method: "POST",
        headers: { "Content-Type": "application/json" }, keepalive: true,
        body: JSON.stringify({ action: "track", event }) });
      if (res.ok) return "live";
    } catch (e) { /* ad-blocker / offline: fall through to local demo store */ }
  }
  const db = loadLocal();
  db.analytics = applyAnalyticsEvent(normalizeAnalytics(db.analytics), event);
  saveLocal(db);
  return "demo";
}
function trackAnalytics(type, extra) {
  try {
    if (typeof document === "undefined" || typeof location === "undefined") return null;
    if (/(^|\/)admin(\.html)?$/.test(location.pathname)) return null;
    if (typeof navigator !== "undefined" && navigator.doNotTrack === "1") return null;
    const now = new Date();
    let referrerHost = "";
    try {
      const r = new URL(document.referrer);
      if (r.hostname && r.hostname !== location.hostname) referrerHost = r.hostname;
    } catch (e) {}
    const event = sanitizeAnalyticsEvent({ type,
      visitorId: analyticsVisitorId(), sessionId: analyticsSession().id,
      ts: now.toISOString(), date: analyticsDateKey(now), hour: now.getHours(),
      path: location.pathname || "/index.html", referrerHost,
      device: (typeof matchMedia !== "undefined" && matchMedia("(pointer:coarse)").matches) ||
              (typeof innerWidth !== "undefined" && innerWidth < 768) ||
              /Mobi|Android|iPhone/i.test(navigator.userAgent || "") ? "mobile" : "desktop",
      lang: (typeof LANG !== "undefined" && LANG === "ar") ? "ar" : "en",
      customerId: CUSTOMER ? CUSTOMER.id : "", ...(extra || {}) });
    if (event) sendAnalyticsEvent(event).catch(() => {});
    return event;
  } catch (e) { return null; }
}
function initAnalytics() {
  if (typeof document === "undefined" || typeof location === "undefined") return;
  if (/(^|\/)admin(\.html)?$/.test(location.pathname)) return;
  trackAnalytics("pageview");
  const pid = new URLSearchParams(location.search).get("id");
  if (/(^|\/)product\.html$/.test(location.pathname) && pid) {
    const p = (CFG.products || []).find(x => x.id === pid);
    trackAnalytics("product_view", { productId: pid,
      productCode: p ? p.code : "", productName: p ? p.name : "" });
  }
  document.addEventListener("click", ev => {
    const el = ev.target && ev.target.closest
      ? ev.target.closest("a,button,[data-open]") : null;
    if (!el || el.disabled) return;
    let productId = el.dataset ? (el.dataset.open || "") : "";
    const onclick = el.getAttribute && el.getAttribute("onclick") || "";
    const m = onclick.match(/openProduct\('([^']+)'\)/);
    if (!productId && m) productId = m[1];
    const href = el.getAttribute && el.getAttribute("href") || "";
    const hm = href.match(/product\.html\?id=([^&#]+)/);
    if (!productId && hm) productId = decodeURIComponent(hm[1]);
    const text = String(el.textContent || "").trim();
    const isOrder = (el.classList && el.classList.contains("order-btn")) ||
      /^(order now|اطلب الآن)/i.test(text);
    if (!productId && !isOrder) return;
    const p = (CFG.products || []).find(x => x.id === productId);
    trackAnalytics(isOrder ? "add_to_order_click" : "product_view",
      { productId, productCode: p ? p.code : "", productName: p ? p.name : "" });
  }, true);
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initAnalytics);
  else initAnalytics();
}

/* Approved feedback only, safe fields, newest first (storefront testimonials). */
function publicFeedback(list) {
  return (list || []).filter(f => f.visible)
    .map(f => ({ id: f.id, name: f.name, rating: f.rating, message: f.message,
                 productName: f.productName || "", createdAt: f.createdAt }));
}

/* ---- Spin games: exactly ONE spin per day per visitor (and per WhatsApp
   number where one is collected). "Day" = calendar day in the STORE's
   timezone, resetting at local midnight (LaSani Asia/Riyadh, O7
   Asia/Muscat; settings.timezone overrides). Enforced in the browser
   (localStorage date lock), in demo mode (local db mirror) and live in
   api.mjs (visitor ID + WhatsApp). Honest limit: clearing browser storage
   mints a new visitor ID — for LaSani the WhatsApp check is the hard
   anchor; O7 collects no WhatsApp on spin, so its lock is per visitor. */
const SPIN_ALREADY_MSG = "You already spun today — come back tomorrow | لقد لعبت اليوم، عد غداً";
const SPIN_TIMEZONES = { "lasani-cafe": "Asia/Riyadh", "o7-drinks": "Asia/Muscat",
  "LaSani Café": "Asia/Riyadh", "O7 Drinks": "Asia/Muscat" };
function spinDayKey(tz, nowMs) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz || "UTC",
    year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(new Date(nowMs));
  const v = {}; for (const p of parts) v[p.type] = p.value;
  return v.year + "-" + v.month + "-" + v.day;
}
function spinRecordDay(rec, tz) {
  if (rec && /^\d{4}-\d{2}-\d{2}$/.test(String(rec.spinDay || ""))) return rec.spinDay;
  const ts = Date.parse((rec && rec.createdAt) || "");
  return Number.isFinite(ts) ? spinDayKey(tz, ts) : "";
}
const LOYALTY_PRIZES = ["Free extra shot", "10% OFF", "Free cookie", "Try again",
  "Free size upgrade", "15% OFF", "Free juice", "Try again"];
function spinTimezone(settings) {
  const tz = (settings && settings.timezone) ||
    (CFG.settings && CFG.settings.timezone) || SPIN_TIMEZONES[CFG.slug] || "UTC";
  try { new Intl.DateTimeFormat("en", { timeZone: tz }); return tz; }
  catch (e) { return "UTC"; }
}
/* Browser date lock: spin-lock-<slug> = store-timezone day last spun. */
function spinLockedToday(settings) {
  try { return localStorage.getItem("spin-lock-" + CFG.slug) ===
    spinDayKey(spinTimezone(settings), Date.now()); } catch (e) { return false; }
}
function markSpunToday(settings) {
  try { localStorage.setItem("spin-lock-" + CFG.slug,
    spinDayKey(spinTimezone(settings), Date.now())); } catch (e) {}
}
function spinAlreadyError() {
  const e = errStatus(SPIN_ALREADY_MSG, 409); e.code = "already_spun_today"; return e;
}

const Store = {
  get mode() { return MODE; },
  async getStore() {
    await detectMode();
    if (MODE === "live") return api("getStore");
    const db = loadLocal();
    return { products: db.products, settings: db.settings, categories: db.categories,
             feedback: publicFeedback(db.feedback) };
  },
  /* Customer feedback: auto-submits, starts hidden until the team shows it. */
  async submitFeedback(feedback) {
    await detectMode();
    if (MODE === "live") return api("submitFeedback", { feedback });
    const f = feedback || {};
    const name = String(f.name || "").trim().slice(0, 120);
    const message = String(f.message || "").trim().slice(0, 2000);
    const rating = Math.max(1, Math.min(5, Math.round(Number(f.rating) || 0)));
    if (!name || !message || !rating)
      throw errStatus("Your name, a star rating and your feedback are required.", 400);
    const db = loadLocal();
    const product = db.products.find(x => x.id === f.productId) || null;
    const rec = { id: uid("FB"), name, rating, message,
      productId: product ? product.id : "", productName: product ? product.name : "",
      productCode: product ? product.code : "",
      read: false, visible: false, createdAt: new Date().toISOString() };
    db.feedback.unshift(rec); saveLocal(db);
    return { ok: true, feedback: rec };
  },
  /* Coupon check for the storefront: -> {ok, discount, message}. */
  async validateCoupon(code, subtotal) {
    await detectMode();
    if (MODE === "live") return api("validateCoupon", { code, subtotal });
    const db = loadLocal();
    return validateCouponIn(db.coupons, code, subtotal);
  },
  /* Public tracking: order id + the WhatsApp number used on the order.
     Mismatch and unknown id give the same 404-style error. */
  async trackOrder(orderId, whatsapp) {
    await detectMode();
    if (MODE === "live") return api("trackOrder", { orderId, whatsapp });
    const db = loadLocal();
    const o = db.orders.find(x => x.id === String(orderId || "").trim());
    if (!o || !last9(whatsapp) ||
        last9(o.customer && o.customer.whatsapp) !== last9(whatsapp))
      throw errStatus("Order not found — check the order number and WhatsApp number.", 404);
    return { order: trackView(o) };
  },
  /* Totals are always repriced from the catalogue (demo mirrors the server):
     items[] or the legacy single productId/productCode + qty, optional
     couponCode (validated, usedCount incremented) and deliveryZone name. */
  async placeOrder(order) {
    await detectMode();
    order = { ...(order || {}),
      visitorId: (order && order.visitorId) || analyticsVisitorId(),
      sessionId: (order && order.sessionId) || analyticsSession().id,
      analyticsDate: analyticsDateKey(new Date()), analyticsHour: new Date().getHours() };
    if (MODE === "live") return api("placeOrder", { order, customerToken: CUST_TOKEN || undefined });
    const db = loadLocal();
    const o = order || {};
    if (!o.customer?.name || !o.customer?.address || !o.customer?.whatsapp)
      throw errStatus("Name, address and WhatsApp are required.", 400);
    const wanted = Array.isArray(o.items) && o.items.length ? o.items
      : [{ productId: o.productId, productCode: o.productCode, qty: o.qty }];
    const items = wanted.map(w => {
      const p = db.products.find(x => x.id === w.productId || x.code === w.productCode);
      if (!p) throw errStatus("Product not found.", 404);
      const qty = Math.max(1, Math.min(99, Number(w.qty) || 1));
      return { product: p, qty,
        line: { productId: p.id, productCode: p.code, productName: p.name,
                productImage: p.image, price: p.price, qty } };
    });
    const subtotal = round2(items.reduce((s, i) => s + i.product.price * i.qty, 0));
    let discount = 0, couponCode = null;
    if (o.couponCode) {
      const v = validateCouponIn(db.coupons, o.couponCode, subtotal);
      if (!v.ok) throw errStatus(v.message, 400);
      discount = v.discount; couponCode = v.coupon.code;
      const rec = db.coupons.find(c => String(c.code).toUpperCase() ===
        String(couponCode).toUpperCase());
      if (rec) rec.usedCount = Number(rec.usedCount || 0) + 1;
    }
    const zone = (db.settings.deliveryZones || [])
      .find(z => z.name === o.deliveryZone);
    const baseFee = zone ? Number(zone.fee || 0) : Number(db.settings.deliveryFee || 0);
    const fee = (subtotal - discount) >= Number(db.settings.freeAbove ?? 1e9) ? 0 : baseFee;
    const first = items[0];
    const now = new Date().toISOString();
    const placed = {
      id: uid("ORD"),
      productId: first.product.id, productCode: first.product.code,
      productName: first.product.name, productImage: first.product.image,
      price: first.product.price, qty: first.qty,
      items: items.map(i => i.line),
      subtotal, discount, couponCode, deliveryFee: fee,
      deliveryZone: zone ? zone.name : (o.deliveryZone || ""),
      total: round2(subtotal - discount + fee),
      currency: o.currency || CFG.currency, customer: o.customer,
      notes: o.notes || "",
      customerId: CUSTOMER ? CUSTOMER.id : null, // null = guest checkout
      customerEmail: CUSTOMER ? CUSTOMER.email : normEmail(o.customer.email),
      status: "new", createdAt: now,
      visitorId: o.visitorId || "", sessionId: o.sessionId || "",
      timeline: [{ status: "new", at: now, by: "customer" }],
    };
    db.analytics = applyAnalyticsEvent(normalizeAnalytics(db.analytics),
      sanitizeAnalyticsEvent({ type: "order_placed", visitorId: placed.visitorId,
        sessionId: placed.sessionId, ts: now, date: analyticsDateKey(new Date()),
        hour: new Date().getHours(), path: "/product.html",
        productId: first.product.id, productCode: first.product.code,
        productName: first.product.name, orderId: placed.id,
        customerId: placed.customerId || "",
        whatsappHash: analyticsShortHash(digitsOf(o.customer.whatsapp)) }));
    for (const i of items)
      if (typeof i.product.stock === "number")
        i.product.stock = Math.max(0, i.product.stock - i.qty);
    db.orders.unshift(placed); saveLocal(db); return { order: placed };
  },
  /* ---- Customer accounts ---- */
  get customer() { return CUSTOMER; },
  async registerCustomer(customer) {
    if (MODE === "live") {
      const r = await api("registerCustomer", { customer });
      setCustomerSession(r.token, r.customer); return r;
    }
    const email = normEmail(customer.email);
    if (!customer.name || !validEmail(email) || !customer.whatsapp || !customer.address)
      throw errStatus("Name, a valid email, WhatsApp and address are required.", 400);
    if (!customer.password || String(customer.password).length < 6)
      throw errStatus("Password must be at least 6 characters.", 400);
    const db = loadLocal();
    if (db.customers.some(x => normEmail(x.email) === email))
      throw errStatus("An account with this email already exists — log in instead.", 409);
    const rec = { id: uid("CUS"), name: String(customer.name).slice(0, 120), email,
      whatsapp: String(customer.whatsapp).slice(0, 40),
      address: String(customer.address).slice(0, 300),
      ...(await hashPasswordDemo(customer.password)), createdAt: new Date().toISOString() };
    db.customers.push(rec); saveLocal(db);
    const r = { token: "demo-customer-" + rec.id, customer: pubCustomer(rec) };
    setCustomerSession(r.token, r.customer); return r;
  },
  async loginCustomer(email, password) {
    if (MODE === "live") {
      const r = await api("loginCustomer", { email, password });
      setCustomerSession(r.token, r.customer); return r;
    }
    const db = loadLocal();
    const rec = db.customers.find(x => normEmail(x.email) === normEmail(email));
    if (!rec || !(await verifyPasswordDemo(password || "", rec)))
      throw errStatus("Wrong email or password", 401);
    const r = { token: "demo-customer-" + rec.id, customer: pubCustomer(rec) };
    setCustomerSession(r.token, r.customer); return r;
  },
  customerLogout() { setCustomerSession("", null); },
  async myOrders() {
    if (MODE === "live") return api("myOrders", { customerToken: CUST_TOKEN });
    if (!CUSTOMER) throw errStatus("Log in to see your orders.", 401);
    const db = loadLocal();
    const orders = db.orders.filter(o => o.customerId === CUSTOMER.id ||
      (o.customerEmail && normEmail(o.customerEmail) === CUSTOMER.email) ||
      (o.customer && normEmail(o.customer.email) === CUSTOMER.email));
    return { orders, customer: CUSTOMER };
  },
  /* Loyalty spin (O7): ONE spin per day per visitor. Live: api.mjs decides
     the prize and enforces the day lock server-side; demo mirrors it in
     the local db. The browser date lock is set on success and on a
     server "already spun today" reply. */
  async loyaltySpin() {
    await detectMode();
    const visitorId = analyticsVisitorId();
    if (spinLockedToday()) throw spinAlreadyError();
    if (MODE === "live") {
      try {
        const r = await api("loyaltySpin", { visitorId });
        markSpunToday(); return r;
      } catch (e) {
        if (e.code === "already_spun_today") markSpunToday();
        throw e;
      }
    }
    const db = loadLocal(); db.spins = db.spins || [];
    const tz = spinTimezone(db.settings), today = spinDayKey(tz, Date.now());
    if (db.spins.some(s => s.visitorId === visitorId &&
        spinRecordDay(s, tz) === today)) {
      markSpunToday(db.settings); throw spinAlreadyError();
    }
    const prizeIndex = Math.floor(Math.random() * LOYALTY_PRIZES.length);
    const prize = LOYALTY_PRIZES[prizeIndex];
    const rec = { id: uid("SPIN"), visitorId, whatsapp: "", prize,
      code: /try again/i.test(prize) ? null
        : "O7-" + Math.random().toString(36).slice(2, 7).toUpperCase(),
      spinDay: today, timezone: tz, createdAt: new Date().toISOString() };
    db.spins.unshift(rec);
    if (db.spins.length > 5000) db.spins.length = 5000;
    logAuditDemo(db, { email: visitorId, role: "customer" }, "game.spin",
      rec.code || visitorId, "Loyalty spin: " + prize + " (" + today + " " + tz + ")");
    saveLocal(db); markSpunToday(db.settings);
    return { spin: rec, prizeIndex, prize, code: rec.code };
  },
  hasSpunToday() { return spinLockedToday(); },
  async sendMessage(message) {
    if (MODE === "live") return api("sendMessage", { message });
    const db = loadLocal();
    message.id = "MSG-" + Date.now().toString(36).toUpperCase();
    message.createdAt = new Date().toISOString(); message.read = false;
    db.messages.unshift(message); saveLocal(db); return { ok: true };
  },
  /* ---- Admin ---- */
  /* Owner: password only. Colleague/named owner: email + own password. */
  async login(password, email) {
    if (MODE === "live") {
      const r = await api("login", { password, email: email || undefined });
      setAdminSession(r.token, { id: r.id, role: r.role, email: r.email, name: r.name });
      return SESSION;
    }
    const db = loadLocal();
    if (normEmail(email)) {
      const rec = db.team.find(m => normEmail(m.email) === normEmail(email));
      if (!rec || !(await verifyPasswordDemo(password || "", rec)))
        throw errStatus("Wrong email or password", 401);
      if (rec.active === false)
        throw errStatus("This team account is deactivated — ask the store owner.", 403);
      const actor = { id: rec.id, role: rec.role, email: rec.email, name: rec.name };
      logAuditDemo(db, actor, "admin.login", rec.email, rec.role + " logged in");
      saveLocal(db);
      setAdminSession("demo-token-" + rec.id, actor);
      return SESSION;
    }
    if (transferredOwnerOf(db))
      throw errStatus("Ownership was transferred — log in with the owner email and password.", 403);
    if (password !== "Admin@2026") throw errStatus("Wrong password", 401);
    const o = ownerRecordOf(db);
    const actor = { id: o ? o.id : "owner", role: "owner",
                    email: o ? o.email : "owner", name: o ? o.name : "Owner" };
    logAuditDemo(db, actor, "admin.login", actor.email, "owner logged in");
    saveLocal(db);
    setAdminSession("demo-token", { ...actor, id: "owner" });
    return SESSION;
  },
  logout() {
    TOKEN = ""; SESSION = null;
    sessionStorage.removeItem("admin-token-" + CFG.slug);
    sessionStorage.removeItem("admin-session-" + CFG.slug);
  },
  get loggedIn() { return !!TOKEN; },
  get me() { return SESSION; },
  get isOwner() { return !!SESSION && SESSION.role === "owner"; },
  /* filters (optional): {user, action, from, to} applied to the audit log. */
  async adminData(filters) {
    if (MODE === "live") {
      const data = await api("adminData", { filters: filters || undefined }, true);
      if (data.me) { SESSION = data.me;
        sessionStorage.setItem("admin-session-" + CFG.slug, JSON.stringify(SESSION)); }
      return data;
    }
    const db = loadLocal();
    const actor = requireAdmin(db);
    const auditLog = actor.role === "owner" ? db.auditLog
      : db.auditLog.filter(e => normEmail(e.actorEmail) === normEmail(actor.email));
    const has = t => canTab(actor, t);
    return { products: db.products,
      orders: has("orders") || has("dashboard") ? db.orders : [],
      messages: has("messages") ? db.messages : [],
      teamNotes: has("messages") ? db.teamNotes : [], settings: db.settings,
      categories: has("categories") || has("products") ? db.categories : [],
      coupons: has("coupons") ? db.coupons : [],
      customers: has("customers") ? mergeCustomers(db.customers, db.orders) : [],
      team: actor.role === "owner" ? db.team.map(stripSecrets) : [],
      invites: actor.role === "owner"
        ? db.invites.filter(i => !i.usedAt).map(stripSecrets) : [],
      auditLog: has("audit") ? [...filterAudit(auditLog, filters)].reverse() : [],
      feedback: has("feedback") ? (db.feedback || []) : [], me: actor };
  },
  /* ---- Team management (owner-only; server enforces 403 live, demo mirrors it) ---- */
  async inviteColleague(email, jobTitle) {
    if (MODE === "live") return api("inviteColleague", { email, jobTitle }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    email = normEmail(email);
    if (!validEmail(email)) throw errStatus("Type a valid colleague email.", 400);
    if (db.team.some(m => normEmail(m.email) === email))
      throw errStatus("That email is already on the team.", 409);
    db.invites = db.invites.filter(i => !(normEmail(i.email) === email && !i.usedAt));
    const inviteToken = [...crypto.getRandomValues(new Uint8Array(24))]
      .map(b => b.toString(16).padStart(2, "0")).join("");
    const invite = { id: uid("INV"), email, jobTitle: String(jobTitle || "Staff").slice(0, 60),
      tokenHash: await sha256hex(inviteToken),
      createdBy: actor.email, createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 7 * 864e5).toISOString(), usedAt: null };
    db.invites.push(invite);
    logAuditDemo(db, actor, "team.invite_created", email,
      "Invite link created for " + email + " (expires in 7 days)");
    saveLocal(db);
    return { invite: stripSecrets(invite), inviteToken, invitePath: "admin.html?invite=" + inviteToken };
  },
  async inviteInfo(inviteToken) {
    if (MODE === "live") return api("inviteInfo", { inviteToken });
    const db = loadLocal();
    const tokenHash = await sha256hex(inviteToken || "");
    const inv = db.invites.find(i => i.tokenHash === tokenHash);
    if (!inv || inv.usedAt || new Date(inv.expiresAt) < new Date())
      throw errStatus("This invite link is invalid, used, or expired. Ask the owner for a new one.", 410);
    return { email: inv.email, storeName: db.settings.storeName || "" };
  },
  async acceptInvite(inviteToken, name, password) {
    if (MODE === "live") {
      const r = await api("acceptInvite", { inviteToken, name, password });
      setAdminSession(r.token, { id: r.id, role: r.role, email: r.email, name: r.name });
      return r;
    }
    const db = loadLocal();
    const tokenHash = await sha256hex(inviteToken || "");
    const inv = db.invites.find(i => i.tokenHash === tokenHash);
    if (!inv || inv.usedAt || new Date(inv.expiresAt) < new Date())
      throw errStatus("This invite link is invalid, used, or expired. Ask the owner for a new one.", 410);
    if (!name || !password || String(password).length < 6)
      throw errStatus("Your name and a password of at least 6 characters are required.", 400);
    if (db.team.some(m => normEmail(m.email) === normEmail(inv.email)))
      throw errStatus("That email is already on the team.", 409);
    const rec = { id: uid("TEAM"), name: String(name).slice(0, 120),
      email: normEmail(inv.email), role: "colleague",
      jobTitle: inv.jobTitle || "Staff", active: true,
      ...(await hashPasswordDemo(password)), createdAt: new Date().toISOString() };
    db.team.push(rec);
    inv.usedAt = new Date().toISOString();
    const actor = { id: rec.id, role: "colleague", email: rec.email, name: rec.name, jobTitle: rec.jobTitle };
    logAuditDemo(db, actor, "team.invite_accepted", rec.email, rec.name + " joined as colleague");
    saveLocal(db);
    setAdminSession("demo-token-" + rec.id, actor);
    return { token: TOKEN, ...actor };
  },
  /* Owner adds a team member directly: name + email + password + job role.
     The member logs in straight away with that email + password. */
  async addTeamMember(member) {
    if (MODE === "live") return api("addTeamMember", { member }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const m = member || {};
    const email = normEmail(m.email);
    const name = String(m.name || "").trim().slice(0, 120);
    if (!name || !validEmail(email) || !m.password || String(m.password).length < 6)
      throw errStatus("Name, a valid email and a password of at least 6 characters are required.", 400);
    if (db.team.some(x => normEmail(x.email) === email))
      throw errStatus("That email is already on the team.", 409);
    const rec = { id: uid("TEAM"), name, email, role: "colleague",
      jobTitle: String(m.jobTitle || "Staff").trim().slice(0, 60) || "Staff",
      active: true, ...(await hashPasswordDemo(m.password)),
      createdAt: new Date().toISOString() };
    db.team.push(rec);
    db.invites = db.invites.filter(i => normEmail(i.email) !== email || i.usedAt);
    logAuditDemo(db, actor, "team.member_added", email,
      name + " (" + email + ") added to the team as " + rec.jobTitle);
    saveLocal(db); return { ok: true, member: stripSecrets(rec) };
  },
  async setMemberActive(id, active) {
    if (MODE === "live") return api("setMemberActive", { id, active: !!active }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const target = db.team.find(m => m.id === id);
    if (!target) throw errStatus("Team member not found.", 404);
    if (target.role === "owner")
      throw errStatus("The owner cannot be deactivated.", 403);
    target.active = !!active;
    logAuditDemo(db, actor, active ? "team.member_reactivated" : "team.member_deactivated",
      target.email, target.name + " (" + target.email + ") " +
      (active ? "reactivated" : "deactivated — login blocked"));
    saveLocal(db); return { ok: true, member: stripSecrets(target) };
  },
  async resetMemberPassword(id, password) {
    if (MODE === "live") return api("resetMemberPassword", { id, password }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const target = db.team.find(m => m.id === id);
    if (!target) throw errStatus("Team member not found.", 404);
    if (!password || String(password).length < 6)
      throw errStatus("Password must be at least 6 characters.", 400);
    Object.assign(target, await hashPasswordDemo(password));
    logAuditDemo(db, actor, "team.password_reset", target.email,
      "Password reset for " + target.name + " (" + target.email + ")");
    saveLocal(db); return { ok: true };
  },
  /* Feedback moderation (colleague-allowed): read / show-hide / delete. */
  async updateFeedback(id, changes) {
    if (MODE === "live") return api("updateFeedback", { id, changes }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["support", "manager"]);
    const f = (db.feedback || []).find(x => x.id === id);
    if (!f) throw errStatus("Feedback not found.", 404);
    const ch = changes || {};
    if (ch.read !== undefined) f.read = !!ch.read;
    if (ch.visible !== undefined) { f.visible = !!ch.visible; if (f.visible) f.read = true; }
    logAuditDemo(db, actor, "feedback.update", f.id,
      "Feedback from " + f.name + " (" + f.rating + " stars) — " +
      (f.visible ? "shown on storefront" : "hidden") + (f.read ? ", read" : ""));
    saveLocal(db); return { ok: true, feedback: f };
  },
  async deleteFeedback(id) {
    if (MODE === "live") return api("deleteFeedback", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["support", "manager"]);
    const f = (db.feedback || []).find(x => x.id === id);
    db.feedback = (db.feedback || []).filter(x => x.id !== id);
    logAuditDemo(db, actor, "feedback.delete", id,
      "Deleted feedback" + (f ? " from " + f.name : ""));
    saveLocal(db); return { ok: true };
  },
  /* Owner-only: start counters from zero (orders, visitors, feedback).
     Products, team, settings and the audit log are kept. */
  async resetStoreData() {
    if (MODE === "live") return api("resetStoreData", {}, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const cleared = { orders: db.orders.length,
      feedback: (db.feedback || []).length,
      visitorEvents: normalizeAnalytics(db.analytics).events.length };
    db.orders = []; db.feedback = []; db.analytics = emptyAnalytics();
    logAuditDemo(db, actor, "store.reset", "store",
      "Counters reset to zero — cleared " + cleared.orders + " orders, " +
      cleared.visitorEvents + " visitor events, " + cleared.feedback + " feedback");
    saveLocal(db); return { ok: true, cleared };
  },
  async removeColleague(id) {
    if (MODE === "live") return api("removeColleague", { id }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const target = db.team.find(m => m.id === id);
    if (!target) throw errStatus("Team member not found.", 404);
    if (target.role === "owner")
      throw errStatus("The owner cannot be removed. Transfer ownership first.", 403);
    db.team = db.team.filter(m => m.id !== target.id);
    db.invites = db.invites.filter(i => normEmail(i.email) !== normEmail(target.email) || i.usedAt);
    logAuditDemo(db, actor, "team.colleague_removed", target.email,
      target.name + " (" + target.email + ") removed from the team");
    saveLocal(db); return { ok: true };
  },
  async setOwnerAccount(email, name, password) {
    if (MODE === "live") return api("setOwnerAccount", { email, name, password }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    email = normEmail(email);
    if (!validEmail(email) || !password || String(password).length < 6)
      throw errStatus("A valid email and a password of at least 6 characters are required.", 400);
    if (db.team.some(m => m.role !== "owner" && normEmail(m.email) === email))
      throw errStatus("That email belongs to a colleague.", 409);
    let o = ownerRecordOf(db);
    if (o) { o.email = email; o.name = String(name || o.name).slice(0, 120);
             Object.assign(o, await hashPasswordDemo(password)); }
    else { o = { id: uid("TEAM"), name: String(name || "Owner").slice(0, 120), email,
                 role: "owner", ...(await hashPasswordDemo(password)),
                 createdAt: new Date().toISOString() };
           db.team.push(o); }
    logAuditDemo(db, actor, "team.owner_account_set", email,
      "Owner set their own email + password login");
    saveLocal(db); return { ok: true, owner: stripSecrets(o) };
  },
  async transferOwnership(id, my) {
    my = my || {};
    if (MODE === "live") {
      const r = await api("transferOwnership",
        { id, myEmail: my.email, myPassword: my.password, myName: my.name }, true);
      if (r.token && r.me) setAdminSession(r.token, r.me);
      return r;
    }
    const db = loadLocal();
    const actor = requireOwner(db);
    const target = db.team.find(m => m.id === id);
    if (!target) throw errStatus("Team member not found.", 404);
    if (target.role === "owner") throw errStatus("They are already the owner.", 409);
    let old = ownerRecordOf(db);
    if (!old) {
      const myEmail = normEmail(my.email);
      if (!validEmail(myEmail) || !my.password || String(my.password).length < 6)
        throw errStatus("Set your own email + password first — after the transfer you continue as a colleague with that login.", 400);
      if (db.team.some(m => normEmail(m.email) === myEmail))
        throw errStatus("That email belongs to a team member.", 409);
      old = { id: uid("TEAM"), name: String(my.name || "Previous owner").slice(0, 120),
              email: myEmail, role: "colleague", ...(await hashPasswordDemo(my.password)),
              createdAt: new Date().toISOString() };
      db.team.push(old);
    } else old.role = "colleague";
    target.role = "owner";
    target.viaTransfer = true;
    logAuditDemo(db, actor, "team.ownership_transfer", target.email,
      "Ownership transferred to " + target.name + " (" + target.email +
      "); previous owner continues as colleague (" + old.email + ")");
    saveLocal(db);
    const me = { id: old.id, role: "colleague", email: old.email, name: old.name };
    setAdminSession("demo-token-" + old.id, me);
    return { ok: true, me, token: TOKEN };
  },
  async saveProduct(product) {
    if (MODE === "live") return api("saveProduct", { product }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    product = normalizeProduct(product);
    product.featured = !!product.featured;
    if (product.category && !db.categories.some(c =>
        c.name.toLowerCase() === String(product.category).toLowerCase()))
      db.categories.push({ id: uid("CAT"), name: product.category,
        nameAr: "", sort: db.categories.length });
    const i = db.products.findIndex(p => p.id === product.id);
    const before = i >= 0 ? db.products[i] : null;
    if (i >= 0) db.products[i] = product; else db.products.unshift(product);
    logAuditDemo(db, actor, before ? "product.edit" : "product.add", product.code,
      (before ? "Edited " : "Added ") + product.name + " (" + product.code + ")");
    if (before && Number(before.price) !== Number(product.price))
      logAuditDemo(db, actor, "product.price_change", product.code,
        product.name + " price " + before.price + " → " + product.price);
    saveLocal(db); return { ok: true };
  },
  async deleteProduct(id) {
    if (MODE === "live") return api("deleteProduct", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const gone = db.products.find(p => p.id === id);
    db.products = db.products.filter(p => p.id !== id);
    logAuditDemo(db, actor, "product.delete", gone ? gone.code : id,
      "Deleted " + (gone ? gone.name + " (" + gone.code + ")" : id));
    saveLocal(db); return { ok: true };
  },
  /* Settings are owner-only (whole section, incl. subscription + domains).
     A save can never wipe domains/charges/subscription unless the owner
     explicitly sends a new subscription. */
  async saveSettings(settings) {
    if (MODE === "live") return api("saveSettings", { settings }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const mv = validateMarketing(settings.marketing || db.settings.marketing);
    if (!mv.ok) throw errStatus(mv.message, 400);
    const changed = Object.keys(settings).filter(k =>
      JSON.stringify(settings[k]) !== JSON.stringify(db.settings[k]));
    const subBefore = db.settings.subscription || {};
    db.settings = defaultSettings({ ...db.settings, ...settings,
      subscription: settings.subscription || db.settings.subscription,
      domains: db.settings.domains || settings.domains || [],
      domainCharges: db.settings.domainCharges || settings.domainCharges || [] });
    const subAfter = db.settings.subscription || {};
    logAuditDemo(db, actor, "settings.save", "settings",
      "Changed: " + (changed.join(", ") || "nothing") +
      (subBefore.active_until !== subAfter.active_until
        ? "; plan date " + (subBefore.active_until || "—") +
          " → " + (subAfter.active_until || "—") : ""));
    saveLocal(db); return { ok: true, settings: db.settings };
  },
  async setOrderStatus(id, status) {
    if (MODE === "live") return api("setOrderStatus", { id, status }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["orders","sales","staff","manager"]);
    const o = db.orders.find(x => x.id === id);
    const from = o ? o.status : "";
    if (o) { o.status = status; o.handledBy = actor.email;
             o.handledAt = new Date().toISOString();
             o.timeline = [...(o.timeline || []),
               { status, at: o.handledAt, by: actor.email }]; }
    if (o) logAuditDemo(db, actor, "order.status", o.id,
      "Order " + o.id + " status " + from + " → " + status);
    saveLocal(db); return { ok: true };
  },
  async addTeamNote(note) {
    if (MODE === "live") return api("addTeamNote", { note }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["support","orders","staff","manager"]);
    note.id = "TEAM-" + Date.now().toString(36).toUpperCase();
    note.createdAt = new Date().toISOString();
    db.teamNotes.unshift(note);
    logAuditDemo(db, actor, "team.note", note.id,
      "Team note by " + (note.author || actor.email) + ": " +
      String(note.text || "").slice(0, 120));
    saveLocal(db); return { ok: true };
  },
  async markMessageRead(id) {
    if (MODE === "live") return api("markMessageRead", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["support","orders","staff","manager"]);
    const m = db.messages.find(x => x.id === id);
    if (m) { m.read = true;
      logAuditDemo(db, actor, "message.read", m.id,
        "Marked message from " + m.name + " as read"); }
    saveLocal(db); return { ok: true };
  },
  /* CSV export / report generation run in the browser; record them in the audit log. */
  async logClientAudit(auditAction, target, details) {
    const allowed = ["orders.export", "report.generate", "orders.demo_cleared",
      "customers.export", "products.export", "orders.invoice",
      "analytics.view", "analytics.demo_cleared"];
    if (!allowed.includes(auditAction))
      throw errStatus("That audit action cannot be recorded from the browser.", 403);
    if (MODE === "live") return api("logClientAudit", { auditAction, target, details }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["sales","manager"]);
    logAuditDemo(db, actor, auditAction, String(target || "").slice(0, 120),
      String(details || "").slice(0, 500));
    saveLocal(db); return { ok: true };
  },
  async clearDemoOrders() {
    if (MODE === "live") return { ok: true, removed: 0 };
    const db = loadLocal();
    const actor = requireAdmin(db);
    const before = db.orders.length;
    db.orders = db.orders.filter(o => !String(o.id).startsWith("demo-order-"));
    db.demoOrdersSeeded = true;
    logAuditDemo(db, actor, "orders.demo_cleared", "orders",
      "Cleared " + (before - db.orders.length) + " orders");
    saveLocal(db); return { ok: true, removed: before - db.orders.length };
  },
  async replyMessage(id, text) {
    if (MODE === "live") return api("replyMessage", { id, text }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["support","orders","staff","manager"]);
    const m = db.messages.find(x => x.id === id);
    if (!m) throw errStatus("Message not found.", 404);
    text = String(text || "").trim().slice(0, 2000);
    if (!text) throw errStatus("Reply text is required.", 400);
    m.reply = { text, by: actor.email, at: new Date().toISOString() };
    m.read = true;
    logAuditDemo(db, actor, "message.reply", m.id,
      "Replied to " + m.name + ": " + text.slice(0, 120));
    saveLocal(db); return { ok: true };
  },
  /* ---- Categories (colleague-allowed; rename cascades to products) ---- */
  async saveCategory(category) {
    if (MODE === "live") return api("saveCategory", { category }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const name = String((category && category.name) || "").trim().slice(0, 80);
    if (!name) throw errStatus("Category name is required.", 400);
    const existing = category.id
      ? db.categories.find(c => c.id === category.id) : null;
    if (db.categories.some(c => c !== existing &&
        c.name.toLowerCase() === name.toLowerCase()))
      throw errStatus("A category with this name already exists.", 409);
    if (existing) {
      const oldName = existing.name;
      existing.name = name;
      existing.nameAr = String(category.nameAr || "").slice(0, 80);
      let moved = 0;
      if (oldName !== name)
        for (const p of db.products)
          if (p.category === oldName) { p.category = name; moved++; }
      logAuditDemo(db, actor,
        oldName !== name ? "category.rename" : "category.edit", name,
        oldName !== name
          ? "Category renamed " + oldName + " → " + name +
            " (" + moved + " products updated)"
          : "Category edited: " + name);
      saveLocal(db); return { ok: true, category: existing, categories: db.categories };
    }
    const rec = { id: uid("CAT"), name,
      nameAr: String(category.nameAr || "").slice(0, 80),
      sort: db.categories.length };
    db.categories.push(rec);
    logAuditDemo(db, actor, "category.create", name, "Category added: " + name);
    saveLocal(db); return { ok: true, category: rec, categories: db.categories };
  },
  async deleteCategory(id) {
    if (MODE === "live") return api("deleteCategory", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const cat = db.categories.find(c => c.id === id);
    if (!cat) throw errStatus("Category not found.", 404);
    const used = db.products.filter(p => p.category === cat.name).length;
    if (used) throw errStatus("Cannot delete — " + used +
      " product(s) still use this category. Move them first.", 409);
    db.categories = db.categories.filter(c => c.id !== id);
    db.categories.forEach((c, i) => c.sort = i);
    logAuditDemo(db, actor, "category.delete", cat.name,
      "Category deleted: " + cat.name);
    saveLocal(db); return { ok: true, categories: db.categories };
  },
  async reorderCategories(ids) {
    if (MODE === "live") return api("reorderCategories", { ids }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const byId = new Map(db.categories.map(c => [c.id, c]));
    const ordered = (ids || []).map(id => byId.get(id)).filter(Boolean);
    for (const c of db.categories) if (!ordered.includes(c)) ordered.push(c);
    ordered.forEach((c, i) => c.sort = i);
    db.categories = ordered;
    logAuditDemo(db, actor, "category.reorder", "categories",
      "Category order: " + ordered.map(c => c.name).join(" → "));
    saveLocal(db); return { ok: true, categories: db.categories };
  },
  /* ---- Coupons (colleague-allowed) ---- */
  async saveCoupon(coupon) {
    if (MODE === "live") return api("saveCoupon", { coupon }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["sales","manager"]);
    const c = coupon || {};
    const code = String(c.code || "").trim().toUpperCase().slice(0, 40);
    const type = c.type === "fixed" ? "fixed" : "percent";
    const value = Number(c.value);
    if (!code || !(value > 0))
      throw errStatus("Coupon code and a value above 0 are required.", 400);
    if (type === "percent" && value > 100)
      throw errStatus("Percent coupon cannot be above 100%.", 400);
    const existing = c.id ? db.coupons.find(x => x.id === c.id) : null;
    if (db.coupons.some(x => x !== existing &&
        String(x.code).toUpperCase() === code))
      throw errStatus("A coupon with this code already exists.", 409);
    const rec = { id: existing ? existing.id : uid("CPN"), code, type, value,
      expiry: c.expiry || "", usageLimit: Number(c.usageLimit) || 0,
      usedCount: existing ? Number(existing.usedCount || 0) : 0,
      active: c.active !== false, minSubtotal: Number(c.minSubtotal) || 0,
      createdAt: existing ? existing.createdAt : new Date().toISOString() };
    if (existing) Object.assign(existing, rec); else db.coupons.unshift(rec);
    logAuditDemo(db, actor, existing ? "coupon.edit" : "coupon.create", code,
      (existing ? "Coupon edited: " : "Coupon created: ") + code + " (" +
      (type === "percent" ? value + "%" : value + " off") +
      (rec.expiry ? ", expires " + rec.expiry : "") +
      (rec.usageLimit ? ", limit " + rec.usageLimit : "") +
      (rec.minSubtotal ? ", min subtotal " + rec.minSubtotal : "") + ")");
    saveLocal(db); return { ok: true, coupon: rec, coupons: db.coupons };
  },
  async deleteCoupon(id) {
    if (MODE === "live") return api("deleteCoupon", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["sales","manager"]);
    const gone = db.coupons.find(c => c.id === id);
    if (!gone) throw errStatus("Coupon not found.", 404);
    db.coupons = db.coupons.filter(c => c.id !== id);
    logAuditDemo(db, actor, "coupon.delete", gone.code,
      "Coupon deleted: " + gone.code + " (used " + (gone.usedCount || 0) + " times)");
    saveLocal(db); return { ok: true, coupons: db.coupons };
  },
  /* ---- Inventory / bulk / duplicate / featured (colleague-allowed) ---- */
  async adjustInventory(id, stock, reason) {
    if (MODE === "live") return api("adjustInventory", { id, stock, reason }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","staff","manager"]);
    const p = db.products.find(x => x.id === id);
    if (!p) throw errStatus("Product not found.", 404);
    const next = Math.max(0, Math.floor(Number(stock)));
    if (!Number.isFinite(next)) throw errStatus("Stock must be a number.", 400);
    const old = Number(p.stock || 0);
    p.stock = next;
    logAuditDemo(db, actor, "inventory.adjust", p.code,
      p.name + " stock " + old + " → " + next +
      (reason ? " — reason: " + String(reason).slice(0, 200) : ""));
    saveLocal(db); return { ok: true, product: p };
  },
  async bulkEditProducts(ids, changes) {
    if (MODE === "live") return api("bulkEditProducts", { ids, changes }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const ch = changes || {};
    const targets = db.products.filter(p => (ids || []).includes(p.id));
    if (!targets.length) throw errStatus("Select at least one product.", 400);
    const applied = [];
    for (const p of targets) {
      if (ch.price !== undefined && ch.price !== "" && Number(ch.price) > 0) {
        if (Number(p.price) !== Number(ch.price))
          applied.push(p.code + " price " + p.price + " → " + Number(ch.price));
        p.price = Number(ch.price);
      }
      if (ch.stock !== undefined && ch.stock !== "" && Number.isFinite(Number(ch.stock))) {
        if (Number(p.stock) !== Number(ch.stock))
          applied.push(p.code + " stock " + p.stock + " → " + Number(ch.stock));
        p.stock = Math.max(0, Math.floor(Number(ch.stock)));
      }
      if (ch.active !== undefined) p.active = !!ch.active;
      if (ch.category) p.category = ch.category;
      if (ch.featured !== undefined) p.featured = !!ch.featured;
    }
    logAuditDemo(db, actor, "product.bulk", targets.map(p => p.code).join(","),
      "Bulk edit on " + targets.length + " products" +
      (applied.length ? ": " + applied.join("; ") : ""));
    saveLocal(db); return { ok: true, updated: targets.length };
  },
  async duplicateProduct(id) {
    if (MODE === "live") return api("duplicateProduct", { id }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const src = db.products.find(p => p.id === id);
    if (!src) throw errStatus("Product not found.", 404);
    const copy = JSON.parse(JSON.stringify(src));
    copy.id = uid("p").toLowerCase();
    let code = src.code + "-COPY", n = 2;
    while (db.products.some(p => p.code === code)) code = src.code + "-COPY" + n++;
    copy.code = code;
    copy.name = src.name + " (copy)";
    copy.featured = false;
    db.products.unshift(copy);
    logAuditDemo(db, actor, "product.duplicate", code,
      "Duplicated " + src.name + " (" + src.code + ") → " + code);
    saveLocal(db); return { ok: true, product: copy };
  },
  async toggleFeatured(id, featured) {
    if (MODE === "live") return api("toggleFeatured", { id, featured }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const p = db.products.find(x => x.id === id);
    if (!p) throw errStatus("Product not found.", 404);
    p.featured = featured === undefined ? !p.featured : !!featured;
    logAuditDemo(db, actor, "product.featured", p.code,
      p.name + (p.featured ? " marked featured ★" : " unmarked featured"));
    saveLocal(db); return { ok: true, product: p };
  },
  /* ---- Customers + media (colleague-allowed) ---- */
  async listCustomers() {
    if (MODE === "live") return api("listCustomers", {}, true);
    const db = loadLocal();
    requireJob(db, ["support","orders","sales","manager"]);
    return { customers: mergeCustomers(db.customers, db.orders) };
  },
  async listMedia() {
    if (MODE === "live") return api("listMedia", {}, true);
    const db = loadLocal();
    requireJob(db, ["products","manager"]);
    return { media: mediaListOf(db.products, db.settings) };
  },
  async deleteMedia(url) {
    if (MODE === "live") return api("deleteMedia", { url }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["products","manager"]);
    const item = mediaListOf(db.products, db.settings).find(m => m.url === url);
    if (item && item.usedBy.length)
      throw errStatus("This media is still used by " + item.usedBy.join(", ") +
        " — remove it from the product first.", 409);
    if (!isUploadedMedia(url))
      throw errStatus("Only uploaded media can be deleted here; linked URLs are just listed.", 400);
    /* Demo uploads live inside the product/settings record itself, so an
       unreferenced upload has nothing stored to remove. */
    logAuditDemo(db, actor, "media.delete", String(url).slice(0, 80),
      "Deleted unused uploaded media");
    saveLocal(db); return { ok: true };
  },
  /* Upload a file: live -> Netlify Blobs via function; demo -> data URL. Returns URL string. */
  async uploadFile(file, kind) {
    if (kind === "video" && file.size > MAX_VIDEO_MB * 1024 * 1024)
      throw new Error(`Video is ${(file.size/1048576).toFixed(1)}MB — maximum is ${MAX_VIDEO_MB}MB per video. Please compress it or paste a TeraBox/YouTube/Drive link instead.`);
    const dataUrl = await new Promise((res, rej) => {
      const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(file);
    });
    if (MODE === "live") {
      const r = await api("upload", { name: file.name, contentType: file.type, dataUrl }, true);
      return r.url;
    }
    if (file.size > 3.5 * 1024 * 1024)
      throw new Error("This browser can only keep small files (under ~3.5MB). Paste a video link instead, or upload on the live site (up to 50MB).");
    return dataUrl;
  },
  /* ---- Visitor analytics (colleague-allowed; view is audit-logged) ---- */
  async analyticsData(days, audit) {
    if (MODE === "live") return api("analyticsData", { days: days || 30, audit: !!audit }, true);
    const db = loadLocal();
    const actor = requireJob(db, ["sales","manager"]);
    if (audit) {
      logAuditDemo(db, actor, "analytics.view", "visitors",
        "Viewed visitor analytics (last " + (days || 30) + " days)");
      saveLocal(db);
    }
    const analytics = normalizeAnalytics(db.analytics);
    return { analytics, demo: true,
      demoEventCount: analytics.events.filter(e => e.demo).length };
  },
  async clearDemoAnalytics() {
    if (MODE === "live") return api("clearDemoAnalytics", {}, true);
    const db = loadLocal();
    const actor = requireJob(db, ["manager"]);
    const before = normalizeAnalytics(db.analytics).events;
    const kept = before.filter(e => !e.demo);
    db.analytics = rebuildAnalytics(kept);
    db.analyticsSeeded = true; // never reseed sample visitor data
    logAuditDemo(db, actor, "analytics.demo_cleared", "visitors",
      "Cleared " + (before.length - kept.length) + " analytics events");
    saveLocal(db);
    return { ok: true, removed: before.length - kept.length };
  },
  /* ---- Domains panel ---- */
  async domainSearch(input, tld) {
    if (MODE === "live") return api("domainSearch", { domain: input, tld }, true);
    const db = loadLocal();
    const actor = requireOwner(db);
    const { name, tld: t, domain } = parseDomain(input, tld);
    const existing = (db.settings.domains || []).find(d => d.domain === domain && d.status !== "failed");
    const check = demoDomainCheck(name, t);
    const c = domainChargeFor(db.settings, check.price);
    logAuditDemo(db, actor, "domain.search", domain,
      "Searched " + domain + " — " + (check.available && !existing ? "available" : "unavailable") +
      ", $" + check.price + "/year");
    saveLocal(db);
    return { domain, name, tld: t, available: check.available && !existing,
             alreadyApplied: !!existing, pricePerYear: check.price,
             regularPrice: check.regularPrice, premium: !!check.premium, source: "demo",
             ...c, subscriptionActive: subscriptionActive(db.settings),
             note: existing ? "This domain is already applied to your store."
               : "Estimated availability and price — final confirmation at registration." +
                 (["ae","sa","qa","bh","om"].includes(t)
                   ? " ." + t + " is a country domain — the registry may ask for local documents." : "") };
  },
  async domainList() {
    if (MODE === "live") return api("domainList", {}, true);
    const db = loadLocal();
    requireOwner(db);
    return domainListOf(db.settings);
  },
  async domainApply(domainInput, tld, confirmExtra) {
    if (MODE === "live") {
      try { return await api("domainApply", { domain: domainInput, tld, confirmExtra: !!confirmExtra }, true); }
      catch (e) { throw e; }
    }
    const db = loadLocal();
    const actor = requireOwner(db);
    const settings = db.settings;
    settings.domains = settings.domains || [];
    settings.domainCharges = settings.domainCharges || [];
    if (!subscriptionActive(settings))
      throw new Error("This service is not active yet — please contact AdSpark Digital.");
    const { name, tld: t, domain } = parseDomain(domainInput, tld);
    let record = settings.domains.find(d => d.domain === domain && d.status !== "failed");
    if (record && record.status === "active")
      return { ok: true, alreadyActive: true, domain: record,
               chargeUSD: record.chargedUSD || 0, included: record.included, ...domainListOf(settings) };
    if (!record) {
      const check = demoDomainCheck(name, t);
      if (!check.available) throw new Error(domain + " is already taken. Try another name or ending.");
      if (check.premium)
        throw new Error(domain + " is a premium domain ($" + check.price + "). Premium domains cannot be registered automatically — pick a standard-price name.");
      const c = domainChargeFor(settings, check.price);
      if (c.chargeUSD > 0 && !confirmExtra) {
        const err = new Error(c.included
          ? "This domain costs $" + check.price + "/year; $" + c.chargeUSD + " extra will be recorded."
          : "Your included domain is already used. Extra domain: $" + check.price + "/year registration + $" + c.extraFeeUSD + " service fee = $" + c.chargeUSD + "/year will be recorded.");
        err.requiresConfirmation = true; err.chargeUSD = c.chargeUSD; err.included = c.included;
        throw err;
      }
      const now = new Date().toISOString();
      const step = (key, detail) => ({ step: key, status: "done", detail, at: now });
      record = { domain, name, tld: t, status: "active", included: c.included,
                 pricePerYear: check.price, extraFeeUSD: c.included ? 0 : c.extraFeeUSD,
                 chargedUSD: c.chargeUSD, mode: "demo", appliedAt: now,
                 renewsAt: new Date(Date.now() + 365 * 864e5).toISOString(),
                 steps: [
                   step("register", "Registration queued for " + domain + " ($" + check.price + "/year) — completes once your account is connected."),
                   step("contacts", "Registrant contact will be set from your store settings."),
                   step("dns", "DNS will point " + domain + " and www." + domain + " to this store automatically."),
                   step("netlify", "Domain will be attached to this store automatically."),
                   step("ssl", "Free SSL certificate will be issued automatically after DNS verifies."),
                 ] };
      settings.domains.unshift(record);
      if (c.chargeUSD > 0)
        settings.domainCharges.unshift({ domain, amountUSD: c.chargeUSD,
          reason: c.included ? "Included domain over allowance ($" + check.price + " - $" + c.allowanceUSD + ")"
                  : "Extra domain: $" + check.price + " registration + $" + c.extraFeeUSD + " service fee",
          status: "recorded", at: now });
      logAuditDemo(db, actor, "domain.apply", domain,
        "Applied " + domain + " (active)" +
        (record.chargedUSD ? ", $" + record.chargedUSD + "/year recorded" : ", $0 extra"));
      saveLocal(db);
    }
    return { ok: true, domain: record, chargeUSD: record.chargedUSD || 0,
             included: record.included, ...domainListOf(settings) };
  },
};

/* ---- Video link -> embed conversion (TeraBox / YouTube / Google Drive / direct mp4) ---- */
function videoEmbed(url) {
  if (!url) return null;
  url = url.trim();
  let m;
  if ((m = url.match(/terabox\.com\/(?:sharing\/link\?surl=|s\/)([A-Za-z0-9_-]+)/)) ||
      (m = url.match(/[?&]surl=([A-Za-z0-9_-]+)/))) {
    let surl = m[1];
    if (surl.startsWith("1") && surl.length > 5) surl = surl.slice(1); // share links prefix the id with "1"
    return { type: "iframe", src: "https://www.terabox.com/sharing/embed?surl=" + surl };
  }
  if ((m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/)))
    return { type: "iframe", src: "https://www.youtube.com/embed/" + m[1] };
  if ((m = url.match(/drive\.google\.com\/file\/d\/([A-Za-z0-9_-]+)/)))
    return { type: "iframe", src: "https://drive.google.com/file/d/" + m[1] + "/preview" };
  if (/\.mp4($|\?)/i.test(url) || url.startsWith("data:video") || url.includes("/.netlify/functions/api"))
    return { type: "video", src: url };
  return { type: "iframe", src: url };
}
function validateVideos(videos) {
  const list = (videos || []).filter(v => v && v.url);
  if (list.length > MAX_VIDEOS) throw new Error(`Maximum ${MAX_VIDEOS} videos per product. Please remove one.`);
  return list.slice(0, MAX_VIDEOS);
}

/* ---- i18n ---- */
const I18N = {
  en: { shop:"Shop", contact:"Contact", orderNow:"Order now", view:"View", all:"All", delivery:"Delivery",
    free:"FREE", subtotal:"Subtotal", total:"Total (pay on delivery)", qty:"Quantity", yourName:"Your name",
    address:"Delivery address", whatsapp:"WhatsApp number", emailOpt:"Email (optional)", notes:"Notes (optional)",
    placeOrder:"Place order — pay on delivery", orderDone:"Order received! We will confirm on WhatsApp shortly. Order no:",
    messageUs:"Send us a message", yourMessage:"Your message", send:"Send message", msgDone:"Message sent. We reply on WhatsApp.",
    whyUs:"Why shop with us", cod:"Cash on delivery", codP:"Pay at your door — cash or card on delivery.",
    fast:"Fast delivery", fastP:"Quick dispatch and careful packing on every order.",
    support:"WhatsApp support", supportP:"Real humans on WhatsApp, 7 days a week.",
    quality:"Checked quality", qualityP:"Every item is checked before it leaves us.",
    inStock:"in stock", outStock:"Out of stock", onlyLeft:"Only", left:"left",
    pausedT:"Store temporarily paused", pausedP:"This store is taking a short break. Please contact the owner on WhatsApp to order.",
    spin:"Spin to win", spinWin:"You won:", stamps:"Your stamp card", stampP:"Collect 7 stamps — your 8th drink is free. Show this screen in store.",
    addStamp:"Add a stamp (staff)", loyaltyT:"O7 Loyalty Club", loyaltyP:"Spin the wheel for a treat — one spin per day — and collect stamps with every drink.",
    required:"Please fill name, address and WhatsApp number.", photo:"Photo", video:"Video",
    account:"Account", login:"Log in", register:"Create account", logout:"Log out",
    password:"Password", email:"Email", myOrders:"My orders", noOrders:"No orders yet.",
    welcome:"Welcome", guestNote:"Guest checkout still works — an account just saves your details and order history.",
    accountDone:"Account created — welcome!", loggedInAs:"Logged in as", orderNo:"Order" },
  ar: { shop:"المتجر", contact:"تواصل معنا", orderNow:"اطلب الآن", view:"عرض", all:"الكل", delivery:"التوصيل",
    free:"مجاني", subtotal:"المجموع الفرعي", total:"الإجمالي (الدفع عند الاستلام)", qty:"الكمية", yourName:"اسمك",
    address:"عنوان التوصيل", whatsapp:"رقم الواتساب", emailOpt:"البريد الإلكتروني (اختياري)", notes:"ملاحظات (اختياري)",
    placeOrder:"تأكيد الطلب — الدفع عند الاستلام", orderDone:"تم استلام طلبك! سنؤكد عبر واتساب قريباً. رقم الطلب:",
    messageUs:"أرسل لنا رسالة", yourMessage:"رسالتك", send:"إرسال الرسالة", msgDone:"تم إرسال الرسالة. نرد عبر واتساب.",
    whyUs:"لماذا تتسوق معنا", cod:"الدفع عند الاستلام", codP:"ادفع عند بابك — نقداً أو بالبطاقة عند الاستلام.",
    fast:"توصيل سريع", fastP:"شحن سريع وتغليف بعناية لكل طلب.",
    support:"دعم واتساب", supportP:"فريق حقيقي على واتساب، 7 أيام في الأسبوع.",
    quality:"جودة مضمونة", qualityP:"نفحص كل منتج قبل إرساله إليك.",
    inStock:"متوفر", outStock:"نفدت الكمية", onlyLeft:"تبقى", left:"فقط",
    pausedT:"المتجر متوقف مؤقتاً", pausedP:"هذا المتجر في استراحة قصيرة. يرجى التواصل مع المالك عبر واتساب للطلب.",
    spin:"أدر العجلة واربح", spinWin:"لقد ربحت:", stamps:"بطاقة الطوابع", stampP:"اجمع 7 طوابع — مشروبك الثامن مجاناً. أظهر هذه الشاشة في المتجر.",
    addStamp:"إضافة طابع (للموظفين)", loyaltyT:"نادي ولاء O7", loyaltyP:"أدر العجلة لتربح هدية — محاولة واحدة في اليوم — واجمع الطوابع مع كل مشروب.",
    required:"يرجى ملء الاسم والعنوان ورقم الواتساب.", photo:"صورة", video:"فيديو",
    account:"حسابي", login:"تسجيل الدخول", register:"إنشاء حساب", logout:"تسجيل الخروج",
    password:"كلمة المرور", email:"البريد الإلكتروني", myOrders:"طلباتي", noOrders:"لا توجد طلبات بعد.",
    welcome:"مرحباً", guestNote:"يمكنك الطلب كضيف أيضاً — الحساب يحفظ بياناتك وسجل طلباتك فقط.",
    accountDone:"تم إنشاء الحساب — مرحباً بك!", loggedInAs:"مسجل الدخول باسم", orderNo:"طلب" },
};
/* Bank-transfer-only stores (CFG.paymentMode): no COD wording anywhere. */
if (CFG.paymentMode === "bank-transfer") {
  Object.assign(I18N.en, { total:"Total (bank transfer)", placeOrder:"Place order — bank transfer",
    orderDone:"Order received! Send your name, order, location, contact number and the white payment receipt in ONE WhatsApp message to confirm. Order no:",
    cod:"Bank transfer only", codP:"Payment by bank transfer (IBAN or bank transfer) in full before dispatch. No cash on delivery, no deposits.",
    supportP:"Real humans on WhatsApp, Saturday to Thursday. Closed Friday and official holidays." });
  Object.assign(I18N.ar, { total:"الإجمالي (الدفع تحويل بنكي)", placeOrder:"تأكيد الطلب — الدفع تحويل بنكي",
    orderDone:"تم استلام طلبك! أرسل اسمك وطلبك ومكانك ورقم تواصل واشعار الدفع الابيض في رسالة واتساب واحدة فقط للتأكيد. رقم الطلب:",
    cod:"الدفع تحويل بنكي فقط", codP:"الدفع تحويل بنكي (رقم ايبان أو بنكك سوداني) كاملاً قبل الشحن. لا يوجد دفع عند الاستلام ولا عربون.",
    supportP:"فريق حقيقي على واتساب من السبت إلى الخميس. الجمعة والعطلات الرسمية متوقفين عن العمل." });
}
let LANG = localStorage.getItem("lang-" + CFG.slug) || "en";
const t = k => (I18N[LANG] && I18N[LANG][k]) || I18N.en[k] || k;
function money(n, settings) {
  const cur = LANG === "ar" ? CFG.currencyAr : CFG.currency;
  const dec = ["BHD","OMR"].includes(CFG.currency) ? 3 : 0;
  return Number(n).toFixed(dec) + " " + cur;
}
/* Price 0 = price not published: show "Price on request" instead of 0.
   Ordering still works; the store confirms the price on WhatsApp. */
function priceLabel(p) {
  return Number(p && p.price) > 0 ? money(p.price)
    : "Price on request | السعر عند الطلب";
}
function moneyOrRequest(amount, base) {
  return Number(base) > 0 ? money(amount)
    : "Price on request | السعر عند الطلب";
}
function esc(s) { return String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function toast(msg) {
  let el = document.querySelector(".toast");
  if (!el) { el = document.createElement("div"); el.className = "toast"; document.body.appendChild(el); }
  el.textContent = msg; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 4200);
}
function subscriptionActive(settings) {
  const sub = settings && settings.subscription;
  if (!sub || !sub.active_until) return true;
  return new Date(sub.active_until + "T23:59:59") >= new Date();
}

/* ================= Storefront: customer feedback + live refresh =================
   Injected on home + product pages (never admin): approved feedback shows as
   testimonials, the form auto-submits to the server and appears in
   Admin -> Feedback. Product/price/stock edits by the team reflect here by
   polling the store data; the page refreshes itself only when nothing is
   being typed, so a customer mid-order is never interrupted. */
const FB_TEXT = {
  en: { title: "Customer feedback", sub: "آراء عملائنا", none: "No feedback yet — be the first to share yours.",
        name: "Your name", product: "Product (optional)", general: "General feedback",
        msg: "Your feedback", send: "Send feedback", thanks: "Thank you! Your feedback was sent ✓",
        rating: "Your rating", required: "Please add your name, stars and feedback." },
  ar: { title: "آراء العملاء", sub: "Customer feedback", none: "لا توجد آراء بعد — كن أول من يشارك رأيه.",
        name: "اسمك", product: "المنتج (اختياري)", general: "رأي عام",
        msg: "رأيك", send: "إرسال الرأي", thanks: "شكراً لك! تم إرسال رأيك ✓",
        rating: "تقييمك", required: "يرجى إضافة الاسم والنجوم والرأي." },
};
function starsHTML(n) {
  n = Math.max(0, Math.min(5, Math.round(Number(n) || 0)));
  return "★".repeat(n) + "☆".repeat(5 - n);
}
function initFeedbackSection() {
  if (typeof document === "undefined" || typeof location === "undefined") return;
  const path = location.pathname;
  if (/admin\.html$/.test(path)) return;
  const isHome = /(^|\/)(index\.html)?$/.test(path);
  const isProduct = /product\.html$/.test(path);
  if (!isHome && !isProduct) return;
  if (document.getElementById("feedbackSec")) return;
  const tx = FB_TEXT[LANG === "ar" ? "ar" : "en"];
  const sec = document.createElement("section");
  sec.id = "feedbackSec";
  sec.setAttribute("aria-label", tx.title);
  sec.style.cssText = "max-width:1100px;margin:44px auto;padding:0 18px";
  sec.innerHTML = `
    <h2 style="text-align:center;margin-bottom:4px">⭐ ${esc(tx.title)}</h2>
    <p style="text-align:center;opacity:.75;margin-bottom:20px" lang="${LANG === "ar" ? "en" : "ar"}">${esc(tx.sub)}</p>
    <div id="fbList" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;margin-bottom:24px"></div>
    <form id="fbForm" style="max-width:560px;margin:0 auto;border:1px solid rgba(0,0,0,.12);border-radius:16px;padding:20px">
      <div class="fld"><label>${esc(tx.name)} *</label><input id="fbName" required autocomplete="name"></div>
      <div class="fld"><label>${esc(tx.rating)} *</label>
        <div id="fbStars" role="radiogroup" aria-label="${esc(tx.rating)}" style="font-size:1.7rem;line-height:1;cursor:pointer;color:#e8a020"></div></div>
      <div class="fld"><label>${esc(tx.product)}</label><select id="fbProduct"></select></div>
      <div class="fld"><label>${esc(tx.msg)} *</label><textarea id="fbMsg" rows="3" required></textarea></div>
      <button class="btn accent" type="submit" style="width:100%">${esc(tx.send)}</button>
      <p id="fbDone" style="display:none;text-align:center;margin-top:12px;font-weight:700"></p>
    </form>`;
  const footer = document.querySelector("footer");
  if (footer && footer.parentNode) footer.parentNode.insertBefore(sec, footer);
  else document.body.appendChild(sec);
  let rating = 5;
  const starsBox = sec.querySelector("#fbStars");
  const drawStars = () => {
    starsBox.innerHTML = [1, 2, 3, 4, 5].map(n =>
      `<span data-star="${n}" role="radio" aria-checked="${n === rating}" tabindex="0"
        style="opacity:${n <= rating ? 1 : .3}">★</span>`).join("");
  };
  drawStars();
  starsBox.addEventListener("click", e => {
    const s = e.target.closest("[data-star]");
    if (s) { rating = Number(s.dataset.star); drawStars(); }
  });
  const renderList = list => {
    const box = sec.querySelector("#fbList");
    box.innerHTML = (list && list.length) ? list.slice(0, 9).map(f => `
      <div style="border:1px solid rgba(0,0,0,.1);border-radius:14px;padding:16px">
        <div style="color:#e8a020;font-size:1.05rem">${starsHTML(f.rating)}</div>
        <p style="margin:8px 0">${esc(f.message)}</p>
        <b>${esc(f.name)}</b>${f.productName ? `<br><small>${esc(f.productName)}</small>` : ""}
      </div>`).join("")
      : `<p style="text-align:center;opacity:.75;grid-column:1/-1">${esc(tx.none)}</p>`;
  };
  const fillProducts = products => {
    const sel = sec.querySelector("#fbProduct");
    const pid = new URLSearchParams(location.search).get("id") || "";
    sel.innerHTML = `<option value="">${esc(tx.general)}</option>` +
      (products || []).filter(p => p.active !== false).map(p =>
        `<option value="${esc(p.id)}" ${p.id === pid ? "selected" : ""}>${esc(p.name)}</option>`).join("");
  };
  fillProducts(CFG.products);
  renderList([]);
  const refreshFeedback = () => Store.getStore().then(d => {
    renderList(d.feedback || []);
    fillProducts(d.products);
  }).catch(() => {});
  refreshFeedback();
  /* Approved feedback appears on the storefront by itself (no reload). */
  setInterval(() => { if (!document.hidden) refreshFeedback(); }, 15000);
  sec.querySelector("#fbForm").addEventListener("submit", async ev => {
    ev.preventDefault();
    const name = sec.querySelector("#fbName").value.trim();
    const message = sec.querySelector("#fbMsg").value.trim();
    if (!name || !message || !rating) { toast(tx.required); return; }
    try {
      await Store.submitFeedback({ name, rating, message,
        productId: sec.querySelector("#fbProduct").value || "" });
      const done = sec.querySelector("#fbDone");
      done.textContent = tx.thanks; done.style.display = "block";
      ev.target.reset(); rating = 5; drawStars();
      toast(tx.thanks);
    } catch (e) { toast(e.message); }
  });
}
/* Live refresh: poll store data; reload only when the customer is not typing
   and no order/modal form is open with filled fields. */
let LIVE_STORE_HASH = "";
function storefrontBusy() {
  const a = document.activeElement;
  if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.value) return true;
  return [...document.querySelectorAll("input,textarea")]
    .some(el => el.value && !["hidden", "number", "checkbox", "radio"].includes(el.type) &&
      el.offsetParent !== null);
}
async function pollStorefront() {
  if (document.hidden || MODE !== "live") return;
  try {
    const d = await api("getStore");
    const hash = JSON.stringify([d.products, d.settings, d.feedback]);
    if (!LIVE_STORE_HASH) { LIVE_STORE_HASH = hash; return; }
    if (hash !== LIVE_STORE_HASH && !storefrontBusy()) location.reload();
  } catch (e) { /* next poll retries */ }
}
function initStorefrontLive() {
  if (typeof document === "undefined" || typeof location === "undefined") return;
  if (/admin\.html$/.test(location.pathname)) return;
  initFeedbackSection();
  detectMode().then(d => {
    LIVE_STORE_HASH = JSON.stringify([d.products, d.settings, d.feedback || []]);
  }).catch(() => {});
  setInterval(pollStorefront, 30000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pollStorefront();
  });
}
if (typeof document !== "undefined") {
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", initStorefrontLive);
  else initStorefrontLive();
}

/* placeholderWaGuard: never show a fake WhatsApp number as real.
   Until the owner sets a real number in Settings, WhatsApp buttons go to
   the contact page and the placeholder number is not displayed. */
(function placeholderWaGuard(){
  if (typeof document === "undefined") return;
  const run = () => {
    try {
      const wa = String((typeof SETTINGS !== "undefined" && SETTINGS.whatsapp) || CFG.whatsapp || "");
      if (!/0{6,}/.test(wa)) return;
      document.querySelectorAll('a[href*="wa.me/"]').forEach(a => {
        if (/0{6,}/.test(a.href)) { a.href = "contact.html"; a.removeAttribute("target"); }
      });
      document.querySelectorAll(".wa-num").forEach(el => { el.textContent = "— message us via the contact page"; });
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const hits = [];
      while (walker.nextNode()) if (/\+?\d*0{6,}\d*/.test(walker.currentNode.nodeValue)) hits.push(walker.currentNode);
      hits.forEach(n => { n.nodeValue = n.nodeValue.replace(/\+?\d*0{6,}\d*/g, "via contact page"); });
    } catch (e) {}
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", () => setTimeout(run, 600));
  else setTimeout(run, 600);
})();
