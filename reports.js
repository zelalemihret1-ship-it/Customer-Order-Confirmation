// ── REPORTS (module + page: /reports.html) — MAIN ADMINS ONLY ─────────────────────────────────
// v119: the MINI APP is the main source. Workflow · Stock · Material are kept inside the app
// (file data/reports-data.json + Supabase app_settings.reports_data). The Google Sheet is only a BACKUP:
// after every change the app sends a full snapshot to the sheet (tabs "Backup …"). Nothing is ever read back from the sheet.
//
//  • Workflow: add a product with a PRODUCT CODE → "Finished" sends it to IN STOCK → "Sold" records the sale
//    with the ETHIOPIAN date + time (Addis Ababa clock).
//  • Material: add a new material, ➕ add more, ✂️ cut (use) — every movement is logged with Ethiopian date + time.
//  • Backup: one tab per section per ETHIOPIAN MONTH (Workflow · Stock · Material); a new month creates its tabs by itself. reports-sheet-script.gs (script version reports-5) is pasted in the reports Google Sheet; the /exec link is saved
//    (file + Supabase) or set in Render as REPORTS_SCRIPT_URL. The old order sheet is never touched.
// v121: products have a HANDLE TYPE and an uploaded PHOTO (stored as small JPEG files + Supabase app_settings rows "rphoto_<id>"); the app's Stock view groups in-stock products by model + handle.
// Access: main admins, plus any assigned admin the main admin gave the "Reports" section (Manage Admins). View-only admins are refused on writes by requireAccess.
// Connecting the backup sheet and disconnecting it stay main-admin only.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const os = require("os");
const express = require("express");

const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const num = v => { const n = Number(String(v == null ? "" : v).replace(/,/g, "").trim()); return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : NaN; };
const uid = () => crypto.randomBytes(6).toString("hex");

