# AMBAR Furniture — Telegram Mini App

A Telegram Mini App (Node.js + Express) that runs the daily work of a furniture business from inside Telegram: customer orders and confirmations, customer records, workshop and stock, materials, ratings, greetings, weekly stories and Google Sheet reports.

- **Version:** 2.0.2 (see [CHANGELOG.md](CHANGELOG.md) for the full history, v77 → v192)
- **Runtime:** Node.js 20 or newer · `npm start` (`node server.js`)
- **Time zone / dates:** Africa/Addis_Ababa, Ethiopian calendar dates (`2019/03/25`) and 24-hour clock in the stock and material records. Change the zone with `SHEET_TIMEZONE`.

---

## 1. What is inside

The app has two sides. Keep them apart — the monthly routine in section 4 only ever touches the **workshop side**.

| Side | Sections |
|---|---|
| **Customer side** | Customer Order Confirmation · Customer ID · First Greeting · Customer Rating · Weekly Story |
| **Workshop side** | Workshop · Material · Products · Stock view · Reports |

| Home section | Page | What it does |
|---|---|---|
| Customer Order Confirmation | `/orders.html` | Create an order card (product, measurements, material, colour, handle, price…), send it to the customer in Telegram; the customer confirms or rejects with buttons. Statuses: Pending · Confirmed · Rejected · Follow-up. Archive of delivered / failed orders. |
| Customer ID | `/callers.html` | Customer records with 4-digit IDs (`0001`…), status (New Lead · Interested · Customer · Not Interested), last conversation, history, Telegram link. **Move ➜** opens the workshop / sold-out flow for that customer (section 6). |
| First Greeting | `/greeting.html` | Automatic first message to new private chats (main admin switch). |
| Customer Rating | `/rating.html` | Rating link sent after delivery; reviews list. |
| Weekly Story | `/stories.html` | Plan 7 photos / videos, one posted per day (videos are converted with ffmpeg). |
| 🖼 Photo Collections (v256) | `/collections.html` | **Main admins only.** Add many photos per product type (Shoe Shelf, Dining Table …), select several, pick several Telegram customers and send them as albums — always from the admin's own Telegram account, never the bot. |
| Order → product link (v353) | `/orderview.html` | Open a **Confirmed** order → 🔗 link it to a product in Stock / Finishing / Workshop; the product takes the order's info (you tick which). ↩ Unlink restores it. |
| Reports | `/reports.html` | **View only** (except Month end, section 4): Workflow · Stock · Stock view · Material, with the Google Sheet backup. |
| Workshop | `/workshop.html` | Send Standard, Custom and order products to the workshop Telegram group; Sold Out group; restock. **✏️ Edit tab:** change the photo and the text of a post already sent to the Workshop / Finishing group (the post is edited in place, the ✅ button stays, Reports is updated too). |
| Material | `/material.html` | Cut · Add · Edit materials with main-admin confirmation. |
| Stock | Home → Stock view | Every in-stock product with photo and full info (`GET /api/stock`). |
| Administration | Home → Administration | **Original main admin only** — Manage Admins, Setup & Checks (assigned Telegram groups), Google Sheet connection, full Start from ZERO and Backups. |

---

## 2. People and access

### Roles
| Role | Who | What they see and may do |
|---|---|---|
| **Main admin** (original) | Telegram ID in `MAIN_ADMIN_TELEGRAM_ID` / `OWNER_TELEGRAM_IDS`, or anyone using the setup key | Everything, **including the admin settings**. Can never be removed from inside the app. |
| **Assigned main admin** | Promoted by the main admin in Manage Admins (👑) | Every section, approves material requests, runs **Month end** (section 4). **Does not see and cannot use the admin settings** — the server refuses them. May still open the Google Sheet and connect their own Telegram account. |
| **Assigned admin** | Added in Manage Admins | Only the sections switched on for them (and only the actions allowed). |
| **View-only admin** | Assigned admin with 👁 View-only | Sees **every section** but changes nothing: every write is refused by the server (`VIEW_ONLY`). Never sees the admin settings. |

