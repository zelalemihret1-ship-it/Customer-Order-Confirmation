// ── DRIVER v194 — Home → 🚚 Driver (module + page: /driver.html) ────────────────────────────────────────────
// WHAT IT HOLDS
//   • ORDER products that are FINISHED (in Stock) and whose order has Delivery Type = "By Ambar Delivery"
//   • SOLD OUT products whose delivery was chosen as "By Ambar Delivery"
//   Everything is divided by the delivery category (Express / Economy …).
// WHAT IT DOES
//   • 🚚 Send to driver  → the product (photo + info + customer) is posted in the admin's assigned DRIVER Telegram group/topic.
//     The post is written from the admin's own Telegram account; right under it the AMBAR bot adds ONE button: ✅ Delivered
//     (a user account cannot carry buttons). If the admin's account is not connected the bot posts the card with the button.
//   • ✅ Delivered (pressed in the Telegram group by the driver) → the product VANISHES from the Driver section and a
//     "DELIVERED" post goes to the admin's assigned DELIVERED Telegram topic.
const fs = require("fs");
const path = require("path");
const os = require("os");
const crypto = require("crypto");
const express = require("express");

const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const uid = () => crypto.randomBytes(6).toString("hex");
const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const num = v => { const n = parseFloat(String(v == null ? "" : v).replace(/[^\d.]/g, "")); return Number.isFinite(n) ? n : 0; };
const AMBAR = "By Ambar Delivery", SELF = "Self Pick Up";
const TASK_KINDS = ["Material Purchase", "Sorting & Arrangement", "Other Task"]; // v267 extra driver schedules

