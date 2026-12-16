function __annMix(){var en=SETTINGS.announcement||"",ar=SETTINGS.announcementAr||"";var mixed=function(s){return /[A-Za-z]/.test(s)&&/[\u0600-\u06FF]/.test(s)};if(mixed(en)&&mixed(ar))return LANG==="ar"?ar:en;if(en&&ar&&en!==CFG.announcement)return LANG==="ar"?ar+" | "+en:en+" | "+ar;return LANG==="ar"?CFG.announcementAr:CFG.announcement;}
/* Bloom & Wrap storefront — "Pastel Bloom & Wrap Pop" design.
   Data layer unchanged: assets/store.js (Store / detectMode / I18N / money / esc / toast). */
let PRODUCTS = [], SETTINGS = CFG.settings, FILTER = "All", CURRENT = null, QTY = 1;
const $ = s => document.querySelector(s);

/* Extra copy for the bespoke sections (core strings stay in store.js I18N). */
const MOON = {
  en: { brandSub:"Bahrain · flowers & cakes", categories:"Categories", eyebrow:"Say it with flowers",
    heroSub:"Bouquets and cakes for every occasion — delivery all over Bahrain. WhatsApp to order.",
    shopNow:"Shop bouquets 💐", askWa:"Ask on WhatsApp", cdSub:"Free delivery on orders over 20 BHD",
    cdBefore:"Same-day cutoff in", cdAfter:"Order now — same-day delivery resumes tomorrow before 6 PM",
    statFee:"BHD delivery", statFree:"BHD = free delivery", statCod:"pay at your door",
    sameDay:"Same-day delivery", loved:"Loved in Bahrain", pickMood:"Pick your mood", catTitle:"Shop by category",
    catSkin:"Bouquets", catSkinSub:"Fresh bouquets", catCake + Flowers:"Cake + Flowers", catCake + FlowersSub:"Combos for occasions",
    catSelf:"Custom Cakes", catSelfSub:"Custom celebration cakes", freshPicks:"Fresh picks", shopTitle:"Our bouquet picks",
    shopSub:"Tap a product to order — we confirm on WhatsApp and deliver today.",
    easy:"Easy as 1-2-3", howTitle:"How ordering works",
    step1T:"Pick your favourites", step1P:"Choose a product, add your name, address and WhatsApp number. No account needed.",
    step2T:"We confirm on WhatsApp", step2P:"A real human confirms your order and delivery time — same day if you order before 6 PM.",
    step3T:"Pay at your door", step3P:"Cash or card on delivery. Free delivery on orders over 20 BHD.",
    whyEyebrow:"The Bloom & Wrap promise", ctaTitle:"Need it today? 💐",
    ctaP:"Message us on WhatsApp and we'll help you pick — then deliver it the same day, anywhere in Bahrain.",
    chatNow:"Chat now", sayHello:"Say hello",
    contactP:"Questions about a product, a gift, or your delivery? Send a message here or reach us faster on WhatsApp.",
    footTag:"Say it with flowers — delivery all over Bahrain.",
    footHours:"Same-day orders before 6 PM", orderNote:"We confirm every order on WhatsApp before dispatch.",
    sale:"SALE", newBadge:"NEW", off:"OFF" },
  ar: { brandSub:"البحرين · توصيل اليوم", categories:"الفئات", eyebrow:"قلها بالورد",
    heroSub:"منتجات العناية بالبشرة والمكياج والعناية الذاتية — اطلبي قبل 6 مساءً ونوصلها إلى بابك في نفس اليوم. ادفعي نقداً أو بالبطاقة عند الاستلام.",
    shopNow:"تسوّقي الآن ✨", askWa:"اسألي عبر واتساب", cdSub:"توصيل مجاني للطلبات فوق 20 دينار",
    cdBefore:"يتبقى على انتهاء توصيل اليوم", cdAfter:"اطلبي الآن — توصيل نفس اليوم يعود غداً قبل 6 مساءً",
    statFee:"دينار للتوصيل", statFree:"دينار = توصيل مجاني", statCod:"الدفع عند بابك",
    sameDay:"توصيل في نفس اليوم", loved:"محبوب في البحرين", pickMood:"اختاري مزاجك", catTitle:"تسوّقي حسب الفئة",
    catSkin:"العناية بالبشرة", catSkinSub:"نضارة وترطيب", catCake + Flowers:"المكياج", catCake + FlowersSub:"ألوان لكل يوم",
    catSelf:"العناية الذاتية", catSelfSub:"استرخي واشحني طاقتك", freshPicks:"اختيارات جديدة", shopTitle:"رف التألق اليوم",
    shopSub:"اضغطي على منتج للطلب — نؤكد عبر واتساب ونوصّل اليوم.",
    easy:"سهل في 3 خطوات", howTitle:"كيف يعمل الطلب",
    step1T:"اختاري مفضلاتك", step1P:"اختاري منتجاً وأضيفي اسمك وعنوانك ورقم الواتساب. بدون حساب.",
    step2T:"نؤكد عبر واتساب", step2P:"شخص حقيقي يؤكد طلبك ووقت التوصيل — في نفس اليوم إذا طلبت قبل 6 مساءً.",
    step3T:"ادفعي عند بابك", step3P:"نقداً أو بالبطاقة عند الاستلام. توصيل مجاني فوق 20 دينار.",
    whyEyebrow:"وعدنا", ctaTitle:"تحتاجينه اليوم؟ 💐",
    ctaP:"راسلينا عبر واتساب وسنساعدك في الاختيار — ثم نوصّله في نفس اليوم إلى أي مكان في البحرين.",
    chatNow:"تحدثي الآن", sayHello:"قولي مرحباً",
    contactP:"أسئلة عن منتج أو هدية أو توصيلك؟ أرسلي رسالة هنا أو تواصلي أسرع عبر واتساب.",
    footTag:"أساسيات الجمال ونمط الحياة، تُوصَل في نفس اليوم بالبحرين.",
    footHours:"طلبات نفس اليوم قبل 6 مساءً", orderNote:"نؤكد كل طلب عبر واتساب قبل الإرسال.",
    sale:"تخفيض", newBadge:"جديد", off:"خصم" },
};
const mt = k => (MOON[LANG] && MOON[LANG][k]) || MOON.en[k] || k;
const CAT_ICON = { "Bouquets":"🧴", "Cake + Flowers":"💄", "Custom Cakes":"🛁" };

