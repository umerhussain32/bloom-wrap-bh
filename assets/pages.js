function __annMixP(S,LG){var en=(S&&S.announcement)||"",ar=(S&&S.announcementAr)||"";var mixed=function(s){return /[A-Za-z]/.test(s)&&/[\u0600-\u06FF]/.test(s)};if(mixed(en)&&mixed(ar))return LG==="ar"?ar:en;if(en&&ar&&en!==CFG.announcement)return LG==="ar"?ar+" | "+en:en+" | "+ar;return LG==="ar"?CFG.announcementAr:CFG.announcement;}
/* Bloom & Wrap multi-page storefront (shop/product/about/contact/faq/track/account).
   Data: assets/store.js — detectMode() + Store.getStore()/placeOrder()/sendMessage()/
   registerCustomer()/loginCustomer()/myOrders(). Coupon + tracking are coded
   defensively against the parallel contract:
     Store.validateCoupon(code, subtotal) -> {ok, discount, message}
     Store.trackOrder(orderId, whatsapp)  -> {order:{id,status,createdAt,total,timeline[]}}
     Store.getStore()                     -> {products, settings, categories}
     placeOrder accepts couponCode.
   Until those land, demo fallbacks read settings.coupons / the demo orders in
   localStorage so local mode still works end to end. Homepage (index.html) loads
   this file only for shared nav/footer translation (body[data-page="home"]). */