function register(app, ctx) {
  const { requireAccess, supabase, baseDir, helpers } = ctx;
  const hasPerm = typeof ctx.hasPerm === "function" ? ctx.hasPerm : (actor, key) => actor?.role === "owner" || actor?.role === "open" || (actor?.perms || []).includes(key);
  const canDo = (actor, part, act) => typeof ctx.canDo === "function" ? ctx.canDo(actor, part, act) : true;
  const NO_RIGHT = "🔒 The main admin has not allowed you to do this. Ask them to turn it on in Manage Admins → Section access.";
  const DATA_FILE = path.join(baseDir, "driver-data.json");
  const R = () => ctx.reports || {};
  // tasks: { <id>: { kind, desc, date, time, arrive, from, to, state: planned|sent|done, … } }  (v267 extra schedules: buy material · sorting · other)
  // admins: { <telegramId|open>: { group, delivered } } · delivery: { <productId>: { type, service, by, at } } · items: { <productId>: { state, … } }
  let db = { admins: {}, delivery: {}, items: {}, tasks: {}, bundles: {}, savedAt: "" };

  // ── storage (file + Supabase) ───────────────────────────────────────────────────────────────
  let chain = Promise.resolve();
  const persist = () => (chain = chain.then(async () => {
    db.savedAt = new Date().toISOString();
    try { fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true }); fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "driver_data", value: db, updated_at: new Date().toISOString() }); } catch {} }
  }).catch(() => {}));
  async function load() {
    let d = null;
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "driver_data").maybeSingle(); if (data?.value && typeof data.value === "object") d = data.value; } catch {} }
    if (!d) { try { d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch {} }
    if (d && typeof d === "object") db = { admins: {}, delivery: {}, items: {}, tasks: {}, bundles: {}, savedAt: "", ...d };
    for (const k of ["admins", "delivery", "items", "tasks", "bundles"]) if (!db[k] || typeof db[k] !== "object" || Array.isArray(db[k])) db[k] = {};
  }

  // ── helpers ─────────────────────────────────────────────────────────────────────────────────
  const DAYS_AM = ["እሁድ", "ሰኞ", "ማክሰኞ", "ረቡዕ", "ሃሙስ", "አርብ", "ቅዳሜ"]; // Sunday … Saturday
  const dayAm = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "")); return m ? DAYS_AM[new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])).getUTCDay()] : ""; };
  const keyOf = actor => String(actor?.telegramId || "") || "open";
  const isOwnerA = a => a?.role === "owner" || a?.role === "open";
  const nowEth = () => { const g = new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }); return { d: helpers.ethDate(g.slice(0, 10)), t: g.slice(11, 16) }; };
  const stamp = () => { const n = nowEth(); return n.d + " " + n.t; };
  function accountOf(actor) {
    let acc = typeof ctx.accountFor === "function" ? ctx.accountFor(actor) : null;
    if (!acc && actor?.role === "open" && ctx.admins) acc = [...ctx.admins.values()].find(a => a.ready) || null;
    return acc;
  }
  const actorOfKey = key => key === "open" ? { role: "open", telegramId: "" } : { role: "admin", telegramId: key };
  // v198: the group the MAIN admin assigned is used for all admins (an admin's own choice only counts while the main admin has none).
  const sharedGroup = kind => { for (const k of [...(ctx.ownerIds || []).map(String), "open"]) { const g = (db.admins[k] || {})[kind]; if (g) return g; } return null; };
  const groupOf = (actor, kind) => sharedGroup(kind) || (db.admins[keyOf(actor)] || {})[kind] || null; // v201: the main admin's group is used for ALL admins
  const fmtSize = v => clip(v, 80).replace(/(\d(?:\.\d+)?\s*(?:cm|mm|m)?)\s*[×✕xX*]\s*(?=\d)/gi, "$1*").replace(/\s*\*\s*/g, "*");
  const orders = () => (typeof ctx.getOrders === "function" ? ctx.getOrders() : []) || [];
  const customers = () => (typeof ctx.getCustomerRecords === "function" ? ctx.getCustomerRecords() : []) || [];
  const customerById = id => customers().find(c => String(c.id) === String(id)) || null;
  const orderOfProduct = p => { const ref = clip(p.orderRef, 60); return ref ? orders().find(o => String(o.orderId) === ref || String(o.id) === ref) || null : null; };
  const allProducts = () => (typeof R().wsProductsAll === "function" ? R().wsProductsAll() : []);
  const labelOf = p => (p.code || "—") + (p.model ? "-" + p.model : "");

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
  const sameSpot = (a, b) => !!a && !!b && chatKey(a) === chatKey(b) && Number(a.topic || 0) === Number(b.topic || 0);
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

  // ── posting ─────────────────────────────────────────────────────────────────────────────────
  async function botPost(g, buf, caption, markup) { // → the bot's message (id); caption = Telegram HTML; only the bot can carry buttons
    const topic = g.topic > 1 ? g.topic : 0;
    if (buf) {
      const build = () => { const fd = new FormData(); fd.append("chat_id", chatKey(g)); if (topic) fd.append("message_thread_id", String(topic)); fd.append("caption", caption); fd.append("parse_mode", "HTML"); if (markup) fd.append("reply_markup", JSON.stringify(markup)); fd.append("photo", new Blob([buf], { type: "image/jpeg" }), "product.jpg"); return fd; };
      try { return await ctx.tgApi.sendForm("sendPhoto", build); }
      catch (e) { if (!/IMAGE_PROCESS_FAILED|PHOTO_INVALID|wrong file|image/i.test(String(e.message))) throw e; }
    }
    return await tg("sendMessage", { chat_id: chatKey(g), ...(topic ? { message_thread_id: topic } : {}), text: caption.slice(0, 4000), parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}) });
  }
  async function userPost(acc, g, buf, caption) { // → the sent message (a real PHOTO, not a file)
    const entity = await resolveTarget(acc, g);
    const replyTo = g.topic > 1 ? Number(g.topic) : undefined;
    if (buf) {
      const ext = buf.slice(0, 4).toString("hex") === "89504e47" ? ".png" : buf.slice(0, 4).toString("hex") === "52494646" ? ".webp" : ".jpg";
      const tmp = path.join(os.tmpdir(), "ambar-dr-" + uid() + ext);
      fs.writeFileSync(tmp, buf);
      try { return await acc.client.sendFile(entity, { file: tmp, caption, parseMode: "html", forceDocument: false, ...(replyTo ? { replyTo } : {}) }); }
      finally { fs.unlink(tmp, () => {}); }
    }
    return await acc.client.sendMessage(entity, { message: caption, parseMode: "html", ...(replyTo ? { replyTo } : {}) });
  }
  async function postPlain(actor, g, buf, caption) { // admin's own account first, the bot as the fallback → throws a readable Error
    const acc = accountOf(actor); let userErr = null;
    if (acc?.ready) { try { await userPost(acc, g, buf, caption); return "your Telegram account"; } catch (e) { userErr = e; } }
    try { await botPost(g, buf, caption); return "the AMBAR bot"; }
    catch (e) { throw new Error(userErr ? tgFriendly(userErr) + " (bot: " + botFriendly(e) + ")" : botFriendly(e) + (acc?.ready ? "" : " — or connect your own Telegram account.")); }
  }
  const capLines = (lines, max) => { let out = ""; for (const l of lines) { if (l == null || l === false) continue; const add = (out ? "\n" : "") + l; if (out.length + add.length > max) break; out += add; } return out; };
  const photoBuf = async (p, o) => {
    try { if (p?.photo && typeof R().wsPhotoBuf === "function") { const b = await R().wsPhotoBuf(p.photo); if (b) return b; } } catch {}
    const u = String(o?.photo || ""); if (!u) return null;
    try {
      if (/^https?:\/\//i.test(u)) { const r = await fetch(u); return r.ok ? Buffer.from(await r.arrayBuffer()) : null; }
      return fs.readFileSync(path.join(ctx.uploadDir || path.join(__dirname, "public", "uploads"), path.basename(u.split("?")[0])));
    } catch { return null; }
  };

  // ── what the Driver section holds ───────────────────────────────────────────────────────────
  const sigOf = p => p.orderType === "ORDER" ? "o|" + (p.finished || "") : "s|" + (p.sold ? p.sold.at : ""); // a restocked + sold-again product is a NEW delivery
  const dvOf = p => { const d = db.delivery[p.id]; return d && d.sold === (p.sold ? p.sold.at : "") ? d : null; };
  const itemOf = p => { const it = db.items[p.id]; return it && it.sig === sigOf(p) ? it : null; };
  const soldCustomer = p => { const m = /\(ID ([^)]+)\)/.exec(String(p.sold?.info || "")); const c = m ? customerById(m[1].trim()) : null; return { c, name: clip(String(p.sold?.info || "").replace(/\s*\(ID [^)]*\)\s*$/, ""), 80) }; };
  function build(p) {
    const o = p.orderType === "ORDER" ? orderOfProduct(p) : null, sc = o ? null : soldCustomer(p);
    const c = o ? (customerById(o.customerId || (typeof ctx.customerIdFor === "function" ? ctx.customerIdFor(o) : "")) || null) : sc.c;
    const dv = dvOf(p);
    const type = o ? o.deliveryType : (dv?.type || ""), service = clip(o ? o.deliveryService : dv?.service, 30) || "Economy";
    const pay = o && !o.paidFull ? Math.max(0, num(o.payment) - num(o.advance)) : 0;
    const prefillGeo = parseGeo(clip(c?.location || o?.location, 300)); // v365: a customer location that already holds coordinates / a map link pre-fills the exact location
    return {
      id: p.id, kind: o ? "order" : "sold", code: p.code, model: p.model, ptype: p.ptype, desc: fmtSize(p.desc), photo: p.photo || "", status: p.status, color: p.color || "", material: p.material || "", handle: p.handle || "", note: clip(p.note, 300), note: clip(p.note, 300),
      geoGuess: prefillGeo, orderId: o ? clip(o.orderId || o.id, 40) : "", type, category: service,
      customer: { id: clip(c?.id || o?.customerId, 20), name: clip(c?.name || o?.customerName || sc?.name, 80), phone: [c?.phone, c?.additionalPhone].map(x => clip(x, 30)).filter(Boolean).join(" / ") || clip(o?.phone || o?.telegramPhone, 40), location: clip(c?.location || o?.location, 200) },
      total: o ? num(o.payment) : num(dv?.pay?.total), advance: o ? num(o.advance) : num(dv?.pay?.advance), paid: o ? !!o.paidFull || (num(o.payment) > 0 && pay === 0) : !!dv?.pay && num(dv.pay.total) > 0 && num(dv.pay.balance) === 0,
      balance: o ? pay : num(dv?.pay?.balance), fee: o ? num(o.deliveryFee) : num(dv?.pay?.fee), deliveryDate: o ? clip(o.deliveryDate, 12) : "", orderTime: o && /^\d{2}:\d{2}$/.test(String(o.deliveryTime || "")) ? o.deliveryTime : "", soldAt: p.sold?.at || "", finished: p.finished || "", rejected: !!o && o.status === "Rejected"
    };
  }
  function lists() {
    const ready = [], chooser = [], delivered = [];
    for (const p of allProducts()) {
      if (p.status !== "stock" && p.status !== "sold") continue;
      const b = build(p), it = itemOf(p);
      if (b.kind === "order") { if (b.type !== AMBAR || b.rejected || p.status === "workflow") continue; }
      else { if (p.status !== "sold" || /CUS/i.test(String(p.orderType || ""))) continue; if (!dvOf(p)) { if (!it || it.state !== "delivered") chooser.push(b); continue; } if (b.type !== AMBAR) continue; }
      if (it?.state === "delivered") { delivered.push({ ...b, state: "done", deliveredAt: it.deliveredAt || "", deliveredBy: it.deliveredBy || "", sentBy: it.sentBy || "", sentAt: it.sentAt || "", startedAt: it.startedAt || "", startedBy: it.startedBy || "", roadMin: it.startedTs && it.deliveredTs ? Math.max(0, Math.round((it.deliveredTs - it.startedTs) / 60000)) : null, whenDate: it.whenDate || "", whenTime: it.whenTime || "", whenArrive: it.whenArrive || "", whenFrom: it.whenFrom || "", whenTo: it.whenTo || "" }); continue; }
      ready.push({ ...b, bundle: it?.bundle || "", state: it?.state === "sent" ? "sent" : "ready", sentAt: it?.sentAt || "", sentBy: it?.sentBy || "", startedAt: it?.startedAt || "", startedBy: it?.startedBy || "", whenDate: it?.whenDate || "", whenTime: it?.whenTime || "", whenArrive: it?.whenArrive || "", whenFrom: it?.whenFrom || "", whenTo: it?.whenTo || "", whenLat: it?.whenLat ?? null, whenLng: it?.whenLng ?? null });
    }
    return { ready, chooser, delivered };
  }
  function view(actor) {
    const L = lists(), order = ["Express", "Economy"], cats = [...new Set(L.ready.map(x => x.category))].sort((a, b) => (order.indexOf(a) < 0 ? 9 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 9 : order.indexOf(b)) || a.localeCompare(b));
    const g = groupOf(actor, "group"), d = groupOf(actor, "delivered"), acc = accountOf(actor);
    return {
      ok: true, me: { name: clip(actor?.name, 60), owner: isOwnerA(actor) },
      group: g, groupName: groupName(g), deliveredGroup: d, deliveredGroupName: groupName(d), sender: { ready: !!acc?.ready },
      can: { send: canDo(actor, "driver", "send"), delivery: canDo(actor, "driver", "delivery"), groups: canDo(actor, "driver", "groups") },
      cats: cats.map(c => ({ name: c, items: L.ready.filter(x => x.category === c) })),
      counts: { tasks: Object.values(db.tasks).filter(t => t.state !== "done").length, ready: L.ready.filter(x => x.state === "ready").length, onTheWay: L.ready.filter(x => x.state === "sent").length, chooser: L.chooser.length, delivered: L.delivered.length },
      tasks: tasksView(), taskKinds: TASK_KINDS,
      chooser: L.chooser, delivered: L.delivered.sort((a, b) => String(b.deliveredAt).localeCompare(String(a.deliveredAt))).slice(0, 80)
    };
  }
  const badgeCount = () => { const L = lists(); return { waiting: L.ready.filter(x => x.state === "ready").length, onTheWay: L.ready.filter(x => x.state === "sent").length }; };


  // ── v249: Quick → 🚚 Delivery — every customer ORDER product by delivery type: ⚡ By Ambar Express · 🚚 By Ambar Economy · 🏠 Own (the customer's own delivery / pick up) ──
  const groupOfType = b => b.type === AMBAR ? (/^express$/i.test(b.category) ? "express" : "economy") : "own";
  function boardItems() {
    const out = [];
    for (const p of allProducts()) {
      const isOrder = p.orderType === "ORDER";
      if (isOrder) { if (!["workflow", "stock", "sold"].includes(p.status)) continue; }
      else if (p.status !== "sold" || /CUS/i.test(String(p.orderType || ""))) continue; // v351: readymade SOLD OUT products are on the Delivery page too
      const b = build(p); if (b.rejected) continue;
      const it = itemOf(p), group = groupOfType(b);
      const stage = it?.state === "delivered" ? "delivered" : it?.state === "sent" ? "sent" : p.status === "workflow" ? "making" : "ready";
      out.push({ ...b, group, stage, making: p.status === "workflow", soldOut: !isOrder, noType: !isOrder && !dvOf(p), sentAt: it?.sentAt || "", sentBy: it?.sentBy || "", startedAt: it?.startedAt || "", startedBy: it?.startedBy || "", whenDate: it?.whenDate || "", whenTime: it?.whenTime || "", whenArrive: it?.whenArrive || "", whenFrom: it?.whenFrom || "", whenTo: it?.whenTo || "", whenLat: it?.whenLat ?? null, whenLng: it?.whenLng ?? null, deliveredAt: it?.deliveredAt || "", deliveredBy: it?.deliveredBy || "", ownHand: !!it?.own, ts: it?.deliveredTs || 0 });
    }
    return out;
  }
  function boardView(actor) {
    const all = boardItems(), active = all.filter(x => x.stage !== "delivered"), done = all.filter(x => x.stage === "delivered").sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 150);
    const n = g => active.filter(x => x.group === g).length;
    const g = groupOf(actor, "group"), d = groupOf(actor, "delivered");
    return {
      ok: true, items: active, delivered: done,
      counts: { express: n("express"), economy: n("economy"), own: n("own"), soldOut: active.filter(x => x.soldOut).length, soldDone: done.filter(x => x.soldOut).length, delivered: all.length - active.length, waiting: active.filter(x => x.group !== "own" && x.stage === "ready").length, onTheWay: active.filter(x => x.stage === "sent").length },
      group: g, groupName: groupName(g), deliveredGroup: d, deliveredGroupName: groupName(d), sender: { ready: !!accountOf(actor)?.ready },
      can: { send: canDo(actor, "driver", "send"), change: canDo(actor, "driver", "delivery"), groups: canDo(actor, "driver", "groups") }
    };
  }
  // change the delivery type of an ORDER product (it is saved on the customer's order, so the order card / sheet / driver list all follow)
  async function changeOrderType(p, actor, group, fee) {
    const o = orderOfProduct(p); if (!o) return { ok: false, error: "The order of this product was not found." };
    const it = itemOf(p);
    if (it?.state === "delivered") return { ok: false, error: "This product was already delivered." };
    if (it?.state === "sent") return { ok: false, error: "This product is already with the driver. Mark it delivered first, or ask the driver." };
    if (!["express", "economy", "own"].includes(group)) return { ok: false, error: "Choose a delivery type." };
    const before = groupOfType(build(p));
    if (group === "own") { o.deliveryType = SELF; o.deliveryService = ""; o.deliveryFee = ""; }
    else { o.deliveryType = AMBAR; o.deliveryService = group === "express" ? "Express" : "Economy"; if (fee !== undefined && fee !== null && String(fee).trim() !== "") o.deliveryFee = String(Math.max(0, num(fee))); else if (before === "own") o.deliveryFee = o.deliveryFee || ""; }
    o.editedAt = new Date().toISOString(); o.editedBy = clip(actor?.name || "Admin", 60);
    if (typeof ctx.saveOrder === "function") { try { await ctx.saveOrder(o); } catch (e) { return { ok: false, error: "Could not save the order: " + clip(e.message, 120) }; } }
    try { if (typeof ctx.log === "function") ctx.log("Delivery type changed", `${labelOf(p)} (${o.orderId || o.id}): ${before} → ${group}`, o.editedBy); } catch {}
    return { ok: true, before, label: labelOf(p) };
  }
  // v351: change the delivery type of a SOLD OUT readymade product (saved with the sale; the money fields stay, only the delivery fee can change)
  function changeSoldType(p, actor, group, fee) {
    const it = itemOf(p);
    if (it?.state === "delivered") return { ok: false, error: "This product was already delivered." };
    if (it?.state === "sent") return { ok: false, error: "This product is already with the driver. Mark it delivered first, or ask the driver." };
    if (!["express", "economy", "own"].includes(group)) return { ok: false, error: "Choose a delivery type." };
    const before = groupOfType(build(p)), old = dvOf(p)?.pay;
    const n = v => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
    const pay = group !== "own" && fee !== undefined && fee !== null && String(fee).trim() !== "" ? { total: n(old?.total), advance: n(old?.advance), balance: n(old?.balance), fee: n(fee) } : undefined;
    setDelivery(p.id, { type: group === "own" ? SELF : AMBAR, service: group === "express" ? "Express" : "Economy", ...(pay ? { pay } : {}) }, actor?.name);
    try { if (typeof ctx.log === "function") ctx.log("Delivery type changed", `${labelOf(p)} (sold out): ${before} → ${group}`, clip(actor?.name || "Admin", 60)); } catch {}
    return { ok: true, before, label: labelOf(p) };
  }
  // v354: a DELIVERED product that was linked to a confirmed order becomes SOLD OUT (server.js decides; failures never stop the delivery)
  const afterDelivered = (id, who) => { try { if (typeof ctx.onDelivered === "function") Promise.resolve(ctx.onDelivered(id, who)).catch(e => console.warn("Driver: sold-out after delivery failed:", e.message)); } catch {} };
  // an OWN-delivery product handed over to the customer → Delivered (no Telegram post)
  function deliverOwn(p, actor) {
    const it = itemOf(p); if (it?.state === "delivered") return { ok: false, error: "Already marked as delivered." };
    const who = clip(actor?.name || "Admin", 60), at = stamp();
    db.items[p.id] = { ...(it || {}), sig: sigOf(p), state: "delivered", deliveredAt: at, deliveredTs: Date.now(), deliveredBy: who, own: true, key: keyOf(actor) };
    persist(); afterDelivered(p.id, who); return { ok: true, label: labelOf(p) };
  }

  // ── captions ────────────────────────────────────────────────────────────────────────────────
  // ── v365: a REAL exact location (latitude, longitude) that goes to the driver with the product ──
  const geoOk = (la, lo) => isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0);
  const r6 = n => Math.round(n * 1e6) / 1e6;
  function parseGeo(text) { // "9.0192, 38.7525" · a Google Maps link (@lat,lng · !3d!4d · q= · ll= · destination=) · geo:lat,lng → { lat, lng } | null
    let t = String(text ?? "").trim(); if (!t) return null;
    try { t = decodeURIComponent(t); } catch {}
    const n = "(-?\\d{1,3}(?:\\.\\d+)?)", sep = "\\s*[,;\\s]\\s*";
    const pats = [new RegExp("^" + n + sep + n + "$"), new RegExp("[?&/](?:q|query|ll|center|destination|daddr|saddr)=\\+?" + n + "\\s*[, ]\\s*" + n), new RegExp("!3d" + n + "!4d" + n), new RegExp("@" + n + "," + n), new RegExp("^geo:" + n + "," + n, "i")];
    for (const re of pats) { const m = t.match(re); if (m) { const la = parseFloat(m[1]), lo = parseFloat(m[2]); if (geoOk(la, lo)) return { lat: r6(la), lng: r6(lo) }; } }
    return null;
  }
  async function resolveGeo(text) { // also follows a short link (maps.app.goo.gl / goo.gl/maps) to its coordinates
    let g = parseGeo(text); if (g) return g;
    const t = String(text ?? "").trim(); if (!/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl|www\.google\.[a-z.]+|google\.[a-z.]+|maps\.google\.[a-z.]+)\//i.test(t)) return null;
    let url = t;
    for (let i = 0; i < 5 && url; i++) {
      const ac = new AbortController(), to = setTimeout(() => ac.abort(), 6000);
      try {
        const r = await fetch(url, { redirect: "manual", signal: ac.signal, headers: { "user-agent": "Mozilla/5.0" } });
        const loc = r.headers.get("location");
        if (loc) { url = new URL(loc, url).toString(); g = parseGeo(url); if (g) return g; if (!/^https:\/\/([a-z0-9.-]+\.)?(google\.[a-z.]+|goo\.gl)\//i.test(url)) return null; continue; }
        const body = (await r.text()).slice(0, 200000); const m = body.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/) || body.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/) || body.match(/center=(-?\d+\.\d+)%2C(-?\d+\.\d+)/);
        if (m && geoOk(+m[1], +m[2])) return { lat: r6(+m[1]), lng: r6(+m[2]) };
        return null;
      } catch { return null; } finally { clearTimeout(to); }
    }
    return null;
  }
  const geoUrl = g => "https://www.google.com/maps?q=" + g.lat + "," + g.lng;
  const geoLine = g => g ? '📍 <b>Exact location:</b> <a href="' + geoUrl(g) + '">' + g.lat + ", " + g.lng + "</a>" : false;
  async function sendGeoPin(acc, g, geo, replyId) { // a real Telegram location pin — from the admin's OWN account only (never the bot)
    const { Api } = require("telegram"), { generateRandomBigInt } = require("telegram/Helpers");
    const entity = await resolveTarget(acc, g), peer = await acc.client.getInputEntity(entity), rid = Number(replyId || (g.topic > 1 ? g.topic : 0)) || 0;
    await acc.client.invoke(new Api.messages.SendMedia({ peer, media: new Api.InputMediaGeoPoint({ geoPoint: new Api.InputGeoPoint({ lat: geo.lat, long: geo.lng }) }), message: "", randomId: generateRandomBigInt(), ...(rid ? { replyTo: new Api.InputReplyToMessage({ replyToMsgId: rid }) } : {}) }));
  }
  const mapLink = loc => /^https?:\/\//i.test(loc) ? loc : "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(loc);
  function driverCaption(b, note, by, max) {
    const c = b.customer, line = (icon, label, v) => { v = clip(v, 120); return v ? `${icon} ${label}: ${esc(v)}` : ""; };
    const due = Math.round(((b.balance > 0 ? b.balance : 0) + (b.fee > 0 ? b.fee : 0)) * 100) / 100; // v263: remaining balance + delivery fee = what the driver collects
    const hasPay = b.total > 0 || b.balance > 0 || b.paid || b.fee > 0; // v266: the post shows only ONE amount: remaining balance + delivery fee, named "Advance payment"
    const dep = clip(b.departTime || b.deliveryTime, 8), arr = clip(b.arriveTime, 8), from = clip(b.fromPlace, 70), to = clip(b.toPlace, 70);
    const hasWhen = !!(b.deliveryDate || dep || arr || from || to);
    return capLines([
      "<b>AMBAR FURNITURE</b>", "🚚 <b>DELIVERY</b> · " + esc(b.category), "",
      "<b>" + esc(labelOf(b)) + "</b>", b.orderId ? "🧾 Order ID: " + esc(b.orderId) : "📦 Sold out product", b.ptype ? "Type: " + esc(clip(b.ptype, 40)) : false,
      "", "<b>CUSTOMER</b>", c.name ? "👤 " + esc(c.name) + (c.id ? " (ID " + esc(c.id) + ")" : "") : false, c.phone ? "📞 " + esc(c.phone) : false, c.location ? "📍 " + esc(c.location) + ' · <a href="' + esc(mapLink(c.location)) + '">🗺 Map</a>' : false, geoLine(b.geo),
      hasPay ? "" : false, hasPay ? "<b>PAYMENT</b>" : false,
      due > 0 ? "💵 <b>Payment: " + esc(String(due)) + " Birr</b>" + (b.fee > 0 ? (b.balance > 0 ? "\n(remaining " + esc(String(b.balance)) + " + delivery fee " + esc(String(b.fee)) + ")" : "\n(delivery fee)") : "\n(remaining)") : (hasPay ? "✅ Paid in full — nothing to collect" : false),
      hasWhen ? "" : false, hasWhen ? "<b>DELIVERY SCHEDULE</b>" : false,
      b.deliveryDate ? "📅 Date: " + esc(b.deliveryDate) + (b.dayName ? " · <b>" + esc(b.dayName) + "</b>" : "") : false,
      dep ? "🕒 Departure: <b>" + esc(dep) + "</b>" + (arr ? " · Arrival (ETA): <b>" + esc(arr) + "</b>" : "") : false,
      from ? "📍 Pickup point: " + esc(from) : false, to ? "🏁 Drop-off destination: " + esc(to) : false,
      clip(note, 300) ? "" : false, clip(note, 300) ? "📝 " + esc(clip(note, 300)) : false, "", "Sent by " + esc(clip(by, 60))
    ], max || 1000);
  }
  function deliveredCaption(b, who, at, sentBy, max) {
    const c = b.customer;
    return capLines(["<b>AMBAR FURNITURE</b>", "✅ <b>DELIVERED</b> · " + esc(b.category), "", "<b>" + esc(labelOf(b)) + "</b>", b.orderId ? "🧾 Order ID: " + esc(b.orderId) : "📦 Sold out product", "Measurement: " + esc(b.desc || "—"),
      "", "<b>CUSTOMER</b>", c.name ? "👤 " + esc(c.name) + (c.id ? " (ID " + esc(c.id) + ")" : "") : false, c.phone ? "📞 " + esc(c.phone) : false, c.location ? "📍 " + esc(c.location) : false,
      "", "🚚 Delivered by " + esc(clip(who, 60)) + " · " + esc(at), sentBy ? "Sent to the driver by " + esc(clip(sentBy, 60)) : false], max || 1000);
  }
  const deliveredButton = (id, started) => ({ inline_keyboard: [started ? [{ text: "✅ Delivered", callback_data: "dr:d:" + id }] : [{ text: "▶️ Start", callback_data: "dr:s:" + id }, { text: "✅ Delivered", callback_data: "dr:d:" + id }]] }); // v366: ▶️ Start when the driver leaves, ✅ Delivered when he arrives
  const bundleButton = (bid, n, started) => ({ inline_keyboard: [started ? [{ text: "✅ Delivered (all " + n + ")", callback_data: "dr:b:" + bid }] : [{ text: "▶️ Start", callback_data: "dr:sb:" + bid }, { text: "✅ Delivered (all " + n + ")", callback_data: "dr:b:" + bid }]] });

  // ── sending to the driver ───────────────────────────────────────────────────────────────────
  // v197: the admin FILLS the delivery date + time when pressing "Send to driver"; both go into the driver-group post.
  const cleanWhen = w => {
    const d = String(w?.date || "").trim(), t = String(w?.time || "").trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d))) return null;
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return null;
    let eth = ""; try { eth = helpers.ethDate(d) || ""; } catch {}
    const ar = String(w?.arrive || "").trim(); if (ar && !/^([01]\d|2[0-3]):[0-5]\d$/.test(ar)) return null; // v263: arrival time (ETA) is optional for the server
    const hasLa = w?.lat !== undefined && w?.lat !== null && String(w.lat).trim() !== "", hasLo = w?.lng !== undefined && w?.lng !== null && String(w.lng).trim() !== "";
    let geo = null, geoBad = false; if (hasLa || hasLo) { const la = parseFloat(w.lat), lo = parseFloat(w.lng); if (geoOk(la, lo)) geo = { lat: r6(la), lng: r6(lo) }; else geoBad = true; }
    return { date: d, time: t, arrive: ar, from: clip(w?.from, 120), to: clip(w?.to, 120), geo, geoBad, shown: d + (eth ? " (Ethiopian " + eth + ")" : "") };
  };
  async function sendToDriver(p, actor, note, when) {
    const g = groupOf(actor, "group"); if (!g) return { ok: false, error: "First choose the driver group (Driver page → Telegram groups → Driver group)." };
    const w = cleanWhen(when); if (!w) return { ok: false, error: "Fill the delivery date and the delivery time first." };
    if (w.geoBad) return { ok: false, error: 'The exact location is not valid. Paste a Google Maps link or "latitude, longitude", or press Clear.' };
    const b = build(p); if (b.type !== AMBAR) return { ok: false, error: "This product is not set to By Ambar Delivery." };
    b.deliveryDate = w.shown; b.deliveryTime = w.time; b.dayName = dayAm(w.date);
    b.departTime = w.time; b.arriveTime = w.arrive; b.fromPlace = w.from; b.toPlace = w.to; b.geo = w.geo;
    const by = clip(actor?.name || "Admin", 60), buf = await photoBuf(p, orderOfProduct(p)), acc = accountOf(actor);
    let via = "", btnMsg = null, capHtml = "", err = "", pinned = false, pinErr = "";
    if (acc?.ready) { // the product from the admin's own account, the ✅ Delivered button right under it from the bot
      try {
        const sent = await userPost(acc, g, buf, driverCaption(b, note, by, 1000));
        via = "your Telegram account";
        if (w.geo) { try { await sendGeoPin(acc, g, w.geo, sent?.id); pinned = true; } catch (e) { pinErr = "The product was posted, but the map pin could not be sent: " + tgFriendly(e) + " (the exact-location link is in the post)."; } }
        try {
          const r = await tg("sendMessage", { chat_id: chatKey(g), ...(g.topic > 1 ? { message_thread_id: g.topic } : {}), ...(sent?.id ? { reply_to_message_id: sent.id, allow_sending_without_reply: true } : {}), text: "🚚 <b>" + esc(labelOf(b)) + "</b> · " + esc(b.category) + "\nPress when the product is delivered 👇", parse_mode: "HTML", reply_markup: deliveredButton(p.id, !!(db.items[p.id] && db.items[p.id].startedAt)) });
          btnMsg = r?.message_id || null;
        } catch (e) { err = "The product was posted, but the ✅ Delivered button could not be added: " + botFriendly(e); }
      } catch (e) { err = tgFriendly(e); }
    }
    if (!via) { // fallback: the bot posts the card with the button on it
      capHtml = driverCaption(b, note, by, 900);
      try { const r = await botPost(g, buf, capHtml, deliveredButton(p.id, !!(db.items[p.id] && db.items[p.id].startedAt))); via = "the AMBAR bot"; btnMsg = r?.message_id || null; err = ""; }
      catch (e) { return { ok: false, error: (err ? err + " (bot: " + botFriendly(e) + ")" : botFriendly(e) + (acc?.ready ? "" : " — or connect your own Telegram account.")) }; }
    }
    db.items[p.id] = { sig: sigOf(p), state: "sent", sentAt: stamp(), sentTs: Date.now(), sentBy: by, key: keyOf(actor), dest: groupOf(actor, "delivered"), via, btnMsg, btnChat: chatKey(g), btnPhoto: via === "the AMBAR bot" && !!buf, capHtml, note: clip(note, 300), whenDate: w.date, whenTime: w.time, whenArrive: w.arrive, whenFrom: w.from, whenTo: w.to, whenLat: w.geo ? w.geo.lat : null, whenLng: w.geo ? w.geo.lng : null, count: ((itemOf(p) || {}).count || 0) + 1 };
    persist();
    if (w.geo && !pinned && !pinErr) pinErr = "The exact-location link is in the post, but the real map pin is sent only from your own Telegram account (connect it to send the pin too).";
    return { ok: true, via, pinned, warning: [err, pinErr].filter(Boolean).join(" ") };
  }


  // ── v330: ONE customer bought SEVERAL products → ONE message in the driver group (all photos as one album + one caption) ──
  // Caption: every Product ID · customer info · total payment · advance · remaining · delivery fee · what to collect · schedule.
  // One ✅ Delivered button (answers the album) marks ALL the products of the message as delivered.
  const money2 = n => Math.round((Number(n) || 0) * 100) / 100;
  const custKeyOf = b => { const c = b.customer || {}; return String(c.id || "").trim() ? "id:" + String(c.id).trim() : String(c.phone || "").replace(/\D/g, "").slice(-9) ? "ph:" + String(c.phone || "").replace(/\D/g, "").slice(-9) : "nm:" + String(c.name || "").trim().toLowerCase(); };
  function bundleSums(items, o) {
    const sum = k => money2(items.reduce((a, b) => a + Math.max(0, Number(b[k]) || 0), 0));
    const total = o && o.total !== undefined && String(o.total).trim() !== "" ? money2(Math.max(0, num(o.total))) : sum("total");
    const advance = o && o.advance !== undefined && String(o.advance).trim() !== "" ? money2(Math.max(0, num(o.advance))) : sum("advance");
    const fee = o && o.fee !== undefined && String(o.fee).trim() !== "" ? money2(Math.max(0, num(o.fee))) : money2(Math.max(0, ...items.map(b => Number(b.fee) || 0)));
    const balance = money2(Math.max(0, total - advance));
    return { total, advance, balance, fee, due: money2(balance + fee) };
  }
  function bundleCaption(items, S, w, note, by, max) {
    const c = items[0].customer || {}, ln = (n, t) => n > 0 ? t : false;
    const prods = items.map((b, i) => (i + 1) + ". <b>" + esc(clip(b.code || "—", 30)) + "</b>" + (b.model ? " · " + esc(clip(b.model, 28)) : "") + (b.ptype ? " · " + esc(clip(b.ptype, 24)) : "") + (b.desc ? " · " + esc(clip(b.desc, 24)) : ""));
    const hasPay = S.total > 0 || S.advance > 0 || S.fee > 0;
    return capLines([
      "<b>AMBAR FURNITURE</b>", "🚚 <b>DELIVERY</b> · " + esc(items[0].category) + " · <b>" + items.length + " products</b>", "",
      "<b>PRODUCT IDs</b>", ...prods, "",
      "<b>CUSTOMER</b>", c.name ? "👤 " + esc(clip(c.name, 80)) + (c.id ? " (ID " + esc(c.id) + ")" : "") : false, c.phone ? "📞 " + esc(clip(c.phone, 60)) : false, c.location ? "📍 " + esc(clip(c.location, 120)) + ' · <a href="' + esc(mapLink(c.location)) + '">🗺 Map</a>' : false, geoLine(w.geo),
      hasPay ? "" : false, hasPay ? "<b>PAYMENT</b>" : false,
      ln(S.total, "🏷 Total payment: <b>" + esc(String(S.total)) + " Birr</b>"), ln(S.advance, "💵 Advance: " + esc(String(S.advance)) + " Birr"), hasPay ? (S.balance > 0 ? "💰 Remaining: <b>" + esc(String(S.balance)) + " Birr</b>" : "✅ Paid in full") : false, ln(S.fee, "🚚 Delivery fee: " + esc(String(S.fee)) + " Birr"),
      S.due > 0 ? "💳 <b>To collect: " + esc(String(S.due)) + " Birr</b>" + (S.fee > 0 && S.balance > 0 ? " (remaining + delivery fee)" : S.fee > 0 ? " (delivery fee)" : " (remaining)") : (hasPay ? "✅ Nothing to collect" : false),
      "", "<b>DELIVERY SCHEDULE</b>", "📅 Date: " + esc(w.shown) + (dayAm(w.date) ? " · <b>" + esc(dayAm(w.date)) + "</b>" : ""), "🕒 Departure: <b>" + esc(w.time) + "</b>" + (w.arrive ? " · Arrival (ETA): <b>" + esc(w.arrive) + "</b>" : ""),
      w.from ? "📍 Pickup point: " + esc(clip(w.from, 70)) : false, w.to ? "🏁 Drop-off destination: " + esc(clip(w.to, 70)) : false,
      clip(note, 200) ? "📝 " + esc(clip(note, 200)) : false, "", "Sent by " + esc(clip(by, 60))
    ], max || 1024);
  }
  async function userAlbum(acc, g, bufs, caption) { // one album from the admin's own account (the first photo carries the caption)
    const entity = await resolveTarget(acc, g), replyTo = g.topic > 1 ? Number(g.topic) : undefined, tmps = [];
    try {
      for (const b of bufs) { const ext = b.slice(0, 4).toString("hex") === "89504e47" ? ".png" : b.slice(0, 4).toString("hex") === "52494646" ? ".webp" : ".jpg"; const t = path.join(os.tmpdir(), "ambar-dr-" + uid() + ext); fs.writeFileSync(t, b); tmps.push(t); }
      const r = await acc.client.sendFile(entity, { file: tmps, caption, parseMode: "html", forceDocument: false, ...(replyTo ? { replyTo } : {}) });
      return Array.isArray(r) ? r[0] : r;
    } finally { tmps.forEach(t => fs.unlink(t, () => {})); }
  }
  async function botAlbum(g, bufs, caption) { // one album from the bot
    const topic = g.topic > 1 ? g.topic : 0;
    const r = await ctx.tgApi.sendForm("sendMediaGroup", () => {
      const fd = new FormData(); fd.append("chat_id", chatKey(g)); if (topic) fd.append("message_thread_id", String(topic));
      fd.append("media", JSON.stringify(bufs.map((_, i) => ({ type: "photo", media: "attach://p" + i, ...(i === 0 ? { caption, parse_mode: "HTML" } : {}) }))));
      bufs.forEach((b, i) => fd.append("p" + i, new Blob([b], { type: "image/jpeg" }), "p" + i + ".jpg"));
      return fd;
    });
    const m = Array.isArray(r) ? r[0] : r; return m ? { id: m.message_id } : null;
  }
  async function sendBundle(ids, actor, o) {
    const g = groupOf(actor, "group"); if (!g) return { ok: false, error: "First choose the driver group (Driver page → Telegram groups → Driver group)." };
    const w = cleanWhen(o?.when); if (!w) return { ok: false, error: "Fill the delivery date and the delivery time first." };
    if (w.geoBad) return { ok: false, error: 'The exact location is not valid. Paste a Google Maps link or "latitude, longitude", or press Clear.' };
    ids = [...new Set((ids || []).map(x => String(x || "")).filter(Boolean))];
    if (ids.length < 2) return { ok: false, error: "Tick at least 2 products of the same customer." };
    if (ids.length > 10) return { ok: false, error: "A message can hold up to 10 photos. Send the products in groups of 10 or fewer." };
    const prods = ids.map(id => allProducts().find(x => x.id === id)); if (prods.some(p => !p || (p.status !== "stock" && p.status !== "sold"))) return { ok: false, error: "One of the products was not found." };
    const items = [];
    for (const p of prods) {
      const it = itemOf(p); if (it?.state === "delivered") return { ok: false, error: labelOf(p) + " was already delivered." };
      const b = build(p); if (b.type !== AMBAR) return { ok: false, error: labelOf(p) + " is not set to By Ambar Delivery." };
      items.push(b);
    }
    if (new Set(items.map(custKeyOf)).size > 1) return { ok: false, error: "These products belong to different customers. Tick only the products of ONE customer." };
    const S = bundleSums(items, o), by = clip(actor?.name || "Admin", 60), note = clip(o?.note, 300), acc = accountOf(actor), caption = bundleCaption(items, S, w, note, by, 1024);
    const bufs = []; for (const p of prods) { const b = await photoBuf(p, orderOfProduct(p)); if (b) bufs.push(b); }
    const bid = uid(); let via = "", first = null, err = "", pinErr = "";
    if (acc?.ready) { try { first = bufs.length > 1 ? await userAlbum(acc, g, bufs, caption) : await userPost(acc, g, bufs[0] || null, caption); via = "your Telegram account"; } catch (e) { err = tgFriendly(e); }
      if (via && w.geo) { try { await sendGeoPin(acc, g, w.geo, first?.id); } catch (e) { pinErr = "The products were posted, but the map pin could not be sent: " + tgFriendly(e) + " (the exact-location link is in the post)."; } } }
    if (!via) {
      try { first = bufs.length > 1 ? await botAlbum(g, bufs, caption) : (await botPost(g, bufs[0] || null, caption), null); via = "the AMBAR bot"; err = ""; }
      catch (e) { return { ok: false, error: err ? err + " (bot: " + botFriendly(e) + ")" : botFriendly(e) + (acc?.ready ? "" : " — or connect your own Telegram account.") }; }
    }
    let btnMsg = null, warn = "";
    try {
      const names = items.map(b => b.code || "").filter(Boolean).join(", ");
      const r = await tg("sendMessage", { chat_id: chatKey(g), ...(g.topic > 1 ? { message_thread_id: g.topic } : {}), ...(first?.id ? { reply_to_message_id: first.id, allow_sending_without_reply: true } : {}), text: "🚚 <b>" + items.length + " products</b> · " + esc(items[0].category) + " · 👤 " + esc(clip(items[0].customer?.name, 60)) + "\n" + esc(clip(names, 300)) + "\nPress when ALL the products are delivered 👇", parse_mode: "HTML", reply_markup: bundleButton(bid, items.length, false) });
      btnMsg = r?.message_id || null;
    } catch (e) { warn = "The products were posted, but the ✅ Delivered button could not be added: " + botFriendly(e); }
    const at = stamp(), common = { state: "sent", sentAt: at, sentTs: Date.now(), sentBy: by, key: keyOf(actor), dest: groupOf(actor, "delivered"), via, bundle: bid, note, whenDate: w.date, whenTime: w.time, whenArrive: w.arrive, whenFrom: w.from, whenTo: w.to, whenLat: w.geo ? w.geo.lat : null, whenLng: w.geo ? w.geo.lng : null };
    prods.forEach(p => { db.items[p.id] = { sig: sigOf(p), ...common }; });
    db.bundles[bid] = { id: bid, ids, state: "sent", sentAt: at, sentBy: by, key: keyOf(actor), dest: groupOf(actor, "delivered"), btnMsg, btnChat: chatKey(g), via, sums: S, customer: items[0].customer, category: items[0].category, labels: items.map(b => (b.code || "") + (b.model ? "-" + b.model : "")) };
    persist();
    if (w.geo && via !== "your Telegram account" && !pinErr) pinErr = "The exact-location link is in the post, but the real map pin is sent only from your own Telegram account.";
    return { ok: true, via, warning: [err ? "" : warn, pinErr].filter(Boolean).join(" "), count: items.length, sums: S };
  }
  function bundleDeliveredCaption(bd, who, at, max) {
    const c = bd.customer || {}, S = bd.sums || {};
    return capLines(["<b>AMBAR FURNITURE</b>", "✅ <b>DELIVERED</b> · " + esc(bd.category || "") + " · <b>" + (bd.ids || []).length + " products</b>", "", "<b>PRODUCT IDs</b>", ...(bd.labels || []).map((l, i) => (i + 1) + ". <b>" + esc(clip(l, 60)) + "</b>"), "",
      "<b>CUSTOMER</b>", c.name ? "👤 " + esc(c.name) + (c.id ? " (ID " + esc(c.id) + ")" : "") : false, c.phone ? "📞 " + esc(c.phone) : false, c.location ? "📍 " + esc(c.location) : false,
      S.due > 0 ? "" : false, S.due > 0 ? "💳 To collect was: " + esc(String(S.due)) + " Birr" : false,
      "", "🚚 Delivered by " + esc(clip(who, 60)) + " · " + esc(at), bd.sentBy ? "Sent to the driver by " + esc(clip(bd.sentBy, 60)) : false], max || 1000);
  }
  // marks every product of the message delivered and posts ONE message in the Delivered topic → { ok, already, warn[] }
  async function finishBundle(bd, who, at) {
    if (bd.state === "delivered") return { ok: true, already: true, warn: [] };
    const warn = [];
    for (const id of bd.ids || []) { const p = allProducts().find(x => x.id === id), it = db.items[id]; if (!p) continue; const rec = it && it.sig === sigOf(p) ? it : (db.items[id] = { sig: sigOf(p), sentBy: bd.sentBy, key: bd.key, dest: bd.dest }); rec.state = "delivered"; rec.deliveredAt = at; rec.deliveredTs = Date.now(); rec.deliveredBy = who; rec.bundle = bd.id; }
    bd.state = "delivered"; bd.deliveredAt = at; bd.deliveredBy = who; persist(); for (const id of bd.ids || []) afterDelivered(id, who);
    if (bd.dest) {
      try { const p0 = allProducts().find(x => x.id === (bd.ids || [])[0]); await postPlain(actorOfKey(bd.key || "open"), bd.dest, p0 ? await photoBuf(p0, orderOfProduct(p0)) : null, bundleDeliveredCaption(bd, who, at, 1000)); }
      catch (e) { warn.push("could not post in the Delivered topic: " + clip(e.message, 100)); }
    } else warn.push("no Delivered topic is chosen yet");
    return { ok: true, warn };
  }
  const bundleBtnText = (bd, who, at) => "✅ <b>DELIVERED</b> · <b>" + (bd.ids || []).length + " products</b>\n" + esc(clip((bd.labels || []).join(", "), 300)) + "\n🚚 " + esc(who) + " · " + esc(at);

  // ── the ✅ Delivered button in the driver group ─────────────────────────────────────────────
  let cbChain = Promise.resolve(); // one press at a time (two people can press the same post)
  // v366: ▶️ START — saved with the time; the time on the road (Start → Delivered) goes into the delivery analysis
  async function startItem(p, who, at, edit = true) {
    const it = db.items[p.id];
    if (!it || it.state === "delivered") return { ok: false, error: it ? "This product was already delivered." : "Send it to the driver first." };
    if (it.state !== "sent") return { ok: false, error: "Send it to the driver first." };
    if (it.startedAt) return { ok: true, already: true };
    it.startedAt = at; it.startedTs = Date.now(); it.startedBy = who; persist();
    if (edit && it.btnMsg && it.btnChat && !it.bundle) { try { await tg("editMessageReplyMarkup", { chat_id: it.btnChat, message_id: it.btnMsg, reply_markup: deliveredButton(p.id, true) }); } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Driver: could not update the buttons:", e?.message || e); } }
    return { ok: true };
  }
  async function startBundle(bd, who, at, edit = true) {
    if (bd.state === "delivered") return { ok: false, error: "Already marked as delivered." };
    if (bd.startedAt) return { ok: true, already: true };
    bd.startedAt = at; bd.startedBy = who;
    for (const id of bd.ids || []) { const rec = db.items[id]; if (rec && rec.state === "sent" && !rec.startedAt) { rec.startedAt = at; rec.startedTs = Date.now(); rec.startedBy = who; } }
    persist();
    if (edit && bd.btnMsg && bd.btnChat) { try { await tg("editMessageReplyMarkup", { chat_id: bd.btnChat, message_id: bd.btnMsg, reply_markup: bundleButton(bd.id, (bd.ids || []).length, true) }); } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Driver: could not update the buttons:", e?.message || e); } }
    return { ok: true };
  }
  function handleCallback(cb) { const run = cbChain.then(() => handleCallbackNow(cb)); cbChain = run.catch(() => {}); return run; }
  async function handleCallbackNow(cb) {
    const mt = /^dr:t:([0-9a-f]{6,32})$/.exec(String(cb?.data || "")); if (mt) return await handleTaskCallback(cb, mt[1]); // v267: ✅ Done on an extra schedule
    const m = /^dr:(d|n|b|s|sb):([0-9a-f]{6,32})?$/.exec(String(cb?.data || "")); if (!m) return false;
    const answer = (text, alert) => tg("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190), ...(alert ? { show_alert: true } : {}) }).catch(() => {});
    if (m[1] === "n") { await answer(""); return true; }
    const who = clip([cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ") || cb.from?.username || "Driver", 60);
    if (m[1] === "s" || m[1] === "sb") { // v366: ▶️ Start — the driver is leaving (the keyboard then only keeps ✅ Delivered)
      const at = stamp(); let r;
      if (m[1] === "sb") { const bd = db.bundles[m[2]]; if (!bd) { await answer("These products were not found any more.", true); return true; } r = await startBundle(bd, who, at, false); }
      else { const p0 = allProducts().find(x => x.id === m[2]); if (!p0) { await answer("This product was not found any more.", true); return true; } r = await startItem(p0, who, at, false); }
      if (r.ok && cb.message?.chat?.id && cb.message?.message_id) { try { await tg("editMessageReplyMarkup", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, reply_markup: m[1] === "sb" ? bundleButton(m[2], (db.bundles[m[2]]?.ids || []).length, true) : deliveredButton(m[2], true) }); } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Driver: could not update the buttons:", e?.message || e); } }
      await answer(r.ok ? (r.already ? "Already started." : "🚚 Started — drive safe! Press ✅ Delivered when you arrive.") : (r.error || "Could not start."), !r.ok);
      return true;
    }
    if (m[1] === "b") { // v330: ✅ Delivered (all) on a message with several products
      const bd = db.bundles[m[2]], chat0 = cb.message?.chat?.id, mid0 = cb.message?.message_id;
      const mark0 = async (text, html) => { if (!chat0 || !mid0) return; try { await tg("editMessageText", { chat_id: chat0, message_id: mid0, text: String(html || text).slice(0, 4000), parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text, callback_data: "dr:n:" }]] } }); } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Driver: could not edit the bundle post:", e?.message || e); } };
      if (!bd) { await answer("These products were not found any more.", true); await mark0("✔ Not found"); return true; }
      if (bd.state === "delivered") { await answer("Already marked as delivered."); await mark0("✔ Delivered · " + (bd.deliveredBy || "")); return true; }
      const at0 = stamp(), r0 = await finishBundle(bd, who, at0);
      await mark0("✔ Delivered · " + who + " · " + at0, bundleBtnText(bd, who, at0));
      await answer("✅ Delivered (" + (bd.ids || []).length + " products) — thank you" + (r0.warn.length ? " (" + r0.warn.join("; ") + ")" : ""), !!r0.warn.length);
      return true;
    }
    const p = allProducts().find(x => x.id === m[2]), it = p ? db.items[p.id] : null;
    const chat = cb.message?.chat?.id, mid = cb.message?.message_id;
    const mark = async (text, html) => {
      if (!chat || !mid) return;
      try {
        if (cb.message.photo) await tg("editMessageCaption", { chat_id: chat, message_id: mid, caption: String(html || text).slice(0, 1024), parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text, callback_data: "dr:n:" }]] } });
        else await tg("editMessageText", { chat_id: chat, message_id: mid, text: String(html || text).slice(0, 4000), parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text, callback_data: "dr:n:" }]] } });
      } catch (e) { if (!/not modified/i.test(String(e?.message || e))) console.warn("Driver: could not edit the post:", e?.message || e); }
    };
    if (!p || !it) { await answer("This product was not found any more.", true); await mark("✔ Not found"); return true; }
    if (it.state === "delivered") { await answer("Already marked as delivered."); await mark("✔ Delivered · " + (it.deliveredBy || "")); return true; }
    const at = stamp(), b = build(p);
    it.state = "delivered"; it.deliveredAt = at; it.deliveredTs = Date.now(); it.deliveredBy = who; persist(); afterDelivered(p.id, who);
    const status = "✔ Delivered · " + who + " · " + at;
    await mark(status, cb.message?.photo && it.capHtml ? it.capHtml + "\n\n✅ <b>DELIVERED</b> · " + esc(who) + " · " + esc(at) : "✅ <b>DELIVERED</b> · <b>" + esc(labelOf(b)) + "</b>\n🚚 " + esc(who) + " · " + esc(at));
    // → the assigned DELIVERED topic (written from the admin's own account when possible, else the bot)
    const dest = it.dest; let note = "";
    if (dest) {
      try { await postPlain(actorOfKey(it.key || "open"), dest, await photoBuf(p, orderOfProduct(p)), deliveredCaption(b, who, at, it.sentBy, 1000)); }
      catch (e) { note = " (could not post in the Delivered topic: " + clip(e.message, 100) + ")"; console.warn("Driver: delivered post failed:", e.message); }
    } else note = " (no Delivered topic is chosen yet)";
    await answer("✅ Delivered — thank you" + note, !!note);
    return true;
  }

  // v194b: ✅ Delivered pressed in the MINI APP (same result as the Telegram button)
  async function deliverFromApp(p, actor) {
    const it = db.items[p.id];
    if (it && it.state === "delivered") return { ok: false, error: "Already marked as delivered." };
    const who = clip(actor?.name || "Admin", 60), at = stamp(), b = build(p);
    const rec = it && it.sig === sigOf(p) ? it : (db.items[p.id] = { sig: sigOf(p), sentBy: "", key: keyOf(actor), dest: groupOf(actor, "delivered") });
    rec.state = "delivered"; rec.deliveredAt = at; rec.deliveredTs = Date.now(); rec.deliveredBy = who; persist(); afterDelivered(p.id, who);
    const warn = [];
    if (rec.btnMsg && rec.btnChat) { // the button post in the driver group changes to DELIVERED
      const status = "✔ Delivered · " + who + " · " + at, kb = { inline_keyboard: [[{ text: status, callback_data: "dr:n:" }]] };
      try {
        if (rec.btnPhoto && rec.capHtml) await tg("editMessageCaption", { chat_id: rec.btnChat, message_id: rec.btnMsg, caption: (rec.capHtml + "\n\n✅ <b>DELIVERED</b> · " + esc(who) + " · " + esc(at)).slice(0, 1024), parse_mode: "HTML", reply_markup: kb });
        else await tg("editMessageText", { chat_id: rec.btnChat, message_id: rec.btnMsg, text: "✅ <b>DELIVERED</b> · <b>" + esc(labelOf(b)) + "</b>\n🚚 " + esc(who) + " · " + esc(at), parse_mode: "HTML", reply_markup: kb });
      } catch (e) { if (!/not modified/i.test(String(e?.message || e))) warn.push("the driver group post could not be updated"); }
    }
    if (rec.dest) {
      try { await postPlain(actorOfKey(rec.key || "open"), rec.dest, await photoBuf(p, orderOfProduct(p)), deliveredCaption(b, who, at, rec.sentBy, 1000)); }
      catch (e) { warn.push("could not post in the Delivered topic: " + clip(e.message, 100)); }
    } else warn.push("no Delivered topic is chosen yet");
    return { ok: true, label: labelOf(p), warning: warn.length ? "Marked delivered, but " + warn.join("; ") + "." : "" };
  }

  // ── v331: ↩ UNDO DELIVERED — a product marked delivered by mistake goes back to the not-delivered list,
  //    and the button in the driver group is ENABLED again (✅ Delivered). A product that was sent to the driver goes back to
  //    "On the way"; one that was never sent goes back to "Waiting". The post already written in the Delivered topic stays there.
  const clearDelivered = rec => { for (const k of ["deliveredAt", "deliveredTs", "deliveredBy", "own"]) delete rec[k]; rec.state = rec.sentAt ? "sent" : "ready"; };
  async function undeliverBundle(bd) {
    const warn = [];
    for (const id of bd.ids || []) { const rec = db.items[id]; if (rec && rec.state === "delivered") clearDelivered(rec); }
    bd.state = "sent"; delete bd.deliveredAt; delete bd.deliveredBy; persist();
    if (bd.btnMsg && bd.btnChat) {
      const n = (bd.ids || []).length;
      try { await tg("editMessageText", { chat_id: bd.btnChat, message_id: bd.btnMsg, text: ("🚚 <b>" + n + " products</b> · " + esc(bd.category || "") + " · 👤 " + esc(clip(bd.customer?.name, 60)) + "\n" + esc(clip((bd.labels || []).join(", "), 300)) + "\nPress when ALL the products are delivered 👇").slice(0, 4000), parse_mode: "HTML", reply_markup: bundleButton(bd.id, n, !!bd.startedAt) }); }
      catch (e) { if (!/not modified/i.test(String(e?.message || e))) warn.push("the button in the driver group could not be enabled again"); }
    }
    return { ok: true, label: (bd.labels || []).join(", "), count: (bd.ids || []).length, warning: warn.length ? "Moved back, but " + warn.join("; ") + "." : "" };
  }
  async function undeliver(p) {
    const it = db.items[p.id];
    if (!it || it.state !== "delivered") return { ok: false, error: "This product is not marked as delivered." };
    if (it.bundle && db.bundles[it.bundle]) return await undeliverBundle(db.bundles[it.bundle]);
    const b = build(p), warn = [];
    clearDelivered(it); persist();
    if (it.btnMsg && it.btnChat) {
      try {
        if (it.btnPhoto && it.capHtml) await tg("editMessageCaption", { chat_id: it.btnChat, message_id: it.btnMsg, caption: it.capHtml.slice(0, 1024), parse_mode: "HTML", reply_markup: deliveredButton(p.id, !!(db.items[p.id] && db.items[p.id].startedAt)) });
        else await tg("editMessageText", { chat_id: it.btnChat, message_id: it.btnMsg, text: "🚚 <b>" + esc(labelOf(b)) + "</b> · " + esc(b.category) + "\nPress when the product is delivered 👇", parse_mode: "HTML", reply_markup: deliveredButton(p.id, !!(db.items[p.id] && db.items[p.id].startedAt)) });
      } catch (e) { if (!/not modified/i.test(String(e?.message || e))) warn.push("the button in the driver group could not be enabled again"); }
    }
    return { ok: true, label: labelOf(p), count: 1, warning: warn.length ? "Moved back, but " + warn.join("; ") + "." : "" };
  }

  // ── v267: extra SCHEDULES for the driver — buy a material · sorting / arrangement · other task ────────────
  // Each schedule has a description, date, Departure time, Arrival time (ETA), Pickup point and Destination; it is posted in the driver
  // group (your own account, the bot adds a ✅ Done button) and can be closed by the driver or in the mini app.
  const doneButton = id => ({ inline_keyboard: [[{ text: "✅ Done", callback_data: "dr:t:" + id }]] });
  const taskPub = t => ({ id: t.id, kind: t.kind, desc: t.desc || "", date: t.date || "", time: t.time || "", arrive: t.arrive || "", from: t.from || "", to: t.to || "", state: t.state, sentAt: t.sentAt || "", sentBy: t.sentBy || "", doneAt: t.doneAt || "", doneBy: t.doneBy || "", count: t.count || 0 });
  const tasksView = () => {
    const all = Object.values(db.tasks), open = all.filter(t => t.state !== "done").sort((a, b) => (b.createdTs || 0) - (a.createdTs || 0)), done = all.filter(t => t.state === "done").sort((a, b) => (b.doneTs || 0) - (a.doneTs || 0)).slice(0, 30);
    return [...open, ...done].map(taskPub);
  };
  function taskCaption(t, by, max) {
    let shown = t.date; try { const e = helpers.ethDate(t.date); if (e) shown += " (Ethiopian " + e + ")"; } catch {}
    const day = dayAm(t.date);
    return capLines([
      "<b>AMBAR FURNITURE</b>", "📋 <b>SCHEDULE</b> · " + esc(t.kind), "",
      "📝 <b>Description</b>", esc(String(t.desc || "").trim().slice(0, 600)), "",
      "<b>TASK SCHEDULE</b>", "📅 Date: " + esc(shown) + (day ? " · <b>" + esc(day) + "</b>" : ""),
      "🕒 Departure: <b>" + esc(t.time) + "</b>" + (t.arrive ? " · Arrival (ETA): <b>" + esc(t.arrive) + "</b>" : ""),
      t.from ? "📍 Pickup point: " + esc(clip(t.from, 120)) : false, t.to ? "🏁 Destination: " + esc(clip(t.to, 120)) : false,
      "", "Sent by " + esc(clip(by, 60))
    ], max || 3900);
  }
  async function sendTask(t, actor) {
    const g = groupOf(actor, "group"); if (!g) return { ok: false, error: "First choose the driver group (Telegram groups → Driver group)." };
    const by = clip(actor?.name || "Admin", 60), acc = accountOf(actor);
    let via = "", btnMsg = null, capHtml = "", err = "";
    if (acc?.ready) {
      try {
        const sent = await userPost(acc, g, null, taskCaption(t, by, 3900)); via = "your Telegram account";
        try {
          const r = await tg("sendMessage", { chat_id: chatKey(g), ...(g.topic > 1 ? { message_thread_id: g.topic } : {}), ...(sent?.id ? { reply_to_message_id: sent.id, allow_sending_without_reply: true } : {}), text: "📋 <b>" + esc(t.kind) + "</b>\nPress when the task is done 👇", parse_mode: "HTML", reply_markup: doneButton(t.id) });
          btnMsg = r?.message_id || null;
        } catch (e) { err = "The schedule was posted, but the ✅ Done button could not be added: " + botFriendly(e); }
      } catch (e) { err = tgFriendly(e); }
    }
    if (!via) {
      capHtml = taskCaption(t, by, 3900);
      try { const r = await botPost(g, null, capHtml, doneButton(t.id)); via = "the AMBAR bot"; btnMsg = r?.message_id || null; err = ""; }
      catch (e) { return { ok: false, error: err ? err + " (bot: " + botFriendly(e) + ")" : botFriendly(e) + (acc?.ready ? "" : " — or connect your own Telegram account.") }; }
    }
    Object.assign(t, { state: "sent", sentAt: stamp(), sentTs: Date.now(), sentBy: by, via, btnMsg, btnChat: chatKey(g), capHtml, count: (t.count || 0) + 1 });
    persist(); return { ok: true, via, warning: err };
  }
  async function markTaskPost(t, who, at) { // the post in the driver group changes to DONE → "" or a short warning
    if (!t.btnMsg || !t.btnChat) return "";
    const status = "✔ Done · " + who + " · " + at, kb = { inline_keyboard: [[{ text: status, callback_data: "dr:n:" }]] };
    const html = t.via === "the AMBAR bot" && t.capHtml ? t.capHtml + "\n\n✅ <b>DONE</b> · " + esc(who) + " · " + esc(at) : "✅ <b>DONE</b> · <b>" + esc(t.kind) + "</b>\n🚚 " + esc(who) + " · " + esc(at);
    try { await tg("editMessageText", { chat_id: t.btnChat, message_id: t.btnMsg, text: html.slice(0, 4000), parse_mode: "HTML", reply_markup: kb }); return ""; }
    catch (e) { return /not modified/i.test(String(e?.message || e)) ? "" : "the driver group post could not be updated"; }
  }
  async function finishTask(t, who) { if (t.state === "done") return ""; const at = stamp(); t.state = "done"; t.doneAt = at; t.doneTs = Date.now(); t.doneBy = who; persist(); return await markTaskPost(t, who, at); }
  async function handleTaskCallback(cb, id) {
    const answer = text => tg("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190) }).catch(() => {});
    const t = db.tasks[id]; if (!t) { await answer("This schedule was not found any more."); return true; }
    if (t.state === "done") { await answer("Already marked as done."); return true; }
    const who = clip([cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ") || cb.from?.username || "Driver", 60);
    await finishTask(t, who); await answer("✅ Done — thank you"); return true;
  }

  // ── routes ──────────────────────────────────────────────────────────────────────────────────
  const router = express.Router();
  router.use(requireAccess);
  router.use((req, res, next) => hasPerm(req.actor, "driver") ? next() : res.status(403).json({ ok: false, error: "The main admin has not given you the Driver section. Ask them to turn it on in Manage Admins." }));
  router.use(express.json({ limit: "1mb" }));
  const NEED = { "/task": "send", "/task/done": "send", "/task/delete": "send", "/send": "send", "/schedule": "send", "/delivered": "send", "/undeliver": "send", "/delivery": "delivery", "/board/type": "delivery", "/board/own-delivered": "send", "/settings": "groups", "/settings/clear": "groups", "/dialogs": "groups", "/topics": "groups", "/resolve": "groups", "/test": "groups" };
  router.use((req, res, next) => { const need = req.method === "POST" ? NEED[req.path.replace(/\/+$/, "")] : null; return !need || canDo(req.actor, "driver", need) ? next() : res.status(403).json({ ok: false, code: "NO_RIGHT", error: NO_RIGHT }); });
  router.get("/state", (req, res) => res.json(view(req.actor)));


  // v249: Quick → Delivery
  router.get("/board", (req, res) => res.json(boardView(req.actor)));
  router.post("/board/type", async (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || "") && (x.orderType === "ORDER" || (x.status === "sold" && !/CUS/i.test(String(x.orderType || "")))));
    if (!p) return res.json({ ...boardView(req.actor), ok: false, error: "Product not found." });
    const r = p.orderType === "ORDER" ? await changeOrderType(p, req.actor, String(req.body?.group || ""), req.body?.fee) : changeSoldType(p, req.actor, String(req.body?.group || ""), req.body?.fee);
    const label = { express: "⚡ By Ambar · Express", economy: "🚚 By Ambar · Economy", own: "🏠 Own delivery" }[String(req.body?.group || "")] || "";
    res.json({ ...boardView(req.actor), ok: r.ok, error: r.error, message: r.ok ? `✅ ${r.label} → ${label}.` + (String(req.body?.group) !== "own" ? " It can now be sent to the delivery." : "") : undefined });
  });
  router.post("/board/own-delivered", (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || "") && (x.orderType === "ORDER" || (x.status === "sold" && !/CUS/i.test(String(x.orderType || "")))));
    if (!p) return res.json({ ...boardView(req.actor), ok: false, error: "Product not found." });
    if (p.status === "workflow") return res.json({ ...boardView(req.actor), ok: false, error: "This product is still in the workshop." });
    if (groupOfType(build(p)) !== "own") return res.json({ ...boardView(req.actor), ok: false, error: "This product goes by Ambar Delivery. Send it to the delivery instead." });
    const r = deliverOwn(p, req.actor);
    res.json({ ...boardView(req.actor), ok: r.ok, error: r.error, message: r.ok ? `✅ ${r.label} marked as delivered (own delivery).` : undefined });
  });

  // v330: several products of ONE customer → ONE message
  router.post("/geo", async (req, res) => { // a pasted Google Maps link / "lat, lng" → the exact coordinates
    const g = await resolveGeo(String(req.body?.text || "").slice(0, 600));
    res.json(g ? { ok: true, lat: g.lat, lng: g.lng, url: geoUrl(g) } : { ok: false, error: "Could not find coordinates in this. Paste a Google Maps link (open the place in Google Maps → Share → Copy link) or type \"latitude, longitude\"." });
  });
  router.post("/send-bundle", async (req, res) => {
    const b = req.body || {};
    const r = await sendBundle(Array.isArray(b.ids) ? b.ids : [], req.actor, { note: b.note, total: b.total, advance: b.advance, fee: b.fee, when: { date: b.deliveryDate, time: b.deliveryTime, arrive: b.arriveTime, from: b.fromPlace, to: b.toPlace, lat: b.lat, lng: b.lng } });
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, warning: r.warning || "", message: r.ok ? `✅ ${r.count} products sent to the driver group as ONE message (posted by ${r.via}) with one ✅ Delivered button.` : undefined });
  });
  router.post("/delivered-bundle", async (req, res) => {
    const bd = db.bundles[String(req.body?.bundle || "")]; if (!bd) return res.json({ ...view(req.actor), ok: false, error: "This message was not found." });
    if (bd.state === "delivered") return res.json({ ...view(req.actor), ok: false, error: "Already marked as delivered." });
    const who = clip(req.actor?.name || "Admin", 60), at = stamp(), r = await finishBundle(bd, who, at), warn = [...r.warn];
    if (bd.btnMsg && bd.btnChat) { try { await tg("editMessageText", { chat_id: bd.btnChat, message_id: bd.btnMsg, text: bundleBtnText(bd, who, at), parse_mode: "HTML", reply_markup: { inline_keyboard: [[{ text: "✔ Delivered · " + who + " · " + at, callback_data: "dr:n:" }]] } }); } catch (e) { if (!/not modified/i.test(String(e?.message || e))) warn.push("the driver group post could not be updated"); } }
    res.json({ ...view(req.actor), ok: true, warning: warn.length ? "Marked delivered, but " + warn.join("; ") + "." : "", message: `✅ ${(bd.ids || []).length} products marked as delivered. They left the Driver section.` });
  });
  router.post("/send", async (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p || (p.status !== "stock" && p.status !== "sold")) return res.json({ ...view(req.actor), ok: false, error: "Product not found." });
    const it = itemOf(p); if (it?.state === "delivered") return res.json({ ...view(req.actor), ok: false, error: "This product was already delivered." });
    const r = await sendToDriver(p, req.actor, req.body?.note, { date: req.body?.deliveryDate, time: req.body?.deliveryTime, arrive: req.body?.arriveTime, from: req.body?.fromPlace, to: req.body?.toPlace, lat: req.body?.lat, lng: req.body?.lng });
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, warning: r.warning || "", message: r.ok ? `✅ ${labelOf(p)} sent to the driver group (posted by ${r.via}) with a ✅ Delivered button.` : undefined });
  });
  // v218: choose / change the delivery date + time (Ethiopia) of a product without sending it (or before sending it again)
  router.post("/schedule", (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p || (p.status !== "stock" && p.status !== "sold")) return res.json({ ...view(req.actor), ok: false, error: "Product not found." });
    const w = cleanWhen({ date: req.body?.deliveryDate, time: req.body?.deliveryTime, arrive: req.body?.arriveTime, from: req.body?.fromPlace, to: req.body?.toPlace, lat: req.body?.lat, lng: req.body?.lng }); if (!w) return res.json({ ...view(req.actor), ok: false, error: "Choose the delivery date and the delivery time." });
    if (w.geoBad) return res.json({ ...view(req.actor), ok: false, error: 'The exact location is not valid. Paste a Google Maps link or "latitude, longitude", or press Clear.' });
    const it = itemOf(p); if (it?.state === "delivered") return res.json({ ...view(req.actor), ok: false, error: "This product was already delivered." });
    const has = k => req.body?.[k] !== undefined; // a quick save of only the date or one time keeps the other saved values
    const keep = it || db.items[p.id] && db.items[p.id].sig === sigOf(p) && db.items[p.id] || {};
    const fld = { whenDate: w.date, whenTime: w.time, whenArrive: has("arriveTime") ? w.arrive : keep.whenArrive || "", whenFrom: has("fromPlace") ? w.from : keep.whenFrom || "", whenTo: has("toPlace") ? w.to : keep.whenTo || "", ...(has("lat") || has("lng") ? { whenLat: w.geo ? w.geo.lat : null, whenLng: w.geo ? w.geo.lng : null } : {}) };
    if (it) Object.assign(it, fld); else db.items[p.id] = { sig: sigOf(p), state: "planned", ...fld, key: keyOf(req.actor) };
    persist();
    res.json({ ...view(req.actor), ok: true, message: `📅 ${labelOf(p)} scheduled for ${w.shown} · departs ${w.time}${w.arrive ? ", arrives " + w.arrive : ""}.` + (it?.state === "sent" ? " The driver group still shows the old time — press ↻ Send again to update it." : "") });
  });
  // v267: extra schedules (buy material · sorting · other)
  router.post("/task", async (req, res) => {
    const b = req.body || {}, kind = TASK_KINDS.find(k => k === String(b.kind || ""));
    const fail = error => res.json({ ...view(req.actor), ok: false, error });
    if (!kind) return fail("Choose the schedule type.");
    const w = cleanWhen({ date: b.deliveryDate, time: b.deliveryTime, arrive: b.arriveTime, from: b.fromPlace, to: b.toPlace });
    if (!w) return fail("Choose the date, the departure time and the arrival time.");
    if (!w.arrive) return fail("Choose the arrival time (ETA).");
    if (w.arrive <= w.time) return fail("The arrival time must be later than the departure time.");
    if (!w.from) return fail("Write the pickup point (origin).");
    if (!w.to) return fail("Write the destination.");
    const desc = String(b.desc || "").replace(/\r/g, "").trim().slice(0, 600); if (!desc) return fail("Write the description (what the driver has to do).");
    let t = b.id ? db.tasks[String(b.id)] : null;
    if (b.id && !t) return fail("This schedule was not found.");
    if (t && t.state === "done") return fail("This schedule is already done.");
    if (!t) { t = { id: uid(), state: "planned", createdTs: Date.now(), createdBy: clip(req.actor?.name || "Admin", 60), key: keyOf(req.actor) }; db.tasks[t.id] = t; }
    Object.assign(t, { kind, desc, date: w.date, time: w.time, arrive: w.arrive, from: w.from, to: w.to });
    if (b.send) {
      const r = await sendTask(t, req.actor);
      if (!r.ok) { persist(); return res.json({ ...view(req.actor), ok: false, error: r.error + " The schedule was saved — press Send again after fixing it." }); }
      return res.json({ ...view(req.actor), ok: true, warning: r.warning || "", message: `✅ ${kind} schedule sent to the driver group (posted by ${r.via}) with a ✅ Done button.` });
    }
    persist(); res.json({ ...view(req.actor), ok: true, message: `💾 ${kind} schedule saved.` });
  });
  router.post("/task/done", async (req, res) => {
    const t = db.tasks[String(req.body?.id || "")]; if (!t) return res.json({ ...view(req.actor), ok: false, error: "Schedule not found." });
    if (t.state === "done") return res.json({ ...view(req.actor), ok: false, error: "Already marked as done." });
    const w = await finishTask(t, clip(req.actor?.name || "Admin", 60));
    res.json({ ...view(req.actor), ok: true, warning: w ? "Marked done, but " + w + "." : "", message: `✅ ${t.kind} schedule marked as done.` });
  });
  router.post("/task/delete", (req, res) => {
    const t = db.tasks[String(req.body?.id || "")]; if (!t) return res.json({ ...view(req.actor), ok: false, error: "Schedule not found." });
    delete db.tasks[t.id]; persist(); res.json({ ...view(req.actor), ok: true, message: "🗑 Schedule removed." });
  });
  router.post("/undeliver", async (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p) return res.json({ ...view(req.actor), ok: false, error: "Product not found." });
    const r = await undeliver(p);
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, warning: r.warning || "", message: r.ok ? `↩ ${r.label} is NOT delivered again — it is back in the ${(db.items[p.id] || {}).state === "sent" ? "On the way" : "Waiting"} list` + (r.count > 1 ? ` (${r.count} products)` : "") + ". The ✅ Delivered button in the group is enabled again." : undefined });
  });
  router.post("/start", async (req, res) => { // v366: ▶️ Start from the app (same as the driver pressing ▶️ Start in the group)
    const who = clip(req.actor?.name || "Admin", 60), at = stamp(), bid = String(req.body?.bundle || "");
    if (bid) { const bd = db.bundles[bid]; if (!bd) return res.json({ ...view(req.actor), ok: false, error: "This message was not found." }); const r = await startBundle(bd, who, at); return res.json({ ...view(req.actor), ok: r.ok, error: r.error, message: r.ok ? `🚚 Started — ${(bd.ids || []).length} products are on the road. Press ✅ Delivered when they arrive.` : undefined }); }
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p || (p.status !== "stock" && p.status !== "sold")) return res.json({ ...view(req.actor), ok: false, error: "Product not found." });
    const r = await startItem(p, who, at);
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, message: r.ok ? `🚚 ${labelOf(p)} started — it is on the road. Press ✅ Delivered when it arrives.` : undefined });
  });
  router.post("/delivered", async (req, res) => {
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p || (p.status !== "stock" && p.status !== "sold")) return res.json({ ...view(req.actor), ok: false, error: "Product not found." });
    const r = await deliverFromApp(p, req.actor);
    res.json({ ...view(req.actor), ok: r.ok, error: r.error, warning: r.warning || "", message: r.ok ? `✅ ${r.label} marked as delivered. It left the Driver section.` : undefined });
  });
  router.post("/delivery", (req, res) => { // a SOLD OUT product: how does the customer get it?
    const p = allProducts().find(x => x.id === String(req.body?.id || ""));
    if (!p || p.status !== "sold" || p.orderType === "ORDER") return res.json({ ...view(req.actor), ok: false, error: "Only a Sold Out product can get a delivery choice." });
    const type = req.body?.type === AMBAR ? AMBAR : SELF, service = /^express$/i.test(String(req.body?.service || "")) ? "Express" : "Economy";
    setDelivery(p.id, { type, service }, req.actor?.name);
    res.json({ ...view(req.actor), ok: true, message: type === AMBAR ? `🚚 ${labelOf(p)} → By Ambar Delivery · ${service}. It is now in the Driver section.` : `🏠 ${labelOf(p)} → Self Pick Up (not in the Driver section).` });
  });
  function setDelivery(id, d, by) { // also used by Products / Customer ID right after a product is marked Sold Out
    const p = allProducts().find(x => x.id === String(id || "")); if (!p) return false;
    const soldAt = p.sold ? p.sold.at : "", old = db.delivery[p.id] && db.delivery[p.id].sold === soldAt ? db.delivery[p.id].pay : undefined, n = v => Math.max(0, Math.round((Number(v) || 0) * 100) / 100);
    const pay = d?.pay && typeof d.pay === "object" ? { total: n(d.pay.total), advance: n(d.pay.advance), balance: n(d.pay.balance), fee: n(d.pay.fee) } : old; // v220: price · advance · remaining balance · delivery fee typed when the product was sold
    db.delivery[p.id] = { type: d?.type === AMBAR ? AMBAR : SELF, service: /^express$/i.test(String(d?.service || "")) ? "Express" : "Economy", sold: soldAt, by: clip(by, 60), at: stamp(), ...(pay ? { pay } : {}) };
    persist(); return true;
  }

  // v201: the Telegram groups are chosen by the main admin and used for all admins
  // v202: …or by an admin the main admin switched "Telegram groups" ON for — their choice is saved as the shared (main admin) group.
  router.use(["/settings", "/settings/clear"], (req, res, next) => {
    if (isOwnerA(req.actor)) return next();
    if (!(req.actor?.perms || []).includes("tggroups") || req.actor?.viewer) return res.json({ ...view(req.actor), ok: false, error: "🔒 The Telegram groups are chosen by the main admin. Ask the main admin to switch “Telegram groups” on for you in Manage Admins." });
    req.actor = { ...req.actor, telegramId: String((ctx.ownerIds || [])[0] || "") }; next();
  });
  router.post("/settings", (req, res) => {
    const g = cleanGroup(req.body?.group); if (!g) return res.json({ ok: false, error: "Choose a Telegram group first." });
    const k = keyOf(req.actor), old = db.admins[k] || {}, kind = req.body?.kind === "delivered" ? "delivered" : "group", other = old[kind === "group" ? "delivered" : "group"];
    if (sameSpot(g, other)) return res.json({ ok: false, error: "The driver group and the Delivered topic must be two different places. Choose another topic." });
    db.admins[k] = { ...old, [kind]: g, updatedAt: stamp() }; persist();
    res.json({ ...view(req.actor), message: kind === "delivered" ? "✅ Saved. Delivered products are posted in " + groupName(g) + "." : "✅ Saved. Products are sent to " + groupName(g) + "." });
  });
  router.post("/settings/clear", (req, res) => {
    const k = keyOf(req.actor), old = db.admins[k] || {}, kind = req.body?.kind === "delivered" ? "delivered" : "group";
    delete old[kind]; if (old.group || old.delivered) db.admins[k] = old; else delete db.admins[k];
    persist(); res.json({ ...view(req.actor), message: kind === "delivered" ? "Delivered topic removed." : "Driver group removed." });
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
    const kind = req.body?.kind === "delivered" ? "delivered" : "group", g = groupOf(req.actor, kind);
    if (!g) return res.json({ ok: false, error: kind === "delivered" ? "First choose the Delivered topic." : "First choose the driver group." });
    try { const via = await postPlain(req.actor, g, null, `<b>AMBAR ${kind === "delivered" ? "DELIVERED" : "DRIVER"} TEST</b>\n${kind === "delivered" ? "Delivered products from" : "This group receives products to deliver from"} ${esc(clip(req.actor?.name || "the admin", 60))}.`); res.json({ ok: true, message: "✅ Test message posted in " + groupName(g) + " (sent by " + via + ")." }); }
    catch (e) { res.json({ ok: false, error: e.message }); }
  });
  app.use("/api/driver", router);
  // Home badge (any admin who has the Driver section)
  app.get("/api/driver-badge", requireAccess, (req, res) => hasPerm(req.actor, "driver") ? res.json({ ok: true, ...badgeCount() }) : res.status(403).json({ ok: false }));

  // v231 START ALL NEW: delivery choices + driver records of the erased products are cleared; the driver / delivered Telegram groups are kept.
  const zeroSnapshot = () => JSON.parse(JSON.stringify({ delivery: db.delivery, items: db.items, tasks: db.tasks, bundles: db.bundles }));
  async function zeroWipe() { const n = { items: Object.keys(db.items).length }; db.delivery = {}; db.items = {}; db.tasks = {}; db.bundles = {}; await persist(); return n; }
  async function zeroRestore(snap) { if (!snap || typeof snap !== "object") return false; db.delivery = snap.delivery && typeof snap.delivery === "object" ? snap.delivery : {}; db.items = snap.items && typeof snap.items === "object" ? snap.items : {}; db.tasks = snap.tasks && typeof snap.tasks === "object" ? snap.tasks : {}; db.bundles = snap.bundles && typeof snap.bundles === "object" ? snap.bundles : {}; await persist(); return true; }
  const isDelivered = id => db.items[id]?.state === "delivered";
  // v352: a product was edited (Products page) → the driver post that the AMBAR bot made (photo caption) follows the new details. Posts made from the admin's own account cannot be edited by the bot.
  async function refreshPost(id) {
    const p = allProducts().find(x => x.id === String(id || "")); if (!p) return { n: 0 };
    const it = itemOf(p); if (!it || it.state !== "sent" || !it.btnMsg || !it.btnChat) return { n: 0 };
    const b = build(p); if (b.type !== AMBAR) return { n: 0 };
    const w = { date: it.whenDate, time: it.whenTime };
    b.deliveryDate = it.whenDate || ""; b.deliveryTime = it.whenTime || ""; b.dayName = dayAm(it.whenDate); b.departTime = it.whenTime || ""; b.arriveTime = it.whenArrive || ""; b.fromPlace = it.whenFrom || ""; b.toPlace = it.whenTo || ""; b.geo = geoOk(+it.whenLat, +it.whenLng) && it.whenLat != null ? { lat: +it.whenLat, lng: +it.whenLng } : null;
    try {
      if (it.btnPhoto && it.capHtml) {
        const cap = driverCaption(b, it.note, it.sentBy, 900);
        await tg("editMessageCaption", { chat_id: it.btnChat, message_id: it.btnMsg, caption: cap.slice(0, 1024), parse_mode: "HTML", reply_markup: deliveredButton(p.id, !!(db.items[p.id] && db.items[p.id].startedAt)) });
        it.capHtml = cap; persist(); return { n: 1 };
      }
    } catch (e) { if (!/not modified/i.test(String(e?.message || e))) return { n: 0, warn: "the driver group post could not be updated" }; }
    return { n: 0 };
  }
  const deliveredAt = id => db.items[id]?.deliveredAt || "";
  function deliveryRecords() { // v366: every delivered product with its times (for the delivery analysis in the PDFs)
    const out = [], prods = allProducts();
    for (const [id, it] of Object.entries(db.items)) {
      if (!it || it.state !== "delivered") continue;
      let group = it.own ? "own" : "", label = id; const p = prods.find(x => x.id === id);
      if (p) { try { const b = build(p); group = group || groupOfType(b); label = labelOf(b); } catch {} }
      out.push({ id, label, group: group || "", by: it.deliveredBy || "", deliveredAt: it.deliveredAt || "", deliveredTs: it.deliveredTs || 0, sentTs: it.sentTs || 0, startedTs: it.startedTs || 0, startedAt: it.startedAt || "", own: !!it.own });
    }
    return out;
  }
  const payOf = p => { const x = dvOf(p); return x && x.pay ? x.pay : null; }; // v365: the price typed when the product was sold / given a delivery (total · advance · balance · fee)
  return { isDelivered, deliveredAt, deliveryRecords, payOf, parseGeo, load, handleCallback, setDelivery, refreshPost, zeroSnapshot, zeroWipe, zeroRestore };
}
module.exports = { register };
