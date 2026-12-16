// v236: Products page ↩ Back (Finishing → Workshop · Stock → Finishing · Sold → Stock), linked with the Telegram groups.
// v234: Products page has a FINISHING section (Workshop → Finishing → Stock). Moving a product on the page works like the Telegram buttons: Workshop → Finishing posts it in the Finishing group (with its ✅ Finished button) and the old workshop button closes; Finishing → Stock closes the finishing button.
// v233: (1) the Telegram buttons (✅ Finished product / ✅ Finished) work at ANY time — after 100 or 1000 days: unfinished posts are never deleted and a post that was lost is rebuilt from its Telegram text · (2) an order can be sent to the workshop even if the customer has NOT confirmed it yet (only a Rejected order is blocked).
// v226: the two-step flow is back — workshop "Finished product" → the pieces go to the FINISHING group (stage "In finishing"); finishing "Finished" → Stock. The finishing group must be chosen.
// v188: Standard / Custom are a CATALOG (saved models). Ordering one (quantity + measurement) creates the products in Reports → Workflow and posts each to the WORKSHOP group with a "Finished product" button; pressing it posts the product to the FINISHING group with a "Finished" button; pressing that puts the product In Stock. Buttons need the AMBAR bot (admin in both groups).
// v187: Workshop sends ONLY to the workshop group (the Sold Out group is no longer part of this page) · Standard / Custom products carry full info (material, color, handle, shoe capacity …) and start in Workflow = "Workshop products" · Sent tab lists the sent products · new Products page (Home → beside Stock view): Workshop · Stock · Sold, list / large, advance + restock.
// v178: NON-STOCK orders are sent to the workshop only AFTER the customer confirmed · Workshop → Readymade lists/sends only the Standard saved + Custom products (not the stock) · a product that IS in stock goes, linked with the customer's info, to the SOLD OUT group (+ topic) the admin selected and is marked Sold Out.
// v177: Order products shows only the NEWEST unsent orders (sent ones move to the Sent tab) · Readymade has two types: Standard products and Custom products · no customer picker in Readymade.
// ── WORKSHOP v176 — rebuilt from scratch (module + page: /workshop.html) ─────────────────────────────
// One job only: send products to the workshop Telegram group.
//   • ORDER products  — a customer's order (photo + measurement + details + the CUSTOMER'S info)
//   • READYMADE products — in-stock / new ready-made products (photo + details + optional customer info)
// Each admin picks ONE workshop group (and topic) in the page. Posts are sent from the admin's own connected Telegram
// account; if that is not connected the AMBAR bot posts instead (the bot must be in the group).
// New readymade products are saved straight into Reports → Stock (so Stock view on Home shows them).
// The old production / material / driver / confirmation / monthly-report parts of the Workshop were removed.
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const express = require("express");

const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const uid = () => crypto.randomBytes(6).toString("hex");
const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const wait = ms => new Promise(r => setTimeout(r, ms));

