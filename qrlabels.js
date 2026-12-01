// ── QR LABELS v212 — Home → 🏷 QR Labels (module + page: /qrlabels.html) — MAIN ADMIN ONLY ──────────────────────────────────────────────────
// WHAT IT MAKES
//   • CUSTOMER ORDER label  : customer name · Customer ID · Order ID · Product ID with model   e.g.  0098 · 0098-03 · CH12-E3
//                             Scanning the QR opens the FULL customer information + order + product information.
//   • READYMADE product label: Product ID with model only                                         e.g.  CH12-E3
//                             Scanning the QR opens the product description.
// QR PAYLOAD (short, safe for a Telegram "startapp" link):   o_<orderId>_<productCode>   or   o_<orderId>   or   p_<productCode>
//   v213: the QR holds a signed WEB link  <PUBLIC_BASE_URL>/q/<payload>/<signature>  (opens in any phone browser, no Telegram). Set QR_SECRET to change the signing key.
// ACCESS: main admins only (original + assigned main admins). Everybody else gets 403 here and does not see the Home tile.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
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

  // v214: the PRODUCT DESCRIPTION written by the main admin (QR Labels → tap the QR → write → Save). Shown on the scanned page. Saved per label payload.
  const DESC_FILE = path.join(ctx.baseDir || __dirname, "qr-descriptions.json");
  let descs = {};
  try { descs = JSON.parse(fs.readFileSync(DESC_FILE, "utf8")) || {}; } catch {}
  if (ctx.supabase) (async () => { try { const { data } = await ctx.supabase.from("app_settings").select("value").eq("key", "qr_descriptions").maybeSingle(); if (data?.value && typeof data.value === "object") descs = { ...data.value, ...descs }; } catch {} })();
  const saveDescs = async () => {
    try { fs.mkdirSync(path.dirname(DESC_FILE), { recursive: true }); fs.writeFileSync(DESC_FILE, JSON.stringify(descs)); } catch {}
    if (ctx.supabase) { try { await ctx.supabase.from("app_settings").upsert({ key: "qr_descriptions", value: descs, updated_at: new Date().toISOString() }); } catch {} }
  };
  // v215: printed / unprinted groups. Printing marks a label as printed; the admin can also move labels by hand (printed somewhere else, or placed already).
  const PR_FILE = path.join(ctx.baseDir || __dirname, "qr-printed.json");
  let printed = {};
  try { printed = JSON.parse(fs.readFileSync(PR_FILE, "utf8")) || {}; } catch {}
  if (ctx.supabase) (async () => { try { const { data } = await ctx.supabase.from("app_settings").select("value").eq("key", "qr_printed").maybeSingle(); if (data?.value && typeof data.value === "object") printed = { ...data.value, ...printed }; } catch {} })();
  const savePrinted = async () => {
    try { fs.mkdirSync(path.dirname(PR_FILE), { recursive: true }); fs.writeFileSync(PR_FILE, JSON.stringify(printed)); } catch {}
    if (ctx.supabase) { try { await ctx.supabase.from("app_settings").upsert({ key: "qr_printed", value: printed, updated_at: new Date().toISOString() }); } catch {} }
  };
  // v217: a label picture kept for 10 minutes so Telegram's download (Telegram.WebApp.downloadFile) can fetch and save it
  const pngs = new Map();
  app.post("/api/qr/png", requireAccess, require("express").raw({ type: "image/png", limit: "8mb" }), (req, res) => {
    const buf = req.body;
    if (!Buffer.isBuffer(buf) || buf.length < 100 || buf.subarray(1, 4).toString() !== "PNG") return res.status(400).json({ ok: false, error: "Not a PNG picture." });
    const now = Date.now(); for (const [k, v] of pngs) if (v.exp < now) pngs.delete(k);
    if (pngs.size > 80) pngs.delete(pngs.keys().next().value);
    const token = require("crypto").randomBytes(18).toString("hex");
    pngs.set(token, { buf, name: String(req.query.name || "label.png").replace(/[^\w.-]+/g, "_").slice(0, 80) || "label.png", exp: now + 10 * 60 * 1000 });
    res.json({ ok: true, url: "/api/qr/png/" + token });
  });
  app.get("/api/qr/png/:token", (req, res) => {
    const v = pngs.get(String(req.params.token || ""));
    if (!v || v.exp < Date.now()) return res.status(404).send("This download expired. Make it again.");
    res.set({ "Content-Type": "image/png", "Content-Disposition": 'attachment; filename="' + v.name + '"', "Cache-Control": "no-store" }).send(v.buf);
  });
  app.post("/api/qr/printed", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin can do this." });
    const list = (Array.isArray(req.body?.payloads) ? req.body.payloads : []).map(x => String(x || "")).filter(x => /^[op]_[A-Za-z0-9_-]+$/.test(x) && x.length <= 120).slice(0, 500);
    if (!list.length) return res.status(400).json({ ok: false, error: "Choose at least one label." });
    for (const k of list) { if (req.body?.printed === false) delete printed[k]; else printed[k] = new Date().toISOString(); }
    await savePrinted();
    res.json({ ok: true, count: list.length });
  });
  const descOf = payload => String(descs[payload] || "");
  app.post("/api/qr/description", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin can write the product description." });
    const payload = String(req.body?.payload || "").trim();
    if (!/^[op]_[A-Za-z0-9_-]+$/.test(payload) || payload.length > 120) return res.status(400).json({ ok: false, error: "Unknown label." });
    const text = String(req.body?.text == null ? "" : req.body.text).replace(/\r/g, "").trim().slice(0, 3000);
    if (text) descs[payload] = text; else delete descs[payload];
    await saveDescs();
    res.json({ ok: true, text });
  });

  // v213: a scanned QR opens a normal WEB page (any phone browser, no Telegram). The link is signed so it cannot be guessed: /q/<payload>/<signature>
  const SECRET = String(process.env.QR_SECRET || ctx.secret || process.env.ADMIN_SETUP_KEY || "ambar-qr").trim();
  const sign = payload => crypto.createHmac("sha256", SECRET).update(String(payload)).digest("hex").slice(0, 16);
  const signedOk = (payload, sig) => { const a = Buffer.from(sign(payload)), b = Buffer.from(String(sig || "")); return a.length === b.length && crypto.timingSafeEqual(a, b); };
  async function linkBase(req) { // where a scanned QR leads: the public web address of this app
    const web = String(process.env.QR_WEB_URL || ctx.publicBaseUrl || "").trim().replace(/\/+$/, "") || (req ? req.protocol + "://" + req.get("host") : "");
    return { kind: "web", base: web };
  }
  const linkFor = (lb, payload) => lb.base + "/q/" + payload + "/" + sign(payload);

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
      const lb = await linkBase(req); cachedBase = lb;
      const outOrders = [];
      for (const o of [...orders()].sort((a, b) => Number(b.id || 0) - Number(a.id || 0))) {
        if (!o.orderId) continue;
        const cust = customerOf(o.customerId);
        const base = { kind: "order", customerId: clip(o.customerId, 20), customerName: clip(o.customerName || cust?.name, 80), phone: clip(o.phone || cust?.phone, 30), orderId: clip(o.orderId, 30), orderRowId: o.id, status: clip(o.status, 20), productName: clip(o.product, 60), size: sizeText(o), date: clip(o.orderDate, 20) };
        const pcs = piecesOf(o);
        if (pcs.length) for (const p of pcs) outOrders.push({ ...base, key: "o:" + o.id + ":" + p.id, productId: productId(p), code: p.code, model: p.model, desc: clip([p.ptype, o.color, o.material].filter(Boolean).join(" · ") || p.desc, 80), payload: orderPayload(o, p.code), link: linkFor(lb, orderPayload(o, p.code)), written: descOf(orderPayload(o, p.code)), printed: !!printed[orderPayload(o, p.code)], photo: photoOf(p) || (o.photo || "") });
        else { // not sent to the workshop yet: the Product ID does not exist yet → label with the ids we have; make it again later to include the Product ID
          const model = clip(o.productModel || o.modelCode, 40);
          outOrders.push({ ...base, key: "o:" + o.id, productId: "", code: "", model, pending: true, desc: clip([o.product, o.color, o.material].filter(Boolean).join(" · "), 80), payload: orderPayload(o, ""), link: linkFor(lb, orderPayload(o, "")), written: descOf(orderPayload(o, "")), printed: !!printed[orderPayload(o, "")], photo: o.photo || "" });
        }
      }
      const readymade = products().filter(p => !/ORD|CUS/i.test(p.orderType || "") && p.code).map(p => ({ kind: "product", key: "p:" + p.id, productId: productId(p), code: p.code, model: p.model, desc: clip([p.ptype, p.desc].filter(Boolean).join(" · "), 90), photo: photoOf(p), payload: productPayload(p), link: linkFor(lb, productPayload(p)), written: descOf(productPayload(p)), printed: !!printed[productPayload(p)] }));
      res.set("Cache-Control", "no-store").json({ ok: true, mode: lb.kind, orders: outOrders, readymade });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  // everything a scanned label shows (customer · order · product, or product only)
  function scanData(c) {
    const r = scanData0(c); if (r.ok) r.description = descOf(c); return r;
  }
  function scanData0(c) {
    let m = /^o_([A-Za-z0-9-]+?)(?:_([A-Za-z0-9-]+))?$/.exec(c);
    if (m) {
      const o = orders().find(x => safe(x.orderId || x.id).toLowerCase() === m[1].toLowerCase());
      if (!o) return { ok: false, error: "This order was not found. It may have been deleted." };
      const cust = customerOf(o.customerId), pcs = piecesOf(o);
      const p = m[2] ? (pcs.find(x => safe(x.code).toLowerCase() === m[2].toLowerCase()) || products().find(x => safe(x.code).toLowerCase() === m[2].toLowerCase())) : null;
      return { ok: true, type: "order",
        customer: cust ? { id: cust.id, name: cust.name, phone: cust.phone, additionalPhone: cust.additionalPhone || "", username: cust.username || "", location: cust.location || "", status: cust.customerStatus || "", lastConversation: clip(cust.lastConversation, 300), orderIds: cust.orderId || "", totalSpend: cust.totalSpend || "", salesName: cust.salesName || "" }
          : { id: clip(o.customerId, 20), name: clip(o.customerName, 80), phone: clip(o.phone, 30), username: clip(o.telegramUsername, 40), location: clip(o.location, 120) },
        order: { orderId: o.orderId, status: o.status || "", product: o.product || "", productModel: o.productModel || "", size: sizeText(o), material: o.material || "", color: o.color || "", style: o.style || "", design: o.design || "", handle: o.handle || "", door: o.door || "", partition: o.partition || "", drawer: o.drawer || "", additionalFeatures: o.additionalFeatures || "", payment: clip(o.payment, 30), advance: clip(o.advance, 30), orderDate: o.orderDate || "", completionDate: o.completionDate || "", deliveryType: o.deliveryType || "", deliveryService: o.deliveryService || "", deliveryFee: o.deliveryFee || "", deliveryDate: o.deliveryDate || "", photo: o.photo || "" },
        product: p ? { productId: productId(p), code: p.code, model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, location: p.location, photo: photoOf(p) } : null };
    }
    m = /^p_([A-Za-z0-9-]+)$/.exec(c);
    if (m) {
      const p = products().find(x => safe(x.code).toLowerCase() === m[1].toLowerCase());
      if (!p) return { ok: false, error: "This product was not found. It may have been deleted." };
      return { ok: true, type: "product", product: { productId: productId(p), code: p.code, model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, location: p.location, orderType: p.orderType, photo: photoOf(p) } };
    }
    return { ok: false, error: "This QR code is not an AMBAR label." };
  }
  // admin (inside the app): GET /api/qr/scan?c=<payload>
  app.get("/api/qr/scan", requireAccess, (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Scanning labels is only for the main admin." });
    res.json(scanData(String(req.query.c || "").trim()));
  });
  // public web (any browser, no Telegram): only a link carrying the right signature opens
  app.get("/api/qr/public", (req, res) => {
    const c = String(req.query.c || "").trim();
    res.set("Cache-Control", "no-store");
    if (!signedOk(c, req.query.s)) return res.status(403).json({ ok: false, error: "This QR link is not valid." });
    res.json(scanData(c));
  });
  app.get("/q/:payload/:sig", (req, res) => res.set("Cache-Control", "no-store").sendFile(require("path").join(__dirname, "public", "qrview.html")));
  return { linkMode: () => cachedBase && cachedBase.kind };
}
module.exports = { register };
