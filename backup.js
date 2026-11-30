"use strict";
// v208 · KEEP THE SAVED WORKSHOP PRODUCTS (Standard + Custom models) ON EVERY DEPLOY
// Render wipes the app's folders on a deploy (unless a Persistent Disk or Supabase is used).
// Only the saved Standard / Custom products and their photos are protected here — as ONE quiet file
// in the main admin's PRIVATE chat with the bot (no text, never a group), updated in place and put back at the next start.
const fs = require("fs"), path = require("path"), zlib = require("zlib"), crypto = require("crypto");

const DIR = () => process.env.BUSINESS_STORE_DIR || path.join(__dirname, "data");
const TOKEN = () => (process.env.BOT_TOKEN || "").trim().replace(/^["']|["']$/g, "").trim();
const BASE = () => String(process.env.TELEGRAM_API_BASE || "https://api.telegram.org").replace(/\/$/, "");
const NAME = "ambar-workshop-products.json.gz", OLD = "ambar-backup";
const MAX = 19 * 1024 * 1024; // a bot can download files up to 20 MB
const log = (...a) => console.log("[backup]", ...a);

// ONLY a private chat (a person's id is positive) — never a group, so nothing ever appears in a group
function chatId(extra) {
  const pool = [...(extra || []), process.env.OWNER_TELEGRAM_IDS, process.env.MAIN_ADMIN_TELEGRAM_ID, process.env.ADMIN_TELEGRAM_ID, process.env.ADMIN_TELEGRAM_IDS, process.env.ADMIN_CHAT_ID];
  for (const v of pool) for (const x of String(v || "").split(/[,\s]+/)) if (/^\d{5,}$/.test(x)) return x;
  return "";
}
async function tg(method, body, isForm) {
  const r = await fetch(`${BASE()}/bot${TOKEN()}/${method}`, isForm ? { method: "POST", body } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  try { return await r.json(); } catch { return { ok: false, description: "bad answer " + r.status }; }
}
const wsFile = () => path.join(DIR(), "workshop2-data.json");
const photoFile = id => path.join(DIR(), "report-photos", String(id).replace(/[^\w-]/g, "") + ".jpg");
const readCatalog = () => { try { const d = JSON.parse(fs.readFileSync(wsFile(), "utf8")); return Array.isArray(d.catalog) ? d.catalog : []; } catch { return []; } };

function pack() {
  const catalog = readCatalog();
  const ids = [...new Set(catalog.flatMap(c => [...(Array.isArray(c.photos) ? c.photos : []), c.photo]).filter(Boolean).map(String))];
  const photos = {}; let size = 0;
  for (const id of ids) { try { const b = fs.readFileSync(photoFile(id)); if (size + b.length > MAX * 0.7) continue; size += b.length; photos[id] = b.toString("base64"); } catch {} }
  const hash = crypto.createHash("sha1").update(JSON.stringify({ catalog, photos })).digest("hex");
  return { count: catalog.length, hash, gz: zlib.gzipSync(Buffer.from(JSON.stringify({ v: 2, at: new Date().toISOString(), catalog, photos }))) };
}

let state = { msgId: 0, hash: "" };
async function findBackupMsg(chat) {
  const c = await tg("getChat", { chat_id: chat });
  const pm = c && c.ok && c.result && c.result.pinned_message;
  return pm && pm.document ? pm : null;
}
async function sendBackup(chat, force) {
  if (!TOKEN() || !chat) return { ok: false, why: "no bot token / private chat" };
  const b = pack();
  if (!b.count) return { ok: false, why: "no saved products — the old backup is kept" };
  if (!force && b.hash === state.hash) return { ok: true, same: true };
  const mk = () => { const f = new FormData(); f.append("chat_id", chat); return f; };
  const pm = await findBackupMsg(chat);
  if (pm && String(pm.document.file_name || "").startsWith(OLD)) { // clean up the larger v206 backup file
    await tg("unpinChatMessage", { chat_id: chat, message_id: pm.message_id }); await tg("deleteMessage", { chat_id: chat, message_id: pm.message_id });
  } else if (pm && String(pm.document.file_name || "").startsWith("ambar-workshop") && !state.msgId) state.msgId = pm.message_id;
  if (state.msgId) {
    const f = mk(); f.append("message_id", String(state.msgId));
    f.append("media", JSON.stringify({ type: "document", media: "attach://file" }));
    f.append("file", new Blob([b.gz]), NAME);
    const r = await tg("editMessageMedia", f, true);
    if (r && r.ok) { state.hash = b.hash; return { ok: true, edited: true }; }
  }
  const f = mk(); f.append("disable_notification", "true"); f.append("document", new Blob([b.gz]), NAME);
  const r = await tg("sendDocument", f, true);
  if (!r || !r.ok) { log("send failed:", r && r.description); return { ok: false, why: r && r.description }; }
  const old = state.msgId; state.msgId = r.result.message_id; state.hash = b.hash;
  await tg("pinChatMessage", { chat_id: chat, message_id: state.msgId, disable_notification: true });
  if (old) await tg("unpinChatMessage", { chat_id: chat, message_id: old });
  return { ok: true, sent: true };
}
// before the app starts: if the saved products are gone (fresh deploy), put them back
async function restoreIfEmpty() {
  try {
    if (!TOKEN()) return;
    if (process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY) return; // Supabase keeps the data itself
    if (readCatalog().length) return;
    const chat = chatId(); if (!chat) return;
    const pm = await findBackupMsg(chat);
    if (!pm || !String(pm.document.file_name || "").startsWith("ambar-workshop")) { log("no saved-products backup found — starting fresh"); return; }
    const gf = await tg("getFile", { file_id: pm.document.file_id });
    if (!gf.ok) { log("could not get the backup:", gf.description); return; }
    const res = await fetch(`${BASE()}/file/bot${TOKEN()}/${gf.result.file_path}`);
    const data = JSON.parse(zlib.gunzipSync(Buffer.from(await res.arrayBuffer())).toString("utf8"));
    if (!Array.isArray(data.catalog) || !data.catalog.length) return;
    fs.mkdirSync(path.join(DIR(), "report-photos"), { recursive: true });
    for (const [id, b64] of Object.entries(data.photos || {})) { try { fs.writeFileSync(photoFile(id), Buffer.from(b64, "base64")); } catch {} }
    let d = {}; try { d = JSON.parse(fs.readFileSync(wsFile(), "utf8")); } catch {}
    d.catalog = data.catalog; fs.writeFileSync(wsFile(), JSON.stringify(d));
    log(`restored ${data.catalog.length} saved product(s) (${data.at || "?"})`);
  } catch (e) { log("restore skipped:", e.message); }
}
function start(extraIds) {
  if (!TOKEN()) return;
  let busy = false;
  const run = async force => { if (busy) return; busy = true; try { const chat = chatId(typeof extraIds === "function" ? extraIds() : extraIds); await sendBackup(chat, force); } catch (e) { log("failed:", e.message); } finally { busy = false; } };
  setTimeout(() => run(false), 25000);
  setInterval(() => run(false), 3 * 60 * 1000).unref();
  let closing = false;
  const bye = () => { if (closing) return; closing = true; setTimeout(async () => { try { await Promise.race([run(false), new Promise(r => setTimeout(r, 18000))]); } finally { process.exit(0); } }, 1200); };
  process.on("SIGTERM", bye); process.on("SIGINT", bye);
}
module.exports = { restoreIfEmpty, start, sendBackup, chatId };
