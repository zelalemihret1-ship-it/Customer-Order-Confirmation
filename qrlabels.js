// ── QR LABELS v212 — Home → 🏷 QR Labels (module + page: /qrlabels.html) — MAIN ADMIN ONLY ──────────────────────────────────────────────────
// WHAT IT MAKES
//   • CUSTOMER ORDER label  : customer name · Customer ID · Order ID · Product ID with model   e.g.  0098 · 0098-03 · CH12-E3
//                             Scanning the QR opens the FULL customer information + order + product information.
//   • READYMADE product label: Product ID with model only                                         e.g.  CH12-E3
//                             Scanning the QR opens the product description.
// QR PAYLOAD (short, safe for a Telegram "startapp" link):   o_<orderId>_<productCode>   or   o_<orderId>   or   p_<productCode>
//   The QR holds a LINK. Priority: QR_APP_LINK env (your Mini App link, e.g. https://t.me/YourBot/app) → https://t.me/<bot>?startapp=<payload> → <PUBLIC_BASE_URL>/qrlabels.html?c=<payload>
// ACCESS: main admins only (original + assigned main admins). Everybody else gets 403 here and does not see the Home tile.
const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const safe = v => String(v == null ? "" : v).replace(/[^A-Za-z0-9-]/g, "-"); // what may travel inside a Telegram start parameter
const isMain = a => a?.role === "owner" || a?.role === "open";

