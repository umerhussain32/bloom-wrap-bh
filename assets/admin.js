/* Admin panel — sidebar sections: Dashboard, Products, Categories, Inventory,
   Orders, Customers, Coupons, Messages, Reports, Media, Team, Audit Log,
   Settings. Dashboard/Reports/Team/Audit pages are built here in JS
   and mounted into #adminContent; the rest are static in admin.html.
   Roles: exactly one owner; colleagues do dashboard/products/categories/
   inventory/orders/customers/coupons/messages/reports/media, owner-only:
   team, settings (hidden in UI, 403 on the server). */
let DATA = { products: [], orders: [], messages: [], teamNotes: [], settings: CFG.settings,
             team: [], invites: [], auditLog: [], me: null,
             categories: [], coupons: [], customers: [], feedback: [] };
let EDITING = null;
const SELECTED = new Set(); // bulk-edit product selection
const $ = s => document.querySelector(s);
const fmtDate = iso => iso ? new Date(iso).toLocaleString() : "";
const isOwner = () => !DATA.me || DATA.me.role === "owner";
/* Role-based tabs (mirror store.js/api.mjs): owner all, job = own areas. */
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
const myJob = () => !DATA.me || DATA.me.role === "owner" ? "owner"
  : (ROLE_TABS[String(DATA.me.jobTitle || "Staff").trim().toLowerCase()]
     ? String(DATA.me.jobTitle || "Staff").trim().toLowerCase() : "staff");
const allowedTabs = () => ROLE_TABS[myJob()] || ROLE_TABS.staff;
const canTab = t => allowedTabs().includes(t);
const canEditProducts = () => ["owner","products","manager"].includes(myJob());
const canChangeOrders = () => ["owner","orders","sales","staff","manager"].includes(myJob());