function register(app, ctx) {
  const { requireAccess, supabase, baseDir, tgApi, helpers, log } = ctx;
  let workshopDeleteProducts = null;
  // safe even when an older server.js does not pass hasPerm: main admin / open mode = yes, otherwise the admin must have the section in his list
  const hasPerm = typeof ctx.hasPerm === "function" ? ctx.hasPerm : (actor, key) => actor?.role === "owner" || actor?.role === "open" || (actor?.perms || []).includes(key);
  const ownerIdsLive = () => (ctx.ownerIds || []).map(String);
  const appAdminsLive = () => (ctx.getAppAdmins ? ctx.getAppAdmins() : []) || [];
  const audit = (event, detail, actor) => { try { log && log(event, detail, actor?.name || "Main admin"); } catch {} };
  const CFG_FILE = path.join(baseDir, "reports-sheet.json");   // backup link (same file as v118, so the link survives the update)
  const DATA_FILE = path.join(baseDir, "reports-data.json");   // the real data
  let cfg = { scriptUrl: String(process.env.REPORTS_SCRIPT_URL || "").trim(), scriptKey: String(process.env.REPORTS_SCRIPT_KEY || "").trim(), sheetName: "", sheetUrl: "", backup: { at: "", d: "", t: "", ok: null, error: "", count: 0 } };
  const TG0 = { on: false, time: "08:00", sendAs: "", to: null, dm: true, targets: [], senders: [], channels: [], lastBy: "", lastDate: "", lastAt: "", ok: null, error: "", results: [] };
  let db = { products: [], materials: [], log: [], matGroups: [], matLayout: 0, materialCutRequests: [], materialAddRequests: [], idCounters: {}, savedAt: "", tg: { ...TG0 } };
  let workshopSource = null; // v174: Workshop → Reports live feed (dispatches, production jobs, assignments); read-only here
  const feed = () => { try { return workshopSource ? workshopSource() : { dispatches: [], jobs: [] }; } catch { return { dispatches: [], jobs: [] }; } };

  // ── Ethiopian date + time (Addis Ababa clock) ───────────────────────────────────────────────
  const nowEth = () => {
    const g = new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }); // 2026-11-22 14:05:09
    return { d: helpers.ethDate(g.slice(0, 10)), t: g.slice(11, 16) };
  };
  // Ethiopian clock: the day starts at sunrise (06:00 Addis = 12:00 ቀን). 13:15 → 7:15 ቀን · 21:00 → 3:00 ሌሊት
  const ethClock = t => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || "")); if (!m) return String(t || ""); const h = +m[1]; return (((h + 6) % 12) || 12) + ":" + m[2] + " " + (h >= 6 && h < 18 ? "ቀን" : "ሌሊት"); };
  const who = req => clip(req.actor?.name || "Main admin", 60);

  // ── storage (file + Supabase, restored on every start) ──────────────────────────────────────
  // v322 WORKFLOW LEDGER: every product that was in the app during the CURRENT Ethiopian month is remembered here (light copy: no photo, no history).
  // If it is deleted later in the same month it is still sent to the Google Sheet Workflow tab, so the month's product count never goes DOWN until the month is done.
  // The ledger starts again by itself when the Ethiopian month changes, and after "Month end · Start from zero".
  const slimP = p => ({ ...p, photo: "", history: [] });
  function touchLedger() {
    try {
      const m = String(nowEth().d || "").slice(0, 7);
      if (!db.wfLedger || db.wfLedger.month !== m) db.wfLedger = { month: m, items: {} };
      for (const p of db.products) db.wfLedger.items[p.id] = slimP(p);
    } catch {}
  }
  const wfGone = () => { touchLedger(); const live = new Set(db.products.map(p => p.id)); return Object.values(db.wfLedger.items).filter(x => !live.has(x.id)); };
  const forgetLedger = ids => { try { if (db.wfLedger) for (const id of ids) delete db.wfLedger.items[id]; } catch {} };
  let chain = Promise.resolve();
  const persist = () => (touchLedger(), chain = chain.then(async () => {
    db.savedAt = new Date().toISOString();
    try { fs.mkdirSync(path.dirname(DATA_FILE), { recursive: true }); fs.writeFileSync(DATA_FILE, JSON.stringify(db)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "reports_data", value: db, updated_at: new Date().toISOString() }); } catch {} }
  }).catch(() => {}));
  async function saveCfg() {
    try { fs.mkdirSync(path.dirname(CFG_FILE), { recursive: true }); fs.writeFileSync(CFG_FILE, JSON.stringify(cfg)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "reports_sheet", value: cfg, updated_at: new Date().toISOString() }); } catch {} }
  }
  async function load() {
    let d = null, c = null;
    if (supabase) {
      try { const { data } = await supabase.from("app_settings").select("value").eq("key", "reports_data").maybeSingle(); if (data?.value && typeof data.value === "object") d = data.value; } catch {}
      try { const { data } = await supabase.from("app_settings").select("value").eq("key", "reports_sheet").maybeSingle(); if (data?.value && typeof data.value === "object") c = data.value; } catch {}
    }
    if (!d) { try { d = JSON.parse(fs.readFileSync(DATA_FILE, "utf8")); } catch {} }
    if (!c) { try { c = JSON.parse(fs.readFileSync(CFG_FILE, "utf8")); } catch {} }
    if (d && typeof d === "object") db = { products: [], materials: [], log: [], materialCutRequests: [], materialAddRequests: [], savedAt: "", ...d };
    db.tg = { ...TG0, ...(db.tg || {}) };
    if (!Array.isArray(db.tg.targets)) db.tg.targets = [];
    if (Array.isArray(db.tg.channels) && db.tg.channels.length) { for (const u of db.tg.channels) if (!db.tg.targets.some(x => x.chat === u)) db.tg.targets.push({ chat: u, title: "@" + u, topic: 0, topicTitle: "" }); db.tg.channels = []; }
    db.tg.dm = db.tg.dm !== false;
    if (!Array.isArray(db.tg.senders)) db.tg.senders = [];
    if (!db.tg.senders.length && db.tg.sendAs) db.tg.senders = [{ id: String(db.tg.sendAs), time: db.tg.time || "08:00", lastDate: db.tg.lastDate || "" }];
    for (const p of db.products) { if (!p.desc && !p.model && p.name) p.desc = p.name; p.orderType = p.orderType || "READYMADE"; p.priority = p.priority || "LOW"; p.category = p.category || "OTHERS"; p.handle = p.handle || ""; p.photo = p.photo || ""; p.capacity = p.capacity || ""; if (p.orderType === "CUSTOM") p.orderType = "ORDER"; }
    for (const m of db.materials) { m.type = m.type || ""; m.group = m.group || "MATERIAL"; }
    if (!Array.isArray(db.materialCutRequests)) db.materialCutRequests = [];
    if (!Array.isArray(db.materialAddRequests)) db.materialAddRequests = []; // v175
    if (!db.idCounters || typeof db.idCounters !== "object") db.idCounters = {};
    for (const p of db.products) bumpCounter(p.code);
    layoutMaterials();
    if (c && typeof c === "object") cfg = { ...cfg, scriptUrl: c.scriptUrl || cfg.scriptUrl, scriptKey: c.scriptKey || cfg.scriptKey, sheetName: c.sheetName || "", sheetUrl: c.sheetUrl || "", backup: { ...cfg.backup, ...(c.backup || {}) } };
    if (process.env.REPORTS_SCRIPT_URL) { cfg.scriptUrl = String(process.env.REPORTS_SCRIPT_URL).trim(); if (process.env.REPORTS_SCRIPT_KEY) cfg.scriptKey = String(process.env.REPORTS_SCRIPT_KEY).trim(); }
    if (cfg.scriptUrl) scheduleBackup(8000);
    try { console.log("[reports] module build v149 loaded"); } catch {}
    const tg = setInterval(() => { tgTick().catch(() => {}); }, 60 * 1000); if (tg.unref) tg.unref();
    setTimeout(() => { tgTick().catch(() => {}); }, 20000); // a restart / redeploy refreshes the backup once
    // New Ethiopian month → the backup runs by itself so the next month's Workflow / Stock / Material tabs appear (checked every 20 minutes)
    // New Ethiopian day → S.TODAY turns into SOLD in the sheet (checked every 5 minutes); a new month also creates its tabs.
    // v174: the same check also catches a change that was not backed up yet (db.savedAt newer than the last backup) or a failed backup, so the sheet always catches up by itself.
    const t = setInterval(() => { if (cfg.scriptUrl && (cfg.backup.d !== nowEth().d || cfg.backup.ok === false || (db.savedAt && cfg.backup.at && db.savedAt > cfg.backup.at))) backupNow().catch(() => {}); }, 2 * 60 * 1000);
    if (t.unref) t.unref();
  }

  // ── Google Sheet BACKUP (one-way: app → sheet) ──────────────────────────────────────────────
  function scriptUrl(raw = cfg.scriptUrl) {
    let url = String(raw || "").replace(/["'`\s]/g, "");
    const found = url.match(/https:\/\/script\.google(?:usercontent)?\.com\/[^\s]*/i);
    if (found) url = found[0];
    else if (/^[A-Za-z0-9_-]{20,}$/.test(url)) url = `https://script.google.com/macros/s/${url}/exec`;
    if (!/^https:\/\/script\.google(usercontent)?\.com\//i.test(url)) throw new Error("That is not a Google Web app link. In Apps Script press Deploy → Manage deployments and copy the Web app URL (it ends with /exec).");
    if (/\/dev(\?|$)/.test(url)) throw new Error("That link ends with /dev (test link). Use the Web app URL that ends with /exec.");
    return url;
  }
  async function callScript(payload, { url, key } = {}) {
    const start = scriptUrl(url);
    let at = start;
    let r = await fetch(at, { method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: JSON.stringify({ ...payload, key: key != null ? key : (cfg.scriptKey || "") }), redirect: "manual", signal: AbortSignal.timeout(120000) });
    for (let hop = 0; hop < 5 && r.status >= 300 && r.status < 400 && r.headers.get("location"); hop++) { at = new URL(r.headers.get("location"), at).href; r = await fetch(at, { redirect: "manual", signal: AbortSignal.timeout(120000) }); }
    const t = await r.text();
    let d;
    try { d = JSON.parse(t); } catch {
      const low = t.toLowerCase();
      if (low.includes("accounts.google.com") || low.includes("sign in") || r.status === 401 || r.status === 403) throw new Error("Google is asking visitors to sign in. Deploy the script again: Deploy → New deployment → Web app → Who has access: Anyone.");
      if (r.status === 404 || low.includes("page not found")) throw new Error("The Web app link was not found. Copy it again from Deploy → Manage deployments (it must end with /exec).");
      throw new Error(`The Google script did not answer correctly (HTTP ${r.status}). Paste the newest reports-sheet-script.gs, save, and deploy a New version.`);
    }
    if (!d.ok) throw new Error(/Unknown action/i.test(String(d.error || "")) ? "The Google script is the OLD version. Paste the new reports-sheet-script.gs in the reports sheet and deploy a New version." : String(d.error || "The Google script refused the request."));
    return d;
  }
  const snapshot = () => ({ products: db.products, materials: orderedMaterials(), matGroups: groupsOrdered(), log: db.log.slice(0, 3000), wfGone: wfGone(), app: "AMBAR Furniture mini app", now: nowEth() });
  let backing = false, again = false, againForce = false, timer = null;
  async function backupNow(force = false) { // v320: force = REBUILD the whole Google Sheet (every tab redrawn from the app data)
    if (!cfg.scriptUrl) return { ok: false, error: "The backup sheet is not connected yet." };
    if (backing) { again = true; if (force) againForce = true; return { ok: true, queued: true }; }
    backing = true;
    try {
      const d = await callScript({ action: "backup", data: { ...snapshot(), force: !!force } });
      const n = nowEth();
      // v316: the Google script that runs in the sheet is the LAST DEPLOYED version, not the pasted one. If it is older than the bundled file, say so (this is why a fix "does nothing" in the sheet).
      let want = ""; try { want = (/var VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "reports-sheet-script.gs"), "utf8")) || [])[1] || ""; } catch {}
      const old = want && String(d.version || "") !== want;
      cfg.backup = { at: new Date().toISOString(), d: n.d, t: n.t, scriptVersion: String(d.version || ""), ok: !old, error: old ? `The Google script running in your sheet is the OLD version (${d.version || "unknown"}); this app needs ${want}. Open the sheet → Extensions → Apps Script, paste the newest reports-sheet-script.gs (replace everything), Save, then Deploy → Manage deployments → ✏️ Edit → Version: New version → Deploy. Until then the sheet keeps the old behaviour.` : "", count: d.rows || 0, month: n.d.slice(0, 7) };
      if (d.url) cfg.sheetUrl = d.url;
      if (d.name) cfg.sheetName = d.name;
      await saveCfg();
      return { ok: true };
    } catch (e) {
      cfg.backup = { ...cfg.backup, ok: false, error: e.message };
      await saveCfg();
      return { ok: false, error: e.message };
    } finally { backing = false; if (again) { again = false; const f = againForce; againForce = false; if (f) { clearTimeout(timer); timer = setTimeout(() => { backupNow(true).catch(() => {}); }, 2000); } else scheduleBackup(2000); } }
  }
  function scheduleBackup(ms = 4000) {
    if (!cfg.scriptUrl) return;
    clearTimeout(timer); timer = setTimeout(() => { backupNow().catch(() => {}); }, ms);
  }

  // ── helpers on the data ─────────────────────────────────────────────────────────────────────
  const stamp = req => ({ ...nowEth(), by: who(req) });
  const hist = (p, ev, req, extra = {}) => { p.history = (p.history || []).concat({ ev, ...stamp(req), ...extra }).slice(-60); };
  const findP = id => db.products.find(p => p.id === String(id || ""));
  const findM = id => db.materials.find(m => m.id === String(id || ""));
  const codeTaken = (code, exceptId) => db.products.some(p => p.id !== exceptId && p.code.toLowerCase() === code.toLowerCase());
  const nextCode = () => {
    let max = 0; for (const p of db.products) { const m = /^P-(\d+)$/i.exec(p.code); if (m) max = Math.max(max, +m[1]); }
    return "P-" + String(max + 1).padStart(4, "0");
  };
  // v159: Product IDs of SHOE SHELF products (see v160 below for the other types): Z1..Z40, Y1..Y40 … A1..A40 (letter E is skipped), then OZ1..OZ40, OY1.. (one more "O" each full round). One ID per product.
  const SEQ_LETTERS = "ZYXWVUTSRQPONMLKJIHGFDCBA".split(""), SEQ_PER = 40, SEQ_BLOCK = SEQ_LETTERS.length * SEQ_PER;
  const seqCode = i => "O".repeat(Math.floor(i / SEQ_BLOCK)) + SEQ_LETTERS[Math.floor((i % SEQ_BLOCK) / SEQ_PER)] + ((i % SEQ_PER) + 1);
  const seqIndexOf = code => { const m = /^(O*)([A-DF-Z])(\d{1,2})$/i.exec(String(code || "").trim()); if (!m) return -1; const n = +m[3], L = SEQ_LETTERS.indexOf(m[2].toUpperCase()); if (n < 1 || n > SEQ_PER || L < 0) return -1; return m[1].length * SEQ_BLOCK + L * SEQ_PER + (n - 1); };
  // v159: preview the next n IDs without using them (shown in the Workshop list before it is sent)
  let reservedFn = null; const reservedSet = () => { try { return reservedFn ? reservedFn() : new Set(); } catch { return new Set(); } };
  // v159: always start from the FIRST free ID (Z1, Z2 …). Used / reserved IDs are skipped, so the list is never blocked by older codes like N6.
  // v160: Shoe Shelf products keep the old Z1, Z2 … sequence. EVERY OTHER product type uses 1A, 1B … 1Z, 2A … 2Z, 3A … (number first, then the letter).
  const isShoeType = pt => /shoe\s*shelf/i.test(String(pt || ""));
  const otherCode = i => (Math.floor(i / 26) + 1) + "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[i % 26];
  // v242: Product IDs are SH1A … SH100A, SH1B … (see letterOf below). Older IDs (CH4 …) stay as they are.
  // v174: SEQUENTIAL Product IDs by type — footwear (Shoe Shelf) → CH1, CH2, CH3 …; Console products → CON1, CON2, CON3 … Numbers only go up (a deleted ID is never handed out again).
  // Every other product type keeps 1A, 1B … 1Z, 2A …
  const isConType = pt => /\b(console|consult)/i.test(String(pt || ""));
  // v189: EVERY product type has its own ID prefix (CH1, CON1, TV1, WD1 …). Unknown / "Others" types use OT1, OT2 … so every product gets an ID.
  const ID_PREFIXES = [["SH", /shoe\s*shelf/i], ["CON", /\b(console|consult)/i], ["CD", /chest\s*drawer/i], ["CTR", /\bcent(er|re)\b/i], ["TV", /\btv\b/i], ["DT", /dining/i], ["CT", /coffee/i], ["WD", /wardrobe/i], ["BD", /\bbed\b/i], ["SF", /sofa/i], ["CB", /cabinet/i], ["MR", /mirror/i], ["GD", /gadget/i]];
  // v250: the Shoe Shelf prefix is now SH (it was CH). Products that already have a CH… ID keep it; new Shoe Shelf IDs are SH… and continue the numbering after the last CH ID.
  const LEGACY_PREFIX = { SH: "CH" };
  const ALL_PREFIXES = [...ID_PREFIXES.map(x => x[0]), ...Object.values(LEGACY_PREFIX), "OT"];
  const prefixOf = pt => { const t = String(pt || ""); const hit = ID_PREFIXES.find(([, re]) => re.test(t)); return hit ? hit[0] : "OT"; };
  // v242: LETTER Product IDs, one sequence per product type: CH1A, CH2A … CH100A, CH1B … CH100B, CH1C … (after Z: CH1AA …). Numbers 1–100 per letter.
  const ID_PER = 100;
  const letterOf = j => { let s = "", n = j + 1; while (n > 0) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
  const codeOf = (prefix, n) => prefix + (((n - 1) % ID_PER) + 1) + letterOf(Math.floor((n - 1) / ID_PER));
  const numOf = (prefix, code) => {   // position (1, 2, 3 …) of a letter ID inside its type's sequence; 0 when the code is not in the new format
    const m = new RegExp("^" + prefix + "(\\d{1,3})([A-Z]+)$", "i").exec(String(code || "").trim()); if (!m) return 0;
    const num = +m[1]; if (num < 1 || num > ID_PER) return 0;
    let j = 0; for (const ch of m[2].toUpperCase()) j = j * 26 + (ch.charCodeAt(0) - 64);
    return (j - 1) * ID_PER + num;
  };
  const counterOf = prefix => { let max = 0; for (const pf of [prefix, LEGACY_PREFIX[prefix]].filter(Boolean)) { max = Math.max(max, Number((db.idCounters || {})[pf + "@"]) || 0); for (const p of db.products) max = Math.max(max, numOf(pf, p.code)); for (const c of reservedSet()) max = Math.max(max, numOf(pf, c)); } return max; };
  const peekSeqCodes = (n, ptype) => {
    const prefix = prefixOf(ptype), out = [];
    if (prefix) { const rs = reservedSet(), used = new Set(db.products.map(p => String(p.code || "").toLowerCase())); let i = counterOf(prefix); while (out.length < n && i < 1000000) { i++; const c = codeOf(prefix, i); if (!used.has(c.toLowerCase()) && !rs.has(c)) out.push(c); } return out; }
    const rs = reservedSet(), used = new Set(db.products.map(p => String(p.code || "").toLowerCase()));
    for (let i = 0; out.length < n && i < 100000; i++) { const c = otherCode(i); if (!used.has(c.toLowerCase()) && !rs.has(c)) out.push(c); }
    return out;
  };
  const bumpCounter = code => { for (const prefix of ALL_PREFIXES) { const k = numOf(prefix, code); if (k) { db.idCounters = db.idCounters || {}; if (k > (db.idCounters[prefix + "@"] || 0)) db.idCounters[prefix + "@"] = k; } } };
  const nextSeqCode = ptype => peekSeqCodes(1, ptype)[0];
  const addLog = (req, m, type, qty, balance, note) => {
    db.log.unshift({ id: uid(), matId: m.id, material: m.name, mtype: m.type || "", group: m.group || "MATERIAL", unit: m.unit, type, qty, balance, note: clip(note, 200), ...stamp(req) });
    if (db.log.length > 6000) db.log.length = 6000;
  };
  const fail = (res, error) => res.json({ ok: false, error });
  const backupInfo = () => ({ configured: !!cfg.scriptUrl, sheetName: cfg.sheetName || "", sheetUrl: cfg.sheetUrl || "", at: cfg.backup.at || "", d: cfg.backup.d || "", t: cfg.backup.t || "", ok: cfg.backup.ok, error: cfg.backup.error || "", count: cfg.backup.count || 0, scriptVersion: cfg.backup.scriptVersion || "", scriptWanted: (() => { try { return (/var VERSION = "([^"]+)"/.exec(fs.readFileSync(path.join(__dirname, "reports-sheet-script.gs"), "utf8")) || [])[1] || ""; } catch { return ""; } })() });
  const salesNames = () => [...new Set([...appAdminsLive().map(a => a.name), ...db.products.map(p => p.salesName), ...db.products.map(p => p.sold && p.sold.by)].map(x => clip(x, 80)).filter(Boolean))].sort();
  const view = () => ({ appBuild: "v174", viewOnly: true, workshop: feed(), tg: tgInfo(), sales: salesNames(), handles: [...new Set(db.products.map(p => p.handle).filter(Boolean))].sort(), cats: ["SHOE SHELF", "OTHERS", "GADGETS"], products: db.products, materials: orderedMaterials(), matGroups: groupsOrdered(), log: db.log.slice(0, 400), backup: backupInfo(), now: nowEth(), nextCode: nextCode() });
  const done = (res, message) => { persist(); scheduleBackup(); res.json({ ok: true, message, ...view() }); };

  // ── product photos (small JPEGs made in the phone; file + Supabase copy, served at /api/reports-photo/<id>.jpg) ──
  const PHOTO_DIR = path.join(baseDir, "report-photos");
  const photoFile = id => path.join(PHOTO_DIR, id + ".jpg");
  async function savePhoto(dataUrl) {
    const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
    if (!m) throw new Error("The photo could not be read. Choose it again.");
    const buf = Buffer.from(m[1], "base64");
    if (buf.length < 200) throw new Error("The photo is empty. Choose it again.");
    if (buf.length > 1.5 * 1024 * 1024) throw new Error("The photo is too big (max 1.5 MB after shrinking).");
    const id = crypto.randomBytes(12).toString("hex");
    try { fs.mkdirSync(PHOTO_DIR, { recursive: true }); fs.writeFileSync(photoFile(id), buf); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "rphoto_" + id, value: { b64: m[1] }, updated_at: new Date().toISOString() }); } catch {} }
    return id;
  }
  async function dropPhoto(id) {
    if (!id || db.products.some(p => p.photo === id)) return;
    try { fs.unlinkSync(photoFile(id)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").delete().eq("key", "rphoto_" + id); } catch {} }
  }
  app.get("/api/reports-photo/:id.jpg", async (req, res) => {
    const id = String(req.params.id || "");
    if (!/^[a-f0-9]{24}$/.test(id)) return res.status(404).end();
    const buf = await photoBuf(id);
    if (!buf) return res.status(404).end();
    res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" });
    res.end(buf);
  });


  // ── DAILY STOCK → TELEGRAM (every day, to every admin, sent FROM the main admin's own Telegram account — not the bot, not the mini app) ──
  async function photoBuf(id) {
    if (!/^[a-f0-9]{24}$/.test(String(id || ""))) return null;
    try { return fs.readFileSync(photoFile(id)); } catch {}
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "rphoto_" + id).maybeSingle(); if (data?.value?.b64) return Buffer.from(data.value.b64, "base64"); } catch {} }
    return null;
  }
  const normK = v => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
  function stockGroups(L) {
    const m = new Map();
    for (const p of L) { const k = String(p.id) /* v160: every product is listed separately (own Product ID + model) */; let g = m.get(k); if (!g) { g = { key: k, model: p.model || p.desc || p.code, handle: p.handle || "", desc: p.desc || "", items: [] }; m.set(k, g); } g.items.push(p); }
    const shoeG = g => /shoe\s*shelf/i.test(g.items[0].ptype || "") || g.items[0].category === "SHOE SHELF" ? 0 : 1;
    return [...m.values()].map(g => { g.photo = (g.items.find(p => p.photo) || {}).photo || ""; return g; }).sort((a, b) => shoeG(a) - shoeG(b) || a.model.localeCompare(b.model, undefined, { numeric: true }) || a.handle.localeCompare(b.handle) || a.desc.localeCompare(b.desc, undefined, { numeric: true }) || String(a.items[0].code).localeCompare(String(b.items[0].code), undefined, { numeric: true }));
  }
  const uniq = a => [...new Set(a.map(x => clip(x, 80)).filter(Boolean))];
  function groupCaption(g) {
    const sizes = uniq(g.items.map(p => p.desc)), caps = uniq(g.items.map(p => p.capacity));
    const pt = uniq(g.items.map(p => p.ptype)).join(" / ");
    const L = [g.items.length === 1 ? `🛋 ${g.items[0].code}-${g.model}${pt ? " · " + pt : ""}` : `🛋 ${pt ? pt + " · " : ""}${g.model}  ×${g.items.length}`];
    if (sizes.length) L.push("📏 Size: " + sizes.join(" / "));
    if (caps.length) L.push("👟 Shoe capacity: " + caps.join(" / "));
    L.push("🔧 Handle: " + (g.handle || "—"));
    L.push("🏷 " + g.items.map(p => p.code).join(", "));
    return L.join("\n").slice(0, 1000);
  }
  const todayAddis = () => new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }).slice(0, 10);
  const timeAddis = () => new Date().toLocaleString("sv-SE", { timeZone: helpers.TZ || "Africa/Addis_Ababa" }).slice(11, 16);
  const isOwnerId = id => ownerIdsLive().includes(String(id));
  // the Telegram account that belongs to this person (a main admin, an assigned main admin or an assigned admin) — never someone else's
  const accFor = id => id && typeof ctx.accountFor === "function" ? ctx.accountFor({ role: isOwnerId(id) ? "owner" : "admin", telegramId: String(id) }) : null;
  const senderAcc = () => accFor(db.tg.sendAs);
  const nameOfAdmin = id => { const a = appAdminsLive().find(x => String(x.telegramId) === String(id)); return clip(a?.name, 60) || (ownerIdsLive().includes(String(id)) ? "Main admin" : "Admin " + id); };
  function recipients() {
    const ids = [...new Set([...ownerIdsLive(), ...appAdminsLive().map(a => String(a.telegramId))].filter(x => /^\d+$/.test(x)))];
    const sel = Array.isArray(db.tg.to) && db.tg.to.length ? db.tg.to.map(String) : null; // null = every admin; otherwise only the admins the main admin picked
    return ids.filter(id => id !== String(db.tg.sendAs) && (!sel || sel.includes(id))).map(id => ({ id, name: nameOfAdmin(id) }));
  }
  function candidates() {
    const ids = [...new Set([...ownerIdsLive(), ...appAdminsLive().map(a => String(a.telegramId))].filter(x => /^\d+$/.test(x)))];
    return ids.map(id => ({ id, name: nameOfAdmin(id) }));
  }
  // main admins whose OWN Telegram account is connected: the stock can be sent from any of them
  const senders = () => [...new Set([...ownerIdsLive(), ...appAdminsLive().map(a => String(a.telegramId))].filter(x => /^\d+$/.test(String(x))))].map(id => ({ id: String(id), name: nameOfAdmin(id), ready: !!accFor(id)?.ready }));
  const setSender = (req, wanted) => { // returns an error text or ""
    const id = String(wanted || "");
    if (!id) return "";
    if (!senders().some(x => x.id === id)) return "That sender is not an admin of this app.";
    if (!accFor(id)?.ready) return nameOfAdmin(id) + "'s Telegram account is not connected. Connect it first (Settings → Connect my Telegram account).";
    db.tg.sendAs = id; return "";
  };
  // group / channel targets: a public @username, a private group id (-100…), or a link — plus an optional forum TOPIC inside it
  function parseTgLink(x) {
    let t = String(x || "").trim(); if (!t) return null;
    t = t.replace(/^(https?:\/\/)?(www\.)?(t|telegram)\.me\//i, "");
    const parts = t.split(/[/?#]/).filter(Boolean); if (!parts.length) return null;
    if (parts[0] === "c" && /^\d+$/.test(parts[1] || "")) return { chat: "-100" + parts[1], topic: /^\d+$/.test(parts[2] || "") ? Number(parts[2]) : 0 };
    const u = parts[0].replace(/^@+/, "");
    if (/^-100\d{5,15}$/.test(u)) return { chat: u, topic: /^\d+$/.test(parts[1] || "") ? Number(parts[1]) : 0 };
    if (/^-\d{5,20}$/.test(u)) return { chat: u, topic: 0 };
    if (/^[A-Za-z][A-Za-z0-9_]{3,31}$/.test(u)) return { chat: u, topic: /^\d+$/.test(parts[1] || "") ? Number(parts[1]) : 0 };
    return null;
  }
  const cleanTargets = v => {
    const arr = Array.isArray(v) ? v : String(v || "").split(/[\s,;\n]+/), out = [];
    for (const x of arr) {
      let o = null;
      if (x && typeof x === "object") { const pl = parseTgLink(x.chat); if (pl) o = { chat: pl.chat, title: clip(x.title, 80), topic: Number.isInteger(Number(x.topic)) && Number(x.topic) > 0 ? Number(x.topic) : pl.topic, topicTitle: clip(x.topicTitle, 80) }; }
      else { const pl = parseTgLink(x); if (pl) o = { chat: pl.chat, title: /^\d/.test(pl.chat) || pl.chat[0] === "-" ? "" : "@" + pl.chat, topic: pl.topic, topicTitle: "" }; }
      if (o && !out.some(y => y.chat.toLowerCase() === o.chat.toLowerCase() && y.topic === o.topic)) out.push(o);
    }
    return out.slice(0, 20);
  };
  const targetName = g => (g.title || (/^-/.test(g.chat) ? "Group " + g.chat : "@" + g.chat)) + (g.topic ? " › " + (g.topicTitle || "topic " + g.topic) : "");
  async function resolveTarget(acc, g) {
    const key = /^-?\d+$/.test(g.chat) ? BigInt(g.chat) : "@" + g.chat;
    try { return await acc.client.getEntity(key); }
    catch (e) { if (typeof key === "bigint") { await acc.client.getDialogs({ limit: 500 }); return await acc.client.getEntity(key); } throw e; }
  }
  const cleanTo = v => Array.isArray(v) ? [...new Set(v.map(String).filter(x => /^\d+$/.test(x)))].slice(0, 100) : null;
  function tgInfo() {
    const t = db.tg, acc = senderAcc();
    return { on: !!t.on, time: t.time, sendAs: t.sendAs || "", sendAsName: t.sendAs ? nameOfAdmin(t.sendAs) : "", senderReady: !!acc?.ready, lastDate: t.lastDate || "", lastAt: t.lastAt || "", ok: t.ok, error: t.error || "", results: t.results || [], recipients: t.dm === false ? [] : recipients().map(r => r.name), candidates: candidates(), senders: senders(), to: Array.isArray(t.to) ? t.to : [], assigned: (t.senders || []).map(e => ({ id: e.id, name: nameOfAdmin(e.id), time: e.time, ready: !!accFor(e.id)?.ready, lastDate: e.lastDate || "", lastAt: e.lastAt || "", ok: e.ok === undefined ? null : e.ok, error: e.error || "" })), dm: t.dm !== false, targets: (t.targets || []).map(g => ({ ...g, name: targetName(g) })), lastBy: t.lastBy || "" };
  }
  const tgFriendly = e => { const m = String(e?.errorMessage || e?.message || e || ""); if (/FLOOD_WAIT|PEER_FLOOD/i.test(m)) return "Telegram asked to slow down. Try again in a few minutes."; if (/USERNAME_NOT_OCCUPIED|USERNAME_INVALID/i.test(m)) return "No Telegram group or channel with this username exists. Check the spelling."; if (/CHAT_WRITE_FORBIDDEN|CHAT_ADMIN_REQUIRED|USER_BANNED_IN_CHANNEL|CHANNEL_PRIVATE|CHAT_SEND_PHOTOS_FORBIDDEN|CHAT_SEND_MEDIA_FORBIDDEN/i.test(m)) return "This Telegram account is not allowed to post there. Join the group/channel with this account (as admin for a channel) and try again."; if (/PEER_ID_INVALID|Cannot find any entity|not found/i.test(m)) return "The sender's Telegram account has no chat with this admin yet. Open a chat with them once from that account, then press Send now."; if (/AUTH_KEY|SESSION_REVOKED|USER_DEACTIVATED/i.test(m)) return "The sender's Telegram login expired. Connect it again."; return m.slice(0, 200) || "Could not send."; };
  let tgBusy = false;
  async function sendDaily(opt = {}) { // opt.by = { id, name, acc } → sent from THAT person's own Telegram account; opt.to / opt.targets / opt.dm override the saved choice for this send only
    if (tgBusy) return { ok: false, error: "A send is already running." };
    tgBusy = true;
    const t = db.tg;
    try {
      let acc, senderId, senderName;
      if (opt.by) { acc = opt.by.acc; senderId = String(opt.by.id || ""); senderName = opt.by.name || nameOfAdmin(senderId); if (!acc?.ready) throw new Error("Your own Telegram account is not connected. Connect it in Settings → Connect my Telegram account, then press Send now again."); }
      else {
        acc = senderAcc();
        if (!t.sendAs || !acc?.ready) { // the chosen sender is not connected: use any admin whose own Telegram account is connected
          const alt = senders().find(x => x.ready);
          if (alt) { t.sendAs = alt.id; acc = senderAcc(); persist(); }
        }
        if (!t.sendAs || !acc?.ready) throw new Error("The sender's Telegram account is not connected. Connect it in Settings → Connect my Telegram account, then switch Daily Telegram on again.");
        senderId = String(t.sendAs); senderName = nameOfAdmin(senderId);
      }
      const selTo = Array.isArray(opt.to) ? (opt.to.length ? opt.to.map(String) : null) : (Array.isArray(t.to) && t.to.length ? t.to.map(String) : null);
      const allIds = [...new Set([...ownerIdsLive(), ...appAdminsLive().map(a => String(a.telegramId))].filter(x => /^\d+$/.test(x)))];
      const dm = opt.dm !== undefined ? !!opt.dm : t.dm !== false;
      const to = dm ? allIds.filter(id => id !== senderId && (!selTo || selTo.includes(id))).map(id => ({ id, name: nameOfAdmin(id) })) : [];
      const chans = (Array.isArray(opt.targets) ? cleanTargets(opt.targets) : (t.targets || [])).map(g => ({ id: null, tg: g, name: targetName(g) }));
      if (!to.length && !chans.length) throw new Error(dm ? "There is no other admin to send to. Add a Telegram group (and topic) below, or add admins." : "Add a Telegram group (and topic) to send to, or switch on sending to admins.");
      const stock = db.products.filter(p => p.status === "stock" && !/CUS|ORD/i.test(String(p.orderType || ""))), groups = stockGroups(stock).slice(0, 60), n = nowEth();
      const head = `📦 AMBAR STOCK — ${n.d}\n${stock.length} readymade product${stock.length === 1 ? "" : "s"} in stock · ${groups.length} model${groups.length === 1 ? "" : "s"}` + (stock.length ? "" : "\nNothing is in stock today.");
      const photos = new Map();
      for (const g of groups) if (g.photo) { const b = await photoBuf(g.photo); if (b) photos.set(g.key, b); }
      const results = [];
      for (const r of [...to, ...chans]) {
        try {
          let entity;
          const reply = r.tg && r.tg.topic ? { replyTo: r.tg.topic } : {};
          if (r.tg) entity = await resolveTarget(acc, r.tg);
          else { try { entity = await acc.client.getEntity(BigInt(r.id)); } catch { entity = await acc.client.getInputEntity(BigInt(r.id)); } }
          await acc.client.sendMessage(entity, { message: head, ...reply });
          for (const g of groups) {
            await new Promise(x => setTimeout(x, 800));
            const buf = photos.get(g.key);
            if (buf) {
              const f = path.join(os.tmpdir(), "stk-" + uid() + ".jpg");
              fs.writeFileSync(f, buf);
              try { await acc.client.sendFile(entity, { file: f, caption: groupCaption(g), forceDocument: false, ...reply }); } finally { try { fs.unlinkSync(f); } catch {} }
            } else await acc.client.sendMessage(entity, { message: groupCaption(g), ...reply });
          }
          results.push({ name: r.name, ok: true, count: groups.length });
        } catch (e) { results.push({ name: r.name, ok: false, error: tgFriendly(e) }); }
      }
      const okN = results.filter(x => x.ok).length;
      Object.assign(t, { lastDate: todayAddis(), lastAt: n.d + " " + n.t, lastBy: senderName, results, ok: okN > 0, error: okN ? (okN < results.length ? "Some admins / groups could not be reached." : "") : (results[0]?.error || "Nobody could be reached.") });
      persist();
      return { ok: okN > 0, results, error: t.error };
    } catch (e) {
      Object.assign(t, { lastDate: todayAddis(), lastAt: nowEth().d + " " + nowEth().t, ok: false, error: e.message, results: [] });
      persist();
      return { ok: false, error: e.message };
    } finally { tgBusy = false; }
  }
  // every assigned sender account sends the stock once a day at ITS OWN assigned time, from its own Telegram account
  async function tgTick() {
    const t = db.tg;
    if (!t.on || tgBusy) return;
    const today = todayAddis(), now = timeAddis();
    for (const e of t.senders || []) {
      if (tgBusy || e.lastDate === today || now < (e.time || "08:00")) continue;
      const acc = accFor(e.id);
      e.lastDate = today;
      if (!acc?.ready) { Object.assign(e, { ok: false, error: nameOfAdmin(e.id) + "'s Telegram account is not connected.", lastAt: nowEth().d + " " + nowEth().t }); persist(); continue; }
      const r = await sendDaily({ by: { id: e.id, name: nameOfAdmin(e.id), acc } });
      Object.assign(e, { ok: !!r.ok, error: r.ok ? (r.error || "") : (r.error || "Could not send."), lastAt: nowEth().d + " " + nowEth().t });
      persist();
    }
  }


  // ── MATERIAL LAYOUT: two tables like the reference sheet, and the order can be changed by hold + drag ──
  const MAT_G1 = "OAK & NORMAL MDF", MAT_G2 = "LAMINATE, PLYWOOD & OTHERS";
  const MAT_REF = [ // [table, material, type, unit] — the arrangement of the reference Material Report
    [MAT_G1, "OAK", "6", "244-122"], [MAT_G1, "OAK", "18", "244-122"],
    [MAT_G1, "NORMAL MDF", "6", "244-122"], [MAT_G1, "NORMAL MDF", "10", "244-122"], [MAT_G1, "NORMAL MDF", "12", "244-122"], [MAT_G1, "NORMAL MDF", "18", "244-122"],
    [MAT_G2, "LAMINATE", "18 GRAY", "244-122"], [MAT_G2, "LAMINATE", "18 RED/WOOD", "244-122"],
    [MAT_G2, "plywood/suf", "6", "244-122"], [MAT_G2, "plywood/suf", "8", "244-122"], [MAT_G2, "plywood/suf", "12", "244-122"],
    [MAT_G2, "chipped", "12", "244-122"], [MAT_G2, "LAMINATE", "6 white", "244-122"],
    [MAT_G2, "LAMINATE WHITE/cream", "18", "244-122"], [MAT_G2, "LAMINATE WHITE", "18", "244-123"],
    [MAT_G2, "AUSTRALIA", "4 BY 5", "4 BY 5"], [MAT_G2, "AUSTRALIA", "7 BY 5", "7 BY 5"],
    [MAT_G2, "MORALE", "4 BY 5", "4 BY 5"], [MAT_G2, "MORALE", "7 BY 5", "7 BY 5"],
    [MAT_G2, "uv", "black 18", "244-122"]
  ];
  // The tables in display order (saved order first, then any other table found on a material).
  function groupsOrdered() {
    const out = [];
    for (const g of (db.matGroups || [])) if (g && !out.includes(g)) out.push(g);
    // v303: the two standard tables are ALWAYS offered (even when empty, e.g. after "Start from 0"), so the OAK & NORMAL MDF table can be chosen when adding a material.
    if (!out.includes(MAT_G1)) out.unshift(MAT_G1);
    if (!out.includes(MAT_G2)) out.splice(Math.min(1, out.length), 0, MAT_G2);
    for (const m of db.materials) { const g = m.group || "MATERIAL"; if (!out.includes(g)) out.push(g); }
    return out;
  }
  // Materials as shown: table by table, inside a table in the saved (dragged) order.
  function orderedMaterials() {
    const gs = groupsOrdered();
    return db.materials.map((m, i) => ({ m, i, g: gs.indexOf(m.group || "MATERIAL") })).sort((a, b) => a.g - b.g || a.i - b.i).map(o => o.m);
  }
  // Runs once (and again after "Start from 0"): puts the reference materials on top in the two tables; every other material stays, after them.
  function layoutMaterials() {
    if (db.matLayout === 2) return;
    const key = (n, t) => (clip(n, 100) + "|" + clip(t, 30)).toLowerCase(), have = new Map();
    for (const m of db.materials) have.set(key(m.name, m.type), m);
    const first = [], n = nowEth();
    for (const [g, name, type, unit] of MAT_REF) {
      let m = have.get(key(name, type));
      if (!m) { m = { id: uid(), name, type, unit, group: g, qty: 0, min: 0, created: { ...n, by: "Reference layout" } }; db.materials.push(m); }
      m.group = g; first.push(m);
    }
    const rest = db.materials.filter(m => !first.includes(m));
    for (const m of rest) if (!m.group || m.group === "MATERIAL") m.group = MAT_G2;
    db.materials = [...first, ...rest];
    db.matGroups = [MAT_G1, MAT_G2];
    db.matLayout = 2;
    persist();
  }

  // ── routes ─────────────────────────────────────────────────────────────────────────────────
  const router = express.Router();
  router.use(requireAccess);
  router.use((req, res, next) => hasPerm(req.actor, "reports") ? next() : res.status(403).json({ ok: false, error: "Reports are only for admins the main admin gave the Reports section." }));
  const ownerOnly = (req, res, next) => (req.actor?.role === "owner" || req.actor?.adminAccess === true) ? next() : res.status(403).json({ ok: false, error: "Only a main admin can do this." });
  router.use(express.json({ limit: "200kb" }));
  // v174: Reports is VIEW-ONLY for products and materials. Creating, editing and deleting happens ONLY in Workshop; these handlers are kept below (collected in OPS)
  // and are reachable only through the Workshop module (wsOp). The old Reports URLs answer 403.
  const OPS = {};
  const wr = { post: (p, ...fns) => { OPS[p] = fns[fns.length - 1]; } };
  router.use((req, res, next) => (req.method !== "GET" && /^\/(product|material)\//.test(req.path)) ? res.status(403).json({ ok: false, error: "Reports is view-only. Do this in the Workshop section." }) : next());

  router.get("/state", (req, res) => res.json({ ok: true, ...view() }));

  // v361/v363: ANALYSIS BY WEEK (Monday → Sunday) OR BY MONTH (Ethiopian month), Ethiopian dates: sold-out models by product type (with % and photos) + material cut by %.
  // Built from the month's records (Month end clears earlier months, so a week that began in an earlier month shows only this month's part).
  const ethJdn = (y, m, d) => 1724221 + 365 * (y - 1) + Math.floor(y / 4) + 30 * m + d - 31;
  const jdnEth = j => { const k = j - 1723856, r = k % 1461, n = (r % 365) + 365 * Math.floor(r / 1460); return { y: 4 * Math.floor(k / 1461) + Math.floor(r / 365) - Math.floor(r / 1460), m: Math.floor(n / 30) + 1, d: (n % 30) + 1 }; };
  const ethJ = s => { const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(String(s || "")); return m ? ethJdn(+m[1], +m[2], +m[3]) : NaN; };
  const jEth = j => { const e = jdnEth(j); return `${e.y}/${String(e.m).padStart(2, "0")}/${String(e.d).padStart(2, "0")}`; };
  const weekStartJ = j => j - ((((j + 1) % 7) + 6) % 7); // the Monday on or before day j (weekday = (jdn + 1) % 7, 0 = Sunday)
  const monthLen = (y, m) => (m < 13 ? 30 : (y % 4 === 3 ? 6 : 5));
  const monthRange = j => { const e = jdnEth(j), s0 = ethJdn(e.y, e.m, 1); return { s: s0, e: s0 + monthLen(e.y, e.m) - 1 }; };
  const periodOf = (j, mode) => (mode === "month" ? monthRange(j) : { s: weekStartJ(j), e: weekStartJ(j) + 6 });
  const prevPeriod = (per, mode) => periodOf(per.s - 1, mode); // the period just before (a week: 7 days back; a month: the month before)
  const pct1 = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
  const tallyBy = (items, keyFn, show) => { const m = new Map(); for (const x of items) { const k = String(keyFn(x) || "").trim().replace(/\s+/g, " "), kk = k.toLowerCase(); if (!m.has(kk)) m.set(kk, { name: k, items: [] }); m.get(kk).items.push(x); } return [...m.values()].map(g => ({ ...g, name: show ? show(g.name) : g.name })).sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name)); };
  function weeklyAnalysis(startArg, modeArg) {
    const mode = modeArg === "month" ? "month" : "week";
    const curJ = ethJ(nowEth().d), cur = periodOf(curJ, mode);
    const soldAll = db.products.filter(p => p.status === "sold" && p.sold && Number.isFinite(ethJ(p.sold.d)));
    const logAll = db.log.filter(l => Number.isFinite(ethJ(l.d)));
    const soldPer = new Map(), cutPer = new Map();
    for (const p of soldAll) { const k = periodOf(ethJ(p.sold.d), mode).s; soldPer.set(k, (soldPer.get(k) || 0) + 1); }
    for (const l of logAll) if (l.type === "cut") { const k = periodOf(ethJ(l.d), mode).s; cutPer.set(k, (cutPer.get(k) || 0) + 1); }
    const firstS = Math.min(cur.s, ...[...soldPer.keys(), ...cutPer.keys()]);
    const weeks = []; for (let per = cur; per.s >= firstS && weeks.length < (mode === "month" ? 24 : 60); per = prevPeriod(per, mode)) weeks.push({ start: jEth(per.s), end: jEth(per.e), sold: soldPer.get(per.s) || 0, cuts: cutPer.get(per.s) || 0, current: per.s === cur.s });
    const reqJ = ethJ(startArg), P = Number.isFinite(reqJ) ? periodOf(reqJ, mode) : cur, PP = prevPeriod(P, mode);
    const inP = (d, per) => { const j = ethJ(d); return j >= per.s && j <= per.e; };
    const soldIn = per => soldAll.filter(p => inP(p.sold.d, per));
    const sold = soldIn(P), prevSold = soldIn(PP);
    const prevByType = new Map(tallyBy(prevSold, p => p.ptype || "Other").map(g => [g.name.toLowerCase(), g.items.length]));
    const types = tallyBy(sold, p => p.ptype || "Other", n => n || "Other").map(g => {
      const models = tallyBy(g.items, p => p.model || "(no model)").map(m => ({ name: m.name, n: m.items.length, pct: pct1(m.items.length, g.items.length), photo: (m.items.find(p => p.photo) || {}).photo || "", pieceIds: [...new Set(m.items.map(p => p.photo).filter(Boolean))], codes: m.items.map(p => p.code).filter(Boolean).slice(0, 30), ptype: g.name }));
      const materials = tallyBy(g.items, p => p.material || "(not written)").map(m => ({ name: m.name, n: m.items.length, pct: pct1(m.items.length, g.items.length) }));
      return { name: g.name, n: g.items.length, pctAll: pct1(g.items.length, sold.length), prevN: prevByType.get(g.name.toLowerCase()) || 0, models, materials };
    });
    const days = Array.from({ length: P.e - P.s + 1 }, (_, i) => { const d = jEth(P.s + i); return { d, n: sold.filter(p => p.sold.d === d).length }; });
    // material cut = cuts minus reverted cuts (a revert is logged as an "add" whose note says "revert"); opening balances / corrections are not "use"
    const byMat = new Map();
    for (const l of logAll) {
      if (!inP(l.d, P)) continue;
      const isCut = l.type === "cut", isRev = l.type === "add" && /revert/i.test(String(l.note || ""));
      if (!isCut && !isRev) continue;
      const key = (l.matId || l.material) + "|" + (l.mtype || ""), q = Math.abs(Number(l.qty) || 0);
      const m = byMat.get(key) || { name: String(l.material || "") + (l.mtype ? " " + l.mtype : ""), unit: l.unit || "unit", group: l.group || "MATERIAL", matId: l.matId, cut: 0, cuts: 0 };
      if (isCut) { m.cut += q; m.cuts++; } else { m.cut -= q; m.cuts = Math.max(0, m.cuts - 1); }
      byMat.set(key, m);
    }
    const left = new Map(db.materials.map(m => [m.id, m.qty]));
    const gm = new Map();
    for (const m of byMat.values()) { if (m.cut <= 0) continue; const k = m.group + "||" + m.unit; if (!gm.has(k)) gm.set(k, { group: m.group, unit: m.unit, items: [] }); gm.get(k).items.push({ ...m, cut: Math.round(m.cut * 1000) / 1000, balance: left.has(m.matId) ? left.get(m.matId) : null }); }
    const cutGroups = [...gm.values()].map(g => { const total = g.items.reduce((a, m) => a + m.cut, 0); return { group: g.group, unit: g.unit, total: Math.round(total * 1000) / 1000, items: g.items.map(m => ({ name: m.name, cut: m.cut, cuts: m.cuts, pct: pct1(m.cut, total), balance: m.balance })).sort((a, b) => b.cut - a.cut || a.name.localeCompare(b.name)) }; }).sort((a, b) => a.group.localeCompare(b.group) || a.unit.localeCompare(b.unit));
    return { ok: true, mode, week: { start: jEth(P.s), end: jEth(P.e), current: P.s === cur.s }, weeks, soldTotal: sold.length, prevSoldTotal: prevSold.length, days, types, cutGroups, cutsTotal: cutGroups.reduce((a, g) => a + g.items.reduce((b, m) => b + m.cuts, 0), 0), now: nowEth() };
  }
  // ---ASYNC (photos)---
  // v363: every model shows its STANDARD photo(s) (from the Standard products list) first, then any DIFFERENT photo of the sold pieces (the same picture is shown once).
  let catalogSource = null, deliverySource = null; const hashOf = new Map();
  const photoHash = async id => { if (hashOf.has(id)) return hashOf.get(id); let h = ""; try { const b = await photoBuf(id); if (b && b.length) h = require("crypto").createHash("md5").update(b).digest("hex"); } catch {} hashOf.set(id, h); return h; };
  async function weeklyFull(startArg, modeArg) {
    const A = weeklyAnalysis(startArg, modeArg);
    let cat = []; try { cat = catalogSource ? catalogSource() || [] : []; } catch {}
    const nk = v => String(v || "").trim().toLowerCase().replace(/\s+/g, " ");
    for (const ty of A.types) for (const m of ty.models) {
      const std = cat.filter(c => nk(c.model) === nk(m.name) && (!c.ptype || !m.ptype || nk(c.ptype) === nk(m.ptype))).flatMap(c => (Array.isArray(c.photos) && c.photos.length ? c.photos : [c.photo]).filter(Boolean));
      const seen = new Set(), out = [];
      for (const [id, isStd] of [...[...new Set(std)].map(id => [id, true]), ...m.pieceIds.map(id => [id, false])]) {
        const h = await photoHash(id); if (!h || seen.has(h)) continue; seen.add(h); out.push({ id, std: isStd });
      }
      m.photos = out.slice(0, 6); m.morePhotos = Math.max(0, out.length - 6); m.photo = (m.photos[0] || {}).id || ""; delete m.pieceIds;
    }
    try { const DA = require("./deliveryanalysis"); A.delivery = DA.analyseDelivery(DA.inRange(deliverySource ? deliverySource() || [] : [], A.week.start, A.week.end)); } catch { A.delivery = null; } // v366
    return A;
  }
  // the same analysis as a PDF with the model photos (made on the server with pdfkit); ?mode=month for a month
  router.get("/weekly.pdf", async (req, res) => {
    try {
      const A = await weeklyFull(String(req.query.start || ""), String(req.query.mode || "")), photos = {};
      for (const ty of A.types) for (const m of ty.models) for (const ph of m.photos) if (!photos[ph.id]) { try { const b = await photoBuf(ph.id); if (b && b.length) photos[ph.id] = b; } catch {} }
      const buf = await require("./weeklyreport").buildWeeklyReport({ analysis: A, photos, by: who(req) });
      res.set({ "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="AMBAR-${A.mode === "month" ? "Monthly" : "Weekly"}-${A.week.start.replace(/\//g, "-")}.pdf"`, "Cache-Control": "no-store" }).send(buf);
    } catch (e) { res.status(500).json({ ok: false, error: "The PDF could not be made: " + e.message }); }
  });
  router.get("/weekly", async (req, res) => { try { res.json(await weeklyFull(String(req.query.start || ""), String(req.query.mode || ""))); } catch (e) { res.json({ ok: false, error: "The analysis could not be made: " + e.message }); } });

  // WORKFLOW → STOCK → SOLD  (same columns as the Google Sheet: Prod Id · Model · Description · Order Type · Priority · Start Date · Status · Finished · Delivery · Sales Name · Location · Changes · Correction)
  const CATS = ["SHOE SHELF", "OTHERS", "GADGETS"];
  const lab = p => [p.ptype, p.model, p.desc].filter(Boolean).join(" ") || p.code;
  const up = (v, n) => clip(v, n).toUpperCase();
  const orderTypeOf = v => /CUS|ORD/i.test(String(v || "")) ? "ORDER" : "READYMADE"; // READYMADE or ORDER
  const priorityOf2 = v => { const x = String(v || "").toUpperCase(); return x.startsWith("H") ? "HIGH" : x.startsWith("M") ? "MEDIUM" : "LOW"; };
  const dateOk = v => !v || /^\d{4}\/\d{2}\/\d{2}$/.test(v);
  const timeOk = v => /^([01]?\d|2[0-3]):[0-5]\d$/.test(String(v || ""));
  const hhmm = v => { const m = /^(\d{1,2}):(\d{2})/.exec(String(v || "")); return m ? String(m[1]).padStart(2, "0") + ":" + m[2] : ""; };
  const soldTypeIn = v => { const x = String(v || "").toUpperCase().replace(/\s/g, ""); return x === "S.TODAY" || x === "STODAY" || x === "TODAY" ? "S.TODAY" : x === "SOLD" ? "SOLD" : ""; }; // "" = automatic
  function readProduct(b) {
    const ptype = clip(String(b.ptype || "").toLowerCase() === "other" ? b.ptypeOther : b.ptype, 40);
    return { ptype, code: clip(b.code, 30), sno: clip(b.sno, 20), model: up(b.model, 40), desc: clip(b.desc, 160), orderType: orderTypeOf(b.orderType), priority: priorityOf2(b.priority),
      category: up(b.category, 30) || "OTHERS", handle: clip(b.handle, 60), capacity: clip(b.capacity, 40), salesName: clip(b.salesName, 80), location: clip(b.location, 80), deliveryDate: clip(b.deliveryDate, 10), changes: clip(b.changes, 200), note: clip(b.note, 300) };
  }
  const readErr = f => (!f.model && !f.desc && !f.ptype) ? "Write the model or the description." : !dateOk(f.deliveryDate) ? "The delivery date must look like 2019/03/25 (year/month/day, Ethiopian)." : "";
  // v160: products are NOT added in Reports any more — they are added only from the Workshop section (wsAddProduct below).
  wr.post("/product/edit", async (req, res) => {
    const b = req.body || {}, p = findP(b.id);
    if (!p) return fail(res, "Product not found.");
    const f = readProduct(b), err = readErr(f);
    if (err) return fail(res, err);
    if (!f.code) return fail(res, "The Prod ID is needed.");
    if (codeTaken(f.code, p.id)) return fail(res, `Prod ID “${f.code}” is already used.`);
    let newPhoto = null, oldPhoto = p.photo || "";
    if (b.photo) { try { newPhoto = await savePhoto(b.photo); } catch (e) { return fail(res, e.message); } }
    else if (b.removePhoto) newPhoto = "";
    const changed = p.code !== f.code || lab(p) !== lab({ ...f }) || (p.handle || "") !== f.handle;
    Object.assign(p, f);
    if (newPhoto !== null) { p.photo = newPhoto; hist(p, newPhoto ? "Photo changed" : "Photo removed", req); await dropPhoto(oldPhoto); }
    if (changed) hist(p, "Edited", req);
    audit("Report: product edited", `${p.code} ${lab(p)}`, req.actor);
    done(res, "✅ Saved.");
  });
  wr.post("/product/finish", (req, res) => { // Workflow → In Stock
    const p = findP(req.body?.id);
    if (!p) return fail(res, "Product not found.");
    if (p.status !== "workflow") return fail(res, "This product is not in Workflow.");
    p.status = "stock"; p.finished = stamp(req); hist(p, "Finished → In Stock", req);
    audit("Report: product finished", `${p.code} → In Stock`, req.actor);
    done(res, `✅ ${p.code} is finished and now IN STOCK.`);
  });
  wr.post("/product/sold", (req, res) => { // In Stock → Sold (Ethiopian date + time recorded)
    const b = req.body || {}, p = findP(b.id);
    if (!p) return fail(res, "Product not found.");
    if (p.status !== "stock") return fail(res, "Only a product that is IN STOCK can be sold.");
    // Sales info = the REAL salesperson of the mini app (the Sales Name; empty = the admin who presses Sold)
    const seller = clip(b.salesName, 80) || p.salesName || who(req);
    p.salesName = seller;
    const st = stamp(req);
    if (b.d) { if (!dateOk(b.d)) return fail(res, "The sold date must look like 2019/03/25 (year/month/day, Ethiopian)."); st.d = b.d; }
    if (b.t) { if (!timeOk(b.t)) return fail(res, "The sold time must look like 14:30 (24-hour Addis Ababa clock)."); st.t = hhmm(b.t); }
    delete p.monthClosed; p.status = "sold"; p.sold = { ...st, salesName: seller, salesInfo: seller, note: clip(b.note, 300) };
    const sty = soldTypeIn(b.soldType); if (sty) p.sold.type = sty; // empty = automatic (S.TODAY on the sale day, SOLD afterwards)
    hist(p, "Sold", req, sty ? { soldType: sty } : {});
    audit("Report: product sold", `${p.code} ${p.sold.d} ${p.sold.t}`, req.actor);
    done(res, `💰 ${p.code} sold — ${p.sold.d} · ${ethClock(p.sold.t)}.`);
  });
  wr.post("/product/restock", (req, res) => {
    const p = findP(req.body?.id);
    if (!p) return fail(res, "Product not found.");
    if (p.status !== "sold") return fail(res, "Only a Sold Out product can be restocked.");
    const previous = p.sold ? { ...p.sold } : null;
    p.status = "stock"; delete p.sold;
    hist(p, "Restocked → In Stock", req, { previousSale: previous ? previous.d + " " + previous.t : "" });
    audit("Report: product restocked", `${p.code} returned to stock`, req.actor);
    done(res, `♻️ ${p.code} restocked and returned to In Stock.`);
  });

  wr.post("/product/times", (req, res) => { // adjust the Ethiopian dates + clock times (Started · Finished/jumped to stock · Sold) and the Sold type
    const b = req.body || {}, p = findP(b.id);
    if (!p) return fail(res, "Product not found.");
    const parts = [["added", "Start"], ["finished", "Finished (moved to Stock)"], ["sold", "Sold"]], applied = [];
    for (const [k, label] of parts) {
      if (!p[k]) continue;
      const d = String(b[k + "D"] ?? "").trim(), t = String(b[k + "T"] ?? "").trim();
      if (d && !dateOk(d)) return fail(res, `${label} date must look like 2019/03/25 (year/month/day, Ethiopian).`);
      if (t && !timeOk(t)) return fail(res, `${label} time must look like 14:30 (24-hour Addis Ababa clock).`);
      const nd = d || p[k].d, nt = t ? hhmm(t) : p[k].t;
      if (nd !== p[k].d || nt !== p[k].t) { applied.push(`${label} ${p[k].d} ${p[k].t} → ${nd} ${nt}`); p[k] = { ...p[k], d: nd, t: nt }; }
    }
    if (p.sold) {
      const sty = soldTypeIn(b.soldType), old = p.sold.type || "";
      if (sty !== old) { if (sty) p.sold.type = sty; else delete p.sold.type; applied.push(`Sold type ${old || "auto"} → ${sty || "auto"}`); }
    }
    if (!applied.length) return done(res, "Nothing changed.");
    hist(p, "Dates / times adjusted", req, { change: applied.join(" · ").slice(0, 300) });
    audit("Report: dates adjusted", `${p.code} ${applied.join(" · ")}`, req.actor);
    done(res, `🕒 ${p.code}: dates and times saved.`);
  });
  wr.post("/product/undo", (req, res) => { // fix a mistake: Sold → In Stock, In Stock → Workflow
    const p = findP(req.body?.id);
    if (!p) return fail(res, "Product not found.");
    if (p.status === "sold") { p.status = "stock"; delete p.sold; hist(p, "Sale cancelled → In Stock", req); }
    else if (p.status === "stock") { p.status = "workflow"; delete p.finished; hist(p, "Moved back → Workflow", req); }
    else return fail(res, "Nothing to undo.");
    audit("Report: product undo", `${p.code} → ${p.status}`, req.actor);
    done(res, `↩ ${p.code} moved back to ${p.status === "stock" ? "In Stock" : "Workflow"}.`);
  });
  wr.post("/product/delete", (req, res) => {
    const p = findP(req.body?.id);
    if (!p) return fail(res, "Product not found.");
    touchLedger(); db.products = db.products.filter(x => x !== p); // v322: stays in the Google Sheet Workflow tab until the month is done
    if (typeof workshopDeleteProducts === "function") workshopDeleteProducts([p.id]);
    dropPhoto(p.photo).catch(() => {});
    audit("Report: product deleted", `${p.code} ${lab(p)}`, req.actor);
    done(res, `🗑 ${p.code} deleted.`);
  });

  // MATERIAL: new · add · cut   (Material · Type · Unit · Available · Opening stock · daily use · Total used · Note)
  const matKey = (n, t) => (clip(n, 100) + "|" + clip(t, 30)).toLowerCase();
  const matName = m => m.name + (m.type ? " " + m.type : "");
  const H = {}; // v162: material ADD / CUT exist only for the Workshop section (no Reports route any more); same materials, same log
  H.add = (req, res) => {
    const b = req.body || {}, name = clip(b.name, 100), type = clip(b.type, 30), unit = clip(b.unit, 20) || "pcs", group = up(b.group, 30) || (groupsOrdered()[1] || groupsOrdered()[0] || MAT_G2);
    if (!name) return fail(res, "Write the material name.");
    if (db.materials.some(m => matKey(m.name, m.type) === matKey(name, type))) return fail(res, `“${name} ${type}” already exists. Use ➕ Add on it.`);
    const qty = (b.qty === "" || b.qty == null) ? 0 : num(b.qty), min = (b.min === "" || b.min == null) ? 0 : num(b.min);
    if (Number.isNaN(qty) || qty < 0) return fail(res, "The quantity must be a number (0 or more).");
    if (Number.isNaN(min) || min < 0) return fail(res, "The low-stock alert must be a number.");
    const m = { id: uid(), name, type, unit, group, qty, min, created: stamp(req) };
    db.materials.push(m);
    addLog(req, m, "new", qty, qty, clip(b.note, 200) || "New material");
    audit("Report: material added", `${matName(m)} ${qty} ${unit}`, req.actor);
    done(res, `✅ ${matName(m)} added.`);
};
  H.move = (req, res) => {
    const b = req.body || {}, m = findM(b.id), type = b.type === "cut" ? "cut" : "add";
    if (!m) return fail(res, "Material not found.");
    const qty = num(b.qty);
    if (Number.isNaN(qty) || qty <= 0) return fail(res, "Write a quantity bigger than 0.");
    if (type === "cut" && qty > m.qty) return fail(res, `Only ${m.qty} left of ${matName(m)}. You cannot cut ${qty}.`);
    m.qty = Math.round((type === "cut" ? m.qty - qty : m.qty + qty) * 1000) / 1000;
    addLog(req, m, type, qty, m.qty, b.note);
    audit("Report: material " + type, `${matName(m)} ${qty} → ${m.qty}`, req.actor);
    done(res, type === "cut" ? `✂️ Cut ${qty} of ${matName(m)}. Left: ${m.qty}.` : `➕ Added ${qty} to ${matName(m)}. Now: ${m.qty}.`);
};
  // STOCK EDIT (correction): wrong quantity typed by mistake → set the real quantity. Recorded as a "fix" movement (signed difference) with the reason.
  wr.post("/material/correct", (req, res) => {
    const b = req.body || {}, m = findM(b.id);
    if (!m) return fail(res, "Material not found.");
    const to = num(b.qty);
    if (b.qty === "" || b.qty == null || Number.isNaN(to) || to < 0) return fail(res, "Write the correct quantity (0 or more).");
    const old = m.qty, diff = Math.round((to - old) * 1000) / 1000;
    if (diff === 0) return fail(res, `The quantity is already ${old}. Nothing to correct.`);
    m.qty = to;
    addLog(req, m, "fix", diff, m.qty, clip(b.note, 160) ? `Correction ${old} → ${to}: ${clip(b.note, 160)}` : `Correction ${old} → ${to}`);
    audit("Report: material corrected", `${matName(m)} ${old} → ${to}`, req.actor);
    done(res, `✏️ ${matName(m)} corrected: ${old} → ${to}.`);
  });
  wr.post("/material/edit", (req, res) => {
    const b = req.body || {}, m = findM(b.id);
    if (!m) return fail(res, "Material not found.");
    const name = clip(b.name, 100), type = clip(b.type, 30), unit = clip(b.unit, 20) || "pcs", group = up(b.group, 30) || "MATERIAL", min = (b.min === "" || b.min == null) ? 0 : num(b.min);
    if (!name) return fail(res, "Write the material name.");
    if (Number.isNaN(min) || min < 0) return fail(res, "The low-stock alert must be a number.");
    if (db.materials.some(x => x.id !== m.id && matKey(x.name, x.type) === matKey(name, type))) return fail(res, `“${name} ${type}” already exists.`);
    Object.assign(m, { name, type, unit, group, min });
    db.log.forEach(l => { if (l.matId === m.id) { l.material = name; l.mtype = type; l.unit = unit; } });
    done(res, "✅ Saved.");
  });
  // HOLD + DRAG: the app sends the new arrangement — the tables in order and, inside each table, the materials in order.
  wr.post("/material/arrange", (req, res) => {
    const b = req.body || {}, list = Array.isArray(b.order) ? b.order : [], gl = Array.isArray(b.groups) ? b.groups : [];
    const byId = new Map(db.materials.map(m => [m.id, m])), seen = new Set(), next = [];
    for (const it of list) {
      const m = it && byId.get(String(it.id || ""));
      if (!m || seen.has(m.id)) continue;
      seen.add(m.id);
      const g = up(it.group, 30); if (g) m.group = g;
      next.push(m);
    }
    for (const m of db.materials) if (!seen.has(m.id)) next.push(m); // anything the app did not know about keeps its place at the end
    db.materials = next;
    const gs = []; for (const g of gl.map(x => up(x, 30)).filter(Boolean)) if (!gs.includes(g)) gs.push(g);
    db.matGroups = gs;
    audit("Report: materials rearranged", `${next.length} material(s)`, req.actor);
    done(res, "✅ Arrangement saved.");
  });
  wr.post("/material/delete", (req, res) => {
    const m = findM(req.body?.id);
    if (!m) return fail(res, "Material not found.");
    db.materials = db.materials.filter(x => x !== m);
    audit("Report: material deleted", matName(m), req.actor);
    done(res, `🗑 ${matName(m)} deleted. Its movements stay in the log.`);
  });

  // DAILY STOCK → TELEGRAM (main admin only)
  router.post("/tg/config", ownerOnly, async (req, res) => {
    const b = req.body || {}, t = db.tg, on = b.on === true || b.on === "true";
    const okTime = v => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || ""));
    if (Array.isArray(b.senders)) { // every admin account that should send the stock every day, each at its own time
      const known = new Set(senders().map(x => x.id)), out = [];
      for (const x of b.senders) { const id = String(x?.id || ""); if (!known.has(id) || out.some(o => o.id === id)) continue; const old = (t.senders || []).find(o => o.id === id); out.push({ id, time: okTime(x.time) ? String(x.time) : (old?.time || "08:00"), lastDate: old?.lastDate || "", lastAt: old?.lastAt || "", ok: old?.ok, error: old?.error || "" }); }
      t.senders = out; t.sendAs = out[0]?.id || ""; t.time = out[0]?.time || t.time || "08:00";
    }
    if (on && !(t.senders || []).length) return fail(res, "Tick at least one admin account that sends the stock every day.");
    if (b.to !== undefined) { const to = cleanTo(b.to); t.to = to && to.length ? to : null; }
    if (b.targets !== undefined) t.targets = cleanTargets(b.targets);
    if (b.dm !== undefined) t.dm = b.dm === true || b.dm === "true";
    t.on = on; persist();
    const off = (t.senders || []).filter(e => !accFor(e.id)?.ready).map(e => nameOfAdmin(e.id));
    done(res, on ? `🟢 Daily stock is ON — ${(t.senders || []).map(e => nameOfAdmin(e.id) + " at " + e.time).join(" · ")} (Addis Ababa clock), each from their own Telegram account.` + (off.length ? ` ⚠️ Not connected yet: ${off.join(", ")}.` : "") : "⚪ Daily stock is OFF.");
  });
  router.post("/tg/to", ownerOnly, (req, res) => { // choose which admins receive the stock message
    if (req.body?.sendAs) { const er = setSender(req, req.body.sendAs); if (er) return fail(res, er); }
    const to = cleanTo(req.body?.to); db.tg.to = to && to.length ? to : null;
    if (req.body?.targets !== undefined) db.tg.targets = cleanTargets(req.body.targets);
    if (req.body?.dm !== undefined) db.tg.dm = req.body.dm === true || req.body.dm === "true";
    persist();
    done(res, (db.tg.dm === false ? "✅ Not sent privately to admins." : db.tg.to ? `✅ The stock goes to ${recipients().length} selected admin(s).` : "✅ The stock goes to every admin.") + (db.tg.targets.length ? ` + ${db.tg.targets.length} group(s).` : ""));
  });
  // The groups / channels the person's OWN Telegram account is in (so a private group can be picked without typing anything) + the topics of a forum group
  router.get("/tg/groups", async (req, res) => {
    try {
      const acc = accFor(req.actor?.telegramId);
      if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected. Connect it in Settings → Connect my Telegram account." });
      const ds = await acc.client.getDialogs({ limit: 300 });
      const list = ds.filter(d => d.isGroup || d.isChannel).map(d => ({ id: String(d.id), title: clip(d.title || d.name, 80), username: d.entity?.username || "", forum: !!d.entity?.forum, mega: !!(d.entity?.megagroup || d.entity?.forum), broadcast: !!d.entity?.broadcast })).filter(x => /^-?\d+$/.test(x.id));
      res.json({ ok: true, groups: list });
    } catch (e) { res.json({ ok: false, error: tgFriendly(e) }); }
  });
  router.get("/tg/topics", async (req, res) => {
    try {
      const acc = accFor(req.actor?.telegramId);
      if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected." });
      const g = parseTgLink(String(req.query.chat || "")); if (!g) return res.json({ ok: false, error: "Unknown group." });
      const { Api } = require("telegram");
      const ent = await resolveTarget(acc, g);
      const r = await acc.client.invoke(new Api.channels.GetForumTopics({ channel: ent, offsetDate: 0, offsetId: 0, offsetTopic: 0, limit: 100 }));
      res.json({ ok: true, topics: (r.topics || []).filter(t => t.className === "ForumTopic").map(t => ({ id: Number(t.id), title: clip(t.title, 80) })) });
    } catch (e) { res.json({ ok: false, error: /CHANNEL_FORUM_MISSING|not a forum/i.test(String(e?.errorMessage || e?.message)) ? "This group has no topics." : tgFriendly(e) }); }
  });
  // SEND NOW — any admin who may open Reports (main admin, assigned main admin or assigned admin) sends FROM HIS OWN Telegram account.
  router.post("/tg/send", async (req, res) => {
    const me = String(req.actor?.telegramId || "");
    if (!me) return res.json({ ok: false, error: "Open the app from Telegram so your own account can be used.", ...view() });
    const acc = accFor(me);
    if (!acc?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected. Connect it in Settings → Connect my Telegram account, then press Send now again.", ...view() });
    const b = req.body || {};
    const r = await sendDaily({ by: { id: me, name: clip(req.actor?.name, 60) || nameOfAdmin(me), acc }, to: Array.isArray(b.to) ? (cleanTo(b.to) || []) : undefined, targets: b.targets !== undefined ? cleanTargets(b.targets) : undefined, dm: b.dm !== undefined ? (b.dm === true || b.dm === "true") : undefined });
    res.json({ ...(r.ok ? { ok: true, message: "✅ Stock sent from your Telegram account." + (r.error ? " " + r.error : "") } : { ok: false, error: r.error || "Could not send." }), ...view() });
  });

  // BACKUP sheet
  router.post("/backup/connect", ownerOnly, async (req, res) => {
    try {
      const url = scriptUrl(req.body?.scriptUrl), key = String(req.body?.scriptKey || "").trim();
      const p = await callScript({ action: "ping" }, { url, key });
      cfg.scriptUrl = url; cfg.scriptKey = key; cfg.sheetName = p.name || ""; cfg.sheetUrl = p.url || "";
      await saveCfg();
      const r = await backupNow();
      res.json({ ...(r.ok ? { ok: true, message: `✅ Connected to “${cfg.sheetName}”. Backup sent.` } : { ok: false, error: "Connected, but the first backup failed: " + r.error }), ...view() });
    } catch (e) { res.json({ ok: false, error: e.message }); }
  });
  router.post("/backup/now", async (req, res) => {
    const r = await backupNow();
    res.json({ ...(r.ok ? { ok: true, message: "✅ Backup saved in the Google Sheet." } : { ok: false, error: r.error }), ...view() });
  });
  router.post("/backup/rebuild", async (req, res) => { // v320: rebuild the whole Google Sheet from the app data
    const r = await backupNow(true);
    if (r.ok) audit("Reports: Google Sheet rebuilt", "every Workflow / Stock / Material tab redrawn from the app", req.actor);
    res.json({ ...(r.ok ? { ok: true, message: r.queued ? "⏳ A backup is running. The rebuild starts right after it." : "✅ The Google Sheet was rebuilt from the app." } : { ok: false, error: r.error }), ...view() });
  });
  router.post("/backup/disconnect", ownerOnly, async (req, res) => {
    cfg = { ...cfg, scriptUrl: "", scriptKey: "", sheetName: "", sheetUrl: "", backup: { at: "", d: "", t: "", ok: null, error: "", count: 0 } };
    await saveCfg();
    res.json({ ok: true, message: "Backup sheet disconnected. The data stays in the app.", ...view() });
  });

  // The PDF is built in the phone; this puts a copy into the admin's own Telegram chat.
  router.post("/send-pdf", express.raw({ type: ["application/pdf", "application/octet-stream"], limit: "30mb" }), async (req, res) => {
    try {
      const chatId = String(req.actor?.telegramId || "");
      if (!chatId) return res.json({ ok: false, error: "Open the app from Telegram (not a browser) to receive the PDF in your chat." });
      const buf = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      if (buf.length < 100 || buf.slice(0, 4).toString() !== "%PDF") return res.json({ ok: false, error: "The PDF was not received. Try again." });
      const name = String(req.query.name || "report").replace(/[^\w.\- ]+/g, "").trim().slice(0, 80) || "report";
      await tgApi.sendForm("sendDocument", () => {
        const body = new FormData();
        body.append("chat_id", chatId);
        body.append("caption", `📄 ${name}`);
        body.append("document", new Blob([buf], { type: "application/pdf" }), name.replace(/\.pdf$/i, "") + ".pdf");
        return body;
      });
      res.json({ ok: true, message: "✅ Sent to your Telegram chat with the bot. If you don't see it, open the AMBAR bot chat and press Start once." });
    } catch (e) { res.json({ ok: false, error: /chat not found|bot can't initiate|blocked/i.test(e.message) ? "Open the AMBAR bot chat once and press Start, then try again." : e.message }); }
  });

  // The Apps Script text, so it can be copied from the page.
  router.get("/script", (req, res) => {
    try { res.type("text/plain; charset=utf-8").send(fs.readFileSync(path.join(__dirname, "reports-sheet-script.gs"), "utf8")); }
    catch { res.status(404).type("text/plain").send("reports-sheet-script.gs was not found on the server."); }
  });
  app.use("/api/reports", router);

  // v150: the Workshop module reads the readymade (in-stock, not ORDER) products from here
  const readymade = () => ({ groups: stockGroups(db.products.filter(p => p.status === "stock" && !/CUS|ORD/i.test(String(p.orderType || "")))), photoBuf, caption: groupCaption });
  // v152: UNFINISHED readymade products (still in Workflow, not ORDER) — shown (not sent) on the Workshop page
  // v158: Workshop Workflow Products is a live view of ALL Reports products in Workflow (orders + readymade).
  // The Reports record is the source of truth; the Workshop job only adds the active production stage.
  const inProgress = () => db.products
    .filter(p => p.status === "workflow")
    .map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", handle: p.handle || "", priority: p.priority || "LOW", orderType: p.orderType || "READYMADE", orderRef: p.orderRef || "", workshopStage: p.workshopStage || "", jobId: p.jobId || "", started: p.added ? [p.added.d, p.added.t].filter(Boolean).join(" ") : "", photo: p.photo || "" }))
    .sort((a, b) => ({ HIGH: 0, MEDIUM: 1, LOW: 2 }[a.priority] ?? 2) - ({ HIGH: 0, MEDIUM: 1, LOW: 2 }[b.priority] ?? 2));
  function wsSetStage(id, stage, byName, jobId) {
    const p = findP(id); if (!p || p.status !== "workflow") return false;
    const allowed = ["workshop", "finishing"];
    if (!allowed.includes(stage)) return false;
    if (jobId) p.jobId = clip(jobId, 40);
    if (p.workshopStage === stage) { persist(); return true; }
    const req = wsReq(byName); p.workshopStage = stage; p.workshopStageAt = stamp(req);
    hist(p, stage === "workshop" ? "Workshop stage → In workshop" : "Workshop stage → In finishing", req);
    persist(); scheduleBackup(); return true;
  }
  // v153: used by the Workshop module (Telegram buttons "Finished workshop" → "Finished").
  // A product sent to the workshop is put into the Workflow (so Reports shows it); the final "Finished" button moves it to STOCK.
  const wsReq = name => ({ actor: { name: clip(name, 60) || "Workshop" } });
  async function wsAddProduct(f, byName) {
    const req = wsReq(byName);
    let photo = "";
    if (f.photoBuf && f.photoBuf.length > 200 && f.photoBuf.length <= 1.5 * 1024 * 1024) { try { photo = await savePhoto("data:image/jpeg;base64," + f.photoBuf.toString("base64")); } catch {} }
    const requestedCode = clip(f.code, 30);
    const p = { id: uid(), ptype: clip(f.ptype, 40), code: requestedCode && !codeTaken(requestedCode) ? requestedCode : (f.seqId ? nextSeqCode(f.ptype) : nextCode()), sno: "", model: up(f.model, 40), desc: clip(f.desc, 160), orderType: f.orderType === "ORDER" ? "ORDER" : "READYMADE", priority: priorityOf2(f.priority || "MEDIUM"),
      category: /^shoe shelf$/i.test(String(f.ptype || "").trim()) ? "SHOE SHELF" : /^gadgets?$/i.test(String(f.ptype || "").trim()) ? "GADGETS" : "OTHERS", handle: clip(f.handle, 60), capacity: clip(f.capacity, 40), material: clip(f.material, 60), salesName: clip(f.salesName, 80), location: "", deliveryDate: dateOk(f.deliveryDate) ? clip(f.deliveryDate, 10) : "", changes: "", note: clip(f.note, 300),
      photo, status: "workflow", added: stamp(req), history: [], orderRef: clip(f.orderRef, 60), jobId: clip(f.jobId, 40), custom: !!f.custom, color: clip(f.color, 40), wsSaved: !!f.wsSaved }; // v177: custom = a one-off custom product (Workshop → Readymade → Custom products)
    hist(p, "Added to Workflow (sent to the workshop)", req);
    bumpCounter(p.code); db.products.unshift(p); persist(); scheduleBackup();
    audit("Report: product added", `${p.code} ${lab(p)} (workshop)`, req.actor);
    return { id: p.id, code: p.code };
  }
  function wsFinish(id, byName) { // Workflow → In Stock (same as the Finished button of Reports)
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status !== "workflow") return { ok: true, already: true, code: p.code };
    const req = wsReq(byName);
    p.status = "stock"; p.finished = stamp(req); hist(p, "Finished (workshop button) → In Stock", req);
    persist(); scheduleBackup(); audit("Report: product finished", `${p.code} → In Stock (workshop)`, req.actor);
    return { ok: true, code: p.code };
  }
  // v315: edit a product's details and photo from the Products page (any stage; the Product ID never changes)
  async function wsEditProduct(id, b, byName) {
    const p = findP(id); if (!p) return { ok: false, error: "Product not found." };
    b = b || {};
    const ptype = clip(String(b.ptype || "").toLowerCase() === "other" ? (b.ptypeOther || b.ptype) : b.ptype, 40) || p.ptype || "";
    const model = up(b.model, 40), desc = clip(b.desc, 160);
    if (!model && !desc && !ptype) return { ok: false, error: "Write the model or the measurement." };
    let newPhoto = null; const oldPhoto = p.photo || "";
    if (b.photo) { try { newPhoto = await savePhoto(b.photo); } catch (e) { return { ok: false, error: e.message }; } }
    else if (b.removePhoto) newPhoto = "";
    const req = wsReq(byName), before = JSON.stringify([p.ptype, p.model, p.desc, p.material, p.color, p.handle, p.capacity, p.note]);
    Object.assign(p, { ptype, model, desc, material: clip(b.material, 60), color: clip(b.color, 40), handle: clip(b.handle, 60), capacity: clip(b.capacity, 40), note: clip(b.note, 300) });
    // v329: switch the product type READYMADE ⇄ ORDER from the Products page
    if (b.orderType !== undefined) {
      const was = orderTypeOf(p.orderType), now = orderTypeOf(b.orderType);
      if (now === "ORDER") p.orderRef = clip(b.orderRef !== undefined ? b.orderRef : p.orderRef, 60);
      if (was !== now) {
        p.orderType = now;
        if (now === "READYMADE") { const oldRef = p.orderRef; p.orderRef = ""; hist(p, "Type changed: ORDER → READYMADE" + (oldRef ? " (was order " + oldRef + ")" : ""), req); }
        else hist(p, "Type changed: READYMADE → ORDER" + (p.orderRef ? " · order " + p.orderRef : ""), req);
      }
    }
    if (/^shoe shelf$/i.test(ptype)) p.category = "SHOE SHELF"; else if (/^gadgets?$/i.test(ptype)) p.category = "GADGETS"; else if (p.category === "SHOE SHELF" || p.category === "GADGETS") p.category = "OTHERS";
    if (newPhoto !== null) { p.photo = newPhoto; hist(p, newPhoto ? "Photo changed" : "Photo removed", req); await dropPhoto(oldPhoto); }
    if (before !== JSON.stringify([p.ptype, p.model, p.desc, p.material, p.color, p.handle, p.capacity, p.note])) hist(p, "Edited", req);
    persist(); scheduleBackup(); audit("Report: product edited", `${p.code} ${lab(p)} (Products page)`, req.actor);
    return { ok: true, code: p.code };
  }
  function wsRemove(ids) { // roll back products made for a send that failed
    const set = new Set((ids || []).map(String)); const gone = db.products.filter(p => set.has(p.id) && p.status === "workflow");
    if (!gone.length) return; db.products = db.products.filter(p => !gone.includes(p)); forgetLedger(gone.map(g => g.id)); persist(); scheduleBackup();
    for (const g of gone) dropPhoto(g.photo).catch(() => {});
  }
  function wsSoldOut(id, byName, customer) { // Workshop stock-group button: In Stock → Sold Out
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status === "sold") return { ok: true, already: true, code: p.code };
    if (p.status !== "stock") return { ok: false, error: "Only an IN STOCK product can be marked Sold Out." };
    const req = wsReq(byName), n = nowEth(), seller = clip(byName, 80) || "Workshop";
    delete p.monthClosed; p.status = "sold"; p.sold = { d: n.d, t: n.t, salesName: seller, salesInfo: customer ? clip(customer, 120) : seller, note: customer ? "Sold to " + clip(customer, 120) + " (sent from Customer ID → Send to workshop)" : "Marked Sold Out from the Telegram stock group" };
    hist(p, customer ? "Sold Out → " + clip(customer, 120) : "Sold Out (Telegram stock button)", req); persist(); scheduleBackup();
    audit("Report: product sold", `${p.code} ${p.sold.d} ${p.sold.t}`, req.actor);
    return { ok: true, code: p.code };
  }
  // v328: a readymade product (even one that is not finished yet) is ASSIGNED to a customer's order → it becomes an ORDER product
  function wsAssignOrder(id, orderRef, byName, customer) {
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status === "sold") return { ok: false, error: "This product is already sold." };
    if (/CUS|ORD/i.test(String(p.orderType || "")) && p.orderRef) return { ok: false, error: "This product is already assigned to order " + p.orderRef + "." };
    const req = wsReq(byName);
    p.orderType = "ORDER"; p.orderRef = clip(orderRef, 60); if (customer) p.salesInfo = clip(customer, 120);
    hist(p, "Assigned to order " + p.orderRef + (customer ? " · " + clip(customer, 120) : "") + " (QR scan)", req);
    persist(); scheduleBackup(); audit("Report: product assigned to an order", `${p.code} → ${p.orderRef}`, req.actor);
    return { ok: true, code: p.code, status: p.status };
  }
  // v353: a CONFIRMED customer order is LINKED to a product that is in Workshop / Finishing / Stock. The product becomes an ORDER product (orderRef = the order)
  // and takes the order's info (only the fields the admin ticked). The old values are kept in p.linkBefore so ↩ Unlink can put them back.
  function wsLinkOrder(id, orderRef, patch, byName, customer) {
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status === "sold") return { ok: false, error: p.code + " is already sold." };
    if (p.status !== "workflow" && p.status !== "stock") return { ok: false, error: p.code + " is not in Workshop, Finishing or Stock." };
    const ref = clip(orderRef, 60); if (!ref) return { ok: false, error: "The order has no order ID." };
    if (/CUS|ORD/i.test(String(p.orderType || "")) && p.orderRef && p.orderRef !== ref) return { ok: false, error: p.code + " is already assigned to order " + p.orderRef + "." };
    const req = wsReq(byName), keys = ["desc", "material", "color", "handle", "note"], changed = [];
    if (!p.linkBefore || p.linkBefore.orderRef !== ref) p.linkBefore = { orderRef: ref, orderType: p.orderType || "READYMADE", prevRef: p.orderRef || "", salesInfo: p.salesInfo || "", desc: p.desc || "", material: p.material || "", color: p.color || "", handle: p.handle || "", note: p.note || "" };
    const lim = { desc: 160, material: 60, color: 40, handle: 60, note: 300 };
    for (const k of keys) { if (patch && patch[k] !== undefined && patch[k] !== null && clip(patch[k], lim[k]) !== "" && clip(patch[k], lim[k]) !== (p[k] || "")) { changed.push(k + ": " + (p[k] || "—") + " → " + clip(patch[k], lim[k])); p[k] = clip(patch[k], lim[k]); } }
    p.orderType = "ORDER"; p.orderRef = ref; if (customer) p.salesInfo = clip(customer, 120);
    hist(p, "Linked to order " + ref + (customer ? " · " + clip(customer, 120) : "") + (changed.length ? " · changed " + changed.join("; ") : " · info unchanged"), req);
    persist(); scheduleBackup(); audit("Report: product linked to an order", `${p.code} → ${ref}`, req.actor);
    return { ok: true, code: p.code, status: p.status, changed };
  }
  function wsUnlinkOrder(id, orderRef, byName) {
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    const ref = clip(orderRef, 60);
    if (p.orderRef !== ref) return { ok: false, error: p.code + " is not linked to order " + ref + "." };
    if (p.status === "sold") return { ok: false, error: p.code + " is already sold." };
    const req = wsReq(byName), b = p.linkBefore && p.linkBefore.orderRef === ref ? p.linkBefore : null;
    if (b) { p.desc = b.desc; p.material = b.material; p.color = b.color; p.handle = b.handle; p.note = b.note; p.salesInfo = b.salesInfo; p.orderType = orderTypeOf(b.orderType); p.orderRef = b.prevRef || ""; }
    else { p.orderType = "READYMADE"; p.orderRef = ""; }
    delete p.linkBefore;
    hist(p, "Unlinked from order " + ref + (b ? " · info put back" : ""), req);
    persist(); scheduleBackup(); audit("Report: product unlinked from an order", `${p.code} ✕ ${ref}`, req.actor);
    return { ok: true, code: p.code, restored: !!b };
  }
  function wsRestock(id, byName) { // Workshop stock-group button: Sold Out → In Stock
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status === "stock") return { ok: true, already: true, code: p.code };
    if (p.status !== "sold") return { ok: false, error: "Only a Sold Out product can be restocked." };
    const req = wsReq(byName), previous = p.sold ? { ...p.sold } : null;
    p.status = "stock"; delete p.sold;
    hist(p, "Restocked (Telegram stock button) → In Stock", req, { previousSale: previous ? previous.d + " " + previous.t : "" });
    persist(); scheduleBackup(); audit("Report: product restocked", `${p.code} returned to stock`, req.actor);
    return { ok: true, code: p.code };
  }
  // v236: ↩ one step BACK — Sold → Stock · Stock → Finishing · Finishing → Workshop
  function wsBack(id, byName) {
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    const req = wsReq(byName);
    if (p.status === "sold") { const r = wsRestock(id, byName); return r.ok ? { ...r, to: "stock" } : r; }
    if (p.status === "stock") { p.status = "workflow"; p.workshopStage = "finishing"; p.workshopStageAt = stamp(req); delete p.finished; hist(p, "Moved back: Stock → In finishing", req); persist(); scheduleBackup(); audit("Report: product moved back", `${p.code} Stock → Finishing`, req.actor); return { ok: true, code: p.code, to: "finishing" }; }
    if (p.status === "workflow" && p.workshopStage === "finishing") { p.workshopStage = "workshop"; p.workshopStageAt = stamp(req); hist(p, "Moved back: Finishing → In workshop", req); persist(); scheduleBackup(); audit("Report: product moved back", `${p.code} Finishing → Workshop`, req.actor); return { ok: true, code: p.code, to: "workshop" }; }
    return { ok: false, error: "A product in the workshop cannot go back any further." };
  }
  function wsMakeStandard(id, byName) { // Workshop → Custom → "Move to standard"
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (!p.custom) return { ok: true, already: true, code: p.code };
    const req = wsReq(byName);
    p.custom = false; p.wsSaved = true;
    hist(p, "Moved from Custom to Standard (Workshop)", req);
    persist(); scheduleBackup(); audit("Report: product moved to standard", `${p.code} custom → standard`, req.actor);
    return { ok: true, code: p.code };
  }
  // v187: one product list for the Products page and the Workshop page — Workshop (workflow) · Stock · Sold, each with ALL its info
  const wsProductsAll = () => db.products
    .filter(p => p.status === "workflow" || p.status === "stock" || p.status === "sold")
    .map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", handle: p.handle || "", category: p.category || "", capacity: p.capacity || "", material: p.material || "", location: p.location || "", note: p.note || "", priority: p.priority || "", custom: !!p.custom, color: p.color || "", wsSaved: !!p.wsSaved || !!p.custom || JSON.stringify(p.history || []).includes("sent to the workshop"), orderType: p.orderType || "READYMADE", orderRef: p.orderRef || "", salesName: p.salesName || "", deliveryDate: p.deliveryDate || "", photo: p.photo || "", status: p.status, stage: p.workshopStage || "", added: p.added ? [p.added.d, p.added.t].filter(Boolean).join(" ") : "", finished: p.finished ? [p.finished.d, p.finished.t].filter(Boolean).join(" ") : "", sold: p.sold ? { at: [p.sold.d, p.sold.t].filter(Boolean).join(" "), by: p.sold.salesName || "", info: p.sold.salesInfo || "" } : null }))
    .slice(0, 1500);
  // v187: advance a product one step: Workshop → Stock → Sold Out → (♻️ restock) Stock
  function wsAdvance(id, byName, customer) {
    const p = findP(id); if (!p) return { ok: false, error: "The product is not in Reports any more." };
    if (p.status === "workflow") return wsFinish(id, byName);
    if (p.status === "stock") return wsSoldOut(id, byName, customer);
    if (p.status === "sold") return wsRestock(id, byName);
    return { ok: false, error: "This product cannot be advanced." };
  }
  function wsMarkSent(id, byName) { // history line when a product is posted to the workshop group
    const p = findP(id); if (!p) return false;
    hist(p, "Sent to the workshop group", wsReq(byName)); persist(); return true;
  }
  // v174: Workshop runs the product / material write handlers (edit, correct, delete, arrange …). Same data, same Google Sheet backup (done() schedules it).
  async function wsOp(name, body, actor) {
    const fn = OPS[name]; if (!fn) return { ok: false, error: "Unknown action." };
    let out = { ok: false, error: "No answer." };
    await fn({ body: body || {}, actor: { name: clip(actor?.name, 60) || "Workshop", role: actor?.role, telegramId: actor?.telegramId } }, { json: o => { out = o; return o; } });
    return { ok: !!out.ok, error: out.error || "", message: out.message || "" };
  }
  // v161: the Workshop "Material" tab uses the SAME materials and log as Reports → Material
  // v165: material cuts requested from Workshop require main-admin approval.
  function wsCutRequests() {
    return db.materialCutRequests.filter(x => x.status === "pending").slice().reverse().map(x => ({ ...x }));
  }
  function wsRequestCut(body, actor) {
    const m = findM(body?.id);
    if (!m) return { ok: false, error: "Material not found." };
    const qty = num(body?.qty);
    if (Number.isNaN(qty) || qty <= 0) return { ok: false, error: "Write a quantity bigger than 0." };
    if (qty > m.qty) return { ok: false, error: `Only ${m.qty} left of ${matName(m)}. You cannot request ${qty}.` };
    const req = {
      id: uid(), materialId: m.id, material: m.name, mtype: m.type || "", unit: m.unit || "pcs",
      qty, before: m.qty, after: Math.round((m.qty - qty) * 1000) / 1000,
      note: clip(body?.note, 200), by: clip(actor?.name || "Admin", 60),
      telegramId: String(actor?.telegramId || ""), created: stamp({ actor }),
      status: "pending", decidedBy: "", decidedAt: "", decisionNote: ""
    };
    db.materialCutRequests.push(req);
    audit("Report: material cut requested", `${matName(m)} ${qty} ${m.unit || "pcs"} — pending main-admin approval`, actor);
    persist();
    return { ok: true, request: req, message: `✂️ Cut request submitted for ${matName(m)}: ${qty} ${m.unit || "pcs"}. Waiting for main admin approval.` };
  }
  function wsCutHistory(telegramId, limit) { // v351: decided cut requests (approved / rejected), newest first; telegramId "" = everybody
    return db.materialCutRequests.filter(x => x.status !== "pending" && (!telegramId || String(x.telegramId) === String(telegramId))).slice().reverse().slice(0, limit || 15).map(x => ({ ...x }));
  }
  function wsApproveCut(id, approve, actor, note) {
    const r = db.materialCutRequests.find(x => String(x.id) === String(id));
    if (!r) return { ok: false, error: "Cut request not found." };
    if (r.status !== "pending") return { ok: false, error: "This cut request was already decided." };
    const m = findM(r.materialId);
    if (!m) { r.status = "rejected"; r.decidedBy = clip(actor?.name || "Main admin", 60); r.decidedAt = stamp({ actor }); persist(); return { ok: false, error: "Material no longer exists." }; }
    r.decidedBy = clip(actor?.name || "Main admin", 60);
    r.decidedAt = stamp({ actor }); r.decisionNote = clip(note, 200) || "";
    if (!approve) {
      r.status = "rejected";
      audit("Report: material cut rejected", `${matName(m)} ${r.qty} ${m.unit || "pcs"}`, actor);
      persist();
      return { ok: true, request: r, message: `❌ Cut request rejected: ${matName(m)} ${r.qty} ${m.unit || "pcs"}.` };
    }
    if (r.qty > m.qty) { r.status = "rejected"; persist(); return { ok: false, error: `Stock changed. Only ${m.qty} ${m.unit || "pcs"} remains.` }; }
    const old = m.qty;
    m.qty = Math.round((m.qty - r.qty) * 1000) / 1000;
    r.before = old; r.after = m.qty; r.status = "approved";
    addLog({ body: {}, actor }, m, "cut", r.qty, m.qty, r.note || "Approved cut request");
    audit("Report: material cut approved", `${matName(m)} ${r.qty} → ${m.qty}`, actor);
    persist(); scheduleBackup(1500);
    return { ok: true, request: r, message: `✅ Cut approved: ${matName(m)} ${r.qty} ${m.unit || "pcs"}. Left: ${m.qty}.` };
  }
  // v175: Material ADD (new material or more stock) by a non-main admin goes to the "Pending Admin Confirmation" queue. Nothing reaches the confirmed stock
  // until the main admin approves it. The main admin's own adds are applied at once (nobody above him to confirm).
  const addReqView = x => ({ ...x });
  function wsAddRequests() { // pending, newest first
    return db.materialAddRequests.filter(x => x.status === "pending").slice().reverse().map(addReqView);
  }
  function wsAddHistory(telegramId, limit) { // recently decided requests (approved / rejected), newest first; telegramId "" = everybody
    return db.materialAddRequests.filter(x => x.status !== "pending" && (!telegramId || String(x.telegramId) === String(telegramId))).slice().reverse().slice(0, limit || 15).map(addReqView);
  }
  function wsRequestAdd(kind, body, actor) {
    const b = body || {}, by = clip(actor?.name || "Admin", 60), tid = String(actor?.telegramId || "");
    let r;
    if (kind === "new") {
      const name = clip(b.name, 100), type = clip(b.type, 30), unit = clip(b.unit, 20) || "pcs", group = up(b.group, 30) || (groupsOrdered()[1] || groupsOrdered()[0] || MAT_G2);
      if (!name) return { ok: false, error: "Write the material name." };
      if (db.materials.some(m => matKey(m.name, m.type) === matKey(name, type))) return { ok: false, error: `“${name} ${type}” already exists. Use ➕ Add on it.` };
      if (db.materialAddRequests.some(x => x.status === "pending" && x.kind === "new" && matKey(x.material, x.mtype) === matKey(name, type))) return { ok: false, error: `“${name} ${type}” is already waiting for confirmation.` };
      const qty = (b.qty === "" || b.qty == null) ? 0 : num(b.qty), min = (b.min === "" || b.min == null) ? 0 : num(b.min);
      if (Number.isNaN(qty) || qty < 0) return { ok: false, error: "The quantity must be a number (0 or more)." };
      if (Number.isNaN(min) || min < 0) return { ok: false, error: "The low-stock alert must be a number." };
      r = { kind: "new", materialId: "", material: name, mtype: type, unit, group, qty, min, before: 0, after: qty };
    } else {
      const m = findM(b.id);
      if (!m) return { ok: false, error: "Material not found." };
      const qty = num(b.qty);
      if (Number.isNaN(qty) || qty <= 0) return { ok: false, error: "Write a quantity bigger than 0." };
      r = { kind: "add", materialId: m.id, material: m.name, mtype: m.type || "", unit: m.unit || "pcs", group: m.group || "MATERIAL", qty, min: 0, before: m.qty, after: Math.round((m.qty + qty) * 1000) / 1000 };
    }
    const req = { id: uid(), ...r, note: clip(b.note, 200), by, telegramId: tid, created: stamp({ actor }), status: "pending", decidedBy: "", decidedAt: "", decisionNote: "" };
    db.materialAddRequests.push(req);
    audit("Report: material add requested", `${req.material}${req.mtype ? " " + req.mtype : ""} +${req.qty} ${req.unit} — pending main-admin confirmation`, actor);
    persist();
    return { ok: true, request: req, message: `⏳ ${req.material}${req.mtype ? " " + req.mtype : ""}: ${req.qty} ${req.unit} sent for confirmation. It is NOT in the stock until the main admin approves it.` };
  }
  function wsApproveAdd(id, approve, actor, note) {
    const r = db.materialAddRequests.find(x => String(x.id) === String(id));
    if (!r) return { ok: false, error: "Request not found." };
    if (r.status !== "pending") return { ok: false, error: "This request was already decided." };
    const label = r.material + (r.mtype ? " " + r.mtype : "");
    r.decidedBy = clip(actor?.name || "Main admin", 60); r.decidedAt = stamp({ actor }); r.decisionNote = clip(note, 200) || "";
    if (!approve) {
      r.status = "rejected";
      audit("Report: material add rejected", `${label} +${r.qty} ${r.unit}`, actor);
      persist();
      return { ok: true, request: r, message: `❌ Material request rejected: ${label} ${r.qty} ${r.unit}. Stock unchanged.` };
    }
    // apply with the same handlers as an immediate add; the movement is logged under the requester's name, with the approver in the note
    const noteTxt = clip((r.note ? r.note + " · " : "") + "Approved by " + r.decidedBy, 200);
    let out = { ok: false, error: "No answer." };
    const fake = { body: r.kind === "new" ? { name: r.material, type: r.mtype, unit: r.unit, group: r.group, qty: r.qty, min: r.min, note: noteTxt } : { id: r.materialId, type: "add", qty: r.qty, note: noteTxt }, actor: { name: r.by, telegramId: r.telegramId } };
    (r.kind === "new" ? H.add : H.move)(fake, { json: o => { out = o; } });
    if (!out.ok) { // e.g. the same material was created meanwhile, or it was deleted: the request cannot be applied
      r.status = "rejected"; r.decisionNote = clip("Could not be applied: " + (out.error || "unknown"), 200); persist();
      return { ok: false, error: "Could not add it: " + (out.error || "unknown error") + " The request was closed." };
    }
    r.status = "approved";
    const m = r.kind === "new" ? db.materials.find(x => matKey(x.name, x.type) === matKey(r.material, r.mtype)) : findM(r.materialId);
    if (m) { r.materialId = m.id; r.after = m.qty; }
    audit("Report: material add approved", `${label} +${r.qty} ${r.unit}`, actor);
    persist(); scheduleBackup(1500);
    return { ok: true, request: r, message: `✅ Approved: ${label} +${r.qty} ${r.unit} added to Material Stock.` };
  }
  // v171: Material dispatch → the cut is applied to the stock at the SAME moment it is posted to the group (no approval step for the main admin).
  function wsCutNow(body, actor, note) {
    const m = findM(body?.id);
    if (!m) return { ok: false, error: "Material not found." };
    const qty = num(body?.qty);
    if (Number.isNaN(qty) || qty <= 0) return { ok: false, error: "Write a quantity bigger than 0." };
    if (qty > m.qty) return { ok: false, error: `Only ${m.qty} ${m.unit || "pcs"} left of ${matName(m)}. You cannot cut ${qty}.` };
    const before = m.qty;
    m.qty = Math.round((before - qty) * 1000) / 1000;
    addLog({ body: {}, actor }, m, "cut", qty, m.qty, clip(note, 200) || "Cut from Material dispatch");
    audit("Report: material cut (dispatch)", `${matName(m)} ${qty} → ${m.qty}`, actor);
    persist(); scheduleBackup(1500);
    return { ok: true, id: m.id, material: matName(m), unit: m.unit || "pcs", qty, before, after: m.qty };
  }
  function wsRevertCut(id, qty, actor) { // the Telegram post failed → put the stock back so the app and the group never disagree
    const m = findM(id); if (!m) return false;
    m.qty = Math.round((m.qty + Number(qty)) * 1000) / 1000;
    addLog({ body: {}, actor }, m, "add", Number(qty), m.qty, "Cut reverted — the Telegram post failed");
    audit("Report: material cut reverted", `${matName(m)} +${qty} → ${m.qty}`, actor);
    persist(); scheduleBackup(1500);
    return true;
  }
  // v171: readymade products a customer can buy (In Stock, or already marked Sold Out) — used by Driver dispatch
  const wsStockProducts = () => db.products
    .filter(p => (p.status === "stock" || p.status === "sold") && !/CUS|ORD/i.test(String(p.orderType || "")))
    .map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", photo: p.photo || "", status: p.status }))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "stock" ? -1 : 1))
    .slice(0, 400);
  // v176: every readymade / order product that is In Stock (or Sold Out) with ALL its info — used by Home → Stock view and the Workshop page
  const wsStockView = () => db.products
    .filter(p => p.status === "stock" || p.status === "sold")
    .map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", handle: p.handle || "", category: p.category || "", capacity: p.capacity || "", material: p.material || "", location: p.location || "", note: p.note || "", priority: p.priority || "", custom: !!p.custom, color: p.color || "", wsSaved: !!p.wsSaved || !!p.custom || JSON.stringify(p.history || []).includes("sent to the workshop"), orderType: p.orderType || "READYMADE", orderRef: p.orderRef || "", salesName: p.salesName || "", deliveryDate: p.deliveryDate || "", photo: p.photo || "", status: p.status, added: p.added ? [p.added.d, p.added.t].filter(Boolean).join(" ") : "", finished: p.finished ? [p.finished.d, p.finished.t].filter(Boolean).join(" ") : "" }))
    .sort((a, b) => ((/shoe\s*shelf/i.test(a.ptype) || a.category === "SHOE SHELF") ? 0 : 1) - ((/shoe\s*shelf/i.test(b.ptype) || b.category === "SHOE SHELF") ? 0 : 1))
    .slice(0, 1000);
  const wsMaterials = () => ({ materials: orderedMaterials().map(m => ({ id: m.id, name: m.name, type: m.type || "", unit: m.unit || "", group: m.group || "MATERIAL", qty: m.qty, min: m.min || 0 })), groups: groupsOrdered() });
  function wsMaterial(kind, body, byName) {
    let out = { ok: false, error: "Unknown material action." };
    const fn = H[kind]; if (!fn) return out;
    fn({ body: body || {}, actor: { name: clip(byName, 60) || "Workshop" } }, { json: o => { out = o; } });
    return { ok: !!out.ok, error: out.error || "", message: out.message || "" };
  }
  // v174: every Reports product, read-only, for the Workshop "Records" tab (where products are edited / deleted)
  const wsRecords = () => db.products.slice(0, 800).map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", handle: p.handle || "", priority: p.priority || "LOW", orderType: p.orderType || "READYMADE", orderRef: p.orderRef || "", status: p.status, salesName: p.salesName || "", note: p.note || "", sno: p.sno || "", category: p.category || "", capacity: p.capacity || "", location: p.location || "", deliveryDate: p.deliveryDate || "", changes: p.changes || "", photo: p.photo || "", stage: p.workshopStage || "", jobId: p.jobId || "", started: p.added ? [p.added.d, p.added.t].filter(Boolean).join(" ") : "" }));
  const wsStatus = id => { const p = findP(id); return p ? { code: p.code, status: p.status } : null; };
  // v173: data for the monthly PDF report (read only). The Workshop module filters it by month.
  const wsReportData = () => ({
    products: db.products.map(p => ({ id: p.id, monthClosed: p.monthClosed || "", code: p.code || "", model: p.model || "", desc: p.desc || "", ptype: p.ptype || "", handle: p.handle || "", orderType: p.orderType || "", orderRef: p.orderRef || "", priority: p.priority || "", status: p.status, workshopStage: p.workshopStage || "", salesName: p.salesName || "", location: p.location || "", deliveryDate: p.deliveryDate || "", photo: p.photo || "", added: p.added || null, finished: p.finished || null, sold: p.sold || null })),
    materials: orderedMaterials().map(m => ({ id: m.id, name: m.name, type: m.type || "", unit: m.unit || "", group: m.group || "MATERIAL", qty: m.qty, min: m.min || 0 })),
    log: db.log.map(l => ({ d: l.d || "", t: l.t || "", material: l.material || "", mtype: l.mtype || "", unit: l.unit || "", type: l.type || "", qty: l.qty, balance: l.balance, note: l.note || "", by: l.by || "" }))
  });
  // v173 START FROM 0 (Workshop settings): keeps standard products (workshop), Workflow products, In-stock products and ALL materials with their stock.
  // Removes only the finished movements: Sold products, the material movement log and decided cut requests. Never throws; returns what was removed.
  async function wsResetKeep(byName, upto, opts) { // upto = Ethiopian month "2019/03": only movements up to that month are removed (used after the automatic monthly report)
    const old = d => !upto || String(d || "").slice(0, 7) <= upto;
    const sold = db.products.filter(p => p.status === "sold" && old(p.sold && p.sold.d)), logOld = db.log.filter(l => old(l.d)), cutOld = db.materialCutRequests.filter(x => x.status !== "pending" && old((x.decidedAt && x.decidedAt.d) || (x.created && x.created.d) || ""));
    const soldSet = new Set(sold), logSet = new Set(logOld), cutSet = new Set(cutOld);
    const keepSold = !!(opts && opts.keepSold), fresh = sold.filter(p => !p.monthClosed); // v366: Month end KEEPS the sold products (they stay under their month button); they are only marked as reported
    if (keepSold) { const mk = String(nowEth().d || "").slice(0, 7); fresh.forEach(p => { p.monthClosed = mk; }); } else db.products = db.products.filter(p => !soldSet.has(p));
    db.wfLedger = null; // v322: new month → the Workflow ledger starts again
    db.log = db.log.filter(l => !logSet.has(l));
    db.materialCutRequests = db.materialCutRequests.filter(x => !cutSet.has(x));
    db.materialAddRequests = db.materialAddRequests.filter(x => x.status === "pending" || !old((x.decidedAt && x.decidedAt.d) || (x.created && x.created.d) || ""));
    persist(); scheduleBackup(1500);
    if (!keepSold) sold.forEach(p => dropPhoto(p.photo).catch(() => {}));
    audit("Report: START FROM 0 (workshop settings)", `${keepSold ? fresh.length + " sold kept (marked as reported)" : sold.length + " sold cleared"}, ${logOld.length} material movement(s), ${cutOld.length} cut request(s) cleared`, { name: clip(byName, 60) || "Main admin" });
    return { sold: keepSold ? fresh.length : sold.length, kept: keepSold, log: logOld.length, cuts: cutOld.length };
  }
  // The same Google-Sheet safety step as the Reports "Start from ZERO": save, then keep the old month tabs as "Archive …" tabs. Throws if the sheet is connected but fails.
  async function wsArchiveSheet() {
    if (!cfg.scriptUrl) return { archived: 0, connected: false };
    clearTimeout(timer);
    const b = await backupNow();
    if (!b.ok && !b.queued) throw new Error("The Google Sheet backup failed: " + b.error);
    const a = await callScript({ action: "archive", data: { now: nowEth() } });
    return { archived: a.archived || 0, connected: true };
  }
  // v192 MONTH END · START FROM ZERO (monthly): the balances move to the next month, only the finished month's records are cleared.
  // KEPT: Standard products, Workflow products, In-stock products, ALL materials with their quantity, Product-ID counters.
  // CLEARED: Sold products, the material movement log, decided cut / add requests. Every material then gets an \"Opening balance\" line (its quantity) as the first movement of the new month.
  const monthPreview = () => ({ workflow: db.products.filter(p => p.status === "workflow").length, stock: db.products.filter(p => p.status === "stock").length, sold: db.products.filter(p => p.status === "sold" && !p.monthClosed).length, materials: db.materials.length, movements: db.log.length });
  async function monthClose(byName) {
    const by = clip(byName, 60) || "Main admin", before = monthPreview(), r = await wsResetKeep(by, undefined, { keepSold: true });
    for (const m of db.materials) addLog({ actor: { name: by } }, m, "new", m.qty, m.qty, "Opening balance — carried over from the previous month");
    await persist(); try { scheduleBackup(1500); } catch {}
    audit("Reports: MONTH END · START FROM ZERO", `${r.sold} sold product(s) KEPT under their month button, ${r.log} movement(s), ${r.cuts} cut request(s) cleared; ${before.stock} in stock, ${before.workflow} in progress and ${before.materials} material balance(s) carried to the new month`, { name: by });
    return { ...r, carried: { stock: before.stock, workflow: before.workflow, materials: before.materials } };
  }
  // v191 START FROM ZERO / backup (Reports data): products (workshop · stock · sold), materials, movement log, cut/add requests and the Product-ID counters.
  // The Telegram report settings, the Google-Sheet link and the product photo files are kept (so a restore brings everything back).
  const ZERO_KEYS = ["products", "materials", "log", "matGroups", "materialCutRequests", "materialAddRequests", "idCounters"];
  const zeroSnapshot = () => JSON.parse(JSON.stringify(Object.fromEntries(ZERO_KEYS.map(k => [k, db[k]]))));
  async function zeroWipe() {
    const n = { products: db.products.length, materials: db.materials.length, movements: db.log.length };
    db.wfLedger = null; db.products = []; db.materials = []; db.log = []; db.matGroups = [MAT_G1, MAT_G2]; db.materialCutRequests = []; db.materialAddRequests = []; db.idCounters = {};
    await persist(); try { scheduleBackup(1500); } catch {}
    audit("Reports: START FROM ZERO", `${n.products} product(s), ${n.materials} material(s), ${n.movements} movement(s) cleared (backup made first)`, { name: "Main admin" });
    return n;
  }
  async function zeroRestore(snap) {
    if (!snap || typeof snap !== "object") return false;
    for (const k of ZERO_KEYS) if (snap[k] !== undefined) db[k] = snap[k];
    await persist(); try { scheduleBackup(1500); } catch {}
    return true;
  }
  return { setCatalogSource(fn) { catalogSource = typeof fn === "function" ? fn : null; }, setDeliverySource(fn) { deliverySource = typeof fn === "function" ? fn : null; }, prefixOfType: prefixOf, monthPreview, monthClose, zeroSnapshot, zeroWipe, zeroRestore, wsReportData, wsResetKeep, wsArchiveSheet, wsPhotoBuf: id => photoBuf(id), load, readymade, inProgress, peekSeqCodes, wsCutRequests, wsCutHistory, wsRequestCut, wsApproveCut, wsAddRequests, wsAddHistory, wsRequestAdd, wsApproveAdd, codeTaken: c => codeTaken(c), setReservedCodes(fn) { reservedFn = typeof fn === "function" ? fn : null; }, wsOp, wsRecords, wsStockView, setWorkshopSource(fn) { workshopSource = typeof fn === "function" ? fn : null; }, wsPendingCuts: () => db.materialCutRequests.filter(x => x.status === "pending").length, wsAddProduct, wsMaterials, wsMaterial, wsCutNow, wsRevertCut, wsStockProducts, wsSetStage, wsFinish, wsEditProduct, wsSoldOut, wsAssignOrder, wsLinkOrder, wsUnlinkOrder, wsRestock, wsMakeStandard, wsSavePhoto: async buf => (buf && buf.length > 200 && buf.length <= 1.5 * 1024 * 1024 ? await savePhoto("data:image/jpeg;base64," + buf.toString("base64")) : ""), wsDropPhoto: id => dropPhoto(id), wsProductsAll, wsAdvance, wsBack, wsMarkSent, wsRemove, wsStatus, setWorkshopDeleteProducts(fn) { workshopDeleteProducts = typeof fn === "function" ? fn : null; } };
}
module.exports = { register };
