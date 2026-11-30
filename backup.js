"use strict";
// v206 · KEEP THE DATA ON EVERY DEPLOY
// Render wipes the app's folders when a new version is deployed (unless a Persistent Disk or Supabase is used).
// This module keeps ONE backup file inside the main admin's Telegram chat with the bot (a pinned document that is
// edited in place) and puts it back automatically on the next start, before the app reads its data.
// Covers everything in the data folder: Workshop, Products, Material, Reports, Customers, groups, photos …
const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");

const DIR = () => process.env.BUSINESS_STORE_DIR || path.join(__dirname, "data");
const TOKEN = () => (process.env.BOT_TOKEN || "").trim().replace(/^["']|["']$/g, "").trim();
const BASE = () => String(process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/$/, "");
const NAME = "ambar-backup.json.gz";
const MAX = 19 * 1024 * 1024; // Telegram lets a bot download files up to 20 MB
const SKIP = new Set(["backup-state.json"]);
const log = (...a) => console.log("[backup]", ...a);

function chatId(extra) {
  const pool = [process.env.ADMIN_CHAT_ID, ...(extra || []), process.env.OWNER_TELEGRAM_IDS, process.env.MAIN_ADMIN_TELEGRAM_ID, process.env.ADMIN_TELEGRAM_ID, process.env.ADMIN_TELEGRAM_IDS];
  for (const v of pool) for (const x of String(v || "").split(/[,\s]+/)) if (/^-?\d{5,}$/.test(x)) return x;
  return "";
}
async function tg(method, body, isForm) {
  const r = await fetch(`${BASE()}/bot${TOKEN()}/${method}`, isForm ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  try { return await r.json(); } catch { return { ok: false, description: "bad answer " + r.status }; }
}
function walk(dir, rel = "") {
  let out = [];
  let ents = []; try { ents = fs.readdirSync(path.join(dir, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of ents) {
    const r = rel ? rel + "/" + e.name : e.name;
    if (e.isDirectory()) out = out.concat(walk(dir, r));
    else if (e.isFile() && !SKIP.has(e.name) && !/\.(tmp|lock)$/i.test(e.name)) { try { const st = fs.statSync(path.join(dir, r)); out.push({ p: r, m: st.mtimeMs, size: st.size }); } catch {} }
  }
  return out;
}
function pack() {
  const dir = DIR(); let files = walk(dir);
  const isPhoto = f => /\.(jpe?g|png|webp)$/i.test(f.p);
  const build = list => { const items = list.map(f => ({ p: f.p, d: fs.readFileSync(path.join(dir, f.p)).toString("base64") })); const hash = crypto.createHash("sha1").update(JSON.stringify(items)).digest("hex"); return { hash, gz: zlib.gzipSync(Buffer.from(JSON.stringify({ v: 1, at: new Date().toISOString(), files: items }))) }; };
  let r = build(files);
  if (r.gz.length > MAX) { // too big: keep all data files and the newest photos
    const data = files.filter(f => !isPhoto(f)), photos = files.filter(isPhoto).sort((a, b) => b.m - a.m);
    while (photos.length && r.gz.length > MAX) { photos.splice(Math.ceil(photos.length * 0.2)); r = build([...data, ...photos]); }
    log("the backup was too big — the oldest photos were left out");
  }
  return { ...r, count: files.length };
}

let state = { msgId: 0, hash: "" };
async function findBackupMsg(chat) {
  const c = await tg("getChat", { chat_id: chat });
  const pm = c && c.ok && c.result && c.result.pinned_message;
  if (pm && pm.document && String(pm.document.file_name || "").startsWith("ambar-backup")) return pm;
  return null;
}
async function sendBackup(chat, force) {
  if (!TOKEN() || !chat) return { ok: false, why: "no bot token / chat" };
  const b = pack();
  if (!b.count) return { ok: false, why: "nothing to save" };
  if (!force && b.hash === state.hash) return { ok: true, same: true };
  const caption = "🗄 AMBAR data backup · " + new Date().toISOString().replace("T", " ").slice(0, 16) + " UTC\nKept automatically — do not delete. It brings your data back after every deploy.";
  const mk = () => { const f = new FormData(); f.append("chat_id", chat); return f; };
  if (!state.msgId) { const pm = await findBackupMsg(chat); if (pm) state.msgId = pm.message_id; }
  if (state.msgId) {
    const f = mk(); f.append("message_id", String(state.msgId));
    f.append("media", JSON.stringify({ type: "document", media: "attach://file", caption }));
    f.append("file", new Blob([b.gz]), NAME);
    const r = await tg("editMessageMedia", f, true);
    if (r && r.ok) { state.hash = b.hash; return { ok: true, edited: true }; }
  }
  const f = mk(); f.append("caption", caption); f.append("disable_notification", "true"); f.append("document", new Blob([b.gz]), NAME);
  const r = await tg("sendDocument", f, true);
  if (!r || !r.ok) { log("send failed:", r && r.description); return { ok: false, why: r && r.description }; }
  const old = state.msgId; state.msgId = r.result.message_id; state.hash = b.hash;
  await tg("pinChatMessage", { chat_id: chat, message_id: state.msgId, disable_notification: true });
  if (old) await tg("unpinChatMessage", { chat_id: chat, message_id: old });
  return { ok: true, sent: true };
}
// before the app starts: if the data folder is empty (fresh deploy), bring the last backup back
async function restoreIfEmpty() {
  try {
    if (!TOKEN()) return;
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return; // Supabase keeps the data itself
    const dir = DIR();
    const has = ["workshop2-data.json", "reports-data.json", "customers.json", "material-data.json"].some(f => fs.existsSync(path.join(dir, f)));
    if (has) return;
    const chat = chatId(); if (!chat) return;
    const pm = await findBackupMsg(chat);
    if (!pm) { log("no backup found in Telegram — starting fresh"); return; }
    const gf = await tg("getFile", { file_id: pm.document.file_id });
    if (!gf.ok) { log("could not get the backup:", gf.description); return; }
    const res = await fetch(`${BASE()}/file/bot${TOKEN()}/${gf.result.file_path}`);
    const data = JSON.parse(zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8"));
    let n = 0; fs.mkdirSync(dir, { recursive: true });
    for (const f of data.files || []) {
      const target = path.resolve(dir, f.p); if (!target.startsWith(path.resolve(dir) + path.sep)) continue;
      fs.mkdirSync(path.dirname(target), { recursive: true }); fs.writeFileSync(target, Buffer.from(f.d, "base64")); n++;
    }
    log(`restored ${n} file(s) from the Telegram backup (${data.at || "?"})`);
  } catch (e) { log("restore skipped:", e.message); }
}
function start(extraIds) {
  if (!TOKEN()) return;
  let busy = false;
  const run = async force => { if (busy) return; busy = true; try { const chat = chatId(typeof extraIds === "function" ? extraIds() : extraIds); const r = await sendBackup(chat, force); if (r && r.ok && !r.same) log("saved", r.edited ? "(updated)" : "(new)"); } catch (e) { log("failed:", e.message); } finally { busy = false; } };
  setTimeout(() => run(false), 25000);
  setInterval(() => run(false), 5 * 60 * 1000).unref();
  let closing = false;
  const bye = sig => { if (closing) return; closing = true; log(sig + " — last backup before the new version starts"); setTimeout(async () => { try { await Promise.race([run(false), new Promise(r => setTimeout(r, 18000))]); } finally { process.exit(0); } }, 1200); };
  process.on("SIGTERM", () => bye("SIGTERM")); process.on("SIGINT", () => bye("SIGINT"));
  module.exports.runNow = () => run(true);
}
module.exports = { restoreIfEmpty, start, sendBackup, chatId };