async function init() {
  await detectMode();
  $("#modeNote").textContent = MODE === "demo" ? ""
    : "Connected — orders and messages below are live.";
  buildTeamAuditUI(); buildVisitorsUI(); buildFeedbackUI();
  const inviteToken = new URLSearchParams(location.search).get("invite");
  if (inviteToken) { await showInviteAccept(inviteToken); return; }
  if (Store.loggedIn) { try { await loadData(); showAdmin(); return; } catch (e) { Store.logout(); } }
  $("#loginBox").style.display = "block";
}
async function doLogin(ev) {
  ev.preventDefault();
  const emailEl = $("#loginEmail");
  try {
    await Store.login($("#pw").value, emailEl ? emailEl.value.trim() : "");
    await loadData(); showAdmin();
  } catch (e) { toast(e.message); }
}
function showAdmin() {
  $("#loginBox").style.display = "none";
  $("#adminMain").style.display = "block";
  const me = DATA.me || Store.me;
  $("#adminBrand").textContent = CFG.brand + " — Admin";
  let who = $("#whoAmI");
  if (!who) {
    who = document.createElement("span");
    who.id = "whoAmI"; who.className = "code";
    $("#adminBrand").after(who);
  }
  who.textContent = me ? `👤 ${me.name} (${me.email}) · ${me.role === "owner" ? "👑 Owner" : esc(me.jobTitle || "Staff")}` : "";
  let live = $("#liveStamp");
  if (!live) {
    live = document.createElement("span");
    live.id = "liveStamp"; live.className = "code";
    live.title = "The panel refreshes itself — team changes appear without reloading";
    who.after(live);
  }
  renderAll();
  startLivePolling();
  const first = allowedTabs()[0];
  const firstBtn = document.querySelector(`.tabs button[data-tab="${first}"]`);
  if (firstBtn) showTab(first, firstBtn);
}
async function loadData() {
  DATA = await Store.adminData();
  if (canTab("visitors") || canTab("reports")) {
    try { DATA.analytics = (await Store.analyticsData(VISITOR_RANGE, false)).analytics; }
    catch (e) { DATA.analytics = DATA.analytics || { events: [], daily: {}, visitors: {} }; }
  } else DATA.analytics = DATA.analytics || { events: [], daily: {}, visitors: {} };
}
function renderAll() {
  renderStats(); renderDashboard(); renderProducts(); renderOrders(); renderMessages();
  renderSettings(); renderTeam(); renderAudit();
  renderCategories(); renderCustomers(); renderCoupons(); renderFeedback();
  renderVisitors();
  applyPermissions();
}
/* Role tabs: only the member's own areas show (server also rejects 403). */
function applyPermissions() {
  document.querySelectorAll(".tabs button").forEach(b => {
    if (b.dataset.tab)
      b.style.display = canTab(b.dataset.tab) ? "" : "none";
  });
  const addBtn = document.querySelector('[onclick*="editProduct(null)"]');
  if (addBtn) addBtn.style.display = canEditProducts() ? "" : "none";
  const bulk = $("#bulkBar"); if (bulk && !canEditProducts()) bulk.style.display = "none";
  const author = $("#n_author");
  if (author && DATA.me && !author.value) author.value = DATA.me.name;
}
function showTab(name, btn) {
  if (!canTab(name)) name = allowedTabs()[0];
  document.querySelectorAll(".tabpage").forEach(p => p.style.display = "none");
  const page = $("#tab-" + name);
  if (page) page.style.display = "block";
  document.querySelectorAll(".tabs button").forEach(b => b.classList.remove("on"));
  const navBtn = btn || document.querySelector(`.tabs button[data-tab="${name}"]`);
  if (navBtn) navBtn.classList.add("on");
  if (name === "media") renderMedia();
  if (name === "visitors") loadAnalytics(VISITOR_RANGE, true);
}
function renderStats() {
  const cards = [];
  if (canTab("products")) cards.push(`<div class="stat"><b>${DATA.products.length}</b>Products</div>`);
  if (canTab("orders")) cards.push(
    `<div class="stat"><b>${DATA.orders.filter(o => o.status === "new").length}</b>New orders</div>`,
    `<div class="stat"><b>${DATA.orders.length}</b>Total orders</div>`);
  if (canTab("messages")) cards.push(`<div class="stat"><b>${DATA.messages.filter(m => !m.read).length}</b>Unread messages</div>`);
  if (canTab("feedback")) cards.push(`<div class="stat"><b>${(DATA.feedback || []).filter(f => !f.read).length}</b>New feedback</div>`);
  $("#stats").innerHTML = cards.join("");
}
function renderProducts() {
  for (const id of [...SELECTED])
    if (!DATA.products.some(p => p.id === id)) SELECTED.delete(id);
  $("#prodRows").innerHTML = DATA.products.map(p => `
    <tr>
      <td>${canEditProducts() ? `<input type="checkbox" class="prod-check" data-id="${p.id}"
        ${SELECTED.has(p.id) ? "checked" : ""} onchange="toggleSelect('${p.id}',this.checked)">` : ""}</td>
      <td><img src="${esc(p.image)}" alt="">${(p.images || []).length > 1
        ? `<br><small>${p.images.length} photos</small>` : ""}</td>
      <td><b>${esc(p.name)}</b>
        ${canEditProducts() ? `<button class="star-btn" title="${p.featured ? "Featured — click to unmark" : "Mark featured"}"
          onclick="toggleFeaturedUI('${p.id}')">${p.featured ? "★" : "☆"}</button>` : (p.featured ? "★" : "")}<br>
        <span class="code">${esc(p.code)}</span><br><small>${esc(p.category || "")}</small></td>
      <td>${priceLabel(p)}</td>
      <td style="white-space:nowrap">
        <input class="inv-input" id="stock-${p.id}" type="number" min="0" value="${p.stock}"
          style="width:72px" aria-label="Stock for ${esc(p.name)}">
        ${Number(p.stock) <= 5 ? '<b style="color:#b33">⚠️ low</b>' : ""}
        <br><input class="inv-reason" id="stock-reason-${p.id}" placeholder="Reason (optional)"
          style="width:150px;margin-top:4px">
        <button class="btn ghost small" onclick="setStockUI('${p.id}')">Set stock</button>
      </td>
      <td>${(p.videos || []).filter(v => v.url).length} / ${MAX_VIDEOS}</td>
      <td>${p.active === false ? "Hidden" : "Live"}${p.featured ? '<br><span class="code">★ featured</span>' : ""}</td>
      <td style="white-space:nowrap">${canEditProducts() ? `
        <button class="btn ghost small" onclick="editProduct('${p.id}')">Edit</button>
        <button class="btn ghost small" onclick="duplicateProductUI('${p.id}')">Duplicate</button>
        <button class="btn small" style="background:#b33" onclick="removeProduct('${p.id}')">Delete</button>`
        : `<small>Stock only</small>`}
      </td>
    </tr>`).join("");
  renderBulkBar();
  refreshCategoryOptions();
}
function refreshCategoryOptions() {
  const sel = $("#f_category");
  if (!sel) return;
  const current = sel.value;
  const cats = (DATA.categories && DATA.categories.length)
    ? DATA.categories.map(c => c.name) : (CFG.categories || []);
  sel.innerHTML = cats.map(c => `<option>${esc(c)}</option>`).join("");
  if (cats.includes(current)) sel.value = current;
}
function toggleSelect(id, checked) {
  if (checked) SELECTED.add(id); else SELECTED.delete(id);
  renderBulkBar();
}
function toggleSelectAll(box) {
  SELECTED.clear();
  if (box.checked) DATA.products.forEach(p => SELECTED.add(p.id));
  renderProducts();
}
function clearBulkSelection() { SELECTED.clear(); renderProducts(); }
function renderBulkBar() {
  const bar = $("#bulkBar");
  if (!bar) return;
  bar.style.display = SELECTED.size ? "flex" : "none";
  const count = $("#bulkCount");
  if (count) count.textContent = SELECTED.size + " selected";
}
async function applyBulkEdit() {
  const changes = {};
  if ($("#bulk_price").value !== "") changes.price = Number($("#bulk_price").value);
  if ($("#bulk_stock").value !== "") changes.stock = Number($("#bulk_stock").value);
  if (!Object.keys(changes).length) {
    toast("Type a new price and/or stock first."); return;
  }
  try {
    const r = await Store.bulkEditProducts([...SELECTED], changes);
    $("#bulk_price").value = ""; $("#bulk_stock").value = "";
    await loadData(); renderAll();
    toast("Bulk edit applied to " + r.updated + " products ✓");
  } catch (e) { toast(e.message); }
}
async function duplicateProductUI(id) {
  try {
    const r = await Store.duplicateProduct(id);
    await loadData(); renderAll();
    toast("Duplicated as " + r.product.code + " ✓");
  } catch (e) { toast(e.message); }
}
async function toggleFeaturedUI(id) {
  try {
    await Store.toggleFeatured(id);
    await loadData(); renderProducts(); renderAudit();
  } catch (e) { toast(e.message); }
}
function blankProduct() {
  return { id: "p" + Date.now().toString(36), code: "", name: "", nameAr: "", price: 0, oldPrice: null,
           category: (DATA.categories[0] && DATA.categories[0].name) || CFG.categories[0] || "",
           image: "", images: [], videos: [], description: "", stock: 10, active: true, featured: false };
}
function editProduct(id) {
  EDITING = id ? JSON.parse(JSON.stringify(DATA.products.find(p => p.id === id))) : blankProduct();
  const p = EDITING;
  $("#f_code").value = p.code; $("#f_name").value = p.name; $("#f_nameAr").value = p.nameAr || "";
  $("#f_price").value = p.price; $("#f_oldPrice").value = p.oldPrice || "";
  $("#f_category").value = p.category; $("#f_stock").value = p.stock;
  $("#f_desc").value = p.description || "";
  p.images = productImages(p); p.image = p.images[0] || "";
  if ($("#f_imageUrls")) $("#f_imageUrls").value = "";
  $("#f_active").checked = p.active !== false;
  if ($("#f_featured")) $("#f_featured").checked = !!p.featured;
  refreshCategoryOptions();
  if (p.category) $("#f_category").value = p.category;
  renderImageGallery();
  const vids = (p.videos || []).filter(v => v.url);
  $("#f_video1").value = vids[0] && !vids[0].url.startsWith("data:") ? vids[0].url : "";
  $("#f_video2").value = vids[1] && !vids[1].url.startsWith("data:") ? vids[1].url : "";
  $("#prodFormTitle").textContent = id ? "Edit product — " + p.name : "Add new product";
  $("#prodForm").style.display = "block";
  $("#prodForm").scrollIntoView({ behavior: "smooth" });
  previewEmbeds();
}
/* ---- Product photos: multiple images, reorder, main = first ---- */
function renderImageGallery() {
  const box = $("#imgGallery");
  if (!box || !EDITING) return;
  const imgs = EDITING.images || [];
  box.innerHTML = imgs.length ? imgs.map((src, i) => `
    <div style="width:118px;text-align:center">
      <img src="${esc(src)}" alt="" style="width:118px;height:92px;object-fit:cover;border-radius:10px;background:var(--soft);${i === 0 ? "outline:3px solid var(--accent,#c90)" : ""}">
      <div><small>${i === 0 ? "⭐ Main photo" : "Photo " + (i + 1)}</small></div>
      <div style="display:flex;gap:4px;justify-content:center;flex-wrap:wrap">
        <button class="btn ghost small" type="button" onclick="moveImage(${i},-1)" ${i === 0 ? "disabled" : ""} title="Move earlier">←</button>
        <button class="btn ghost small" type="button" onclick="moveImage(${i},1)" ${i === imgs.length - 1 ? "disabled" : ""} title="Move later">→</button>
        ${i !== 0 ? `<button class="btn ghost small" type="button" onclick="makeMainImage(${i})">Make main</button>` : ""}
        <button class="btn small" type="button" style="background:#b33" onclick="removeImage(${i})">Delete</button>
      </div>
    </div>`).join("")
    : `<p class="hint">No photos yet — upload or paste URLs above.</p>`;
}
function moveImage(i, dir) {
  const imgs = EDITING.images, j = i + dir;
  if (j < 0 || j >= imgs.length) return;
  [imgs[i], imgs[j]] = [imgs[j], imgs[i]];
  EDITING.image = imgs[0] || "";
  renderImageGallery();
}
function makeMainImage(i) {
  const [src] = EDITING.images.splice(i, 1);
  EDITING.images.unshift(src);
  EDITING.image = src;
  renderImageGallery();
}
function removeImage(i) {
  EDITING.images.splice(i, 1);
  EDITING.image = EDITING.images[0] || "";
  renderImageGallery();
}
function addImageUrls() {
  const urls = $("#f_imageUrls").value.split(/\s+/).map(x => x.trim()).filter(Boolean);
  if (!urls.length) { toast("Paste at least one photo URL first."); return; }
  for (const u of urls)
    if (!EDITING.images.includes(u)) EDITING.images.push(u);
  EDITING.image = EDITING.images[0] || "";
  $("#f_imageUrls").value = "";
  renderImageGallery();
  toast(urls.length + " photo(s) added ✓");
}
async function handleImageUploads(input) {
  const files = [...(input.files || [])];
  if (!files.length) return;
  for (const file of files) {
    try {
      toast("Uploading " + file.name + " …");
      const url = await Store.uploadFile(file, "image");
      if (!EDITING.images.includes(url)) EDITING.images.push(url);
    } catch (e) { toast(e.message); }
  }
  EDITING.image = EDITING.images[0] || "";
  renderImageGallery();
  toast("Photos added ✓");
  input.value = "";
}
async function setStockUI(id) {
  const stock = $("#stock-" + id).value;
  const reasonEl = $("#stock-reason-" + id);
  try {
    const r = await Store.adjustInventory(id, Number(stock),
      reasonEl ? reasonEl.value.trim() : "");
    await loadData(); renderAll();
    toast(r.product.code + " stock set to " + r.product.stock + " ✓");
  } catch (e) { toast(e.message); }
}
function previewEmbeds() {
  [1, 2].forEach(i => {
    const url = $("#f_video" + i).value.trim();
    const box = $("#embedPreview" + i);
    if (!url) { box.innerHTML = ""; return; }
    const e = videoEmbed(url);
    box.innerHTML = e.type === "video"
      ? `<video src="${esc(e.src)}" controls style="width:100%;max-height:220px;border-radius:10px;background:#000"></video>`
      : `<iframe src="${esc(e.src)}" style="width:100%;height:220px;border:0;border-radius:10px;background:#000" allowfullscreen></iframe>
         <div class="hint">Embed preview — if this stays blank, the link may be private. YouTube unlisted links always work.</div>`;
  });
}
async function handleUpload(input, kind, targetField) {
  const file = input.files[0]; if (!file) return;
  if (kind === "video") {
    const current = [$("#f_video1").value, $("#f_video2").value].filter(Boolean).length;
    if (current >= MAX_VIDEOS) { toast(`Maximum ${MAX_VIDEOS} videos per product — remove one first.`); input.value = ""; return; }
    if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
      toast(`Video is ${(file.size / 1048576).toFixed(1)}MB — maximum is ${MAX_VIDEO_MB}MB. Compress it or paste a TeraBox/YouTube/Drive link.`);
      input.value = ""; return;
    }
  }
  toast("Uploading " + file.name + " …");
  try {
    const url = await Store.uploadFile(file, kind);
    if (targetField && $(targetField)) $(targetField).value = url.startsWith("data:") ? "" : url;
    if (kind === "video") {
      if (!$("#f_video1").value) $("#f_video1").value = url; else $("#f_video2").value = url;
      previewEmbeds();
    }
    toast("Uploaded ✓");
  } catch (e) { toast(e.message); }
  input.value = "";
}
async function saveProductForm(ev) {
  ev.preventDefault();
  const p = EDITING;
  p.code = $("#f_code").value.trim(); p.name = $("#f_name").value.trim(); p.nameAr = $("#f_nameAr").value.trim();
  p.price = Number($("#f_price").value); p.oldPrice = $("#f_oldPrice").value ? Number($("#f_oldPrice").value) : null;
  p.category = $("#f_category").value; p.stock = Number($("#f_stock").value);
  p.description = $("#f_desc").value.trim(); p.active = $("#f_active").checked;
  p.featured = $("#f_featured") ? $("#f_featured").checked : !!p.featured;
  p.images = productImages(p);
  p.image = p.images[0] || "";
  if (!p.code || !p.name || !(p.price > 0)) { toast("Product code, name and price are required."); return; }
  try {
    p.videos = validateVideos([$("#f_video1").value, $("#f_video2").value].filter(Boolean).map(url => ({ url: url.trim() })));
  } catch (e) { toast(e.message); return; }
  try {
    await Store.saveProduct(p); await loadData(); renderAll();
    $("#prodForm").style.display = "none"; toast("Product saved ✓");
  } catch (e) { toast(e.message); }
}
async function removeProduct(id) {
  const p = DATA.products.find(x => x.id === id);
  if (!confirm("Delete " + (p ? p.name : id) + "?")) return;
  await Store.deleteProduct(id); await loadData(); renderAll(); toast("Deleted");
}
function renderOrders() {
  const list = filteredOrders();
  const count = $("#ordersCount");
  if (count) count.textContent = list.length + " of " + DATA.orders.length + " orders";
  $("#ordersList").innerHTML = list.length ? list.map(o => `
    <div class="order-card">
      <img src="${esc(o.productImage || "")}" alt="">
      <div>
        <b>${esc(o.productName)}</b> <span class="code">${esc(o.productCode)}</span> × ${o.qty}
        ${(o.items && o.items.length > 1) ? `<small>+ ${o.items.length - 1} more item(s)</small>` : ""}<br>
        <span class="price">${money(o.total)}</span> <small>(${money(o.subtotal)}${o.discount ? ` − coupon ${esc(o.couponCode || "")} ${money(o.discount)}` : ""} + delivery ${money(o.deliveryFee)}${o.deliveryZone ? " · " + esc(o.deliveryZone) : ""})</small><br>
        👤 ${esc(o.customer.name)} · 📍 ${esc(o.customer.address)}<br>
        📱 <a href="https://wa.me/${esc(String(o.customer.whatsapp).replace(/\D/g, ""))}" target="_blank" rel="noopener">${esc(o.customer.whatsapp)}</a>
        ${o.customer.email ? " · ✉️ " + esc(o.customer.email) : ""}
        ${o.customerId ? ' · <span class="code">👤 account</span>' : ""}
        ${o.notes ? "<br>📝 " + esc(o.notes) : ""}
        <br><small>${esc(o.id)} · ${fmtDate(o.createdAt)}${o.handledBy ? " · handled by " + esc(o.handledBy) : ""}</small>
      </div>
      <div>
        <span class="status ${esc(o.status)}">${esc(o.status)}</span><br><br>
        ${canChangeOrders() ? `<select onchange="changeStatus('${o.id}',this.value)">
          ${["new", "confirmed", "delivered", "cancelled"].map(s => `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
        </select><br><br>` : ""}
        <button class="btn ghost small" onclick="openOrderDrawer('${o.id}')">Details</button>
        <button class="btn ghost small" onclick="printInvoice('${o.id}')">🖨️ Invoice</button>
      </div>
    </div>`).join("") : "<p>No orders match. New orders from the store appear here instantly — or clear the filters above.</p>";
}
async function changeStatus(id, status) {
  await Store.setOrderStatus(id, status);
  await loadData(); renderStats(); renderOrders(); renderDashboard(); renderAudit();
  toast("Order " + status);
}
/* ---- Detail drawer (orders + customers) ---- */
function openDrawer(html) {
  $("#drawerBody").innerHTML = html;
  $("#drawer").style.display = "block";
  $("#drawerOverlay").style.display = "block";
}
function closeDrawer() {
  $("#drawer").style.display = "none";
  $("#drawerOverlay").style.display = "none";
}
function timelineHTML(o) {
  const tl = o.timeline && o.timeline.length ? o.timeline
    : [{ status: o.status, at: o.createdAt, by: "" }];
  return `<ol class="timeline">${tl.map(e => `
    <li><span class="status ${esc(e.status)}">${esc(e.status)}</span>
      <small>${fmtDate(e.at)}${e.by ? " · by " + esc(e.by) : ""}</small></li>`).join("")}</ol>`;
}
function openOrderDrawer(id) {
  const o = DATA.orders.find(x => x.id === id);
  if (!o) return;
  const items = o.items && o.items.length ? o.items
    : [{ productName: o.productName, productCode: o.productCode,
         price: o.price, qty: o.qty, productImage: o.productImage }];
  openDrawer(`
    <h2 style="margin-bottom:4px">🧾 Order ${esc(o.id)}</h2>
    <p class="hint">${fmtDate(o.createdAt)} · <span class="status ${esc(o.status)}">${esc(o.status)}</span>
      ${o.handledBy ? "· handled by " + esc(o.handledBy) : ""}</p>
    <h3 class="set-h">Items</h3>
    ${items.map(i => `<div class="drawer-line">
      ${i.productImage ? `<img src="${esc(i.productImage)}" alt="">` : ""}
      <div style="flex:1"><b>${esc(i.productName)}</b> <span class="code">${esc(i.productCode)}</span><br>
      <small>${money(i.price)} × ${i.qty}</small></div>
      <b>${money(i.price * i.qty)}</b></div>`).join("")}
    <div class="drawer-totals">
      <div><span>Subtotal</span><span>${money(o.subtotal)}</span></div>
      ${o.discount ? `<div><span>Coupon ${esc(o.couponCode || "")}</span><span>− ${money(o.discount)}</span></div>` : ""}
      <div><span>Delivery${o.deliveryZone ? " (" + esc(o.deliveryZone) + ")" : ""}</span><span>${money(o.deliveryFee)}</span></div>
      <div class="grand"><span>${CFG.paymentMode === "bank-transfer" ? "Total (bank transfer)" : "Total (pay on delivery)"}</span><span>${money(o.total)}</span></div>
    </div>
    <h3 class="set-h">Customer</h3>
    <p>👤 ${esc(o.customer.name)}<br>📍 ${esc(o.customer.address)}<br>
      📱 <a href="https://wa.me/${esc(String(o.customer.whatsapp).replace(/\D/g, ""))}" target="_blank" rel="noopener">${esc(o.customer.whatsapp)}</a>
      ${o.customer.email ? "<br>✉️ " + esc(o.customer.email) : ""}
      ${o.customerId ? '<br><span class="code">👤 registered account</span>' : "<br><small>Guest checkout</small>"}
      ${o.notes ? "<br>📝 " + esc(o.notes) : ""}</p>
    <h3 class="set-h">Status timeline</h3>
    ${timelineHTML(o)}
    <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px">
      <select onchange="changeStatus('${o.id}',this.value).then(()=>openOrderDrawer('${o.id}'))">
        ${["new", "confirmed", "delivered", "cancelled"].map(s =>
          `<option ${o.status === s ? "selected" : ""}>${s}</option>`).join("")}
      </select>
      <button class="btn ghost small" onclick="printInvoice('${o.id}')">🖨️ Print invoice</button>
    </div>`);
}
async function printInvoice(id) {
  const o = DATA.orders.find(x => x.id === id);
  if (!o) return;
  const s = DATA.settings;
  const items = o.items && o.items.length ? o.items
    : [{ productName: o.productName, productCode: o.productCode, price: o.price, qty: o.qty }];
  const w = window.open("", "_blank", "width=720,height=900");
  if (!w) { toast("Allow pop-ups to print the invoice."); return; }
  w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8">
    <title>Invoice ${esc(o.id)} — ${esc(s.storeName || CFG.brand)}</title>
    <style>body{font-family:system-ui,sans-serif;color:#222;max-width:640px;margin:32px auto;padding:0 20px}
    h1{margin:0 0 4px}table{width:100%;border-collapse:collapse;margin:18px 0}
    th,td{border-bottom:1px solid #ddd;padding:9px 6px;text-align:start}
    .r{text-align:end}.tot td{border:0;padding:4px 6px}.grand{font-size:1.15rem;font-weight:800}
    small{color:#666}</style></head><body>
    <h1>${esc(s.storeName || CFG.brand)}</h1>
    ${s.storeNameAr ? `<div dir="rtl" style="text-align:start">${esc(s.storeNameAr)}</div>` : ""}
    <small>${esc(s.address || "")}${s.whatsapp ? " · WhatsApp " + esc(s.whatsapp) : ""}${s.email ? " · " + esc(s.email) : ""}</small>
    <h2>Invoice — order ${esc(o.id)}</h2>
    <p><small>${fmtDate(o.createdAt)} · Status: ${esc(o.status)}</small><br>
    <b>${esc(o.customer.name)}</b><br>${esc(o.customer.address)}<br>
    WhatsApp: ${esc(o.customer.whatsapp)}${o.customer.email ? "<br>" + esc(o.customer.email) : ""}</p>
    <table><thead><tr><th>Item</th><th>Code</th><th class="r">Price</th><th class="r">Qty</th><th class="r">Amount</th></tr></thead>
    <tbody>${items.map(i => `<tr><td>${esc(i.productName)}</td><td>${esc(i.productCode)}</td>
      <td class="r">${money(i.price)}</td><td class="r">${i.qty}</td>
      <td class="r">${money(i.price * i.qty)}</td></tr>`).join("")}</tbody></table>
    <table class="tot">
      <tr><td>Subtotal</td><td class="r">${money(o.subtotal)}</td></tr>
      ${o.discount ? `<tr><td>Coupon ${esc(o.couponCode || "")}</td><td class="r">− ${money(o.discount)}</td></tr>` : ""}
      <tr><td>Delivery${o.deliveryZone ? " (" + esc(o.deliveryZone) + ")" : ""}</td><td class="r">${money(o.deliveryFee)}</td></tr>
      <tr class="grand"><td>${CFG.paymentMode === "bank-transfer" ? "Total — bank transfer" : "Total — pay on delivery"}</td><td class="r">${money(o.total)}</td></tr>
    </table>
    <p><small>Thank you for shopping with ${esc(s.storeName || CFG.brand)}.</small></p>
    <script>window.onload=()=>window.print()<\/script></body></html>`);
  w.document.close();
  try {
    await Store.logClientAudit("orders.invoice", o.id,
      "Printed invoice for order " + o.id + " (" + money(o.total) + ")");
    await loadData(); renderAudit();
  } catch (e) { /* invoice already opened */ }
}
function renderMessages() {
  $("#msgList").innerHTML = DATA.messages.length ? DATA.messages.map(m => `
    <div class="msg-card" style="${m.read ? "opacity:.65" : ""}">
      <div class="meta">👤 ${esc(m.name)} ${m.whatsapp ? "· 📱 " + esc(m.whatsapp) : ""} ${m.email ? "· ✉️ " + esc(m.email) : ""} · ${fmtDate(m.createdAt)} ${m.read ? "" : "· <b>NEW</b>"}</div>
      <div>${esc(m.text)}</div>
      ${m.reply ? `<div style="margin-top:8px;padding:10px;border-inline-start:3px solid var(--primary);background:var(--soft,#f5f5f5);border-radius:8px">
        ↩️ <b>Reply</b> <small>by ${esc(m.reply.by)} · ${fmtDate(m.reply.at)}</small><br>${esc(m.reply.text)}</div>` : ""}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;align-items:end">
        <div class="fld" style="flex:1;min-width:220px;margin:0">
          <label>Reply (saved + audit-logged)</label>
          <input id="reply-${m.id}" placeholder="Type reply…">
        </div>
        <button class="btn small" onclick="replyMsg('${m.id}')">↩️ Reply</button>
        ${m.read ? "" : `<button class="btn ghost small" onclick="readMsg('${m.id}')">Mark read</button>`}
        ${m.whatsapp ? `<a class="btn ghost small" target="_blank" rel="noopener" href="https://wa.me/${esc(String(m.whatsapp).replace(/\D/g, ""))}">Reply on WhatsApp</a>` : ""}
      </div>
    </div>`).join("") : "<p>No customer messages yet.</p>";
  $("#teamList").innerHTML = DATA.teamNotes.length ? DATA.teamNotes.map(n => `
    <div class="msg-card team-note">
      <div class="meta">🧑‍🤝‍🧑 ${esc(n.author)} · ${fmtDate(n.createdAt)}</div>
      <div>${esc(n.text)}</div>
    </div>`).join("") : "<p>No team notes yet — add the first one above. Only admins see these.</p>";
}
async function readMsg(id) { await Store.markMessageRead(id); await loadData(); renderStats(); renderMessages(); }
async function replyMsg(id) {
  const text = $("#reply-" + id).value.trim();
  if (!text) { toast("Type a reply first."); return; }
  try {
    await Store.replyMessage(id, text);
    await loadData(); renderStats(); renderMessages(); renderAudit();
    toast("Reply saved ✓");
  } catch (e) { toast(e.message); }
}
async function addNote(ev) {
  ev.preventDefault();
  const author = $("#n_author").value.trim(), text = $("#n_text").value.trim();
  if (!author || !text) return;
  await Store.addTeamNote({ author, text }); ev.target.reset();
  await loadData(); renderMessages(); toast("Team note added ✓");
}
function renderSettings() {
  const s = DATA.settings;
  const set = (sel, v) => { const el = $(sel); if (el) el.value = v ?? ""; };
  set("#s_storeName", s.storeName || CFG.brand);
  set("#s_storeNameAr", s.storeNameAr || CFG.brandAr || "");
  set("#s_tagline", s.tagline || CFG.tagline || "");
  set("#s_taglineAr", s.taglineAr || CFG.taglineAr || "");
  set("#s_logo", s.logo && !String(s.logo).startsWith("data:") ? s.logo : "");
  if ($("#logoPreview")) $("#logoPreview").src = s.logo || "assets/logo.png";
  set("#s_whatsapp", s.whatsapp || CFG.whatsapp);
  set("#s_email", s.email); set("#s_address", s.address); set("#s_hours", s.hours);
  const social = s.socialLinks || {};
  set("#s_instagram", social.instagram); set("#s_facebook", social.facebook);
  set("#s_tiktok", social.tiktok);
  set("#s_deliveryFee", s.deliveryFee ?? CFG.deliveryFee);
  set("#s_freeAbove", s.freeAbove ?? CFG.freeAbove);
  if ($("#s_codEnabled")) $("#s_codEnabled").checked = s.codEnabled !== false;
  renderZoneRows(s.deliveryZones || []);
function splitAnnouncement(en, ar) {
  const seg = s => String(s || "").split("|").map(x => x.trim()).filter(Boolean);
  const isAr = s => /[\u0600-\u06FF]/.test(s) && !/[A-Za-z]{3,}/.test(s.replace(/\d+\s*(AED|SAR|QAR|BHD|OMR)/g, ""));
  const all = [...seg(en), ...seg(ar)];
  const mixed = s => /[A-Za-z]/.test(s) && /[\u0600-\u06FF]/.test(s);
  if (!mixed(en) && !mixed(ar)) return [en || "", ar || ""];
  const enParts = [...new Set(all.filter(s => !isAr(s)))];
  const arParts = [...new Set(all.filter(isAr))];
  return [enParts.join(" | "), arParts.join(" | ")];
}
  const [annEn, annAr] = splitAnnouncement(s.announcement || CFG.announcement, s.announcementAr || CFG.announcementAr);
  set("#s_announce", annEn);
  set("#s_announceAr", annAr);
  set("#s_seoTitle", s.seoTitle); set("#s_seoDescription", s.seoDescription);
  const mk = s.marketing || {};
  set("#s_metaPixelId", mk.metaPixelId); set("#s_tiktokPixelId", mk.tiktokPixelId);
  set("#s_snapchatPixelId", mk.snapchatPixelId); set("#s_ga4Id", mk.ga4Id);
  set("#s_googleAdsId", mk.googleAdsId); set("#s_siteUrl", mk.siteUrl);
}
function zoneRowHTML(z) {
  return `<div class="zone-row">
    <input class="zone-name" placeholder="Zone name (e.g. Dubai)" value="${esc(z.name || "")}">
    <input class="zone-fee" type="number" step="any" min="0" placeholder="Fee" value="${z.fee ?? ""}">
    <button class="btn ghost small" type="button" onclick="this.closest('.zone-row').remove()">✕</button>
  </div>`;
}
function renderZoneRows(zones) {
  const box = $("#zoneRows");
  if (box) box.innerHTML = zones.map(zoneRowHTML).join("");
}
function addZoneRow() {
  $("#zoneRows").insertAdjacentHTML("beforeend", zoneRowHTML({}));
}
function collectZones() {
  return [...document.querySelectorAll(".zone-row")].map(r => ({
    name: r.querySelector(".zone-name").value.trim(),
    fee: Number(r.querySelector(".zone-fee").value) || 0,
  })).filter(z => z.name);
}
async function handleLogoUpload(input) {
  const file = input.files[0]; if (!file) return;
  toast("Uploading logo …");
  try {
    const url = await Store.uploadFile(file, "image");
    DATA.settings.logo = url; // kept even when it is a demo data URL
    $("#s_logo").value = url.startsWith("data:") ? "" : url;
    $("#logoPreview").src = url;
    toast("Logo uploaded — press Save settings ✓");
  } catch (e) { toast(e.message); }
  input.value = "";
}
async function saveSettingsForm(ev) {
  ev.preventDefault();
  const logoField = $("#s_logo").value.trim();
  const s = {
    ...DATA.settings, // preserve back-office fields
    storeName: $("#s_storeName").value.trim(),
    storeNameAr: $("#s_storeNameAr").value.trim(),
    tagline: $("#s_tagline").value.trim(),
    taglineAr: $("#s_taglineAr").value.trim(),
    logo: logoField || DATA.settings.logo || "assets/logo.png",
    whatsapp: $("#s_whatsapp").value.replace(/\D/g, ""),
    email: $("#s_email").value.trim(),
    address: $("#s_address").value.trim(),
    hours: $("#s_hours").value.trim(),
    socialLinks: {
      instagram: $("#s_instagram").value.trim(),
      facebook: $("#s_facebook").value.trim(),
      tiktok: $("#s_tiktok").value.trim(),
    },
    deliveryFee: Number($("#s_deliveryFee").value),
    freeAbove: Number($("#s_freeAbove").value),
    deliveryZones: collectZones(),
    codEnabled: $("#s_codEnabled").checked,
    announcement: $("#s_announce").value.trim(),
    announcementAr: $("#s_announceAr").value.trim(),
    seoTitle: $("#s_seoTitle").value.trim(),
    seoDescription: $("#s_seoDescription").value.trim(),
    marketing: {
      metaPixelId: $("#s_metaPixelId").value.trim(),
      tiktokPixelId: $("#s_tiktokPixelId").value.trim(),
      snapchatPixelId: $("#s_snapchatPixelId").value.trim(),
      ga4Id: $("#s_ga4Id").value.trim(),
      googleAdsId: $("#s_googleAdsId").value.trim(),
      siteUrl: $("#s_siteUrl").value.trim().replace(/\/$/, ""),
    },
  };
  const mkRules = {
    metaPixelId: /^\d{10,20}$/, tiktokPixelId: /^[A-Za-z0-9]{10,30}$/,
    snapchatPixelId: /^[A-Za-z0-9-]{10,40}$/, ga4Id: /^G-[A-Z0-9]{6,20}$/,
    googleAdsId: /^AW-\d{6,15}(\/[A-Za-z0-9_-]+)?$/,
    siteUrl: /^https?:\/\/[^\s/]+(\/[^\s]*)?$/,
  };
  for (const k in mkRules)
    if (s.marketing[k] && !mkRules[k].test(s.marketing[k])) {
      toast("Invalid " + k + " — check the Marketing fields."); return;
    }
  try { await Store.saveSettings(s); await loadData(); renderAll(); toast("Settings saved ✓"); }
  catch (e) { toast(e.message); }
}
/* ---- Team, invites, audit log (injected UI; EN labels, admin is staff-facing) ---- */
function buildTeamAuditUI() {
  buildPlatformUI();
  buildDashboardUI();
  // Colleague login: optional email field above the password.
  const pw = $("#pw");
  if (pw && !$("#loginEmail")) {
    const fld = document.createElement("div");
    fld.className = "fld";
    fld.innerHTML = `<label>Email — team members only (owner: leave empty, password only)</label>
      <input id="loginEmail" type="email" autocomplete="username" placeholder="you@example.com">`;
    pw.closest(".fld").before(fld);
    const label = pw.closest(".fld").querySelector("label");
    if (label) label.textContent = "Password";
  }
  if ($("#tab-team")) return;
  const tabs = document.querySelector(".tabs");
  if (!tabs.querySelector('[data-tab="team"]')) { // static sidebar already has them
    const settingsBtn = [...tabs.querySelectorAll("button")]
      .find(b => b.textContent.includes("Settings"));
    const teamBtn = document.createElement("button");
    teamBtn.textContent = "👑 Team"; teamBtn.dataset.tab = "team";
    teamBtn.dataset.ownerOnly = "1";
    teamBtn.onclick = () => showTab("team", teamBtn);
    const auditBtn = document.createElement("button");
    auditBtn.textContent = "🧾 Audit Log"; auditBtn.dataset.tab = "audit";
    auditBtn.onclick = () => showTab("audit", auditBtn);
    if (settingsBtn) { tabs.insertBefore(teamBtn, settingsBtn); tabs.insertBefore(auditBtn, settingsBtn); }
    else { tabs.append(teamBtn, auditBtn); }
  }

  const teamPage = document.createElement("div");
  teamPage.className = "tabpage"; teamPage.id = "tab-team"; teamPage.style.display = "none";
  teamPage.innerHTML = `
    <div class="panel">
      <h2 style="margin-bottom:6px">👥 Team</h2>
      <p class="hint" style="margin-bottom:14px">Exactly <b>one owner</b> (👑) sees everything.
        Each team member sees <b>only their job's tabs</b>: Support = Messages, Feedback,
        Orders + Customers (view); Orders = Orders, Customers, Messages; Products =
        Products, Categories, Media; Sales = Dashboard, Orders, Customers, Coupons,
        Reports, Visitors; Staff = Orders, Products (stock), Messages; Manager =
        everything except Team + Settings. The owner cannot be removed — ownership
        can only be transferred.</p>
      <div id="teamRows"></div>
      <div id="inviteRows" style="margin-top:14px"></div>
    </div>
    <div class="panel" id="addMemberPanel">
      <h2 style="margin-bottom:6px">➕ Add a team member</h2>
      <p class="hint" style="margin-bottom:14px">Type their name, email and a password, pick their
        job — they can log in <b>straight away</b> with that email + password and work on the store.
        You can deactivate them, reset their password, or remove them any time below.</p>
      <form onsubmit="addTeamMemberUI(event)" class="form-grid">
        <div class="fld"><label>Name *</label><input id="tm_name" required placeholder="e.g. Ahmed"></div>
        <div class="fld"><label>Email *</label><input id="tm_email" type="email" required placeholder="ahmed@example.com"></div>
        <div class="fld"><label>Password * (6+ characters)</label>
          <input id="tm_password" type="text" required minlength="6" placeholder="Set their password"></div>
        <div class="fld"><label>Job / role</label>
          <select id="tm_job">
            <option>Staff</option><option>Sales</option><option>Orders</option>
            <option>Products</option><option>Support</option><option>Manager</option>
          </select></div>
        <div class="full"><button class="btn accent" type="submit">➕ Add team member</button></div>
      </form>
    </div>
    <div class="panel" id="invitePanel">
      <h2 style="margin-bottom:6px">Invite a colleague by link (optional)</h2>
      <p class="hint" style="margin-bottom:14px">Type their email and press Invite — you get a private
        link to copy and send them yourself (WhatsApp/email). No email is sent automatically.
        The link works once and expires in 7 days; they set their own name + password.</p>
      <form onsubmit="inviteColleagueUI(event)" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div class="fld" style="flex:1;min-width:220px;margin:0"><label>Colleague email</label>
          <input id="inv_email" type="email" required placeholder="colleague@example.com"></div>
        <div class="fld" style="margin:0"><label>Job / role</label>
          <select id="inv_job"><option>Staff</option><option>Sales</option><option>Orders</option>
          <option>Products</option><option>Support</option><option>Manager</option></select></div>
        <button class="btn accent" type="submit">✉️ Create invite link</button>
      </form>
      <div id="inviteLinkBox" style="margin-top:14px"></div>
    </div>
    <div class="panel" id="ownerAccountPanel">
      <h2 style="margin-bottom:6px">Owner email + password login</h2>
      <p class="hint" style="margin-bottom:14px">Optional: give the owner account its own email + password
        (needed before transferring ownership if you still log in with the shared owner password).</p>
      <form onsubmit="setOwnerAccountUI(event)" class="form-grid">
        <div class="fld"><label>Your name</label><input id="own_name" placeholder="Owner name"></div>
        <div class="fld"><label>Your email</label><input id="own_email" type="email" required></div>
        <div class="fld"><label>New password (6+)</label><input id="own_password" type="password" required minlength="6"></div>
        <div class="full"><button class="btn" type="submit">Save owner login</button></div>
      </form>
    </div>
    <div class="panel" id="resetPanel">
      <h2 style="margin-bottom:6px">🔄 Start counters from zero</h2>
      <p class="hint" style="margin-bottom:14px">Clears orders, visitor counts and customer feedback
        so every visit and every sale counts from now on. Products, team, settings and the
        audit log are kept. This cannot be undone.</p>
      <button class="btn" style="background:#b33" onclick="resetStoreDataUI()">Reset orders, visitors &amp; feedback to zero</button>
    </div>`;
  const auditPage = document.createElement("div");
  auditPage.className = "tabpage"; auditPage.id = "tab-audit"; auditPage.style.display = "none";
  auditPage.innerHTML = `
    <div class="panel">
      <h2 style="margin-bottom:6px">🧾 Audit log</h2>
      <p class="hint" style="margin-bottom:14px" id="auditNote">Every admin action is recorded here.
        Entries cannot be edited or deleted.</p>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-bottom:14px">
        <div class="fld" style="margin:0;flex:1;min-width:160px"><label>User (email)</label>
          <input id="auditUser" placeholder="e.g. ahmed@" oninput="renderAudit()"></div>
        <div class="fld" style="margin:0;flex:1;min-width:160px"><label>Action</label>
          <input id="auditAction" placeholder="e.g. coupon, product.price" oninput="renderAudit()"></div>
        <div class="fld" style="margin:0"><label>From</label>
          <input id="auditFrom" type="date" onchange="renderAudit()"></div>
        <div class="fld" style="margin:0"><label>To</label>
          <input id="auditTo" type="date" onchange="renderAudit()"></div>
        <div class="fld" style="margin:0;flex:1;min-width:160px"><label>Search all</label>
          <input id="auditFilter" placeholder="email, action, product…" oninput="renderAudit()"></div>
      </div>
      <p class="hint" id="auditCount" style="margin-bottom:10px"></p>
      <div style="overflow:auto">
      <table class="tbl">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Target</th><th>Details</th></tr></thead>
        <tbody id="auditRows"></tbody>
      </table>
      </div>
    </div>`;
  const host = $("#adminContent") || $("#tab-settings").parentNode;
  host.append(teamPage, auditPage);
}
function renderTeam() {
  const box = $("#teamRows");
  if (!box) return;
  const owner = isOwner();
  const me = DATA.me || {};
  const members = [...(DATA.team || [])].sort((a, b) =>
    (a.role === "owner" ? 0 : 1) - (b.role === "owner" ? 0 : 1));
  const ownerRow = members.some(m => m.role === "owner") ? "" : `
    <div class="msg-card" style="margin-bottom:8px">👑 <b>Owner</b> — logs in with the owner
      password
      <span class="status delivered">owner</span></div>`;
  box.innerHTML = ownerRow + (members.length ? members.map(m => `
    <div class="msg-card" style="margin-bottom:8px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      <div style="flex:1;min-width:200px">
        ${m.role === "owner" ? "👑" : "🧑"} <b>${esc(m.name)}</b>
        <span class="status ${m.role === "owner" ? "delivered" : "confirmed"}">${esc(m.role === "owner" ? "owner" : (m.jobTitle || "colleague"))}</span>
        ${m.active === false ? '<span class="status cancelled">deactivated</span>' : ""}
        ${m.id === me.id ? '<span class="code">you</span>' : ""}<br>
        <small>✉️ ${esc(m.email)} · joined ${fmtDate(m.createdAt)}</small>
      </div>
      ${owner && m.role !== "owner" ? `
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${m.active === false
          ? `<button class="btn ghost small" onclick="setMemberActiveUI('${m.id}','${esc(m.name)}',true)">Reactivate</button>`
          : `<button class="btn ghost small" onclick="setMemberActiveUI('${m.id}','${esc(m.name)}',false)">Deactivate</button>`}
        <button class="btn ghost small" onclick="resetMemberPasswordUI('${m.id}','${esc(m.name)}')">Reset password</button>
        <button class="btn ghost small" onclick="transferUI('${m.id}','${esc(m.name)}')">👑 Transfer ownership</button>
        <button class="btn small" style="background:#b33" onclick="removeColleagueUI('${m.id}','${esc(m.name)}')">Remove</button>
      </div>` : ""}
    </div>`).join("") : "");
  const invites = DATA.invites || [];
  $("#inviteRows").innerHTML = invites.length
    ? `<h3 style="margin-bottom:8px">Pending invites</h3>` + invites.map(i => `
      <div class="msg-card" style="margin-bottom:8px">✉️ <b>${esc(i.email)}</b>
        <span class="status new">invited</span><br>
        <small>Invited by ${esc(i.createdBy)} · expires ${fmtDate(i.expiresAt)}.
        Lost the link? Invite the same email again to make a fresh one.</small></div>`).join("")
    : "";
  $("#invitePanel").style.display = owner ? "" : "none";
  if ($("#addMemberPanel")) $("#addMemberPanel").style.display = owner ? "" : "none";
  if ($("#resetPanel")) $("#resetPanel").style.display = owner ? "" : "none";
  $("#ownerAccountPanel").style.display = owner ? "" : "none";
  if (!owner) box.insertAdjacentHTML("beforeend",
    `<p class="hint">🔒 Team management is owner-only. You can see the team, but only the owner adds, deactivates, removes, or transfers ownership.</p>`);
}
async function addTeamMemberUI(ev) {
  ev.preventDefault();
  try {
    const r = await Store.addTeamMember({
      name: $("#tm_name").value.trim(), email: $("#tm_email").value.trim(),
      password: $("#tm_password").value, jobTitle: $("#tm_job").value });
    ev.target.reset();
    await loadData(); renderAll();
    toast(r.member.name + " added ✓ They can log in now with their email + password.");
  } catch (e) { toast(e.message); }
}
async function setMemberActiveUI(id, name, active) {
  if (!active && !confirm("Deactivate " + name + "? They cannot log in until you reactivate them.")) return;
  try {
    await Store.setMemberActive(id, active);
    await loadData(); renderAll();
    toast(name + (active ? " reactivated ✓" : " deactivated — login blocked"));
  } catch (e) { toast(e.message); }
}
async function resetMemberPasswordUI(id, name) {
  const password = prompt("New password for " + name + " (6+ characters):");
  if (!password) return;
  try {
    await Store.resetMemberPassword(id, password);
    await loadData(); renderAudit();
    toast("Password reset for " + name + " ✓ Tell them the new password.");
  } catch (e) { toast(e.message); }
}
async function resetStoreDataUI() {
  if (!confirm("Start from zero?\n\nOrders, visitor counts and customer feedback will be cleared. Products, team and settings stay. This cannot be undone.")) return;
  if (!confirm("Are you sure? Every visit and every sale will count from now on.")) return;
  try {
    const r = await Store.resetStoreData();
    await loadData(); renderAll();
    toast("Counters reset to zero ✓ Cleared " + r.cleared.orders + " orders, " +
      r.cleared.visitorEvents + " visitor events, " + r.cleared.feedback + " feedback.");
  } catch (e) { toast(e.message); }
}
async function inviteColleagueUI(ev) {
  ev.preventDefault();
  try {
    const r = await Store.inviteColleague($("#inv_email").value.trim(), ($("#inv_job")||{}).value || "Staff");
    const link = location.origin + location.pathname.replace(/[^/]*$/, "") + r.invitePath;
    $("#inviteLinkBox").innerHTML = `
      <div class="msg-card">✅ Invite created for <b>${esc(r.invite.email)}</b> — copy this private
        link and send it to them yourself (WhatsApp/email). It works once, expires in 7 days.
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <input id="inviteLink" readonly value="${esc(link)}" style="flex:1;min-width:240px;padding:9px;border:1px solid #bbb;border-radius:10px">
          <button class="btn small" type="button" onclick="copyInviteLink()">📋 Copy link</button>
        </div></div>`;
    ev.target.reset();
    await loadData(); renderTeam(); renderAudit();
  } catch (e) { toast(e.message); }
}
function copyInviteLink() {
  const el = $("#inviteLink");
  el.select();
  if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(() => toast("Invite link copied ✓"));
  else { document.execCommand("copy"); toast("Invite link copied ✓"); }
}
async function removeColleagueUI(id, name) {
  if (!confirm("Remove " + name + " from the team? They lose admin access immediately.")) return;
  try {
    await Store.removeColleague(id);
    await loadData(); renderAll(); toast(name + " removed");
  } catch (e) { toast(e.message); }
}
async function transferUI(id, name) {
  const hasOwnerRecord = (DATA.team || []).some(m => m.role === "owner");
  let my = {};
  if (!hasOwnerRecord) {
    const email = prompt("Transfer ownership to " + name + "?\n\nYou will continue as a colleague. " +
      "Type YOUR email for your colleague login:");
    if (!email) return;
    const password = prompt("Choose YOUR colleague password (6+ characters):");
    if (!password) return;
    my = { email, password, name: (DATA.me && DATA.me.name) || "Previous owner" };
  } else if (!confirm("Transfer ownership to " + name + "?\n\nThey become the one owner; " +
      "you continue as a colleague with your current email + password login.")) return;
  try {
    await Store.transferOwnership(id, my);
    await loadData(); showAdmin();
    toast("Ownership transferred to " + name + " — you are now a colleague.");
  } catch (e) { toast(e.message); }
}
async function setOwnerAccountUI(ev) {
  ev.preventDefault();
  try {
    await Store.setOwnerAccount($("#own_email").value.trim(),
      $("#own_name").value.trim(), $("#own_password").value);
    ev.target.reset();
    await loadData(); renderAll(); toast("Owner login saved ✓");
  } catch (e) { toast(e.message); }
}
function renderAudit() {
  const rows = $("#auditRows");
  if (!rows) return;
  const val = id => { const el = document.getElementById(id); return el ? el.value : ""; };
  const q = val("auditFilter").toLowerCase();
  const list = filterAudit(DATA.auditLog || [], {
      user: val("auditUser"), action: val("auditAction"),
      from: val("auditFrom"), to: val("auditTo") })
    .filter(e => !q ||
      [e.actorEmail, e.actorRole, e.action, e.target, e.details]
        .join(" ").toLowerCase().includes(q));
  const count = $("#auditCount");
  if (count) count.textContent = list.length + " of " +
    (DATA.auditLog || []).length + " entries";
  $("#auditNote").textContent = isOwner()
    ? "Every admin action is recorded here. Entries cannot be edited or deleted."
    : "Your own actions are recorded here (the owner sees the full log). Entries cannot be edited or deleted.";
  rows.innerHTML = list.length ? list.map(e => `
    <tr>
      <td><small>${fmtDate(e.ts)}</small></td>
      <td><b>${esc(e.actorEmail)}</b><br><small>${esc(e.actorRole)}</small></td>
      <td><span class="code">${esc(e.action)}</span></td>
      <td>${esc(e.target)}</td>
      <td><small>${esc(e.details)}</small></td>
    </tr>`).join("") : `<tr><td colspan="5">No audit entries yet.</td></tr>`;
}
/* Invite link landing: admin.html?invite=TOKEN → set name + password → colleague. */
async function showInviteAccept(inviteToken) {
  const box = $("#loginBox");
  box.style.display = "block";
  let info = null;
  try { info = await Store.inviteInfo(inviteToken); } catch (e) { /* shown below */ }
  box.innerHTML = info ? `
    <h2 style="color:var(--primary);margin-bottom:6px">👥 Join ${esc(info.storeName || CFG.brand)}</h2>
    <p style="opacity:.7;margin-bottom:20px">You were invited as a <b>colleague</b> (${esc(info.email)}).
      Set your name and password — this becomes your own admin login.</p>
    <form id="acceptInviteForm">
      <div class="fld"><label>Your name</label><input id="acc_name" required autocomplete="name"></div>
      <div class="fld"><label>Choose a password (6+)</label>
        <input id="acc_password" type="password" required minlength="6" autocomplete="new-password"></div>
      <button class="btn" type="submit" style="width:100%">Join the team</button>
    </form>`
  : `
    <h2 style="color:var(--primary);margin-bottom:6px">Invite link problem</h2>
    <p style="opacity:.7;margin-bottom:20px">This invite link is invalid, already used, or expired.
      Ask the store owner to create a fresh invite link for you.</p>
    <a class="btn ghost" href="admin.html">Go to admin login</a>`;
  const form = $("#acceptInviteForm");
  if (form) form.addEventListener("submit", async ev => {
    ev.preventDefault();
    try {
      await Store.acceptInvite(inviteToken, $("#acc_name").value.trim(), $("#acc_password").value);
      history.replaceState(null, "", location.pathname);
      await loadData(); showAdmin();
      toast("Welcome to the team ✓");
    } catch (e) { toast(e.message); }
  });
}
/* ---- Dashboard, reports, CSV export ----
   Revenue = sum of order totals excluding cancelled orders (money actually
   expected/collected). Date ranges are inclusive on both ends (local time).
   Colleagues can view/export/report; export + report generation are audit-logged. */
const ORDERS_CSV_COLUMNS = ["Order ID", "Date", "Time", "Customer Name", "WhatsApp",
  "Email", "Address", "Product Code", "Product Name", "Quantity", "Unit Price",
  "Delivery Fee", "Total", "Currency", "Status", "Handled By"];
function csvEscape(v) {
  const s = String(v ?? "");
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
const pad2 = n => String(n).padStart(2, "0");
function localDateStr(d) {
  return d.getFullYear() + "-" + pad2(d.getMonth() + 1) + "-" + pad2(d.getDate());
}
function buildOrdersCSV(orders) {
  const rows = orders.map(o => {
    const d = new Date(o.createdAt);
    const c = o.customer || {};
    return [o.id, localDateStr(d),
      pad2(d.getHours()) + ":" + pad2(d.getMinutes()) + ":" + pad2(d.getSeconds()),
      c.name || "", c.whatsapp || "", c.email || o.customerEmail || "", c.address || "",
      o.productCode || "", o.productName || "", o.qty, o.price, o.deliveryFee,
      o.total, o.currency || CFG.currency, o.status, o.handledBy || ""];
  });
  // UTF-8 BOM so Excel opens Arabic text correctly.
  return "\uFEFF" + [ORDERS_CSV_COLUMNS, ...rows]
    .map(r => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";
}
function rangeBounds(from, to) {
  return { start: from ? new Date(from + "T00:00:00") : null,
           end: to ? new Date(to + "T23:59:59.999") : null };
}
function inRange(iso, from, to) {
  const { start, end } = rangeBounds(from, to);
  const t = new Date(iso);
  return (!start || t >= start) && (!end || t <= end);
}
function filterOrders(orders, f) {
  return orders.filter(o =>
    (!f.status || f.status === "all" || o.status === f.status) &&
    inRange(o.createdAt, f.from, f.to));
}
function currentOrderFilters() {
  const el = id => { const e = document.getElementById(id); return e ? e.value : ""; };
  return { status: el("of_status") || "all", from: el("of_from"), to: el("of_to") };
}
function filteredOrders() { return filterOrders(DATA.orders, currentOrderFilters()); }
const liveOrders = list => list.filter(o => o.status !== "cancelled");
function topProducts(orders, by) {
  const map = {};
  for (const o of liveOrders(orders)) {
    const k = o.productCode || o.productName;
    map[k] = map[k] || { code: o.productCode || "", name: o.productName || "",
                         qty: 0, revenue: 0 };
    map[k].qty += Number(o.qty) || 0;
    map[k].revenue += Number(o.total) || 0;
  }
  return Object.values(map).sort((a, b) => b[by] - a[by]);
}
function computeReport(orders, from, to) {
  const inR = orders.filter(o => inRange(o.createdAt, from, to));
  const live = liveOrders(inR);
  const revenue = live.reduce((s, o) => s + (Number(o.total) || 0), 0);
  const deliveryFees = live.reduce((s, o) => s + (Number(o.deliveryFee) || 0), 0);
  const byStatus = {};
  for (const o of inR) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
  // New vs returning: first-ever order date per customer (email, else WhatsApp).
  const firstSeen = {};
  for (const o of orders) {
    const key = normEmail((o.customer && o.customer.email) || o.customerEmail) ||
      String((o.customer && o.customer.whatsapp) || "").replace(/\D/g, "");
    if (!key) continue;
    if (!firstSeen[key] || o.createdAt < firstSeen[key]) firstSeen[key] = o.createdAt;
  }
  const { start } = rangeBounds(from, to);
  const seenInRange = new Set();
  let newCustomers = 0, returningCustomers = 0;
  for (const o of inR) {
    const key = normEmail((o.customer && o.customer.email) || o.customerEmail) ||
      String((o.customer && o.customer.whatsapp) || "").replace(/\D/g, "");
    if (!key || seenInRange.has(key)) continue;
    seenInRange.add(key);
    if (!start || new Date(firstSeen[key]) >= start) newCustomers++;
    else returningCustomers++;
  }
  return { from, to, totalOrders: inR.length, revenue, deliveryFees,
    averageOrderValue: live.length ? revenue / live.length : 0,
    byStatus, topByQty: topProducts(inR, "qty").slice(0, 5),
    topByRevenue: topProducts(inR, "revenue").slice(0, 5),
    newCustomers, returningCustomers };
}
function buildReportCSV(r) {
  const lines = [
    ["Report", CFG.brand], ["From", r.from || "beginning"], ["To", r.to || "today"],
    ["Currency", CFG.currency], [],
    ["Metric", "Value"],
    ["Total orders", r.totalOrders],
    ["Total revenue (excl. cancelled)", r.revenue],
    ["Delivery fees collected", r.deliveryFees],
    ["Average order value", Math.round(r.averageOrderValue * 100) / 100],
    ["New customers", r.newCustomers],
    ["Returning customers", r.returningCustomers], [],
    ["Orders by status", "Count"],
    ...Object.entries(r.byStatus).map(([s, n]) => [s, n]), [],
    ["Top products by quantity", "Code", "Quantity", "Revenue"],
    ...r.topByQty.map(p => [p.name, p.code, p.qty, p.revenue]), [],
    ["Top products by revenue", "Code", "Quantity", "Revenue"],
    ...r.topByRevenue.map(p => [p.name, p.code, p.qty, p.revenue]),
  ];
  return "\uFEFF" + lines.map(row => row.map(csvEscape).join(",")).join("\r\n") + "\r\n";
}
function computeDashboard(orders, messages, products, now) {
  now = now || new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const windowStats = days => {
    const start = new Date(dayStart.getTime() - (days - 1) * 864e5);
    const list = orders.filter(o => new Date(o.createdAt) >= start);
    return { orders: list.length,
             revenue: liveOrders(list).reduce((s, o) => s + (Number(o.total) || 0), 0) };
  };
  return {
    today: windowStats(1), last7: windowStats(7), last30: windowStats(30),
    pending: orders.filter(o => o.status === "new").length,
    newMessages: messages.filter(m => !m.read).length,
    lowStock: products.filter(p => p.active !== false && Number(p.stock) <= 5),
  };
}
function revenueByDay(orders, days, now) {
  now = now || new Date();
  const out = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    const key = localDateStr(d);
    const revenue = liveOrders(orders)
      .filter(o => localDateStr(new Date(o.createdAt)) === key)
      .reduce((s, o) => s + (Number(o.total) || 0), 0);
    out.push({ date: key, label: pad2(d.getDate()) + "/" + pad2(d.getMonth() + 1), revenue });
  }
  return out;
}
function downloadCSV(filename, text) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function exportOrdersCSV() {
  const f = currentOrderFilters();
  const rows = filteredOrders();
  downloadCSV(CFG.slug + "-orders-" + localDateStr(new Date()) + ".csv",
    buildOrdersCSV(rows));
  try {
    await Store.logClientAudit("orders.export", "orders",
      "Exported " + rows.length + " orders (status=" + f.status +
      ", from=" + (f.from || "beginning") + ", to=" + (f.to || "today") + ")");
    await loadData(); renderAudit(); renderDashboard();
  } catch (e) { /* export already downloaded */ }
  toast("Exported " + rows.length + " orders ✓");
}
let LAST_REPORT = null;
async function generateReport(ev) {
  if (ev) ev.preventDefault();
  const from = $("#rp_from").value, to = $("#rp_to").value;
  if (from && to && from > to) { toast("From date must be before to date."); return; }
  LAST_REPORT = computeReport(DATA.orders, from, to);
  renderReport();
  try {
    await Store.logClientAudit("report.generate", "report",
      "Report " + (from || "beginning") + " → " + (to || "today") + ": " +
      LAST_REPORT.totalOrders + " orders, revenue " + LAST_REPORT.revenue + " " + CFG.currency);
    await loadData(); renderAudit(); renderDashboard();
  } catch (e) { /* report already shown */ }
}
function renderReport() {
  const r = LAST_REPORT;
  if (!r) return;
  const statusRows = Object.entries(r.byStatus)
    .map(([s, n]) => `<tr><td><span class="status ${esc(s)}">${esc(s)}</span></td><td>${n}</td></tr>`).join("");
  const topRows = list => list.map(p =>
    `<tr><td><b>${esc(p.name)}</b> <span class="code">${esc(p.code)}</span></td>
     <td>${p.qty}</td><td>${money(p.revenue)}</td></tr>`).join("") ||
    `<tr><td colspan="3">No orders in this range.</td></tr>`;
  $("#reportPrint").innerHTML = `
    <h2>${esc(CFG.brand)} — sales report</h2>
    <p class="hint">${esc(r.from || "Beginning")} → ${esc(r.to || "today")} ·
      revenue excludes cancelled orders · generated ${new Date().toLocaleString()}</p>
    <div class="stat-row">
      <div class="stat"><b>${r.totalOrders}</b>Total orders</div>
      <div class="stat"><b>${money(r.revenue)}</b>Total revenue</div>
      <div class="stat"><b>${money(r.deliveryFees)}</b>Delivery fees</div>
      <div class="stat"><b>${money(r.averageOrderValue)}</b>Avg order value</div>
      <div class="stat"><b>${r.newCustomers}</b>New customers</div>
      <div class="stat"><b>${r.returningCustomers}</b>Returning customers</div>
    </div>
    <h3 style="margin:18px 0 8px">Orders by status</h3>
    <table class="tbl"><tbody>${statusRows || '<tr><td>No orders in this range.</td></tr>'}</tbody></table>
    <h3 style="margin:18px 0 8px">Top products by quantity</h3>
    <table class="tbl"><thead><tr><th>Product</th><th>Qty</th><th>Revenue</th></tr></thead>
      <tbody>${topRows(r.topByQty)}</tbody></table>
    <h3 style="margin:18px 0 8px">Top products by revenue</h3>
    <table class="tbl"><thead><tr><th>Product</th><th>Qty</th><th>Revenue</th></tr></thead>
      <tbody>${topRows(r.topByRevenue)}</tbody></table>`;
  $("#reportActions").style.display = "flex";
}
function downloadReportCSV() {
  if (!LAST_REPORT) { toast("Generate the report first."); return; }
  downloadCSV(CFG.slug + "-report-" + (LAST_REPORT.from || "start") + "-to-" +
    (LAST_REPORT.to || localDateStr(new Date())) + ".csv", buildReportCSV(LAST_REPORT));
}
function printReport() {
  if (!LAST_REPORT) { toast("Generate the report first."); return; }
  document.body.classList.add("printing-report");
  window.print();
  setTimeout(() => document.body.classList.remove("printing-report"), 500);
}
function buildDashboardUI() {
  if ($("#tab-dashboard")) return;
  const printCss = document.createElement("style");
  printCss.textContent = `@media print {
    body.printing-report * { visibility: hidden; }
    body.printing-report #reportPrint, body.printing-report #reportPrint * { visibility: visible; }
    body.printing-report #reportPrint { position: absolute; inset: 0; padding: 24px; }
  }`;
  document.head.appendChild(printCss);

  const tabs = document.querySelector(".tabs");
  if (!tabs.querySelector('[data-tab="dashboard"]')) { // static sidebar has them
    const dashBtn = document.createElement("button");
    dashBtn.textContent = "📊 Dashboard"; dashBtn.dataset.tab = "dashboard";
    dashBtn.onclick = () => showTab("dashboard", dashBtn);
    tabs.prepend(dashBtn);
    const settingsBtn = [...tabs.querySelectorAll("button")]
      .find(b => b.textContent.includes("Settings"));
    const reportBtn = document.createElement("button");
    reportBtn.textContent = "📈 Reports"; reportBtn.dataset.tab = "reports";
    reportBtn.onclick = () => showTab("reports", reportBtn);
    if (settingsBtn) tabs.insertBefore(reportBtn, settingsBtn); else tabs.append(reportBtn);
  }

  const dash = document.createElement("div");
  dash.className = "tabpage"; dash.id = "tab-dashboard"; dash.style.display = "none";
  dash.innerHTML = `
    <div class="panel">
      <h2 style="margin-bottom:14px">📊 Dashboard</h2>
      <div class="stat-row" id="dashCards"></div>
      <div id="dashAlerts"></div>
    </div>
    <div class="panel">
      <h2 style="margin-bottom:6px">Revenue — last 14 days</h2>
      <p class="hint" style="margin-bottom:10px">Excludes cancelled orders.</p>
      <div id="dashChart"></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
      <div class="panel"><h2 style="margin-bottom:12px">🏆 Top products</h2><div id="dashTop"></div></div>
      <div class="panel"><h2 style="margin-bottom:12px">🧾 Order status</h2><div id="dashStatus"></div></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
      <div class="panel"><h2 style="margin-bottom:12px">🕐 Recent orders</h2><div id="dashRecent"></div></div>
      <div class="panel"><h2 style="margin-bottom:12px">🧾 Recent activity</h2><div id="dashAudit"></div></div>
    </div>`;
  const reports = document.createElement("div");
  reports.className = "tabpage"; reports.id = "tab-reports"; reports.style.display = "none";
  const today = localDateStr(new Date());
  const monthAgo = localDateStr(new Date(Date.now() - 29 * 864e5));
  reports.innerHTML = `
    <div class="panel">
      <h2 style="margin-bottom:6px">📈 Date-range report</h2>
      <p class="hint" style="margin-bottom:14px">Pick a range (both dates included). Revenue excludes
        cancelled orders. Generating a report is recorded in the audit log.</p>
      <form onsubmit="generateReport(event)" style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
        <div class="fld" style="margin:0"><label>From</label>
          <input id="rp_from" type="date" value="${monthAgo}"></div>
        <div class="fld" style="margin:0"><label>To</label>
          <input id="rp_to" type="date" value="${today}"></div>
        <button class="btn accent" type="submit">Generate report</button>
      </form>
      <div id="reportActions" style="display:none;gap:10px;margin-top:14px;flex-wrap:wrap">
        <button class="btn small" onclick="downloadReportCSV()">⬇️ Download report CSV</button>
        <button class="btn ghost small" onclick="printReport()">🖨️ Print report</button>
      </div>
      <div style="display:flex;gap:10px;margin-top:14px;flex-wrap:wrap">
        <button class="btn ghost small" onclick="exportCustomersCSV()">⬇️ Customers CSV</button>
        <button class="btn ghost small" onclick="exportProductsCSV()">⬇️ Products CSV</button>
        <span class="hint">Exports are recorded in the audit log.</span>
      </div>
    </div>
    <div class="panel" id="reportPrint"><p class="hint">No report yet — pick dates and press Generate.</p></div>`;
  const host = $("#adminContent") || $("#tab-products").parentNode;
  host.prepend(dash);
  host.append(reports);

  // Orders filter bar + CSV export (respects the filters).
  const ordersPanel = $("#tab-orders .panel");
  const bar = document.createElement("div");
  bar.innerHTML = `
    <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end;margin-bottom:16px">
      <div class="fld" style="margin:0"><label>Status</label>
        <select id="of_status" onchange="renderOrders()">
          <option value="all">All statuses</option><option>new</option>
          <option>confirmed</option><option>delivered</option><option>cancelled</option>
        </select></div>
      <div class="fld" style="margin:0"><label>From</label>
        <input id="of_from" type="date" onchange="renderOrders()"></div>
      <div class="fld" style="margin:0"><label>To</label>
        <input id="of_to" type="date" onchange="renderOrders()"></div>
      <button class="btn accent small" onclick="exportOrdersCSV()">⬇️ Export CSV</button>
      <span class="hint" id="ordersCount"></span>
    </div>`;
  ordersPanel.insertBefore(bar, $("#ordersList"));
}
function renderDashboard() {
  const cards = $("#dashCards");
  if (!cards) return;
  const d = computeDashboard(DATA.orders, DATA.messages, DATA.products);
  const card = (label, s) => `<div class="stat"><b>${s.orders}</b>${label} orders<br>
    <span class="price">${money(s.revenue)}</span></div>`;
  cards.innerHTML = card("Today", d.today) + card("Last 7 days", d.last7) +
    card("Last 30 days", d.last30) +
    (DATA.analytics ? (() => { const va = computeVisitorAnalytics(DATA.analytics,
        DATA.orders, DATA.customers, 30);
        return `<div class="stat"><b>${va.todayVisitors}</b>Visitors today<br>
          <span class="price">${va.newVisitors} new · ${va.returningVisitors} returning (30d)</span></div>`; })() : "") +
    `<div class="stat"><b>${d.pending}</b>Pending (new) orders</div>
     <div class="stat"><b>${d.newMessages}</b>New messages</div>
     <div class="stat"><b>${d.lowStock.length}</b>Low-stock alerts</div>`;
  $("#dashAlerts").innerHTML =
    (d.lowStock.length ? `<div class="rule" style="margin-top:14px">⚠️ <b>Low stock:</b> ` +
      d.lowStock.map(p => esc(p.name) + " (" + esc(p.code) + ") — " + p.stock + " left").join(" · ") +
      `</div>` : "");
  const days = revenueByDay(DATA.orders, 14);
  const max = Math.max(1, ...days.map(x => x.revenue));
  const W = 700, H = 180, bw = W / days.length;
  $("#dashChart").innerHTML = `<svg viewBox="0 0 ${W} ${H + 34}" style="width:100%;height:auto" role="img"
      aria-label="Revenue by day, last 14 days">` +
    days.map((x, i) => {
      const h = Math.round((x.revenue / max) * (H - 24));
      return `<rect x="${(i * bw + 4).toFixed(1)}" y="${H - h}" width="${(bw - 8).toFixed(1)}"
          height="${h}" rx="4" fill="var(--primary,#333)"><title>${x.date}: ${money(x.revenue)}</title></rect>
        <text x="${(i * bw + bw / 2).toFixed(1)}" y="${H + 16}" text-anchor="middle"
          font-size="11" fill="currentColor">${x.label}</text>
        ${x.revenue ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H - h - 5}" text-anchor="middle"
          font-size="10" fill="currentColor">${Math.round(x.revenue)}</text>` : ""}`;
    }).join("") + `</svg>`;
  const top = topProducts(DATA.orders, "qty").slice(0, 5);
  $("#dashTop").innerHTML = top.length ? top.map((p, i) =>
    `<div class="msg-card" style="margin-bottom:8px">${i + 1}. <b>${esc(p.name)}</b>
     <span class="code">${esc(p.code)}</span><br>
     <small>${p.qty} sold · ${money(p.revenue)}</small></div>`).join("")
    : "<p>No orders yet.</p>";
  const byStatus = {};
  for (const o of DATA.orders) byStatus[o.status] = (byStatus[o.status] || 0) + 1;
  $("#dashStatus").innerHTML = Object.keys(byStatus).length
    ? ["new", "confirmed", "delivered", "cancelled"].filter(s => byStatus[s]).map(s =>
      `<div class="msg-card" style="margin-bottom:8px"><span class="status ${esc(s)}">${esc(s)}</span>
       <b>${byStatus[s]}</b> orders</div>`).join("")
    : "<p>No orders yet.</p>";
  $("#dashRecent").innerHTML = DATA.orders.slice(0, 5).map(o =>
    `<div class="msg-card" style="margin-bottom:8px"><b>${esc(o.productName)}</b> × ${o.qty}
     <span class="status ${esc(o.status)}">${esc(o.status)}</span><br>
     <small>${esc(o.customer.name)} · ${money(o.total)} · ${fmtDate(o.createdAt)}</small></div>`).join("")
    || "<p>No orders yet.</p>";
  $("#dashAudit").innerHTML = (DATA.auditLog || []).slice(0, 5).map(e =>
    `<div class="msg-card" style="margin-bottom:8px"><span class="code">${esc(e.action)}</span>
     <b>${esc(e.actorEmail)}</b><br><small>${esc(e.details)} · ${fmtDate(e.ts)}</small></div>`).join("")
    || "<p>No activity yet.</p>";
}
/* ================= Platform sections =================
   Sidebar layout + drawer + dense tables, brand-accented via the existing
   CSS variables (--primary/--accent/--soft/--bg/--ink) each store defines. */
function buildPlatformUI() {
  if ($("#platformCss")) return;
  const css = document.createElement("style");
  css.id = "platformCss";
  css.textContent = `
  .admin-layout{display:grid;grid-template-columns:208px 1fr;gap:18px;align-items:start;margin-top:6px}
  .tabs.sidebar{display:flex;flex-direction:column;gap:4px;position:sticky;top:14px;
    background:var(--soft,#f5f1ea);border:1px solid rgba(0,0,0,.08);border-radius:16px;padding:10px}
  .tabs.sidebar button{text-align:start;padding:9px 12px;border-radius:10px;border:0;background:transparent;
    font:inherit;font-weight:600;font-size:.93rem;cursor:pointer;color:inherit;width:100%}
  .tabs.sidebar button:hover{background:rgba(0,0,0,.06)}
  .tabs.sidebar button.on{background:var(--primary,#333);color:#fff}
  .admin-content{min-width:0}
  .admin-content .panel{margin-bottom:16px}
  .bulk-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:12px 0;
    padding:10px 12px;border:1px dashed var(--accent,#999);border-radius:12px;background:var(--soft,#f7f7f7)}
  .bulk-bar input{padding:8px 10px;border:1px solid #bbb;border-radius:9px;font:inherit;max-width:170px}
  .star-btn{background:none;border:0;cursor:pointer;font-size:1.05rem;color:var(--accent,#c90);padding:0 2px}
  .set-h{margin:20px 0 10px;padding-bottom:5px;border-bottom:2px solid var(--soft,#eee);
    color:var(--primary,#333);font-size:1rem}
  .zone-row{display:flex;gap:8px;margin-bottom:8px;flex-wrap:wrap}
  .zone-row input{padding:9px 11px;border:1px solid #bbb;border-radius:10px;font:inherit}
  .zone-row .zone-name{flex:1;min-width:160px}.zone-row .zone-fee{width:130px}
  .drawer-overlay{position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:900}
  .drawer{position:fixed;top:0;inset-inline-end:0;height:100dvh;width:min(440px,94vw);z-index:901;
    background:var(--bg,#fff);color:var(--ink,#222);overflow:auto;padding:22px;
    box-shadow:-12px 0 40px rgba(0,0,0,.25)}
  .drawer-close{float:inline-end;background:none;border:0;font-size:1.25rem;cursor:pointer;color:inherit}
  .drawer-line{display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid rgba(0,0,0,.08)}
  .drawer-line img{width:46px;height:46px;object-fit:cover;border-radius:9px}
  .drawer-totals{margin-top:12px}.drawer-totals>div{display:flex;justify-content:space-between;padding:3px 0}
  .drawer-totals .grand{font-weight:800;font-size:1.05rem;border-top:2px solid var(--soft,#ddd);padding-top:8px}
  .timeline{list-style:none;padding:0;margin:0}
  .timeline li{padding:7px 0 7px 16px;border-inline-start:3px solid var(--accent,#999);
    margin-inline-start:6px;position:relative}
  .media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:14px}
  .media-card{border:1px solid rgba(0,0,0,.1);border-radius:14px;overflow:hidden;background:var(--soft,#f7f7f7)}
  .media-card img,.media-card video{width:100%;height:118px;object-fit:cover;display:block;background:#0002}
  .media-card .media-meta{padding:10px;font-size:.85rem;word-break:break-all}
  .inv-input{width:96px;padding:8px;border:1px solid #bbb;border-radius:9px;font:inherit}
  .inv-reason{min-width:150px;padding:8px;border:1px solid #bbb;border-radius:9px;font:inherit}
  .cust-row{cursor:pointer}.cust-row:hover{background:rgba(0,0,0,.04)}
  @media (max-width:900px){
    .admin-layout{grid-template-columns:1fr}
    .tabs.sidebar{flex-direction:row;flex-wrap:wrap;position:static}
    .tabs.sidebar button{width:auto}
  }`;
  document.head.appendChild(css);
}

/* ---- Categories ---- */
function renderCategories() {
  const rows = $("#catRows");
  if (!rows) return;
  const cats = DATA.categories || [];
  rows.innerHTML = cats.length ? cats.map((c, i) => `
    <tr>
      <td style="white-space:nowrap">
        <button class="btn ghost small" ${i === 0 ? "disabled" : ""}
          onclick="moveCategory('${c.id}',-1)" title="Move up">↑</button>
        <button class="btn ghost small" ${i === cats.length - 1 ? "disabled" : ""}
          onclick="moveCategory('${c.id}',1)" title="Move down">↓</button>
      </td>
      <td><b>${esc(c.name)}</b></td>
      <td dir="rtl">${esc(c.nameAr || "—")}</td>
      <td>${DATA.products.filter(p => p.category === c.name).length}</td>
      <td style="white-space:nowrap">
        <button class="btn ghost small" onclick="editCategory('${c.id}')">Edit / rename</button>
        <button class="btn small" style="background:#b33" onclick="deleteCategoryUI('${c.id}')">Delete</button>
      </td>
    </tr>`).join("")
    : `<tr><td colspan="5">No categories yet — add the first one above.</td></tr>`;
}
function editCategory(id) {
  const c = (DATA.categories || []).find(x => x.id === id);
  if (!c) return;
  $("#cat_id").value = c.id; $("#cat_name").value = c.name;
  $("#cat_nameAr").value = c.nameAr || "";
  $("#catSaveBtn").textContent = "Save category";
  $("#catCancelBtn").style.display = "";
  $("#cat_name").focus();
}
function resetCategoryForm() {
  $("#cat_id").value = ""; $("#cat_name").value = ""; $("#cat_nameAr").value = "";
  $("#catSaveBtn").textContent = "+ Add category";
  $("#catCancelBtn").style.display = "none";
}
async function saveCategoryForm(ev) {
  ev.preventDefault();
  try {
    await Store.saveCategory({ id: $("#cat_id").value || undefined,
      name: $("#cat_name").value.trim(), nameAr: $("#cat_nameAr").value.trim() });
    resetCategoryForm();
    await loadData(); renderAll(); toast("Category saved ✓");
  } catch (e) { toast(e.message); }
}
async function deleteCategoryUI(id) {
  const c = (DATA.categories || []).find(x => x.id === id);
  if (!confirm("Delete category “" + (c ? c.name : id) + "”?")) return;
  try {
    await Store.deleteCategory(id);
    await loadData(); renderAll(); toast("Category deleted");
  } catch (e) { toast(e.message); }
}
async function moveCategory(id, dir) {
  const ids = (DATA.categories || []).map(c => c.id);
  const i = ids.indexOf(id), j = i + dir;
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  try {
    await Store.reorderCategories(ids);
    await loadData(); renderCategories(); renderAudit();
  } catch (e) { toast(e.message); }
}


/* ---- Customers ---- */
function renderCustomers() {
  const rows = $("#custRows");
  if (!rows) return;
  const q = ($("#custSearch") && $("#custSearch").value || "").toLowerCase();
  const list = (DATA.customers || []).filter(c => !q ||
    [c.name, c.email, c.whatsapp, c.address].join(" ").toLowerCase().includes(q));
  rows.innerHTML = list.length ? list.map((c, i) => `
    <tr class="cust-row" onclick="openCustomerDrawer(${i})" data-cust="${esc(c.email || c.whatsapp)}">
      <td><b>${esc(c.name)}</b><br><small>${esc(c.address || "")}</small></td>
      <td><small>${c.email ? "✉️ " + esc(c.email) + "<br>" : ""}
        ${c.whatsapp ? "📱 " + esc(c.whatsapp) : ""}</small></td>
      <td>${c.orderCount}</td>
      <td>${money(c.totalSpend)}</td>
      <td><small>${c.lastOrderAt ? fmtDate(c.lastOrderAt) : "—"}</small></td>
      <td>${c.registered
        ? '<span class="status delivered">account</span>'
        : '<span class="status confirmed">guest</span>'}</td>
    </tr>`).join("")
    : `<tr><td colspan="6">No customers yet — orders and account sign-ups appear here.</td></tr>`;
  rows._list = list;
}
function customerOrders(c) {
  const email = normEmail(c.email);
  const wa = String(c.whatsapp || "").replace(/\D/g, "");
  return DATA.orders.filter(o =>
    (c.id && o.customerId === c.id) ||
    (email && normEmail((o.customer && o.customer.email) || o.customerEmail) === email) ||
    (wa && String(o.customer && o.customer.whatsapp || "").replace(/\D/g, "") === wa));
}
function openCustomerDrawer(i) {
  const c = ($("#custRows")._list || [])[i];
  if (!c) return;
  const orders = customerOrders(c);
  openDrawer(`
    <h2 style="margin-bottom:4px">👤 ${esc(c.name)}</h2>
    <p class="hint">${c.registered ? "Registered account" : "Guest customer"}
      ${c.createdAt ? "· joined " + fmtDate(c.createdAt) : ""}</p>
    <p>${c.email ? "✉️ " + esc(c.email) + "<br>" : ""}
      ${c.whatsapp ? `📱 <a href="https://wa.me/${esc(String(c.whatsapp).replace(/\D/g, ""))}" target="_blank" rel="noopener">${esc(c.whatsapp)}</a><br>` : ""}
      ${c.address ? "📍 " + esc(c.address) : ""}</p>
    <div class="stat-row">
      <div class="stat"><b>${c.orderCount}</b>Orders</div>
      <div class="stat"><b>${money(c.totalSpend)}</b>Total spend</div>
      <div class="stat"><b>${c.lastOrderAt ? fmtDate(c.lastOrderAt).split(",")[0] : "—"}</b>Last order</div>
    </div>
    <h3 class="set-h">Order history</h3>
    ${orders.length ? orders.map(o => `
      <div class="msg-card" style="margin-bottom:8px;cursor:pointer"
        onclick="openOrderDrawer('${o.id}')">
        <b>${esc(o.productName)}</b> <span class="code">${esc(o.productCode)}</span> × ${o.qty}
        <span class="status ${esc(o.status)}">${esc(o.status)}</span><br>
        <span class="price">${money(o.total)}</span>
        <small>${esc(o.id)} · ${fmtDate(o.createdAt)}</small>
      </div>`).join("") : "<p>No orders yet.</p>"}`);
}

/* ---- Coupons ---- */
function renderCoupons() {
  const rows = $("#couponRows");
  if (!rows) return;
  const today = localDateStr(new Date());
  rows.innerHTML = (DATA.coupons || []).length ? DATA.coupons.map(c => {
    const expired = c.expiry && c.expiry < today;
    const exhausted = Number(c.usageLimit) > 0 &&
      Number(c.usedCount || 0) >= Number(c.usageLimit);
    const status = c.active === false ? "off" : expired ? "expired"
      : exhausted ? "limit reached" : "active";
    return `
    <tr>
      <td><b class="code">${esc(c.code)}</b></td>
      <td>${c.type === "percent" ? c.value + "% off" : money(c.value) + " off"}</td>
      <td>${c.expiry ? esc(c.expiry) : "—"}</td>
      <td>${c.usedCount || 0}${Number(c.usageLimit) > 0 ? " / " + c.usageLimit : ""}</td>
      <td>${Number(c.minSubtotal) > 0 ? money(c.minSubtotal) : "—"}</td>
      <td><span class="status ${status === "active" ? "delivered" : "cancelled"}">${status}</span></td>
      <td style="white-space:nowrap">
        <button class="btn ghost small" onclick="editCoupon('${c.id}')">Edit</button>
        <button class="btn small" style="background:#b33" onclick="deleteCouponUI('${c.id}')">Delete</button>
      </td>
    </tr>`;
  }).join("")
    : `<tr><td colspan="7">No coupons yet — create the first one above (e.g. WELCOME10, 10% off).</td></tr>`;
}
function editCoupon(id) {
  const c = (DATA.coupons || []).find(x => x.id === id);
  if (!c) return;
  $("#cp_id").value = c.id; $("#cp_code").value = c.code;
  $("#cp_type").value = c.type; $("#cp_value").value = c.value;
  $("#cp_expiry").value = c.expiry || "";
  $("#cp_limit").value = c.usageLimit || "";
  $("#cp_min").value = c.minSubtotal || "";
  $("#cp_active").checked = c.active !== false;
  $("#cpSaveBtn").textContent = "Save coupon";
  $("#cpCancelBtn").style.display = "";
  $("#cp_code").focus();
}
function resetCouponForm() {
  ["cp_id", "cp_code", "cp_value", "cp_expiry", "cp_limit", "cp_min"]
    .forEach(id => $("#" + id).value = "");
  $("#cp_type").value = "percent"; $("#cp_active").checked = true;
  $("#cpSaveBtn").textContent = "+ Create coupon";
  $("#cpCancelBtn").style.display = "none";
}
async function saveCouponForm(ev) {
  ev.preventDefault();
  try {
    await Store.saveCoupon({
      id: $("#cp_id").value || undefined,
      code: $("#cp_code").value.trim(), type: $("#cp_type").value,
      value: Number($("#cp_value").value), expiry: $("#cp_expiry").value,
      usageLimit: Number($("#cp_limit").value) || 0,
      minSubtotal: Number($("#cp_min").value) || 0,
      active: $("#cp_active").checked,
    });
    resetCouponForm();
    await loadData(); renderAll(); toast("Coupon saved ✓");
  } catch (e) { toast(e.message); }
}
async function deleteCouponUI(id) {
  const c = (DATA.coupons || []).find(x => x.id === id);
  if (!confirm("Delete coupon " + (c ? c.code : id) + "?")) return;
  try {
    await Store.deleteCoupon(id);
    await loadData(); renderAll(); toast("Coupon deleted");
  } catch (e) { toast(e.message); }
}

/* ---- Media library ---- */
async function renderMedia() {
  const box = $("#mediaList");
  if (!box || !DATA.me) return;
  try {
    const { media } = await Store.listMedia();
    box.innerHTML = media.length ? `<div class="media-grid">${media.map(m => {
      const label = m.url.startsWith("data:")
        ? "(uploaded file, stored in browser)"
        : m.url.length > 64 ? m.url.slice(0, 64) + "…" : m.url;
      const preview = m.kind === "video"
        ? (videoEmbed(m.url).type === "video"
            ? `<video src="${esc(m.url)}" muted preload="metadata"></video>`
            : `<div style="height:118px;display:flex;align-items:center;justify-content:center;font-size:2rem;background:#0002">🎬</div>`)
        : `<img src="${esc(m.url)}" alt="" loading="lazy">`;
      return `<div class="media-card">${preview}
        <div class="media-meta">
          <b>${m.kind === "video" ? "🎬 Video" : "🖼️ Image"}</b>
          ${m.uploaded ? '<span class="code">uploaded</span>' : '<span class="code">linked</span>'}<br>
          <small>${esc(label)}</small><br>
          <small>${m.usedBy.length ? "Used by: " + esc(m.usedBy.join(", ")) : "Not used by any product"}</small><br>
          ${m.deletable
            ? `<button class="btn small" style="background:#b33;margin-top:8px"
                 onclick="deleteMediaUI('${esc(m.url)}')">Delete unused upload</button>`
            : m.usedBy.length
              ? `<small style="opacity:.7">In use — cannot delete</small>`
              : `<small style="opacity:.7">Linked media — listed only</small>`}
        </div></div>`;
    }).join("")}</div>`
      : "<p>No media yet — product photos and videos appear here.</p>";
  } catch (e) {
    box.innerHTML = `<p class="hint">Could not load media: ${esc(e.message)}</p>`;
  }
}
async function deleteMediaUI(url) {
  if (!confirm("Delete this unused uploaded file? This cannot be undone.")) return;
  try {
    await Store.deleteMedia(url);
    await loadData(); renderAudit(); renderMedia();
    toast("Media deleted ✓");
  } catch (e) { toast(e.message); }
}

/* ---- Customers / products CSV (audit-logged exports) ---- */
function buildCustomersCSV(customers) {
  const cols = ["Name", "Email", "WhatsApp", "Address", "Orders",
    "Total Spend", "Currency", "Last Order", "Type"];
  const rows = customers.map(c => [c.name, c.email, c.whatsapp, c.address,
    c.orderCount, c.totalSpend, CFG.currency,
    c.lastOrderAt ? localDateStr(new Date(c.lastOrderAt)) : "",
    c.registered ? "account" : "guest"]);
  return "\uFEFF" + [cols, ...rows]
    .map(r => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";
}
function buildProductsCSV(products) {
  const cols = ["Code", "Name", "Name (Arabic)", "Category", "Price",
    "Old Price", "Currency", "Stock", "Featured", "Visible", "Videos", "Image"];
  const rows = products.map(p => [p.code, p.name, p.nameAr || "", p.category || "",
    p.price, p.oldPrice ?? "", CFG.currency, p.stock,
    p.featured ? "yes" : "no", p.active === false ? "no" : "yes",
    (p.videos || []).filter(v => v.url).length,
    String(p.image || "").startsWith("data:") ? "(uploaded)" : (p.image || "")]);
  return "\uFEFF" + [cols, ...rows]
    .map(r => r.map(csvEscape).join(",")).join("\r\n") + "\r\n";
}
async function exportCustomersCSV() {
  const list = DATA.customers || [];
  downloadCSV(CFG.slug + "-customers-" + localDateStr(new Date()) + ".csv",
    buildCustomersCSV(list));
  try {
    await Store.logClientAudit("customers.export", "customers",
      "Exported " + list.length + " customers");
    await loadData(); renderAudit();
  } catch (e) { /* export already downloaded */ }
  toast("Exported " + list.length + " customers ✓");
}
async function exportProductsCSV() {
  downloadCSV(CFG.slug + "-products-" + localDateStr(new Date()) + ".csv",
    buildProductsCSV(DATA.products));
  try {
    await Store.logClientAudit("products.export", "products",
      "Exported " + DATA.products.length + " products");
    await loadData(); renderAudit();
  } catch (e) { /* export already downloaded */ }
  toast("Exported " + DATA.products.length + " products ✓");
}
document.addEventListener("DOMContentLoaded", init);

/* ================= Visitor analytics (📈 Visitors tab) =================
   First-party, privacy-friendly: anonymous visitor IDs only (shown as short
   hashes), no fingerprinting. Colleagues can view; opening the tab / changing
   range is audit-logged (analytics.view). */
let VISITOR_RANGE = 30;
function visitorRangeDates(days, now) {
  now = now || new Date();
  const out = [];
  for (let i = days - 1; i >= 0; i--)
    out.push(localDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)));
  return out;
}
function computeVisitorAnalytics(analytics, orders, customers, days, now) {
  now = now || new Date();
  days = [7, 14, 30].includes(days) ? days : 30;
  const a = analytics || { events: [], daily: {}, visitors: {} };
  const dates = visitorRangeDates(days, now);
  const dateSet = new Set(dates);
  const today = localDateStr(now);
  const dailyOf = d => (a.daily || {})[d] || { visitorIds: [], sessionIds: [],
    pageviews: 0, productViews: 0, orderClicks: 0, orders: 0,
    newVisitors: 0, returningVisitors: 0, devices: { mobile: 0, desktop: 0 } };
  const periodIds = new Set();
  let sessions = 0, pageviews = 0, productViews = 0, orderClicks = 0;
  for (const d of dates) {
    const day = dailyOf(d);
    (day.visitorIds || []).forEach(id => periodIds.add(id));
    sessions += (day.sessionIds || []).length;
    pageviews += day.pageviews || 0;
    productViews += day.productViews || 0;
    orderClicks += day.orderClicks || 0;
  }
  const visitorsMap = a.visitors || {};
  let newVisitors = 0;
  for (const id of periodIds) {
    const v = visitorsMap[id];
    if (v && dateSet.has(v.firstDate)) newVisitors++;
    else if (!v) newVisitors += 0; // pruned visitor record: counted as returning
  }
  const todayDay = dailyOf(today);
  const events = (a.events || []).filter(e => dateSet.has(e.date));
  const countBy = (list, keyFn) => {
    const m = {};
    for (const x of list) { const k = keyFn(x); if (k) m[k] = (m[k] || 0) + 1; }
    return Object.entries(m).map(([k, n]) => ({ key: k, count: n }))
      .sort((x, y) => y.count - x.count);
  };
  const topPages = countBy(events.filter(e => e.type === "pageview"),
    e => String(e.path || "/").split("/").pop() || "index.html").slice(0, 8);
  const viewedMap = {};
  for (const e of events.filter(x => x.type === "product_view")) {
    const k = e.productCode || e.productId || e.productName;
    if (!k) continue;
    viewedMap[k] = viewedMap[k] || { code: e.productCode || "", name: e.productName || k, views: 0 };
    viewedMap[k].views++;
  }
  const topViewedProducts = Object.values(viewedMap)
    .sort((x, y) => y.views - x.views).slice(0, 8);
  const devices = { mobile: 0, desktop: 0 };
  for (const id of periodIds) {
    const v = visitorsMap[id];
    if (v) devices[v.device === "mobile" ? "mobile" : "desktop"]++;
  }
  if (!devices.mobile && !devices.desktop)
    for (const d of dates) { const dv = dailyOf(d).devices || {};
      devices.mobile += dv.mobile || 0; devices.desktop += dv.desktop || 0; }
  const referrers = countBy(events.filter(e => e.type === "pageview"),
    e => e.referrerHost || "(direct / app)").slice(0, 6);
  const langs = countBy(events.filter(e => e.type === "pageview"),
    e => e.lang === "ar" ? "Arabic" : "English");
  /* Buyers: from orders (cancelled excluded). Regular = 2+ orders ever. */
  const live = (orders || []).filter(o => o.status !== "cancelled");
  const buyerKey = o => o.customerId ? "id:" + o.customerId
    : normEmail((o.customer && o.customer.email) || o.customerEmail) ||
      String((o.customer && o.customer.whatsapp) || "").replace(/\D/g, "") || o.id;
  const buyers = {};
  for (const o of live) {
    const k = buyerKey(o);
    const b = buyers[k] || (buyers[k] = { key: k, name: (o.customer || {}).name || "",
      whatsapp: (o.customer || {}).whatsapp || "",
      email: (o.customer || {}).email || o.customerEmail || "",
      orderCount: 0, totalSpend: 0, firstOrderAt: o.createdAt, lastOrderAt: o.createdAt });
    b.orderCount++;
    b.totalSpend = Math.round((b.totalSpend + (Number(o.total) || 0)) * 100) / 100;
    if (o.createdAt < b.firstOrderAt) b.firstOrderAt = o.createdAt;
    if (o.createdAt > b.lastOrderAt) { b.lastOrderAt = o.createdAt;
      b.name = (o.customer || {}).name || b.name;
      b.whatsapp = (o.customer || {}).whatsapp || b.whatsapp; }
  }
  const regularBuyers = Object.values(buyers).filter(b => b.orderCount >= 2)
    .sort((x, y) => y.orderCount - x.orderCount || y.totalSpend - x.totalSpend);
  const ordersInRange = live.filter(o => dateSet.has(localDateStr(new Date(o.createdAt))));
  const buyerKeysInRange = new Set(ordersInRange.map(buyerKey));
  let newBuyers = 0;
  for (const k of buyerKeysInRange)
    if (dateSet.has(localDateStr(new Date(buyers[k].firstOrderAt)))) newBuyers++;
  const perDay = dates.map(d => { const day = dailyOf(d);
    return { date: d, label: d.slice(8) + "/" + d.slice(5, 7),
      visitors: (day.visitorIds || []).length,
      newVisitors: day.newVisitors || 0, returningVisitors: day.returningVisitors || 0,
      sessions: (day.sessionIds || []).length, pageviews: day.pageviews || 0,
      orders: live.filter(o => localDateStr(new Date(o.createdAt)) === d).length }; });
  const hourlyToday = Array.from({ length: 24 }, (_, h) => ({ hour: h, pageviews: 0 }));
  for (const e of (a.events || []))
    if (e.date === today && e.type === "pageview" && hourlyToday[e.hour])
      hourlyToday[e.hour].pageviews++;
  const recentVisitors = Object.values(visitorsMap)
    .sort((x, y) => String(y.lastSeen).localeCompare(String(x.lastSeen))).slice(0, 10)
    .map(v => ({ shortId: "…" + String(v.id).slice(-6), firstDate: v.firstDate,
      lastDate: v.lastDate, days: (v.days || []).length, pageviews: v.pageviews || 0,
      productViews: v.productViews || 0, orders: v.orders || 0,
      device: v.device || "desktop", lang: v.lang || "en",
      linked: !!(v.customerId || v.whatsappHash) }));
  return { days, todayVisitors: (todayDay.visitorIds || []).length,
    todayNew: todayDay.newVisitors || 0, todayReturning: todayDay.returningVisitors || 0,
    visitors: periodIds.size, newVisitors,
    returningVisitors: periodIds.size - newVisitors,
    sessions, pageviews, productViews, orderClicks,
    topPages, topViewedProducts, devices, referrers, langs,
    orders: ordersInRange.length,
    conversionRate: periodIds.size ? ordersInRange.length / periodIds.size : 0,
    regularBuyers, regularBuyerCount: regularBuyers.length,
    newBuyers, returningBuyers: buyerKeysInRange.size - newBuyers,
    perDay, hourlyToday, recentVisitors,
    demoEventCount: (a.events || []).filter(e => e.demo).length };
}
function buildVisitorsUI() {
  if ($("#tab-visitors")) return;
  const tabs = document.querySelector(".tabs");
  if (tabs && !tabs.querySelector('[data-tab="visitors"]')) {
    const btn = document.createElement("button");
    btn.dataset.tab = "visitors";
    btn.textContent = "📈 Visitors";
    btn.onclick = () => showTab("visitors", btn);
    const reportsBtn = tabs.querySelector('[data-tab="reports"]');
    if (reportsBtn) reportsBtn.after(btn); else tabs.appendChild(btn);
  }
  const page = document.createElement("div");
  page.className = "tabpage"; page.id = "tab-visitors"; page.style.display = "none";
  page.innerHTML = `
    <div class="panel">
      <h2 style="margin-bottom:6px">📈 Visitor analytics</h2>
      <p class="hint" style="margin-bottom:12px">First-party and privacy-friendly: anonymous
        visitor IDs only (no fingerprinting, no third-party trackers, Do Not Track respected).
        Ad-blockers can stop some visits being counted, so treat numbers as a close guide.</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        ${[7, 14, 30].map(d => `<button class="btn small visitor-range" data-days="${d}"
          onclick="setVisitorRange(${d})">Last ${d} days</button>`).join("")}
        <button class="btn ghost small" onclick="loadAnalytics(VISITOR_RANGE, true)">↻ Refresh</button>
      </div>
      <div class="stat-row" id="visitorCards" style="margin-top:14px"></div>
    </div>
    <div class="panel">
      <h2 style="margin-bottom:6px">Visitors vs orders — per day</h2>
      <p class="hint" style="margin-bottom:10px">Bars = visitors (new + returning). Line = orders placed.</p>
      <div id="visitorChart"></div>
      <h3 style="margin:16px 0 8px">Today by hour (pageviews)</h3>
      <div id="visitorHourly"></div>
    </div>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px">
      <div class="panel"><h2 style="margin-bottom:12px">📄 Top pages</h2><div id="visitorPages"></div></div>
      <div class="panel"><h2 style="margin-bottom:12px">👀 Most viewed products</h2><div id="visitorProducts"></div></div>
      <div class="panel"><h2 style="margin-bottom:12px">📱 Devices · language · source</h2><div id="visitorDevices"></div></div>
    </div>
    <div class="panel">
      <h2 style="margin-bottom:6px">⭐ Regular buyers (2+ orders)</h2>
      <p class="hint" style="margin-bottom:12px">From real orders. Cancelled orders do not count.</p>
      <div id="visitorBuyers"></div>
    </div>
    <div class="panel">
      <h2 style="margin-bottom:12px">🕐 Recent visitors</h2>
      <div id="visitorRecent"></div>
    </div>`;
  const host = $("#adminContent") || ($("#tab-products") && $("#tab-products").parentNode);
  if (host) host.appendChild(page);
}
async function loadAnalytics(days, audit) {
  VISITOR_RANGE = days || VISITOR_RANGE;
  try {
    const r = await Store.analyticsData(VISITOR_RANGE, !!audit);
    DATA.analytics = r.analytics;
    if (audit) { try { DATA.auditLog = (await Store.adminData()).auditLog; } catch (e) {} }
  } catch (e) { toast(e.message); }
  renderVisitors(); renderDashboard(); renderAudit();
}
function setVisitorRange(days) { loadAnalytics(days, true); }
function renderVisitors() {
  const cards = $("#visitorCards");
  if (!cards) return;
  document.querySelectorAll(".visitor-range").forEach(b =>
    b.classList.toggle("accent", Number(b.dataset.days) === VISITOR_RANGE));
  const va = computeVisitorAnalytics(DATA.analytics || { events: [], daily: {}, visitors: {} },
    DATA.orders, DATA.customers, VISITOR_RANGE);
  const pct = n => Math.round(n * 1000) / 10 + "%";
  cards.innerHTML = `
    <div class="stat"><b>${va.todayVisitors}</b>Visitors today<br>
      <span class="price">${va.todayNew} new · ${va.todayReturning} returning</span></div>
    <div class="stat"><b>${va.visitors}</b>Visitors (${va.days}d)<br>
      <span class="price">${va.newVisitors} new · ${va.returningVisitors} returning</span></div>
    <div class="stat"><b>${va.sessions}</b>Sessions (${va.days}d)</div>
    <div class="stat"><b>${va.pageviews}</b>Pageviews (${va.days}d)</div>
    <div class="stat"><b>${va.productViews}</b>Product views</div>
    <div class="stat"><b>${va.orderClicks}</b>Order-button clicks</div>
    <div class="stat"><b>${va.orders}</b>Orders (${va.days}d)</div>
    <div class="stat"><b>${pct(va.conversionRate)}</b>Conversion visitors → orders</div>
    <div class="stat"><b>${va.regularBuyerCount}</b>Regular buyers (2+ orders)</div>
    <div class="stat"><b>${va.newBuyers} / ${va.returningBuyers}</b>New / returning buyers (${va.days}d)</div>`;
  const days = va.perDay;
  const maxV = Math.max(1, ...days.map(x => x.visitors));
  const maxO = Math.max(1, ...days.map(x => x.orders));
  const W = 700, H = 190, bw = W / days.length;
  const pts = days.map((x, i) =>
    (i * bw + bw / 2).toFixed(1) + "," + (H - (x.orders / maxO) * (H - 34)).toFixed(1)).join(" ");
  $("#visitorChart").innerHTML = `<svg viewBox="0 0 ${W} ${H + 36}" style="width:100%;height:auto"
      role="img" aria-label="Visitors and orders per day, last ${va.days} days">` +
    days.map((x, i) => {
      const h = Math.round((x.visitors / maxV) * (H - 34));
      const hNew = x.visitors ? Math.round(h * x.newVisitors / x.visitors) : 0;
      return `<rect x="${(i * bw + 3).toFixed(1)}" y="${H - h}" width="${(bw - 6).toFixed(1)}"
          height="${h}" rx="3" fill="var(--primary,#333)" opacity="0.35">
          <title>${x.date}: ${x.visitors} visitors (${x.newVisitors} new, ${x.returningVisitors} returning), ${x.sessions} sessions, ${x.pageviews} pageviews, ${x.orders} orders</title></rect>
        <rect x="${(i * bw + 3).toFixed(1)}" y="${H - hNew}" width="${(bw - 6).toFixed(1)}"
          height="${hNew}" rx="3" fill="var(--primary,#333)"></rect>
        ${va.days <= 14 || i % 3 === 0 ? `<text x="${(i * bw + bw / 2).toFixed(1)}" y="${H + 16}"
          text-anchor="middle" font-size="10" fill="currentColor">${x.label}</text>` : ""}`;
    }).join("") +
    `<polyline points="${pts}" fill="none" stroke="var(--accent,#c90)" stroke-width="2.5"/>` +
    days.map((x, i) => `<circle cx="${(i * bw + bw / 2).toFixed(1)}"
        cy="${(H - (x.orders / maxO) * (H - 34)).toFixed(1)}" r="3" fill="var(--accent,#c90)">
        <title>${x.date}: ${x.orders} orders</title></circle>`).join("") +
    `</svg><p class="hint">Dark part of each bar = new visitors that day. Hover a bar for exact numbers.</p>`;
  const maxH = Math.max(1, ...va.hourlyToday.map(x => x.pageviews));
  $("#visitorHourly").innerHTML =
    `<div style="display:grid;grid-template-columns:repeat(24,1fr);gap:3px">` +
    va.hourlyToday.map(x => `<div title="${pad2(x.hour)}:00 — ${x.pageviews} pageviews"
      style="height:34px;border-radius:5px;background:var(--primary,#333);
      opacity:${(0.08 + 0.92 * x.pageviews / maxH).toFixed(2)}"></div>`).join("") +
    `</div><div style="display:flex;justify-content:space-between" class="hint">
      <span>00:00</span><span>06:00</span><span>12:00</span><span>18:00</span><span>23:00</span></div>`;
  const list = (rows, empty) => rows.length ? rows.map((r, i) =>
    `<div class="msg-card" style="margin-bottom:8px">${i + 1}. <b>${esc(r.label)}</b>
     <span style="float:inline-end"><b>${r.count}</b></span>${r.sub ? `<br><small>${esc(r.sub)}</small>` : ""}</div>`).join("")
    : `<p>${empty}</p>`;
  $("#visitorPages").innerHTML = list(va.topPages.map(x =>
    ({ label: x.key, count: x.count })), "No pageviews yet in this range.");
  $("#visitorProducts").innerHTML = list(va.topViewedProducts.map(x =>
    ({ label: x.name, count: x.views, sub: x.code })), "No product views yet in this range.");
  const devTotal = Math.max(1, va.devices.mobile + va.devices.desktop);
  $("#visitorDevices").innerHTML =
    list([{ label: "📱 Mobile", count: va.devices.mobile + " (" + pct(va.devices.mobile / devTotal) + ")" },
          { label: "💻 Desktop", count: va.devices.desktop + " (" + pct(va.devices.desktop / devTotal) + ")" }], "") +
    `<h3 style="margin:14px 0 8px">Language</h3>` +
    list(va.langs.map(x => ({ label: x.key, count: x.count })), "—") +
    `<h3 style="margin:14px 0 8px">Came from</h3>` +
    list(va.referrers.map(x => ({ label: x.key, count: x.count })), "—");
  $("#visitorBuyers").innerHTML = va.regularBuyers.length
    ? `<div style="overflow:auto"><table class="tbl"><thead><tr><th>Buyer</th><th>WhatsApp</th>
       <th>Orders</th><th>Total spend</th><th>Last order</th></tr></thead><tbody>` +
      va.regularBuyers.map(b => `<tr><td><b>${esc(b.name || "—")}</b>
        ${b.email ? `<br><small>${esc(b.email)}</small>` : ""}</td>
        <td>${b.whatsapp ? `<a href="https://wa.me/${esc(String(b.whatsapp).replace(/\D/g, ""))}"
          target="_blank" rel="noopener">${esc(b.whatsapp)}</a>` : "—"}</td>
        <td><b>${b.orderCount}</b></td><td>${money(b.totalSpend)}</td>
        <td>${fmtDate(b.lastOrderAt)}</td></tr>`).join("") + `</tbody></table></div>`
    : "<p>No regular buyers yet — customers with 2 or more orders will appear here.</p>";
  $("#visitorRecent").innerHTML = va.recentVisitors.length
    ? `<div style="overflow:auto"><table class="tbl"><thead><tr><th>Visitor</th><th>First seen</th>
       <th>Last seen</th><th>Days</th><th>Pageviews</th><th>Product views</th><th>Orders</th>
       <th>Device</th><th>Known customer</th></tr></thead><tbody>` +
      va.recentVisitors.map(v => `<tr><td><span class="code">${esc(v.shortId)}</span></td>
        <td>${esc(v.firstDate)}</td><td>${esc(v.lastDate)}</td><td>${v.days}</td>
        <td>${v.pageviews}</td><td>${v.productViews}</td><td>${v.orders}</td>
        <td>${v.device === "mobile" ? "📱" : "💻"} ${esc(v.lang.toUpperCase())}</td>
        <td>${v.linked ? "✅ linked" : "—"}</td></tr>`).join("") + `</tbody></table></div>`
    : "<p>No visitors tracked yet.</p>";
}


/* ================= Customer feedback (⭐ Feedback tab) =================
   Feedback auto-submits from the storefront form. New feedback starts
   hidden; Show puts it on the home page testimonials, Hide takes it off. */
function buildFeedbackUI() {
  if ($("#tab-feedback")) return;
  const tabs = document.querySelector(".tabs");
  if (tabs && !tabs.querySelector('[data-tab="feedback"]')) {
    const btn = document.createElement("button");
    btn.dataset.tab = "feedback";
    btn.textContent = "⭐ Feedback";
    btn.onclick = () => showTab("feedback", btn);
    const msgBtn = tabs.querySelector('[data-tab="messages"]');
    if (msgBtn) msgBtn.after(btn); else tabs.appendChild(btn);
  }
  const page = document.createElement("div");
  page.className = "tabpage"; page.id = "tab-feedback"; page.style.display = "none";
  page.innerHTML = `<div class="panel">
    <h2 style="margin-bottom:6px">⭐ Customer feedback</h2>
    <p class="hint" style="margin-bottom:14px">Feedback customers send from the store arrives here
      automatically. Press <b>Show on storefront</b> to display it on the home page, or keep it
      hidden. This list updates live.</p>
    <div id="feedbackList"></div>
  </div>`;
  const host = $("#adminContent") || ($("#tab-products") && $("#tab-products").parentNode);
  if (host) host.appendChild(page);
}
function renderFeedback() {
  const box = $("#feedbackList");
  if (!box) return;
  const list = DATA.feedback || [];
  box.innerHTML = list.length ? list.map(f => `
    <div class="msg-card" style="margin-bottom:10px;${f.read ? "" : "border-inline-start:4px solid var(--accent,#c90)"}">
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <span style="color:#e8a020;font-size:1.1rem">${"★".repeat(Math.max(0, Math.min(5, f.rating || 0)))}${"☆".repeat(5 - Math.max(0, Math.min(5, f.rating || 0)))}</span>
        <b>${esc(f.name)}</b>
        ${f.productName ? `<span class="code">${esc(f.productName)}</span>` : ""}
        ${f.read ? "" : '<span class="status new">new</span>'}
        <span class="status ${f.visible ? "delivered" : "cancelled"}">${f.visible ? "shown on storefront" : "hidden"}</span>
        <small style="margin-inline-start:auto">${fmtDate(f.createdAt)}</small>
      </div>
      <p style="margin:8px 0">${esc(f.message)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${f.read ? "" : `<button class="btn ghost small" onclick="feedbackUI('${f.id}',{read:true})">Mark read</button>`}
        ${f.visible
          ? `<button class="btn ghost small" onclick="feedbackUI('${f.id}',{visible:false})">Hide from storefront</button>`
          : `<button class="btn accent small" onclick="feedbackUI('${f.id}',{visible:true})">Show on storefront</button>`}
        <button class="btn small" style="background:#b33" onclick="deleteFeedbackUI('${f.id}')">Delete</button>
      </div>
    </div>`).join("")
    : `<p>No feedback yet — when a customer sends feedback from the store, it appears here automatically.</p>`;
}
async function feedbackUI(id, changes) {
  try {
    await Store.updateFeedback(id, changes);
    await loadData(); renderStats(); renderFeedback(); renderAudit();
    toast(changes.visible === true ? "Feedback shown on storefront ✓"
      : changes.visible === false ? "Feedback hidden" : "Marked read ✓");
  } catch (e) { toast(e.message); }
}
async function deleteFeedbackUI(id) {
  if (!confirm("Delete this feedback?")) return;
  try {
    await Store.deleteFeedback(id);
    await loadData(); renderStats(); renderFeedback(); renderAudit();
    toast("Feedback deleted");
  } catch (e) { toast(e.message); }
}

/* ================= Live updating =================
   Poll every 10 seconds (and on tab focus): owner and team see each other's
   orders, products, stock, feedback, messages and dashboard numbers without
   reloading. Typing is preserved — form values and focus are restored. */
let LIVE_POLL_STARTED = false, LIVE_HASH = "";
function liveStamp() {
  const el = $("#liveStamp");
  if (el) el.textContent = "● Live · updated " +
    new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}
function captureFormState() {
  const state = {};
  document.querySelectorAll("#adminContent input[id], #adminContent textarea[id], #adminContent select[id]")
    .forEach(el => { state[el.id] = el.type === "checkbox" ? el.checked : el.value; });
  const a = document.activeElement;
  return { state, focusId: a && a.id ? a.id : "" };
}
function restoreFormState({ state, focusId }) {
  for (const id in state) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (el.type === "checkbox") el.checked = state[id];
    else if (el.value !== state[id] && state[id] !== "") el.value = state[id];
  }
  if (focusId) {
    const el = document.getElementById(focusId);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }
}
async function pollAdmin() {
  if (document.hidden || !DATA.me) return;
  try {
    const before = LIVE_HASH;
    await loadData();
    LIVE_HASH = JSON.stringify([DATA.products, DATA.orders, DATA.messages,
      DATA.feedback, DATA.team, DATA.customers, DATA.coupons, DATA.categories,
      DATA.analytics]);
    liveStamp();
    if (before && LIVE_HASH !== before) {
      const formState = captureFormState();
      const inSettings = document.activeElement &&
        document.activeElement.closest("#tab-settings");
      renderStats(); renderDashboard(); renderProducts(); renderOrders();
      renderMessages(); renderFeedback(); renderCustomers(); renderCoupons();
      renderCategories(); renderVisitors(); renderTeam(); renderAudit();
      if (!inSettings) renderSettings();
      if (typeof renderWinners === "function") renderWinners();
      applyPermissions();
      restoreFormState(formState);
    }
  } catch (e) { /* session/network hiccup — next poll retries */ }
}
function startLivePolling() {
  liveStamp();
  LIVE_HASH = JSON.stringify([DATA.products, DATA.orders, DATA.messages,
    DATA.feedback, DATA.team, DATA.customers, DATA.coupons, DATA.categories,
    DATA.analytics]);
  if (LIVE_POLL_STARTED) return;
  LIVE_POLL_STARTED = true;
  setInterval(pollAdmin, 10000);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) pollAdmin();
  });
  window.addEventListener("focus", pollAdmin);
}