### Admin settings (original main admin only)
- Home → **Administration**: Connect Google Sheet · Manage Admins · Setup & Checks · Start from ZERO.
- Settings (⚙) → Backups & restore, Manage Assigned Admins, Connect Google Sheet.
- Setup & Checks → **Assigned Telegram groups** (section 3).
- Server routes closed to everybody else: `/api/setup/*`, `/api/zero/*`, `/api/notify-groups/*`, and every Google-Sheet change under `/api/sheets/*` (reading the sheet link stays open). `GET /api/me` returns `settings: true | false` so the screens know what to show.

### Section switches (Manage Admins → 🔑 Section access)
Eleven keys:

| Key | Section |
|---|---|
| `orders` | Customer Order Confirmation |
| `customers` | Customer ID |
| `greeting` | First Greeting |
| `rating` | Customer Rating |
| `stories` | Weekly Story |
| `reports` | Reports |
| `workshop` | Workshop |
| `material` | Material (its own switch since v191; admins who had Workshop before were given it) |
| `products` | Home → Products (Workshop · Stock · Sold list) |
| `stockview` | Home → Stock view (also allowed for `reports` / `workshop`) |
| `sheet` | The **Open Google Sheet** button on Home |

Defaults for a new admin: orders, customers, greeting, rating, stories, stockview, sheet. Admins created before `stockview` / `sheet` existed keep both until the main admin saves their access again. A view-only admin always sees all eleven.

### Action rights (v191)
For every part except the five customer-side ones, the main admin can switch single actions on or off per admin: Manage Admins → 🔑 Section access → "What this admin may DO" (saved when tapped; nothing chosen = allowed; main admins can always do everything).

| Part | Actions |
|---|---|
| Workshop | `catalog` save · edit · delete Standard / Custom models · `order` order to the workshop, send orders, finish · `groups` choose / test the Telegram groups · `sold` Sold Out group: send, mark sold, restock |
| Products | `advance` move Workshop → Stock · `sold` mark Sold (attach a customer) and Restock |
| Material | Cut · Add · Edit — chosen on the Material page |

Reports, Stock view and Open Google Sheet are view-only switches.

### Telegram account connection
An admin can connect their own Telegram account (QR login via the `telegram` MTProto library; needs `TG_API_ID` / `TG_API_HASH`). Posts to the Workshop, Finishing and Sold Out groups then come from that admin's own account; without it the **AMBAR bot** posts (the bot must be a member/admin of the group). The main admin generates the QR for an assigned admin; every main admin can connect their own account from Settings → Connect my Telegram (QR).

---

## 3. Telegram groups — where the messages go

| Group | Set by | Where | What is posted |
|---|---|---|---|
| 🧾 **Order confirmation group** | original main admin | Setup & Checks → Assigned Telegram groups | The order card's cross-check copy with **💰 Paid in full** and ✏️ Edit order, the customer's answer (confirmed / rejected), comments, edits, paid-in-full notices |
| ⭐ **Rating group** | original main admin | Setup & Checks → Assigned Telegram groups | Every new customer rating (stars, order, customer, comment) |
| 💰 **Paid in full topic** | original main admin | Home → Telegram groups · Setup & Checks | A notice each time an admin records an order as paid in full (own unique topic, posted from the admin's **own Telegram account**, never the bot) |
| ✅❌ **Confirmed / Rejected topic** | original main admin | Home → Telegram groups · Setup & Checks | The customer's confirm / reject (with comment) (own unique topic, posted from the admin's **own Telegram account**, never the bot) |
| Workshop group (+ topic) | each admin | Workshop → 📨 Telegram groups | Products and orders for production |
| Finishing group (+ topic) | each admin | Workshop → 📨 Telegram groups | Finished-product posts |
| Sold Out group (+ topic) | each admin | Workshop → 📨 Telegram groups | Products sold from stock, with the customer's info |
| Material confirmation group + topic | main admin | Material → ⚙️ Settings | Material requests with ✅ Approve / ❌ Reject |

