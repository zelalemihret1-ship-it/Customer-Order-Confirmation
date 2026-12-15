// v239: anyone in the group topic can Cut / Add from Telegram (no bot / app access needed); their lines are saved in the mini app and wait for the main admin.
// v238: 📤 Send posts ONLY the ✂️ Cut / ➕ Add buttons (no list); pressing one opens a button wizard in the person's private chat: material type → material → quantity 1-100 → ➕ Add another material → ✅ OK.
// v237: 📤 Send section — post the material list with ✂️ Cut / ➕ Add buttons in the group topic: Send now, or every day (on / off + time).
// v236: the main admin's own movements (cut / add / new / edit) are posted in the selected group topic as well.
// v178: ALERT to the main admin (Telegram message with ✅ Approve / ❌ Reject buttons + red alert on Home and on the Material page) · the sender sees ⏳ Waiting confirmation and gets a Telegram message when it is decided.
// ── MATERIAL v177 (module + page: /material.html) ───────────────────────────────────────────────
// The Material section of the Home screen. Same materials and same movement log as Reports → Material (view-only there).
//   ✂️ Cut · ➕ Add (new material or more stock) · ✏️ Edit (name, type, unit, low-stock alert, stock correction)
// CONFIRMATION: the main admin's own changes apply at once. Every change made by any other admin waits in "Confirmation"
// until the main admin approves it (nothing reaches the stock before that) or rejects it.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const express = require("express");

const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const uid = () => crypto.randomBytes(6).toString("hex");
const numOf = v => { const n = Number(String(v == null ? "" : v).replace(/,/g, "").trim()); return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : NaN; };

