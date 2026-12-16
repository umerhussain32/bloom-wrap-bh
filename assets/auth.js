/* Customer accounts: login/register button + modal injected into the storefront.
   Shared by all stores — loaded with one script tag after app.js. Uses Store
   (store.js) for demo localStorage mode and the Netlify Function when live.
   Guest checkout is untouched; logged-in customers get prefilled order forms
   and their own order history. EN/AR + RTL follow the storefront language. */
(function () {
  const css = `
  .acct-btn{cursor:pointer;border:1px solid var(--primary,#333);background:transparent;
    color:inherit;border-radius:999px;padding:7px 14px;font:inherit;font-weight:600;font-size:.9rem}
  .acct-btn:hover{opacity:.8}
  .acct-overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);z-index:9999;display:none;
    align-items:flex-start;justify-content:center;overflow:auto;padding:24px 14px}
  .acct-overlay.open{display:flex}
  .acct-box{background:var(--bg,#fff);color:var(--ink,#222);border-radius:16px;max-width:460px;
    width:100%;padding:24px;box-shadow:0 18px 50px rgba(0,0,0,.35)}
  .acct-box h2{color:var(--primary,#333);margin:0 0 6px;font-size:1.35rem}
  .acct-tabs{display:flex;gap:8px;margin:14px 0}
  .acct-tabs button{flex:1;padding:9px;border-radius:10px;border:1px solid var(--primary,#333);
    background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer}
  .acct-tabs button.on{background:var(--primary,#333);color:#fff}
  .acct-fld{margin-bottom:12px}
  .acct-fld label{display:block;font-size:.85rem;font-weight:600;margin-bottom:5px}
  .acct-fld input,.acct-fld textarea{width:100%;box-sizing:border-box;padding:10px 12px;
    border:1px solid #bbb;border-radius:10px;font:inherit;background:#fff;color:#222}
  .acct-note{font-size:.85rem;opacity:.75;margin:10px 0}
  .acct-order{border:1px solid #ddd;border-radius:12px;padding:12px;margin-bottom:10px;background:#fff;color:#222}
  .acct-close{float:inline-end;background:none;border:0;font-size:1.3rem;cursor:pointer;color:inherit}
  .acct-actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const btn = document.createElement("button");
  btn.className = "acct-btn";
  btn.id = "acctBtn";
  btn.type = "button";
  const overlay = document.createElement("div");
  overlay.className = "acct-overlay";
  overlay.id = "acctOverlay";
  overlay.innerHTML = `<div class="acct-box" role="dialog" aria-modal="true">
    <button class="acct-close" id="acctClose" aria-label="Close">✕</button>
    <div id="acctBody"></div></div>`;

  function mount() {
    const langBtn = document.getElementById("langBtn");
    if (langBtn && langBtn.parentNode) langBtn.parentNode.insertBefore(btn, langBtn);
    else {
      const header = document.querySelector("header");
      if (header) header.appendChild(btn);
      else { btn.style.cssText = "position:fixed;top:12px;inset-inline-end:12px;z-index:9998;background:var(--bg,#fff)";
             document.body.appendChild(btn); }
    }
    document.body.appendChild(overlay);
    btn.addEventListener("click", openAccount);
    document.getElementById("acctClose").addEventListener("click", closeAccount);
    overlay.addEventListener("click", e => { if (e.target === overlay) closeAccount(); });
    if (langBtn) langBtn.addEventListener("click", () => setTimeout(renderBtn, 0));
    // Prefill the order form each time the product modal opens.
    const modal = document.getElementById("modal");
    if (modal) new MutationObserver(() => { if (modal.classList.contains("open")) prefill(); })
      .observe(modal, { attributes: true, attributeFilter: ["class"] });
    renderBtn();
    prefill();
    if (typeof detectMode === "function") detectMode().then(() => { renderBtn(); prefill(); }).catch(() => {});
  }

  function renderBtn() {
    const c = Store.customer;
    btn.textContent = c ? "👤 " + c.name.split(" ")[0] : "👤 " + t("account");
  }
  function prefill(force) {
    const c = Store.customer;
    if (!c) return;
    const fill = (id, val) => { const el = document.getElementById(id);
      if (el && val && (force || !el.value)) el.value = val; };
    fill("oName", c.name); fill("oAddress", c.address);
    fill("oWhatsapp", c.whatsapp); fill("oEmail", c.email);
    fill("cName", c.name); fill("cWhatsapp", c.whatsapp); fill("cEmail", c.email);
  }
  function closeAccount() { overlay.classList.remove("open"); }
  function openAccount() {
    overlay.classList.add("open");
    if (Store.customer) renderPanel(); else renderAuth("login");
  }

  /* Order tracking: order number + WhatsApp used on the order (guest-friendly). */
  const TR = () => LANG === "ar" ? {
    track: "تتبع طلبك", orderId: "رقم الطلب", wa: "رقم الواتساب المستخدم في الطلب",
    btn: "تتبع", total: "الإجمالي", discount: "خصم القسيمة", delivery: "التوصيل",
  } : {
    track: "Track your order", orderId: "Order number",
    wa: "WhatsApp number used on the order",
    btn: "Track", total: "Total", discount: "Coupon discount", delivery: "Delivery",
  };
  function trackHTML() {
    const s = TR();
    return `<h3 style="margin:20px 0 10px">🚚 ${s.track}</h3>
      <form id="acctTrackForm">
        <div class="acct-fld"><label>${s.orderId}</label>
          <input id="tr_id" required placeholder="ORD-…"></div>
        <div class="acct-fld"><label>${s.wa}</label>
          <input id="tr_wa" required inputmode="tel"></div>
        <button class="btn ghost" type="submit" style="width:100%">${s.btn}</button>
      </form>
      <div id="acctTrackResult" style="margin-top:12px"></div>`;
  }
  function bindTrack() {
    const form = document.getElementById("acctTrackForm");
    if (!form) return;
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      const box = document.getElementById("acctTrackResult");
      const s = TR();
      try {
        const { order } = await Store.trackOrder(
          document.getElementById("tr_id").value.trim(),
          document.getElementById("tr_wa").value.trim());
        const items = order.items && order.items.length ? order.items
          : [{ productName: order.productName, qty: order.qty }];
        box.innerHTML = `<div class="acct-order">
          <b>${esc(order.id)}</b> <span class="status ${esc(order.status)}">${esc(order.status)}</span><br>
          ${items.map(i => `${esc(i.productName)} × ${i.qty}`).join("<br>")}<br>
          ${order.discount ? `${s.discount}: − ${money(order.discount)}<br>` : ""}
          ${s.delivery}: ${money(order.deliveryFee)}<br>
          <span class="price">${s.total}: ${money(order.total)}</span><br>
          <small>${(order.timeline || []).map(e =>
            `${esc(e.status)} · ${new Date(e.at).toLocaleString()}`).join("<br>")}</small>
        </div>`;
      } catch (e) {
        box.innerHTML = `<p class="acct-note">${esc(e.message)}</p>`;
      }
    });
  }

  function renderAuth(tab) {
    const body = document.getElementById("acctBody");
    const loginForm = `
      <form id="acctLoginForm">
        <div class="acct-fld"><label>${t("email")}</label>
          <input id="a_email" type="email" required autocomplete="email"></div>
        <div class="acct-fld"><label>${t("password")}</label>
          <input id="a_password" type="password" required autocomplete="current-password"></div>
        <button class="btn" type="submit" style="width:100%">${t("login")}</button>
      </form>`;
    const registerForm = `
      <form id="acctRegisterForm">
        <div class="acct-fld"><label>${t("yourName")}</label>
          <input id="r_name" required autocomplete="name"></div>
        <div class="acct-fld"><label>${t("email")}</label>
          <input id="r_email" type="email" required autocomplete="email"></div>
        <div class="acct-fld"><label>${t("whatsapp")}</label>
          <input id="r_whatsapp" required inputmode="tel" autocomplete="tel"></div>
        <div class="acct-fld"><label>${t("address")}</label>
          <textarea id="r_address" required rows="2" autocomplete="street-address"></textarea></div>
        <div class="acct-fld"><label>${t("password")} (6+)</label>
          <input id="r_password" type="password" required minlength="6" autocomplete="new-password"></div>
        <button class="btn" type="submit" style="width:100%">${t("register")}</button>
      </form>`;
    body.innerHTML = `
      <h2>👤 ${t("account")}</h2>
      <p class="acct-note">${t("guestNote")}</p>
      <div class="acct-tabs">
        <button type="button" id="acctTabLogin" class="${tab === "login" ? "on" : ""}">${t("login")}</button>
        <button type="button" id="acctTabRegister" class="${tab === "register" ? "on" : ""}">${t("register")}</button>
      </div>
      ${tab === "login" ? loginForm : registerForm}
      ${trackHTML()}`;
    bindTrack();
    document.getElementById("acctTabLogin").addEventListener("click", () => renderAuth("login"));
    document.getElementById("acctTabRegister").addEventListener("click", () => renderAuth("register"));
    const lf = document.getElementById("acctLoginForm");
    if (lf) lf.addEventListener("submit", async ev => {
      ev.preventDefault();
      try {
        await Store.loginCustomer(document.getElementById("a_email").value,
                                  document.getElementById("a_password").value);
        renderBtn(); prefill(true);
        toast(t("welcome") + ", " + Store.customer.name + "!");
        renderPanel();
      } catch (e) { toast(e.message); }
    });
    const rf = document.getElementById("acctRegisterForm");
    if (rf) rf.addEventListener("submit", async ev => {
      ev.preventDefault();
      try {
        await Store.registerCustomer({
          name: document.getElementById("r_name").value.trim(),
          email: document.getElementById("r_email").value.trim(),
          whatsapp: document.getElementById("r_whatsapp").value.trim(),
          address: document.getElementById("r_address").value.trim(),
          password: document.getElementById("r_password").value,
        });
        renderBtn(); prefill(true);
        toast(t("accountDone"));
        renderPanel();
      } catch (e) { toast(e.message); }
    });
  }

  async function renderPanel() {
    const c = Store.customer;
    const body = document.getElementById("acctBody");
    body.innerHTML = `
      <h2>${t("welcome")}, ${esc(c.name)}</h2>
      <p class="acct-note">${t("loggedInAs")} ${esc(c.email)}<br>
        📱 ${esc(c.whatsapp)}<br>📍 ${esc(c.address)}</p>
      <h3 style="margin:16px 0 10px">🧾 ${t("myOrders")}</h3>
      <div id="acctOrders"><p class="acct-note">…</p></div>
      ${trackHTML()}
      <div class="acct-actions">
        <button class="btn ghost small" type="button" id="acctLogout">${t("logout")}</button>
      </div>`;
    bindTrack();
    document.getElementById("acctLogout").addEventListener("click", () => {
      Store.customerLogout(); renderBtn(); closeAccount(); toast(t("logout") + " ✓");
    });
    try {
      const { orders } = await Store.myOrders();
      document.getElementById("acctOrders").innerHTML = orders.length ? orders.map(o => `
        <div class="acct-order">
          <b>${esc(o.productName)}</b> <span class="code">${esc(o.productCode)}</span> × ${o.qty}<br>
          <span class="price">${money(o.total)}</span>
          <span class="status ${esc(o.status)}">${esc(o.status)}</span><br>
          <small>${t("orderNo")} ${esc(o.id)} · ${new Date(o.createdAt).toLocaleString()}</small>
        </div>`).join("") : `<p class="acct-note">${t("noOrders")}</p>`;
    } catch (e) {
      document.getElementById("acctOrders").innerHTML =
        `<p class="acct-note">${esc(e.message)}</p>`;
    }
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