function register(app, ctx) {
  const { requireAccess, supabase, baseDir, helpers } = ctx;
  const hasPerm = typeof ctx.hasPerm === "function" ? ctx.hasPerm : (actor, key) => actor?.role === "owner" || actor?.role === "open" || (actor?.perms || []).includes(key);
  const DATA_FILE = path.join(baseDir, "workshop2-data.json");
  const R = () => ctx.reports || {};
  // v191: per-admin action rights chosen by the main admin (Manage Admins → Section access). Owner = everything; no choice saved = allowed.
  const canDo = (actor, part, act) => typeof ctx.canDo === "function" ? ctx.canDo(actor, part, act) : true;
  const NO_RIGHT = "🔒 The main admin has not allowed you to do this. Ask them to turn it on in Manage Admins → Section access.";
  let db = { admins: {}, sent: [], psent: {}, catalog: [], jobs: {}, batches: {}, porder: [], savedAt: "" };

  // ── storage (file + Supabase) ───────────────────────────────────────────────────────────────
  let chain = Promise.resolve();
  const persist = () => (chain = chain.then(async () => {
    db.savedAt = new Date().toISOString();
    try { fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true }); fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "workshop2_data", value: db, updated_at: new Date().toISOString() }); } catch {} }
  }).catch(() => {}));
  async function load() {
    let d = null;
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "workshop2_data").maybeSingle(); if (data?.value && typeof data.value === "object") d = data.value; } catch {} }
    if (!d) { try { d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch {} }
    if (d && typeof d === "object") db = { admins: {}, sent: [], psent: {}, catalog: [], jobs: {}, batches: {}, savedAt: "", ...d };
    if (!db.admins || typeof db.admins !== "object" || Array.isArray(db.admins)) db.admins = {};
    if (!Array.isArray(db.sent)) db.sent = [];
    if (!Array.isArray(db.catalog)) db.catalog = [];
    if (!Array.isArray(db.porder)) db.porder = [];
    if (!db.jobs || typeof db.jobs !== "object" || Array.isArray(db.jobs)) db.jobs = {};
    if (!db.psent || typeof db.psent !== "object" || Array.isArray(db.psent)) db.psent = {};
    if (!db.batches || typeof db.batches !== "object" || Array.isArray(db.batches)) db.batches = {};
    if (!d) await importOldGroups(); // first start of v176: keep every admin's workshop group from the old Workshop
  }
  async function importOldGroups() {
    let old = null;
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "workshop_data").maybeSingle(); if (data?.value && typeof data.value === "object") old = data.value; } catch {} }
    if (!old) { try { old = JSON.parse(fs.readFileSync(path.join(baseDir, "workshop-data.json"), "utf8")); } catch {} }
    let n = 0;
    for (const [k, a] of Object.entries(old?.admins || {})) { const g = cleanGroup(a?.workshop); if (g) { db.admins[k] = { group: g, updatedAt: stamp() }; n++; } }
    if (n) await persist();
  }

  // ── helpers ─────────────────────────────────────────────────────────────────────────────────
  const keyOf = actor => String(actor?.telegramId || "") || "open";
  const isOwnerA = a => a?.role === "owner" || a?.role === "open";
  const mineOnly = (actor, o) => !!o; // v193j: every admin works with ALL admins' orders (requireAccess already limits this to admins)
  const nowEth = () => { const g = new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }); return { d: helpers.ethDate(g.slice(0, 10)), t: g.slice(11, 16) }; };
  const stamp = () => { const n = nowEth(); return n.d + " " + n.t; };
  function accountOf(actor) {
    let acc = typeof ctx.accountFor === "function" ? ctx.accountFor(actor) : null;
    if (!acc && actor?.role === "open" && ctx.admins) acc = [...ctx.admins.values()].find(a => a.ready) || null;
    return acc;
  }
  // v198: the group the MAIN admin assigned is used for all admins (an admin's own choice only counts while the main admin has none).
  const sharedGroup = kind => { for (const k of [...(ctx.ownerIds || []).map(String), "open"]) { const g = (db.admins[k] || {})[kind]; if (g) return g; } return null; };
  const groupOf = actor => sharedGroup("group") || (db.admins[keyOf(actor)] || {}).group || null; // v201: the main admin's group is used for ALL admins
  // v185: the Sent tab starts from the moment the admin last pressed "Start from now" (first start of this version = now)
  const sentFromOf = actor => { const k = keyOf(actor), a = db.admins[k] || {}; if (a.sentFrom === undefined) { db.admins[k] = { ...a, sentFrom: Date.now() }; persist(); return db.admins[k].sentFrom; } return Number(a.sentFrom) || 0; };
  const finGroupOf = actor => sharedGroup("finGroup") || (db.admins[keyOf(actor)] || {}).finGroup || null;
  const soldGroupOf = actor => sharedGroup("soldGroup") || (db.admins[keyOf(actor)] || {}).soldGroup || null;
  const fmtSize = v => clip(v, 80).replace(/(\d(?:\.\d+)?\s*(?:cm|mm|m)?)\s*[×✕xX*]\s*(?=\d)/gi, "$1*").replace(/\s*\*\s*/g, "*");
  // v189: product types are CHOSEN (not typed) and the info fields are PREPARED lists (the admin can still pick "Other" and type). Values saved before are added to the lists automatically.
  const PTYPES = ["Shoe Shelf", "Console Table", "Chest Drawer", "Center Table", "TV Stand", "Dining Table", "Coffee Table", "Wardrobe", "Bed", "Sofa", "Cabinet", "Mirror", "Gadgets", "Other"]; // v308: Gadgets added
  // v294: the extra detail each product type needs (stored in the product's "capacity" field): [emoji, label, placeholder, quick choices]
  const TYPE_SPECS = {
    "Shoe Shelf": ["👟", "Capacity", "36 pairs", ["12 pairs", "16 pairs", "20 pairs", "24 pairs", "30 pairs", "36 pairs", "48 pairs", "60 pairs"]],
    "Dining Table": ["🪑", "Seats", "6 seats", ["4 seats", "6 seats", "8 seats", "10 seats", "12 seats"]],
    "Coffee Table": ["☕", "Top", "Glass top", ["Glass top", "Wood top", "Marble top", "Round top"]],
    "Center Table": ["🪵", "Top", "Glass top", ["Glass top", "Wood top", "Marble top", "Round top"]],
    "Console Table": ["🪵", "Top", "Wood top", ["Wood top", "Glass top", "Marble top"]],
    "Chest Drawer": ["🗄", "Drawers", "5 drawers", ["3 drawers", "4 drawers", "5 drawers", "6 drawers", "7 drawers"]],
    "TV Stand": ["📺", "TV size", "up to 65 inch", ["up to 43 inch", "up to 55 inch", "up to 65 inch", "up to 75 inch"]],
    "Wardrobe": ["🚪", "Doors", "3 doors", ["2 doors", "3 doors", "4 doors", "5 doors", "6 doors"]],
    "Bed": ["🛏", "Mattress", "160*200 cm", ["90*190 cm", "120*200 cm", "140*200 cm", "160*200 cm", "180*200 cm"]],
    "Sofa": ["🛋", "Seats", "3 seater", ["1 seater", "2 seater", "3 seater", "4 seater", "5 seater", "L-shape"]],
    "Cabinet": ["🚪", "Doors", "2 doors", ["1 door", "2 doors", "3 doors", "4 doors"]],
    "Mirror": ["🪞", "Frame", "Gold frame", ["Gold frame", "Black frame", "Wood frame", "Frameless"]],
    "Gadgets": ["🔌", "Detail", "e.g. wireless charger · LED light", []]
  };
  // v295: fixes common spelling mistakes in the product details of the workshop message (handel → handle …); the free-text Note is never changed
  const SPELL = { handel: "handle", handl: "handle", hanlde: "handle", handels: "handles", steal: "steel", stell: "steel", stele: "steel", whit: "white", wite: "white", whight: "white", blak: "black", balck: "black", bleck: "black", brawn: "brown", browm: "brown", gren: "green", grean: "green", gery: "grey", oack: "oak", wallnut: "walnut", walnat: "walnut", glas: "glass", marbel: "marble", marbl: "marble", golde: "gold", gole: "gold", wardrop: "wardrobe", wardrob: "wardrobe", dinning: "dining", cabnet: "cabinet", cabinate: "cabinet", drower: "drawer", drawr: "drawer", drowers: "drawers", drawars: "drawers", mirorr: "mirror", miror: "mirror", woden: "wooden", metel: "metal", lether: "leather", creem: "cream", biege: "beige", begie: "beige", silvar: "silver", bronz: "bronze", copar: "copper", natrual: "natural", tabel: "table", tabl: "table", dors: "doors", seter: "seater", kolor: "color", mateial: "material", materail: "material" };
  const fixSpell = t => String(t == null ? "" : t).replace(/[A-Za-z]+/g, w => { const f = SPELL[w.toLowerCase()]; if (!f) return w; return w === w.toUpperCase() && w.length > 1 ? f.toUpperCase() : w[0] === w[0].toUpperCase() ? f[0].toUpperCase() + f.slice(1) : f; });
  const specLab = ptype => { const sp = TYPE_SPECS[ptype]; return sp ? sp[0] + " <b>" + sp[1] + ":</b>" : "📌 <b>Detail:</b>"; };
  const specLine = (ptype, v) => { const sp = TYPE_SPECS[ptype]; return sp ? sp[0] + " " + sp[1] + ": " + v : "📌 Detail: " + v; };
  const PRESET = {
    material: ["MDF", "Plywood", "Solid wood", "Laminate", "Melamine", "Veneer", "Glass", "Metal"],
    color: ["White", "Black", "Walnut", "Oak", "Grey", "Beige", "Brown", "Wenge", "Gold", "Natural wood"],
    handle: ["No handle (push to open)", "Gold bar handle", "Black bar handle", "Silver bar handle", "Knob handle", "Edge / groove pull"],
    capacity: ["12 pairs", "16 pairs", "20 pairs", "24 pairs", "30 pairs", "36 pairs", "48 pairs", "60 pairs"]
  };
  const SIZE_HINT = { "Shoe Shelf": "120*35*120", "Console Table": "100*35*80", "Chest Drawer": "80*40*110", "Center Table": "90*60*45", "TV Stand": "160*40*50", "Dining Table": "160*90*75", "Coffee Table": "100*60*45", "Wardrobe": "200*60*220", "Bed": "200*160*100", "Sofa": "220*90*85", "Gadgets": "20*10*5", "Cabinet": "100*40*180", "Mirror": "60*4*160" };
  const presetsView = () => {
    const learned = f => { const seen = new Set(PRESET[f].map(x => x.toLowerCase())), out = []; const add = v => { v = clip(v, 60); if (v && !seen.has(v.toLowerCase())) { seen.add(v.toLowerCase()); out.push(v); } }; db.catalog.forEach(c => add(c[f])); allProducts().forEach(p => add(p[f])); return out.slice(0, 40); };
    return { material: [...PRESET.material, ...learned("material")], color: [...PRESET.color, ...learned("color")], handle: [...PRESET.handle, ...learned("handle")], capacity: [...PRESET.capacity, ...learned("capacity")], sizeHint: SIZE_HINT };
  };
  const peekIds = (n, ptype) => { try { return typeof R().peekSeqCodes === "function" ? R().peekSeqCodes(Math.max(1, Math.min(n, 2000)), ptype) : []; } catch { return []; } };
  const sizeOfOrder = o => [o.length, o.width, o.height].map(x => clip(x, 20)).filter(Boolean).join("*");
  const customers = () => (typeof ctx.getCustomerRecords === "function" ? ctx.getCustomerRecords() : []) || [];
  const customerById = id => customers().find(c => String(c.id) === String(id)) || null;
  const customerOfOrder = o => customerById(o.customerId || (typeof ctx.customerIdFor === "function" ? ctx.customerIdFor(o) : "")) || null;
  const findOrder = id => (ctx.getOrders() || []).find(o => String(o.id) === String(id));
  // v194: when a product is marked Sold Out the admin may choose how the customer gets it → "By Ambar Delivery" products appear in Home → Driver
  const applyDelivery = (ids, delivery, by) => { if (!delivery || typeof ctx.setSoldDelivery !== "function") return; for (const id of ids) { try { ctx.setSoldDelivery(id, { ...delivery, pay: delivery.pay && delivery.pay[id] }, by); } catch (e) { console.warn("Workshop: delivery choice not saved:", e.message); } } };
  const log = (actor, kind, title, ref, customer, ok, error) => { db.sent.push({ id: uid(), at: stamp(), ts: Date.now(), by: clip(actor?.name || "Admin", 60), key: keyOf(actor), kind, title: clip(title, 100), ref: clip(ref, 80), customer: clip(customer, 80), ok: !!ok, error: clip(error, 200) }); if (db.sent.length > 400) db.sent.splice(0, db.sent.length - 400); persist(); };

  // ── Telegram groups: @username · group id (-100…) · t.me link, + optional forum TOPIC ───────
  function parseTgLink(x) {
    let t = String(x || "").trim(); if (!t) return null;
    t = t.replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, "");
    const parts = t.split(/[/?#]/).filter(Boolean); if (!parts.length) return null;
    if (parts[0] === "c" && /^\d+$/.test(parts[1] || "")) return { chat: "-100" + parts[1], nums: parts.slice(2).filter(p => /^\d+$/.test(p)).map(Number) };
    const u = parts[0].replace(/^@+/, "");
    if (/^-100\d{5,15}$/.test(u)) return { chat: u, nums: parts.slice(1).filter(p => /^\d+$/.test(p)).map(Number) };
    if (/^-\d{5,20}$/.test(u)) return { chat: u, nums: [] };
    if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(u)) return { chat: u, nums: parts.slice(1).filter(p => /^\d+$/.test(p)).map(Number) };
    return null;
  }
  function cleanGroup(x) {
    if (!x || typeof x !== "object") return null;
    const pl = parseTgLink(x.chat); if (!pl) return null;
    return { chat: pl.chat, title: clip(x.title, 80), topic: Number.isInteger(Number(x.topic)) && Number(x.topic) > 1 ? Number(x.topic) : 0, topicTitle: clip(x.topicTitle, 80) };
  }
  const groupName = g => g ? (g.title || (/^-/.test(g.chat) ? "Group " + g.chat : "@" + g.chat)) + (g.topic ? " › " + (g.topicTitle || "topic " + g.topic) : "") : "";
  const chatKey = g => /^-?\d+$/.test(String(g.chat)) ? String(g.chat) : "@" + String(g.chat).replace(/^@/, "");
  async function resolveTarget(acc, g) {
    const key = /^-?\d+$/.test(g.chat) ? BigInt(g.chat) : "@" + g.chat;
    try { return await acc.client.getEntity(key); }
    catch (e) { if (typeof key === "bigint") { await acc.client.getDialogs({ limit: 500 }); return await acc.client.getEntity(key); } throw e; }
  }
  const tgFriendly = e => {
    const m = String(e?.errorMessage || e?.message || e || "");
    if (/FLOOD_WAIT|PEER_FLOOD|Too Many Requests/i.test(m)) return "Telegram asked to slow down. Try again in a few minutes.";
    if (/USERNAME_NOT_OCCUPIED|USERNAME_INVALID/i.test(m)) return "No Telegram group with this username exists. Check the spelling.";
    if (/CHAT_WRITE_FORBIDDEN|CHAT_ADMIN_REQUIRED|USER_BANNED_IN_CHANNEL|CHANNEL_PRIVATE|CHAT_SEND_PHOTOS_FORBIDDEN|CHAT_SEND_MEDIA_FORBIDDEN/i.test(m)) return "Your Telegram account is not allowed to write in that group.";
    if (/PEER_ID_INVALID|Cannot find any entity|not found/i.test(m)) return "Your Telegram account cannot see that group. Join the group with your own account, or pick it from the list.";
    if (/AUTH_KEY|SESSION_REVOKED|USER_DEACTIVATED/i.test(m)) return "Your Telegram connection expired. Connect your Telegram account again.";
    return clip(m, 160) || "Could not reach Telegram.";
  };
  const botFriendly = e => {
    const m = String(e?.message || e || "");
    if (/BOT_TOKEN is not configured/i.test(m)) return "The AMBAR bot is not set up on the server (BOT_TOKEN).";
    if (/chat not found/i.test(m)) return "The AMBAR bot cannot see this group. Add the bot to the group (as admin).";
    if (/not enough rights|have no rights|CHAT_WRITE_FORBIDDEN|need administrator|bot was kicked|bot is not a member|forbidden/i.test(m)) return "The AMBAR bot is not allowed to post here. Add the bot to the group and make it an admin.";
    if (/message thread not found|TOPIC_CLOSED|TOPIC_DELETED/i.test(m)) return "That topic does not exist (or is closed). Choose the topic again.";
    if (/Too Many Requests|retry after/i.test(m)) return "Telegram asked to slow down. Try again in a minute.";
    return clip(m, 160) || "The bot could not post.";
  };
  const tg = (method, body) => ctx.tgApi.call(method, body);

  // ── posting: the admin's own account first, the AMBAR bot as the fallback ────────────────────
  async function botPost(g, buf, caption, markup) { // caption = Telegram HTML; markup = inline keyboard (only the bot can send buttons)
    const topic = g.topic > 1 ? g.topic : 0;
    if (buf) {
      const build = () => { const fd = new FormData(); fd.append("chat_id", chatKey(g)); if (topic) fd.append("message_thread_id", String(topic)); fd.append("caption", caption); fd.append("parse_mode", "HTML"); if (markup) fd.append("reply_markup", JSON.stringify(markup)); fd.append("photo", new Blob([buf], { type: "image/jpeg" }), "product.jpg"); return fd; };
      try { return await ctx.tgApi.sendForm("sendPhoto", build); }
      catch (e) { if (!/IMAGE_PROCESS_FAILED|PHOTO_INVALID|wrong file|image/i.test(String(e.message))) throw e; }
    }
    return await tg("sendMessage", { chat_id: chatKey(g), ...(topic ? { message_thread_id: topic } : {}), text: caption.slice(0, 4000), parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}) });
  }
  async function userPost(acc, g, buf, caption) {
    const entity = await resolveTarget(acc, g);
    const replyTo = g.topic > 1 ? Number(g.topic) : undefined;
    if (buf) { // a real image extension makes Telegram show it as a PHOTO (not a file)
      const ext = buf.slice(0, 4).toString("hex") === "89504e47" ? ".png" : buf.slice(0, 4).toString("hex") === "52494646" ? ".webp" : ".jpg";
      const tmp = path.join(os.tmpdir(), "ambar-ws-" + uid() + ext);
      fs.writeFileSync(tmp, buf);
      try { return await acc.client.sendFile(entity, { file: tmp, caption, parseMode: "html", forceDocument: false, ...(replyTo ? { replyTo } : {}) }); }
      finally { fs.unlink(tmp, () => {}); }
    }
    return await acc.client.sendMessage(entity, { message: caption, parseMode: "html", ...(replyTo ? { replyTo } : {}) });
  }
  async function post(actor, g, buf, caption) { // → throws a readable Error
    const acc = accountOf(actor); let userErr = null;
    if (acc?.ready) { try { await userPost(acc, g, buf, caption); return "your Telegram account"; } catch (e) { userErr = e; } }
    try { await botPost(g, buf, caption); return "the AMBAR bot"; }
    catch (e) { throw new Error(userErr ? tgFriendly(userErr) + " (bot: " + botFriendly(e) + ")" : botFriendly(e) + (acc?.ready ? "" : " — or connect your own Telegram account.")); }
  }
  const capLines = (lines, max) => { let out = ""; for (const l of lines) { if (l == null || l === false) continue; const add = (out ? "\n" : "") + l; if (out.length + add.length > max) break; out += add; } return out; };

  // ── captions ────────────────────────────────────────────────────────────────────────────────
  const custLines = (c, fallback) => {
    const name = clip(c?.name || fallback?.name, 80), id = clip(c?.id, 20), phone = [c?.phone, c?.additionalPhone].map(x => clip(x, 30)).filter(Boolean).join(" / ") || clip(fallback?.phone, 40), loc = clip(c?.location || fallback?.location, 200);
    if (!name && !phone && !loc) return [];
    return ["", "<b>CUSTOMER</b>", ...[name ? "👤 " + esc(name) + (id ? " (ID " + esc(id) + ")" : "") : "", phone ? "📞 " + esc(phone) : "", loc ? "📍 " + esc(loc) : ""].filter(Boolean)];
  };
  const detail = (icon, label, v) => { v = clip(v, 120); return v ? `${icon} ${label}: ${esc(v)}` : ""; };
  function orderCaption(o, cust, note) {
    const code = [o.productId, o.productCode, o.modelCode].map(x => clip(x, 30)).find(Boolean) || "";
    const L = ["<b>AMBAR FURNITURE</b>", "🛠 <b>ORDER PRODUCT</b>", "", "<b>" + esc(clip(o.product || "Furniture order", 100)) + "</b>" + (code ? " · " + esc(code) : ""), "Order ID: " + esc(clip(o.orderId || o.id, 40)), "Measurement: " + esc(fmtSize(sizeOfOrder(o)) || "—"),
      ...custLines(cust, { name: o.customerName, phone: o.phone || o.telegramPhone, location: o.location }), ""];
    const d = [detail("🧱", "Material", o.material), detail("🎨", "Color", o.color), detail("✨", "Style", o.style), detail("🖌", "Design", o.design), detail("🔧", "Handle", o.handle), detail("🚪", "Door", o.door), detail("🗂", "Partition", o.partition), detail("🧰", "Drawer", o.drawer), detail("➕", "Extra", o.additionalFeatures), detail("📅", "Completion date", o.completionDate), detail("🚚", "Delivery date", o.deliveryDate)].filter(Boolean);
    const tail = clip(note, 300) ? ["", "📝 " + esc(clip(note, 300))] : [];
    return capLines([...L, ...(d.length ? ["ADDITIONAL TEXTS:", ...d] : []), ...tail], 1000);
  }
  function readymadeCaption(p, cust, note) {
    const L = ["<b>AMBAR FURNITURE</b>", p.custom ? "🎨 <b>CUSTOM PRODUCT</b>" : "📦 <b>READYMADE PRODUCT</b> · STANDARD", "", "<b>" + esc((p.code || "—") + (p.model ? "-" + p.model : "")) + "</b>", p.ptype ? "Type: " + esc(clip(p.ptype, 40)) : "", "Measurement: " + esc(fmtSize(p.desc) || "—"), p.material ? "🧱 Material: " + esc(clip(p.material, 60)) : "", p.color ? "🎨 Color: " + esc(clip(p.color, 40)) : "", p.handle ? "🔧 Handle: " + esc(clip(p.handle, 60)) : "", p.capacity ? esc(specLine(p.ptype, clip(p.capacity, 40))) : "", p.note ? "📝 " + esc(clip(p.note, 200)) : "", ...custLines(cust, null)];
    const nn = v => Math.max(0, Number(v) || 0), pl = pay && typeof pay === "object" ? [nn(pay.total) > 0 ? "🏷 Product balance: " + nn(pay.total) + " Birr" : false, nn(pay.advance) > 0 ? "💵 Advance: " + nn(pay.advance) + " Birr" : false, pay.balance !== undefined && pay.balance !== "" ? "💰 Remaining balance: " + nn(pay.balance) + " Birr" : false, nn(pay.fee) > 0 ? "🚚 Delivery fee: " + nn(pay.fee) + " Birr" : false].filter(Boolean) : [];
    if (pl.length) L.push("", ...pl); // v220
    const tail = clip(note, 300) ? ["", "📝 " + esc(clip(note, 300))] : [];
    return capLines([...L, ...tail], 1000);
  }

  // v188: workshop post (with the "Finished product" button) and finishing post (with the "Finished" button)
  function jobCaption(p, stage, n, total, by) {
    const L = ["<b>AMBAR FURNITURE</b>", stage === "finishing" ? "🎨 <b>FINISHING</b> · " + (p.custom ? "CUSTOM" : "STANDARD") : "🛠 <b>WORKSHOP</b> · " + (p.custom ? "CUSTOM" : "STANDARD"), "", "<b>" + esc((p.code || "—") + (p.model ? "-" + p.model : "")) + "</b>" + (total > 1 ? " · " + n + "/" + total : ""), p.ptype ? "Type: " + esc(clip(p.ptype, 40)) : false, "Measurement: " + esc(fmtSize(p.desc) || "—"), p.material ? "🧱 Material: " + esc(clip(p.material, 60)) : false, p.color ? "🎨 Color: " + esc(clip(p.color, 40)) : false, p.handle ? "🔧 Handle: " + esc(clip(p.handle, 60)) : false, p.capacity ? esc(specLine(p.ptype, clip(p.capacity, 40))) : false, p.note ? "📝 " + esc(clip(p.note, 300)) : false, "", by ? "Sent by " + esc(clip(by, 60)) : false];
    return capLines(L, 1000);
  }
  const jobButton = (stage, id) => ({ inline_keyboard: [[stage === "finishing" ? { text: "✅ Finished", callback_data: "ws:d:" + id } : { text: "✅ Finished product", callback_data: "ws:f:" + id }]] });
  function soldCaption(p, cust, note, by, pay) {
    const L = ["<b>AMBAR FURNITURE</b>", "🔴 <b>SOLD OUT</b> · from stock", "", "<b>" + esc((p.code || "—") + (p.model ? "-" + p.model : "")) + "</b>", p.ptype ? "Type: " + esc(clip(p.ptype, 40)) : false, "Measurement: " + esc(fmtSize(p.desc) || "—"), p.color ? "🎨 Color: " + esc(clip(p.color, 40)) : false, p.handle ? "🔧 Handle: " + esc(clip(p.handle, 60)) : false, p.capacity ? esc(specLine(p.ptype, clip(p.capacity, 40))) : false, p.note ? "📝 " + esc(clip(p.note, 200)) : false, ...custLines(cust, null)];
    const tail = clip(note, 300) ? ["", "📝 " + esc(clip(note, 300))] : [];
    return capLines([...L, ...tail, "", "Sold by " + esc(clip(by, 60))], 1000);
  }
  // ── pictures ────────────────────────────────────────────────────────────────────────────────
  async function orderPhotoBuf(o) {
    const u = String(o.photo || ""); if (!u) return null;
    try {
      if (/^https?:\/\//i.test(u)) { const r = await fetch(u); if (!r.ok) return null; return Buffer.from(await r.arrayBuffer()); }
      return fs.readFileSync(path.join(ctx.uploadDir || path.join(__dirname, "public", "uploads"), path.basename(u.split("?")[0])));
    } catch { return null; }
  }
  const productPhotoBuf = async p => { try { return p.photo && typeof R().wsPhotoBuf === "function" ? await R().wsPhotoBuf(p.photo) : null; } catch { return null; } };
  function photoFromDataUrl(dataUrl) {
    if (!dataUrl) return null;
    const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
    if (!m) throw new Error("The photo could not be read. Choose it again.");
    const buf = Buffer.from(m[1], "base64");
    if (buf.length < 200) throw new Error("The photo is empty. Choose it again.");
    if (buf.length > 1.5 * 1024 * 1024) throw new Error("The photo is too big (max 1.5 MB after shrinking).");
    return buf;
  }

  // ── sending ─────────────────────────────────────────────────────────────────────────────────
  const noGroup = "First choose the workshop group (Workshop page → Workshop group).";
  const noSoldGroup = "First choose the Sold Out group (Workshop page → Sold Out group).";
  // v193: a customer order sent to the workshop becomes a REAL product: its own Product ID by type (SH1, TV1, CON1 …) + its model, in Products → Workshop.
  // It then follows the same steps as every other product: workshop "Finished product" → finishing group "Finished" → Stock.
  const orderModel = o => clip(o.productModel || o.materialModelType || o.model || o.modelCode || o.design || o.style || o.orderId || o.id, 40);
  async function sendOrder(o, actor, { note = "", again = false } = {}) {
    const g = groupOf(actor); if (!g) return { ok: false, error: noGroup };
    const fg = finGroupOf(actor) || null; // v226: the finishing group receives the pieces when the workshop presses "Finished product"
    if (o.status === "Rejected") return { ok: false, error: "The customer REJECTED this order." };
    if (o.workshopSent && !again) return { ok: false, code: "ALREADY", error: `This order was already sent to the workshop (${o.workshopSent.at || ""}).` };
    const cust = customerOfOrder(o), buf = await orderPhotoBuf(o), by = clip(actor?.name || "Admin", 60);
    const measure = fmtSize(sizeOfOrder(o)), model = orderModel(o), ptype = clip(o.product, 40) || "Other";
    let all = [], created = [];
    if (again && Array.isArray(o.productIds) && o.productIds.length) { // sending again: re-post the pieces that are still in the workshop, never a second ID
      all = allProducts().filter(p => o.productIds.includes(p.id) && p.status === "workflow");
      if (!all.length) return { ok: false, error: "This order's product already left the workshop (finished / in stock), so it is not sent again." };
    } else {
      try {
        const p = await R().wsAddProduct({ ptype, model, desc: measure, seqId: true, orderType: "ORDER", priority: "MEDIUM", handle: o.handle, note: clip(note, 300), photoBuf: buf, salesName: by, wsSaved: true, color: o.color, material: o.material, orderRef: clip(o.orderId || o.id, 60) }, by);
        created.push(p.id);
      } catch (e) { return { ok: false, error: "Could not create the product: " + e.message }; }
      all = allProducts().filter(p => created.includes(p.id));
    }
    const info = { model, ptype, desc: measure, material: o.material, color: o.color, handle: o.handle, capacity: "", note: clip(note, 300), custom: false, order: true, orderId: clip(o.orderId || o.id, 40), photo: all[0]?.photo || "" };
    const b = newBatch({ stage: "workshop", info, pieces: all.map(p => ({ id: p.id, code: p.code })), by, key: keyOf(actor), fin: fg });
    try { await postBatch(g, buf, b, actor); }
    catch (e) {
      const err = botFriendly(e); delete db.batches[b.id]; if (created.length) R().wsRemove(created); persist();
      log(actor, "order", o.product || "Order", o.orderId || o.id, cust?.name || o.customerName, false, err); return { ok: false, error: err };
    }
    for (const p of all) {
      db.jobs[p.id] = { cat: "", order: clip(o.orderId || o.id, 40), key: keyOf(actor), fin: fg, stage: "workshop", by, at: stamp(), batch: b.id };
      db.psent[p.id] = { at: stamp(), ts: Date.now(), by, key: keyOf(actor), count: ((db.psent[p.id] && db.psent[p.id].count) || 0) + 1 };
      try { R().wsSetStage(p.id, "workshop", by); R().wsMarkSent(p.id, by); } catch {}
    }
    persist();
    o.productIds = [...new Set([...(o.productIds || []), ...all.map(p => p.id)])]; o.productCodes = all.map(p => p.code); o.productId = all[0].code; o.modelCode = o.modelCode || model;
    o.workshopSent = { at: stamp(), ts: Date.now(), by, count: ((o.workshopSent && o.workshopSent.count) || 0) + 1, codes: all.map(p => p.code) };
    try { if (typeof ctx.saveOrder === "function") await ctx.saveOrder(o); } catch (e) { console.warn("Workshop: order mark not saved:", e.message); }
    log(actor, "order", o.product || "Order", o.orderId || o.id, cust?.name || o.customerName, true, all.map(p => p.code).join(", "));
    return { ok: true, codes: all.map(p => p.code), model };
  }
  // v275: when the admin records "Customer paid in full", the WORKSHOP group gets a short ORDER REMINDER (plain text, not the standard product post:
  // no new product, no buttons, no Workflow change). Nothing is sent to the customer.
  function reminderCaption(o, by) {
    const code = (Array.isArray(o.productCodes) && o.productCodes.length ? o.productCodes.join(", ") : "") || [o.productId, o.productCode, o.modelCode].map(x => clip(x, 30)).find(Boolean) || "";
    const L = ["<b>AMBAR FURNITURE</b>", "🔔 <b>ORDER REMINDER</b> · PAID IN FULL", "",
      "Order ID: <b>" + esc(clip(o.orderId || o.id, 40)) + "</b>", o.product ? "Product: " + esc(clip(o.product, 100)) + (code ? " · " + esc(code) : "") : false, "Measurement: " + esc(fmtSize(sizeOfOrder(o)) || "—"),
      detail("🧱", "Material", o.material) || false, detail("🎨", "Color", o.color) || false, detail("🔧", "Handle", o.handle) || false, detail("📅", "Completion date", o.completionDate) || false, detail("🚚", "Delivery date", o.deliveryDate) || false, "",
      "✅ The customer has paid in full. Please keep this order on schedule.", by ? "Recorded by " + esc(clip(by, 60)) : false];
    return capLines(L, 1000);
  }
  async function sendReminder(o, actor) {
    const g = groupOf(actor); if (!g) return { ok: false, error: noGroup };
    const by = clip(actor?.name || "Admin", 60);
    try { const via = await post(actor, g, null, reminderCaption(o, by)); return { ok: true, via }; }
    catch (e) { const err = clip(e.message, 200); return { ok: false, error: err }; }
  }
  async function sendProducts(list, actor, { customerId = "", note = "" } = {}) {
    const g = groupOf(actor); if (!g) return { ok: false, error: noGroup, sent: 0 };
    const cust = customerId ? customerById(customerId) : null; let sent = 0, err = "";
    for (const p of list) {
      if (sent || err) await wait(700);
      const buf = await productPhotoBuf(p);
      try { await post(actor, g, buf, readymadeCaption(p, cust, note)); sent++; const prev = db.psent[p.id] || {}; db.psent[p.id] = { at: stamp(), ts: Date.now(), by: clip(actor?.name || "Admin", 60), key: keyOf(actor), count: (prev.count || 0) + 1 }; log(actor, "readymade", (p.model || p.desc || "Product"), p.code, cust?.name || "", true, ""); try { if (typeof R().wsMarkSent === "function") R().wsMarkSent(p.id, actor?.name); if (typeof R().wsSetStage === "function") R().wsSetStage(p.id, "workshop", actor?.name); } catch {} }
      catch (e) { err = e.message; log(actor, "readymade", (p.model || p.desc || "Product"), p.code, cust?.name || "", false, e.message); }
    }
    return { ok: sent > 0, sent, error: err };
  }

  // a product that IS in stock: product info + customer info → the Sold Out group; the product is marked Sold Out (linked to the customer)
  const editing = new Set(); // v327: a post being edited cannot be edited twice at once
  const soldBusy = new Set(); // v222: a product being sent to the Sold Out group cannot be sent twice
  async function sendSold(list, actor, customerId, note, delivery) {
    const g = soldGroupOf(actor); if (!g) return { ok: false, error: noSoldGroup, sent: 0 };
    const cust = customerById(customerId); if (!cust) return { ok: false, error: "Customer not found.", sent: 0 };
    const by = clip(actor?.name || "Admin", 60), who = clip(cust.name, 60) + " (ID " + clip(cust.id, 20) + ")"; let sent = 0, err = ""; const sentNames = [];
    for (const p of list) {
      const st0 = typeof R().wsStatus === "function" ? R().wsStatus(p.id) : null;
      if (soldBusy.has(p.id) || (st0 && st0.status !== "stock")) continue; // already Sold Out / being sent → never send again
      soldBusy.add(p.id);
      if (sent || err) await wait(700);
      const buf = await productPhotoBuf(p);
      try { await post(actor, g, buf, soldCaption(p, cust, note, by, delivery && delivery.pay && delivery.pay[p.id])); }
      catch (e) { soldBusy.delete(p.id); err = e.message; log(actor, "sold", p.model || p.desc || "Product", p.code, cust.name, false, e.message); continue; }
      sent++; sentNames.push((p.code || "") + (p.model ? "-" + p.model : ""));
      const r = typeof R().wsSoldOut === "function" ? R().wsSoldOut(p.id, by, who) : { ok: false, error: "Reports is not ready." };
      if (r.ok) applyDelivery([p.id], delivery, by);
      log(actor, "sold", p.model || p.desc || "Product", p.code, cust.name, true, r.ok ? "" : "Posted, but not marked Sold Out: " + (r.error || ""));
      setTimeout(() => soldBusy.delete(p.id), 60000);
    }
    if (sentNames.length && typeof ctx.onSold === "function") { Promise.resolve().then(() => ctx.onSold(cust.id, sentNames.join(", "), by)).catch(e => console.warn("Workshop: customer info not updated:", e.message)); } // v222: runs in the background — the screen never waits ("Sending…") for it // the customer becomes "Customer" and the sale is written in the customer's info
    return { ok: sent > 0, sent, error: err };
  }
  // ── v188 catalog: saved Standard / Custom models; ordering one makes real products (Reports → Workflow) ──
  const catItem = c => ({ sizeCaps: c.sizeCaps || {}, id: c.id, kind: c.kind, model: c.model, ptype: c.ptype, size: c.size, sizes: Array.isArray(c.sizes) && c.sizes.length ? c.sizes : (c.size ? [c.size] : []), photos: Array.isArray(c.photos) && c.photos.length ? c.photos : (c.photo ? [c.photo] : []), material: c.material, color: c.color, handle: c.handle, capacity: c.capacity, note: c.note, photo: c.photo || "", at: c.at, by: c.by, ordered: db.psent && Object.values(db.jobs).filter(j => j.cat === c.id).length });
  const catalogOf = actor => db.catalog.filter(c => isOwnerA(actor) || actor?.viewer || c.key === keyOf(actor)).map(catItem);
  // v189: ONE Telegram post per order (all the same pieces together). The workshop man presses "Finished product", chooses which pieces are finished (repeat until all are done);
  // the chosen pieces go to the finishing group as one post, where the same choice is made before they enter Stock.
  const pendingIdx = b => b.pieces.map((x, i) => (x.done ? -1 : i)).filter(i => i >= 0);
  function newBatch({ stage, info, pieces, parent, by, key, fin, id }) {
    const b = { id: id || uid(), stage, info, pieces, parent: parent || "", by: by || "", key: key || "", fin: fin || null, mode: "main", sel: [], ts: Date.now() };
    db.batches[b.id] = b;
    // v233: a post whose pieces are NOT all finished is NEVER removed (its Telegram buttons must work after 100 or 1000 days). Only fully finished posts are trimmed, oldest first.
    const closed = Object.keys(db.batches).filter(k => db.batches[k].pieces.every(x => x.done));
    if (closed.length > 3000) closed.sort((x, y) => (db.batches[x].ts || 0) - (db.batches[y].ts || 0)).slice(0, closed.length - 3000).forEach(k => delete db.batches[k]);
    return b;
  }
  // v233: a button whose post is no longer saved (older version, restored backup …) is rebuilt from the Telegram post itself, so it still works.
  function rebuildBatch(cb, op, id) {
    const text = String(cb.message?.caption || cb.message?.text || ""), finishing = op === "d" || op === "x" && /FINISHING/.test(text);
    const line = (text.split("\n").find(l => /^Waiting \(|^⏳/.test(l)) || "").replace(/^[^:]*:\s*/, "") || text.split("\n").filter(Boolean)[2] || "";
    const tokens = line.split(/[,·]/).map(x => x.replace(/×\d+/, "").trim()).filter(Boolean);
    const idOf = p => (p.code || "") + (p.model ? "-" + p.model : "");
    const prods = allProducts().filter(p => p.status === "workflow" && tokens.includes(idOf(p)) && (finishing ? p.stage === "finishing" : p.stage !== "finishing"));
    if (!prods.length) return null;
    const p = prods[0], info = { model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, custom: !!p.custom, photo: p.photo || "" };
    const j = db.jobs[p.id] || {};
    return newBatch({ id, stage: finishing ? "finishing" : "workshop", info, pieces: prods.map(x => ({ id: x.id, code: x.code })), by: j.by || "", key: j.key || "", fin: j.fin || null });
  }
  function syncBatch(b) { // a piece that was deleted or already moved on (Products page) is closed
    let byId = null;
    for (const x of b.pieces) {
      if (x.done) continue; const st = typeof R().wsStatus === "function" ? R().wsStatus(x.id) : null;
      if (!st || st.status !== "workflow") { x.done = true; x.gone = true; continue; }
      if (b.stage !== "finishing") { byId = byId || new Map(allProducts().map(p => [p.id, p])); if ((byId.get(x.id) || {}).stage === "finishing") x.done = true; } // v234: moved to Finishing on the Products page → counts as sent to Finishing
    }
  }
  function batchCaption(b) {
    const i = b.info || {}, total = b.pieces.length, finishing = b.stage === "finishing";
    const pid = x => (x.code || "") + (i.model ? "-" + i.model : ""); // v228: Product ID with its model, e.g. SH4-E3
    const allIds = b.pieces.map(pid), shown = allIds.slice(0, 15), idLines = shown.length ? shown.map((id, k) => "<b>" + esc(clip(id, 60)) + "</b>" + (k < shown.length - 1 || allIds.length > shown.length ? "," : (total > 1 ? " ·" : ""))) : ["<b>Product</b>"];
    if (allIds.length > shown.length) idLines.push("… +" + (allIds.length - shown.length) + " more ·");
    if (total > 1) idLines.push("Qty  #" + total);
    const wait = b.pieces.filter(x => !x.done).map(pid), done = b.pieces.filter(x => x.done && !x.gone).map(pid), gone = b.pieces.filter(x => x.gone).map(pid);
    const stat = [
      wait.length ? "⏳ Waiting (" + wait.length + "): " + esc(wait.join(", ")) : false,
      done.length ? (finishing ? "📦 In Stock (" : "🎨 Sent to Finishing (") + done.length + "): " + esc(done.join(", ")) : false,
      gone.length ? "⚠️ Removed / already moved (" + gone.length + "): " + esc(gone.join(", ")) : false].filter(Boolean);
    const bd = t => "<b>" + t + "</b>"; // v292: details in bold
    const measLines = d => { // v293: Measurement on its own lines: L / W / H
      const nums = String(d == null ? "" : d).match(/\d+(?:[.,]\d+)?/g) || [];
      if (nums.length === 3) return [bd("Measurement:"), bd("L-" + nums[0] + " cm"), bd("W-" + nums[1] + " cm"), bd("H-" + nums[2] + " cm")];
      return [bd("Measurement: " + esc(fmtSize(d) || "—"))];
    };
    return capLines(["<b>AMBAR FURNITURE</b>", (finishing ? "🎨 <b>FINISHING</b> · " : "🛠 <b>WORKSHOP</b> · ") + (i.order ? "ORDER" : i.custom ? "CUSTOM" : "STANDARD"), "", // v276: customer orders are labelled ORDER
      ...idLines, // v290: one Product ID per line, then "Qty  #N"
      pendingIdx(b).length ? "↩️ <i>Reply " + (finishing ? "“done”" : "“done”") + " to this post to mark it finished</i>" : false, // v314
      i.order ? "🧾 Order ID: " + esc(clip(i.orderId, 40)) : false,
      "", i.ptype ? bd("Product: " + esc(fixSpell(clip(i.ptype, 40)))) : false, ...measLines(i.desc),
      i.material ? "🧱 " + bd("Material:") + " " + esc(fixSpell(clip(i.material, 60))) : false, i.color ? "🎨 " + bd("Color:") + " " + esc(fixSpell(clip(i.color, 40))) : false, i.handle ? "🔧 " + bd("Handle:") + " " + esc(fixSpell(clip(i.handle, 60))) : false, i.capacity ? specLab(i.ptype) + " " + esc(fixSpell(clip(i.capacity, 40))) : false, // v296: label bold, value plain
      i.note ? "" : false, i.note ? "📝 " + esc(clip(i.note, 300)) : false,
      stat.length ? "----------------------------------------" : false, ...stat,
      "", b.by ? (finishing ? "Finished in workshop by " : "Sent by ") + esc(clip(b.by, 60)) : false], 975) + (linkLine(b) ? "\n" + linkLine(b) : ""); // v313: the tap-link is added after the body so a long post never loses it (visible text stays under Telegram's 1024)
  }
  // v309: the product card is posted from the admin's OWN Telegram account; the AMBAR bot adds the 🔴 button message right under it (same topic, as a reply) so EVERY member sees and can press it.
  // If the account is not connected or cannot post, the bot posts the card with the button on it (as before).
  const actorOfKey = key => (key && key !== "open") ? { telegramId: String(key), role: "admin" } : { telegramId: "", role: "open" };
  function shortCaption(b) {
    const i = b.info || {}, finishing = b.stage === "finishing", pid = x => (x.code || "") + (i.model ? "-" + i.model : "");
    const wait = b.pieces.filter(x => !x.done).map(pid), done = b.pieces.filter(x => x.done && !x.gone).map(pid);
    return capLines([(finishing ? "🎨 <b>FINISHING</b>" : "🛠 <b>WORKSHOP</b>") + " · <b>" + esc(clip(b.pieces.map(pid).join(", "), 200)) + "</b>",
      wait.length ? "⏳ Waiting (" + wait.length + "): " + esc(wait.join(", ")) : false,
      done.length ? (finishing ? "📦 In Stock (" : "🎨 Sent to Finishing (") + done.length + "): " + esc(done.join(", ")) : false,
      wait.length ? "Press when finished 👇" : false], 900);
  }
  // v311: back to the OLD way: the AMBAR bot posts the card WITH the ✅ button on it, so every member of the group sees it and can press it.
  // v313: a tappable LINK under every post as a second way to press ✅ (opens the AMBAR bot; it finishes the post for ANY member and updates the post). Works even when a member's Telegram does not show the inline button.
  let botUser = "";
  async function ensureBotUser() { if (botUser) return; try { const me = await tg("getMe", {}); botUser = String(me?.username || ""); } catch {} }
  const linkLine = b => botUser && pendingIdx(b).length ? '👉 <a href="https://t.me/' + botUser + "?start=" + (b.stage === "finishing" ? "wd" : "wf") + "_" + b.id + '">Tap here if the ✅ button is not shown</a>' : false;
  async function postBatch(g, buf, b, actor) {
    await ensureBotUser();
    const r = await botPost(g, buf, batchCaption(b), kbMain(b));
    if (r && r.message_id) { b.chat = r.chat && r.chat.id; b.mid = r.message_id; b.photo = !!r.photo; persist(); }
  }
  const kbMain = b => {
    const n = pendingIdx(b).length;
    if (!n) return { inline_keyboard: [[{ text: b.stage === "finishing" ? "✔ All finished · in Stock" : "✔ All finished · sent to Finishing", callback_data: "ws:n:" }]] };
    return { inline_keyboard: [[{ text: (b.stage === "finishing" ? "✅ Finished" : "✅ Finished product") + (b.pieces.length > 1 ? " (" + n + " left)" : ""), callback_data: "ws:" + (b.stage === "finishing" ? "d" : "f") + ":" + b.id }]] };
  };
  const kbPick = b => {
    const sel = new Set(b.sel || []), rows = []; let row = [];
    b.pieces.forEach((x, i) => { if (x.done) return; row.push({ text: (sel.has(i) ? "☑️ " : "⬜ ") + x.code + ((b.info || {}).model ? "-" + b.info.model : ""), callback_data: "ws:t:" + b.id + ":" + i }); if (row.length === 3) { rows.push(row); row = []; } });
    if (row.length) rows.push(row);
    const n = pendingIdx(b).length;
    rows.push([{ text: sel.size >= n ? "⬜ Clear all" : "☑️ Select all", callback_data: "ws:a:" + b.id }]);
    rows.push([{ text: "✅ Done" + (sel.size ? " (" + sel.size + ")" : ""), callback_data: "ws:k:" + b.id }, { text: "↩ Back", callback_data: "ws:x:" + b.id }]);
    return { inline_keyboard: rows };
  };
  async function editBatchMsg(cb, b, withCaption) {
    const chat = cb.message?.chat?.id, mid = cb.message?.message_id; if (!chat || !mid) return;
    const markup = b.mode === "pick" ? kbPick(b) : kbMain(b);
    try {
      if (!withCaption) await tg("editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: markup });
      else if (cb.message.photo) await tg("editMessageCaption", { chat_id: chat, message_id: mid, caption: batchCaption(b), parse_mode: "HTML", reply_markup: markup });
      else await tg("editMessageText", { chat_id: chat, message_id: mid, text: b.short ? shortCaption(b) : batchCaption(b), parse_mode: "HTML", reply_markup: markup });
    } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Workshop: could not edit the post:", e?.message || e); }
  }
  async function orderFromCatalog(c, actor, { qty, size, note, material, color, handle, capacity, photo }) {
    if (c.kind !== "custom") { material = clip(material, 60) || c.material; color = clip(color, 40) || c.color; handle = clip(handle, 60) || c.handle; } else { material = c.material; color = c.color; handle = c.handle; }
    const g = groupOf(actor), fg = finGroupOf(actor);
    if (!g) return { ok: false, error: noGroup };
    qty = Math.max(1, Math.min(parseInt(qty, 10) || 1, 20));
    const by = clip(actor?.name || "Admin", 60), measure = fmtSize(size) || c.size, custom = c.kind === "custom";
    capacity = clip(capacity, 40) || (c.sizeCaps || {})[measure] || c.capacity || "";
    // v305: the admin can choose WHICH of the model's photos goes with this order (default: the first / main photo)
    const havePh = [...(Array.isArray(c.photos) ? c.photos : []), c.photo].filter(Boolean), usePh = havePh.includes(String(photo || "")) ? String(photo) : (c.photo || havePh[0] || "");
    let buf = null; try { buf = usePh ? await R().wsPhotoBuf(usePh) : null; } catch {}
    const made = [];
    try {
      for (let i = 0; i < qty; i++) {
        const p = await R().wsAddProduct({ ptype: c.ptype, model: c.model, desc: measure, seqId: true, orderType: "READYMADE", priority: "MEDIUM", handle, note: clip(note, 300) || c.note, photoBuf: buf, salesName: by, custom, wsSaved: true, color, capacity, material }, by);
        made.push(p.id);
      }
    } catch (e) { if (made.length) R().wsRemove(made); return { ok: false, error: "Could not create the products: " + e.message }; }
    const all = allProducts().filter(p => made.includes(p.id));
    const info = { model: c.model, ptype: c.ptype, desc: measure, material, color, handle, capacity, note: clip(note, 300) || c.note, custom, photo: all[0]?.photo || "" };
    const b = newBatch({ stage: "workshop", info, pieces: all.map(p => ({ id: p.id, code: p.code })), by, key: keyOf(actor), fin: fg });
    try { await postBatch(g, buf, b, actor); }
    catch (e) { const err = botFriendly(e); delete db.batches[b.id]; R().wsRemove(made); for (const p of all) log(actor, "readymade", c.model, p.code, "", false, err); persist(); return { ok: false, error: err }; } // nothing reached the workshop → nothing is kept in Workflow
    for (const p of all) {
      db.jobs[p.id] = { cat: c.id, key: keyOf(actor), fin: fg, stage: "workshop", by, at: stamp(), batch: b.id };
      db.psent[p.id] = { at: stamp(), ts: Date.now(), by, key: keyOf(actor), count: 1 };
      R().wsSetStage(p.id, "workshop", by); R().wsMarkSent(p.id, by);
      log(actor, "readymade", c.model, p.code, "", true, "");
    }
    persist();
    return { ok: true, sent: all.length, error: "", codes: all.map(p => p.code) };
  }
  // Telegram buttons: "ws:f:<id>" (workshop → finishing group) and "ws:d:<id>" (finishing → Stock)
  let cbChain = Promise.resolve(); // one button press at a time (two people can press the same post)
  // v309: any member of the group can press; if something fails the press is still answered (the button never looks dead)
  function handleCallback(cb) { const run = cbChain.then(() => handleCallbackNow(cb)).catch(async e => { console.warn("Workshop button:", e && e.message); try { await ctx.tgApi.call("answerCallbackQuery", { callback_query_id: cb.id, text: "Something went wrong. Press the button again.", show_alert: true }); } catch {} return true; }); cbChain = run.catch(() => {}); return run; }
  async function batchPress(cb, b, op, idx, answer, who) {
    syncBatch(b);
    const pend = pendingIdx(b), finishing = b.stage === "finishing";
    if (!pend.length) { b.mode = "main"; b.sel = []; persist(); await editBatchMsg(cb, b, true); await answer("Everything in this post is already done."); return true; }
    if (op === "f" || op === "d") {
      if ((op === "d") !== finishing) { await answer("This button is old. Use the newest post.", true); return true; }
      if (pend.length === 1) return completeBatch(cb, b, pend, who, answer); // one piece left → no choice needed
      b.mode = "pick"; b.sel = []; persist(); await editBatchMsg(cb, b, false);
      await answer("Select the pieces that are finished, then press ✅ Done."); return true;
    }
    if (op === "x") { b.mode = "main"; b.sel = []; persist(); await editBatchMsg(cb, b, true); await answer(""); return true; }
    if (op === "t") {
      b.mode = "pick"; const s = new Set((b.sel || []).filter(i => pend.includes(i)));
      if (pend.includes(idx)) { if (s.has(idx)) s.delete(idx); else s.add(idx); }
      b.sel = [...s]; persist(); await editBatchMsg(cb, b, false); await answer(""); return true;
    }
    if (op === "a") { b.mode = "pick"; const have = (b.sel || []).filter(i => pend.includes(i)).length; b.sel = have >= pend.length ? [] : pend.slice(); persist(); await editBatchMsg(cb, b, false); await answer(""); return true; }
    if (op === "k") {
      const sel = (b.sel || []).filter(i => pend.includes(i));
      if (!sel.length) { await answer("Select at least one finished piece first.", true); return true; }
      return completeBatch(cb, b, sel, who, answer);
    }
    await answer(""); return true;
  }
  // v226: workshop "Finished product" → the chosen pieces are posted in the FINISHING group (with a "Finished" button) and get the stage "In finishing"
  async function sendToFinishing(info, pieces, who, key, fin) {
    const g = sharedGroup("finGroup") || fin || (db.admins[key] || {}).finGroup || null; // v312: the CURRENT Finishing group first (an old post must not go to a group chosen long ago)
    if (!g) return { ok: false, error: "First choose the finishing group (Workshop page → Finishing group)." };
    const fb = newBatch({ stage: "finishing", info, pieces: pieces.map(x => ({ id: x.id, code: x.code })), by: who, key: key || "", fin: g });
    let buf = null; try { buf = info.photo ? await R().wsPhotoBuf(info.photo) : null; } catch {}
    try { await postBatch(g, buf, fb, actorOfKey(key)); }
    catch (e) { delete db.batches[fb.id]; persist(); return { ok: false, error: botFriendly(e) }; } // nothing was posted → nothing moves
    for (const x of pieces) { R().wsSetStage(x.id, "finishing", who); const j = db.jobs[x.id]; if (j) { j.stage = "finishing"; j.workshopDoneBy = who; j.workshopDoneAt = stamp(); j.batch = fb.id; } }
    persist(); return { ok: true };
  }
  // v236: a product moved BACK to Workshop on the Products page is posted again in the WORKSHOP group (with its ✅ Finished product button)
  async function sendToWorkshop(info, pieces, who, key, fin, g) {
    if (!g) return { ok: false, error: noGroup };
    const wb = newBatch({ stage: "workshop", info, pieces: pieces.map(x => ({ id: x.id, code: x.code })), by: who, key: key || "", fin: fin || null });
    let buf = null; try { buf = info.photo ? await R().wsPhotoBuf(info.photo) : null; } catch {}
    try { await postBatch(g, buf, wb, actorOfKey(key)); }
    catch (e) { delete db.batches[wb.id]; persist(); return { ok: false, error: botFriendly(e) }; }
    for (const x of pieces) { const j = db.jobs[x.id] || (db.jobs[x.id] = { cat: "", key: key || "", fin: fin || null, by: who, at: stamp() }); j.stage = "workshop"; j.batch = wb.id; }
    persist(); return { ok: true };
  }
  async function completeBatch(cb, b, sel, who, answer) {
    const chosen = sel.map(i => b.pieces[i]).filter(Boolean);
    let ok = 0, err = "";
    if (b.stage !== "finishing") { // workshop → finishing group
      const r = await sendToFinishing(b.info || {}, chosen, who, b.key, b.fin);
      if (!r.ok) { b.mode = "main"; b.sel = []; persist(); await editBatchMsg(cb, b, false); await answer(r.error, true); return true; }
      for (const x of chosen) x.done = true;
      b.mode = "main"; b.sel = []; persist();
      await editBatchMsg(cb, b, true);
      await answer("✅ " + chosen.length + " piece" + (chosen.length === 1 ? "" : "s") + " finished — sent to Finishing");
      return true;
    }
    for (const x of chosen) { const r = R().wsFinish(x.id, who); if (r.ok) { ok++; x.done = true; const j = db.jobs[x.id]; if (j) { j.stage = "done"; j.doneBy = who; j.doneAt = stamp(); } } else if (!err) err = r.error || "Could not finish."; }
    b.mode = "main"; b.sel = []; persist();
    await editBatchMsg(cb, b, true);
    if (!ok) await answer(err || "Could not finish.", true); else await answer("✅ " + ok + " piece" + (ok === 1 ? "" : "s") + " finished — now in Stock" + (err ? " (some failed: " + err + ")" : ""));
    return true;
  }
  async function handleStartLink(msg) {
    const m = /^\/start(?:@\w+)?\s+w([fd])_([0-9a-f]{6,32})\s*$/i.exec(String(msg?.text || "").trim()); if (!m) return false;
    const reply = t => tg("sendMessage", { chat_id: msg.chat.id, text: t, parse_mode: "HTML" }).catch(() => {});
    const b = db.batches[m[2]], who = clip([msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || msg.from?.username || "Workshop", 60);
    if (!b) { await reply("This post was not found any more. Use the ✅ button on the post."); return true; }
    if ((m[1].toLowerCase() === "d") !== (b.stage === "finishing")) { await reply("This link is old. Use the newest post."); return true; }
    const run = cbChain.then(async () => {
      syncBatch(b); const pend = pendingIdx(b);
      if (!pend.length) { await reply("✔ Everything in this post is already done."); return; }
      let note = "";
      await completeBatch({ id: "", from: msg.from, message: b.mid && b.chat ? { chat: { id: b.chat }, message_id: b.mid, photo: b.photo ? [{}] : undefined } : null }, b, pend, who, async t => { note = String(t || ""); });
      await reply(note || "Done.");
    }).catch(async e => { console.warn("Workshop link:", e && e.message); await reply("Something went wrong. Try again."); });
    cbChain = run.catch(() => {}); await run; return true;
  }
  // v314: ANY member can also finish a post by REPLYING "done" (or "finished" / ✅ / ተጠናቀቀ) to it — this needs no button and no link, so it works even where a member's Telegram does not show them.
  async function handleGroupReply(msg) {
    const rid = msg?.reply_to_message?.message_id, chat = msg?.chat?.id, text = String(msg?.text || "").trim();
    if (!rid || !chat || !/^(done|finish(ed)?|✅|ተጠናቀቀ|አልቋል)[\s.!]*$/i.test(text)) return false;
    const b = Object.values(db.batches).find(x => x.mid === rid && String(x.chat) === String(chat)); if (!b) return false;
    const topic = msg.message_thread_id || 0, say = t => tg("sendMessage", { chat_id: chat, ...(topic ? { message_thread_id: topic } : {}), reply_to_message_id: msg.message_id, allow_sending_without_reply: true, text: String(t || "Done.") }).catch(() => {});
    const who = clip([msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(" ") || msg.from?.username || "Workshop", 60);
    const run = cbChain.then(async () => {
      syncBatch(b); const pend = pendingIdx(b);
      if (!pend.length) { await say("✔ Everything in this post is already done."); return; }
      let note = "";
      await completeBatch({ id: "", from: msg.from, message: { chat: { id: b.chat }, message_id: b.mid, photo: b.photo ? [{}] : undefined } }, b, pend, who, async t => { note = String(t || ""); });
      await say(note || "Done.");
    }).catch(async e => { console.warn("Workshop reply:", e && e.message); await say("Something went wrong. Try again."); });
    cbChain = run.catch(() => {}); await run; return true;
  }
  async function handleCallbackNow(cb) {
    const m = /^ws:([fdntakx]):([0-9a-f]{6,32})?(?::(\d{1,3}))?$/.exec(String(cb?.data || "")); if (!m) return false;
    const answer = (text, alert) => ctx.tgApi.call("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190), ...(alert ? { show_alert: true } : {}) }).catch(() => {});
    if (m[1] === "n") { await answer(""); return true; }
    const who = clip([cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ") || cb.from?.username || "Workshop", 60);
    const batch = m[2] && (db.batches[m[2]] || (/^[fdtakx]$/.test(m[1]) ? rebuildBatch(cb, m[1], m[2]) : null));
    if (batch) return batchPress(cb, batch, m[1], m[3] === undefined ? -1 : parseInt(m[3], 10), answer, who);
    if (m[1] !== "f" && m[1] !== "d") { await answer("This button is old. Use the newest post.", true); return true; }
    // ── v188 posts (one product per post) keep working ──
    const id = m[2], job = db.jobs[id] || {}, st = typeof R().wsStatus === "function" ? R().wsStatus(id) : null;
    const chat = cb.message?.chat?.id, mid = cb.message?.message_id;
    const mark = text => { if (chat && mid) ctx.tgApi.call("editMessageReplyMarkup", { chat_id: chat, message_id: mid, reply_markup: { inline_keyboard: [[{ text, callback_data: "ws:n:" }]] } }).catch(() => {}); };
    if (!st) { await answer("This product was not found any more.", true); return true; }
    if (st.status !== "workflow") { await answer("Already done — this product is in " + (st.status === "stock" ? "Stock" : "the " + st.status + " list") + ".", true); mark("✔ Already in Stock"); return true; }
    if (m[1] === "f") { // workshop post → finishing group
      const p = allProducts().find(x => x.id === id) || {};
      if (p.stage === "finishing") { await answer("Already sent to Finishing.", true); mark("✔ Sent to Finishing"); return true; }
      const info = { model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, custom: !!p.custom, photo: p.photo || "", ...(job.order ? { order: true, orderId: job.order } : {}) };
      const r = await sendToFinishing(info, [{ id, code: p.code || "" }], who, job.key, job.fin);
      if (!r.ok) { await answer(r.error, true); return true; }
      await answer("✅ Finished — sent to Finishing"); mark("✔ Sent to Finishing (" + who + ")");
      return true;
    }
    const r = R().wsFinish(id, who);
    if (!r.ok) { await answer(r.error || "Could not finish.", true); return true; }
    if (db.jobs[id]) { job.stage = "done"; job.doneBy = who; job.doneAt = stamp(); persist(); }
    await answer("✅ Finished — now in Stock"); mark("✔ Finished · now in Stock (" + who + ")");
    return true;
  }

  // ── compact views ───────────────────────────────────────────────────────────────────────────
  const compactOrder = o => { const c = customerOfOrder(o); return { id: o.id, orderId: o.orderId || "", product: clip(o.product, 80), size: fmtSize(sizeOfOrder(o)), status: clip(o.status, 20), confirmed: o.status === "Confirmed", customerId: c?.id || clip(o.customerId, 20), customerName: clip(c?.name || o.customerName, 60), createdAt: o.createdAt || "", photo: o.photo || "", sent: o.workshopSent || null, sentTs: (o.workshopSent && o.workshopSent.ts) || 0 }; };
  const stockList = () => (typeof R().wsStockView === "function" ? R().wsStockView() : []);
  const compactProduct = p => ({ id: p.id, code: p.code, model: p.model, ptype: p.ptype, desc: p.desc, handle: p.handle, photo: p.photo, status: p.status, capacity: p.capacity, material: p.material || "", note: p.note, custom: !!p.custom, color: p.color || "", stage: p.stage || "", sent: db.psent[p.id] || null });
  const allProducts = () => (typeof R().wsProductsAll === "function" ? R().wsProductsAll() : []);
  const senderInfo = actor => { const acc = accountOf(actor); return { ready: !!acc?.ready, label: clip(acc?.label, 60) }; };
  const orderList = actor => (ctx.getOrders() || []).filter(o => mineOnly(actor, o)).slice().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  function view(actor) {
    const g = groupOf(actor), owner = isOwnerA(actor);
    return {
      ok: true, me: { name: clip(actor?.name, 60), owner }, group: g, groupName: groupName(g), finGroup: finGroupOf(actor), finGroupName: groupName(finGroupOf(actor)), soldGroup: soldGroupOf(actor), soldGroupName: groupName(soldGroupOf(actor)), can: { catalog: canDo(actor, "workshop", "catalog"), order: canDo(actor, "workshop", "order"), groups: canDo(actor, "workshop", "groups"), sold: canDo(actor, "workshop", "sold") }, catalog: catalogOf(actor), sender: senderInfo(actor),
      orders: orderList(actor).slice(0, 200).map(compactOrder),
      sold: stockList().filter(p => p.status === "sold").slice(-80).reverse().map(compactProduct), // v184: Sold Out products (each has a ♻️ Restock button)
      stock: allProducts().filter(p => (p.status === "workflow" || p.status === "stock") && p.wsSaved).map(compactProduct), // v187: the products prepared in Workshop (Standard / Custom), in Workflow or already in Stock
      sentProducts: allProducts().filter(p => db.psent[p.id] && (owner || db.psent[p.id].key === keyOf(actor)) && Number(db.psent[p.id].ts || 0) >= sentFromOf(actor)).map(compactProduct).sort((a, b) => Number(b.sent.ts || 0) - Number(a.sent.ts || 0)).slice(0, 150),
      workflow: (typeof R().inProgress === "function" ? R().inProgress() : []).filter(p => !/CUS|ORD/i.test(String(p.orderType || ""))).map(p => ({ id: p.id, code: p.code, model: p.model, desc: p.desc, ptype: p.ptype, photo: p.photo })),
      ptypes: PTYPES, specs: TYPE_SPECS, presets: presetsView(), nextIds: Object.fromEntries(PTYPES.map(t => [t, peekIds(1, t)[0] || ""])),
      sentFrom: sentFromOf(actor),
      sent: db.sent.filter(x => (owner || x.key === keyOf(actor)) && Number(x.ts || 0) >= sentFromOf(actor)).slice(-80).reverse()
    };
  }

  // ── routes ──────────────────────────────────────────────────────────────────────────────────
  const router = express.Router();
  router.use(requireAccess);
  router.use((req, res, next) => hasPerm(req.actor, "workshop") ? next() : res.status(403).json({ ok: false, error: "The main admin has not given you the Workshop section. Ask them to turn it on in Manage Admins." }));
  router.use(express.json({ limit: "30mb" }));
  // v191: what each route needs (the main admin turns these on/off per admin)
  const NEED = { "/catalog/add": "catalog", "/catalog/update": "catalog", "/catalog/delete": "catalog", "/to-standard": "catalog", "/catalog/order": "order", "/catalog/order-many": "order", "/catalog/preview": "order", "/send-order": "order", "/product/finish": "order", "/settings": "groups", "/settings/clear": "groups", "/dialogs": "groups", "/topics": "groups", "/resolve": "groups", "/test": "groups", "/restock": "sold", "/send-sold": "sold", "/product/sold": "sold", "/posts/edit": "order" };
  router.use((req, res, next) => { const need = req.method === "POST" ? NEED[req.path.replace(/\/+$/, "")] : null; return !need || canDo(req.actor, "workshop", need) ? next() : res.status(403).json({ ok: false, code: "NO_RIGHT", error: NO_RIGHT }); });
  router.get("/state", (req, res) => res.json(view(req.actor)));

  // ── v327: ✏️ EDIT POSTS — change the photo and the text of a post that is ALREADY in the Telegram group ──────────────────
  // The post (workshop or finishing) was posted by the AMBAR bot together with its ✅ button, so the bot is also the one that edits it
  // (Telegram only lets the sender edit a message). The ✅ button and the pieces' state are kept. The products in Reports are updated too.
  const postsView = () => Object.values(db.batches).filter(b => b && b.mid && b.chat && Array.isArray(b.pieces)).sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0)).slice(0, 80).map(b => {
    const i = b.info || {}, pid = x => (x.code || "") + (i.model ? "-" + i.model : "");
    return { id: b.id, stage: b.stage === "finishing" ? "finishing" : "workshop", codes: b.pieces.map(pid), left: pendingIdx(b).length, total: b.pieces.length, by: b.by || "", at: b.ts ? new Date(b.ts).toISOString() : "", editedAt: b.editedAt || "", hasPhoto: !!b.photo,
      info: { model: clip(i.model, 40), ptype: clip(i.ptype, 40), desc: clip(i.desc, 160), material: clip(i.material, 60), color: clip(i.color, 40), handle: clip(i.handle, 60), capacity: clip(i.capacity, 40), note: clip(i.note, 300), order: !!i.order, orderId: clip(i.orderId, 40), photo: i.photo || "" } };
  });
  const dataUrlBuf = u => { const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(u || "")); if (!m) return null; const buf = Buffer.from(m[1].replace(/\s+/g, ""), "base64"); return buf.length > 200 && buf.length <= 4 * 1024 * 1024 ? buf : null; };
  async function editPost(b, f, actor) {
    const by = clip(actor?.name || "Admin", 60), i = b.info || (b.info = {});
    const buf = f.photo ? dataUrlBuf(f.photo) : null;
    if (f.photo && !buf) return { ok: false, error: "That photo could not be read (use a JPG / PNG / WEBP under 4 MB)." };
    const next = { ptype: clip(f.ptype, 40) || i.ptype || "", desc: clip(f.desc, 160), material: clip(f.material, 60), color: clip(f.color, 40), handle: clip(f.handle, 60), capacity: clip(f.capacity, 40), note: clip(f.note, 300) };
    if (!next.desc && !i.model) return { ok: false, error: "Write the measurement." };
    const old = { ...i };
    // 1) the new photo is saved ONCE in Reports (the products point to the same file)
    let photoId = i.photo || "";
    if (buf) { try { photoId = (typeof R().wsSavePhoto === "function" ? await R().wsSavePhoto(buf) : "") || ""; } catch {} if (!photoId) return { ok: false, error: "The photo could not be saved. Try a smaller picture." }; }
    // 2) Telegram first: if the group message cannot be changed, nothing else is changed
    Object.assign(i, next); if (i.order && f.orderId !== undefined) i.orderId = clip(f.orderId, 40) || i.orderId;
    const chat = b.chat, mid = b.mid, markup = b.mode === "pick" ? kbPick(b) : kbMain(b), caption = batchCaption(b);
    await ensureBotUser();
    try {
      if (buf && b.photo) { // replace the picture of a photo post
        const fd = () => { const x = new FormData(); x.append("chat_id", String(chat)); x.append("message_id", String(mid)); x.append("media", JSON.stringify({ type: "photo", media: "attach://photo", caption, parse_mode: "HTML" })); x.append("reply_markup", JSON.stringify(markup)); x.append("photo", new Blob([buf], { type: "image/jpeg" }), "product.jpg"); return x; };
        await ctx.tgApi.sendForm("editMessageMedia", fd);
      } else if (buf && !b.photo) { // the post had no picture: Telegram cannot add one to a text message → post it again with the picture, then remove the old one
        const g = { chat: String(chat), topic: 0 }, sameTopic = (b.stage === "finishing" ? finGroupOf(actor) : groupOf(actor)) || null;
        const target = sameTopic && String(sameTopic.chat).replace(/^@/, "") === String(chat) ? sameTopic : g;
        const keep = { chat: b.chat, mid: b.mid, photo: b.photo };
        await postBatch(target, buf, b, actor);
        if (b.mid !== keep.mid) tg("deleteMessage", { chat_id: keep.chat, message_id: keep.mid }).catch(() => {});
      } else if (b.photo) await tg("editMessageCaption", { chat_id: chat, message_id: mid, caption, parse_mode: "HTML", reply_markup: markup });
      else await tg("editMessageText", { chat_id: chat, message_id: mid, text: b.short ? shortCaption(b) : caption, parse_mode: "HTML", reply_markup: markup });
    } catch (e) {
      const m = String(e?.message || e || "");
      if (!/not modified/i.test(m)) { Object.keys(i).forEach(k => delete i[k]); Object.assign(i, old); return { ok: false, error: /message to edit not found|message can't be edited|MESSAGE_ID_INVALID/i.test(m) ? "That post was deleted in Telegram, so it cannot be edited." : botFriendly(e) }; }
    }
    b.editedAt = stamp(); b.editedBy = by;
    // 3) the products in Reports follow (Products page, Workflow, Stock, the next finishing post)
    let upd = 0;
    for (const x of b.pieces) {
      if (x.gone || typeof R().wsEditProduct !== "function") continue;
      const p = allProducts().find(q => q.id === x.id); if (!p) continue;
      try { const r = await R().wsEditProduct(p.id, { ptype: next.ptype, model: p.model, desc: next.desc || p.desc, material: next.material, color: next.color, handle: next.handle, capacity: next.capacity, note: next.note, ...(buf ? { photo: "data:image/jpeg;base64," + buf.toString("base64") } : {}) }, by); if (r && r.ok) upd++; } catch {}
    }
    if (buf) { // the batch points to the product's own copy of the new photo (no orphan file is left)
      const own = b.pieces.map(x => allProducts().find(q => q.id === x.id)).find(q => q && q.photo && q.photo !== old.photo);
      if (own && own.photo) { i.photo = own.photo; if (photoId && photoId !== own.photo && typeof R().wsDropPhoto === "function") Promise.resolve(R().wsDropPhoto(photoId)).catch(() => {}); } else i.photo = photoId;
    }
    persist();
    return { ok: true, updated: upd };
  }
  // v332: a product edited on the Products page ALSO changes the live posts in the Workshop / Finishing Telegram groups that hold it
  // (photo and details), exactly like Workshop → ✏️ Edit. Only posts where the product is still waiting (not finished) are touched.
  // A post is shared by every piece of its batch, so the other pieces of that batch get the same details. A Telegram problem never
  // undoes the product edit — it is only reported as a warning.
  async function syncPostsFromProduct(id, form, actor, soloOnly) {
    const p = allProducts().find(q => q.id === id); if (!p) return { n: 0, warn: "" };
    const list = Object.values(db.batches).filter(b => b && b.mid && b.chat && Array.isArray(b.pieces) && b.pieces.some(x => x.id === id && !x.gone && !x.done));
    let n = 0; const warn = [];
    for (const b of list) {
      if (editing.has(b.id)) { warn.push("a post is being edited right now"); continue; }
      if (soloOnly && b.pieces.filter(x => !x.gone).length > 1) { warn.push("the Telegram post it is in is shared with other pieces, so the post was left as it was"); continue; } // v353: linking one piece must never change its siblings
      editing.add(b.id);
      try {
        const i = b.info || (b.info = {}); if (p.model) i.model = p.model;
        const f = { ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note };
        if (form && typeof form.photo === "string" && form.photo) f.photo = form.photo;
        const r = await editPost(b, f, actor);
        if (r.ok) n++; else warn.push((b.stage === "finishing" ? "Finishing" : "Workshop") + " post: " + (r.error || "not updated"));
      } catch (e) { warn.push(clip(e?.message || e, 100)); }
      finally { editing.delete(b.id); }
    }
    return { n, warn: warn.length ? "Saved, but " + [...new Set(warn)].join("; ") : "" };
  }
  router.get("/posts", (req, res) => res.json({ ok: true, posts: postsView(), ptypes: PTYPES, specs: TYPE_SPECS, presets: presetsView() }));
  router.post("/posts/edit", async (req, res) => {
    const f = req.body || {}, b = db.batches[String(f.id || "")];
    if (!b || !b.mid) return res.json({ ok: false, error: "That post is not saved any more." });
    if (editing.has(b.id)) return res.json({ ok: false, error: "This post is being edited. Wait a moment." });
    editing.add(b.id);
    try {
      const r = await editPost(b, f, req.actor);
      res.json({ ok: !!r.ok, error: r.error || "", message: r.ok ? "✅ Post updated in the Telegram group" + (f.photo ? " (new photo)" : "") + "." : undefined, posts: postsView() });
    } catch (e) { res.json({ ok: false, error: clip(e?.message || e, 200) || "Could not edit the post.", posts: postsView() }); }
    finally { editing.delete(b.id); }
  });
  // v243: the EXACT Product IDs the prepared list will get when sent: body-less GET, ?m=[{"p":"Wardrobe","n":3},…] in the order they will be created
  router.get("/peek-many", (req, res) => {
    let seq = []; try { seq = JSON.parse(String(req.query.m || "[]")); } catch {}
    seq = (Array.isArray(seq) ? seq : []).slice(0, 400).map(x => ({ p: clip(x && x.p, 40), n: Math.max(0, Math.min(parseInt(x && x.n, 10) || 0, 20)) }));
    const pre = p => { try { return typeof R().prefixOfType === "function" ? R().prefixOfType(p) : p; } catch { return p; } };
    const need = new Map(); // ID prefix → { ptype, total }: every product type shares ONE running number with its prefix
    for (const x of seq) { if (!x.n) continue; const k = pre(x.p); if (!need.has(k)) need.set(k, { p: x.p, total: 0 }); need.get(k).total += x.n; }
    const pool = new Map(); for (const [k, v] of need) pool.set(k, peekIds(Math.min(v.total, 2000), v.p));
    const used = new Map(), codes = seq.map(x => { const k = pre(x.p), at = used.get(k) || 0; used.set(k, at + x.n); return (pool.get(k) || []).slice(at, at + x.n); });
    res.json({ ok: true, codes });
  });
  router.get("/peek", (req, res) => res.json({ ok: true, codes: peekIds(Math.min(parseInt(req.query.n, 10) || 1, 20), clip(req.query.ptype, 40)) })); // the Product IDs the next pieces will get

  // the customer-details button: one customer's orders + the stock, and whether the group is chosen
  router.get("/customer/:id", (req, res) => {
    const c = customerById(req.params.id); if (!c) return res.json({ ok: false, error: "Customer not found." });
    const orders = orderList(req.actor).filter(o => { const oc = customerOfOrder(o); return oc ? String(oc.id) === String(c.id) : String(o.customerId || "") === String(c.id); }).slice(0, 60).map(compactOrder);
    res.json({ ok: true, customer: { id: c.id, name: clip(c.name, 60), phone: clip(c.phone, 30), location: clip(c.location, 120) }, group: groupName(groupOf(req.actor)), soldGroup: groupName(soldGroupOf(req.actor)), orders, stock: stockList().filter(p => p.status === "stock" && !/CUS|ORD/i.test(String(p.orderType || ""))).map(compactProduct) }); // v250: Readymade tab = READYMADE products only (order products never listed)
  });

  // v201: the Telegram groups are chosen by the main admin and used for all admins
  // v202: …or by an admin the main admin switched "Telegram groups" ON for — their choice is saved as the shared (main admin) group.
  router.use(["/settings", "/settings/clear"], (req, res, next) => {
    if (isOwnerA(req.actor)) return next();
    if (!(req.actor?.perms || []).includes("tggroups") || req.actor?.viewer) return res.json({ ...view(req.actor), ok: false, error: "🔒 The Telegram groups are chosen by the main admin. Ask the main admin to switch “Telegram groups” on for you in Manage Admins." });
    req.actor = { ...req.actor, telegramId: String((ctx.ownerIds || [])[0] || "") }; next();
  });
  router.post("/settings", (req, res) => {
    const g = cleanGroup(req.body?.group); if (!g) return res.json({ ok: false, error: "Choose a Telegram group first." });
    const k = keyOf(req.actor), old = db.admins[k] || {};
    if (req.body?.kind === "finish") { db.admins[k] = { ...old, finGroup: g, updatedAt: stamp() }; persist(); return res.json({ ...view(req.actor), message: "✅ Saved. Products finished in the workshop will be posted in " + groupName(g) + "." }); }
    if (req.body?.kind === "sold") { db.admins[k] = { ...old, soldGroup: g, updatedAt: stamp() }; persist(); return res.json({ ...view(req.actor), message: "✅ Saved. Products found in stock and sold to a customer will be posted in " + groupName(g) + "." }); }
    db.admins[k] = { ...old, group: g, updatedAt: stamp() }; persist();
    res.json({ ...view(req.actor), message: "✅ Saved. Products will be sent to " + groupName(g) + "." });
  });
  router.post("/settings/clear", (req, res) => {
    const k = keyOf(req.actor), old = db.admins[k] || {}, kind = req.body?.kind;
    if (kind === "sold") delete old.soldGroup; else if (kind === "finish") delete old.finGroup; else delete old.group;
    if (old.group || old.soldGroup || old.finGroup) db.admins[k] = old; else delete db.admins[k];
    persist(); res.json({ ...view(req.actor), message: kind === "sold" ? "Sold Out group removed." : kind === "finish" ? "Finishing group removed." : "Workshop group removed." });
  });

  router.post("/dialogs", async (req, res) => {
    const acc = accountOf(req.actor);
    if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected, so the group list cannot be shown. Paste the group link instead." });
    try {
      const ds = await acc.client.getDialogs({ limit: 400 });
      const list = ds.filter(d => d.isGroup || d.isChannel).map(d => ({ chat: String(d.id), title: clip(d.title || d.name, 80), forum: !!d.entity?.forum })).filter(x => /^-\d+$/.test(x.chat)).sort((a, b) => Number(b.forum) - Number(a.forum) || a.title.localeCompare(b.title)).slice(0, 250);
      res.json({ ok: true, groups: list });
    } catch (e) { res.json({ ok: false, error: tgFriendly(e) }); }
  });
  async function topicsOf(acc, chat) {
    const { Api } = require("telegram");
    const entity = await resolveTarget(acc, { chat });
    const title = clip(entity.title || entity.firstName || "", 80);
    if (!entity.forum) return { forum: false, title, topics: [] };
    const r = await acc.client.invoke(new Api.channels.GetForumTopics({ channel: entity, offsetDate: 0, offsetId: 0, offsetTopic: 0, limit: 100 }));
    const topics = (r.topics || []).filter(t => t.className === "ForumTopic").map(t => ({ id: Number(t.id), title: clip(t.title, 60), closed: !!t.closed }));
    if (!topics.some(t => t.id === 1)) topics.unshift({ id: 1, title: "General", closed: false });
    return { forum: true, title, topics: topics.sort((a, b) => a.id - b.id) };
  }
  router.post("/topics", async (req, res) => {
    const acc = accountOf(req.actor);
    if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected. Paste a link of the topic instead." });
    const pl = parseTgLink(req.body?.chat); if (!pl) return res.json({ ok: false, error: "This group could not be read." });
    try { res.json({ ok: true, chat: pl.chat, ...(await topicsOf(acc, pl.chat)) }); } catch (e) { res.json({ ok: false, error: tgFriendly(e) }); }
  });
  router.post("/resolve", async (req, res) => { // a pasted link / @username / id → the real group (+ topic when the link has one)
    const raw = String(req.body?.link || "").trim();
    const m = raw.replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, "").split(/[/?#]/).filter(Boolean);
    if (m[0] === "joinchat" || /^\+/.test(m[0] || "")) return res.json({ ok: false, error: "An invite link (t.me/+…) cannot be used. Open the group, long-press any message → Copy link, and paste THAT link — or choose the group from the list." });
    const pl = parseTgLink(raw); if (!pl) return res.json({ ok: false, error: "This is not a Telegram group link, @username or id." });
    const acc = accountOf(req.actor);
    if (!acc?.ready) return res.json({ ok: true, unchecked: true, chat: pl.chat, title: /^-?\d/.test(pl.chat) ? "" : "@" + pl.chat, topic: pl.nums.length >= 2 ? pl.nums[0] : 0, topicTitle: "", forum: null, topics: [] });
    try {
      const t = await topicsOf(acc, pl.chat); let topic = 0, topicTitle = "";
      if (t.forum) { const hit = t.topics.find(x => x.id === (pl.nums[0] || 0)); if (hit) { topic = hit.id > 1 ? hit.id : 0; topicTitle = hit.title; } }
      res.json({ ok: true, chat: pl.chat, title: t.title, topic, topicTitle, forum: t.forum, topics: t.topics });
    } catch (e) { res.json({ ok: false, error: tgFriendly(e) }); }
  });
  router.post("/test", async (req, res) => {
    const kind = req.body?.kind === "sold" ? "sold" : req.body?.kind === "finish" ? "finish" : "work";
    const g = kind === "sold" ? soldGroupOf(req.actor) : kind === "finish" ? finGroupOf(req.actor) : groupOf(req.actor); if (!g) return res.json({ ok: false, error: kind === "sold" ? noSoldGroup : kind === "finish" ? "First choose the finishing group." : noGroup });
    try {
      const text = `<b>AMBAR ${kind === "sold" ? "SOLD OUT" : kind === "finish" ? "FINISHING" : "WORKSHOP"} TEST</b>\nThis group receives products from ${esc(clip(req.actor?.name || "the admin", 60))}.`;
      if (kind === "sold") { const via = await post(req.actor, g, null, text); return res.json({ ok: true, message: "✅ Test message posted in " + groupName(g) + " (sent by " + via + ")." }); }
      // v312: Workshop / Finishing test = the REAL kind of post: the AMBAR bot with the ✅ button, so you can see that every member gets the button
      let st = ""; try { const me = await tg("getMe", {}); const cm = await tg("getChatMember", { chat_id: chatKey(g), user_id: me.id }); st = cm && cm.status; } catch {}
      await botPost(g, null, text + "\n\n👇 Every member of this group should see this button:", { inline_keyboard: [[{ text: kind === "finish" ? "✅ Finished" : "✅ Finished product", callback_data: "ws:n:" }]] });
      const warn = st && st !== "administrator" && st !== "creator" ? " ⚠ The AMBAR bot is only a “" + st + "” there — make it an ADMIN of the group so every member always gets the button." : "";
      res.json({ ok: true, message: "✅ Test post with the ✅ button sent in " + groupName(g) + " by the AMBAR bot. Ask a normal member (not an admin) if they see the button." + warn });
    }
    catch (e) { res.json({ ok: false, error: e.message }); }
  });

  router.post("/send-order", async (req, res) => {
    const o = findOrder(req.body?.id);
    if (!o || !mineOnly(req.actor, o)) return res.json({ ok: false, error: "Order not found." });
    const r = await sendOrder(o, req.actor, { note: req.body?.note, again: !!req.body?.again });
    res.json({ ...view(req.actor), ok: r.ok, code: r.code, error: r.error, message: r.ok ? `✅ Order ${o.orderId || o.id} sent to the workshop group as product ${(r.codes || []).join(", ")}${r.model ? "-" + r.model : ""} (own Product ID). Next: workshop ✅ Finished product → Finishing ✅ Finished → Stock.` : undefined });
  });
  router.post("/sent/reset", (req, res) => { const k = keyOf(req.actor); db.admins[k] = { ...(db.admins[k] || {}), sentFrom: Date.now() }; persist(); res.json({ ...view(req.actor), ok: true, message: "✅ The Sent list now starts from now." }); });
  // ♻️ Restock: a Sold Out product returns to In Stock
  router.post("/restock", (req, res) => {
    const r = typeof R().wsRestock === "function" ? R().wsRestock(String(req.body?.id || ""), clip(req.actor?.name || "Admin", 60)) : { ok: false, error: "Reports is not ready." };
    res.json({ ...view(req.actor), ok: !!r.ok, error: r.error, message: r.ok ? "♻️ Restocked — the product is back In Stock." : undefined });
  });
  // Customer ID → Send to workshop, product IN STOCK: product info + customer info → the Sold Out group (and the product becomes Sold Out)
  router.post("/send-sold", async (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String).slice(0, 30) : [];
    const list = stockList().filter(p => ids.includes(p.id) && p.status === "stock");
    if (!list.length) return res.json({ ...view(req.actor), ok: false, error: "Choose at least one product that is in stock." });
    const r = await sendSold(list, req.actor, String(req.body?.customerId || ""), req.body?.note, req.body?.delivery);
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, message: r.ok ? `✅ ${r.sent} product${r.sent === 1 ? "" : "s"} posted in the Sold Out group, marked Sold Out and written in the customer's info.` + (r.error ? " Not sent: " + r.error : "") : undefined });
  });
  // v188 catalog: save a Standard / Custom model (no sending here)
  const sizesOf = b => { const raw = Array.isArray(b.sizes) ? b.sizes : [b.size]; const out = []; for (const x of raw) { const v = fmtSize(x); if (v && !out.includes(v)) out.push(v); } return out.slice(0, 12); };
  async function savePhotos(list) { // data URLs → saved photo ids (max 6)
    const ids = [];
    for (const d of (Array.isArray(list) ? list : []).filter(Boolean).slice(0, 6)) {
      const buf = photoFromDataUrl(d); const id = buf ? await R().wsSavePhoto(buf) : ""; if (id) ids.push(id);
    }
    return ids;
  }
  const canEditCat = (actor, c) => isOwnerA(actor) || c.key === keyOf(actor);
  const sizeCapsOf = b => { const m = {}, src = b.sizeCaps && typeof b.sizeCaps === "object" ? b.sizeCaps : {}; const clean = {}; for (const k of Object.keys(src)) clean[fmtSize(k)] = clip(src[k], 40); for (const z of sizesOf(b)) if (clean[z]) m[z] = clean[z]; return m; };
  function catFields(b) { return { ptype: clip(b.ptype, 40), size: sizesOf(b)[0] || "", sizes: sizesOf(b), material: clip(b.material, 60), color: clip(b.color, 40), handle: clip(b.handle, 60), capacity: clip(b.capacity, 40), sizeCaps: sizeCapsOf(b), note: clip(b.note, 300) }; }
  // v189: a saved model can have several photos and several measurements
  router.post("/catalog/add", async (req, res) => {
    const b = req.body || {}, kind = b.custom === true || b.custom === "true" ? "custom" : "standard", model = clip(b.model, 40);
    if (!model) return res.json({ ok: false, error: kind === "custom" ? "Type the custom model name." : "Type the product model / name." });
    if (!clip(b.ptype, 40)) return res.json({ ok: false, error: "Choose the product type." });
    if (typeof R().wsSavePhoto !== "function") return res.json({ ok: false, error: "Reports is not ready." });
    let photos = []; try { photos = await savePhotos(Array.isArray(b.photos) ? b.photos : [b.photo]); } catch (e) { return res.json({ ok: false, error: e.message }); }
    db.catalog.push({ id: uid(), kind, model, ...catFields(b), photo: photos[0] || "", photos, at: stamp(), by: clip(req.actor?.name || "Admin", 60), key: keyOf(req.actor) }); // v243: a new Standard / Custom product sits LAST in its list
    if (db.catalog.length > 500) db.catalog.splice(0, db.catalog.length - 500); // (if ever over the limit, the oldest go — never the new one)
    persist(); res.json({ ...view(req.actor), ok: true, message: `✅ ${kind === "custom" ? "Custom model" : "Standard product"} “${model}” saved. Select it to order.` });
  });
  router.post("/catalog/update", async (req, res) => {
    const b = req.body || {}, c = db.catalog.find(x => x.id === String(b.id || "")); if (!c) return res.json({ ...view(req.actor), ok: false, error: "Not found." });
    if (!canEditCat(req.actor, c)) return res.json({ ...view(req.actor), ok: false, error: "Only the one who saved it (or the main admin) can edit it." });
    const model = clip(b.model, 40); if (!model) return res.json({ ...view(req.actor), ok: false, error: "Type the product model / name." });
    if (!clip(b.ptype, 40)) return res.json({ ...view(req.actor), ok: false, error: "Choose the product type." });
    const old = Array.isArray(c.photos) && c.photos.length ? c.photos : (c.photo ? [c.photo] : []);
    const keep = (Array.isArray(b.keepPhotos) ? b.keepPhotos.map(String) : old).filter(x => old.includes(x));
    let added = []; try { added = await savePhotos(b.newPhotos); } catch (e) { return res.json({ ...view(req.actor), ok: false, error: e.message }); }
    const photos = [...keep, ...added].slice(0, 6);
    for (const id of old.filter(x => !photos.includes(x))) { if (typeof R().wsDropPhoto === "function") { try { await R().wsDropPhoto(id); } catch {} } }
    Object.assign(c, { model }, catFields(b), { photo: photos[0] || "", photos });
    persist(); res.json({ ...view(req.actor), ok: true, message: `✅ “${model}” updated. Products already ordered keep their old info.` });
  });
  // v206: hold & move — save the order of the Standard / Custom list (the shown ones take the slots they already had)
  router.post("/catalog/reorder", (req, res) => {
    const ids = Array.isArray(req.body?.ids) ? req.body.ids.map(String) : [], custom = req.body?.custom === true || req.body?.custom === "true";
    const kind = custom ? "custom" : "standard", slots = [], items = [];
    db.catalog.forEach((c, i) => { if (c.kind === kind) { slots.push(i); items.push(c); } });
    const byId = new Map(items.map(c => [c.id, c])), first = ids.map(i => byId.get(i)).filter(Boolean), seen = new Set(first.map(c => c.id));
    const ordered = [...first, ...items.filter(c => !seen.has(c.id))];
    slots.forEach((slot, n) => { db.catalog[slot] = ordered[n]; });
    persist(); res.json({ ...view(req.actor), ok: true });
  });
  router.post("/catalog/delete", async (req, res) => {
    const c = db.catalog.find(x => x.id === String(req.body?.id || "")); if (!c) return res.json({ ...view(req.actor), ok: false, error: "Not found." });
    if (!canEditCat(req.actor, c)) return res.json({ ...view(req.actor), ok: false, error: "Only the one who saved it (or the main admin) can delete it." });
    db.catalog = db.catalog.filter(x => x !== c); persist();
    for (const id of (Array.isArray(c.photos) && c.photos.length ? c.photos : [c.photo]).filter(Boolean)) { if (typeof R().wsDropPhoto === "function") { try { await R().wsDropPhoto(id); } catch {} } }
    res.json({ ...view(req.actor), ok: true, message: "🗑 Deleted from the catalog (products already ordered stay)." });
  });
  // Custom → Standard (the model changes section)
  router.post("/to-standard", (req, res) => {
    const c = db.catalog.find(x => x.id === String(req.body?.id || "") && x.kind === "custom"); if (!c) return res.json({ ...view(req.actor), ok: false, error: "Custom model not found." });
    c.kind = "standard"; persist(); res.json({ ...view(req.actor), ok: true, message: "✅ Moved to Standard." });
  });
  // select a saved model, type the quantity + measurement → products appear in Products → Workshop and are posted to the workshop group
  // v189: choose one or several saved measurements (each with its own quantity) → one workshop post per measurement
  router.post("/catalog/order", async (req, res) => {
    const c = db.catalog.find(x => x.id === String(req.body?.id || "")); if (!c) return res.json({ ...view(req.actor), ok: false, error: "Model not found." });
    let items = Array.isArray(req.body?.items) ? req.body.items : [{ size: req.body?.size, qty: req.body?.qty }];
    items = items.map(x => ({ capacity: clip(x?.capacity, 40), size: fmtSize(x?.size), qty: Math.max(0, Math.min(parseInt(x?.qty, 10) || 0, 20)) })).filter(x => x.qty > 0).slice(0, 12);
    if (!items.length) return res.json({ ...view(req.actor), ok: false, error: "Choose a measurement and type its quantity." });
    if (items.some(x => !x.size)) return res.json({ ...view(req.actor), ok: false, error: "Type the measurement." });
    let sent = 0, err = ""; const codes = [];
    for (const it of items) {
      const r = await orderFromCatalog(c, req.actor, { qty: it.qty, size: it.size, note: req.body?.note, material: req.body?.material, color: req.body?.color, handle: req.body?.handle, capacity: it.capacity, photo: req.body?.photo });
      if (r.ok) { sent += r.sent; codes.push(...r.codes); } else { err = r.error; break; }
    }
    res.json({ ...view(req.actor), ok: sent > 0, error: sent ? "" : err, warning: sent && err ? "Some were not sent: " + err : "", message: sent ? `✅ ${sent} product${sent === 1 ? "" : "s"} (${codes.join(", ")}) sent to the workshop group and added to Products → Workshop.` : undefined });
  });
  // v203: choose several saved models, adjust each one's measurements / quantities, review everything, then send ALL in one go (one workshop post per measurement, as before)
  router.post("/catalog/order-many", async (req, res) => {
    const list = (Array.isArray(req.body?.orders) ? req.body.orders : []).slice(0, 30);
    if (!list.length) return res.json({ ...view(req.actor), ok: false, error: "Choose at least one product." });
    let sent = 0; const codes = [], errs = [], done = [];
    for (let oi = 0; oi < list.length; oi++) {
      const o = list[oi];
      const c = db.catalog.find(x => x.id === String(o?.id || ""));
      if (!c) { errs.push("A model was not found."); continue; }
      const items = (Array.isArray(o.items) ? o.items : []).map(x => ({ capacity: clip(x?.capacity, 40), size: fmtSize(x?.size), qty: Math.max(0, Math.min(parseInt(x?.qty, 10) || 0, 20)) })).filter(x => x.qty > 0).slice(0, 12);
      if (!items.length) continue;
      if (items.some(x => !x.size)) { errs.push(c.model + ": type the measurement."); continue; }
      let all = true; // v216: each prepared product carries its own material / colour / handle / note
      const note = o.note != null ? o.note : req.body?.note, std = c.kind !== "custom";
      for (const it of items) {
        const r = await orderFromCatalog(c, req.actor, { qty: it.qty, size: it.size, note, capacity: it.capacity, photo: o.photo, ...(std ? { material: o.material, color: o.color, handle: o.handle } : {}) });
        if (r.ok) { sent += r.sent; codes.push(...r.codes); } else { all = false; errs.push(c.model + ": " + (r.error || "not sent")); break; }
      }
      if (all) done.push(oi);
    }
    res.json({ ...view(req.actor), ok: sent > 0, done, error: sent ? "" : (errs[0] || "Type a quantity for at least one measurement."), warning: sent && errs.length ? "Some were not sent: " + errs.join(" · ") : "", message: sent ? `✅ ${sent} product${sent === 1 ? "" : "s"} (${codes.join(", ")}) sent to the workshop group in one go.` : undefined });
  });
  // v294: the exact workshop message(s) a prepared product will produce — nothing is created or sent
  router.post("/catalog/preview", (req, res) => {
    const list = (Array.isArray(req.body?.orders) ? req.body.orders : []).slice(0, 30), by = clip(req.actor?.name || "Admin", 60), pool = new Map(), out = [];
    const take = (pt, n) => { if (!pool.has(pt)) pool.set(pt, peekIds(60, pt)); const a = pool.get(pt); return a.splice(0, n); };
    for (const o of list) {
      const c = db.catalog.find(x => x.id === String(o?.id || "")), msgs = [];
      if (c) {
        const std = c.kind !== "custom", items = (Array.isArray(o.items) ? o.items : []).map(x => ({ capacity: clip(x?.capacity, 40), size: fmtSize(x?.size), qty: Math.max(0, Math.min(parseInt(x?.qty, 10) || 0, 20)) })).filter(x => x.qty > 0).slice(0, 12);
        for (const it of items) {
          const measure = it.size || c.size, cap = it.capacity || (c.sizeCaps || {})[measure] || c.capacity || "";
          const info = { model: c.model, ptype: c.ptype, desc: measure, material: std ? (clip(o.material, 60) || c.material) : c.material, color: std ? (clip(o.color, 40) || c.color) : c.color, handle: std ? (clip(o.handle, 60) || c.handle) : c.handle, capacity: cap, note: clip(o.note, 300) || c.note, custom: !c || c.kind === "custom" };
          const codes = take(c.ptype || "", it.qty); while (codes.length < it.qty) codes.push("—");
          msgs.push(batchCaption({ stage: "workshop", info, by, pieces: codes.map(code => ({ code })) }));
        }
      }
      out.push(msgs);
    }
    res.json({ ok: true, previews: out });
  });
  router.post("/product/finish", (req, res) => { const r = typeof R().wsFinish === "function" ? R().wsFinish(String(req.body?.id || ""), clip(req.actor?.name, 60)) : { ok: false, error: "Reports is not ready." }; res.json({ ...view(req.actor), ok: !!r.ok, error: r.error, message: r.ok ? `✅ ${r.code} is now in Stock.` : undefined }); });
  router.post("/product/sold", async (req, res) => { // v189: a product is never Sold Out without its customer
    const cust = customerById(req.body?.customerId); if (!cust) return res.json({ ...view(req.actor), ok: false, error: "First choose the customer this product is sold to." });
    const by = clip(req.actor?.name, 60), id = String(req.body?.id || ""), p = allProducts().find(x => x.id === id);
    const r = R().wsSoldOut(id, by, clip(cust.name, 60) + " (ID " + clip(cust.id, 20) + ")");
    if (r.ok && !r.already) applyDelivery([id], req.body?.delivery, by);
    if (r.ok && !r.already && typeof ctx.onSold === "function") { Promise.resolve().then(() => ctx.onSold(cust.id, (p?.code || r.code) + (p?.model ? "-" + p.model : ""), by)).catch(() => {}); }
    res.json({ ...view(req.actor), ok: !!r.ok, error: r.error, message: r.ok ? `✅ ${r.code} marked Sold Out to ${clip(cust.name, 60)}.` : undefined });
  });
  router.post("/product/delete", async (req, res) => {
    if (!isOwnerA(req.actor)) return res.json({ ...view(req.actor), ok: false, error: "Only the main admin can delete a product." });
    const r = await R().wsOp("/product/delete", { id: String(req.body?.id || "") }, req.actor);
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, message: r.ok ? "🗑 Product deleted." : undefined });
  });
  // v353: ORDER → PRODUCT LINK. After the customer CONFIRMS an order, the admin links it to a product that is in Stock, Finishing or Workshop.
  // The product becomes that order's product and takes the order's info (measurement, material, color, handle, note) — the admin ticks what changes.
  const norm = v => String(v == null ? "" : v).toLowerCase().replace(/\s+/g, " ").trim();
  const orderNote = o => [o.style && "Style: " + clip(o.style, 40), o.design && "Design: " + clip(o.design, 40), o.door && "Door: " + clip(o.door, 40), o.partition && "Partition: " + clip(o.partition, 40), o.drawer && "Drawer: " + clip(o.drawer, 40), o.additionalFeatures && "Extra: " + clip(o.additionalFeatures, 80)].filter(Boolean).join(" · ");
  const orderWants = o => ({ desc: fmtSize(sizeOfOrder(o)), material: clip(o.material, 60), color: clip(o.color, 40), handle: clip(o.handle, 60), note: clip(orderNote(o), 300) });
  const LINK_LABELS = { desc: "📐 Measurement", material: "🧱 Material", color: "🎨 Color", handle: "🔧 Handle", note: "📝 Note" };
  const orderRefOf = o => clip(o.orderId || o.id, 60);
  const stageOfProduct = p => p.status === "stock" ? "stock" : p.stage === "finishing" ? "finishing" : "workshop";
  function linkScore(o, p) {
    let s = 0;
    if (norm(o.product) && norm(o.product) === norm(p.ptype)) s += 4;
    if (norm(o.productModel || o.modelCode) && norm(o.productModel || o.modelCode) === norm(p.model)) s += 3;
    const w = orderWants(o); if (w.desc && fmtSize(p.desc) === w.desc) s += 3;
    if (w.color && norm(w.color) === norm(p.color)) s++; if (w.material && norm(w.material) === norm(p.material)) s++; if (w.handle && norm(w.handle) === norm(p.handle)) s++;
    return s;
  }
  const linkedOf = o => allProducts().filter(p => (Array.isArray(o.productIds) ? o.productIds : []).includes(p.id) || (p.orderRef && p.orderRef === orderRefOf(o) && /CUS|ORD/i.test(String(p.orderType || "")))).map(p => ({ ...compactProduct(p), stageName: stageOfProduct(p), unlinkable: (o.linkedProductIds || []).includes(p.id) && p.status !== "sold" }));
  app.get("/api/workshop/order-link/:id", requireAccess, (req, res) => {
    if (!hasPerm(req.actor, "workshop")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Workshop section." });
    const o = findOrder(req.params.id); if (!o) return res.json({ ok: false, error: "Order not found." });
    { const blk = typeof ctx.orderLinkBlock === "function" ? ctx.orderLinkBlock(o) : ""; if (blk) return res.json({ ok: false, blocked: blk, error: "🔒 " + blk + " — this order cannot be linked to a product." }); } // v357
    const ref = orderRefOf(o), wants = orderWants(o);
    const cand = allProducts().filter(p => (p.status === "stock" || p.status === "workflow") && !(/CUS|ORD/i.test(String(p.orderType || "")) && p.orderRef))
      .map(p => ({ ...compactProduct(p), stageName: stageOfProduct(p), score: linkScore(o, p) })).sort((a, b) => b.score - a.score || (a.stageName === "stock" ? -1 : 1)).slice(0, 200)
      .map(p => ({ ...p, changes: Object.keys(LINK_LABELS).map(k => ({ k, label: LINK_LABELS[k], from: clip(p[k], 160), to: wants[k] })).filter(c => c.to && (k => k === "desc" ? fmtSize(c.from) !== c.to : c.to !== c.from)(c.k)) }));
    res.json({ ok: true, order: { id: o.id, orderId: ref, status: clip(o.status, 20), confirmed: o.status === "Confirmed", product: clip(o.product, 80), customerName: clip(customerOfOrder(o)?.name || o.customerName, 60), wants }, labels: LINK_LABELS, linked: linkedOf(o), candidates: cand,
      can: { link: canDo(req.actor, "workshop", "order") && !req.actor?.viewer } });
  });
  app.post("/api/workshop/order-link", requireAccess, express.json({ limit: "100kb" }), async (req, res) => {
    if (!hasPerm(req.actor, "workshop")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Workshop section." });
    if (req.actor?.viewer) return res.status(403).json({ ok: false, code: "VIEW_ONLY", error: "👁 You are a view-only admin." });
    if (!canDo(req.actor, "workshop", "order")) return res.status(403).json({ ok: false, code: "NO_RIGHT", error: NO_RIGHT });
    const o = findOrder(req.body?.orderId), pid = String(req.body?.productId || ""), by = clip(req.actor?.name || "Admin", 60);
    if (!o) return res.json({ ok: false, error: "Order not found." });
    if (o.status === "Rejected") return res.json({ ok: false, error: "The customer REJECTED this order, so it cannot be linked to a product." });
    { const blk = typeof ctx.orderLinkBlock === "function" ? ctx.orderLinkBlock(o) : ""; if (blk) return res.json({ ok: false, error: "🔒 " + blk + " — this order cannot be linked to a product." }); } // v357 // v356: Pending / Follow-up orders can be linked too
    const p = allProducts().find(x => x.id === pid); if (!p) return res.json({ ok: false, error: "Product not found." });
    const want = orderWants(o), ticked = new Set((Array.isArray(req.body?.fields) ? req.body.fields : []).map(String)), patch = {};
    for (const k of Object.keys(LINK_LABELS)) if (ticked.has(k) && want[k]) patch[k] = want[k];
    const cust = customerOfOrder(o), who = clip(cust?.name || o.customerName, 60) + (cust?.id ? " (ID " + clip(cust.id, 20) + ")" : "");
    const r = R().wsLinkOrder(pid, orderRefOf(o), patch, by, who); if (!r.ok) return res.json({ ok: false, error: r.error });
    // the order now knows its product
    o.productIds = [...new Set([...(o.productIds || []), pid])]; o.linkedProductIds = [...new Set([...(o.linkedProductIds || []), pid])];
    o.productCodes = [...new Set([...(o.productCodes || []), p.code])]; o.productId = o.productId || p.code; o.modelCode = o.modelCode || p.model || "";
    o.workshopSent = o.workshopSent || { at: stamp(), ts: Date.now(), by, count: 1, codes: [p.code], assigned: true };
    o.productLinks = [...(o.productLinks || []).filter(x => x.id !== pid), { id: pid, code: p.code, from: stageOfProduct(p), at: stamp(), by, changed: r.changed }].slice(-20);
    try { if (typeof ctx.saveOrder === "function") await ctx.saveOrder(o); } catch (e) { console.warn("Workshop: order link not saved:", e.message); }
    // the Workshop / Finishing posts and the driver post follow the new info
    let sync = { n: 0, warn: "" };
    if (r.changed.length) {
      try { sync = await syncPostsFromProduct(pid, {}, req.actor, true); } catch (e) { sync.warn = clip(e?.message || e, 160); }
      if (typeof ctx.onProductEdited === "function") { try { const d = await ctx.onProductEdited(pid); if (d?.n) sync.n += d.n; if (d?.warn && !sync.warn) sync.warn = d.warn; } catch {} }
    }
    log(req.actor, "link", p.model || p.ptype || "Product", p.code, who, true, "→ order " + orderRefOf(o));
    const where = { stock: "Stock", finishing: "Finishing", workshop: "Workshop" }[stageOfProduct(p)];
    res.json({ ok: true, code: p.code, stage: where, changed: r.changed, warning: sync.warn || "", message: `✅ Order ${orderRefOf(o)} linked to ${p.code}${p.model ? "-" + p.model : ""} (${where}).` + (r.changed.length ? ` ${r.changed.length} detail${r.changed.length === 1 ? "" : "s"} of the product changed` + (sync.n ? ` · ${sync.n} Telegram post${sync.n === 1 ? "" : "s"} updated` : "") + "." : " The product already matched the order.") });
  });
  app.post("/api/workshop/order-unlink", requireAccess, express.json({ limit: "100kb" }), async (req, res) => {
    if (!hasPerm(req.actor, "workshop")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Workshop section." });
    if (req.actor?.viewer) return res.status(403).json({ ok: false, code: "VIEW_ONLY", error: "👁 You are a view-only admin." });
    if (!canDo(req.actor, "workshop", "order")) return res.status(403).json({ ok: false, code: "NO_RIGHT", error: NO_RIGHT });
    const o = findOrder(req.body?.orderId), pid = String(req.body?.productId || ""), by = clip(req.actor?.name || "Admin", 60);
    if (!o) return res.json({ ok: false, error: "Order not found." });
    if (!(o.linkedProductIds || []).includes(pid)) return res.json({ ok: false, error: "This product was not linked from the order screen, so it cannot be unlinked here." });
    const r = R().wsUnlinkOrder(pid, orderRefOf(o), by); if (!r.ok) return res.json({ ok: false, error: r.error });
    o.linkedProductIds = (o.linkedProductIds || []).filter(x => x !== pid); o.productIds = (o.productIds || []).filter(x => x !== pid);
    o.productCodes = (o.productCodes || []).filter(c => c !== r.code); if (o.productId === r.code) o.productId = o.productCodes[0] || ""; o.productLinks = (o.productLinks || []).filter(x => x.id !== pid);
    if (o.workshopSent && o.workshopSent.assigned && !o.productIds.length) delete o.workshopSent;
    try { if (typeof ctx.saveOrder === "function") await ctx.saveOrder(o); } catch (e) { console.warn("Workshop: order unlink not saved:", e.message); }
    let sync = { n: 0, warn: "" };
    try { sync = await syncPostsFromProduct(pid, {}, req.actor, true); } catch (e) { sync.warn = clip(e?.message || e, 160); }
    if (typeof ctx.onProductEdited === "function") { try { await ctx.onProductEdited(pid); } catch {} }
    log(req.actor, "link", "Unlinked", r.code, "", true, "✕ order " + orderRefOf(o));
    res.json({ ok: true, warning: sync.warn || "", message: `↩ ${r.code} unlinked from order ${orderRefOf(o)}` + (r.restored ? " — its old info was put back." : ".") });
  });
  app.get("/api/workshop-version", (req, res) => res.json({ ok: true, workshop: "v327" }));

  // v187 Products page (Home → beside Stock view): Workshop · Stock · Sold Out products with ALL their info.
  // Viewing: Stock view / Reports / Workshop access. Advancing and restocking: Workshop or Reports access (view-only admins are blocked by requireAccess).
  const productsView = () => {
    const all = allProducts(), keep = st => all.filter(p => p.status === st).map(p => ({ ...compactProduct(p), ptype: p.ptype, category: p.category, location: p.location, priority: p.priority, orderType: p.orderType, orderRef: p.orderRef, salesName: p.salesName, deliveryDate: p.deliveryDate, added: p.added, finished: p.finished, stage: p.stage, soldInfo: p.sold }));
    const rk = new Map(db.porder.map((id, i) => [id, i])), rank = a => a.map(p => rk.has(p.id) ? { ...p, rank: rk.get(p.id) } : p).sort((a, b) => (a.rank === undefined ? 1e9 : a.rank) - (b.rank === undefined ? 1e9 : b.rank));
    const wf = rank(keep("workflow")), w = wf.filter(p => p.stage !== "finishing"), fi = wf.filter(p => p.stage === "finishing"), st = rank(keep("stock")), so = rank(keep("sold")); // v234: Workshop → Finishing → Stock → Sold
    return { ok: true, now: nowEth(), counts: { workshop: w.length, finishing: fi.length, stock: st.length, sold: so.length }, workshop: w, finishing: fi, stock: st, sold: so };
  };
  app.get("/api/products", requireAccess, (req, res) => res.json({ ...productsView(), can: { advance: canDo(req.actor, "products", "advance"), sold: canDo(req.actor, "products", "sold") } }));
  app.post("/api/products/advance", requireAccess, express.json({ limit: "1mb" }), async (req, res) => {
    if (!hasPerm(req.actor, "products")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Products section. Ask them to turn it on in Manage Admins." });
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).map(x => String(x || "")).filter(Boolean).slice(0, 200);
    if (!ids.length) return res.json({ ...productsView(), ok: false, error: "Choose at least one product." });
    if (typeof R().wsAdvance !== "function") return res.json({ ...productsView(), ok: false, error: "Reports is not ready." });
    const by = clip(req.actor?.name || "Admin", 60), byId = new Map(allProducts().map(p => [p.id, p]));
    // v191: moving to Stock needs "advance"; Sold / Restock needs "sold" (chosen per admin)
    // v309: ✅ Finished (Workshop → Finishing, Finishing → Stock) is open to EVERY member, like the Telegram buttons; everything else keeps its rights
    if (req.actor?.viewer && !ids.every(id => byId.get(id)?.status === "workflow")) return res.status(403).json({ ...productsView(), ok: false, code: "VIEW_ONLY", error: "👁 You are a view-only admin: you can only press ✅ Finished." });
    if (ids.some(id => ["stock", "sold"].includes(byId.get(id)?.status)) && !canDo(req.actor, "products", "sold")) return res.status(403).json({ ...productsView(), ok: false, error: NO_RIGHT });
    // v189: Stock → Sold Out needs the customer first (the customer is attached to the product and the sale is written in the customer's info)
    const selling = ids.filter(id => byId.get(id)?.status === "stock");
    let cust = null, who = "";
    if (selling.length) {
      cust = customerById(req.body?.customerId);
      if (!cust) return res.json({ ...productsView(), ok: false, error: "First choose the customer this product is sold to." });
      who = clip(cust.name, 60) + " (ID " + clip(cust.id, 20) + ")";
    }
    let done = 0, err = ""; const soldNames = [];
    // v234: Workshop → Finishing (posted in the FINISHING Telegram group, linked like the Telegram button) · Finishing → Stock
    const toFin = ids.filter(id => { const p = byId.get(id); return p && p.status === "workflow" && p.stage !== "finishing"; });
    const movedFin = new Set();
    if (toFin.length) {
      const groups = new Map();
      for (const id of toFin) { const p = byId.get(id), k = [p.model, p.ptype, p.desc, p.material, p.color, p.handle, p.capacity, p.custom, (db.jobs[id] || {}).order || ""].join("|"); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); }
      for (const list of groups.values()) {
        const p = list[0], jo = (db.jobs[p.id] || {}).order, info = { model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, custom: !!p.custom, photo: p.photo || "", ...(jo ? { order: true, orderId: jo } : {}) };
        const r = await sendToFinishing(info, list.map(x => ({ id: x.id, code: x.code })), by, keyOf(req.actor), finGroupOf(req.actor));
        if (r.ok) { done += list.length; list.forEach(x => movedFin.add(x.id)); } else if (!err) err = r.error;
      }
    }
    for (const id of ids) {
      if (movedFin.has(id) || toFin.includes(id)) continue;
      const wasStock = byId.get(id)?.status === "stock", r = R().wsAdvance(id, by, wasStock ? who : undefined);
      if (r.ok && !r.already && byId.get(id)?.status === "workflow" && db.jobs[id]) { db.jobs[id].stage = "done"; db.jobs[id].doneBy = by; db.jobs[id].doneAt = stamp(); }
      if (r.ok && !r.already) { done++; if (wasStock) { const p = byId.get(id); soldNames.push((p.code || "") + (p.model ? "-" + p.model : "")); } } else if (!r.ok && !err) err = r.error || "Could not advance.";
    }
    if (cust && soldNames.length) { const nowSold = new Set(allProducts().filter(p => p.status === "sold").map(p => p.id)); applyDelivery(selling.filter(id => nowSold.has(id)), req.body?.delivery, by); } // v194
    if (cust && soldNames.length && typeof ctx.onSold === "function") { Promise.resolve().then(() => ctx.onSold(cust.id, soldNames.join(", "), by)).catch(e => console.warn("Products: customer info not updated:", e.message)); }
    const word = { workshop: "sent to Finishing (posted in the Finishing group)", finishing: "finished — now in Stock", stock: "marked Sold Out" + (cust ? " to " + clip(cust.name, 60) : ""), sold: "restocked (back In Stock)" }[String(req.body?.from || "")] || "advanced";
    res.json({ ...productsView(), ok: done > 0, error: done ? "" : err, warning: done && err ? "Done for " + done + ", but: " + err : "", message: done ? `✅ ${done} product${done === 1 ? "" : "s"} ${word}.` : undefined });
  });
  // v236: ↩ BACK one step (Sold → Stock · Stock → Finishing · Finishing → Workshop). The Telegram post is made again in the group of the section the product returns to.
  app.post("/api/products/back", requireAccess, express.json({ limit: "1mb" }), async (req, res) => {
    if (!hasPerm(req.actor, "products")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Products section. Ask them to turn it on in Manage Admins." });
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).map(x => String(x || "")).filter(Boolean).slice(0, 200);
    if (!ids.length) return res.json({ ...productsView(), ok: false, error: "Choose at least one product." });
    if (typeof R().wsBack !== "function") return res.json({ ...productsView(), ok: false, error: "Reports is not ready." });
    const by = clip(req.actor?.name || "Admin", 60), byId = new Map(allProducts().map(p => [p.id, p]));
    if (ids.some(id => byId.get(id)?.status === "sold") && !canDo(req.actor, "products", "sold")) return res.status(403).json({ ...productsView(), ok: false, error: NO_RIGHT });
    if (ids.some(id => byId.get(id)?.status !== "sold") && !canDo(req.actor, "products", "advance")) return res.status(403).json({ ...productsView(), ok: false, error: NO_RIGHT });
    let done = 0, err = ""; const toFin = [], toWork = [];
    for (const id of ids) { const r = R().wsBack(id, by); if (r.ok) { done++; if (r.to === "finishing") toFin.push(id); else if (r.to === "workshop") toWork.push(id); if (r.to !== "stock" && db.jobs[id]) db.jobs[id].stage = r.to; } else if (!err) err = r.error || "Could not move back."; }
    persist();
    const post = async (idList, fn) => { // one Telegram post per model
      const gr = new Map(); for (const p of allProducts().filter(x => idList.includes(x.id))) { const k = [p.model, p.ptype, p.desc, p.material, p.color, p.handle, p.capacity, p.custom].join("|"); if (!gr.has(k)) gr.set(k, []); gr.get(k).push(p); }
      for (const l of gr.values()) { const p = l[0], info = { model: p.model, ptype: p.ptype, desc: p.desc, material: p.material, color: p.color, handle: p.handle, capacity: p.capacity, note: p.note, custom: !!p.custom, photo: p.photo || "" }; const r = await fn(info, l.map(x => ({ id: x.id, code: x.code }))); if (!r.ok && !err) err = "Moved, but not posted in Telegram: " + r.error; }
    };
    await post(toWork, (info, pcs) => sendToWorkshop(info, pcs, by, keyOf(req.actor), finGroupOf(req.actor), groupOf(req.actor)));
    await post(toFin, (info, pcs) => sendToFinishing(info, pcs, by, keyOf(req.actor), finGroupOf(req.actor)));
    const word = { finishing: "moved back to Workshop (posted in the Workshop group)", stock: "moved back to Finishing (posted in the Finishing group)", sold: "moved back to Stock" }[String(req.body?.from || "")] || "moved back";
    res.json({ ...productsView(), ok: done > 0, error: done ? "" : err, warning: done && err ? err : "", message: done ? `↩ ${done} product${done === 1 ? "" : "s"} ${word}.` : undefined });
  });
  // v315: ✏️ edit a product's details and photo (Products page, every stage). The Product ID is never changed.
  app.post("/api/products/edit", requireAccess, express.json({ limit: "4mb" }), async (req, res) => {
    if (!hasPerm(req.actor, "products")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Products section." });
    if (typeof R().wsEditProduct !== "function") return res.json({ ...productsView(), ok: false, error: "Reports is not ready." });
    const b = req.body || {}, r = await R().wsEditProduct(String(b.id || ""), b, clip(req.actor?.name || "Admin", 60));
    // v332: the Workshop / Finishing posts that hold this product follow the edit (photo + details), like Workshop → ✏️ Edit
    let sync = { n: 0, warn: "" };
    if (r.ok) { try { sync = await syncPostsFromProduct(String(b.id || ""), b, req.actor); } catch (e) { sync.warn = clip(e?.message || e, 160); } }
    if (r.ok && typeof ctx.onProductEdited === "function") { try { const d = await ctx.onProductEdited(String(b.id || "")); if (d?.n) sync.n += d.n; if (d?.warn && !sync.warn) sync.warn = d.warn; } catch {} } // v352: the driver post follows too
    res.json({ ...productsView(), ok: !!r.ok, error: r.error || "", warning: sync.warn || "", message: r.ok ? `✅ ${r.code} saved` + (sync.n ? ` · ${sync.n} post${sync.n === 1 ? "" : "s"} updated in the Workshop / Finishing group${sync.n === 1 ? "" : "s"}` : "") + "." : undefined });
  });
  // v189: 🗑 delete products from the Products page (main admin only)
  // v209: hold & move on the Products page — the order is saved for everyone
  app.post("/api/products/reorder", requireAccess, express.json({ limit: "1mb" }), (req, res) => {
    if (!hasPerm(req.actor, "products")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Products section." });
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(x => String(x || "")).filter(Boolean).slice(0, 1500), set = new Set(ids);
    db.porder = [...ids, ...db.porder.filter(id => !set.has(id))].slice(0, 3000);
    persist(); res.json({ ok: true });
  });
  app.post("/api/products/delete", requireAccess, express.json({ limit: "1mb" }), async (req, res) => {
    if (!isOwnerA(req.actor)) return res.json({ ...productsView(), ok: false, error: "Only the main admin can delete a product." });
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : [req.body?.id]).map(x => String(x || "")).filter(Boolean).slice(0, 200);
    if (!ids.length) return res.json({ ...productsView(), ok: false, error: "Choose at least one product." });
    let n = 0, err = "";
    for (const id of ids) { const r = await R().wsOp("/product/delete", { id }, req.actor); if (r.ok) { n++; delete db.jobs[id]; delete db.psent[id]; } else if (!err) err = r.error || "Could not delete."; }
    persist();
    res.json({ ...productsView(), ok: n > 0, error: n ? "" : err, warning: n && err ? "Deleted " + n + ", but: " + err : "", message: n ? `🗑 ${n} product${n === 1 ? "" : "s"} deleted.` : undefined });
  });
  // v189: the customer list for "Sold → choose the customer"
  app.get("/api/products/customers", requireAccess, (req, res) => {
    if (!hasPerm(req.actor, "products")) return res.status(403).json({ ok: false, error: "The main admin has not given you the Products section." });
    const q = clip(req.query.q, 60).toLowerCase();
    const list = customers().filter(c => !q || [c.id, c.name, c.phone, c.username, c.location].join(" ").toLowerCase().includes(q)).slice().sort((a, b) => Number(b.seq || 0) - Number(a.seq || 0)).slice(0, 40);
    res.json({ ok: true, customers: list.map(c => ({ id: clip(c.id, 20), name: clip(c.name, 60), phone: clip(c.phone, 30), location: clip(c.location, 80), username: clip(c.username, 40), status: clip(c.customerStatus, 30) })) });
  });

  // Home → Stock view: every in-stock product with all its info (any assigned admin may look)
  app.get("/api/stock", requireAccess, (req, res) => {
    const items = stockList().filter(p => p.status === "stock");
    res.json({ ok: true, now: nowEth(), total: items.length, items });
  });

  // v351: Stock view → 📤 Share. The selected in-stock products go to the chosen customers FROM THE ADMIN'S OWN TELEGRAM ACCOUNT (never the bot):
  // every product is its OWN message — one photo + its details (Product ID, model, type, measurement, handle, color, material, shoe capacity …). Never an album.
  const shareJobs = new Map();
  const shareBusy = () => [...shareJobs.values()].some(j => !j.finished);
  const shareView = j => ({ id: j.id, total: j.total, done: j.done, finished: j.finished, sentMsgs: j.sentMsgs, results: j.results });
  const shareErr = e => {
    const m = String(e?.errorMessage || e?.message || e || "");
    if (/FLOOD_WAIT|PEER_FLOOD|SLOWMODE/i.test(m)) return "Telegram asked to slow down (too many messages). Wait a while and send to fewer customers at a time.";
    if (/USER_PRIVACY|PRIVACY/i.test(m)) return "This customer's privacy settings do not allow messages from you.";
    if (/not on Telegram|USERNAME_NOT_OCCUPIED|No user has|Cannot find any entity|Could not find the input entity/i.test(m)) return "Customer not found on Telegram. Check the @username or phone number in Customer ID.";
    if (/AUTH_KEY|SESSION_REVOKED|USER_DEACTIVATED/i.test(m)) return "Your Telegram login expired. Connect your Telegram account again.";
    return m.slice(0, 220) || "Could not send.";
  };
  const shareText = p => {
    const row = (l, v) => (clip(v, 200) ? `▪ ${l} — <b>${esc(clip(v, 200))}</b>` : "");
    const rows = [row("Product ID", p.code), row("Type", p.ptype), row("Measurement", fmtSize(p.desc)), row("Handle", p.handle), row("Color", p.color), row("Material", p.material), row("Shoe capacity", p.capacity), row("Note", p.note)].filter(Boolean);
    const title = clip(p.model || p.ptype || p.code, 80);
    return ["<b>AMBAR FURNITURE</b>", `<b>${esc(title)}</b>`, rows.join("\n")].filter(Boolean).join("\n\n");
  };
  async function shareOne(account, entity, p) {
    const { CustomFile } = require("telegram/client/uploads");
    let buf = null;
    try { if (p.photo && typeof R().wsPhotoBuf === "function") buf = await R().wsPhotoBuf(p.photo); } catch {}
    const text = shareText(p), vis = text.replace(/<[^>]+>/g, "").replace(/&amp;|&lt;|&gt;/g, "x");
    if (!buf) { await account.client.sendMessage(entity, { message: text.slice(0, 4000), parseMode: "html" }); return; }
    const file = new CustomFile(`${clip(p.code, 20) || "product"}.jpg`, buf.length, "", buf);
    if (vis.length <= 1000) { await account.client.sendFile(entity, { file, caption: text, parseMode: "html", forceDocument: false }); return; }
    await account.client.sendFile(entity, { file, caption: `<b>${esc(clip(p.model || p.ptype || p.code, 80))}</b>`, parseMode: "html", forceDocument: false });
    await wait(700); await account.client.sendMessage(entity, { message: text.slice(0, 4000), parseMode: "html" });
  }
  async function shareRun(job, account, items, custs, note) {
    try {
      for (const c of custs) {
        const r = { name: c.name, ok: false, sent: 0, error: "" };
        try {
          let entity, last;
          for (const rec of [{ telegramUsername: c.username, phone: c.phone, customerName: c.name }, c.additionalPhone ? { telegramUsername: "", phone: c.additionalPhone, customerName: c.name } : null]) {
            if (!rec) continue; try { entity = await ctx.resolveUser(account.client, rec); break; } catch (e) { last = e; }
          }
          if (!entity) throw last || new Error("Customer not found on Telegram.");
          if (note) { await account.client.sendMessage(entity, { message: esc(note), parseMode: "html" }); await wait(900); } // your message goes ONCE, before the products
          for (const p of items) { await shareOne(account, entity, p); r.sent++; job.sentMsgs++; await wait(1300 + Math.random() * 700); } // each product = its own message
          r.ok = true;
        } catch (e) {
          r.error = shareErr(e);
          if (/slow down|login expired/i.test(r.error)) { job.results.push(r); job.done++; for (const rest of custs.slice(job.done)) { job.results.push({ name: rest.name, ok: false, sent: 0, error: "Not sent — " + r.error }); job.done++; } break; }
        }
        job.results.push(r); job.done++;
        if (job.done < custs.length) await wait(2500 + Math.random() * 1500);
      }
    } catch (e) { console.warn("Stock share crashed:", e.message); }
    job.finished = true;
    setTimeout(() => shareJobs.delete(job.id), 60 * 60 * 1000).unref?.();
  }
  // the customers a product can be shared with (they need a @username or a phone number so the admin's own account can find them on Telegram)
  app.get("/api/stock/customers", requireAccess, (req, res) => {
    const q = clip(req.query.q, 60).toLowerCase();
    const list = customers().filter(c => !q || [c.id, c.name, c.phone, c.username].join(" ").toLowerCase().includes(q)).slice().sort((a, b) => Number(b.seq || 0) - Number(a.seq || 0)).slice(0, 60)
      .map(c => ({ id: clip(c.id, 20), name: clip(c.name, 60) || "Customer", phone: clip(c.phone, 30), username: clip(c.username, 40), reach: !!(clip(c.username, 40) || String(c.phone || "").replace(/\D/g, "").length >= 8) }));
    const acc = typeof ctx.accountFor === "function" ? ctx.accountFor(req.actor) : null;
    res.json({ ok: true, customers: list, account: { connected: !!acc?.ready } });
  });
  app.post("/api/stock/share", requireAccess, express.json({ limit: "100kb" }), async (req, res) => {
    try {
      if (shareBusy()) return res.json({ ok: false, error: "A send is still running. Wait until it finishes." });
      const b = req.body || {};
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))], cids = [...new Set((Array.isArray(b.customerIds) ? b.customerIds : []).map(String))];
      if (!ids.length) return res.json({ ok: false, error: "Select at least one product." });
      if (ids.length > 20) return res.json({ ok: false, error: "Select at most 20 products for one send." });
      const acc = typeof ctx.accountFor === "function" ? ctx.accountFor(req.actor) : null;
      if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected. Connect it first (Quick → Connect Telegram). Products are never sent by the bot." });
      const stock = new Map(stockList().filter(p => p.status === "stock").map(p => [String(p.id), p]));
      const items = ids.map(id => stock.get(id)).filter(Boolean);
      if (!items.length) return res.json({ ok: false, error: "The selected products are no longer in stock." });
      const all = new Map(customers().map(c => [String(c.id), c]));
      const custs = cids.map(id => all.get(id)).filter(Boolean).map(c => ({ name: clip(c.name, 80) || "Customer", username: clip(c.username, 40), phone: clip(c.phone, 30), additionalPhone: clip(c.additionalPhone, 30) }));
      const have = new Set(custs.map(c => c.username.replace(/^@/, "").toLowerCase()).filter(Boolean));
      for (const u of [...new Set((Array.isArray(b.usernames) ? b.usernames : []).map(x => String(x || "").trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "")))]) if (/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) && !have.has(u.toLowerCase())) custs.push({ name: "@" + u, username: "@" + u, phone: "", additionalPhone: "" });
      if (!custs.length) return res.json({ ok: false, error: "Select at least one customer or type a @username." });
      if (custs.length > 10) return res.json({ ok: false, error: "Select at most 10 customers for one send." });
      const job = { id: uid(), total: custs.length, done: 0, sentMsgs: 0, results: [], finished: false };
      shareJobs.set(job.id, job);
      shareRun(job, acc, items, custs, clip(b.note, 400)); // background; the page polls GET /api/stock/share/:id
      res.json({ ok: true, job: shareView(job), products: items.length });
    } catch (e) { res.json({ ok: false, error: e.message || "Could not start the send." }); }
  });
  app.get("/api/stock/share/:id", requireAccess, (req, res) => {
    const j = shareJobs.get(String(req.params.id || ""));
    res.json(j ? { ok: true, job: shareView(j) } : { ok: false, error: "This send is no longer listed." });
  });

  app.use("/api/workshop", router);
  // v191 START FROM ZERO / backup: the saved models, the sent list and the production jobs. The admins' Telegram groups stay connected.
  const zeroSnapshot = () => JSON.parse(JSON.stringify({ catalog: db.catalog, sent: db.sent, psent: db.psent, jobs: db.jobs, batches: db.batches }));
  async function zeroWipe() { const n = { models: db.catalog.length, sent: db.sent.length }; db.catalog = []; db.sent = []; db.psent = {}; db.jobs = {}; db.batches = {}; await persist(); return n; }
  async function zeroRestore(snap) { if (!snap || typeof snap !== "object") return false; db.catalog = Array.isArray(snap.catalog) ? snap.catalog : []; db.sent = Array.isArray(snap.sent) ? snap.sent : []; db.psent = snap.psent && typeof snap.psent === "object" ? snap.psent : {}; db.jobs = snap.jobs && typeof snap.jobs === "object" ? snap.jobs : {}; db.batches = snap.batches && typeof snap.batches === "object" ? snap.batches : {}; await persist(); return true; }
  // v192 MONTH END: only the Sent log is cleared. Saved models, production jobs and the Telegram groups stay for the next month.
  const monthPreview = () => ({ sent: db.sent.length, models: db.catalog.length });
  async function monthWipe() { const n = { sent: db.sent.length }; db.sent = []; await persist(); return n; }
  // v193l: the Standard products (model name, type, photo) — the order form lets the admin pick the Product model from them
  const standardModels = () => db.catalog.filter(c => c.kind !== "custom").map(c => ({ id: c.id, model: clip(c.model, 40), ptype: clip(c.ptype, 40), photo: c.photo || (Array.isArray(c.photos) && c.photos[0]) || "", photos: Array.isArray(c.photos) && c.photos.length ? c.photos : (c.photo ? [c.photo] : []) })).filter(m => m.model).sort((a, b) => String(a.ptype).localeCompare(String(b.ptype)) || String(a.model).localeCompare(String(b.model)));
  return { load, handleCallback, handleStartLink, handleGroupReply, sendReminder, standardModels, zeroSnapshot, zeroWipe, zeroRestore, monthPreview, monthWipe };
}
module.exports = { register };