function register(app, ctx) {
  const { requireAccess, supabase, baseDir, helpers } = ctx;
  const esc = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const owners = () => [...new Set((ctx.ownerIds || []).map(String).filter(x => /^\d+$/.test(x)))];
  const R = () => ctx.reports || {};
  const DATA_FILE = path.join(baseDir, "material-data.json");
  let db = { editRequests: [], confirmGroup: null, rights: {}, send: { daily: false, time: "08:00", lastDate: "", lastAt: "", lastBy: "" }, savedAt: "" }; // cut + add requests live in Reports (v165 / v175); the edit requests live here

  // ── storage (file + Supabase), same pattern as the other modules ────────────────────────────
  let chain = Promise.resolve();
  const persist = () => (chain = chain.then(async () => {
    db.savedAt = new Date().toISOString();
    try { fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true }); fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "material_data", value: db, updated_at: new Date().toISOString() }); } catch {} }
  }).catch(() => {}));
  async function load() {
    let d = null;
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "material_data").maybeSingle(); if (data?.value && typeof data.value === "object") d = data.value; } catch {} }
    if (!d) { try { d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch {} }
    if (d && typeof d === "object") db = { editRequests: [], confirmGroup: null, rights: {}, send: {}, savedAt: "", ...d };
    if (!db.rights || typeof db.rights !== "object" || Array.isArray(db.rights)) db.rights = {};
    if (!Array.isArray(db.editRequests)) db.editRequests = [];
    db.send = { daily: false, time: "08:00", lastDate: "", lastAt: "", lastBy: "", ...(db.send && typeof db.send === "object" ? db.send : {}) };
  }

  const isOwnerA = a => a?.role === "owner" || a?.role === "open";
  const nowEth = () => { const g = new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }); return { d: helpers.ethDate(g.slice(0, 10)), t: g.slice(11, 16) }; };
  const stamp = () => { const n = nowEth(); return n.d + " " + n.t; };
  const by = a => clip(a?.name || "Admin", 60);
  const tid = a => String(a?.telegramId || "");
  const mine = (a, r) => isOwnerA(a) || String(r.telegramId || "") === tid(a);
  const label = r => (r.material || "") + (r.mtype ? " " + r.mtype : "");
  const reports = () => (typeof R().wsMaterials === "function" ? R().wsMaterials() : { materials: [], groups: [] });
  const findMat = id => reports().materials.find(m => m.id === String(id || ""));

  // ── the three kinds of waiting request, in one common shape for the page ───────────────────
  const st = v => (v && typeof v === "object" ? [v.d, v.t].filter(Boolean).join(" ") : String(v || "")); // v351: Reports stores request times as {d,t} — shown and sorted as "date time"
  const shape = (kind, r) => ({ kind, id: r.id, materialId: r.materialId || "", material: r.material, mtype: r.mtype || "", unit: r.unit || "", qty: r.qty, before: r.before, after: r.after, note: r.note || "", by: r.by || "", telegramId: r.telegramId || "", created: st(r.created), status: r.status, decidedBy: r.decidedBy || "", decidedAt: st(r.decidedAt), decisionNote: r.decisionNote || "", addKind: r.kind || "", changes: r.changes || null });
  function allRequests(actor) {
    const out = [];
    for (const r of (typeof R().wsCutRequests === "function" ? R().wsCutRequests() : [])) out.push(shape("cut", r));
    for (const r of (typeof R().wsAddRequests === "function" ? R().wsAddRequests() : [])) out.push(shape("add", r));
    for (const r of db.editRequests) if (r.status === "pending") out.push(shape("edit", r));
    const pending = out.filter(r => mine(actor, r)).sort((a, b) => String(b.created).localeCompare(String(a.created)));
    const hist = [];
    for (const r of (typeof R().wsAddHistory === "function" ? R().wsAddHistory(isOwnerA(actor) ? "" : tid(actor), 15) : [])) hist.push(shape("add", r));
    for (const r of (typeof R().wsCutHistory === "function" ? R().wsCutHistory(isOwnerA(actor) ? "" : tid(actor), 15) : [])) hist.push(shape("cut", r)); // v351: decided cuts (approved / rejected) are listed too
    for (const r of db.editRequests) if (r.status !== "pending" && mine(actor, r)) hist.push(shape("edit", r));
    hist.sort((a, b) => String(b.decidedAt).localeCompare(String(a.decidedAt)));
    return { pending, history: hist.slice(0, 15) };
  }

  function view(actor) {
    const r = reports(), q = allRequests(actor), owner = isOwnerA(actor);
    return {
      ok: true, me: { name: by(actor), owner }, materials: r.materials, groups: r.groups,
      pending: q.pending, history: q.history, waitingCount: q.pending.length,
      can: { cut: can(actor, "cut"), add: can(actor, "add"), edit: can(actor, "edit") }, confirmGroup: cg(), confirmGroupName: cgName(),
      send: { daily: !!db.send.daily, time: db.send.time, lastAt: db.send.lastAt || "", lastBy: db.send.lastBy || "" },
      admins: owner ? adminList().map(a => ({ telegramId: String(a.telegramId), name: clip(a.name, 60) || "Admin " + a.telegramId, cut: can({ telegramId: a.telegramId }, "cut"), add: can({ telegramId: a.telegramId }, "add"), edit: can({ telegramId: a.telegramId }, "edit") })) : [] // main admin: everything waiting · other admins: their own requests
    };
  }


  // ── v178 ALERTS ─────────────────────────────────────────────────────────────────────────────
  const ICON = { cut: "✂️ Cut", add: "➕ Add", edit: "✏️ Edit" };
  const fnum = n => { n = Number(n); return Number.isFinite(n) ? String(Math.round(n * 1000) / 1000) : "—"; };
  function reqText(q) { // plain description of a waiting request (shape())
    const n = q.material + (q.mtype ? " " + q.mtype : "");
    const L = [];
    if (q.kind === "cut") L.push(`${ICON.cut} · ${n}`, `Quantity: ${fnum(q.qty)} ${q.unit}`, `Stock: ${fnum(q.before)} → ${fnum(q.after)} ${q.unit}`);
    else if (q.kind === "add") L.push(q.addKind === "new" ? `🆕 New material · ${n}` : `${ICON.add} · ${n}`, `Quantity: +${fnum(q.qty)} ${q.unit}`, `Stock: ${fnum(q.before)} → ${fnum(q.after)} ${q.unit}`);
    else {
      L.push(`${ICON.edit} · ${n}`);
      const c = q.changes || {};
      if (c.name && c.name !== q.material) L.push(`Name: ${q.material} → ${c.name}`);
      if ((c.type || "") !== (q.mtype || "")) L.push(`Type: ${q.mtype || "—"} → ${c.type || "—"}`);
      if (c.unit && c.unit !== q.unit) L.push(`Unit: ${q.unit || "—"} → ${c.unit}`);
      if (c.group && c.group !== (c.groupFrom || "")) L.push(`Table: ${c.groupFrom || "—"} → ${c.group}`);
      if (c.min) L.push(`Low-stock alert: ${fnum(c.min)}`);
      if (c.qty !== null && c.qty !== undefined) L.push(`Stock: ${fnum(q.before)} → ${fnum(c.qty)}`);
    }
    return L;
  }
  // 🔔 a waiting request → posted in the Telegram group TOPIC the main admin selected (Material page → Confirmation group). Nothing is sent to private chats.
  const cg = () => db.confirmGroup && db.confirmGroup.chat ? db.confirmGroup : null;
  const cgName = () => { const g = cg(); return g ? (g.title || g.chat) + (g.topic ? " › " + (g.topicTitle || "topic " + g.topic) : "") : ""; };
  const chatKey = g => /^-?\d+$/.test(String(g.chat)) ? String(g.chat) : "@" + String(g.chat).replace(/^@/, "");
  const tgSend = async (text, markup) => {
    const g = cg(); if (!g || !ctx.tgApi) return null;
    try { return await ctx.tgApi.call("sendMessage", { chat_id: chatKey(g), ...(g.topic > 1 ? { message_thread_id: g.topic } : {}), text: text.slice(0, 4000), parse_mode: "HTML", ...(markup ? { reply_markup: markup } : {}) }); } catch (e) { console.warn("Material: could not post in the confirmation topic:", e.message); return null; }
  };
  function alertOwners(q) {
    const txt = ["🔔 <b>MATERIAL — needs main admin confirmation</b>", "", ...reqText(q).map(esc), "", "👤 " + esc(q.by) + (q.created ? " · " + esc(q.created) : ""), q.note ? "📝 " + esc(q.note) : "", "⏳ The stock does NOT change until the main admin approves."].filter(x => x !== "" || true).join("\n");
    tgSend(txt, { inline_keyboard: [[{ text: "✅ Approve", callback_data: `mat:y:${q.kind}:${q.id}` }, { text: "❌ Reject", callback_data: `mat:n:${q.kind}:${q.id}` }]] });
  }
  // v236: every MOVEMENT (the main admin's own cut / add / new / edit, applied at once) is posted in the selected group topic too — the same place as the requests and decisions
  const postMove = (icon, lines, who) => tgSend([icon, "", ...lines.map(esc), "", "👤 " + esc(who) + " · " + esc(stamp())].join("\n"));
  // ── v237 SEND: the material list + ✂️ Cut / ➕ Add buttons posted in the group topic — by hand (📤 Send now) or every day (on / off) ──
  const localNow = () => { const g = new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }); return { date: g.slice(0, 10), time: g.slice(11, 16) }; };
  async function sendButtons(who) {
    if (!cg()) return { ok: false, error: "Choose the group first (Settings → Choose group)." };
    const r = await tgSend("✂️ ➕", { inline_keyboard: [[{ text: "✂️ CUT", callback_data: "mat:open:cut" }, { text: "➕ ADD", callback_data: "mat:open:add" }]] });
    if (!r) return { ok: false, error: "The AMBAR bot could not post there. Add the bot to the group (as admin) and check the topic." };
    db.send.lastAt = stamp(); db.send.lastBy = who || ""; db.send.lastDate = localNow().date; persist();
    return { ok: true };
  }
  // daily: once a day, at the chosen time (checked every 30 s; a failed send is retried every 10 min, 3 times at most)
  let sending = false, tries = 0, tryDate = "", lastTry = 0, timer = null;
  async function dailyTick() {
    if (sending || !db.send.daily || !cg()) return;
    const n = localNow(); if (n.date !== tryDate) { tryDate = n.date; tries = 0; }
    if (db.send.lastDate === n.date || n.time < db.send.time || tries >= 3 || Date.now() - lastTry < 10 * 60 * 1000) return;
    sending = true; tries++; lastTry = Date.now();
    try { const r = await sendButtons("Daily send"); if (!r.ok) console.warn("Material daily send:", r.error); } catch (e) { console.warn("Material daily send:", e.message); } finally { sending = false; }
  }
  const start = async () => { await load(); if (!timer) { timer = setInterval(dailyTick, 30000); setTimeout(dailyTick, 20000); } };
  // 🔘 v238: ✂️ Cut / ➕ Add pressed in the group → a BUTTON wizard opens in the person's private chat with the bot:
  //   (v238b: the menu is posted INSIDE the group topic, one menu per press, headed ✂️ CUT / ➕ ADD + the name; only that person can use it)
  //   material type → material → quantity 1-100 → ➕ Add another material (repeat) → ✅ OK (applies every line, same rules / confirmation as the page).
  const WZ = new Map(); const wkey = (chat, mid) => chat + ":" + mid; // group message → { act, rows:[{id,name,unit,qty}], step, groups, g, page, chat, mid, at }
  const mname = m => m.name + (m.type ? " " + m.type : "");
  const wzGroupList = () => { const r = reports(), g = (r.groups || []).slice(); for (const m of r.materials) if (!g.includes(m.group)) g.push(m.group); return g.filter(x => r.materials.some(m => m.group === x)); };
  // v239: ANYONE in the selected group topic can press ✂️ Cut / ➕ Add and use the menu — they do NOT need the bot or the mini app.
  //   The main admin's lines apply at once. Everyone else's lines (app admins and plain Telegram members) are saved in the mini app as waiting requests
  //   (Material page → Confirmation) and posted in the topic with ✅ Approve / ❌ Reject for the main admin. Nothing reaches the stock before that.
  const sameGroup = cb => {
    const g = cg(), c = cb.message?.chat; if (!g || !c) return false;
    return /^-?\d+$/.test(String(g.chat)) ? String(c.id) === String(g.chat) : String(c.username || "").toLowerCase() === String(g.chat).replace(/^@/, "").toLowerCase();
  };
  const wzActor = cb => {
    const from = String(cb.from?.id || ""), name = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ") || cb.from?.username || "Telegram user";
    if (cb.from?.is_bot) return null;
    if (owners().includes(from)) return { name, telegramId: from, role: "owner" };
    if (!sameGroup(cb)) return null;   // only inside the selected group (the buttons only exist there)
    const ad = adminList().find(x => String(x.telegramId) === from);
    return ad ? { name: clip(ad.name, 60) || name, telegramId: from, role: "admin", perms: ["material"] } : { name: clip(name, 60), telegramId: from, role: "telegram" };
  };
  const wzHead = w => (w.act === "cut" ? "✂️ <b>CUT</b>" : "➕ <b>ADD</b>") + " · 👤 " + esc(w.who || "") + (w.rows.length ? "\n\n" + w.rows.map((x, i) => `${i + 1}. ${esc(x.name)} — ${w.act === "cut" ? "cut " : "+"}${fnum(x.qty)} ${esc(x.unit)}`).join("\n") : "");
  const wzBtns = (...rows) => ({ inline_keyboard: rows.filter(r => r.length) });
  const wzCancel = { text: "❌ Cancel", callback_data: "mat:w:x" };
  function wzScreen(w) {
    const nav = (back) => [...(back ? [{ text: "⬅️ Back", callback_data: "mat:w:back" }] : []), wzCancel];
    if (w.step === "type") {
      w.groups = wzGroupList();
      const row = []; const rows = [];
      w.groups.forEach((g, i) => { row.push({ text: g, callback_data: "mat:w:g:" + i }); if (row.length === 2) rows.push(row.splice(0)); });
      if (row.length) rows.push(row);
      return { text: wzHead(w) + "\n\nChoose the material type:", markup: wzBtns(...rows, nav(w.rows.length > 0)) };
    }
    if (w.step === "mat") {
      const items = reports().materials.filter(m => m.group === w.groups[w.g]);
      return { text: wzHead(w) + "\n\n<b>" + esc(w.groups[w.g] || "") + "</b> — choose the material:", markup: wzBtns(...items.map(m => [{ text: `${mname(m)} · ${fnum(m.qty)} ${m.unit || "pcs"}`.slice(0, 60), callback_data: "mat:w:m:" + m.id }]), nav(true)) };
    }
    if (w.step === "qty") {
      const pg = w.page, nums = []; for (let n = pg * 20 + 1; n <= pg * 20 + 20; n++) nums.push({ text: String(n), callback_data: "mat:w:q:" + n });
      const rows = []; for (let i = 0; i < nums.length; i += 5) rows.push(nums.slice(i, i + 5));
      const pager = []; if (pg > 0) pager.push({ text: `◀️ ${pg * 20 - 19}–${pg * 20}`, callback_data: "mat:w:p:" + (pg - 1) }); if (pg < 4) pager.push({ text: `${pg * 20 + 21}–${pg * 20 + 40} ▶️`, callback_data: "mat:w:p:" + (pg + 1) });
      return { text: wzHead(w) + `\n\n<b>${esc(w.cur.name)}</b> (${w.act === "cut" ? "available" : "now"}: ${fnum(w.cur.stock)} ${esc(w.cur.unit)})\nHow many? (1–100)`, markup: wzBtns(...rows, pager, nav(true)) };
    }
    return { text: wzHead(w) + "\n\nAdd another material, or press OK.", markup: wzBtns([{ text: "➕ Add another material", callback_data: "mat:w:more" }, { text: "✅ OK", callback_data: "mat:w:ok" }], [{ text: "↩️ Remove last", callback_data: "mat:w:rm" }, wzCancel]) };
  }
  async function wzShow(cb, w) {
    const sc = wzScreen(w);
    await ctx.tgApi.call("editMessageText", { chat_id: w.chat, message_id: w.mid, text: sc.text, parse_mode: "HTML", reply_markup: sc.markup }).catch(() => {});
  }
  async function openCallback(cb) {
    const answer = (text, alert) => ctx.tgApi.call("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190), ...(alert ? { show_alert: true } : {}) }).catch(() => {});
    const from = String(cb.from?.id || ""), act = /cut$/.test(cb.data) ? "cut" : "add", a = wzActor(cb);
    if (!a) { await answer("Use these buttons inside the Material group.", true); return true; }
    if (!can(a, act)) { await answer(noRight(act).error, true); return true; }
    if (!reports().materials.length) { await answer("No materials yet.", true); return true; }
    const chat = cb.message?.chat?.id; if (!chat) { await answer("Press the button inside the group.", true); return true; }
    const w = { act, rows: [], step: "type", groups: [], g: 0, page: 0, cur: null, chat, owner: from, who: a.name, mid: 0, at: Date.now() };
    const sc = wzScreen(w);
    try {
      const th = cb.message.message_thread_id;
      const sent = await ctx.tgApi.call("sendMessage", { chat_id: chat, ...(th ? { message_thread_id: th } : {}), text: sc.text, parse_mode: "HTML", reply_markup: sc.markup });
      w.mid = sent.message_id; WZ.set(wkey(chat, w.mid), w); await answer(act === "cut" ? "✂️ Cut menu opened below" : "➕ Add menu opened below");
    } catch (e) { await answer("The bot could not post in this group.", true); }
    return true;
  }
  async function wizardCallback(cb) {
    const answer = (text, alert) => ctx.tgApi.call("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190), ...(alert ? { show_alert: true } : {}) }).catch(() => {});
    const from = String(cb.from?.id || ""), m = /^mat:w:([a-z]+)(?::(\w+))?$/.exec(String(cb.data || "")), key = wkey(cb.message?.chat?.id, cb.message?.message_id), w = WZ.get(key);
    if (!m) return false;
    if (!w || Date.now() - w.at > 3 * 3600 * 1000) { WZ.delete(key); await answer("This menu is old. Press ✂️ Cut or ➕ Add again.", true); return true; }
    if (w.owner !== from) { await answer("This menu belongs to " + w.who + ". Press ✂️ Cut or ➕ Add to open your own.", true); return true; }
    const a = wzActor(cb); if (!a || !can(a, w.act)) { WZ.delete(key); await answer("You do not have access to Material here.", true); return true; }
    w.at = Date.now(); const k = m[1], arg = m[2];
    if (k === "x") { WZ.delete(key); await ctx.tgApi.call("editMessageText", { chat_id: w.chat, message_id: w.mid, text: (w.act === "cut" ? "✂️ CUT" : "➕ ADD") + " · 👤 " + w.who + " — ❌ Cancelled.", reply_markup: { inline_keyboard: [] } }).catch(() => {}); await answer("Cancelled"); return true; }
    if (k === "back") { w.step = w.step === "qty" ? "mat" : w.step === "mat" ? "type" : w.rows.length ? "review" : "type"; if (w.step === "mat" && w.groups.length < 2) w.step = w.rows.length ? "review" : "type"; }
    else if (k === "g") { const i = Number(arg); if (!(i >= 0 && i < w.groups.length)) { await answer("Choose again.", true); return true; } w.g = i; w.step = "mat"; }
    else if (k === "m") { const mt = reports().materials.find(x => x.id === arg); if (!mt) { await answer("Material not found.", true); return true; } w.cur = { id: mt.id, name: mname(mt), unit: mt.unit || "pcs", stock: mt.qty }; w.page = 0; w.step = "qty"; }
    else if (k === "p") { w.page = Math.max(0, Math.min(4, Number(arg) || 0)); }
    else if (k === "q") {
      const n = Number(arg); if (!(n >= 1 && n <= 100) || !w.cur) { await answer("Choose again.", true); return true; }
      const mt = reports().materials.find(x => x.id === w.cur.id), used = w.rows.filter(x => x.id === w.cur.id).reduce((t, x) => t + x.qty, 0);
      if (w.act === "cut" && mt && used + n > mt.qty) { await answer(`Not enough ${w.cur.name}: only ${fnum(mt.qty - used)} ${w.cur.unit} left.`, true); return true; }
      w.rows.push({ id: w.cur.id, name: w.cur.name, unit: w.cur.unit, qty: n }); w.cur = null; w.step = "review";
    }
    else if (k === "more") { w.step = "type"; }
    else if (k === "rm") { w.rows.pop(); w.step = w.rows.length ? "review" : "type"; }
    else if (k === "ok") {
      if (!w.rows.length) { await answer("Choose a material first.", true); return true; }
      WZ.delete(key); const out = []; let pend = false;
      for (const x of w.rows) {
        const r = w.act === "cut" ? cutCore(a, { id: x.id, qty: x.qty, note: "Telegram" }) : addCore(a, { kind: "add", id: x.id, qty: x.qty, note: "Telegram" });
        if (r.ok) { if (r.pendingConfirmation) pend = true; out.push(`✅ ${esc(x.name)} — ${w.act === "cut" ? "cut " : "+"}${fnum(x.qty)} ${esc(x.unit)}`); } else out.push(`⚠️ ${esc(x.name)} — ${esc(r.error || "not saved")}`);
      }
      await ctx.tgApi.call("editMessageText", { chat_id: w.chat, message_id: w.mid, text: (w.act === "cut" ? "✂️ <b>CUT</b>" : "➕ <b>ADD</b>") + " · 👤 " + esc(w.who) + "\n\n" + out.join("\n") + (pend ? "\n\n⏳ Sent to the main admin for confirmation." : ""), parse_mode: "HTML", reply_markup: { inline_keyboard: [] } }).catch(() => {});
      await answer(pend ? "⏳ Sent for confirmation" : "✅ Done"); return true;
    }
    else { await answer("Choose again.", true); return true; }
    await wzShow(cb, w); await answer(); return true;
  }
  function tellSender(q, approved, r, by) {
    if (!q) return;
    const head = approved && r.ok ? "✅ <b>MATERIAL — approved</b>" : "❌ <b>MATERIAL — " + (approved ? "could not be applied" : "rejected") + "</b>";
    tgSend([head, "", ...reqText(q).map(esc), "", "👤 " + esc(q.by), (approved && r.ok ? "Approved" : "Decided") + " by " + esc(by), r.ok ? "" : esc(r.error || "")].join("\n").trim());
  }
  // ── v179 who may Cut / Add (selected by the main admin). No selection yet = allowed (as before).
  const adminList = () => ((typeof ctx.getAppAdmins === "function" ? ctx.getAppAdmins() : []) || []).filter(a => a && /^\d+$/.test(String(a.telegramId)) && !owners().includes(String(a.telegramId)) && (!Array.isArray(a.perms) || a.perms.includes("material") || a.perms.includes("workshop")));
  const can = (a, what) => { if (isOwnerA(a)) return true; const r = db.rights[tid(a)]; if (!r) return true; if (what === "edit" && r.edit === undefined) return r.add !== false; /* older selections: Edit followed Add */ return r[what] !== false; };
  const noRight = what => ({ ok: false, error: `The main admin has not given you ${what === "cut" ? "✂️ Cut" : what === "edit" ? "✏️ Edit" : "➕ Add"} in Material.` });
  const alertView = () => ({ owners: owners().length });

  // ✅ / ❌ one decision, used by the page and by the Telegram buttons
  async function decideReq(kind, id, approve, a, note) {
    const actor = { name: by(a), telegramId: tid(a), role: a.role };
    let snap = null, r;
    if (kind === "cut") { const f = (R().wsCutRequests() || []).find(x => String(x.id) === id); if (f) snap = shape("cut", f); r = R().wsApproveCut(id, approve, actor, note); }
    else if (kind === "add") { const f = (R().wsAddRequests() || []).find(x => String(x.id) === id); if (f) snap = shape("add", f); r = R().wsApproveAdd(id, approve, actor, note); }
    else if (kind === "edit") {
      const rq = db.editRequests.find(x => x.id === id);
      if (!rq) r = { ok: false, error: "Request not found." };
      else if (rq.status !== "pending") r = { ok: false, error: "This request was already decided." };
      else {
        snap = shape("edit", rq);
        rq.decidedBy = by(a); rq.decidedAt = stamp(); rq.decisionNote = clip(note, 200);
        if (!approve) { rq.status = "rejected"; persist(); r = { ok: true, message: `❌ Edit rejected: ${label(rq)}. Nothing changed.` }; }
        else {
          const m = findMat(rq.materialId);
          if (!m) { rq.status = "rejected"; rq.decisionNote = "Material no longer exists."; persist(); r = { ok: false, error: "The material no longer exists. The request was closed." }; }
          else {
            const e = cleanEdit({ id: m.id, name: rq.changes.name, type: rq.changes.type, unit: rq.changes.unit, min: rq.changes.min, group: rq.changes.group, qty: rq.changes.qty == null ? "" : rq.changes.qty });
            if (e.error) { rq.status = "rejected"; rq.decisionNote = clip("Could not be applied: " + e.error, 200); persist(); r = { ok: false, error: "Could not apply it: " + e.error + " The request was closed." }; }
            else {
              const out = await applyEdit(e, { name: rq.by, telegramId: rq.telegramId, role: "admin" }, (rq.note ? rq.note + " · " : "") + "Approved by " + by(a));
              if (!out.ok) { rq.status = "rejected"; rq.decisionNote = clip("Could not be applied: " + out.error, 200); persist(); r = { ok: false, error: "Could not apply it: " + out.error + " The request was closed." }; }
              else { rq.status = "approved"; persist(); r = { ok: true, message: `✅ Approved: ${label(rq)} edited.` }; }
            }
          }
        }
      }
    } else r = { ok: false, error: "Unknown request." };
    if (snap && !/already decided|not found/i.test(r.error || "")) tellSender(snap, approve, r, by(a));
    return r;
  }
  // Telegram button (called from server.js for callback data "mat:y|n:kind:id")
  async function handleCallback(cb) {
    if (/^mat:open:(cut|add)$/.test(String(cb?.data || ""))) return openCallback(cb);
    if (/^mat:w:/.test(String(cb?.data || ""))) return wizardCallback(cb);
    const m = /^mat:([yn]):(cut|add|edit):([0-9a-f]{6,32})$/.exec(String(cb?.data || "")); if (!m) return false;
    const answer = (text, alert) => ctx.tgApi.call("answerCallbackQuery", { callback_query_id: cb.id, text: String(text || "").slice(0, 190), ...(alert ? { show_alert: true } : {}) }).catch(() => {});
    const from = String(cb.from?.id || "");
    if (!owners().includes(from)) { await answer("Only the main admin can approve or reject.", true); return true; }
    const name = [cb.from?.first_name, cb.from?.last_name].filter(Boolean).join(" ") || "Main admin";
    const approve = m[1] === "y", r = await decideReq(m[2], m[3], approve, { name, telegramId: from, role: "owner" }, "");
    await answer(r.ok ? (approve ? "✅ Approved" : "❌ Rejected") : (r.error || "Could not apply."), !r.ok);
    if (cb.message?.chat?.id && cb.message?.message_id) {
      const done = r.ok ? (approve ? "✅ Approved by " : "❌ Rejected by ") + name : (/already decided/i.test(r.error || "") ? "ℹ️ Already decided." : "⚠️ " + (r.error || "Not applied."));
      ctx.tgApi.call("editMessageText", { chat_id: cb.message.chat.id, message_id: cb.message.message_id, text: String(cb.message.text || "Material request").slice(0, 3800) + "\n\n" + done, reply_markup: { inline_keyboard: [] } }).catch(() => {});
    }
    return true;
  }

  // ── routes ──────────────────────────────────────────────────────────────────────────────────
  const router = express.Router();
  router.use(requireAccess);
  // the Material section is open to admins who have "material" — the main admin always
  router.use((req, res, next) => {
    const a = req.actor, ok = isOwnerA(a) || (a?.perms || []).includes("material"); // v191: its own switch (admins saved before v191 who had Workshop were given it automatically)
    return ok ? next() : res.status(403).json({ ok: false, error: "The main admin has not given you the Material section. Ask them to turn it on in Manage Admins." });
  });
  router.use(express.json({ limit: "1mb" }));
  router.get("/state", (req, res) => res.json(view(req.actor)));
  // v349: add / cut history (the same movement log as Reports → Material), newest first
  router.get("/history", (req, res) => {
    const log = typeof R().wsReportData === "function" ? R().wsReportData().log : null;
    if (!log) return res.json({ ok: false, error: "History is not ready yet." });
    // v351: REJECTED requests (cut · add · edit) too. The main admin sees all of them, every other admin only their own.
    const a = req.actor, who = isOwnerA(a) ? "" : tid(a), rej = [];
    for (const r of (typeof R().wsCutHistory === "function" ? R().wsCutHistory(who, 500) : [])) if (r.status === "rejected") rej.push(shape("cut", r));
    for (const r of (typeof R().wsAddHistory === "function" ? R().wsAddHistory(who, 500) : [])) if (r.status === "rejected") rej.push(shape("add", r));
    for (const r of db.editRequests) if (r.status === "rejected" && mine(a, r)) rej.push(shape("edit", r));
    rej.sort((x, y) => String(y.decidedAt).localeCompare(String(x.decidedAt)));
    res.json({ ok: true, rows: log.filter(l => l.type === "add" || l.type === "cut").slice(0, 500), rejected: rej.slice(0, 500) });
  });

  // ✂️ CUT
  function cutCore(a, b) {
    if (!can(a, "cut")) return noRight("cut");
    if (isOwnerA(a)) {
      const r = R().wsCutNow({ id: b.id, qty: b.qty }, { name: by(a), telegramId: tid(a) }, clip(b.note, 200) || "Cut");
      if (r.ok) { const m = findMat(b.id); postMove("✂️ <b>MATERIAL — Cut</b>", [`${r.material}${m && m.type ? " " + m.type : ""}`, `Quantity: ${fnum(r.qty)} ${r.unit}`, `Stock: ${fnum(Number(r.after) + Number(r.qty))} → ${fnum(r.after)} ${r.unit}`, ...(clip(b.note, 200) && clip(b.note, 200) !== "Cut" ? ["📝 " + clip(b.note, 200)] : [])], by(a)); }
      return { ok: !!r.ok, error: r.error, message: r.ok ? `✂️ Cut ${r.qty} ${r.unit} of ${r.material}. Left: ${r.after}.` : undefined };
    }
    const r = R().wsRequestCut({ id: b.id, qty: b.qty, note: b.note }, { name: by(a), telegramId: tid(a) });
    if (r.ok) alertOwners(shape("cut", r.request));
    return { ok: !!r.ok, error: r.error, pendingConfirmation: !!r.ok, message: r.ok ? `⏳ Cut request sent for confirmation: ${r.request.material}${r.request.mtype ? " " + r.request.mtype : ""} ${r.request.qty} ${r.request.unit}. The stock changes only after the main admin approves.` : undefined };
  }
  router.post("/cut", (req, res) => { const a = req.actor; res.json({ ...view(a), ...cutCore(a, req.body || {}) }); });

  // ➕ ADD (kind "new" = a new material, kind "add" = more stock on an existing material)
  function addCore(a, b) {
    const kind = b.kind === "new" ? "new" : "add";
    if (!can(a, "add")) return noRight("add");
    if (isOwnerA(a)) {
      const m0 = kind === "new" ? null : findMat(b.id), before0 = m0 ? m0.qty : 0;
      const r = R().wsMaterial(kind === "new" ? "add" : "move", kind === "new" ? { name: b.name, type: b.type, unit: b.unit, group: b.group, qty: b.qty, min: b.min, note: b.note } : { id: b.id, type: "add", qty: b.qty, note: b.note }, by(a));
      if (r.ok) {
        if (kind === "new") postMove("🆕 <b>MATERIAL — New material</b>", [`${clip(b.name, 100)}${clip(b.type, 30) ? " " + clip(b.type, 30) : ""}`, `Opening stock: ${fnum(numOf(b.qty) || 0)} ${clip(b.unit, 20) || "pcs"}`], by(a));
        else { const m1 = findMat(b.id); postMove("➕ <b>MATERIAL — Add</b>", [`${m1 ? m1.name + (m1.type ? " " + m1.type : "") : (m0 ? m0.name : "Material")}`, `Quantity: +${fnum(numOf(b.qty))} ${(m1 || m0 || {}).unit || ""}`.trim(), `Stock: ${fnum(before0)} → ${fnum(m1 ? m1.qty : before0 + numOf(b.qty))} ${(m1 || m0 || {}).unit || ""}`.trim(), ...(clip(b.note, 200) ? ["📝 " + clip(b.note, 200)] : [])], by(a)); }
      }
      return { ok: r.ok, error: r.error, message: r.ok ? r.message : undefined };
    }
    const r = R().wsRequestAdd(kind, b, { name: by(a), telegramId: tid(a) });
    if (r.ok) alertOwners(shape("add", r.request));
    return { ok: !!r.ok, error: r.error, pendingConfirmation: !!r.ok, message: r.ok ? r.message : undefined };
  }
  router.post("/add", (req, res) => { const a = req.actor; res.json({ ...view(a), ...addCore(a, req.body || {}) }); });

  // ✏️ EDIT (name · type · unit · low-stock alert · and, if wanted, the real stock quantity)
  function cleanEdit(b) {
    const m = findMat(b.id); if (!m) return { error: "Material not found." };
    const name = clip(b.name, 100), type = clip(b.type, 30), unit = clip(b.unit, 20) || "pcs";
    if (!name) return { error: "Write the material name." };
    const min = (b.min === "" || b.min == null) ? 0 : numOf(b.min);
    if (Number.isNaN(min) || min < 0) return { error: "The low-stock alert must be a number." };
    let qty = null;
    if (!(b.qty === "" || b.qty == null)) { qty = numOf(b.qty); if (Number.isNaN(qty) || qty < 0) return { error: "Write the correct quantity (0 or more)." }; if (qty === m.qty) qty = null; }
    let group = b.group ? clip(b.group, 30).toUpperCase() : (m.group || ""); if (group === String(m.group || "").toUpperCase()) group = m.group || ""; // v303: the Table (group) can be changed here
    const same = (m.name === name && (m.type || "") === type && (m.unit || "") === unit && (m.min || 0) === min && qty === null && group === (m.group || ""));
    if (same) return { error: "Nothing was changed." };
    const key = (n, t) => (clip(n, 100) + "|" + clip(t, 30)).toLowerCase();
    if (reports().materials.some(x => x.id !== m.id && key(x.name, x.type) === key(name, type))) return { error: `“${name}${type ? " " + type : ""}” already exists.` };
    return { m, name, type, unit, min, qty, group, groupFrom: m.group || "" };
  }
  async function applyEdit(e, actor, note) { // runs the same Reports handlers the old Workshop used → same log and same Google Sheet backup
    const body = { id: e.m.id, name: e.name, type: e.type, unit: e.unit, min: e.min, group: e.group };
    if (e.name !== e.m.name || (e.type || "") !== (e.m.type || "") || (e.unit || "") !== (e.m.unit || "") || (e.min || 0) !== (e.m.min || 0) || (e.group || "") !== (e.m.group || "")) {
      const r = await R().wsOp("/material/edit", body, actor); if (!r.ok) return r;
    }
    if (e.qty !== null) {
      const r = await R().wsOp("/material/correct", { id: e.m.id, qty: e.qty, note: clip(note, 160) || "Edited in Material" }, actor); if (!r.ok) return r;
    }
    return { ok: true };
  }
  // v310: HOLD + DRAG on the Material page → the new order of the materials and tables (saved like Reports → arrange, so the Google Sheet backup follows)
  router.post("/arrange", async (req, res) => {
    const a = req.actor, b = req.body || {};
    if (!(isOwnerA(a) || can(a, "edit"))) return res.json({ ...view(a), ...noRight("edit") });
    const r = await R().wsOp("/material/arrange", { order: Array.isArray(b.order) ? b.order.slice(0, 1000) : [], groups: Array.isArray(b.groups) ? b.groups.slice(0, 50) : [] }, { name: by(a), telegramId: tid(a), role: a.role });
    res.json({ ...view(a), ok: !!r.ok, error: r.error, message: r.ok ? "✅ Arrangement saved." : undefined });
  });
  router.post("/edit", async (req, res) => {
    const a = req.actor, b = req.body || {};
    if (!can(a, "edit")) return res.json({ ...view(a), ...noRight("edit") });
    const e = cleanEdit(b);
    if (e.error) return res.json({ ...view(a), ok: false, error: e.error });
    if (isOwnerA(a)) {
      const r = await applyEdit(e, { name: by(a), telegramId: tid(a), role: a.role }, b.note);
      if (r.ok) postMove("✏️ <b>MATERIAL — Edit</b>", [...reqText({ kind: "edit", material: e.m.name, mtype: e.m.type || "", unit: e.m.unit || "", before: e.m.qty, changes: { name: e.name, type: e.type, unit: e.unit, min: e.min, qty: e.qty, group: e.group, groupFrom: e.groupFrom } })], by(a));
      return res.json({ ...view(a), ok: !!r.ok, error: r.error, message: r.ok ? `✅ ${e.name}${e.type ? " " + e.type : ""} saved.` : undefined });
    }
    if (db.editRequests.some(x => x.status === "pending" && x.materialId === e.m.id)) return res.json({ ...view(a), ok: false, error: `${e.m.name}${e.m.type ? " " + e.m.type : ""} already has an edit waiting for confirmation.` });
    const changes = { name: e.name, type: e.type, unit: e.unit, min: e.min, qty: e.qty, group: e.group, groupFrom: e.groupFrom };
    const rq = { id: uid(), materialId: e.m.id, material: e.m.name, mtype: e.m.type || "", unit: e.m.unit || "", qty: e.qty === null ? 0 : e.qty, before: e.m.qty, after: e.qty === null ? e.m.qty : e.qty, note: clip(b.note, 200), by: by(a), telegramId: tid(a), created: stamp(), status: "pending", decidedBy: "", decidedAt: "", decisionNote: "", changes };
    db.editRequests.push(rq); if (db.editRequests.length > 300) db.editRequests.splice(0, db.editRequests.length - 300);
    persist(); alertOwners(shape("edit", rq));
    res.json({ ...view(a), ok: true, pendingConfirmation: true, message: `⏳ Edit of ${label(rq)} sent for confirmation. Nothing changes until the main admin approves it.` });
  });

  // ✅ / ❌ the main admin decides
  // main admin: the Telegram group + topic where confirmations are posted, and who may Cut / Add
  const ownerOnly = (req, res) => isOwnerA(req.actor) ? true : (res.json({ ...view(req.actor), ok: false, error: "Only the main admin can change this." }), false);
  router.post("/confirm-group", (req, res) => {
    if (!ownerOnly(req, res)) return;
    const g = req.body?.group || {}, chat = String(g.chat || "").trim().replace(/^https?:\/\/t\.me\//i, "").replace(/^@+/, "");
    if (!(/^-?\d{5,20}$/.test(chat) || /^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(chat))) return res.json({ ...view(req.actor), ok: false, error: "Choose a Telegram group first." });
    const t = Number(g.topic);
    db.confirmGroup = { chat, title: clip(g.title, 80), topic: Number.isInteger(t) && t > 1 ? t : 0, topicTitle: clip(g.topicTitle, 80) };
    persist(); res.json({ ...view(req.actor), ok: true, message: "✅ Saved. Material confirmations are posted in " + cgName() + "." });
  });
  router.post("/confirm-group/clear", (req, res) => { if (!ownerOnly(req, res)) return; db.confirmGroup = null; persist(); res.json({ ...view(req.actor), ok: true, message: "Confirmation group removed." }); });
  router.post("/confirm-group/test", async (req, res) => {
    if (!ownerOnly(req, res)) return;
    if (!cg()) return res.json({ ...view(req.actor), ok: false, error: "Choose the confirmation group first." });
    const r = await tgSend("<b>AMBAR MATERIAL TEST</b>\nMaterial confirmations are posted here. The bot must be in this group.");
    res.json({ ...view(req.actor), ok: !!r, error: r ? undefined : "The AMBAR bot could not post there. Add the bot to the group (as admin) and check the topic.", message: r ? "✅ Test posted in " + cgName() + "." : undefined });
  });
  router.post("/rights", (req, res) => {
    if (!ownerOnly(req, res)) return;
    const id = String(req.body?.telegramId || "");
    if (!adminList().some(a => String(a.telegramId) === id)) return res.json({ ...view(req.actor), ok: false, error: "Admin not found." });
    const cur = db.rights[id] || {};
    const was = k => can({ telegramId: id }, k), pick = k => req.body?.[k] === undefined ? was(k) : !!req.body[k];
    db.rights[id] = { cut: pick("cut"), add: pick("add"), edit: pick("edit") };
    persist(); res.json({ ...view(req.actor), ok: true });
  });
  // v237 SEND: send now (anyone with Material access) · daily on / off + time (main admin)
  router.post("/send/now", async (req, res) => {
    const a = req.actor; if (!(isOwnerA(a) || can(a, "cut") || can(a, "add") || can(a, "edit"))) return res.json({ ...view(a), ok: false, error: "You do not have access to send." });
    if (sending) return res.json({ ...view(a), ok: false, error: "A send is already running. Try again in a moment." });
    sending = true; let r; try { r = await sendButtons(by(a)); } finally { sending = false; }
    res.json({ ...view(a), ok: r.ok, error: r.error, message: r.ok ? "✅ Sent to " + cgName() + "." : undefined });
  });
  router.post("/send/settings", (req, res) => {
    if (!ownerOnly(req, res)) return;
    const b = req.body || {};
    if (b.time !== undefined) { const t = String(b.time).trim(); if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return res.json({ ...view(req.actor), ok: false, error: "Choose a time like 08:00." }); db.send.time = t; }
    if (b.daily !== undefined) {
      if (b.daily && !cg()) return res.json({ ...view(req.actor), ok: false, error: "Choose the group first (Settings → Choose group)." });
      db.send.daily = !!b.daily; if (db.send.daily) { db.send.lastDate = db.send.lastDate === localNow().date ? db.send.lastDate : ""; }
    }
    persist(); res.json({ ...view(req.actor), ok: true, message: db.send.daily ? "✅ Daily send is ON — every day at " + db.send.time + "." : "Daily send is OFF." });
  });
  router.post("/decide", async (req, res) => {
    const a = req.actor, b = req.body || {};
    if (!isOwnerA(a)) return res.json({ ...view(a), ok: false, error: "Only the main admin can approve or reject." });
    const r = await decideReq(String(b.kind || ""), String(b.id || ""), b.approve === true || b.approve === "true", a, b.note);
    res.json({ ...view(a), ok: !!r.ok, error: r.error, message: r.ok ? r.message : undefined });
  });

  app.get("/api/material-version", (req, res) => res.json({ ok: true, material: "v238" }));
  app.use("/api/material", router);
  // v191 START FROM ZERO / backup: only the edit requests are cleared; the admins\' rights and the confirmation group stay.
  const zeroSnapshot = () => JSON.parse(JSON.stringify({ editRequests: db.editRequests }));
  async function zeroWipe() { const n = { editRequests: db.editRequests.length }; db.editRequests = []; await persist(); return n; }
  async function zeroRestore(snap) { if (!snap || typeof snap !== "object") return false; db.editRequests = Array.isArray(snap.editRequests) ? snap.editRequests : []; await persist(); return true; }
  // v192 MONTH END: only DECIDED edit requests are cleared; requests still waiting for the main admin stay.
  async function monthWipe() { const n = { editRequests: db.editRequests.filter(x => x.status !== "pending").length }; db.editRequests = db.editRequests.filter(x => x.status === "pending"); await persist(); return n; }
  return { load, start, handleCallback, pending: () => allRequests({ role: "owner" }).pending.length, zeroSnapshot, zeroWipe, zeroRestore, monthWipe };
}
module.exports = { register };
