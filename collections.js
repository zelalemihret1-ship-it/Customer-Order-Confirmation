// ── PHOTO COLLECTIONS v256 — Home → 🖼 Photo Collections (module + page: /collections.html) — MAIN ADMIN ONLY ──────────────────────────────────
// WHAT IT DOES
//   • The main admin adds SEVERAL photos at once. Every photo belongs to a PRODUCT TYPE:  Shoe Shelf with Shoe Shelf, Dining Table with Dining Table …
//     So each product type is its own collection (a photo can carry a short note, e.g. the model and size).
//   • The admin SELECTS (one, several, a whole product type, or photos from different types) and picks the Telegram CUSTOMERS to send them to (also several).
//   • Photos go to every chosen customer as an ALBUM (10 per album, in order), with an optional message.
// SENDING: always from the admin's OWN connected Telegram account (user session) — NEVER by the bot.
// ACCESS : v263 — EVERY admin can open and look at the collections (and select / send photos). Adding, editing (rename, cover, move) and deleting photos = main admins only (original + assigned main admins); the server answers 403 to everyone else.
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const PTYPES = ["Shoe Shelf", "Console Table", "Chest Drawer", "Center Table", "TV Stand", "Dining Table", "Coffee Table", "Wardrobe", "Bed", "Sofa", "Cabinet", "Mirror", "Other"];
const MAX_PHOTOS = 600;      // photos kept in all collections
const MAX_SEND_PHOTOS = 100;  // photos in one send
const MAX_SEND_CUSTOMERS = 60;
const ALBUM = 10;            // Telegram: up to 10 photos in one album
const GAP_MS = 2500;         // pause between customers so Telegram does not rate-limit the account
const MAX_BYTES = 3 * 1024 * 1024; // per photo (the page shrinks every photo in the phone first)
const clip = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
// v267: every product (a group of photos) carries: Product (its name) · Class · Style · Size · Capacity · Feature · Price
const CLASSES = ["Luxury", "Premium", "High quality", "Budget", "Cheap / Affordable"]; // 1 … 5
const cleanDetails = d => {
  d = d && typeof d === "object" ? d : {};
  const cls = CLASSES.find(c => c === String(d.cls || "")) || "";
  return { cls, style: clip(d.style, 60), size: clip(d.size, 80), capacity: clip(d.capacity, 80), feature: clip(d.feature, 160), price: clip(d.price, 30) };
};
// v277: each product type has its OWN fill places (label + example) for the 4 detail slots: style · size · capacity · feature (same saved fields; only the wording changes per type)
const F = (style, size, capacity, feature) => ({ style, size, capacity, feature });
const TYPE_FIELDS = {
  _: F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 120 × 35 × 180 cm"], ["Capacity", "e.g. 12 pairs · seats 6"], ["Feature", "e.g. Oak board with HDF back · wooden handle"]),
  "Shoe Shelf": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 120 × 35 × 120 cm"], ["Capacity (pairs of shoes)", "e.g. 12 pairs · 24 pairs"], ["Doors & feature", "e.g. 2 flip-down doors · mirror · wooden handle"]),
  "Console Table": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 100 × 35 × 80 cm"], ["Drawers / shelves", "e.g. 2 drawers · 1 shelf"], ["Top & feature", "e.g. Marble top · gold legs"]),
  "Chest Drawer": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 80 × 40 × 110 cm"], ["Number of drawers", "e.g. 5 drawers"], ["Handle & feature", "e.g. Push-open · soft-close runners"]),
  "Center Table": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 90 × 60 × 45 cm"], ["Shape", "e.g. Round · Oval · Rectangle"], ["Top & base", "e.g. Glass top · metal base"]),
  "TV Stand": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 160 × 40 × 50 cm"], ["TV size it holds", "e.g. up to 65 inch"], ["Storage & feature", "e.g. 2 drawers · open shelf · cable hole"]),
  "Dining Table": F(["Style", "e.g. Modern · Classic"], ["Table size", "e.g. 160 × 90 × 75 cm"], ["Seats", "e.g. 6 seats · 8 seats"], ["Top, legs & chairs", "e.g. Marble top · gold legs · 6 chairs"]),
  "Coffee Table": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 100 × 60 × 45 cm"], ["Shape / set", "e.g. Round · set of 2"], ["Top & feature", "e.g. Glass top · lower shelf"]),
  "Wardrobe": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 200 × 60 × 220 cm"], ["Doors / sections", "e.g. 3 doors · 2 sections"], ["Inside & feature", "e.g. Mirror · hanging rail · 3 drawers"]),
  "Bed": F(["Style", "e.g. Modern · Classic"], ["Bed size", "e.g. 200 × 160 cm"], ["Bed type", "e.g. King · Queen · Single"], ["Headboard & feature", "e.g. Upholstered headboard · storage drawers"]),
  "Sofa": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 220 × 90 × 85 cm"], ["Seats", "e.g. 3-seater · L-shape"], ["Fabric & frame", "e.g. Velvet · solid wood frame"]),
  "Cabinet": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 90 × 40 × 180 cm"], ["Doors / shelves", "e.g. 2 doors · 4 shelves"], ["Material & feature", "e.g. Glass doors · lighting"]),
  "Mirror": F(["Style", "e.g. Modern · Classic"], ["Size", "e.g. 60 × 160 cm"], ["Shape", "e.g. Round · Rectangle · Arch"], ["Frame & feature", "e.g. Gold frame · LED light"])
};
const labelsOf = ptype => TYPE_FIELDS[ptype] || TYPE_FIELDS._;
const fmtPrice = v => /^[\d.,\s]+$/.test(String(v || "")) ? String(v).trim() + " Birr" : String(v || "").trim();
const isMain = a => a?.role === "owner" || a?.role === "open";
const sleep = ms => new Promise(r => setTimeout(r, ms));

