// ── QR LABELS v212 — Home → 🏷 QR Labels (module + page: /qrlabels.html) — MAIN ADMIN ONLY ──────────────────────────────────────────────────
// WHAT IT MAKES
//   • CUSTOMER ORDER label  : customer name · Customer ID · Order ID · Product ID with model   e.g.  0098 · 0098-03 · SH12-E3
//                             Scanning the QR opens the FULL customer information + order + product information.
//   • READYMADE product label: Product ID with model only                                         e.g.  SH12-E3
//                             Scanning the QR opens the product description.
// QR PAYLOAD (short, safe for a Telegram "startapp" link):   o_<orderId>_<productCode>   or   o_<orderId>   or   p_<productCode>
//   v213: the QR holds a signed WEB link  <PUBLIC_BASE_URL>/q/<payload>/<signature>  (opens in any phone browser, no Telegram). Set QR_SECRET to change the signing key.
// ACCESS: main admins only (original + assigned main admins) for labels / settings / selling. v325: SCANNING a label (read-only) is open to every admin.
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
  const productId = p => (p.code || "") + (p.model ? "-" + p.model : ""); // Product ID with its model:  SH12-E3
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
  // v231: QR SETTINGS — the main admin decides what the PRINTED label shows and what the SCANNED page shows: arrange (▲ ▼), hide / show, add new lines and sections.
  //   print.order / print.product = label lines · view = sections of the scanned page. Saved on the server (qr-settings.json, and Supabase when connected).
  const SET_FILE = path.join(ctx.baseDir || __dirname, "qr-settings.json");
  const PRINT_ORDER = [["name", "Customer name"], ["customerId", "Customer ID"], ["orderId", "Order ID"], ["productId", "Product ID with model"], ["phone", "Customer phone"], ["otherPhone", "Customer other phone"], ["username", "Customer Telegram"], ["location", "Customer location"], ["customerStatus", "Customer status"], ["productName", "Product name"], ["size", "Size"], ["material", "Material"], ["color", "Colour"], ["orderStatus", "Order status"], ["date", "Order date"], ["desc", "Description line"]];
  const PRINT_PRODUCT = [["productId", "Product ID with model"], ["desc", "Product type & description"]];
  const VIEW_SECTIONS = [["photo", "Product photo"], ["product", "Product details"], ["customer", "Customer information"], ["order", "Order details"], ["description", "Product description"]];
  const FIELDS = { // v231:
    product: [["productId", "Product ID (big heading)"], ["model", "Model"], ["ptype", "Type"], ["desc", "Measurement / description"], ["material", "Material"], ["color", "Colour"], ["handle", "Handle"], ["capacity", "Capacity"], ["location", "Location"], ["note", "Note"]],
    customer: [["name", "Name"], ["id", "Customer ID"], ["phone", "Phone"], ["additionalPhone", "Other phone"], ["username", "Telegram"], ["location", "Location"], ["status", "Status"], ["salesName", "Sales"], ["totalSpend", "Total spend"], ["orderIds", "All orders"], ["lastConversation", "Last conversation"]],
    order: [["orderId", "Order ID"], ["status", "Status"], ["product", "Product"], ["productModel", "Model"], ["size", "Size"], ["material", "Material"], ["color", "Colour"], ["style", "Style"], ["design", "Design"], ["handle", "Handle"], ["door", "Door"], ["partition", "Partition"], ["drawer", "Drawer"], ["additionalFeatures", "Features"], ["payment", "Payment"], ["advance", "Advance"], ["orderDate", "Order date"], ["completionDate", "Completion"], ["deliveryType", "Delivery"], ["deliveryService", "Delivery service"], ["deliveryFee", "Delivery fee"], ["deliveryDate", "Delivery date"]]
  };
  const ON_BY_DEFAULT = { order: ["name", "customerId", "orderId", "productId"], product: ["productId"], view: ["photo", "product", "customer", "description"] };
  // v254: every line, field and section has its own Bold on/off. Printed-label lines are bold by default; scanned-page text is normal by default (the Product ID heading is bold).
  const cleanList = (list, builtins, defOn, opt) => {
    const known = new Set(builtins.map(b => b[0])), out = [], seen = new Set(), maxC = opt.max || 12; let custom = 0;
    const dB = k => !!(typeof opt.defBold === "function" ? opt.defBold(k) : opt.defBold);
    const bd = (x, k) => opt.forceBold ? true : (typeof (x && x.bold) === "boolean" ? x.bold : dB(k));
    for (const x of Array.isArray(list) ? list : []) {
      const k = String((x && x.k) || ""); if (!k || seen.has(k)) continue;
      if (known.has(k)) { seen.add(k); out.push({ k, on: !!x.on, bold: bd(x, k) }); }
      else if (/^c_[a-z0-9]{3,12}$/.test(k) && custom < maxC) { seen.add(k); custom++; out.push({ k, custom: true, on: !!x.on, bold: bd(x, k), label: clip(x.label, opt.labelMax), text: opt.multi ? String(x.text == null ? "" : x.text).replace(/\r/g, "").trim().slice(0, 2000) : clip(x.text, opt.textMax) }); }
    }
    for (const [k] of builtins) if (!seen.has(k)) out.push({ k, on: defOn.includes(k), bold: opt.forceBold ? true : dB(k) });
    return out;
  };
  const cleanSettings = j => {
    const v2 = !!(j && j.ver === 2); // settings saved before v254 had no Bold choice on the printed label: those lines stay bold
    const view = cleanList(j && j.view, VIEW_SECTIONS, ON_BY_DEFAULT.view, { labelMax: 60, multi: true, max: 20, defBold: false });
    const src = new Map((Array.isArray(j && j.view) ? j.view : []).map(x => [x && x.k, x]));
    for (const sec of view) if (FIELDS[sec.k]) sec.fields = cleanList(src.get(sec.k) && src.get(sec.k).fields, FIELDS[sec.k], FIELDS[sec.k].map(x => x[0]), { labelMax: 40, textMax: 300, max: 40, defBold: k => sec.k === "product" && k === "productId" });
    const pr = { labelMax: 20, textMax: 60, defBold: true, forceBold: !v2 };
    return { ver: 2, print: { order: cleanList(j && j.print && j.print.order, PRINT_ORDER, ON_BY_DEFAULT.order, pr), product: cleanList(j && j.print && j.print.product, PRINT_PRODUCT, ON_BY_DEFAULT.product, pr) }, view };
  };
  let settings = cleanSettings(null);
  try { settings = cleanSettings(JSON.parse(fs.readFileSync(SET_FILE, "utf8"))); } catch {}
  if (ctx.supabase) (async () => { try { const { data } = await ctx.supabase.from("app_settings").select("value").eq("key", "qr_settings").maybeSingle(); if (data?.value && typeof data.value === "object" && !fs.existsSync(SET_FILE)) settings = cleanSettings(data.value); } catch {} })();
  const saveSettings = async () => {
    try { fs.mkdirSync(path.dirname(SET_FILE), { recursive: true }); fs.writeFileSync(SET_FILE, JSON.stringify(settings)); } catch {}
    if (ctx.supabase) { try { await ctx.supabase.from("app_settings").upsert({ key: "qr_settings", value: settings, updated_at: new Date().toISOString() }); } catch {} }
  };
  const catalog = () => ({ print: { order: PRINT_ORDER, product: PRINT_PRODUCT }, view: VIEW_SECTIONS, fields: FIELDS });
  app.get("/api/qr/settings", requireAccess, (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 QR settings are only for the main admin." });
    res.set("Cache-Control", "no-store").json({ ok: true, settings, catalog: catalog() });
  });
  app.post("/api/qr/settings", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin can change the QR settings." });
    if (req.body && req.body.reset === true) settings = cleanSettings(null); else settings = cleanSettings(req.body && req.body.settings);
    await saveSettings();
    res.json({ ok: true, settings, catalog: catalog() });
  });

  // v231: used by "Start all new" (Home): labels that carried a Product ID are gone; labels of orders not yet in the workshop stay.
  const wipeProductLabels = async () => {
    for (const k of Object.keys(printed)) if (/^p_/.test(k) || /^o_[^_]+_/.test(k)) delete printed[k];
    for (const k of Object.keys(descs)) if (/^p_/.test(k) || /^o_[^_]+_/.test(k)) delete descs[k];
    await savePrinted(); await saveDescs();
  };

  // v302: "Erase QR & Orders view" (Home → Administration): ALL printed marks and descriptions go (also labels of orders)
  const wipeAllLabels = async () => { const n = Object.keys(printed).length + Object.keys(descs).length; printed = {}; descs = {}; await savePrinted(); await saveDescs(); return n; };
  const labelsSnapshot = () => JSON.parse(JSON.stringify({ printed, descs }));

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
        const base = { kind: "order", customerId: clip(o.customerId, 20), customerName: clip(o.customerName || cust?.name, 80), phone: clip(o.phone || cust?.phone, 30), otherPhone: clip(cust?.additionalPhone, 30), username: clip(cust?.username || o.telegramUsername, 40), location: clip(cust?.location || o.location, 80), customerStatus: clip(cust?.customerStatus, 30), material: clip(o.material, 60), color: clip(o.color, 40), orderStatus: clip(o.status, 20), orderId: clip(o.orderId, 30), orderRowId: o.id, status: clip(o.status, 20), productName: clip(o.product, 60), size: sizeText(o), date: clip(o.orderDate, 20) };
        const pcs = piecesOf(o);
        if (pcs.length) for (const p of pcs) outOrders.push({ ...base, key: "o:" + o.id + ":" + p.id, productId: productId(p), code: p.code, model: p.model, desc: clip([p.ptype, p.color || o.color, p.material || o.material].filter(Boolean).join(" · ") || p.desc, 80), payload: orderPayload(o, p.code), link: linkFor(lb, orderPayload(o, p.code)), written: descOf(orderPayload(o, p.code)), printed: !!printed[orderPayload(o, p.code)], photo: photoOf(p) || (o.photo || "") });
        else { // not sent to the workshop yet: the Product ID does not exist yet → label with the ids we have; make it again later to include the Product ID
          const model = clip(o.productModel || o.modelCode, 40);
          outOrders.push({ ...base, key: "o:" + o.id, productId: "", code: "", model, pending: true, desc: clip([o.product, o.color, o.material].filter(Boolean).join(" · "), 80), payload: orderPayload(o, ""), link: linkFor(lb, orderPayload(o, "")), written: descOf(orderPayload(o, "")), printed: !!printed[orderPayload(o, "")], photo: o.photo || "" });
        }
      }
      const readymade = products().filter(p => !/ORD|CUS/i.test(p.orderType || "") && p.code).map(p => ({ kind: "product", key: "p:" + p.id, productId: productId(p), code: p.code, model: p.model, desc: clip([p.ptype, p.desc].filter(Boolean).join(" · "), 90), photo: photoOf(p), payload: productPayload(p), link: linkFor(lb, productPayload(p)), written: descOf(productPayload(p)), printed: !!printed[productPayload(p)] }));
      res.set("Cache-Control", "no-store").json({ ok: true, mode: lb.kind, orders: outOrders, readymade, settings: { print: settings.print } });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
  });

  // everything a scanned label shows (customer · order · product, or product only)
  function scanData(c) {
    const r = scanData0(c); if (!r.ok) return r;
    const on = k => { const s = settings.view.find(x => x.k === k); return !s || s.on; };
    r.description = on("description") ? descOf(c) : "";
    r.photo = on("photo") ? ((r.product && r.product.photo) || (r.order && r.order.photo) || "") : ""; // the photo is its own section
    if (r.product) { r.productId = r.product.productId; r.product.photo = ""; }
    if (r.order) { r.orderId = r.order.orderId; if (!on("order")) r.order = null; else r.order.photo = ""; }
    if (!on("product")) r.product = null;
    if (!on("customer")) r.customer = null;
    const secOf = k => settings.view.find(s => s.k === k);
    const keep = (obj, k) => { // only the fields switched on are sent
      const sec = secOf(k); if (!obj || !sec || !sec.fields) return obj;
      const out = {}; for (const f of sec.fields) if (f.on && !f.custom && obj[f.k] !== undefined) out[f.k] = obj[f.k];
      return out;
    };
    r.product = keep(r.product, "product"); r.customer = keep(r.customer, "customer"); r.order = keep(r.order, "order");
    const labelOf = (k, fk) => ((FIELDS[k] || []).find(x => x[0] === fk) || [])[1] || fk;
    r.layout = settings.view.filter(s => s.on).map(s => s.custom ? { k: s.k, custom: true, label: s.label, text: s.text, bold: !!s.bold }
      : { k: s.k, bold: !!s.bold, fields: (s.fields || []).filter(f => f.on && (f.custom ? f.text : true)).map(f => f.custom ? { custom: true, label: f.label, text: f.text, bold: !!f.bold } : { k: f.k, label: labelOf(s.k, f.k), bold: !!f.bold }) });
    return r;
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
  // v298: what the scanner returns may be the payload (o_… / p_…) or the whole signed link printed in the QR (…/q/<payload>/<signature>)
  const normPayload = v => { const t = String(v || "").trim(); const m = /\/q\/([A-Za-z0-9_-]+)\/[A-Za-z0-9]+(?:[?#].*)?$/.exec(t); return m ? m[1] : t; };
  const pieceOf = c => { // the real product a label belongs to (needed to mark it Sold)
    const m = /^o_([A-Za-z0-9-]+?)(?:_([A-Za-z0-9-]+))?$/.exec(c) || /^p_([A-Za-z0-9-]+)$/.exec(c); if (!m) return null;
    const code = c[0] === "p" ? m[1] : m[2]; if (!code) return null;
    return products().find(x => safe(x.code).toLowerCase() === code.toLowerCase()) || null;
  };
  // admin (inside the app): GET /api/qr/scan?c=<payload or link>
  app.get("/api/qr/scan", requireAccess, (req, res) => {
    // v325: scanning a label (read-only) is open to EVERY admin; 💰 Mark as SOLD, the label list and the customer list stay main-admin only
    const c = normPayload(req.query.c), r = scanData(c), main = isMain(req.actor);
    if (r.ok) { const p = pieceOf(c); r.payload = c; r.canSell = main; const asg = p && /CUS|ORD/i.test(String(p.orderType || "")) && p.orderRef ? String(p.orderRef) : ""; r.sale = main && p ? { status: p.status, code: productId(p), assigned: asg, readymade: c[0] === "p" } : { status: "none", code: p ? productId(p) : "", assigned: asg }; } // v298: the Scan page offers 💰 Mark as SOLD (main admin only)
    res.json(r);
  });
  // v299: customers to choose from when a READYMADE product is sold from the Scan page
  app.get("/api/qr/customers", requireAccess, (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin." });
    const q = String(req.query.q || "").toLowerCase().trim();
    const list = callers().filter(c => !q || [c.id, c.name, c.phone, c.username].some(x => String(x || "").toLowerCase().includes(q))).slice(0, 25).map(c => ({ id: String(c.id), name: clip(c.name, 60), phone: clip(c.phone, 30), username: clip(c.username, 40) }));
    res.set("Cache-Control", "no-store").json({ ok: true, customers: list });
  });
  // v298/v299: Scan → 💰 Mark as SOLD (main admin only). In Stock → Sold Out, same as the Sold Out button in the stock group.
  //   A READYMADE label (p_…) also asks for the details: customer · price · advance · remaining balance · delivery (Self Pick Up / By Ambar Express / Economy) · fee.
  app.post("/api/qr/sold", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin can mark a product as sold." });
    const body = req.body || {}, c = normPayload(body.c), p = pieceOf(c);
    if (!p) return res.status(404).json({ ok: false, error: "This label has no Product ID yet, so it cannot be marked as sold." });
    if (!ctx.reports || typeof ctx.reports.wsSoldOut !== "function") return res.status(500).json({ ok: false, error: "Reports is not ready." });
    if (p.status === "workflow") return res.json({ ok: false, error: "🛠 " + productId(p) + " is still in the workshop. It can be sold after it is finished (In Stock)." });
    const by = clip(req.actor.name, 60) || "Main admin", readymade = c[0] === "p";
    let cust = null;
    if (readymade) { cust = customerOf(body.customerId); if (!cust) return res.json({ ok: false, error: "First choose the customer this product is sold to." }); }
    const r = ctx.reports.wsSoldOut(p.id, by, cust ? clip(cust.name, 60) + " (ID " + clip(cust.id, 20) + ")" : undefined);
    if (!r.ok) return res.json({ ok: false, error: r.error });
    if (readymade && !r.already) {
      const n = v => Math.max(0, Math.round((Number(String(v == null ? "" : v).replace(/[,\s]/g, "")) || 0) * 100) / 100), d = body.delivery || {}, pay = body.pay || {};
      const total = n(pay.total), advance = n(pay.advance), fee = n(pay.fee), balance = pay.balance === "" || pay.balance == null ? Math.max(0, total - advance) : n(pay.balance);
      const ambar = /ambar/i.test(String(d.type || ""));
      try { if (typeof ctx.setSoldDelivery === "function") ctx.setSoldDelivery(p.id, { type: ambar ? "By Ambar Delivery" : "Self Pick Up", service: /^express$/i.test(String(d.service || "")) ? "Express" : "Economy", pay: { total, advance, balance, fee: ambar ? fee : 0 } }, by); } catch (e) { console.warn("QR sold: delivery not saved:", e.message); }
      if (typeof ctx.onSold === "function") Promise.resolve().then(() => ctx.onSold(cust.id, productId(p), by)).catch(() => {});
    }
    res.json({ ok: true, already: !!r.already, code: productId(p), status: "sold", customer: cust ? clip(cust.name, 60) : "" });
  });
  // v328: Scan → 🆕 Order this product (main admin only). A readymade product — In stock OR still in the workshop (not finished) — is assigned to a customer as an ORDER product.
  app.post("/api/qr/assign", requireAccess, async (req, res) => {
    if (!isMain(req.actor)) return res.status(403).json({ ok: false, error: "🔒 Only the main admin can order a product for a customer." });
    const body = req.body || {}, c = normPayload(body.c), p = pieceOf(c);
    if (!p) return res.status(404).json({ ok: false, error: "This label has no Product ID yet." });
    if (!ctx.reports || typeof ctx.reports.wsAssignOrder !== "function" || typeof ctx.assignProduct !== "function") return res.status(500).json({ ok: false, error: "Orders are not ready." });
    if (p.status === "sold") return res.json({ ok: false, error: productId(p) + " is already sold." });
    if (/CUS|ORD/i.test(String(p.orderType || "")) && p.orderRef) return res.json({ ok: false, error: productId(p) + " is already assigned to order " + p.orderRef + "." });
    const cust = customerOf(body.customerId); if (!cust) return res.json({ ok: false, error: "First choose the customer this product is ordered for." });
    const by = clip(req.actor.name, 60) || "Main admin", pay = body.pay || {}, d = body.delivery || {};
    try {
      const o = await ctx.assignProduct(p, cust, { total: pay.total, advance: pay.advance, fee: pay.fee, type: d.type, service: d.service }, by);
      const r = ctx.reports.wsAssignOrder(p.id, o.orderId, by, clip(cust.name, 60) + " (ID " + clip(cust.id, 20) + ")");
      if (!r.ok) return res.json({ ok: false, error: r.error });
      res.json({ ok: true, code: productId(p), orderId: o.orderId, status: p.status, customer: clip(cust.name, 60) });
    } catch (e) { res.status(500).json({ ok: false, error: "Could not save the order: " + clip(e.message, 160) }); }
  });
  // public web (any browser, no Telegram): only a link carrying the right signature opens
  app.get("/api/qr/public", (req, res) => {
    const c = String(req.query.c || "").trim();
    res.set("Cache-Control", "no-store");
    if (!signedOk(c, req.query.s)) return res.status(403).json({ ok: false, error: "This QR link is not valid." });
    res.json(scanData(c));
  });
  app.get("/q/:payload/:sig", (req, res) => res.set("Cache-Control", "no-store").sendFile(require("path").join(__dirname, "public", "qrview.html")));
  return { linkMode: () => cachedBase && cachedBase.kind, wipeProductLabels, wipeAllLabels, labelsSnapshot };
}
module.exports = { register };