function register(app, ctx) {
  const { requireAccess } = ctx;
  const orders = () => (typeof ctx.getOrders === "function" ? ctx.getOrders() : []) || [];
  const callers = () => (typeof ctx.getCustomerRecords === "function" ? ctx.getCustomerRecords() : []) || [];
  const products = () => (ctx.reports && typeof ctx.reports.wsProductsAll === "function" ? ctx.reports.wsProductsAll() : []) || [];
  const productId = p => (p.code || "") + (p.model ? "-" + p.model : ""); // Product ID with its model:  CH12-E3
  const customerOf = id => callers().find(c => String(c.id) === String(id)) || null;
  const photoOf = p => (p && p.photo ? "/api/reports-photo/" + p.photo + ".jpg" : "");

  let cachedBase = null;
  async function linkBase() { // resolved once per request: where a scanned QR should lead
    const app_ = String(process.env.QR_APP_LINK || "").trim().replace(/\/+$/, "");
    if (app_) return { kind: "startapp", base: app_ };
    let bot = ""; try { bot = typeof ctx.botUsername === "function" ? await ctx.botUsername() : ""; } catch {}
    if (bot) return { kind: "startapp", base: "https://t.me/" + String(bot).replace(/^@/, "") };
    const web = String(ctx.publicBaseUrl || "").replace(/\/+$/, "");
    return { kind: "web", base: web };
  }
  const linkFor = (lb, payload) => lb.kind === "startapp" ? lb.base + "?startapp=" + payload : (lb.base || "") + "/qrlabels.html?c=" + payload;

  const orderPayload = (o, code) => "o_" + safe(o.orderId || o.id) + (code ? "_" + safe(code) : "");
  const productPayload = p => "p_" + safe(p.code);
  const sizeText = o => [o.length, o.width, o.height].map(x => clip(x, 12)).filter(Boolean).join(" × ");
  const piecesOf = o => { // the real products created from this order (after it was sent to the workshop)
    const ids = Array.isArray(o.productIds) ? o.productIds : [];
    const byId = new Map(products().map(p => [p.id, p]));
    return ids.map(id => byId.get(id)).filter(Boolean);
  };

  // GET /api/qr/list → { orders:[label…], readymade:[label…] }
  app.get("/api/qr/list", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 QR Labels are only for the main admin." });
    try {
      const lb = await linkBase(); cachedBase = lb;
      const outOrders = [];
      for (const o of [...orders()].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))) {
        if (!o.orderId) continue;
        const cust = customerOf(o.customerId);
        const base = { kind: "order", customerId: clip(o.customerId, 20), customerName: clip(o.customerName || cust?.name, 80), phone: clip(o.phone || cust?.phone, 30), orderId: clip(o.orderId, 30), orderRowId: o.id, status: clip(o.status, 20), productName: clip(o.product, 60), size: sizeText(o), date: clip(o.orderDate, 20) };
        const pcs = piecesOf(o);
        if (pcs.length) for (const p of pcs) outOrders.push({ ...base, key: "o:" + o.id + ":" + p.id, productId: productId(p), code: p.code, model: p.model, desc: clip([p.ptype, o.color, o.material].filter(Boolean).join(" · ") || p.desc, 80), payload: orderPayload(o, p.code), link: linkFor(lb, orderPayload(o, p.code)) });
        else { // not sent to the workshop yet: the Product ID does not exist yet → label with the ids we have; make it again later to include the Product ID
          const model = clip(o.productModel || o.modelCode, 40);
          outOrders.push({ ...base, key: "o:" + o.id, productId: "", code: "", model, pending: true, desc: clip([o.product, o.color, o.material].filter(Boolean).join(" · "), 80), payload: orderPayload(o, ""), link: linkFor(lb, orderPayload(o, "")) });
        }
      }
      const readymade = products().filter(p => !/ORD|CUS/i.test(p.orderType || "") && p.code).map(p => ({ kind: "product", key: "p:" + p.id, productId: productId(p), code: p.code, model: p.model, status: p.status, desc: clip([p.ptype, p.desc].filter(Boolean).join(" · "), 90), photo: photoOf(p), payload: productPayload(p), link: linkFor(lb, productPayload(p)) }));
      res.set("Cache-Control", "no-store").json({ ok: true, mode: lb.kind, orders: outOrders, readymade });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  // GET /api/qr/scan?c=<payload> → everything a scanned label should show
  app.get("/api/qr/scan", requireAccess, (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Scanning labels is only for the main admin." });
    const c = String(req.query.c || "").trim();
    let m = /^o_([A-Za-z0-9-]+?)(?:_([A-Za-z0-9-]+))?$/.exec(c);
    if (m) {
      const o = orders().find(x => safe(x.orderId || x.id).toLowerCase() === m[1].toLowerCase());
      if (!o) return res.json({ ok: false, error: "This order was not found. It may have been deleted." });
      const cust = customerOf(o.customerId), pcs = piecesOf(o);
      const p = m[2] ? (pcs.find(x => safe(x.code).toLowerCase() === m[2].toLowerCase()) || products().find(x => safe(x.code).toLowerCase() === m[2].toLowerCase())) : null;
      const pay = clip(o.payment, 30), adv = clip(o.advance, 30);
      return res.json({ ok: true, type: "order",
        customer: cust ? { id: cust.id, name: cust.name, phone: cust.phone, additionalPhone: cust.additionalPhone || "", username: cust.username || "", location: cust.location || "", status: cust.customerStatus || "", lastConversation: clip(cust.lastConversation, 300), orderIds: cust.orderId || "", totalSpend: cust.totalSpend || "", salesName: cust.salesName || "" }
          : { id: clip(o.customerId, 20), name: clip(o.customerName, 80), phone: clip(o.phone, 30), username: clip(o.telegramUsername, 40), location: clip(o.location, 120) },
        order: { orderId: o.orderId, status: o.status || "", product: o.product || "", productModel: o.productModel || "", size: sizeText(o), material: o.material || "", color: o.color || "", style: o.style || "", design: o.design || "", handle: o.handle || "", door: o.door || "", partition: o.partition || "", drawer: o.drawer || "", additionalFeatures: o.additionalFeatures || "", payment: pay, advance: adv, orderDate: o.orderDate || "", completionDate: o.completionDate || "", deliveryType: o.deliveryType || "", deliveryService: o.deliveryService || "", deliveryFee: o.deliveryFee || "", deliveryDate: o.deliveryDate || "", photo: o.photo || "" },
        product: p ? { productId: productId(p), code: p.code, model: p.model, ptype: p.ptype, desc: p.desc, status: p.status, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, location: p.location, photo: photoOf(p) } : null });
    }
    m = /^p_([A-Za-z0-9-]+)$/.exec(c);
    if (m) {
      const p = products().find(x => safe(x.code).toLowerCase() === m[1].toLowerCase());
      if (!p) return res.json({ ok: false, error: "This product was not found. It may have been deleted." });
      return res.json({ ok: true, type: "product", product: { productId: productId(p), code: p.code, model: p.model, ptype: p.ptype, desc: p.desc, status: p.status, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, location: p.location, orderType: p.orderType, photo: photoOf(p) } });
    }
    res.json({ ok: false, error: "This QR code is not an AMBAR label." });
  });
  return { linkMode: () => cachedBase && cachedBase.kind };
}
module.exports = { register };