function applyLang() {
  document.documentElement.lang = LANG;
  document.documentElement.dir = LANG === "ar" ? "rtl" : "ltr";
  localStorage.setItem("lang-" + CFG.slug, LANG);
  $("#langBtn").textContent = LANG === "ar" ? "English" : "العربية";
  $("#brandName").textContent = LANG === "ar" ? CFG.brandAr : CFG.brand;
  $("#announce").textContent = __annMix();
  $("#heroTitle").textContent = LANG === "ar" ? CFG.brandAr : CFG.brand;
  $("#heroTag").textContent = LANG === "ar" ? CFG.taglineAr : CFG.tagline;
  document.querySelectorAll("[data-i18n]").forEach(el => el.textContent = t(el.dataset.i18n));
  document.querySelectorAll("[data-bloom]").forEach(el => el.textContent = mt(el.dataset.bloom));
  renderChips(); renderGrid(); renderLoyalty(); tickCountdown();
}
function deliveryFee(subtotal) {
  const fee = Number(SETTINGS.deliveryFee ?? CFG.deliveryFee);
  const freeAbove = Number(SETTINGS.freeAbove ?? CFG.freeAbove);
  return subtotal >= freeAbove ? 0 : fee;
}
function renderChips() {
  const cats = ["All", ...new Set(PRODUCTS.map(p => p.category).filter(Boolean))];
  $("#chips").innerHTML = cats.map(c =>
    `<button class="chip ${FILTER === c ? "on" : ""}" onclick="setFilter('${esc(c)}')">${c === "All" ? "💐 " + t("all") : (CAT_ICON[c] ? CAT_ICON[c] + " " : "") + esc(c)}</button>`).join("");
}
function setFilter(c) { FILTER = c; renderChips(); renderGrid(); }
function productName(p) { return LANG === "ar" && p.nameAr ? p.nameAr : p.name; }
function badgesFor(p) {
  const out = [];
  if (PRODUCTS.indexOf(p) === 0) out.push(`<span class="pill pill-new">✨ ${mt("newBadge")}</span>`);
  if (p.oldPrice && p.oldPrice > p.price) {
    const pct = Math.round((1 - p.price / p.oldPrice) * 100);
    out.push(`<span class="pill pill-sale">🏷️ ${mt("sale")} −${pct}%</span>`);
  }
  out.push(`<span class="pill pill-mint">🛵 ${mt("sameDay")}</span>`);
  return out.join("");
}
function renderGrid() {
  const list = PRODUCTS.filter(p => p.active !== false && (FILTER === "All" || p.category === FILTER));
  $("#grid").innerHTML = list.map((p, i) => `
    <article class="card reveal in" style="--d:${i * 60}ms">
      <div class="ph" onclick="openProduct('${p.id}')">
        <img loading="lazy" src="${esc(p.image)}" alt="${esc(productName(p))}">
        <div class="card-badges">${badgesFor(p)}</div>
        ${p.stock <= 0 ? `<div class="sold-out">${t("outStock")}</div>` : ""}
      </div>
      <div class="bd">
        <div class="card-meta"><span class="code">${esc(p.code)}</span>${p.category ? `<span class="cat-pill">${CAT_ICON[p.category] || "💐"} ${esc(p.category)}</span>` : ""}</div>
        <h3>${esc(productName(p))}</h3>
        <div class="price">${p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : ""}${priceLabel(p)}</div>
        <div class="stock ${p.stock > 0 && p.stock <= 5 ? "low" : ""}">${p.stock > 0 ? (p.stock <= 5 ? `🔥 ${t("onlyLeft")} ${p.stock} ${t("left")}` : `✅ ${p.stock} ${t("inStock")}`) : t("outStock")}</div>
        <div class="row">
          <button class="btn btn-soft small" onclick="openProduct('${p.id}')">${t("view")}</button>
        </div>
      </div>
    </article>`).join("") || "<p>No products yet.</p>";
}
function mediaHTML(p, idx) {
  const imgs = productImages(p);
  const vids = (p.videos || []).filter(v => v.url).slice(0, MAX_VIDEOS);
  if (idx < imgs.length || !vids.length)
    return `<img src="${esc(imgs[idx] || p.image)}" alt="${esc(productName(p))}">`;
  const e = videoEmbed(vids[idx - imgs.length].url);
  return e.type === "video"
    ? `<video src="${esc(e.src)}" controls autoplay muted loop playsinline></video>`
    : `<iframe src="${esc(e.src)}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture"></iframe>`;
}
function openProduct(id) {
  CURRENT = PRODUCTS.find(p => p.id === id); QTY = 1;
  if (!CURRENT) return;
  const p = CURRENT, vids = (p.videos || []).filter(v => v.url).slice(0, MAX_VIDEOS);
  $("#modalMedia").innerHTML = mediaHTML(p, 0);
  const imgs = productImages(p);
  $("#vtabs").innerHTML = (imgs.length + vids.length) > 1
    ? imgs.map((src, i) => `<button class="${i === 0 ? "on" : ""}" onclick="showMedia(${i},this)">${t("photo")}${imgs.length > 1 ? " " + (i + 1) : ""}</button>`).join("") +
      vids.map((v, i) => `<button onclick="showMedia(${imgs.length + i},this)">${t("video")} ${i + 1}</button>`).join("")
    : "";
  $("#vtabs").style.display = (imgs.length + vids.length) > 1 ? "flex" : "none";
  $("#mCode").textContent = p.code + (p.category ? " · " + p.category : "");
  $("#mName").textContent = productName(p);
  $("#mDesc").textContent = p.description || "";
  $("#mPrice").innerHTML = (p.oldPrice ? `<s>${money(p.oldPrice)}</s>` : "") + priceLabel(p);
  updateTotals();
  $("#modal").classList.add("open");
  document.body.style.overflow = "hidden";
}
function showMedia(idx, btn) {
  $("#modalMedia").innerHTML = mediaHTML(CURRENT, idx);
  document.querySelectorAll("#vtabs button").forEach(b => b.classList.remove("on"));
  btn.classList.add("on");
}
function closeModal() { $("#modal").classList.remove("open"); document.body.style.overflow = ""; $("#modalMedia").innerHTML = ""; }
document.addEventListener("keydown", e => { if (e.key === "Escape") closeModal(); });
function changeQty(d) { QTY = Math.max(1, Math.min(CURRENT.stock || 99, QTY + d)); updateTotals(); }
function updateTotals() {
  if (!CURRENT) return;
  const sub = CURRENT.price * QTY, fee = deliveryFee(sub);
  $("#qtyVal").textContent = QTY;
  $("#mSub").textContent = moneyOrRequest(sub, sub);
  $("#mDel").textContent = fee === 0 ? t("free") + " 🎉" : money(fee);
  $("#mTotal").textContent = moneyOrRequest(sub + fee, sub);
}
async function submitOrder(ev) {
  ev.preventDefault();
  const name = $("#oName").value.trim(), address = $("#oAddress").value.trim(),
        whatsapp = $("#oWhatsapp").value.trim(), email = $("#oEmail").value.trim(), notes = $("#oNotes").value.trim();
  if (!name || !address || !whatsapp) { toast(t("required")); return; }
  const sub = CURRENT.price * QTY, fee = deliveryFee(sub);
  const btn = $("#orderBtn"); btn.disabled = true;
  try {
    const r = await Store.placeOrder({
      productId: CURRENT.id, productCode: CURRENT.code, productName: CURRENT.name,
      productImage: CURRENT.image, price: CURRENT.price, qty: QTY,
      subtotal: sub, deliveryFee: fee, total: sub + fee, currency: CFG.currency,
      customer: { name, address, whatsapp, email }, notes,
    });
    closeModal(); ev.target.reset();
    toast(t("orderDone") + " " + r.order.id);
  } catch (e) { toast(e.message); }
  btn.disabled = false;
}
async function submitMessage(ev) {
  ev.preventDefault();
  const name = $("#cName").value.trim(), whatsapp = $("#cWhatsapp").value.trim(),
        email = $("#cEmail").value.trim(), text = $("#cText").value.trim();
  if (!name || !text) { toast(t("required")); return; }
  try {
    await Store.sendMessage({ name, whatsapp, email, text });
    ev.target.reset(); toast(t("msgDone"));
  } catch (e) { toast(e.message); }
}
/* Same-day cutoff countdown (6 PM local) */
function tickCountdown() {
  const el = $("#cdText"); if (!el) return;
  const now = new Date(), cut = new Date(now); cut.setHours(18, 0, 0, 0);
  if (now >= cut) { el.textContent = mt("cdAfter"); return; }
  const mins = Math.floor((cut - now) / 60000), h = Math.floor(mins / 60), m = mins % 60;
  el.textContent = `${mt("cdBefore")} ${h > 0 ? h + "h " : ""}${m}m 💐`;
}
setInterval(tickCountdown, 60000);
/* Reveal on scroll */
function initReveal() {
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
  }), { threshold: 0.12 });
  document.querySelectorAll(".reveal:not(.in)").forEach(el => io.observe(el));
}
/* Loyalty (O7) — kept for compatibility; no loyalty section on Bloom & Wrap. */
const PRIZES = ["Free extra shot", "10% OFF", "Free cookie", "Try again", "Free size upgrade", "15% OFF", "Free juice", "Try again"];
let spinning = false;
function renderLoyalty() {
  const sec = $("#loyaltySec"); if (!sec) return;
  const colors = ["#0f5c4d", "#f2a541", "#178a6c", "#c97b2d", "#0f5c4d", "#f2a541", "#178a6c", "#8a8a8a"];
  const seg = 360 / PRIZES.length;
  $("#wheel").style.background = `conic-gradient(${colors.map((c, i) => `${c} ${i * seg}deg ${(i + 1) * seg}deg`).join(",")})`;
  $("#wheel").innerHTML = PRIZES.map((p, i) =>
    `<span style="transform:rotate(${i * seg + seg / 2}deg)">${esc(p)}</span>`).join("");
  const stamps = Number(localStorage.getItem("stamps-" + CFG.slug) || 0);
  $("#stamps").innerHTML = Array.from({ length: 7 }, (_, i) =>
    `<div class="stamp ${i < stamps ? "on" : ""}">${i < stamps ? "★" : ""}</div>`).join("");
}
function spinWheel() {
  if (spinning) return; spinning = true;
  const idx = Math.floor(Math.random() * PRIZES.length);
  const seg = 360 / PRIZES.length;
  const target = 360 * 6 + (360 - (idx * seg + seg / 2));
  const w = $("#wheel"); w.style.transform = `rotate(${target}deg)`;
  setTimeout(() => {
    spinning = false;
    $("#spinResult").textContent = t("spinWin") + " " + PRIZES[idx] +
      (PRIZES[idx].includes("Try") ? "" : "  ·  Code: O7-" + Math.random().toString(36).slice(2, 7).toUpperCase());
  }, 4100);
}
function addStamp() {
  let s = Number(localStorage.getItem("stamps-" + CFG.slug) || 0);
  s = s >= 7 ? 0 : s + 1;
  localStorage.setItem("stamps-" + CFG.slug, s); renderLoyalty();
  if (s === 7) toast("★ 7 stamps — next drink FREE!");
}
function checkPaused() {
  if (!subscriptionActive(SETTINGS)) {
    const wa = SETTINGS.whatsapp || CFG.whatsapp;
    document.body.insertAdjacentHTML("beforeend", `
      <div class="paused"><div class="box">
        <img src="assets/logo.png" alt="Bloom & Wrap" style="width:92px;height:92px;border-radius:28px;margin:auto">
        <h2>${t("pausedT")}</h2><p>${t("pausedP")}</p>
        <p style="margin-top:18px"><a class="btn btn-pop" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">💬 WhatsApp</a></p>
      </div></div>`);
  }
}
async function init() {
  const data = await detectMode();
  PRODUCTS = data.products || []; SETTINGS = data.settings || CFG.settings;
  const wa = "https://wa.me/" + (SETTINGS.whatsapp || CFG.whatsapp);
  $("#waFloat").href = wa;
  document.querySelectorAll(".wa-link").forEach(a => a.href = wa);
  $("#footWa").textContent = "+" + (SETTINGS.whatsapp || CFG.whatsapp);
  applyLang(); checkPaused(); initReveal();
}
document.addEventListener("DOMContentLoaded", init);