**Order confirmation and rating groups (v192).** Pick the group by link, `@username` or id (`-100…`), add the topic number if it is a group with topics, then press **Send test**.
- The AMBAR bot must be a member of the group and an admin (it posts the 💰 button).
- While a group is assigned, these messages are **not** sent to the admins' private chats with the bot. With no group assigned the old behaviour stays (every admin gets them in the bot).
- If the group cannot be reached, the order screen says so after sending ("Order confirmation NOT posted to the assigned order group: …").
- Telegram does not allow Mini App buttons inside groups, so ✏️ Edit order in the group sends the edit link privately to the admin who pressed it. 💰 Paid in full works for every assigned admin pressing it in the group; the customer then receives the thank-you message.
- API (original main admin only): `GET /api/notify-groups`, `POST /api/notify-groups/set | test | clear`.

**Pick a group (Workshop page).** Pick from your groups, or paste a group / topic link, `@username` or id. **Send test** checks each. Posts go from the admin's own account if connected, otherwise from the bot.

---

## 4. Monthly routine — Month end · Start from ZERO

Use it **once a month, after the month is balanced**. It is on the **Reports** page and the **Workshop** page (a card at the bottom, shown to main admins only), and is the only part of Reports that is not view-only.

**What it does, in order**
1. **Backup first.** The whole workshop side is saved (`data/backups/zero-….json` and Supabase `zero_backup_…`). If the backup fails, nothing is cleared.
2. **Google Sheet archive.** If the Reports sheet is connected, the month's tabs are kept as "Archive …" tabs. If that fails, nothing is cleared.
3. **PDF report (v355).** Sold models % per product type and material use % (every material in its own block); saved in `data/month-reports/` and sent to your Telegram chat. If it cannot be made, nothing is cleared.
3b. **The balance moves to the new month.**
4. **Only the finished month is cleared.**

| Moves to the new month (kept) | Cleared (the finished month) |
|---|---|
| Standard products · products in progress (Workflow) · In-stock products | Sold products |
| **Every material with its quantity** — each gets an **"Opening balance"** line as the first movement of the new month | The material movement log (Cut / Add / corrections) |
| Product-ID counters (IDs never restart or repeat) | Decided Cut / Add / Edit requests (requests still waiting stay) |
| Saved Workshop models, production jobs, Telegram groups, admins, the Google-Sheet link | The Workshop **Sent** log |

**Never touched, in any case:** Customer Order Confirmation, Customer ID, First Greeting, Customer Rating, Weekly Story.

**Who:** the original main admin and assigned main admins. Admins and view-only admins do not see it and the server refuses it. API: `GET /api/month/preview` (the numbers shown before you confirm), `POST /api/month/close` with `{"confirm":"MONTH"}`.

### Full Start from ZERO (original main admin only)
Settings → 🗑 Start from ZERO (also Home → Administration). It is **not** for monthly use: after the same backup it erases the whole workshop side — products (workshop · stock · sold), materials and movements, saved Workshop models, the Sent list and material edit requests — and numbering starts again. Same never-touched list as above. API: `POST /api/zero/run`.

### Backups & restore (original main admin only)
Settings → 💾 Backups & restore lists the backups made by both buttons. **Restore** first saves the current data as a new backup, so a restore can be undone. API: `GET /api/zero/backups`, `POST /api/zero/restore`.

---

## 5. Material (`/material.html`)

Same data and movement log as Reports → Material (which stays view-only).