(function () {
  "use strict";
  const CFG = window.STORE_CONFIG || {};
  const PAGE = (document.body && document.body.dataset.page) || "";
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const escF = typeof esc === "function" ? esc
    : s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const moneyF = typeof money === "function" ? money
    : n => Number(n || 0).toFixed(3) + " " + (CFG.currency || "BHD");
  const tF = typeof t === "function" ? t : k => k;

  const PT = {
    en: {
      navHome: "Home", navShop: "Shop", navAbout: "About", navContact: "Contact",
      navFaq: "FAQ", navTrack: "Track Order", navAccount: "Account",
      brandSub: "Bahrain · flowers & cakes", crumbHome: "Home",
      footTag: "Clothing sets & bargain bundles, delivered the same day in Bahrain.",
      footShop: "Shop", footHelp: "Help", footContact: "Contact & socials",
      footAll: "All products", footAbout: "About Bloom & Wrap", footFaq: "FAQ",
      footTrack: "Track your order", footAccount: "My account",
      polDelivery: "Delivery policy", polReturns: "Returns & exchanges",
      polPayment: "Payment & COD", polPrivacy: "Privacy",
      footHours: "Same-day orders before 6 PM · 7 days a week",
      powered: "Powered by", poweredBy: "",
      sameDay: "Same-day delivery", cod: "Cash on delivery", bundle: "Bundle deal",
      sale: "SALE", newBadge: "NEW", view: "View", orderNow: "Order now",
      inStock: "in stock", outStock: "Out of stock", onlyLeft: "Only", left: "left",
      free: "FREE", loading: "Loading… 💐",
      cutoffBefore: "Order in the next", cutoffAfter: "Today's 6 PM same-day cutoff has passed — order now and we deliver tomorrow, or message us on WhatsApp.",
      cutoffNote: "Same-day delivery in Bahrain for orders placed before 6 PM.",
      deliveryInfo: "Delivery {fee} · FREE on orders over {free}",
      /* shop */
      shopEyebrow: "🛍️ The full shelf", shopH1a: "Shop Bloom & Wrap", shopH1b: "Store",
      shopSub: "Clothing sets, bargain bundles and everyday deals — order before 6 PM and we deliver today, anywhere in Bahrain. Pay cash or card at your door.",
      searchPh: "Search bundles, beauty, toys…", sortLabel: "Sort products",
      sortFeatured: "Featured", sortLow: "Price: low to high", sortHigh: "Price: high to low",
      sortName: "Name A–Z", sortStock: "Most in stock", allCats: "All",
      dealsTitle: "✨ Featured & bundle deals", dealsSub: "Our best-value bundles and today's featured picks.",
      allTitle: "All products", results: "{n} product(s)", noResultsT: "Nothing on this shelf 💐",
      noResultsP: "Try a different search or category — or ask us on WhatsApp, new bundles land all the time.",
      clearFilters: "Clear filters",
      /* product */
      backShop: "Back to shop", notFoundT: "This product flew off the shelf 💐",
      notFoundP: "It may have sold out or the link is old. Browse the full shelf instead.",
      photo: "Photo", video: "Video", qty: "Quantity",
      orderTitle: "Order this item", orderSub: "No account needed. We confirm every order on WhatsApp before dispatch.",
      yourName: "Your name", address: "Delivery address", whatsapp: "WhatsApp number",
      emailOpt: "Email (optional)", notes: "Notes (optional)",
      coupon: "Coupon code", couponPh: "Have a code?", apply: "Apply",
      subtotal: "Subtotal", discount: "Coupon discount", delivery: "Delivery",
      total: "Total (pay on delivery)", placeOrder: "Place order — pay on delivery",
      required: "Please fill name, address and WhatsApp number.",
      couponEmpty: "Type a coupon code first.", couponChecking: "Checking code…",
      couponBad: "That code is not valid for this order.",
      couponOk: "Coupon applied 🎉 You save {amount}.",
      orderDoneT: "Order received! 💐", orderDoneP: "We will confirm on WhatsApp shortly. Keep your order number:",
      trackThis: "Track this order", keepShopping: "Keep shopping",
      relatedTitle: "You may also like", relatedSub: "More Bloom & Wrap picks for your basket.",
      /* about */
      aboutEyebrow: "💐 Our story", aboutH1a: "From Instagram DMs", aboutH1b: "to your door today",
      aboutSub: "Bloom & Wrap is Bahrain's bargain-bundle shop: clothing sets, beauty, toys and everyday finds in money-saving bundles, delivered the same day.",
      story1T: "It started on Instagram",
      story1P: "Bloom & Wrap grew on Instagram (@bloom.wrapbh), posting bundle deals Bahrain actually wanted — 27 lip balms for 5 BHD, 40 pinwheel toys for 2 BHD, dolls by the dozen. 52,639 followers joined, and orders came in through direct messages.",
      story2T: "But DMs are not always open",
      story2P: "Messages got buried, replies took time, and shoppers could not always reach us when a deal was live. So we built this store: every bundle, every price, in one place — order any time, no DM needed, and we still confirm personally on WhatsApp.",
      story3T: "Same-day, anywhere in Bahrain",
      story3P: "Order before 6 PM and your bundle arrives the same day. Delivery is 1.500 BHD, free on orders over 20 BHD, and you pay cash or card at your door — no prepayment, no surprises.",
      statFollowers: "Instagram followers", statCutoff: "same-day cutoff",
      statFee: "BHD delivery", statFree: "BHD = free delivery",
      valuesTitle: "The Bloom & Wrap promise",
      v1T: "Real bundle prices", v1P: "The prices you saw on Instagram are the prices here — bundles priced to share, gift or resell.",
      v2T: "Checked before dispatch", v2P: "Every bundle is counted and checked before it leaves us.",
      v3T: "Humans on WhatsApp", v3P: "A real person confirms your order and delivery time, 7 days a week.",
      aboutCtaT: "See today's bundles 💐", aboutCtaP: "New deals land all the time — order before 6 PM for same-day delivery.",
      followUs: "Follow @bloom.wrapbh",
      /* contact */
      contactEyebrow: "💌 Say hello", contactH1a: "Talk to", contactH1b: "Bloom & Wrap",
      contactSub: "Questions about a bundle, a gift, or your delivery? Send a message here or reach us faster on WhatsApp.",
      messageUs: "Send us a message", yourMessage: "Your message", send: "Send message",
      msgDone: "Message sent. We reply on WhatsApp. 💌",
      waCardT: "WhatsApp (fastest)", waCardP: "Order help, bundle questions and delivery updates — a real human replies.",
      chatNow: "Chat on WhatsApp", hoursT: "Opening & delivery hours",
      hoursP: "We take orders 7 days a week. Order before 6 PM for same-day delivery in Bahrain; orders after 6 PM arrive the next day.",
      followT: "Follow the deals", followP: "New bundles are posted first on Instagram @bloom.wrapbh — 52.6K followers strong.",
      mapT: "Bahrain", mapP: "We deliver across Bahrain — same day before 6 PM.",
      mapBtn: "Open Bahrain in Maps",
      /* faq */
      faqEyebrow: "❓ Good questions", faqH1a: "Frequently asked", faqH1b: "questions",
      faqSub: "Same-day delivery, cash on delivery, returns and how bundle ordering works — in English and Arabic.",
      faqCtaT: "Still not sure? 💐", faqCtaP: "Message us on WhatsApp and we will help you pick the right bundle.",
      /* track */
      trackEyebrow: "🛵 Where is my order?", trackH1a: "Track your", trackH1b: "order",
      trackSub: "Enter your order number and the WhatsApp number you ordered with — no account needed.",
      orderId: "Order number", trackBtn: "Track order",
      trackHint: "Your order number looks like ORD-XXXXXX and was shown after checkout. Use the same WhatsApp number as on the order.",
      trackRequired: "Please enter your order number and WhatsApp number.",
      trackNotFound: "We could not find that order. Check the order number and WhatsApp number, or message us on WhatsApp.",
      trackChecking: "Checking your order…",
      sumOrder: "Order", sumStatus: "Status", sumPlaced: "Placed", sumTotal: "Total (COD)",
      stNew: "Order received", stNewP: "We have your order and will confirm on WhatsApp shortly.",
      stConfirmed: "Confirmed", stConfirmedP: "Confirmed and being packed for delivery.",
      stDelivered: "Delivered", stDeliveredP: "Delivered — enjoy! 💐",
      stCancelled: "Cancelled", stCancelledP: "This order was cancelled. Message us on WhatsApp if that is a mistake.",
      stPending: "Waiting", stPendingP: "This step has not happened yet.",
      status_new: "New", status_confirmed: "Confirmed",
      status_delivered: "Delivered", status_cancelled: "Cancelled",
      /* account */
      acctEyebrow: "👤 Your Bloom & Wrap account", acctH1a: "My", acctH1b: "account",
      acctSub: "Save your details for faster checkout and see your order history. Guest checkout always works too.",
      login: "Log in", register: "Create account", logout: "Log out",
      email: "Email", password: "Password", passwordHint: "Password (6+ characters)",
      welcome: "Welcome", loggedInAs: "Logged in as", myOrders: "My orders",
      noOrders: "No orders yet — your Bloom & Wrap orders will appear here.",
      guestNote: "Guest checkout still works — an account just saves your details and order history.",
      accountDone: "Account created — welcome! 💐", loggedOut: "Logged out ✓",
      profileT: "Your details", shopNowBtn: "Shop the bundles ✨",
    },
    ar: {
      navHome: "الرئيسية", navShop: "المتجر", navAbout: "من نحن", navContact: "تواصل معنا",
      navFaq: "الأسئلة الشائعة", navTrack: "تتبع الطلب", navAccount: "حسابي",
      brandSub: "البحرين · توصيل اليوم", crumbHome: "الرئيسية",
      footTag: "بدلات ملابس وباقات مخفضة، تُوصَل في نفس اليوم بالبحرين.",
      footShop: "المتجر", footHelp: "المساعدة", footContact: "التواصل والاجتماعي",
      footAll: "كل المنتجات", footAbout: "عن بلوم آند راب", footFaq: "الأسئلة الشائعة",
      footTrack: "تتبع طلبك", footAccount: "حسابي",
      polDelivery: "سياسة التوصيل", polReturns: "الإرجاع والاستبدال",
      polPayment: "الدفع عند الاستلام", polPrivacy: "الخصوصية",
      footHours: "طلبات نفس اليوم قبل 6 مساءً · 7 أيام في الأسبوع",
      powered: "بدعم من", poweredBy: "متجر + لوحة تحكم + استضافة، تُدار لك",
      sameDay: "توصيل في نفس اليوم", cod: "الدفع عند الاستلام", bundle: "عرض باقة",
      sale: "تخفيض", newBadge: "جديد", view: "عرض", orderNow: "اطلب الآن",
      inStock: "متوفر", outStock: "نفدت الكمية", onlyLeft: "تبقى", left: "فقط",
      free: "مجاني", loading: "جارٍ التحميل… 💐",
      cutoffBefore: "اطلب خلال", cutoffAfter: "انتهى وقت توصيل اليوم (6 مساءً) — اطلب الآن ونوصّل غداً، أو راسلنا عبر واتساب.",
      cutoffNote: "توصيل في نفس اليوم بالبحرين للطلبات قبل 6 مساءً.",
      deliveryInfo: "التوصيل {fee} · مجاني للطلبات فوق {free}",
      shopEyebrow: "🛍️ الرف الكامل", shopH1a: "تسوّق في متجر", shopH1b: "مون",
      shopSub: "باقات وعروض يومية بأسعار مخفضة — اطلب قبل 6 مساءً ونوصّل اليوم إلى أي مكان في البحرين. ادفع نقداً أو بالبطاقة عند بابك.",
      searchPh: "ابحث عن باقات، جمال، ألعاب…", sortLabel: "ترتيب المنتجات",
      sortFeatured: "المميزة", sortLow: "السعر: من الأقل", sortHigh: "السعر: من الأعلى",
      sortName: "الاسم أ–ي", sortStock: "الأكثر توفراً", allCats: "الكل",
      dealsTitle: "✨ عروض مميزة وباقات", dealsSub: "أفضل باقاتنا قيمة واختيارات اليوم المميزة.",
      allTitle: "كل المنتجات", results: "{n} منتج", noResultsT: "لا شيء على هذا الرف 💐",
      noResultsP: "جرّب بحثاً أو فئة مختلفة — أو اسألنا عبر واتساب، باقات جديدة تصل دائماً.",
      clearFilters: "مسح الفلاتر",
      backShop: "عودة إلى المتجر", notFoundT: "هذا المنتج طار من الرف 💐",
      notFoundP: "ربما نفدت كميته أو الرابط قديم. تصفح الرف الكامل بدلاً من ذلك.",
      photo: "صورة", video: "فيديو", qty: "الكمية",
      orderTitle: "اطلب هذا المنتج", orderSub: "بدون حساب. نؤكد كل طلب عبر واتساب قبل الإرسال.",
      yourName: "اسمك", address: "عنوان التوصيل", whatsapp: "رقم الواتساب",
      emailOpt: "البريد الإلكتروني (اختياري)", notes: "ملاحظات (اختياري)",
      coupon: "رمز الخصم", couponPh: "عندك رمز؟", apply: "تطبيق",
      subtotal: "المجموع الفرعي", discount: "خصم الرمز", delivery: "التوصيل",
      total: "الإجمالي (الدفع عند الاستلام)", placeOrder: "تأكيد الطلب — الدفع عند الاستلام",
      required: "يرجى ملء الاسم والعنوان ورقم الواتساب.",
      couponEmpty: "اكتب رمز الخصم أولاً.", couponChecking: "جارٍ التحقق من الرمز…",
      couponBad: "هذا الرمز غير صالح لهذا الطلب.",
      couponOk: "تم تطبيق الخصم 🎉 وفّرت {amount}.",
      orderDoneT: "تم استلام طلبك! 💐", orderDoneP: "سنؤكد عبر واتساب قريباً. احتفظ برقم طلبك:",
      trackThis: "تتبع هذا الطلب", keepShopping: "تابع التسوق",
      relatedTitle: "قد يعجبك أيضاً", relatedSub: "اختيارات أخرى من بلوم آند راب لسلتك.",
      aboutEyebrow: "💐 قصتنا", aboutH1a: "من رسائل إنستغرام", aboutH1b: "إلى بابك اليوم",
      aboutSub: "بلوم آند راب هو متجر الباقات المخفضة في البحرين: بدلات ملابس وجمال وألعاب واحتياجات يومية في باقات موفرة، تُوصَل في نفس اليوم.",
      story1T: "بدأ على إنستغرام",
      story1P: "نما بلوم آند راب على إنستغرام (@bloom.wrapbh) بنشر عروض باقات يريدها أهل البحرين فعلاً — 27 مرطب شفاه بـ5 دنانير، 40 لعبة مروحة بدينارين، دمى بالدرزن. انضم 52,639 متابعاً، وجاءت الطلبات عبر الرسائل الخاصة.",
      story2T: "لكن الرسائل ليست مفتوحة دائماً",
      story2P: "ضاعت الرسائل بين الزحام، وتأخرت الردود، ولم يستطع المتسوقون الوصول إلينا دائماً وقت العرض. فبنينا هذا المتجر: كل باقة وكل سعر في مكان واحد — اطلب في أي وقت دون رسائل، وما زلنا نؤكد شخصياً عبر واتساب.",
      story3T: "في نفس اليوم، لأي مكان في البحرين",
      story3P: "اطلب قبل 6 مساءً وتصل باقتك في نفس اليوم. التوصيل 1.500 دينار، ومجاني فوق 20 ديناراً، وتدفع نقداً أو بالبطاقة عند بابك — بدون دفع مسبق وبدون مفاجآت.",
      statFollowers: "متابع على إنستغرام", statCutoff: "آخر وقت لتوصيل اليوم",
      statFee: "دينار للتوصيل", statFree: "دينار = توصيل مجاني",
      valuesTitle: "وعدنا",
      v1T: "أسعار باقات حقيقية", v1P: "الأسعار التي رأيتها على إنستغرام هي الأسعار هنا — باقات للمشاركة أو الإهداء أو إعادة البيع.",
      v2T: "فحص قبل الإرسال", v2P: "نعدّ كل باقة ونفحصها قبل أن تغادرنا.",
      v3T: "بشر على واتساب", v3P: "شخص حقيقي يؤكد طلبك ووقت التوصيل، 7 أيام في الأسبوع.",
      aboutCtaT: "شاهد باقات اليوم 💐", aboutCtaP: "عروض جديدة تصل دائماً — اطلب قبل 6 مساءً لتوصيل نفس اليوم.",
      followUs: "تابع @bloom.wrapbh",
      contactEyebrow: "💌 قل مرحباً", contactH1a: "تحدث مع", contactH1b: "بلوم آند راب",
      contactSub: "أسئلة عن باقة أو هدية أو توصيلك؟ أرسل رسالة هنا أو تواصل أسرع عبر واتساب.",
      messageUs: "أرسل لنا رسالة", yourMessage: "رسالتك", send: "إرسال الرسالة",
      msgDone: "تم إرسال الرسالة. نرد عبر واتساب. 💌",
      waCardT: "واتساب (الأسرع)", waCardP: "مساعدة في الطلب وأسئلة الباقات وتحديثات التوصيل — يرد عليك شخص حقيقي.",
      chatNow: "تحدث عبر واتساب", hoursT: "ساعات العمل والتوصيل",
      hoursP: "نستقبل الطلبات 7 أيام في الأسبوع. اطلب قبل 6 مساءً لتوصيل نفس اليوم في البحرين؛ الطلبات بعد 6 مساءً تصل في اليوم التالي.",
      followT: "تابع العروض", followP: "تُنشر الباقات الجديدة أولاً على إنستغرام @bloom.wrapbh — أكثر من 54 ألف متابع.",
      mapT: "البحرين", mapP: "نوصّل في كل البحرين — في نفس اليوم قبل 6 مساءً.",
      mapBtn: "افتح البحرين في الخرائط",
      faqEyebrow: "❓ أسئلة جيدة", faqH1a: "الأسئلة", faqH1b: "الشائعة",
      faqSub: "توصيل نفس اليوم، الدفع عند الاستلام، الإرجاع وكيف يعمل طلب الباقات — بالعربية والإنجليزية.",
      faqCtaT: "ما زلت غير متأكد؟ 💐", faqCtaP: "راسلنا عبر واتساب وسنساعدك في اختيار الباقة المناسبة.",
      trackEyebrow: "🛵 أين طلبي؟", trackH1a: "تتبع", trackH1b: "طلبك",
      trackSub: "أدخل رقم طلبك ورقم الواتساب الذي طلبت به — بدون حساب.",
      orderId: "رقم الطلب", trackBtn: "تتبع الطلب",
      trackHint: "رقم طلبك يشبه ORD-XXXXXX وظهر بعد إتمام الطلب. استخدم نفس رقم الواتساب الموجود في الطلب.",
      trackRequired: "يرجى إدخال رقم الطلب ورقم الواتساب.",
      trackNotFound: "لم نجد هذا الطلب. تحقق من رقم الطلب ورقم الواتساب، أو راسلنا عبر واتساب.",
      trackChecking: "جارٍ التحقق من طلبك…",
      sumOrder: "الطلب", sumStatus: "الحالة", sumPlaced: "تاريخ الطلب", sumTotal: "الإجمالي (عند الاستلام)",
      stNew: "تم استلام الطلب", stNewP: "وصلنا طلبك وسنؤكد عبر واتساب قريباً.",
      stConfirmed: "تم التأكيد", stConfirmedP: "تم التأكيد ويجري التجهيز للتوصيل.",
      stDelivered: "تم التوصيل", stDeliveredP: "وصل طلبك — استمتع! 💐",
      stCancelled: "ملغي", stCancelledP: "أُلغي هذا الطلب. راسلنا عبر واتساب إن كان ذلك خطأ.",
      stPending: "بالانتظار", stPendingP: "لم تحدث هذه الخطوة بعد.",
      status_new: "جديد", status_confirmed: "مؤكد",
      status_delivered: "تم التوصيل", status_cancelled: "ملغي",
      acctEyebrow: "👤 حسابك في مون", acctH1a: "حسابي", acctH1b: "",
      acctSub: "احفظ بياناتك لطلب أسرع وشاهد سجل طلباتك. الطلب كضيف يعمل دائماً أيضاً.",
      login: "تسجيل الدخول", register: "إنشاء حساب", logout: "تسجيل الخروج",
      email: "البريد الإلكتروني", password: "كلمة المرور", passwordHint: "كلمة المرور (6+ أحرف)",
      welcome: "مرحباً", loggedInAs: "مسجل الدخول باسم", myOrders: "طلباتي",
      noOrders: "لا توجد طلبات بعد — ستظهر طلباتك من بلوم آند راب هنا.",
      guestNote: "يمكنك الطلب كضيف أيضاً — الحساب يحفظ بياناتك وسجل طلباتك فقط.",
      accountDone: "تم إنشاء الحساب — مرحباً بك! 💐", loggedOut: "تم تسجيل الخروج ✓",
      profileT: "بياناتك", shopNowBtn: "تسوّق الباقات ✨",
    },
  };
  const lang = () => { try { return LANG === "ar" ? "ar" : "en"; } catch (e) { return "en"; } };
  const pt = (k, vars) => {
    let s = (PT[lang()] && PT[lang()][k]) || PT.en[k] || k;
    if (vars) for (const [a, b] of Object.entries(vars)) s = s.split("{" + a + "}").join(b);
    return s;
  };

  let PRODUCTS = [], SETTINGS = CFG.settings || {}, CATEGORIES = [];
  const params = new URLSearchParams(location.search);
  const productName = p => (lang() === "ar" && p.nameAr ? p.nameAr : p.name);
  const waNumber = () => String(SETTINGS.whatsapp || CFG.whatsapp || "").replace(/\D/g, "");
  const waLink = text => "https://wa.me/" + waNumber() + (text ? "?text=" + encodeURIComponent(text) : "");
  const deliveryFeeFor = subtotal => {
    const fee = Number(SETTINGS.deliveryFee ?? CFG.deliveryFee ?? 0);
    const freeAbove = Number(SETTINGS.freeAbove ?? CFG.freeAbove ?? Infinity);
    return subtotal >= freeAbove ? 0 : fee;
  };
  const toastF = msg => { if (typeof toast === "function") toast(msg); };

  /* Bundle detection: "Bundle of 27", "20 pieces", "4 Dozen (48)", "Set of 5"… */
  function bundleInfo(p) {
    const text = ((p.name || "") + " " + (p.description || "")).toLowerCase();
    let m = text.match(/bundle of\s*(\d+)/) || text.match(/set of\s*(\d+)/) ||
            text.match(/(\d+)\s*(?:pieces|pcs|dozen)/) || text.match(/\((\d+)\)/);
    const isBundle = !!m || /bundle|dozen|باقة|درزن/.test(text) ||
      (p.bundle === true) || Number(p.bundleQty || 0) > 1;
    if (!isBundle) return null;
    const qty = Number(p.bundleQty || (m && m[1]) || 0);
    return { qty: qty > 1 ? qty : 0 };
  }
  function badgesFor(p, i) {
    const out = [];
    const b = bundleInfo(p);
    if (b) out.push(`<span class="pill pill-bundle">🎁 ${pt("bundle")}${b.qty ? " ×" + b.qty : ""}</span>`);
    if (p.oldPrice && p.oldPrice > p.price)
      out.push(`<span class="pill pill-sale">🏷️ ${pt("sale")} −${Math.round((1 - p.price / p.oldPrice) * 100)}%</span>`);
    else if (i === 0) out.push(`<span class="pill pill-new">✨ ${pt("newBadge")}</span>`);
    out.push(`<span class="pill pill-mint">🛵 ${pt("sameDay")}</span>`);
    return out.join("");
  }
  function cardHTML(p, i) {
    const href = "product.html?id=" + encodeURIComponent(p.id);
    const stock = Number(p.stock ?? 0);
    return `<article class="card" style="--d:${(i || 0) * 60}ms">
      <a class="ph" href="${href}" aria-label="${escF(productName(p))}">
        <img loading="lazy" src="${escF(p.image || "assets/logo.png")}" alt="${escF(productName(p))}">
        <span class="card-badges">${badgesFor(p, i)}</span>
        ${stock <= 0 ? `<span class="sold-out">${pt("outStock")}</span>` : ""}
      </a>
      <div class="bd">
        <div class="card-meta"><span class="code">${escF(p.code || "")}</span>
        ${p.category ? `<span class="cat-pill">💐 ${escF(p.category)}</span>` : ""}</div>
        <h3><a href="${href}">${escF(productName(p))}</a></h3>
        <div class="price">${p.oldPrice ? `<s>${moneyF(p.oldPrice)}</s>` : ""}${priceLabel(p)}</div>
        <div class="stock ${stock > 0 && stock <= 5 ? "low" : ""}">${stock > 0
          ? (stock <= 5 ? `🔥 ${pt("onlyLeft")} ${stock} ${pt("left")}` : `✅ ${stock} ${pt("inStock")}`)
          : pt("outStock")}</div>
        <div class="row">
          <a class="btn btn-soft small" href="${href}">${pt("view")}</a>
        </div>
      </div>
    </article>`;
  }
  function cutoffText() {
    const now = new Date(), cut = new Date(now); cut.setHours(18, 0, 0, 0);
    if (now >= cut) return pt("cutoffAfter");
    const mins = Math.floor((cut - now) / 60000), h = Math.floor(mins / 60), m = mins % 60;
    return `${pt("cutoffBefore")} ${h > 0 ? h + "h " : ""}${m}m — ${pt("cutoffNote")}`;
  }

  /* ---- shared chrome translation (nav/footer/static copy) ---- */
  function translateStatic() {
    const L = lang();
    document.documentElement.lang = L;
    document.documentElement.dir = L === "ar" ? "rtl" : "ltr";
    $$("[data-p]").forEach(el => { el.textContent = pt(el.dataset.p); });
    $$("[data-p-ph]").forEach(el => { el.placeholder = pt(el.dataset.pPh); });
    $$("[data-p-aria]").forEach(el => { el.setAttribute("aria-label", pt(el.dataset.pAria)); });
    const lb = $("#langBtn"); if (lb) lb.textContent = L === "ar" ? "English" : "العربية";
    if (PAGE === "home") return; /* app.js owns brand/announce/WhatsApp on index */
    const bn = $("#brandName"); if (bn) bn.textContent = L === "ar" ? (CFG.brandAr || CFG.brand) : CFG.brand;
    const an = $("#announce");
    if (an) an.textContent = __annMixP(SETTINGS, L);
    $$(".wa-link").forEach(a => { a.href = waLink(); });
    const wf = $("#waFloat"); if (wf) wf.href = waLink();
    $$("[data-wa-num]").forEach(el => { el.textContent = "+" + waNumber(); });
  }
  function toggleLang() {
    try { LANG = lang() === "ar" ? "en" : "ar"; localStorage.setItem("lang-" + CFG.slug, LANG); } catch (e) {}
    translateStatic(); renderPage();
  }
  function checkPaused() {
    if (typeof subscriptionActive === "function" && !subscriptionActive(SETTINGS) && !$(".paused")) {
      document.body.insertAdjacentHTML("beforeend", `
        <div class="paused"><div class="box">
          <img src="assets/logo.png" alt="Bloom & Wrap" style="width:92px;height:92px;border-radius:28px;margin:auto">
          <h2>${escF(tF("pausedT"))}</h2><p>${escF(tF("pausedP"))}</p>
          <p style="margin-top:18px"><a class="btn btn-pop" href="${waLink()}" target="_blank" rel="noopener">💬 WhatsApp</a></p>
        </div></div>`);
    }
  }

  /* ================= SHOP ================= */
  const shopState = { cat: params.get("cat") || "All", q: params.get("q") || "", sort: "featured" };
  function renderShop() {
    const grid = $("#shopGrid"); if (!grid) return;
    const active = PRODUCTS.filter(p => p.active !== false);
    /* featured / deals row: biggest discount first, then bundles, then featured flag */
    const deals = [...active].sort((a, b) => {
      const da = a.oldPrice > a.price ? 1 - a.price / a.oldPrice : 0;
      const db = b.oldPrice > b.price ? 1 - b.price / b.oldPrice : 0;
      return (db - da) || ((bundleInfo(b) ? 1 : 0) - (bundleInfo(a) ? 1 : 0)) ||
             ((b.featured ? 1 : 0) - (a.featured ? 1 : 0));
    }).slice(0, 6);
    const dealsEl = $("#dealsRow");
    if (dealsEl) dealsEl.innerHTML = deals.map((p, i) => cardHTML(p, i)).join("");
    const dealsSec = $("#dealsSec");
    if (dealsSec) dealsSec.style.display = deals.length ? "" : "none";

    const cats = ["All", ...CATEGORIES.filter(c => active.some(p => p.category === c))];
    const chips = $("#shopChips");
    if (chips) chips.innerHTML = cats.map(c =>
      `<button type="button" class="chip ${shopState.cat === c ? "on" : ""}" data-cat="${escF(c)}">${c === "All" ? "💐 " + pt("allCats") : "💐 " + escF(c)}</button>`).join("");
    const search = $("#shopSearch");
    if (search && search.value !== shopState.q) search.value = shopState.q;
    const sortSel = $("#shopSort");
    if (sortSel) {
      sortSel.innerHTML = [["featured", pt("sortFeatured")], ["low", pt("sortLow")],
        ["high", pt("sortHigh")], ["name", pt("sortName")], ["stock", pt("sortStock")]]
        .map(([v, l]) => `<option value="${v}" ${shopState.sort === v ? "selected" : ""}>${l}</option>`).join("");
    }
    const q = shopState.q.trim().toLowerCase();
    let list = active.filter(p =>
      (shopState.cat === "All" || p.category === shopState.cat) &&
      (!q || [p.name, p.nameAr, p.code, p.category, p.description].join(" ").toLowerCase().includes(q)));
    if (shopState.sort === "low") list = [...list].sort((a, b) => a.price - b.price);
    else if (shopState.sort === "high") list = [...list].sort((a, b) => b.price - a.price);
    else if (shopState.sort === "name") list = [...list].sort((a, b) => productName(a).localeCompare(productName(b)));
    else if (shopState.sort === "stock") list = [...list].sort((a, b) => (b.stock || 0) - (a.stock || 0));
    const rc = $("#resultsCount");
    if (rc) rc.textContent = pt("results", { n: list.length }) +
      (shopState.cat !== "All" ? " · " + shopState.cat : "");
    grid.innerHTML = list.length ? list.map((p, i) => cardHTML(p, i)).join("")
      : `<div class="empty-state" style="grid-column:1/-1"><div class="big">💐</div>
           <h3>${pt("noResultsT")}</h3><p>${pt("noResultsP")}</p>
           <button type="button" class="btn btn-pop" id="clearFilters">${pt("clearFilters")}</button></div>`;
    const cf = $("#clearFilters");
    if (cf) cf.addEventListener("click", () => { shopState.cat = "All"; shopState.q = ""; shopState.sort = "featured"; renderShop(); });
  }
  function initShop() {
    const search = $("#shopSearch"), sortSel = $("#shopSort"), chips = $("#shopChips");
    if (search) search.addEventListener("input", () => { shopState.q = search.value; renderShop(); });
    if (sortSel) sortSel.addEventListener("change", () => { shopState.sort = sortSel.value; renderShop(); });
    if (chips) chips.addEventListener("click", e => {
      const b = e.target.closest("[data-cat]"); if (!b) return;
      shopState.cat = b.dataset.cat; renderShop();
    });
  }

  /* ================= PRODUCT ================= */
  const prodState = { p: null, qty: 1, media: 0, couponCode: "", discount: 0, couponMsg: "", couponOk: false };
  function mediaHTML(p, idx) {
    const imgs = productImages(p);
    const vids = (p.videos || []).filter(v => v && v.url).slice(0, 2);
    if (idx < imgs.length || !vids.length)
      return `<img src="${escF(imgs[idx] || p.image || "assets/logo.png")}" alt="${escF(productName(p))}">`;
    const url = vids[idx - imgs.length].url;
    const e = typeof videoEmbed === "function" ? videoEmbed(url)
      : (/\.mp4($|\?)/i.test(url) ? { type: "video", src: url } : { type: "iframe", src: url });
    return e.type === "video"
      ? `<video src="${escF(e.src)}" controls autoplay muted loop playsinline></video>`
      : `<iframe src="${escF(e.src)}" title="${pt("video")} ${idx}" allowfullscreen allow="autoplay; encrypted-media; picture-in-picture"></iframe>`;
  }
  function prodTotals() {
    const p = prodState.p; if (!p) return { sub: 0, fee: 0, total: 0 };
    const sub = Number(p.price) * prodState.qty;
    const discount = Math.min(prodState.discount || 0, sub);
    const fee = deliveryFeeFor(sub);
    return { sub, discount, fee, total: Math.max(0, sub - discount) + fee };
  }
  function renderProdTotals() {
    const t = prodTotals();
    const set = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    set("#pQtyVal", prodState.qty);
    set("#pSub", moneyOrRequest(t.sub, t.sub));
    set("#pDel", t.fee === 0 ? pt("free") + " 🎉" : moneyF(t.fee));
    set("#pTotal", moneyOrRequest(t.total, t.sub));
    const dl = $("#discountLine");
    if (dl) { dl.style.display = t.discount > 0 ? "" : "none"; set("#pDiscount", "−" + moneyF(t.discount)); }
    const cm = $("#couponMsg");
    if (cm) { cm.textContent = prodState.couponMsg; cm.className = "form-msg " + (prodState.couponOk ? "msg-ok" : "msg-err"); }
  }
  /* Defensive coupon check: parallel Store.validateCoupon first, then a
     settings.coupons demo fallback ({code, percent|amount|discount, active, minSubtotal}). */
  async function validateCoupon(code, subtotal) {
    if (typeof Store !== "undefined" && typeof Store.validateCoupon === "function") {
      const r = await Store.validateCoupon(code, subtotal);
      const discount = Number((r && (r.discount ?? r.amount ?? r.value)) ?? 0);
      return { ok: !!(r && (r.ok ?? r.valid)) && discount > 0,
               discount: Math.max(0, Math.min(discount, subtotal)),
               message: (r && r.message) || "" };
    }
    const coupons = SETTINGS.coupons || CFG.coupons || [];
    const c = coupons.find(x => String(x.code || "").trim().toUpperCase() === code.toUpperCase() && x.active !== false);
    if (!c) return { ok: false, discount: 0, message: "" };
    if (c.minSubtotal && subtotal < Number(c.minSubtotal)) return { ok: false, discount: 0, message: "" };
    const discount = c.percent ? subtotal * Number(c.percent) / 100
      : Number(c.amount ?? c.discount ?? 0);
    return { ok: discount > 0, discount: Math.max(0, Math.min(discount, subtotal)), message: "" };
  }
  function renderProduct() {
    const root = $("#productRoot"); if (!root) return;
    const id = params.get("id") || "";
    const p = PRODUCTS.find(x => String(x.id) === id) ||
              PRODUCTS.find(x => String(x.code || "").toLowerCase() === id.toLowerCase());
    if (!p) {
      root.innerHTML = `<div class="empty-state"><div class="big">💐</div>
        <h3>${pt("notFoundT")}</h3><p>${pt("notFoundP")}</p>
        <a class="btn btn-pop" href="shop.html">${pt("backShop")}</a></div>`;
      const rel = $("#relatedSec"); if (rel) rel.style.display = "none";
      return;
    }
    if (!prodState.p || prodState.p.id !== p.id) { prodState.p = p; prodState.qty = 1; prodState.media = 0; }
    prodState.p = p;
    document.title = productName(p) + " — Bloom & Wrap Bahrain";
    const md = document.querySelector('meta[name="description"]');
    if (md) md.setAttribute("content", (p.description || productName(p)).slice(0, 160));
    const crumb = $("#crumbProduct"); if (crumb) crumb.textContent = productName(p);
    const crumbCat = $("#crumbCat");
    if (crumbCat && p.category) {
      crumbCat.textContent = p.category;
      crumbCat.href = "shop.html?cat=" + encodeURIComponent(p.category);
    }
    const stock = Number(p.stock ?? 0);
    const imgs = productImages(p);
    const vids = (p.videos || []).filter(v => v && v.url).slice(0, 2);
    const fee = Number(SETTINGS.deliveryFee ?? CFG.deliveryFee ?? 0);
    const freeAbove = Number(SETTINGS.freeAbove ?? CFG.freeAbove ?? 0);
    root.innerHTML = `
    <div class="product-grid">
      <div>
        <div class="gallery-main" id="galleryMain">${mediaHTML(p, prodState.media)}</div>
        ${(imgs.length + vids.length) > 1 ? `<div class="thumbs" id="thumbs">
          ${imgs.map((src, i) => `<button type="button" data-media="${i}" class="${prodState.media === i ? "on" : ""}"><img src="${escF(src)}" alt="" style="width:44px;height:34px;object-fit:cover;border-radius:6px;vertical-align:middle"> ${pt("photo")}${imgs.length > 1 ? " " + (i + 1) : ""}</button>`).join("")}
          ${vids.map((v, i) => `<button type="button" data-media="${imgs.length + i}" class="${prodState.media === imgs.length + i ? "on" : ""}">▶️ ${pt("video")} ${i + 1}</button>`).join("")}
        </div>` : ""}
        <div class="info-pills">
          <span class="pill pill-mint">🛵 ${pt("sameDay")}</span>
          <span class="pill pill-pink">💵 ${pt("cod")}</span>
          ${bundleInfo(p) ? `<span class="pill pill-bundle">🎁 ${pt("bundle")}${bundleInfo(p).qty ? " ×" + bundleInfo(p).qty : ""}</span>` : ""}
        </div>
      </div>
      <div class="product-info">
        <span class="code">${escF(p.code || "")}${p.category ? " · " + escF(p.category) : ""}</span>
        <h1>${escF(productName(p))}</h1>
        <div class="price">${p.oldPrice ? `<s>${moneyF(p.oldPrice)}</s>` : ""}${priceLabel(p)}</div>
        <div class="stock ${stock > 0 && stock <= 5 ? "low" : ""}">${stock > 0
          ? (stock <= 5 ? `🔥 ${pt("onlyLeft")} ${stock} ${pt("left")}` : `✅ ${stock} ${pt("inStock")}`)
          : pt("outStock")}</div>
        <p class="product-desc">${escF(p.description || "")}</p>
        <div class="note-band"><span class="ic">🛵</span><span><b id="cutoffNote">${escF(cutoffText())}</b><br>
          ${escF(pt("deliveryInfo", { fee: moneyF(fee), free: moneyF(freeAbove) }))} · ${pt("cod")}</span></div>

        <div class="page-card order-card" id="order">
          <h2>💐 ${pt("orderTitle")}</h2>
          <p>${pt("orderSub")}</p>
          <form id="orderForm" novalidate>
            <div class="fld"><label>${pt("qty")}</label>
              <div class="qty">
                <button type="button" id="qtyMinus" aria-label="-">−</button>
                <b id="pQtyVal">1</b>
                <button type="button" id="qtyPlus" aria-label="+">+</button>
              </div>
            </div>
            <div class="coupon-row">
              <div class="fld"><label for="couponCode">${pt("coupon")}</label>
                <input id="couponCode" placeholder="${pt("couponPh")}" autocomplete="off"
                  value="${escF(prodState.couponCode)}"></div>
              <button type="button" class="btn btn-soft" id="applyCoupon">${pt("apply")}</button>
            </div>
            <p class="form-msg" id="couponMsg" role="status"></p>
            <div class="totals">
              <div class="total-line"><span>${pt("subtotal")}</span><span id="pSub"></span></div>
              <div class="total-line discount-line" id="discountLine" style="display:none">
                <span>${pt("discount")}</span><span id="pDiscount"></span></div>
              <div class="total-line"><span>${pt("delivery")}</span><span id="pDel"></span></div>
              <div class="total-line grand"><span>${pt("total")}</span><span id="pTotal"></span></div>
            </div>
            <div class="fld"><label for="oName">${pt("yourName")}</label>
              <input id="oName" required autocomplete="name"></div>
            <div class="fld"><label for="oAddress">${pt("address")}</label>
              <textarea id="oAddress" rows="2" required autocomplete="street-address"></textarea></div>
            <div class="fld"><label for="oWhatsapp">${pt("whatsapp")}</label>
              <input id="oWhatsapp" inputmode="tel" required placeholder="+973 ..." autocomplete="tel"></div>
            <div class="fld"><label for="oEmail">${pt("emailOpt")}</label>
              <input id="oEmail" type="email" autocomplete="email"></div>
            <div class="fld"><label for="oNotes">${pt("notes")}</label><input id="oNotes"></div>
            <button class="btn btn-pop btn-order" id="orderBtn" type="submit" ${stock <= 0 ? "disabled" : ""}>
              ${stock <= 0 ? pt("outStock") : pt("placeOrder") + " 💐"}</button>
            <p class="form-msg" id="orderMsg" role="status"></p>
          </form>
          <div id="orderSuccess"></div>
        </div>
      </div>
    </div>`;
    /* preserve typed customer details across language re-renders */
    if (prodState._form) for (const [k, v] of Object.entries(prodState._form)) {
      const el = document.getElementById(k); if (el && v) el.value = v;
    }
    prefillCustomer();
    const thumbs = $("#thumbs");
    if (thumbs) thumbs.addEventListener("click", e => {
      const b = e.target.closest("[data-media]"); if (!b) return;
      prodState.media = Number(b.dataset.media);
      $("#galleryMain").innerHTML = mediaHTML(p, prodState.media);
      $$("#thumbs button").forEach(x => x.classList.toggle("on", x === b));
    });
    const setQty = d => {
      prodState.qty = Math.max(1, Math.min(stock || 99, prodState.qty + d));
      if (prodState.couponCode && prodState.couponOk) revalidateCoupon(false);
      renderProdTotals();
    };
    const qm = $("#qtyMinus"), qp = $("#qtyPlus");
    if (qm) qm.addEventListener("click", () => setQty(-1));
    if (qp) qp.addEventListener("click", () => setQty(1));
    const ac = $("#applyCoupon");
    if (ac) ac.addEventListener("click", () => revalidateCoupon(true));
    const form = $("#orderForm");
    if (form) {
      form.addEventListener("input", () => {
        prodState._form = {};
        ["oName", "oAddress", "oWhatsapp", "oEmail", "oNotes"].forEach(k => {
          const el = document.getElementById(k); if (el) prodState._form[k] = el.value;
        });
      });
      form.addEventListener("submit", submitProductOrder);
    }
    renderProdTotals();
    /* related: same category first, then the rest */
    const relGrid = $("#relatedGrid"), relSec = $("#relatedSec");
    if (relGrid) {
      const others = PRODUCTS.filter(x => x.id !== p.id && x.active !== false);
      const related = [...others.filter(x => x.category === p.category),
                       ...others.filter(x => x.category !== p.category)].slice(0, 4);
      relGrid.innerHTML = related.map((x, i) => cardHTML(x, i)).join("");
      if (relSec) relSec.style.display = related.length ? "" : "none";
    }
  }
  async function revalidateCoupon(announce) {
    const input = $("#couponCode");
    const code = (input ? input.value : prodState.couponCode).trim();
    prodState.couponCode = code;
    if (!code) {
      prodState.discount = 0; prodState.couponOk = false;
      prodState.couponMsg = announce ? pt("couponEmpty") : "";
      renderProdTotals(); return;
    }
    if (announce) { prodState.couponMsg = pt("couponChecking"); prodState.couponOk = false; renderProdTotals(); }
    try {
      const r = await validateCoupon(code, prodTotals().sub);
      prodState.couponOk = r.ok;
      prodState.discount = r.ok ? r.discount : 0;
      prodState.couponMsg = r.ok
        ? (r.message || pt("couponOk", { amount: moneyF(r.discount) }))
        : (r.message || pt("couponBad"));
    } catch (e) {
      prodState.couponOk = false; prodState.discount = 0;
      prodState.couponMsg = e.message || pt("couponBad");
    }
    renderProdTotals();
  }
  function prefillCustomer() {
    try {
      const c = typeof Store !== "undefined" && Store.customer;
      if (!c) return;
      const fill = (id, v) => { const el = document.getElementById(id); if (el && v && !el.value) el.value = v; };
      fill("oName", c.name); fill("oAddress", c.address);
      fill("oWhatsapp", c.whatsapp); fill("oEmail", c.email);
      fill("cName", c.name); fill("cWhatsapp", c.whatsapp); fill("cEmail", c.email);
    } catch (e) {}
  }
  async function submitProductOrder(ev) {
    ev.preventDefault();
    const p = prodState.p; if (!p) return;
    const val = id => (document.getElementById(id)?.value || "").trim();
    const name = val("oName"), address = val("oAddress"), whatsapp = val("oWhatsapp"),
          email = val("oEmail"), notes = val("oNotes");
    const msg = $("#orderMsg");
    if (!name || !address || !whatsapp) {
      if (msg) { msg.textContent = pt("required"); msg.className = "form-msg msg-err"; }
      toastF(pt("required")); return;
    }
    if (prodState.couponCode && !prodState.couponOk) await revalidateCoupon(false);
    const t = prodTotals();
    const btn = $("#orderBtn"); if (btn) btn.disabled = true;
    try {
      const r = await Store.placeOrder({
        productId: p.id, productCode: p.code, productName: p.name,
        productImage: p.image, price: p.price, qty: prodState.qty,
        subtotal: t.sub, discount: t.discount, deliveryFee: t.fee, total: t.total,
        currency: CFG.currency,
        couponCode: prodState.couponOk ? prodState.couponCode : undefined,
        customer: { name, address, whatsapp, email }, notes,
      });
      const orderId = (r && r.order && r.order.id) || "";
      const success = $("#orderSuccess");
      if (success) success.innerHTML = `<div class="note-band" style="background:var(--mint-soft);border-color:var(--mint)">
          <span class="ic">🎉</span><span><b>${pt("orderDoneT")}</b><br>${pt("orderDoneP")}
          <b>${escF(orderId)}</b><br>
          <a class="btn btn-pop small" style="margin-top:10px" href="track.html?id=${encodeURIComponent(orderId)}">${pt("trackThis")}</a>
          <a class="btn btn-soft small" style="margin-top:10px" href="shop.html">${pt("keepShopping")}</a></span></div>`;
      if (msg) { msg.textContent = ""; }
      toastF(pt("orderDoneT") + " " + orderId);
      prodState._form = null;
      ev.target.reset();
      prodState.couponCode = ""; prodState.discount = 0; prodState.couponOk = false; prodState.couponMsg = "";
      prodState.qty = 1; renderProdTotals();
      if (success) success.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch (e) {
      if (msg) { msg.textContent = e.message; msg.className = "form-msg msg-err"; }
      toastF(e.message);
    }
    if (btn) btn.disabled = false;
  }

  /* ================= FAQ ================= */
  const FAQ = {
    en: [
      { id: "delivery", q: "🛵 How does same-day delivery work? What is the cutoff?",
        a: "Order <b>before 6 PM</b> and we deliver the same day, anywhere in Bahrain. Orders placed after 6 PM arrive the next day. Delivery is <b>1.500 BHD</b> and <b>free on orders over 20 BHD</b>. We confirm every order on WhatsApp before dispatch, so keep your phone close." },
      { id: "bundles", q: "🎁 How do I order a bundle?",
        a: "Bundles are sold as one pack at the bundle price — for example 27 lip balms for 5 BHD, or 40 pinwheel toys for 2 BHD. Open the product, choose how many <b>bundles</b> you want (quantity = number of bundles, not single pieces), add your name, address and WhatsApp number, then place the order. We confirm on WhatsApp and you pay at your door. Perfect for sharing, gifts, parties or reselling." },
      { id: "payment", q: "💵 Can I pay cash on delivery (COD)?",
        a: "Yes — cash or card when your order arrives. No prepayment and no account needed. The total you see at checkout (items + delivery, minus any coupon) is exactly what you pay at the door." },
      { id: "coupon", q: "🏷️ How do coupon codes work?",
        a: "On the product page, type your code in the coupon box and tap <b>Apply</b> before placing the order. The discount shows in the totals straight away. One code per order; codes cannot be added after the order is placed." },
      { id: "returns", q: "↩️ What if something is damaged or wrong?",
        a: "Check your bundle when it arrives. If an item is damaged, missing or not what you ordered, message us on <a class=\"wa-link\" href=\"#\" target=\"_blank\" rel=\"noopener\">WhatsApp</a> the same day with a photo and your order number — we will replace the item or refund the affected part. Because bundles are bargain-priced packs, we cannot accept returns for change of mind once a bundle is opened." },
      { id: "track", q: "📦 How do I track my order?",
        a: "Use the <a href=\"track.html\">Track Order</a> page with your order number (shown after checkout, like ORD-XXXXXX) and the WhatsApp number you ordered with. You can also just ask us on WhatsApp — a real human replies." },
      { id: "account", q: "👤 Do I need an account to order?",
        a: "No. Guest checkout works with just your name, address and WhatsApp number (email is optional). An <a href=\"account.html\">account</a> only saves your details for faster checkout and keeps your order history in one place." },
      { id: "areas", q: "📍 Where do you deliver?",
        a: "Across Bahrain — Manama, Muharraq, Riffa, Isa Town, Hamad Town and everywhere in between. Same-day delivery applies to orders placed before 6 PM." },
      { id: "privacy", q: "🔒 What do you do with my details?",
        a: "Your name, address and WhatsApp number are used only to confirm and deliver your order. We do not sell your details. Order messages and account details stay with Bloom & Wrap and the team that runs this store." },
    ],
    ar: [
      { id: "delivery", q: "🛵 كيف يعمل توصيل نفس اليوم؟ وما آخر وقت للطلب؟",
        a: "اطلب <b>قبل 6 مساءً</b> ونوصّل في نفس اليوم إلى أي مكان في البحرين. الطلبات بعد 6 مساءً تصل في اليوم التالي. التوصيل <b>1.500 دينار</b> و<b>مجاني للطلبات فوق 20 ديناراً</b>. نؤكد كل طلب عبر واتساب قبل الإرسال، فأبقِ هاتفك قريباً." },
      { id: "bundles", q: "🎁 كيف أطلب باقة؟",
        a: "تُباع الباقات كحزمة واحدة بسعر الباقة — مثلاً 27 مرطب شفاه بـ5 دنانير، أو 40 لعبة مروحة بدينارين. افتح المنتج واختر عدد <b>الباقات</b> (الكمية = عدد الباقات لا القطع المفردة)، وأضف اسمك وعنوانك ورقم الواتساب ثم أكّد الطلب. نؤكد عبر واتساب وتدفع عند بابك. مثالية للمشاركة والهدايا والحفلات أو إعادة البيع." },
      { id: "payment", q: "💵 هل يمكنني الدفع عند الاستلام؟",
        a: "نعم — نقداً أو بالبطاقة عند وصول طلبك. بدون دفع مسبق وبدون حساب. الإجمالي الذي تراه عند الطلب (المنتجات + التوصيل، ناقص أي خصم) هو بالضبط ما تدفعه عند الباب." },
      { id: "coupon", q: "🏷️ كيف تعمل رموز الخصم؟",
        a: "في صفحة المنتج، اكتب رمزك في خانة الخصم واضغط <b>تطبيق</b> قبل تأكيد الطلب. يظهر الخصم في الإجمالي فوراً. رمز واحد لكل طلب، ولا يمكن إضافة رمز بعد تأكيد الطلب." },
      { id: "returns", q: "↩️ ماذا لو وصل شيء تالفاً أو خاطئاً؟",
        a: "افحص باقتك عند وصولها. إذا كان منتج تالفاً أو ناقصاً أو غير ما طلبته، راسلنا عبر <a class=\"wa-link\" href=\"#\" target=\"_blank\" rel=\"noopener\">واتساب</a> في نفس اليوم مع صورة ورقم طلبك — سنستبدل المنتج أو نعيد قيمة الجزء المتضرر. لأن الباقات بأسعار مخفضة، لا نقبل الإرجاع لتغيير الرأي بعد فتح الباقة." },
      { id: "track", q: "📦 كيف أتتبع طلبي؟",
        a: "استخدم صفحة <a href=\"track.html\">تتبع الطلب</a> برقم طلبك (يظهر بعد إتمام الطلب، مثل ORD-XXXXXX) ورقم الواتساب الذي طلبت به. ويمكنك أيضاً سؤالنا عبر واتساب — يرد عليك شخص حقيقي." },
      { id: "account", q: "👤 هل أحتاج حساباً للطلب؟",
        a: "لا. الطلب كضيف يعمل باسمك وعنوانك ورقم الواتساب فقط (البريد اختياري). <a href=\"account.html\">الحساب</a> يحفظ بياناتك لطلب أسرع ويجمع سجل طلباتك في مكان واحد فقط." },
      { id: "areas", q: "📍 أين توصّلون؟",
        a: "في كل البحرين — المنامة والمحرق والرفاع ومدينة عيسى ومدينة حمد وكل ما بينها. توصيل نفس اليوم للطلبات قبل 6 مساءً." },
      { id: "privacy", q: "🔒 ماذا تفعلون ببياناتي؟",
        a: "يُستخدم اسمك وعنوانك ورقم الواتساب فقط لتأكيد طلبك وتوصيله. لا نبيع بياناتك. تبقى رسائل الطلبات وبيانات الحساب لدى بلوم آند راب والفريق الذي يدير هذا المتجر." },
    ],
  };
  function renderFaq() {
    const list = $("#faqList"); if (!list) return;
    const items = FAQ[lang()] || FAQ.en;
    list.innerHTML = items.map((f, i) =>
      `<details class="faq-item" id="${f.id}" ${i === 0 ? "open" : ""}>
         <summary>${f.q}</summary><div class="faq-a">${f.a}</div></details>`).join("");
    $$("#faqList .wa-link").forEach(a => { a.href = waLink(); });
    if (location.hash) {
      const target = document.getElementById(location.hash.slice(1));
      if (target && target.tagName === "DETAILS") {
        target.open = true;
        setTimeout(() => target.scrollIntoView({ behavior: "smooth", block: "start" }), 60);
      }
    }
  }

  /* ================= CONTACT ================= */
  function initContact() {
    const form = $("#contactForm"); if (!form) return;
    prefillCustomer();
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      const val = id => (document.getElementById(id)?.value || "").trim();
      const name = val("cName"), whatsapp = val("cWhatsapp"),
            email = val("cEmail"), text = val("cText");
      const msg = $("#contactMsg");
      if (!name || !text) {
        if (msg) { msg.textContent = pt("required"); msg.className = "form-msg msg-err"; }
        return;
      }
      const btn = $("#contactBtn"); if (btn) btn.disabled = true;
      try {
        await Store.sendMessage({ name, whatsapp, email, text });
        ev.target.reset(); prefillCustomer();
        if (msg) { msg.textContent = pt("msgDone"); msg.className = "form-msg msg-ok"; }
        toastF(pt("msgDone"));
      } catch (e) {
        if (msg) { msg.textContent = e.message; msg.className = "form-msg msg-err"; }
      }
      if (btn) btn.disabled = false;
    });
  }

  /* ================= TRACK ================= */
  const digits = s => String(s || "").replace(/\D/g, "");
  function timelineFor(order) {
    if (Array.isArray(order.timeline) && order.timeline.length) {
      return order.timeline.map(step => ({
        status: step.status || step.key || "",
        label: step.label || step.title || pt("status_" + step.status) || step.status || "",
        note: step.note || step.description || "",
        at: step.at || step.date || step.createdAt || step.time || "",
        done: step.done !== false,
      }));
    }
    const flow = ["new", "confirmed", "delivered"];
    const icons = { new: "🧾", confirmed: "📦", delivered: "💐", cancelled: "✕" };
    if (order.status === "cancelled")
      return [{ status: "cancelled", icon: icons.cancelled, label: pt("stCancelled"),
                note: pt("stCancelledP"), at: order.createdAt || "", state: "cancelled" }];
    const idx = Math.max(0, flow.indexOf(order.status || "new"));
    const labels = { new: [pt("stNew"), pt("stNewP")], confirmed: [pt("stConfirmed"), pt("stConfirmedP")],
                     delivered: [pt("stDelivered"), pt("stDeliveredP")] };
    return flow.map((s, i) => ({
      status: s, icon: icons[s], label: labels[s][0],
      note: i <= idx ? labels[s][1] : pt("stPendingP"),
      at: i === 0 ? (order.createdAt || "") : (order.handledAt && i === idx ? order.handledAt : ""),
      state: i < idx ? "done" : i === idx ? "now" : "",
    }));
  }
  /* Defensive tracking: parallel Store.trackOrder first; demo fallback searches
     the demo orders in localStorage (id + WhatsApp must both match). */
  async function trackOrder(orderId, whatsapp) {
    if (typeof Store !== "undefined" && typeof Store.trackOrder === "function") {
      const r = await Store.trackOrder(orderId, whatsapp);
      const order = (r && (r.order || r)) || null;
      if (!order || !order.id) throw new Error(pt("trackNotFound"));
      return order;
    }
    try {
      const db = JSON.parse(localStorage.getItem("demo-store-" + CFG.slug) || "null");
      const orders = (db && db.orders) || [];
      const order = orders.find(o =>
        String(o.id).toLowerCase() === orderId.trim().toLowerCase() &&
        digits(o.customer && o.customer.whatsapp).endsWith(digits(whatsapp).slice(-8)) &&
        digits(whatsapp).length >= 7);
      if (order) return order;
    } catch (e) {}
    throw new Error(pt("trackNotFound"));
  }
  function renderTrackResult(order) {
    const root = $("#trackResult"); if (!root) return;
    const steps = timelineFor(order);
    const icons = { new: "🧾", confirmed: "📦", delivered: "💐", cancelled: "✕" };
    const fmtDate = v => { const d = new Date(v); return isNaN(d) ? "" : d.toLocaleString(lang() === "ar" ? "ar-BH" : "en-GB"); };
    root.innerHTML = `<div class="page-card" style="margin-top:24px">
      <h2>💐 ${escF(order.productName || pt("sumOrder"))}${order.qty ? " × " + escF(order.qty) : ""}</h2>
      <div class="order-summary">
        <span class="sum"><small>${pt("sumOrder")}</small>${escF(order.id)}</span>
        <span class="sum"><small>${pt("sumStatus")}</small>${escF(pt("status_" + order.status) || order.status || "")}</span>
        ${order.createdAt ? `<span class="sum"><small>${pt("sumPlaced")}</small>${escF(fmtDate(order.createdAt))}</span>` : ""}
        ${order.total != null ? `<span class="sum"><small>${pt("sumTotal")}</small>${moneyF(order.total)}</span>` : ""}
      </div>
      <ol class="timeline">
        ${steps.map(s => `<li class="${s.state || (s.done ? "done" : "")}">
          <span class="tl-dot">${s.icon || icons[s.status] || "💐"}</span>
          <h3>${escF(s.label)}</h3>
          ${s.note ? `<p>${escF(s.note)}</p>` : ""}
          ${s.at ? `<p>${escF(fmtDate(s.at))}</p>` : ""}
        </li>`).join("")}
      </ol>
      <p style="margin-top:14px"><a class="btn btn-soft small wa-link" href="${waLink()}" target="_blank" rel="noopener">💬 WhatsApp</a></p>
    </div>`;
  }
  const trackState = { order: null };
  function initTrack() {
    const form = $("#trackForm"); if (!form) return;
    const idInput = $("#trackOrderId"), waInput = $("#trackWhatsapp");
    const preId = params.get("id") || params.get("order") || "";
    if (preId && idInput && !idInput.value) idInput.value = preId;
    try {
      const c = typeof Store !== "undefined" && Store.customer;
      if (c && waInput && !waInput.value) waInput.value = c.whatsapp || "";
    } catch (e) {}
    form.addEventListener("submit", async ev => {
      ev.preventDefault();
      const orderId = (idInput?.value || "").trim(), whatsapp = (waInput?.value || "").trim();
      const msg = $("#trackMsg");
      if (!orderId || !whatsapp) {
        if (msg) { msg.textContent = pt("trackRequired"); msg.className = "form-msg msg-err"; }
        return;
      }
      const btn = $("#trackBtn"); if (btn) btn.disabled = true;
      if (msg) { msg.textContent = pt("trackChecking"); msg.className = "form-msg"; }
      try {
        trackState.order = await trackOrder(orderId, whatsapp);
        if (msg) msg.textContent = "";
        renderTrackResult(trackState.order);
      } catch (e) {
        trackState.order = null;
        const root = $("#trackResult"); if (root) root.innerHTML = "";
        if (msg) { msg.textContent = e.message || pt("trackNotFound"); msg.className = "form-msg msg-err"; }
      }
      if (btn) btn.disabled = false;
    });
  }

  /* ================= ACCOUNT ================= */
  const acctState = { tab: "login" };
  function renderAccount() {
    const root = $("#accountRoot"); if (!root) return;
    const customer = (typeof Store !== "undefined" && Store.customer) || null;
    if (!customer) {
      const tab = acctState.tab;
      root.innerHTML = `<div class="account-grid">
        <div class="page-card">
          <h2>👤 ${pt(tab === "login" ? "login" : "register")}</h2>
          <p>${pt("guestNote")}</p>
          <div class="auth-tabs" role="tablist">
            <button type="button" id="tabLogin" class="${tab === "login" ? "on" : ""}">${pt("login")}</button>
            <button type="button" id="tabRegister" class="${tab === "register" ? "on" : ""}">${pt("register")}</button>
          </div>
          ${tab === "login" ? `
          <form id="loginForm">
            <div class="fld"><label for="aEmail">${pt("email")}</label>
              <input id="aEmail" type="email" required autocomplete="email"></div>
            <div class="fld"><label for="aPassword">${pt("password")}</label>
              <input id="aPassword" type="password" required autocomplete="current-password"></div>
            <button class="btn btn-pop btn-order" type="submit">${pt("login")} 💐</button>
            <p class="form-msg" id="acctMsg" role="status"></p>
          </form>` : `
          <form id="registerForm">
            <div class="fld"><label for="rName">${pt("yourName")}</label>
              <input id="rName" required autocomplete="name"></div>
            <div class="fld"><label for="rEmail">${pt("email")}</label>
              <input id="rEmail" type="email" required autocomplete="email"></div>
            <div class="fld"><label for="rWhatsapp">${pt("whatsapp")}</label>
              <input id="rWhatsapp" required inputmode="tel" placeholder="+973 ..." autocomplete="tel"></div>
            <div class="fld"><label for="rAddress">${pt("address")}</label>
              <textarea id="rAddress" required rows="2" autocomplete="street-address"></textarea></div>
            <div class="fld"><label for="rPassword">${pt("passwordHint")}</label>
              <input id="rPassword" type="password" required minlength="6" autocomplete="new-password"></div>
            <button class="btn btn-pop btn-order" type="submit">${pt("register")} 💐</button>
            <p class="form-msg" id="acctMsg" role="status"></p>
          </form>`}
        </div>
        <div class="info-stack">
          <div class="info-card"><h3>🛵 ${pt("sameDay")}</h3><p>${pt("cutoffNote")}</p>
            <a class="btn btn-pop small" href="shop.html">${pt("shopNowBtn")}</a></div>
          <div class="info-card"><h3>📦 ${pt("navTrack")}</h3><p>${pt("trackSub")}</p>
            <a class="btn btn-soft small" href="track.html">${pt("navTrack")}</a></div>
        </div>
      </div>`;
      const tl = $("#tabLogin"), tr = $("#tabRegister");
      if (tl) tl.addEventListener("click", () => { acctState.tab = "login"; renderAccount(); });
      if (tr) tr.addEventListener("click", () => { acctState.tab = "register"; renderAccount(); });
      const val = id => (document.getElementById(id)?.value || "").trim();
      const fail = e => { const m = $("#acctMsg"); if (m) { m.textContent = e.message; m.className = "form-msg msg-err"; } toastF(e.message); };
      const lf = $("#loginForm");
      if (lf) lf.addEventListener("submit", async ev => {
        ev.preventDefault();
        try {
          await Store.loginCustomer(val("aEmail"), document.getElementById("aPassword").value);
          toastF(pt("welcome") + ", " + Store.customer.name + "! 💐");
          renderAccount();
        } catch (e) { fail(e); }
      });
      const rf = $("#registerForm");
      if (rf) rf.addEventListener("submit", async ev => {
        ev.preventDefault();
        try {
          await Store.registerCustomer({
            name: val("rName"), email: val("rEmail"), whatsapp: val("rWhatsapp"),
            address: val("rAddress"), password: document.getElementById("rPassword").value,
          });
          toastF(pt("accountDone")); renderAccount();
        } catch (e) { fail(e); }
      });
      return;
    }
    root.innerHTML = `<div class="account-grid">
      <div class="page-card">
        <div class="profile-head">
          <img src="assets/logo.png" alt="Bloom & Wrap">
          <div><h2>${pt("welcome")}, ${escF(customer.name)} 💐</h2>
          <p>${pt("loggedInAs")} ${escF(customer.email)}</p></div>
        </div>
        <h3 style="color:var(--plum);margin-bottom:10px">${pt("profileT")}</h3>
        <div class="profile-lines">
          <span>👤 ${escF(customer.name)}</span>
          <span>✉️ ${escF(customer.email)}</span>
          ${customer.whatsapp ? `<span>💬 ${escF(customer.whatsapp)}</span>` : ""}
          ${customer.address ? `<span>📍 ${escF(customer.address)}</span>` : ""}
        </div>
        <div style="display:flex;gap:10px;flex-wrap:wrap">
          <a class="btn btn-pop small" href="shop.html">${pt("shopNowBtn")}</a>
          <button type="button" class="btn btn-soft small" id="logoutBtn">${pt("logout")}</button>
        </div>
      </div>
      <div class="page-card">
        <h2>🧾 ${pt("myOrders")}</h2>
        <div id="myOrders"><p>${pt("loading")}</p></div>
      </div>
    </div>`;
    const lo = $("#logoutBtn");
    if (lo) lo.addEventListener("click", () => {
      Store.customerLogout(); toastF(pt("loggedOut")); renderAccount();
    });
    (async () => {
      const box = $("#myOrders"); if (!box) return;
      try {
        const r = await Store.myOrders();
        const orders = (r && r.orders) || [];
        box.innerHTML = orders.length ? orders.map(o => `
          <div class="my-order">
            <img src="${escF(o.productImage || "assets/logo.png")}" alt="">
            <div><h3>${escF(o.productName || "")} <span class="code">${escF(o.productCode || "")}</span> × ${escF(o.qty ?? 1)}</h3>
              <small>${pt("sumOrder")} ${escF(o.id)} · ${o.createdAt ? escF(new Date(o.createdAt).toLocaleString(lang() === "ar" ? "ar-BH" : "en-GB")) : ""}</small>
              <span class="price">${moneyF(o.total)}</span></div>
            <div style="text-align:end">
              <span class="status-pill ${escF(o.status || "")}">${escF(pt("status_" + o.status) || o.status || "")}</span><br>
              <a class="btn btn-soft small" style="margin-top:10px" href="track.html?id=${encodeURIComponent(o.id)}">${pt("navTrack")}</a>
            </div>
          </div>`).join("")
          : `<p>${pt("noOrders")}</p><p style="margin-top:12px"><a class="btn btn-pop small" href="shop.html">${pt("shopNowBtn")}</a></p>`;
      } catch (e) {
        box.innerHTML = `<p class="msg-err" style="font-weight:800">${escF(e.message)}</p>`;
      }
    })();
  }

  /* ================= INIT ================= */
  function renderPage() {
    if (PAGE === "shop") renderShop();
    else if (PAGE === "product") renderProduct();
    else if (PAGE === "faq") renderFaq();
    else if (PAGE === "account") renderAccount();
    else if (PAGE === "track" && trackState.order) renderTrackResult(trackState.order);
    $$(".cutoff-live").forEach(el => { el.textContent = cutoffText(); });
  }
  async function init() {
    if (PAGE === "home") {
      /* Homepage: app.js owns data/rendering; pages.js only translates the
         shared nav/footer labels when app.js flips the language. */
      translateStatic();
      let last = lang();
      new MutationObserver(() => {
        if (lang() !== last) { last = lang(); translateStatic(); }
      }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang", "dir"] });
      return;
    }
    let data = null;
    try { if (typeof detectMode === "function") data = await detectMode(); } catch (e) {}
    try {
      if (typeof Store !== "undefined" && typeof Store.getStore === "function") {
        const fresh = await Store.getStore();
        if (fresh && (fresh.products || fresh.settings || fresh.categories))
          data = { ...(data || {}), ...fresh };
      }
    } catch (e) { /* keep detectMode data */ }
    PRODUCTS = (data && data.products) || CFG.products || [];
    SETTINGS = { ...(CFG.settings || {}), ...((data && data.settings) || {}) };
    const rawCats = (data && data.categories) || CFG.categories || [];
    const catNames = rawCats.map(c => (typeof c === "string" ? c : c && (c.name || c.title))).filter(Boolean);
    CATEGORIES = [...new Set([...catNames, ...PRODUCTS.map(p => p.category).filter(Boolean)])];
    const lb = $("#langBtn");
    if (lb) lb.addEventListener("click", toggleLang);
    translateStatic();
    if (PAGE === "shop") initShop();
    if (PAGE === "contact") initContact();
    if (PAGE === "track") initTrack();
    renderPage();
    checkPaused();
    setInterval(() => {
      const cn = $("#cutoffNote"); if (cn) cn.textContent = cutoffText();
      $$(".cutoff-live").forEach(el => { el.textContent = cutoffText(); });
    }, 60000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