function register(app, ctx) {
  const { requireAccess, accountFor, resolveUser, getCallers, supabase, baseDir } = ctx;
  const DB_FILE = path.join(baseDir, "photo-collections.json");
  const PHOTO_DIR = path.join(baseDir, "collection-photos");
  const photoFile = id => path.join(PHOTO_DIR, id + ".jpg");
  const okId = id => /^[a-f0-9]{24}$/.test(String(id || ""));
  let db = { photos: [], products: {}, custom: [], log: [] };

  async function load() {
    let d = null;
    if (supabase) { try { const { data } = await supabase.from("app_settings").select("value").eq("key", "photo_collections").maybeSingle(); if (data?.value && Array.isArray(data.value.photos)) d = data.value; } catch {} }
    if (!d) { try { const f = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); if (f && Array.isArray(f.photos)) d = f; } catch {} }
    if (d) db = { photos: d.photos.filter(p => okId(p.id)), products: d.products && typeof d.products === "object" && !Array.isArray(d.products) ? d.products : {}, custom: Array.isArray(d.custom) ? d.custom.map(x => clip(x, 40)).filter(Boolean) : [], log: Array.isArray(d.log) ? d.log : [] };
  }
  async function save() {
    db.log = db.log.slice(-200);
    try { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.writeFileSync(DB_FILE, JSON.stringify(db)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "photo_collections", value: db, updated_at: new Date().toISOString() }); } catch (e) { console.warn("Photo collections backup failed:", e.message); } }
  }
  const ready = load().catch(e => console.warn("Photo collections load failed:", e.message));

  async function photoBuf(id) {
    if (!okId(id)) return null;
    try { return fs.readFileSync(photoFile(id)); } catch {}
    if (supabase) {
      try {
        const { data } = await supabase.from("app_settings").select("value").eq("key", "cphoto_" + id).maybeSingle();
        if (data?.value?.b64) { const b = Buffer.from(data.value.b64, "base64"); try { fs.mkdirSync(PHOTO_DIR, { recursive: true }); fs.writeFileSync(photoFile(id), b); } catch {} return b; }
      } catch {}
    }
    return null;
  }
  async function savePhoto(dataUrl) {
    const m = /^data:image\/(?:jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ""));
    if (!m) throw new Error("The photo could not be read. Choose it again.");
    const buf = Buffer.from(m[1], "base64");
    if (buf.length < 200) throw new Error("The photo is empty. Choose it again.");
    if (buf.length > MAX_BYTES) throw new Error("The photo is too big (max 3 MB after shrinking).");
    const id = crypto.randomBytes(12).toString("hex");
    fs.mkdirSync(PHOTO_DIR, { recursive: true });
    fs.writeFileSync(photoFile(id), buf);
    if (supabase) { try { await supabase.from("app_settings").upsert({ key: "cphoto_" + id, value: { b64: m[1] }, updated_at: new Date().toISOString() }); } catch (e) { console.warn("Collection photo backup failed:", e.message); } }
    return id;
  }
  async function dropPhoto(id) {
    try { fs.unlinkSync(photoFile(id)); } catch {}
    if (supabase) { try { await supabase.from("app_settings").delete().eq("key", "cphoto_" + id); } catch {} }
  }

  // ── access: main admins only ──
  const main = (req, res, next) => isMain(req.actor) ? next() : res.status(403).json({ ok: false, error: "🔒 Only the main admin can add, edit or delete photos in Photo Collections." });
  const guard = [requireAccess, async (req, res, next) => { await ready; res.set("Cache-Control", "no-store"); next(); }]; // every admin (view-only admins can only read: requireAccess refuses their writes)
  const editGuard = [requireAccess, main, async (req, res, next) => { await ready; res.set("Cache-Control", "no-store"); next(); }]; // add · edit · delete
  const view = p => ({ id: p.id, gid: p.gid || "", cover: !!p.cover, ptype: p.ptype, note: p.note || "", at: p.at || "" });
  const stamp = () => new Date().toISOString();

  // the page: all photos, grouped by the page itself; plus the product types and the admin's Telegram account state
  app.get("/api/collections", guard, (req, res) => {
    const acc = typeof accountFor === "function" ? accountFor(req.actor) : null;
    const used = [...new Set([...db.photos.map(p => p.ptype), ...db.custom])];
    res.json({ ok: true, canEdit: isMain(req.actor), classes: CLASSES, typeFields: TYPE_FIELDS, products: db.products, ptypes: [...PTYPES, ...used.filter(t => !PTYPES.includes(t))], custom: db.custom, photos: db.photos.map(view), account: { connected: !!acc?.ready, label: acc?.label || "" }, limits: { sendPhotos: MAX_SEND_PHOTOS, sendCustomers: MAX_SEND_CUSTOMERS }, job: activeJobView() });
  });

  // the customers that can receive photos (they need a @username or a phone number so the admin's account can find them on Telegram)
  app.get("/api/collections/customers", guard, (req, res) => {
    const list = (getCallers().list || []).map(c => ({ id: c.id, name: clip(c.name, 80) || "Customer", username: clip(c.username, 40), phone: clip(c.phone, 30), status: clip(c.customerStatus, 30) }))
      .map(c => ({ ...c, reach: !!(c.username || c.phone.replace(/\D/g, "").length >= 8) }));
    res.json({ ok: true, customers: list });
  });

  // one photo at a time (the page shrinks it first and uploads several in a row)
  app.post("/api/collections/photos", editGuard, async (req, res) => {
    try {
      const b = req.body || {};
      const ptype = clip(b.ptype, 40);
      if (!ptype) return res.json({ ok: false, error: "Choose the product type first." });
      if (db.photos.length >= MAX_PHOTOS) return res.json({ ok: false, error: `The collections are full (${MAX_PHOTOS} photos). Delete some photos first.` });
      const id = await savePhoto(b.image);
      const gid = /^[a-f0-9]{8,24}$/.test(String(b.gid || "")) ? String(b.gid) : id; // v261: photos with the same gid are ONE product
      const p = { id, gid, ptype, note: clip(b.note, 120), at: stamp(), by: clip(req.actor.name, 60) };
      db.photos.push(p);
      if (b.details && typeof b.details === "object") db.products[gid] = cleanDetails(b.details); // v267: the product's details (typed once in the Add sheet)
      await save();
      res.json({ ok: true, photo: view(p) });
    } catch (e) { res.json({ ok: false, error: e.message || "Could not save the photo." }); }
  });

  // edit: change the note of one photo, or MOVE one / several photos to another product type
  app.post("/api/collections/update", editGuard, async (req, res) => {
    const b = req.body || {}, ids = (Array.isArray(b.ids) ? b.ids : [b.id]).map(String);
    const ptype = b.ptype !== undefined ? clip(b.ptype, 40) : null;
    if (ptype === "") return res.json({ ok: false, error: "Choose the product type." });
    if (b.cover === true && ids.length === 1) { // v262: choose which photo is the product's cover
      const t = db.photos.find(p => p.id === ids[0]);
      if (!t) return res.json({ ok: false, error: "Photo not found." });
      const k = t.gid || t.id;
      for (const p of db.photos) if (p.ptype === t.ptype && (p.gid || p.id) === k) delete p.cover;
      t.cover = true; await save(); return res.json({ ok: true, changed: 1 });
    }
    let n = 0;
    for (const p of db.photos) if (ids.includes(p.id)) { if (ptype !== null) p.ptype = ptype; if (b.note !== undefined) p.note = clip(b.note, 120); n++; }
    if (!n) return res.json({ ok: false, error: "Photo not found." });
    await save(); res.json({ ok: true, changed: n });
  });

  // v267: edit ALL details of one product (name + class + style + size + capacity + feature + price)
  app.post("/api/collections/product", editGuard, async (req, res) => {
    const b = req.body || {}, gid = String(b.gid || "");
    const list = db.photos.filter(p => (p.gid || p.id) === gid);
    if (!list.length) return res.json({ ok: false, error: "Product not found." });
    const name = clip(b.product, 120); if (!name) return res.json({ ok: false, error: "Write the product name." });
    const d = cleanDetails(b); if (!d.cls) return res.json({ ok: false, error: "Choose the class." });
    for (const p of list) p.note = name;
    db.products[gid] = d; await save(); res.json({ ok: true, changed: list.length });
  });

  // v268: create / remove a collection WITHOUT any product (main admins; shown in Home → Administration → Collections and on the page)
  app.post("/api/collections/create", editGuard, async (req, res) => {
    const name = clip(req.body?.name, 40);
    if (!name) return res.json({ ok: false, error: "Choose the product type." });
    const has = [...db.custom, ...db.photos.map(p => p.ptype)].find(t => t.toLowerCase() === name.toLowerCase()); // v270: a product type from the list (Shoe Shelf …) can be created too
    if (has) return res.json({ ok: false, error: `“${has}” already exists.` });
    db.custom.push(name); await save(); res.json({ ok: true, name });
  });
  app.post("/api/collections/remove", editGuard, async (req, res) => {
    const name = clip(req.body?.name, 40);
    if (db.photos.some(p => p.ptype === name)) return res.json({ ok: false, error: "This collection still has products. Delete its photos first." });
    const n = db.custom.length; db.custom = db.custom.filter(t => t !== name);
    if (db.custom.length === n) return res.json({ ok: false, error: "Collection not found." });
    await save(); res.json({ ok: true });
  });

  app.post("/api/collections/delete", editGuard, async (req, res) => {
    const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).map(String);
    const gone = db.photos.filter(p => ids.includes(p.id));
    if (!gone.length) return res.json({ ok: false, error: "Nothing to delete." });
    db.photos = db.photos.filter(p => !ids.includes(p.id));
    const alive = new Set(db.photos.map(p => p.gid || p.id)); for (const k of Object.keys(db.products)) if (!alive.has(k)) delete db.products[k]; // a product with no photo left loses its details
    await save();
    for (const p of gone) await dropPhoto(p.id);
    res.json({ ok: true, deleted: gone.length });
  });

  // the picture itself (24-hex random id, same as the report photos — it is used inside <img> tags, which cannot carry the login header)
  app.get("/api/collections/photo/:id.jpg", async (req, res) => {
    const buf = await photoBuf(String(req.params.id || ""));
    if (!buf) return res.status(404).end();
    res.set({ "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=31536000, immutable" });
    res.end(buf);
  });

  // ── SEND: the chosen photos → every chosen customer, from the admin's OWN Telegram account ──
  const jobs = new Map(); // id → { id, by, total, done, results, finished, startedAt }
  const activeJob = () => [...jobs.values()].find(j => !j.finished) || null;
  const jobView = j => j && ({ id: j.id, total: j.total, done: j.done, finished: !!j.finished, photos: j.photos, ok: j.results.filter(r => r.ok).length, failed: j.results.filter(r => !r.ok).length, results: j.results });
  const activeJobView = () => { const j = activeJob(); return j ? jobView(j) : null; };

  function friendly(e) {
    const m = String(e?.errorMessage || e?.message || e || "");
    if (/FLOOD_WAIT|PEER_FLOOD|SLOWMODE/i.test(m)) return "Telegram asked to slow down (too many messages). Wait a while and send to fewer customers at a time.";
    if (/USER_PRIVACY|PRIVACY/i.test(m)) return "This customer's privacy settings do not allow messages from you.";
    if (/not on Telegram|USERNAME_NOT_OCCUPIED|No user has|Cannot find any entity|Could not find the input entity/i.test(m)) return "Customer not found on Telegram. Check the @username or phone number in Customer ID.";
    if (/AUTH_KEY|SESSION_REVOKED|USER_DEACTIVATED/i.test(m)) return "Your Telegram login expired. Connect your Telegram account again.";
    return m.slice(0, 220) || "Could not send.";
  }
  async function findEntity(account, cust) {
    const base = { telegramUsername: cust.username, phone: cust.phone, customerName: cust.name };
    let last;
    for (const rec of [base, cust.additionalPhone ? { ...base, telegramUsername: "", phone: cust.additionalPhone } : null]) {
      if (!rec) continue;
      try { return await resolveUser(account.client, rec); } catch (e) { last = e; }
    }
    throw last || new Error("Customer not found on Telegram.");
  }
  // v280: simple, professional customer message — brand line · your text · per product: name, Class line, then clean "label — value" lines (price only when "Include price" is on)
  const H = v => String(v == null ? "" : v).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const CLASS_ICON = { "Luxury": "👑", "Premium": "💎", "High quality": "🏅", "Budget": "🪙", "Cheap / Affordable": "🏷" };
  const classLine = cls => { const n = CLASSES.indexOf(cls) + 1; return n ? `${CLASS_ICON[cls]} <b>Class ${n}</b> · ${H(cls)}` : ""; };
  const prettyPrice = v => { const t = String(v || "").trim(); return /^[\d.,\s]+$/.test(t) ? (Number(t.replace(/[,\s]/g, "")) ? Number(t.replace(/[,\s]/g, "")).toLocaleString("en-US") : t) + " Birr" : t; };
  const textFor = (shared, items, includePrice) => {
    const blocks = [], seen = new Set();
    for (const p of items) {
      const k = p.gid || p.id; if (seen.has(k)) continue; seen.add(k);
      const name = (db.photos.find(x => (x.gid || x.id) === k && x.note) || {}).note || p.ptype || "", d = db.products[k] || {};
      const lb = labelsOf(p.ptype), nm = x => x[0].replace(/\s*\(.*\)$/, "");
      const rows = [d.style ? [nm(lb.style), d.style] : null, d.size ? [nm(lb.size), d.size] : null, d.capacity ? [nm(lb.capacity), d.capacity] : null, d.feature ? [nm(lb.feature), d.feature] : null, includePrice && d.price ? ["Price", prettyPrice(d.price)] : null].filter(Boolean).map(([l, v]) => `▪ ${H(l)} — <b>${H(v)}</b>`);
      blocks.push([`<b>${H(name)}</b>`, classLine(d.cls) || null, rows.length ? "" : null, ...rows].filter(x => x !== null).join("\n"));
    }
    return [`<b>AMBAR FURNITURE</b>`, shared ? H(shared) : "", ...blocks].filter(Boolean).join("\n\n");
  };
  const visibleLen = t => t.replace(/<[^>]+>/g, "").replace(/&amp;|&lt;|&gt;/g, "x").length;
  const chunkText = (t, max) => { const out = []; let cur = ""; for (const part of t.split("\n\n")) { const add = (cur ? "\n\n" : "") + part; if (cur && cur.length + add.length > max) { out.push(cur); cur = part; } else cur += add; } if (cur) out.push(cur); return out; };
  async function sendPhotos(account, entity, files, text) {
    const { CustomFile } = require("telegram/client/uploads");
    const inCaption = visibleLen(text) <= 1000 && text.length <= 3000; // a photo caption holds up to 1024 characters; a longer message follows the photos as normal text
    for (let i = 0; i < files.length; i += ALBUM) {
      const chunk = files.slice(i, i + ALBUM);
      const file = chunk.map((buf, k) => new CustomFile(`photo-${i + k + 1}.jpg`, buf.length, "", buf));
      const caption = i === 0 && inCaption ? text : "";
      await account.client.sendFile(entity, { file: file.length === 1 ? file[0] : file, caption, parseMode: "html", forceDocument: false });
      if (i + ALBUM < files.length) await sleep(1200);
    }
    if (!inCaption) for (const part of chunkText(text, 3800)) { await sleep(800); await account.client.sendMessage(entity, { message: part, parseMode: "html" }); }
  }
  async function runJob(job, account, items, buffers, custs, shared, includePrice) {
    try {
      for (const c of custs) {
        const r = { customerId: c.id, name: c.name, ok: false, error: "" };
        try {
          const entity = await findEntity(account, c);
          await sendPhotos(account, entity, buffers, textFor(shared, items, includePrice));
          r.ok = true;
        } catch (e) {
          r.error = friendly(e);
          if (/slow down|login expired/i.test(r.error)) { job.results.push(r); job.done++; for (const rest of custs.slice(job.done)) { job.results.push({ customerId: rest.id, name: rest.name, ok: false, error: "Not sent — " + r.error }); job.done++; } break; }
        }
        job.results.push(r); job.done++;
        if (job.done < custs.length) await sleep(GAP_MS + Math.random() * 1500);
      }
    } catch (e) { console.warn("Photo collection send crashed:", e.message); }
    job.finished = true;
    db.log.push({ at: stamp(), by: job.by, photos: job.photos, ok: job.results.filter(r => r.ok).length, failed: job.results.filter(r => !r.ok).length });
    await save();
    setTimeout(() => jobs.delete(job.id), 60 * 60 * 1000).unref?.();
  }

  app.post("/api/collections/send", guard, async (req, res) => {
    try {
      if (activeJob()) return res.json({ ok: false, error: "A send is still running. Wait until it finishes." });
      const b = req.body || {};
      const ids = [...new Set((Array.isArray(b.ids) ? b.ids : []).map(String))];
      const cids = [...new Set((Array.isArray(b.customerIds) ? b.customerIds : []).map(String))];
      if (!ids.length) return res.json({ ok: false, error: "Select at least one photo." });
      if (!cids.length && !(Array.isArray(b.usernames) && b.usernames.length)) return res.json({ ok: false, error: "Select at least one customer or type a @username." });
      if (ids.length > MAX_SEND_PHOTOS) return res.json({ ok: false, error: `Select at most ${MAX_SEND_PHOTOS} photos for one send.` });
      if (cids.length > MAX_SEND_CUSTOMERS) return res.json({ ok: false, error: `Select at most ${MAX_SEND_CUSTOMERS} customers for one send.` });
      const account = typeof accountFor === "function" ? accountFor(req.actor) : null;
      if (!account?.ready) return res.json({ ok: false, error: "Your own Telegram account is not connected. Connect it first (Quick → Connect Telegram). Photos are never sent by the bot." });
      const byId = new Map(db.photos.map(p => [p.id, p]));
      const items = ids.map(id => byId.get(id)).filter(Boolean);
      if (!items.length) return res.json({ ok: false, error: "The selected photos no longer exist." });
      const buffers = [];
      for (const p of items) { const buf = await photoBuf(p.id); if (!buf) return res.json({ ok: false, error: "One of the photos could not be loaded. Remove it and add it again." }); buffers.push(buf); }
      const all = new Map((getCallers().list || []).map(c => [String(c.id), c]));
      const custs = cids.map(id => all.get(id)).filter(Boolean).map(c => ({ id: c.id, name: clip(c.name, 80) || "Customer", username: clip(c.username, 40), phone: clip(c.phone, 30), additionalPhone: clip(c.additionalPhone, 30) }));
      // v256b: people who are NOT in Customer ID can be added by @username only (no phone lookup for them)
      const have = new Set(custs.map(c => c.username.replace(/^@/, "").toLowerCase()).filter(Boolean));
      const extra = [...new Set((Array.isArray(b.usernames) ? b.usernames : []).map(u => String(u || "").trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//i, "")))]
        .filter(u => /^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(u) && !have.has(u.toLowerCase()));
      for (const u of extra) custs.push({ id: "@" + u, name: "@" + u, username: "@" + u, phone: "", additionalPhone: "" });
      if (!custs.length) return res.json({ ok: false, error: "The selected customers were not found." });
      if (custs.length > MAX_SEND_CUSTOMERS) return res.json({ ok: false, error: `Select at most ${MAX_SEND_CUSTOMERS} customers for one send.` });
      const job = { id: crypto.randomBytes(6).toString("hex"), by: clip(req.actor.name, 60) || "main admin", total: custs.length, done: 0, photos: items.length, results: [], finished: false };
      jobs.set(job.id, job);
      runJob(job, account, items, buffers, custs, clip(b.caption, 700), b.includePrice === true); // runs in the background; the page polls GET /api/collections/send/:id
      res.json({ ok: true, job: jobView(job) });
    } catch (e) { res.json({ ok: false, error: e.message || "Could not start the send." }); }
  });
  app.get("/api/collections/send/:id", guard, (req, res) => {
    const j = jobs.get(String(req.params.id || ""));
    res.json(j ? { ok: true, job: jobView(j) } : { ok: false, error: "This send is no longer listed." });
  });

  // v297: Start all new — Photo Collections are erased too (the list of photos, groups and product details). The photo files themselves stay on the server so a backup restore can bring everything back.
  const zeroSnapshot = () => JSON.parse(JSON.stringify(db));
  async function zeroWipe() { await ready; const n = { photos: db.photos.length }; db = { photos: [], products: {}, custom: [], log: [] }; await save(); return n; }
  async function zeroRestore(snap) { if (!snap || typeof snap !== "object" || !Array.isArray(snap.photos)) return false; await ready; db = { photos: snap.photos.filter(p => okId(p.id)), products: snap.products && typeof snap.products === "object" && !Array.isArray(snap.products) ? snap.products : {}, custom: Array.isArray(snap.custom) ? snap.custom : [], log: Array.isArray(snap.log) ? snap.log : [] }; await save(); return true; }
  return { count: () => db.photos.length, zeroSnapshot, zeroWipe, zeroRestore };
}
module.exports = { register };