- Per material: **✂️ Cut**, **➕ Add**, **✏️ Edit** (name, type, unit, low-stock alert, stock correction) and **🆕 New material**.
- **Main admin:** changes apply at once.
- **Telegram group members (no bot / app access needed):** anyone in the selected group topic can press ✂️ Cut / ➕ Add and use the button menu; their lines are saved in the mini app as requests and wait for the main admin (nothing changes the stock before approval).
- **Other admins:** every Cut / Add / New / Edit becomes a request. **The stock does not change until a main admin approves.** Approved changes are logged in Reports → Material and in the Google Sheet backup under the requester's name ("Approved by …").
- **Alert:** a red, ringing 🔔 banner on Home and at the top of the Material page for main admins (vibration on a new request, refresh every 8 s). The sender sees **⏳ Waiting confirmation**.
- **Confirmation topic:** a main admin chooses one Telegram **group + topic** (Material → ⚙️ Settings). Each waiting request is posted there by the AMBAR bot with **✅ Approve / ❌ Reject** buttons; only a main admin's press counts. The decision is posted in the same topic. Nothing is sent to private chats. If no topic is chosen, requests appear only in the app.
- **Who can Cut / Add / Edit:** in ⚙️ Settings the main admin ticks **✂️ Cut · ➕ Add · ✏️ Edit** for each admin that has Material. Buttons without a right are hidden and the server refuses them. Admins not selected yet keep all three.
- **✅ Confirmation** and **⚙️ Settings** are small bars that stay closed until tapped.
- At **Month end** every quantity carries over unchanged (section 4).

---

## 6. Workshop, Sold Out and Move

### Workshop tabs
- **📦 Standard** — shows only the products you prepared. **☰ List / ▦ Large** view. Make standard products (saved as **Stock**; IDs `CH1A…` shoe shelf, `CON1A…` console, `WD1A…` wardrobe and so on — each product type has its own code, see Product IDs), tick what you want, **send** to the workshop group.
- **🎨 Custom** — same List / Large view; each product has **⬆️ Move to standard**. Prepare all the info of a one-off product (photo, name, type, measurement, colour, quantity, handle, note) and send it to the group.
- **📋 Orders ↗** — opens the customer data page; orders are sent from **Move ➜** there.
- **📤 Sent** — the log of everything posted (ok / failed with the reason), showing only what was sent **from now**; **🔄 Start from now** hides older lines (nothing is deleted). Month end clears this log.
- **🔴 Sold out** list under Standard / Custom with **♻️ Restock** (Sold Out → In Stock) on every sold product.
- Only products made in Workshop (Standard saved + Custom) are listed and sendable here; the general stock is sold through Move.

### Customer ID → Move ➜ ("What is this customer ordering?")
- **🆕 New product (order):** choose the order (rejected orders are blocked; you may send before the customer confirms), a **prepared confirmation** page shows customer, product, note and destination, then **✅ Confirm & send** posts it to the **workshop group** with the customer's info.
- **🛋 Readymade product:** **select one or several products, then press 🔴 Send** → they go to the **Sold Out group** (product + customer info; nothing goes to the customer), the product becomes **Sold Out**, and the **customer's info changes** (status → Customer, Last conversation → "Bought from stock (Sold Out): CODE-MODEL", old values kept in history, Google Sheet row updated). No confirmation step.

---

## 7. Setup

### Requirements
Node.js ≥ 20, a Telegram bot (BotFather), a public **HTTPS** URL (Render works well). Optional: Supabase (data + order images), Google Apps Script (sheets), ffmpeg (story videos; installed automatically as an optional dependency).

### Install and run
```bash
npm install
BOT_TOKEN=123:abc PUBLIC_BASE_URL=https://your-app.example.com \
MAIN_ADMIN_TELEGRAM_ID=111111111 npm start
```
On start the server sets the Telegram webhook to `PUBLIC_BASE_URL/api/telegram/webhook` (it must start with `https://`). Health check: `GET /healthz`.

### Telegram
1. Create the bot with BotFather and set `BOT_TOKEN`.
2. Set the bot's **menu button / Mini App** URL to `PUBLIC_BASE_URL` (open it from the bot's menu button — a normal browser tab has no Telegram identity).
3. Add the bot to every group you use (order confirmation group, rating group, workshop group, Sold Out group, material confirmation group) and make it admin where it must post in topics.
4. Add your numeric Telegram ID to `MAIN_ADMIN_TELEGRAM_ID` (or `OWNER_TELEGRAM_IDS`), then assign other admins in the app.
5. Open Home → Setup & Checks → **Assigned Telegram groups** and choose the order confirmation group and the rating group.

### Environment variables
| Variable | Purpose |
|---|---|
| `BOT_TOKEN` | Telegram bot token (required) |
| `BOT_USERNAME` | Bot username (optional; otherwise detected) |
| `PUBLIC_BASE_URL` / `RENDER_EXTERNAL_URL` | Public HTTPS URL used for the webhook |
| `TELEGRAM_WEBHOOK_SECRET` | Optional secret checked on webhook calls |
| `TELEGRAM_API_BASE` | Alternative Bot API base URL (default `https://api.telegram.org`) |
| `MAIN_ADMIN_TELEGRAM_ID`, `OWNER_TELEGRAM_IDS` | Main admin Telegram ID(s) |
| `ADMIN_TELEGRAM_ID(S)`, `ADMIN_CHAT_ID` | Older admin settings, still read |
| `ADMIN_SETUP_KEY` | Optional key protecting setup actions |
| `ADMIN_BUSINESS_CONNECTION_ID` | Telegram Business connection used to send as the business account |
| `TG_API_ID`, `TG_API_HASH`, `TG_SESSION` | Telegram MTProto app (admin account connection); `TG_SESSION` = legacy session |
| `PORT` | HTTP port |
| `BUSINESS_STORE_DIR` | Folder for the JSON data files (default `./data`) |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | Optional persistent storage (`app_settings`, `orders`) |
| `SUPABASE_STORAGE_BUCKET` | Order image bucket (default `order-images`) |
| `GOOGLE_SHEET_URL`, `GOOGLE_SHEET_ID`, `GOOGLE_FORM_URL` | Google Sheet / form links |
| `GOOGLE_SCRIPT_URL`, `GOOGLE_SCRIPT_KEY` | Orders + customers Apps Script (`google-sheet-script.gs`) |
| `REPORTS_SCRIPT_URL`, `REPORTS_SCRIPT_KEY` | Reports backup Apps Script (`reports-sheet-script.gs`) |
| `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_CLIENT_EMAIL`, `GOOGLE_PRIVATE_KEY` | Optional service-account access |
| `SHEET_TIMEZONE` | Default `Africa/Addis_Ababa` |
| `STORY_BOT_MESSAGES` | `1` = the bot also sends story messages |
| `FFMPEG_PATH` | Use a specific ffmpeg binary |

### Google Sheets
Two Apps Scripts ship with the project: `google-sheet-script.gs` (orders, customers, dashboard) and `reports-sheet-script.gs` (Reports backup). Deploy each as a web app, then connect it in the app (Home → Connect Google Sheet / Reports settings). Backups run one way (app → Sheet) and re-run by themselves every 2 minutes if something changed or the last backup failed. Month end keeps the old month tabs as "Archive …" tabs.

---

## 8. Data and storage
- JSON files in `BUSINESS_STORE_DIR` (default `./data`): `workshop2-data.json`, `material-data.json`, `reports-data.json`, `reports-sheet.json`, `callers.json`, `app-admins.json`, `admin-sessions.json`, `notify-groups.json`, and `backups/zero-….json`. With Supabase configured, the main records are also mirrored to the `app_settings` table.
- On Render, mount a persistent disk (or use Supabase) — otherwise files are lost on redeploy.
- Product IDs only count up; a deleted ID is never reused, and Month end does not reset them.

---

## 9. Project layout
```
server.js            Express app, Telegram webhook, orders, customers, admins, sheets,
                     assigned groups, Month end / Start from ZERO / backups
workshop.js          Workshop module   → /api/workshop, /api/stock
material.js          Material module   → /api/material
reports.js           Reports, stock, materials → /api/reports
greetings.js ratings.js stories.js storyvideo.js   Greeting / Rating / Weekly Story
collections.js       Photo Collections → /api/collections (main admin only)
public/              Pages (home, index=orders, callers, workshop, material, reports,
                     greeting, rating, stories, setup) + app.js / app.css
google-sheet-script.gs, reports-sheet-script.gs     Apps Scripts
```

### API overview
All `/api/*` routes need an identified Telegram admin (`requireAccess`); the section switch of the route's section must be on (view-only admins pass every section switch but cannot write).

| Prefix | Section | Who |
|---|---|---|
| `/api/orders`, `/api/customers` | Orders | section switch |
| `/api/callers` | Customer ID | section switch |
| `/api/workshop/*` | Workshop (`/settings`, `/send-product`, `/send-order`, `/send-sold`, `/restock`, `/customer/:id`, …) | section switch + action rights |
| `/api/material/*` | Material (`/state`, `/cut`, `/add`, `/edit`, `/decide`, `/confirm-group`, `/rights`, …) | section switch |
| `/api/reports/*` | Reports (view-only) | section switch |
| `/api/stock` | Stock view | section switch |
| `/api/collections/*` | Photo Collections (`/customers`, `/photos`, `/update`, `/delete`, `/send`, `/send/:id`, `/photo/:id.jpg`) | main admins (original + assigned) |
| `/api/month/preview`, `/api/month/close` | Month end · Start from ZERO | main admins (original + assigned) |
| `/api/setup/*` | Admin management | original main admin only |
| `/api/notify-groups/*` | Assigned order / rating groups | original main admin only |
| `/api/zero/*` | Full Start from ZERO, backups, restore | original main admin only |
| `/api/sheets/*` | Google Sheet connection and sync | original main admin only (status / link: every admin) |

Version checks: `/api/workshop-version`, `/api/material-version`.

---

## 10. Troubleshooting
- **"Telegram identity was not received"** — open the app from the bot's menu button, not a browser tab.
- **Webhook not set** — `PUBLIC_BASE_URL` must start with `https://`; check the server log on start.
- **Nothing is posted to a group / topic** — the bot (or the connected admin account) must be in the group; for topics it needs permission to post; use **Send test** on the Workshop / Material settings or on Setup & Checks.
- **Order confirmations or ratings still arrive in the bot** — the group is not assigned yet (Setup & Checks → Assigned Telegram groups). Once assigned they stop going to private chats.
- **"Order confirmation NOT posted to the assigned order group"** — add the AMBAR bot to that group as admin, and check the topic number.
- **An admin does not see Administration** — correct: only the original main admin does (assigned main admins and view-only admins never do).
- **Material requests do not reach Telegram** — choose the confirmation group first (Material → ⚙️ Settings); the requests still show in the app.
- **A product cannot be sent to Sold Out** — choose the Sold Out group (Workshop page) first.
- **Month end says "nothing was cleared"** — the backup or the Google Sheet archive failed; fix the reason shown and press it again.
- **Data lost after redeploy** — use a persistent disk or Supabase.
- **Hidden buttons for an admin** — check their section switches in Manage Admins.


## 🚚 Driver (v194)
Home → **Driver**. Holds finished order products (Delivery Type "By Ambar Delivery") and Sold Out products set to By Ambar Delivery, divided into Express / Economy.
1. Open the page → **Telegram groups**: choose the **Driver group** (topic) and the **Delivered topic** (they must be different places). Add the AMBAR bot to the driver group as admin.
2. Tap **🚚 Send to driver** on a product → it is posted in the driver group with a **✅ Delivered** button.
3. The driver presses **✅ Delivered** → the product leaves the section and is posted in the Delivered topic.
4. Sold Out products: choose *By Ambar Delivery* when marking them sold (or ✏️ Delivery on the Driver page).
Main admin: turn on **Driver** for assigned admins in Manage Admins.

### Product IDs (v242)
Every product type has its own code and its own sequence, with a **letter after the number**: `CH1A, CH2A … CH100A`, then `CH1B … CH100B`, then `CH1C …` (after Z it continues `CH1AA …`). Same for `CON`, `CD`, `CTR`, `TV`, `DT`, `CT`, `WD`, `BD`, `SF`, `CB`, `MR`; other types use `OT`. Numbers only go up — a deleted ID is never given again. IDs made before v242 (for example `CH4`) are not renamed. Use **Start all new** (Home) if you want every code to begin again from `1A`.
