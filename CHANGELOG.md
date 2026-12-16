## v362 — 📄 Weekly analysis as a PDF (with the model photos)
- **Reports → 📈 Weekly → 📄 PDF** (or the Make PDF menu on that tab) builds the week's analysis as an A4 PDF on the server: page 1 = totals, sold-by-day strip and sold-out share by product type; **a page for every product type** with each **model's photo, name, Product IDs, pieces and %**, and the material of the sold pieces by %; last page = **material cut by %** per group and unit. Then Download / Open / send to your Telegram chat with the bot (same window as the other PDFs).
- Uses `pdfkit` (already installed for the Month end PDF). Letters that are not Latin (e.g. Amharic) show as "?" in the PDF.
- Files: `weeklyreport.js` (new), `reports.js` (`GET /api/reports/weekly.pdf?start=`), `public/reports.html`.

## v361 — 📈 Weekly analysis (sold models + material cut %) · Sold lists sit by product type
- **Reports → 📈 Weekly** (new tab): pick a week (Monday → Sunday, Ethiopian dates; ◀ ▶ or the list; the list shows how many were sold in each week).
  - **Sold out by product type**: every type (Shoe Shelf, Console Table …) has its own block — pieces and **% of the week**, change against the week before, then every **model with its photo, Product IDs, pieces and % of that type**, and the **material of the sold pieces by %**.
  - A small day strip shows how many were sold on each day of the week.
  - **Material cut by %**: every group and unit in its own block (units are never added together) — each material's share of the week's cuts, quantity cut, number of cuts and the balance now. Reverted cuts are not counted.
  - The PDF button on this tab exports the same numbers as two tables (photos are only in the app).
- **Sold lists by type**: Reports → Stock → 💰 Sold (was grouped by category) and Products → 🔴 Sold (was one flat list) now sit under their own product type, biggest type first, with the count beside each type. The other tabs are unchanged.
- Month end still clears the earlier months, so a week that began last month shows only this month's part.
- Files: `reports.js` (`GET /api/reports/weekly?start=YYYY/MM/DD`), `public/reports.html`, `public/products.html`.

## v360 — 💳 Payments: type the money received → the remaining balance is set for you
- Instead of typing the remaining balance, type the **money received** and press **➕ Add payment**: it is taken off the remaining balance and the new remaining is saved. The last payments are listed on the card.
- More than the remaining is refused. When nothing is left the app asks if you want to record **Paid in full**.
- Readymade products with no balance yet ask for the **total price** once; after that only the money received.
- Files: `server.js`, `public/payments.html`.

## v359 — 💳 Payments also covers readymade products
- Readymade products that are **Sold out and Delivered** (and not part of an order) now appear in 💳 Payments under "🛋 Readymade products", with the customer it was sold to and the delivery date.
- Same two actions as orders: **✍ type the remaining balance** (saved per product, in `data/ready-payments.json`) or **💰 Paid in full** (posts the same notice to the Paid in full topic and leaves the list).
- Readymade products have no price in the app, so the balance shows "—" until you type it.
- Files: `server.js`, `driver.js`, `public/payments.html`.

## v358 — 💳 Payments section: delivered orders not paid in full
- New icon 💳 (Home and Orders, beside ⏰) → `/payments.html`: every **delivered** order that is **not paid in full**, with total, advance and remaining.
- **💰 Paid in full** records the order as paid in full (same notice to the Paid in full topic as the bot button; nothing is sent to the customer or workshop).
- **✍ Remaining balance**: type the balance left to follow up; it is saved on the order and also shown on Due soon.
- Files: `server.js`, `public/payments.html` (new), `public/home.html`, `public/orderview.html`, `public/due.html`.

## v357 — Edit keeps the decision · no link for closed / sold / workshop orders · Delivered → Paid in full
- **Edit order card**: an edit never changes the customer's decision any more (Confirmed / Rejected stay as they are; Pending / Follow-up stay too). The customer is not asked to "answer again" when the order is already decided.
- **🔗 Link to product** is not offered (and the server refuses) for orders that are **deal closed (paid in full)**, **sold out / delivered**, or **already sent to a workshop product**. Orders linked by this feature can still be unlinked.
- **Due soon**: delivered orders are listed under "🚚 Delivered" with one 💰 symbol beside the date. Tapping it posts the order to the **Paid in full** group topic (from the admin's own Telegram account); if it is not paid in full the post also shows total, advance and **remaining**. It does not mark the order paid in full.
- Files: `server.js`, `workshop.js`, `public/orderview.html`, `public/due.html`.

## v356 — Link an order to a product even when it is not confirmed
- 🔗 Link now also works for **Pending** and **Follow-up** orders (the button and the list badge show for every order except Rejected). A **Rejected** order still cannot be linked.
- A linked product is reserved for the order; it becomes Sold Out when delivered, as before.
- Files: `workshop.js`, `public/orderview.html`.

## v355 — Month end makes a PDF: sold models % and material use %
- **Month end · Start from ZERO** now builds a PDF from the finishing month **before** clearing it: if the PDF cannot be made, nothing is cleared (like the backup).
- Page 1: totals, sold-out share by product type, biggest material in each group.
- **A section for every product type** (Shoe Shelf, Console Table …): sold models by % of that type, and the material of the sold pieces by %.
- **Material use**: every material in its own block — % of the cuts inside its group and unit (units are never added together), cuts, added, balance now, low-stock flag. Reverted cuts are not counted.
- The PDF is saved in `data/month-reports/` and sent to the admin's Telegram chat with the bot. Owner API: `GET /api/month/reports` (list), `GET /api/month/report/<file>` (download).
- New dependency `pdfkit` (run `npm install`). Letters that are not Latin (e.g. Amharic) show as "?" in the PDF.
- Files: `monthreport.js` (new), `server.js`, `package.json`, `public/workshop.html`, `public/reports.html`.

## v354 — Delivered linked order product → Sold Out
- When a product that was linked to a confirmed order (v353 🔗) is marked **Delivered** (driver ✅ Delivered button, mini app, bundle, or own delivery), it becomes **Sold Out** to that order's customer, and the customer's info is updated (status Customer, last conversation).
- Only products linked from the order screen are affected, and only when they are finished and In Stock. A failure here never stops the delivery. A sold product can no longer be unlinked.
- Files: `driver.js`, `server.js`.

## v353 — Confirmed order → link to a product in Stock / Finishing / Workshop, and the product takes the order's info
- Orders → open a **Confirmed** order → **🔗 Link to Stock / Workshop product** (confirmed orders with no product show a blue "link to a product" badge in the list).
- Choose from **In stock · In finishing · In workshop** (best matches first; products already assigned to another order or sold are not listed). You see what will change (measurement, material, color, handle, note — untick what you do not want), then **Link & update product**.
- The product becomes an ORDER product with the order's ID (so Driver / Delivery follow it), the order now shows the product's stage, and the product's Workshop / Finishing post and driver post are edited. A Telegram post shared with other pieces is left as it was (the siblings are never changed).
- **↩ Unlink** puts the old info back. Linking needs the Workshop section and the "order" right; view-only admins can only look. Only after the customer CONFIRMED.
- Files: `reports.js` (wsLinkOrder, wsUnlinkOrder), `workshop.js` (`/api/workshop/order-link/:id`, `/order-link`, `/order-unlink`), `server.js` (pieces carry their id), `public/orderview.html`.

## v352 — Edit a product once → it changes everywhere
- Products → ✏️ Edit now also updates the **driver group post** (when the AMBAR bot made it and the product is still on the way), and the **QR Labels** list uses the product's own color / material. Stock view, Delivery, Driver, Reports, Google Sheet backup, Workshop and Finishing posts already followed the edit.
- Not changeable by the app: posts made from an admin's own Telegram account (Telegram only lets the sender edit them) and messages already sent to customers.
- Files: `driver.js`, `workshop.js`, `server.js`, `qrlabels.js`.


## v351 — Stock view: select & share photos · Delivery: readymade sold outs · Material: rejected history
- **Stock view (Home)**: new **☑ Select** button. Tick products (or Select all) → **📤 Share**. Pick customers (or type @usernames), add an optional message once. Every product is sent as its **own message**: one photo with Product ID, type, **measurement**, handle, color, material and shoe capacity (text only if there is no photo). Sent from the admin's OWN Telegram account, never the bot. Max 20 products / 10 customers per send. A product's detail sheet also has **Share this product**.
- **Delivery page**: readymade **Sold out** products are listed by delivery type (Express / Economy / Own) with a 🛋 Sold out badge and a new **Sold out** filter; send to driver, change type (+ fee) and mark delivered work for them too. Sold products with no delivery chosen show ⚠️ Delivery not chosen.
- **Material → 🕘 Add / Cut history**: new **❌ Rejected** filter; rejected cut / add / edit requests also appear in All (who asked, who rejected, when, reason). Main admin sees all, other admins their own. "Recently decided" now includes cuts. Request times are shown as plain date + time.
- Files: `workshop.js`, `server.js`, `driver.js`, `reports.js`, `material.js`, `public/home.html`, `public/delivery.html`, `public/material.html`.


## v350 — Call / Text now works inside Telegram (opens the phone browser); Copy number added

## v349 — Material: Add / Cut history

## v348 — Tap a phone number in any section → Call or Text
- New `public/phone.js`, loaded on every page.

## v347 — Due soon: Call and Text directly, no redirect

## v346 — Due soon: open the order, call or text; confirmed orders stay confirmed when edited

## v345 — Backup button removed; Due soon is a small ⏰ icon at the top
- Files: `public/home.html`, `public/orderview.html`, `server.js`, `ratings.js`.

## v344 — 💾 Backup my data
- Main admin button on Home: orders, customers and ratings sent as one file to the private bot chat.
- Files: `server.js`, `ratings.js`, `public/home.html`.

## v343 — ⏰ Due soon page
- Late orders and orders due in the next 3 days. Link on Home and Orders.
- Files: `public/due.html`, `public/home.html`, `public/orderview.html`, `server.js`, `driver.js`.

## v342 — No "Paid in full" message in the workshop group
- Files: `server.js`.

## v341 — Every order sits in the month of its Order Date
- New function `moveOrdersToTheirMonth` to run by hand in Apps Script (v98).
- Date cells with an Ethiopian year are read as Ethiopian.

## v340 — Quick → Google Sheet opens the sheet directly
- Opens the sheet at once instead of the setup page; the sheet link is remembered after a restart.
- Files: `server.js`, `public/app.js`, pages (app.js?v=255).

## v339 — Orders sit in their own month tab
- Order rows in the wrong month tab are moved to the right one (by Order Date, else Created At).
- Paste the new `google-sheet-script.gs` (v97) and deploy a New version.

## v338 — Rating: a new order no longer shows an old order's rating
- Order numbers reused after deleting / erasing orders picked up the old rating. Old ratings are now kept separately as history.
- Files: `ratings.js`.

## v337 — Customers Data: a table for every Ethiopian month
- New tabs `Customers · <Month> <Year>` list the customers registered in that month. `Customers Data` still keeps everyone.
- A formatting error no longer stops a new customer from being written to the sheet.
- Paste the new `google-sheet-script.gs` (v96), deploy a New version, then Customers page → Send all to Google Sheet.
- Files: `google-sheet-script.gs`, `server.js`.

## v336 — Google Sheet · Workflow: the new month's table shows only the right products
- **Workflow · <month>** now lists: (1) products **started in this month**; (2) products from an **earlier month that are still NOT finished**; (3) products from an earlier month that were **FINISHED IN THIS MONTH** — these sit in this month's table in **ORANGE** (whole row), with a line under the Total that counts them.
- A product that was **started AND finished in an earlier month is NOT listed** in this month's table. It stays in the tab of its own month(s).
- Status words: WORKING · FINISHING (yellow, product in the Finishing stage) · FINISHED (red). The Total counts only the rows shown.
- (This replaces v333/v334: orange colour kept for the finished-this-month rows, the "hide" rule applies only to products finished before this month.)
- **You must update the script in the Google Sheet:** paste the new `reports-sheet-script.gs` (version `reports-25`), Save, Deploy → Manage deployments → ✏ → Version: New version → Deploy, then press the app's backup button once.
- Files: `reports-sheet-script.gs`.

## v335 — Google Sheet · Workflow: products in the Finishing stage show the status FINISHING
- In **Workflow · <month>** the **Status** column now has three values: **WORKING** (in the workshop), **FINISHING** (the product is in the Finishing stage — yellow, bold) and **FINISHED** (in Stock, red row as before). The drop-down in that column has the three values too.
- The Excel/CSV export of Reports → Workflow uses the same three words.
- **You must update the script in the Google Sheet:** paste the new `reports-sheet-script.gs` (version `reports-24`), Save, Deploy → Manage deployments → ✏ → Version: New version → Deploy, then press the app's backup button once.
- Files: `reports-sheet-script.gs`, `public/reports.html`.

## v334 — Google Sheet · Workflow: last month's products finished this month are removed from this month's table
- In **Workflow · <month>**, a product that was **started in an EARLIER month and FINISHED in this month** is **no longer listed** in this month's table. It stays in the tab of the month it was started in. The Total and the numbering of this month's table count only the rows that are shown.
- Everything else is unchanged: products started this month (working or finished), products from earlier months that are still **WORKING**, and products finished in an earlier month stay as before (red FINISHED / black WORKING). The Stock tab is unchanged.
- **You must update the script in the Google Sheet:** Extensions → Apps Script → replace everything with the new `reports-sheet-script.gs` → Save → Deploy → Manage deployments → ✏ → Version: New version → Deploy (script version `reports-23`). Then press the app's backup button once so the tabs are redrawn.
- Files: `reports-sheet-script.gs`. (This replaces the short-lived v333 orange-colour idea.)

## v332 — Products ✏️ Edit now also changes the Workshop and Finishing posts
- When you change a product's **photo or details** on **Products → ✏️ Edit**, the post of that product in the **Workshop group** and/or the **Finishing group** is **edited in place** in Telegram (new picture, new text, the ✅ button stays) — the same thing Workshop → ✏️ Edit already did the other way round. Both directions now stay in step.
- Only posts where the product is still **waiting** (not finished yet) are updated. A post is shared by all pieces of its batch, so the other pieces of that batch get the same details too.
- If Telegram refuses (post deleted, bot removed) the product edit is still saved and a warning tells you which post was not updated.
- Files: `workshop.js` (`/api/products/edit` + new `syncPostsFromProduct`).

## v331 — Driver section: layout fix
- The product rows in **Home → 🚚 Driver** are fixed: the **📅 date · 🕒 Departs · 🏁 Arrives** buttons and the pickup → drop-off line now sit in a full-width strip under each product (before they were squeezed into a narrow middle column).
- The action buttons (Send to driver, Delivered, Same customer) wrap neatly beside the product info.
- Date, Departs and Arrives buttons: one equal-width row of three (date · Departs · Arrives), single line each, with the pickup → drop-off line under them.
- **↩ Not delivered (undo):** a product marked ✅ Delivered by mistake can go back. Driver → ✅ Delivered tab → press **↩ Not delivered** (or open the product and press it there) → confirm. The product returns to **🚚 On the way** (if it was sent to the driver) or **⏳ Waiting** (if it was never sent), and the **disabled button in the driver group is enabled again** (✅ Delivered) so the driver can press it. A product sent in ONE message with others brings all of them back and enables the ✅ Delivered (all N) button.
- The post already written in the Delivered topic is not deleted (delete it by hand in Telegram if you want).
- Files: `driver.js` (`/api/driver/undeliver`), `public/driver.html`.
- Safety: the page's head (stylesheet) can never be painted as text on the screen.
- Files: `public/driver.html`.


## v330 — Driver: ONE customer, SEVERAL products → ONE message to the driver group
- **Home → 🚚 Driver → ⏳ Waiting**: tick the products of one customer (or press **🧺 Same customer** on one of them) → **🚚 Send N as ONE message**.
- The sheet shows the total payment, advance, delivery fee (you can change them), the remaining balance and **what the driver collects** (remaining + delivery fee), plus the delivery date, departure / arrival time, pickup and drop-off.
- The driver group gets **one album with all the photos** and **one caption**: all Product IDs · customer info (name, phone, location + map) · total payment · advance · remaining · delivery fee · to collect · schedule.
- **One ✅ Delivered (all N)** button under the album marks ALL the products delivered and posts ONE message in the Delivered topic. In the mini app, ✅ Delivered on any product of that message also delivers all of them.
- Up to 10 products per message (Telegram album limit). All products must be of the same customer and By Ambar Delivery.
- Files: `driver.js`, `public/driver.html`.


## v329c — Edit order fixes
- Fixed **"ethDate is not defined"** when pressing 💾 Save changes (server used the date helper without importing it).
- Fixed the **card preview not updating** in edit mode: changing the name (or any detail) now redraws the card preview with the order's current photo (or the new photo if you picked one).
- Files: `server.js`, `public/index.html`.


## v329b — Products: change a product READYMADE ⇄ ORDER
- **Products** (Stock / Workflow / Sold) → ✏️ Edit a product → new **🔁 Product type** selector: **READYMADE** or **ORDER** (with an optional **Order ID** when ORDER). Save changes.
- READYMADE → ORDER: the product becomes an ORDER product (not counted in the readymade stock message / Driver readymade list). ORDER → READYMADE: the order link is cleared and it is a readymade product again. Both are written in the product History ("Type changed …"), Reports and the Google Sheet follow.
- Files: `reports.js` (`wsEditProduct`), `public/products.html`.


## v329 — Edit confirmation card: change the card photo, replaced in the CROSS-CHECK COPY group AND in the customer's chat
- Press **✏️ Edit order** (on the CROSS-CHECK COPY) → choose a **new photo** (a wrong photo can be fixed) and/or change any detail → **💾 Save changes**. The confirmation card is rebuilt.
- The new card **replaces the old one in the CROSS-CHECK COPY group** (same message) and **in the customer's chat**: the customer's existing message gets the new photo and caption (no second card). The customer can answer again (Confirm / Reject / Comment).
- If Telegram has no editable customer message (very old order), the app falls back to the old way: the edited card is sent again to the customer.
- Not possible once the order is **Paid in full** (closed).
- Files: `server.js` (`replaceCustomerCard`, `PUT /api/orders/:id`), `public/index.html` (edit-mode wording).


## v328 — QR scan: a readymade product has two options — 💰 Sell now · 🆕 Order this product
- Scanning a **readymade product** label now shows two buttons. **💰 Sell now** works as before (only when the product is In stock). **🆕 Order this product** assigns the product to a customer **as an order product** — it also works when the product is **not finished yet** (still in the workshop).
- Choose the customer, price, advance, remaining balance and delivery (Self Pick Up / By Ambar · Express / Economy + fee). The app makes a normal **order** for that customer (new Order ID, added to the customer's Order id list; no card is sent to the customer) and the product becomes an **ORDER** product linked to it (Reports history: "Assigned to order …"). It is not sent to the workshop again — no second Product ID.
- An unfinished product stays in the workshop and follows the normal steps (Finished → Stock → Driver delivery). Scanning the label afterwards shows **🆕 Ordered product · order <ID>**. A product that is already sold or already assigned cannot be ordered again.
- Main admin only (like Mark as SOLD).
- Files: `qrlabels.js` (`POST /api/qr/assign`), `server.js`, `reports.js` (`wsAssignOrder`), `public/qrlabels.html`.


## v327 — Workshop: ✏️ Edit sent posts (change the photo and the message in the Telegram group)
- **Workshop → ✏️ Edit** (new tab after 📤 Sent). It lists the posts already sent to the **Workshop** and **Finishing** groups (newest first, search by Product ID / type / size, filter Workshop / Finishing). Tap one to change the **photo** (📷 Change photo — the picture is shrunk automatically), **product type, measurement, material, color, handle, capacity/seats/drawers…, order ID (order posts) and note**, then **💾 Save & update the Telegram post**.
- The message **in the group is edited in place** (no new post): the picture is replaced, the text is rebuilt in the same AMBAR FURNITURE format, and the ✅ Finished button / "left" counter stay as they were. If Telegram refuses (post deleted, bot removed) nothing else is changed and the reason is shown.
- The products in **Reports** (Products page, Workflow, Stock) get the same new details and photo, so the next Finishing post uses the corrected info. The **Product ID is never changed**.
- A post that was sent without a photo gets a new post with the photo and the old one is removed (Telegram cannot add a photo to a text message).
- Note: the workshop cards are posted by the AMBAR bot (needed for the ✅ button for every member), so the bot edits them; the bot must still be an admin of the group. Permission: same as ordering to the workshop (Manage Admins → Section access → Workshop → order).
- Files: `workshop.js` (`GET /api/workshop/posts`, `POST /api/workshop/posts/edit`), `public/workshop.html`.


## v326 — Workflow: always show which script the Google Sheet is really running
- Reports → Workflow shows a green line **☁ Google Sheet script: reports-21 ✓ up to date · last backup HH:MM**, or the red ⚠ box with the running version vs the needed version. No guessing: if the line is not green, the sheet is not running the new script.
- Checked end to end with the real code (add a product → Finished → build the sheet): the product stays in the Workflow tab as **red · FINISHED** with its finished date.
- Files: `reports.js`, `public/reports.html`.


## v325 — Home 📷 Scan QR shows for ALL admins
- The floating **📷 Scan QR** button on Home now appears for every admin (main admins, assigned admins and view-only admins), not only the main admin. It opens the same popup with the scanned label information.
- Scanning is read-only: **💰 Mark as SOLD**, the **🏷 QR Labels** tile (make / print labels, QR settings) and the customer list stay **main-admin only**; other admins just do not see those parts of the popup.
- Files: `public/home.html`, `public/qrlabels.html`, `qrlabels.js`.


## v324 — Workflow: loud warning when the Google Sheet is not in step with the app
- Reports → Workflow shows a big red **⚠ The Google Sheet is NOT up to date** box (with the exact steps and a button to the backup panel) when the sheet still runs an OLD deployed script or the last backup failed. That is the only case where the sheet can look different from the app list (finished rows red, nothing removed).
- Files: `public/reports.html`.


## v323 — Workflow: a finished product is NEVER removed, only its text turns red (app + Google Sheet)
- **App (Reports → Workflow):** the list now shows EVERY product (working, in stock, sold). Before, a product in Stock without a saved finished date was hidden. Now finished = in Stock or Sold → the row stays in place, **red**, with FINISHED · IN STOCK.
- **Google Sheet Workflow tab:** same rule. A product in Stock/Sold is always **red · FINISHED** (before, without a finished date it showed black WORKING). No row is ever filtered out by status or by month.
- Script version **reports-21**: paste it, Save, Deploy → Manage deployments → New version, then press 🧱 Rebuild the whole sheet.
- Files: `reports-sheet-script.gs`, `public/reports.html`.


## v322 — Google Sheet Workflow: the number of products never goes down until the month is done
- The app now keeps a **Workflow ledger** for the current Ethiopian month. A product that was in the app this month and is **deleted** afterwards (🗑 Delete) is still written to this month's **Workflow** tab (with its last state: black WORKING or red FINISHED + finished date), so the **Total** never decreases during the month.
- The ledger starts again by itself when the Ethiopian month changes, and after **Month end · Start from zero** (the old tabs are archived first). A product rolled back because a send to the workshop failed is not kept (it never existed).
- Script version **reports-20**: paste it, Save, Deploy → Manage deployments → New version, then press 🧱 Rebuild the whole sheet.
- Files: `reports.js`, `reports-sheet-script.gs`.


## v321 — Workflow: finished products stay IN the list, in red, with the Finished date at the end
- **App (Reports → Workflow):** one single list, oldest start first, like the Google Sheet. A product that goes to Stock is no longer moved to a separate group: it stays in the same place, **red**, with **FINISHED · IN STOCK** and its **Finished date** at the end of the row. Edit / Dates / History stay; Delete and the Finished button are hidden for finished rows.
- **Google Sheet Workflow tab:** a finished row is red from **No to Finished Date** (the date included). The Finished Date (last column) is always the full date dd/mm/yy (pink cell if finished in the same month).
- Script version **reports-19**. The app compares it with the script running in the sheet: if the sheet still runs an older deployed version, Reports → ☁ Google Sheet backup shows ⚠ with the steps. Paste → Save → Deploy → Manage deployments → New version → press 🧱 Rebuild the whole sheet.
- Files: `reports-sheet-script.gs`, `public/reports.html`.


## v320 — Rebuild the whole Google Sheet (button)
- **Reports → ☁ Google Sheet backup → 🧱 Rebuild the whole sheet.** Every **Workflow · / Stock · / Material ·** tab of every Ethiopian month is redrawn from the app data, even if the script thinks nothing changed. Use it after pasting a new script or when a tab looks wrong.
- Workflow tabs follow the v319 rule: every product started in that month or earlier, black WORKING / red FINISHED, Total row, LAST box.
- **Archive …** tabs and your own tabs are not touched. Sold products removed by "Month end · Start from zero" stay gone, as before.
- Script version **reports-18**: paste it, Save, Deploy → Manage deployments → New version, then press **🧱 Rebuild the whole sheet**.
- **Fixed in the app:** Reports → Workflow no longer removes finished products at the next Ethiopian month. Every finished product stays under the red **✅ Finished → In Stock** group (newest first, with its finished date and IN STOCK / SOLD), so the app matches the Google Sheet. Sold products are still removed only by "Month end · Start from zero". The Workflow PDF export follows the same rule.
- Files: `reports-sheet-script.gs`, `reports.js` (new `/api/reports/backup/rebuild`), `public/reports.html`.


## v319 — Google Sheet Workflow: nothing vanishes in the new month
- Every month's **Workflow** tab now lists **every product started in that month or earlier** — it is never removed when it is finished, and never removed when a new month starts. Not finished = **black · WORKING**; finished (in Stock) = **red · FINISHED** with its **Finished date** always filled (the day number on pink when it was finished in that same month, the full date dd/mm/yy otherwise).
- Before (v192 rule) finished products were dropped from the next month's tab; that rule is removed for Workflow.
- Stock and Material tabs are unchanged.
- Script version **reports-17**: paste it, Save, Deploy → Manage deployments → New version, then 🔄 Back up now.
- Files: `reports-sheet-script.gs`.


## v318 — Google Sheet Workflow: red = finished (in Stock) · black = not finished, in every month tab
- Workflow tab now follows ONE rule, like your reference sheet: a product that is **finished (moved to Stock) is shown in RED** (No … Status red, FINISHED, pink Finished-date cell) and a product **not finished is BLACK (WORKING)**. A product is never removed from the month it was started in, even when it is finished in a later month (before, such a row turned back to black WORKING in the old month's tab).
- A new month's Workflow tab lists the products still WORKING from before plus everything started or finished in that month (finished ones red until the month is done).
- Layout unchanged (title, header, Total row, LAST box, dropdowns). Script version **reports-16** — paste it, Save, Deploy → Manage deployments → New version.
- Files: `reports-sheet-script.gs`.


## v317 — Google Sheet: tell the admin when the sheet runs an OLD script · safer Workflow rows
- The Google script in the sheet runs the **last DEPLOYED version**, not the text you pasted. If it was pasted but not deployed as a **New version**, the sheet keeps the old behaviour (finished products missing from Workflow / no red). The app now checks the script version after every backup and, if it is older than the bundled `reports-sheet-script.gs`, shows **⚠ Last backup failed** with the exact steps (Reports → ☁ Google Sheet backup).
- The script (now **reports-15**) no longer stops if a product has no start date, so one bad record can never freeze the whole sheet.
- Checked with a simulation of the real script: a finished product stays in the month's **Workflow** tab with the whole row red (FINISHED + date) AND is in the **Stock** tab; the next month's Workflow tab lists only products still working.
- Files: `reports.js`, `reports-sheet-script.gs`.


## v316 — Google Sheet Workflow: a finished product stays in the month's Workflow tab (red) until the month is done
- **Fixed:** a product STARTED in an earlier month and FINISHED in the current month was dropped from the current month's **Workflow** sheet at the moment it was finished. It now stays in that month's Workflow tab with the whole row in **red** (FINISHED + finished date) until the month ends; the next month's tab no longer lists it. (Products started and finished in the same month already stayed.)
- Reports → Workflow in the mini app is unchanged: products finished this month stay under **✅ Finished → In Stock** in red until the Ethiopian month ends.
- **You must paste the new `reports-sheet-script.gs` (script version reports-14) into the reports Google Sheet's Apps Script, save, and Deploy → Manage deployments → New version.** Then the tabs rebuild by themselves.
- Files: `reports-sheet-script.gs`.


## v315 — Products: ✏️ Edit photo & details (Stock and every other tab)
- Every product on **Products** now has **✏️ Edit** (on the card and inside the product's detail sheet): change the **photo** (📷 Change photo / Remove photo) and the **details** — model, product type, measurement, material, color, handle type, shoe capacity and note. Works for Workshop, Finishing, Stock and Sold products.
- The **Product ID never changes**. The change is saved at once in Reports, the Stock view, the daily Stock → Telegram message and the Google Sheet backup, and it is written in the product's history.
- Who can: every admin who has the Products section and is not view-only.
- Files: `reports.js` (new `wsEditProduct`), `workshop.js` (new `/api/products/edit`), `public/products.html`.


## v314 — Reply "done" to a Workshop / Finishing post to finish it (any member, no button needed)
- Under the product ID every Workshop and Finishing post now says **↩️ Reply “done” to this post to mark it finished**. Any member of the group replies **done** (also finished · ✅ · ተጠናቀቀ) to the post → the post is finished (Workshop → Finishing, Finishing → In Stock), the group post is updated and the bot answers under the reply. It finishes ALL waiting pieces of that post. Works even when a member's Telegram shows neither the ✅ button nor the tap link.
- The ✅ button and the tap link stay.
- Files: `workshop.js`, `server.js`.


## v313 — Workshop / Finishing posts: a tap-link under every post for members who do not see the ✅ button
- Every Workshop and Finishing post now ends with **👉 Tap here if the ✅ button is not shown**. Any member taps it, the AMBAR bot opens, Start is pressed, and the post is finished (Workshop → Finishing, Finishing → In Stock) and its message in the group is updated. It finishes ALL waiting pieces of that post. The link is plain text, so it is visible to everyone.
- The ✅ button stays as it was. The post's message id is now saved so the group message can be updated.
- Files: `workshop.js`, `server.js`.


## v312 — Finishing group: current group always used · real button test
- A product sent to Finishing now goes to the **CURRENT Finishing group** chosen on the Workshop page. Before, a post could still go to the Finishing group saved with the order at the time (an old choice), where members did not have the bot or the button.
- **▶ Test** for the Workshop and Finishing groups now posts the real thing: a message from the AMBAR bot with the ✅ button, and warns when the bot is not an admin of that group. Ask a non-admin member to confirm they see it.
- File: `workshop.js`.


## v311 — Workshop / Finishing posts: back to the old ✅ button on the card
- The Workshop and Finishing group posts are again posted by the AMBAR bot with the **✅ Finished product** / **✅ Finished** button on the card itself (as before v309). Every member of the group sees it and can press it; nothing limits it to admins. The bot must be in the group (best: admin).
- Kept from v309/v310: members can press from the Products page, a failed press is always answered, and hold-and-move for materials.


## v310 — Material: hold & move a material to a new place · the Google Sheet follows
- On the **Material** page, hold a material (⠿) for a moment and drag it to a new place — inside its table or into the other table (an empty table shows a drop spot). Works with a finger and a mouse; not while a search is typed.
- The new order is saved on the server and the **Google Sheet backup is refreshed** (the Material tables in the sheet use the same order). Reports and the Telegram material lists show the same order.
- Who can: the main admin and every admin who has ✏️ Edit in Material (it never changes any quantity, so it needs no confirmation).
- Files: `material.js` (new `/api/material/arrange`), `public/material.html`.


## v309 — 🔴 Finished buttons: red, for every member, never dead
- The Telegram buttons in the **Workshop** and **Finishing** groups are now **🔴 Finished product** and **🔴 Finished** (red button; older Telegram versions show the red circle). Every member of the group can press them, exactly as before; the piece picker (☑️ / Select all / ✅ Done / ↩ Back) is unchanged.
- If a press fails for any reason, Telegram now always answers ("Something went wrong. Press the button again.") instead of looking dead.
- **Products page:** the ✅ Finished → Finishing (Workshop tab) and ✅ Finished → Stock (Finishing tab) buttons, with select-all, now work for **every member who can open Products, also view-only members**, and no longer depend on the per-admin "Move Workshop → Stock" right. Back, Sold, Restock and Delete keep their rights.
- **Topic groups:** the product card is posted from the admin's **own Telegram account** (never the bot), and the AMBAR bot adds a short message with the **🔴 Finished** button **right under it, in the same topic**, so every member sees it. If the own account is not connected, the bot posts the card with the button on it. The button message updates (waiting / finished) when pieces are finished. The bot must be a member (best: admin) of the group.
- Files: `workshop.js`, `server.js`, `public/products.html`.


## v308 — Workshop: product type "Gadgets"
- **Gadgets** is now a product type in Workshop → Standard / Custom (between Mirror and Other). It has its own Product ID prefix (**GD1A, GD2A …**), a free **Detail** field, and its products go to the **GADGETS** category in Reports.
- Files: `workshop.js`, `reports.js`.

## v307 — Products: the Finished buttons are visible to every member
- On **Products**, the **✅ Finished → Finishing** button (Workshop tab) and the **✅ Finished → Stock** button (Finishing tab), with select-all / bulk and ↩ Back, were hidden from members who did not have the Workshop or Reports section. They now show for **every member who can open Products** (view-only members still only look). The main admin's per-admin rights (Manage Admins) are still applied when a button is pressed.
- The ✅ Finished buttons on the Telegram posts in the Workshop / Finishing groups were already pressable by every group member (unchanged).
- File: `public/products.html`.

## v306 — Telegram Groups: visible to every admin, changes wait for the main admin
- The **Telegram Groups** section on Home (Order confirmation · Customer rating · Paid in full topic · Confirmed / Rejected topic) is now shown to **every admin**.
- **Main admin** (and an admin switched on in Manage Admins → Telegram groups): changes work at once, as before. They also see **🔔 Waiting for your confirmation** with ✅ Confirm / ✖ Reject.
- **Any other admin**: opens the page, chooses a group / topic (or pastes a link) and presses **📨 Send to the main admin** (or **Ask to remove**). Nothing changes until the main admin confirms; the requester sees the request under **🕓 Waiting for the main admin** and can cancel it. Home shows "🔔 N waiting…".
- Paid / Confirmed-Rejected / Rating topics are posted from the **confirming main admin's own Telegram account** (never the bot), so that account must be connected when confirming.
- Send test and Create new topic stay main-admin only. View-only admins can look only.
- Files: `server.js`, `public/groups.html`, `public/home.html`.

## v305 — Workshop: choose the photo when you order
- When a saved model has **several photos**, the ➕ Prepare / ✏️ Edit sheet now shows them all under the product: tap the one you want (✓ marks it). The big picture on top follows your choice, the Review screen shows it, and **that photo** goes to the workshop group and onto the created products. One photo only = nothing changes. If you don't choose, the main (first) photo is used.
- Files: `public/workshop.html`, `workshop.js`.

## v304 — Home: floating 📷 Scan QR symbol
- Home has a round **📷 Scan QR** symbol (symbol only, no text) for the main admin (same people who see QR Labels). Tap = the same scan as **QR Labels → Scan QR** (Telegram scanner → camera → paste link).
- The scanned label opens in a **popup** (same information and 💰 Mark as SOLD as the QR Labels page). ✕ or tapping outside closes it; "Scan another" scans again.
- **Drag it anywhere** with your finger; the place is remembered on that phone. Dragging it does not trigger the page's swipe between tabs.
- Files: `public/home.html`, `public/qrlabels.html`.

## v303c — Order Google Sheet: the newest order is always on top
- The month tab is now re-sorted **after every save** (new order or update), newest first by Created At, and by ID when two orders share the same second. A tab that was sorted by hand fixes itself at the next update; Start New Month also sorts the tab.
- **Update the Google Sheet script** (paste the new `google-sheet-script.gs` → Deploy → Manage deployments → ✏ → New version → Deploy). Script version is now **v95**.
- Files: `google-sheet-script.gs`, `server.js`.

## v303b — Order Google Sheet: the new month starts by itself
- When the Ethiopian month changes, the **order Google Sheet creates the new month tab automatically** (checked every 15 minutes, and once after each restart). Pressing "Start New Month" is no longer needed (the button still works).
- Not touched: the Stock / Material / Workflow report sheet (it already makes its own new-month tabs) and the Customer ID sheet (Customers Data).
- File: `server.js`.

## v303 — Material: the OAK table is back + change a material's Table in ✏️ Edit
- **✏️ Edit** now has a **Table** choice, so a material can be moved between tables (e.g. OAK & NORMAL MDF ↔ LAMINATE, PLYWOOD & OTHERS). Other admins' table changes wait for the main admin's approval like the other edits (shown as "Table: A → B"), and the move is posted in the group topic.
- The **Table** choice when adding a material now always offers both standard tables: **OAK & NORMAL MDF** and **LAMINATE, PLYWOOD & OTHERS** (before, an empty OAK table was hidden, so only the laminate table could be chosen). **Start from 0** now keeps both tables too.
- Files: `reports.js`, `material.js`, `public/material.html`.

## v302 — "Erase QR & Orders view": one button, one time
- New red button **🧹 Erase QR & Orders view** in **Home → Administration** (also at the top of QR Labels and Orders view). Main admin only. Type **ERASE** to confirm.
- Erases **every order** in Orders view and **all QR Labels data** (printed/unprinted marks, label descriptions). A backup of both is saved first (server + Supabase); if it fails nothing is erased. Kept: Customer ID list, greeting, rating, story, products, stock, workshop, admins, groups.
- After it runs the button disappears on every page for good. A small line explains why when it is not shown (already used / main admin only).
- Files: `server.js` (`/api/erase-qr-orders`, `/state`), `qrlabels.js`, `public/startnew.js`, `public/home.html`, `public/qrlabels.html`, `public/orderview.html`.

## v300 — "Start all new" button inside QR Labels and Orders view
- **QR Labels** and **Orders view** now show a red **🧹 Start all new** card at the top (main admin only). It is the same one-time erase as Home → Administration (same backup-first, same type-START confirmation).
- After it is used the button disappears from every page (QR Labels, Orders view and Home); the page reloads clean when you tap Close.
- v300b: if the button is not shown, a small line now says why (already used / main admin only / not deployed).
- Home → Administration: the existing **Start all new** tile now also shows a line saying why it is hidden (already used / main admin only).
- Files: new `public/startnew.js`, `public/home.html`, `public/qrlabels.html`, `public/orderview.html`.

## v299 — Scan a readymade label → fill the sale details
- When the scanned label is a **readymade product** (not an order), the Scan page shows a form before **💰 Mark as SOLD**: **Customer** (search by name / phone / ID — required), **Product price**, **Advance**, **Remaining balance** (filled automatically, can be changed), **Delivery** (Self Pick Up · By Ambar Express · By Ambar Economy) and the **Delivery fee** for Ambar delivery.
- It is saved exactly like the Sold Out button elsewhere: product → Sold Out, customer's info updated, delivery choice and amounts go to the Driver section. Order labels still sell with one tap (the customer is already known).
- Files: `qrlabels.js` (`POST /api/qr/sold` takes customer, pay, delivery; new `GET /api/qr/customers`), `public/qrlabels.html`, `server.js`.

## v298 — QR Labels: 📷 Scan QR → 💰 Mark as SOLD · Collection message shows just the class name
- **QR Labels → 📷 Scan QR** (main admin only). It opens Telegram's own QR scanner (or the phone camera / Paste link where that is not available). The scanned label opens with its full customer · order · product information.
- If the product is **In stock**, the page shows **💰 Mark as SOLD** (asks to confirm). It does the same as the Sold Out button in the stock group: In Stock → Sold Out, recorded with the admin's name and the Ethiopian date/time. Already sold / still in the workshop / no Product ID yet are shown clearly and cannot be sold twice.
- **Photo Collections → Send message to customers:** the class line is now just **Premium** (or Luxury, High quality, Budget, Cheap / Affordable) — no 💎 and no "Class 2 ·".
- Files: `qrlabels.js` (new `POST /api/qr/sold`; `/api/qr/scan` also accepts the full link), `public/qrlabels.html`, `collections.js`.

## v297 — Start all new also erases Photo Collections
- **Home → Administration → Start all new** now erases everything except Customer Order Confirmation, Customer ID, First Greeting, Customer Rating and Weekly Story (plus admins, Telegram groups and the Google Sheet link, which the app needs to keep working). New in this version: **Photo Collections** (photos, groups, product details) are erased too. The backup saved first includes them, and **Restore** brings them back. The photo files stay on the server for that restore.
- Files: `collections.js`, `server.js`, `public/home.html`.

## v296 — Workshop message: bold labels, plain values
- Material: / Color: / Handle: / Capacity: (or Seats:, Drawers: …) are bold; their values (MDF, Full white, Steel handle, 45 pairs) are not.
- File: `workshop.js`.

## v295 — Workshop message: plain details, “Measurement:”, spelling fixed
- Material / Color / Handle / extra-detail lines are no longer bold (Product and Measurement stay bold). The header is now **Measurement:**. A blank line separates the details from the 📝 note.
- Common spelling mistakes in Material, Color, Handle, the extra detail and Product are corrected in the message (handel → handle, whit → white, steal → steel …). The Note is never changed.
- File: `workshop.js`.

## v294 — See & edit the workshop message before sending · a layout for every product type
- **Prepare for the workshop** now ends with **👁 Workshop message — preview**: the exact message the workshop will get (IDs, Qty, Product, Measurement L/W/H, bold details). It updates live while you change measurements, quantities, capacity/seats…, material, colour, handle or note — that is how you edit the layout.
- **Review all products:** every product has **👁 See the workshop message** (opens the real message for each measurement) and **✏️ Edit layout / details**.
- **Every product type has its own extra detail** (was Shoe Shelf only): Shoe Shelf 👟 Capacity · Dining Table 🪑 Seats · Coffee / Center / Console Table Top · Chest Drawer 🗄 Drawers · TV Stand 📺 TV size · Wardrobe 🚪 Doors · Bed 🛏 Mattress · Sofa 🛋 Seats · Cabinet 🚪 Doors · Mirror 🪞 Frame — with quick choices, in the add/edit product form, the prepare cards, product lists and all workshop messages. (Stored in the same `capacity` field, so old products keep working.)
- Files: `workshop.js` (new route `POST /api/workshop/catalog/preview`), `public/workshop.html`.

## v293 — Workshop message: Product + Measurement lines
- `Type:` is now **bold `Product: Shoe Shelf`**; **Measurement** is bold and shown as L-120 cm / W-35 cm / H-125 cm on separate lines (a measurement that is not three numbers stays on one line).
- File: `workshop.js`.

## v292 — Workshop message: new arrangement
- Order: IDs (one per line) · `Qty  #N` · Type · Measurement · **bold** Material / Color / Handle / Capacity · a dashed line · ⏳ Waiting / 🎨 Sent to Finishing · Sent by.
- File: `workshop.js`.

## v291 — Workshop “Prepare for the workshop”: tidy measurement cards (before sending)
- Each measurement is now one card: **☑ Send** checkbox + measurement on top; **👟 Shoe capacity (pairs)** (Shoe Shelf) and **Quantity** below, with labels. Ticking Send sets quantity 1, unticking sets 0; typing a quantity ticks/unticks the box. Drag ⠿ to arrange still works.
- File: `public/workshop.html`.

## v290 — Workshop message: one Product ID per line
- The Workshop / Finishing post now lists each Product ID on its own line, then `quantity = N` (instead of `ID, ID, ID · ×N`). More than 15 IDs show the first 15 and “… +N more”; the Waiting line still lists all.
- File: `workshop.js`.

## v289 — Choose watermark: order card (after Send) and Collections
- **Order card:** after you tap **Send** (new order and edit), a small box asks **Send WITH watermark** or **Send WITHOUT watermark** (or Cancel). The last choice is marked “last used”. The preview and the design gallery still show the watermark.
- **Collections → Add photos:** new **💧 Add AMBAR FURNITURE watermark** checkbox (untick = no watermark) and **6 watermark styles** with a live preview: Top pill · Bottom pill · Corner badge · Side line (vertical) · Soft center diagonal · Fine pattern. Remembered on the device. Applies to photos added from now on.
- Files: `public/index.html`, `public/collections.html`.

## v288 — 100 order-card designs · modern AMBAR FURNITURE watermark
- The **Order card design** gallery grows from 30 to **100 designs** (20 in each of the 5 groups: ✨ Classic & Elegant · 🖼 Photo first · 📋 Clear & structured · 🧭 Modern layouts · 🎨 Bold & creative). 70 new designs reuse the 30 layouts with **35 new modern colour themes** (Nordic Ink, Matte Black, Arctic Steel, Oak & Cream, Cobalt Pop, Teal Luxe, Royal Navy Gold, Espresso Cream …). The gallery still shows a real mini-picture of every design.
- **Every card now carries a modern AMBAR FURNITURE watermark**: a large, soft diagonal lockup (text only, no logo mark: spaced AMBAR / FURNITURE) over a fine diagonal pattern, light enough to keep all text readable. It is applied in one place (`makeCard`), so it appears on the live preview, gallery thumbnails and the card sent to the customer, in all 100 designs.
- Big watermark text made fainter.
- Repeated pattern now reads “AMBAR FURNITURE” (one clean phrase per tile).
- **Collections:** every NEW photo gets ONE modern watermark at the top (soft dark fade, frosted pill with gold dot · AMBAR | FURNITURE, gold glow line) — no overall watermark. Burned in when uploading; photos added before this update are unchanged.
- Files: `public/index.html`, `public/collections.html`.

## v287 — 30 order-card designs with 30 DIFFERENT layouts (not just colours)
- Every one of the 30 designs now has its **own structure**. Kept from before: Classic, Hero photo, Info boxes, Magazine, Receipt, Photo + tiles, Elegant dark. **23 new:** Minimal (serif) · Framed (picture frame + museum plate) · Arch · Glass (blurred photo + frosted panel) · Polaroid · Round photo · Paper stack · Diagonal · Invoice (grid table) · Dashboard (separate info cards) · Ticket (tear-off stub + barcode) · Side band · Side photo · Timeline · Side tabs · Chips · Calendar (delivery date as a calendar tile) · Neon · Bold (giant order number) · Ribbon · Color blocks · Waves · Hang tag.
- **Gallery now shows a real mini-picture of every design** (drawn the first time you open it, then remembered), grouped: ✨ Classic & Elegant · 🖼 Photo first · 📋 Clear & structured · 🧭 Modern layouts · 🎨 Bold & creative.
- The whole product photo is still shown (never cropped) in every design. Designs 1–7 keep their numbers, so the remembered choice still works (old 8–10 were colour copies and are replaced).
- File: `public/index.html`.

## v286 — 30 order-card designs · modern design gallery
- The **Order card design** list grows from 10 to **30 designs**, in 5 levels of 6: 👑 Luxury · 💎 Premium · 🏅 High quality · 🪙 Budget · 🏷 Affordable. Each design = one of the 7 layouts + its own colours (20 new colour themes, e.g. Champagne Noir, Emerald Gold, Burgundy Gold, Sapphire Ice, Graphite Copper, Walnut, Sage Linen, Sunset Coral, Denim Blue, Sky Light, Lavender Mist, Citrus Fresh).
- **New modern chooser:** the plain dropdown is replaced by one clean card showing the chosen design; tap it to open a slide-up **gallery** with colour mini-previews of all 30 designs, grouped by level, with a green tick on the selected one. The live card preview and the small enlargeable thumbnail still update at once.
- Designs 1–10 keep the same numbers and look, so the remembered choice on each device still works. Nothing else changed.
- File: `public/index.html`.

## v285 — Cards take the photo's own shape
- On all 10 designs the photo frame now **follows the shape of the product photo** (tall, wide or square): no empty bars and no cropping. The text below moves up or down to match, and shrinks to fit when the photo is tall.
- Design 1 (Classic) keeps its old size for a tall photo; a wide photo now gets a shorter frame, which gives the details more room.
- File: `public/index.html`.

## v284 — The whole product photo on every card
- All 10 card designs now show the **entire product photo, never cropped** (tall, wide or square). The photo is fitted inside its frame over a soft blurred copy of itself, so there are no empty bars. (Design 1 Classic already showed the full photo.)
- File: `public/index.html`.

## v283 — The big “Card Preview” now shows the real card in the chosen design
- Changing the **Order card design** now also changes the big **Card Preview** on the page (it shows the exact card image that will be sent, in the chosen layout and colours). It refreshes while you type or change the photo. Not used in edit mode (the old HTML preview stays there).
- File: `public/index.html`.

## v282 — One compact “Order card design” chooser (10 designs) with a live preview, placed last
- The two dropdowns (layout + “Color design (grouped by level)”) are replaced by ONE small section **🎴 Order card design** with **10 ready-made designs** (each is a layout + its colours): 1 Classic (the old basic layout) · 2 Hero Black & Gold · 3 Boxes Midnight Blue · 4 Magazine Forest · 5 Receipt Terracotta · 6 Tiles Fresh Mint · 7 Elegant Royal Gold · 8 Boxes Warm Terracotta · 9 Hero Deep Plum · 10 Magazine Ocean Teal.
- It sits at the end of the form, right before **📤 Send to customer**, and shows a **small live card preview** that refreshes when the design (or the photo) changes; tap it to see it bigger. Default = 1 Classic; the last choice is remembered on the device.
- File: `public/index.html`.

## v281 — “📤 Send to customer” checkbox · 7 order-card layouts
- **New order → “📤 Send to customer”** (above the Create button), **checked every time**. Unchecked → the card is NOT delivered to the customer; it only goes to the order group (the order is saved, the answer says so). Server: `sendToCustomer` field (missing = send, as before).
- **Order card layout** (new dropdown, next to the colour design): **Basic (classic layout)** = the old card, kept as the default · **Hero photo** · **Info boxes** · **Magazine** · **Receipt** · **Photo + tiles** · **Elegant dark**. All 7 work with all 10 colour designs; the last layout choice is remembered on the device.
- Files: `server.js`, `public/index.html`.

## v280 — Simpler customer message · order-card designs by level · Select from Collection
- **Collections → customer message:** simpler and cleaner — AMBAR FURNITURE line · your text · per product: name, Class line (👑 Class 1 · Luxury … 🏷 Class 5 · Cheap / Affordable) and tidy “▪ Label — value” lines (price only when ticked). No level bars, dividers or closing line.
- **New order → “Order card design (grouped by level)”:** 10 designs the admin chooses from for the order card sent to the customer — 👑 Luxury (Royal Gold, Black & Gold) · 💎 Premium (Midnight Blue, Deep Plum) · 🏅 High quality (Classic Ambar = default, Forest Green) · 🪙 Budget (Warm Terracotta, Ocean Teal) · 🏷 Affordable (Clean Slate, Fresh Mint). Colour preview strip; the last choice is remembered on this device.
- **New order → Product Photo → “🖼 Select from Collection”:** pick up to 8 photos from Photo Collections; they fill the Product Photo field like photos from the phone.
- Nothing else changed. Files: `collections.js`, `public/index.html`.

## v279 — Collections: professional customer message with a Class badge
- The message sent under the photos is now a styled card: **✦ AMBAR FURNITURE ✦** header · your own text · one block per product · closing line.
- **Class badge:** 👑 CLASS 1 · LUXURY ▰▰▰▰▰ Finest finish · 💎 CLASS 2 · PREMIUM ▰▰▰▰▱ Superior quality · 🏅 CLASS 3 · HIGH QUALITY ▰▰▰▱▱ Built to last · 🪙 CLASS 4 · BUDGET ▰▰▱▱▱ Smart value · 🏷 CLASS 5 · AFFORDABLE ▰▱▱▱▱ Great price.
- Icon lines (🎨 Style · 📐 Size · 📦 Capacity · ✨ Feature · 💰 Price) with the labels of the product type; price shown as “18,000 Birr” and only when “Include the price” is ticked.
- Long messages are split between products (never in the middle of a block). Still sent from the admin's own Telegram account, never by the bot.
- File: `collections.js`.

## v278 — Photo Collections: professional, modern redesign
- New look only — no change to how it works. Warm ivory background, deep-green header with a gold logo badge, larger rounded collection tiles with soft shadows and a clear count chip, white outlined action buttons, gold selection ring, floating glass **selection bar** (Clear · Move · 🗑 · Send), bottom sheets with a grab handle and slide-up motion, clean uppercase field labels, custom dropdown arrow, focus glow on inputs, a friendly empty state, and reduced-motion support.
- File: `public/collections.html`.

## v277 — Collections: Product box removed · each product type has its own fill places
- **Add photos:** the typed **Product** box is removed. You choose the **Product type** only; the product is named after its type (this replaces the v275 product-list picker).
- **Own fill places per type:** Shoe Shelf (capacity in pairs, doors), Console Table (drawers / shelves), Chest Drawer (number of drawers), Center Table (shape), TV Stand (TV size, storage), Dining Table (table size, seats, top / legs / chairs), Coffee Table, Wardrobe (doors / sections, inside), Bed (bed size, bed type, headboard), Sofa (seats, fabric / frame), Cabinet, Mirror. The labels and examples change as soon as the type changes; other types use the general fields.
- The same labels show in the product details, in ✎ Edit details, and in the message sent to customers (e.g. “Seats: 6 seats”).
- Files: `collections.js`, `public/collections.html`.

## v276 — Workshop / Finishing post: customer orders say ORDER (not STANDARD)
- A customer order sent to the workshop now shows **🛠 WORKSHOP · ORDER** (and **🎨 FINISHING · ORDER** in the finishing group) instead of STANDARD. Standard and Custom catalog products keep their labels.
- File: `workshop.js`.

## v275 — Paid in full: workshop ORDER REMINDER, nothing to the customer · Collections use the Products selection
- **💰 Customer paid in full:** the bot **no longer sends any message to the customer** (the “Thank you sincerely for completing the full payment…” text is removed). Instead the **workshop group** gets a short **🔔 ORDER REMINDER · PAID IN FULL** (order ID, product, measurement, material / color / handle, dates). It is a plain reminder — not the standard product post: no new product, no buttons, no Workflow change. Sent once per order; the admin sees whether it was delivered.
- **Photo Collections → Add photos:** the **Product type** and typed **Product name** fields are removed. You choose the **Product** from the Products (Standard) list; its product type is used automatically. “Other…” stays as a fallback when a product is not in the list. **＋ New collection** also chooses from the Products list. Class is still required and is sent with every product.
- Files: `server.js`, `workshop.js`, `public/collections.html`.

## v274 — Payment details on the line below
- The “(remaining 28000 + delivery fee 2500)” part is now on its own line under “💵 Payment: …”.
- File: `driver.js`.

## v273 — Driver-group message wording
- “PRICE & PAYMENT” → **PAYMENT**; “Advance payment” → **Payment**; “balance” → **remaining** (e.g. 💵 Payment: 30500 Birr (remaining 28000 + delivery fee 2500)).
- File: `driver.js`.

## v272 — Collections symbol button always visible
- Removed the extra Photo Collections row. The round Collections symbol button now sits at the top-right of the Stock / Products row and is **always shown to every admin**, even when the Products (or Stock) tile is hidden for them.
- File: `public/home.html`.

## v271 — Photo Collections visible to EVERY admin
- The Collections button lived inside the **Products** tile, so an admin without Products access never saw it. Home now has its own **🖼 Photo Collections** row that every admin sees (no section switch needed). The small symbol button on the Products tile stays too.
- Access: every admin can open, browse, select and send; creating / adding / editing / deleting stays main-admin only (view-only admins cannot send).
- File: `public/home.html`.

## v270 — New collection: choose the product type
- **＋ New collection** (page and Administration → Collections) now opens a list of **product types** (Shoe Shelf, Console Table, Chest Drawer …) that do not have a collection yet — pick one and Create. **Other…** lets you type a new type. The collection starts empty.
- Files: `public/collections.html`, `collections.js`.

## v269 — Collections: symbol button · category opens (no select on the category)
- **Home → Products tile:** the Collections button is now a round **symbol-only** button (green with a gold ring, photo-stack icon), 32 px with a 46 px touch area so it is easy to tap.
- **Photo Collections page:** tapping a category (e.g. Shoe Shelf) simply **opens it**; you choose your selection inside (product circles · Select all). The select-circle and › on the category tile from v268 are removed.
- Files: `public/home.html`, `public/collections.html`.

## v268 — Collections: small Home button · tap = select the collection · create empty collections
- **Home → Products tile:** the 🖼 Collections button is now much smaller.
- **Photo Collections page:** tapping a collection now only **selects / unselects the whole collection** (it no longer opens the products). A small **›** on the tile opens its products.
- **Create a collection without any product:** Home → **Administration → Collections** (or **＋ New collection** on the page). An empty collection can get products later with Add photos, or be removed (🗑 Remove collection). Main admins only, like all edits.
- Files: `public/home.html`, `public/collections.html`, `collections.js`.

## v267 — Collections: product details + Class · Driver: extra Schedule (buy material / sorting / other)
- **Photo Collections — every product now has:** Product · **Class** · Style · Size · Capacity · Feature · Price. They are typed in the **Add photos** sheet (Product and Class are required; the class is chosen there) and can be changed later with **✎ Edit details** inside a product (main admins only). The details are shown at the top of the product.
- **Class classification:** 1 · Luxury · 2 · Premium · 3 · High quality · 4 · Budget · 5 · Cheap / Affordable. The class shows on the product card.
- **Sending:** the message under the photos lists, for each product, Product / Class / Style / Size / Capacity / Feature. **Price is sent only when “💰 Include the price in the message” is ticked** in the Send sheet. A long message is sent as normal text right after the photos (a photo caption holds only 1024 characters).
- **Driver → 📋 Schedule tab:** another schedule for the driver — **Material Purchase · Sorting & Arrangement · Other Task** — with Description, Date, **Departure time (ETD)**, **Arrival time (ETA)**, **Pickup point** and **Destination**. Save only, or send to the driver group; the post gets a **✅ Done** button (the driver or the app closes it). Saved schedules can be edited, sent again or removed.
- Files: `collections.js`, `public/collections.html`, `driver.js`, `public/driver.html`.

## v266 — Driver-group message: one "Advance payment" amount, no product specs
- The PRICE & PAYMENT part of the Telegram post now shows ONE line: **💵 Advance payment = remaining balance + delivery fee** (e.g. “10500 Birr (balance 10000 + delivery fee 500)”, or “1000 Birr (delivery fee)” when the product is fully paid). Product price, advance paid, remaining balance and the total line are no longer sent.
- Removed from the post: Measurement, Material, Color, Handle.
- File: `driver.js`.

## v265 — Driver section: same price section + schedule as Delivery
- **Driver page → Send to driver:** 💰 *Price & collection* (product price, advance, remaining balance, delivery fee, **Total to collect** = balance + delivery fee) and a *Delivery schedule* with date, **Departure time (ETD)**, **Arrival time (ETA)**, **Pickup point (origin)** and **Drop-off destination**. Arrival must be later than departure.
- Each product row now has quick buttons **📅 date · 🕒 Departs · 🏁 Arrives**, and shows the pickup → drop-off line; the product details show the same fields plus Total to collect.
- A quick save of only the date or one time no longer erases a saved arrival time, pickup point or drop-off destination.
- Files: `public/driver.html`, `driver.js`.

## v264 — Photo Collections: every admin can see it · only main admins add / edit / delete
- The 🖼 Photo Collections dot on the Home **Products** tile and the page itself now open for **every admin** (also view-only admins): they can browse collections and products, open photos, select them and use Send.
- **Add photos, ✎ Rename, ☆ Set cover, ✎ photo note, Move and 🗑 Delete** are shown and accepted for **main admins only**. For other admins those buttons are hidden, and the server refuses the same actions (403) even if called directly. View-only admins can never send (their writes are refused as everywhere else).
- Files: `collections.js`, `public/collections.html`, `public/home.html`.

## v263 — Delivery: price section + schedule with Departure / Arrival / Pickup / Drop-off
- **Send to delivery → 💰 Price & collection:** shows Product price, Advance paid, Remaining balance, Delivery fee and **Total to collect** (remaining balance + delivery fee). The driver-group message now has the same *PRICE & PAYMENT* section with the delivery fee and the total to collect on delivery.
- **Delivery schedule (date & time):** besides the date there are now **Departure time (ETD)**, **Arrival time (ETA)**, **Pickup point (origin)** and **Drop-off destination** (destination starts as the customer's location). Arrival must be later than departure. All of it is saved with ‘Save date & time only’, sent in the driver-group message (*DELIVERY SCHEDULE*), and shown on the card and in the product details.
- Files: `driver.js`, `public/delivery.html`.

## v262 — Photo Collections: choose the cover photo
- Inside a product every photo has a **☆ Set cover** button; the chosen photo (★ Cover) becomes the product's cover and shows first. The collection card uses its first product's cover.

## v261 — Photo Collections: one product = several photos
- Collection (e.g. Shoe Shelf) → shows PRODUCTS; each product is ONE cover photo that holds several photos (stack icon + count). Tap it to see all its photos; tap its circle to select them all.
- Adding photos: everything chosen in one go becomes one product (optional product name). Inside a product, Add photos adds more to the same product; ✎ Rename renames it.
- Sending: selected photos from any products go together; the message lists each product name once.
- Files: `public/collections.html`, `collections.js` (photos now carry a product group id; older photos each stay their own product).

## v260 — Photo Collections: Send sheet
- The customer list is no longer shown directly: a **Customer ID** button opens it only when pressed.
- Without it, just type @usernames in the box and send. The same box now also accepts Customer IDs (e.g. 0012), mixed with usernames.

## v259 — Photo Collections: one cover photo per collection
- Each collection is ONE cover photo card that holds several photos (stack icon + photo count). Tap it to open and see all its photos.
- Inside: select several photos, small Select all / Add photos buttons. Selection is kept when you go back, so photos from different collections can be sent together.
- No category selecting, no + signs.

## v258 — Photo Collections: one photo section
- All photos sit in ONE grid; select several photos (also across product types) and send them all in one go (up to 100 photos per send, albums of 10).
- Product types are only a small filter row — categories can no longer be selected.
- Smaller Select all / Add photos buttons.
- Add photos → choose Other → type a product name: the photos are saved under that name and it appears as its own filter (and in the type list next time). Same when moving photos.

## v257 — Photo Collections redesign
- Collections list: each product type is a modern cover-photo card (first photo), no + signs.
- Multi-select: tap the circle on a card to select a whole collection, or select photos inside; mix several collections and send.
- "Add photos" button (header and inside a collection) replaces the black +.
- Home: the Collections button on the Products tile is now a modern pill.

# AMBAR Furniture — Changelog

## v256c — Photo Collections opens from a black dot on the Home "Products" tile
- The separate "🖼 Photo Collections" row on Home is gone. Instead the **Products** tile has a round black dot with a **photo-collection icon** (not a +) on its bottom-right corner; tap it to open Photo Collections (main admins only — the dot is hidden for everyone else). Tapping the rest of the tile still opens Products.
- Files: `public/home.html`.

## v256b — Photo Collections: product cards · Add photos hidden until you tap + · send by @username
- **Collections look like product cards** (icon + product type + photo count, a round black **+** in the corner). Tap a card to open that collection; **← Collections** goes back. Photo selection is kept when you go between collections.
- **Add photos is hidden** until you tap a card's black **+** (or the **+** inside a collection). It opens a small sheet with that product type already chosen.
- **People who are not in Customer ID:** the Send sheet has a new box — type their **@usernames** (space, comma or new line between). They are found **by username only** (no phone lookup). Customers picked from Customer ID still use username or phone. A username that already belongs to a picked customer is not sent twice.
- Files: `collections.js`, `public/collections.html`.

## v256 — 🖼 Photo Collections (main admin only): photos by product type → select many → send to Telegram customers
- **New Home row "🖼 Photo Collections"** (main admins only; everyone else gets 403 and does not see the row). Page: `/collections.html`.
- **Add several photos at once** — choose the product type (Shoe Shelf, Dining Table, Sofa …) and pick many photos in one go. Each photo is shrunk in the phone first. An optional note (e.g. model and size) can be added to a batch or edited per photo (✎). Photos are grouped **by product type**: Shoe Shelf with Shoe Shelf, Dining Table with Dining Table. Type chips filter the view (All · Shoe Shelf · Dining Table …).
- **Multiple selection:** tap photos to select them (across types too), or **Select all** for a whole product type. Bottom bar: **Clear · Move** (to another product type) **· 🗑 Delete · 📤 Send**.
- **Send to Telegram customers:** the Send sheet shows the chosen photos, an optional message, and a searchable customer list with **multi-select** (Select all shown / Clear). Customers need a @username or phone in Customer ID. Photos go as **albums of up to 10**, one customer after another with a short pause (Telegram flood protection); the page shows live progress and a ✅ / ❌ result for every customer.
- **Sent from the admin's OWN Telegram account (user session) — never by the bot.** If the account is not connected, nothing is sent and the page says so.
- Limits: 600 photos stored, 40 photos and 60 customers per send. Photos are stored on the server and backed up to Supabase when connected.
- Files: `collections.js` (new), `public/collections.html` (new), `server.js` (page route + module), `public/home.html` (row).

## v255 — Customers: 👁 View order (order cards) in the customer details
- Tap a customer → in the details, if the customer **already has an order**, the order button shows **👁 View order** (with the number of orders). Tap it to see the customer's **order cards** (card picture, product, status, order ID, size, colour, date). **← Back** returns to the details; **➕ New order** makes another one.
- A customer with no order yet still shows **🧾 Make order**.
- New route `GET /api/callers/:id/orders` (same access as Customers). Files: `public/callers.html`, `server.js`.

## v255b — Rating messages are posted in the selected rating group from your own Telegram account
- **Customer rating group:** every new rating message now goes to the selected group (or topic) **from the admin's own connected Telegram account — never by the bot**. Before, the bot posted it and it was silently dropped whenever the bot was not in the group or not an admin. Choosing the group, ▶ Send test and the live connection spot also use your own account now (you must be a member of the group). A topic can be chosen or created for it, but it is not forced.
- Needs a connected Telegram account (Settings → Connect my Telegram, QR). If the rating group was chosen before this version, it keeps working; choose it again once if it says the account cannot see the group.
- Files: `server.js`, `public/groups.html`.

## v254 — QR Labels: 5 print outputs · Bold choice everywhere · cleaner look
- **Removed** the ✨ Additional features card and the QR settings description texts (the green intro and the grey hints). Old saved features are dropped automatically.
- **🖨 Print output — one button** shows the chosen output (e.g. "Standard ▾"); tap it to open the choices (output · size · copies · preview), tap again to close. **Choose 1 of 5** (remembered, used by Print, Preview and 🖼 Image): **Standard** · **Compact** (no black bars, bigger QR) · **QR only** (big QR + ID) · **Ink saver** (outlined bars, no black fill) · **Big text**. A live preview of the chosen output sits under the choice.
- **Bold on / off for every item** — every printed-label line, every scanned-page field and every section (also your own) has a **B** button. A section's B bolds / un-bolds all its fields at once. Names in the list show bold or normal as you choose. Labels printed before this version stay bold until you change them.
- **Easier to use:** QR settings show one block at a time (🧾 Order label · 🛋 Readymade label · 👁 Scanned page) with **Show all / Hide all**; the print choices (output, size, copies) are in one card; the bottom bar is simpler (count · Select all · Clear · Preview · Printed · Image · Print); selected labels are highlighted.
- **New functions:** **Copies** per label (1–50) · **Select all** / **Clear** · 👁 **Preview** before printing, with a Print button inside · 📋 **Copy link** and ↗ **Open page** on a label's detail sheet · unsaved-settings warning when leaving · on the scanned page: tap a phone number to call, tap a Telegram name to open it, **Copy link** and **Print page** buttons.
- Files: `qrlabels.js`, `public/qrlabels.html`, `public/qrview.html`, cache version `?v=254` on all pages.

## v253 — Swipe between tabs on every page (All → Pending → … and back)
- **On every page with tabs or filter chips, swipe left / right to go to the next / previous tab** — e.g. Orders view: All → Pending → Confirmed → Rejected → Follow-up, and back the other way. Also works in Customers, Stories, Products, Workshop, Reports, Delivery, Driver, Rating, Greeting and QR Labels. The content slides, a small label shows where you are going, and the active tab scrolls into view.
- **At the first / last tab on Orders, Customers or Stories, the swipe continues to the next main page** (as in v248). On other pages it only stretches a little and springs back.
- Safe by design: only real tab groups are used (every button is a tab and exactly one is active). Form choice chips (rejection reason, products of interest, text inserts, admin chips) are never touched. Vertical scrolling, sideways-scrolling rows, fields you are typing in, and open panels are left alone. Works with a finger and with a mouse drag on PC.
- A finger can now also swipe on the empty space under a short page.
- Files: `public/app.js`, cache version `?v=253` on all pages.

## v252 — Orders view: filter by Sales · product stage
- **Quick → Orders** now has a **👤 Sales** drop-down (with the number of orders for each person); the status chips count only the chosen person's orders. Sales = the customer's sales person (or who created the order).
- Every order shows the **stage of its product(s)**: 📝 Not sent to workshop yet · 🛠 In workshop · 🎨 In finishing · 📦 In stock · 🔴 Sold out (with ×N when an order has several pieces). The details sheet lists each product ID with its own stage, plus the Sales name.
- Files: `server.js` (new read-only `GET /api/orders/view`), `public/orderview.html`.

## v251 — QR settings: ✨ Additional features (many, bold) · modern look
- **New ✨ Additional features card** at the top of QR Labels → ⚙ QR settings. **➕ Add feature** adds one; **📝 Add many at once** adds a whole list (one per line; duplicates are skipped). Up to 60. Each one can be shown / hidden, arranged ▲ ▼, edited ✎, deleted 🗑 and set to **B**old with one tap.
- They show on the scanned page as a ✔ list (new section "✨ Additional features", can be hidden or moved like the other sections).
- **Bold text option** for every field / section you add yourself on the scanned page. (Printed label lines are always bold.)
- More of your own items: up to 40 fields per section (was 12) and 20 sections.
- **Modern, friendlier design:** QR Labels page (rounded cards, pill tabs, switches instead of tick boxes, bottom-sheet editor, floating Save bar) and the public scanned page (green header, soft cards).
- Files: `public/qrlabels.html`, `public/qrview.html`, `qrlabels.js`.

## v250 — Quick → Orders (view only) · Readymade list shows readymade products only
- **Quick menu has a new Orders button.** It opens a view-only list of all orders (search + Pending / Confirmed / Rejected / Follow-up filters). Tap an order to see its details: order card, product photo, customer, size, material, colour, handle, payment, delivery and comments. Nothing can be changed there. Shown to admins who have the Orders section (main admins always).
- **Customer ID → Move → Readymade product** now lists only READYMADE products that are in stock. Order (and custom-order) products are no longer shown there, so they cannot be sent to the Sold Out group from this panel.
- Files: `public/orderview.html` (new), `public/app.js`, `public/app.css`, `server.js` (page route), `workshop.js` (stock filter), cache version `?v=250` on all pages.

## v248 — Swipe between pages: Home · Orders · Customers · Stories (and back)
- **Swipe left** to go to the next page, **swipe right** to go back: Home → Orders → Customers → Stories, and the same in reverse. The page follows your finger, slides out, and the next page slides in from the side. The bottom tab bar stays still. A small label at the edge shows where you are going.
- Swipe past half a thumb-length, or flick quickly. A short swipe springs back. At Home (first) and Stories (last) the page only stretches a little.
- It never gets in the way: vertical scrolling is untouched; it is off while a panel/viewer is open, in the story viewer, on sideways-scrolling rows or tables, on sliders and on a field you are typing in. Works with a finger and, on PC, by dragging with the mouse. Respects "reduce motion".
- Only the page content moves (never `<body>`), so the tab bar, Quick button and panels keep working. The Telegram `#hash` is kept on every swipe.
- Files: `public/app.js`, `public/app.css`, `public/home.html`, `public/index.html`, `public/callers.html`, `public/stories.html` (small early script) and cache version `?v=248` on all pages.

## v247 — Quick buttons (Google Sheet · QR Labels · Connect Telegram) now click reliably on PC
- **Fixed for good:** on PC the Quick buttons could jump to the top-left when the mouse was pressed, so the click never landed. They were placed with `transform`, and any press/hover/focus style could replace it. Now each button is placed with fixed `left/top` (set inline with `!important`) and only its inner part is animated, so nothing can move the button away from the mouse.
- No focus jump on mouse press; window "resize" events that change nothing no longer close the Quick menu on PC.
- All pages now load `app.css?v=247` / `app.js?v=247`, so browsers fetch the new files at once (no old cache).
- Files: `public/app.css`, `public/app.js`, `public/*.html` (cache version only).

## v246 — Quick buttons click on PC · Telegram Groups and Administration as ONE button · skeleton shimmer loading
- **Quick (centre button) on PC:** pressing Google Sheet / QR Labels / Connect Telegram made the button jump to the top-left before the mouse was released, so the click never landed. The shared press effect no longer touches these buttons (`app.css`).
- **Home → Telegram Groups is now ONE button.** Tap it: the four groups (Order confirmation · Customer rating · Paid in full · Confirmed / Rejected) open with their live status and a **Connect the groups** button.
- **Home → Administration is now ONE button.** Tap it: Connect Google Sheet · Manage Admins · Setup & Checks · Start from ZERO (· Start all new) open.
- **Loading = skeleton shimmer** instead of "Checking… / Loading…" text: Home greeting, group status lines, Stock view, and the status lines on the Telegram Groups page. Reusable class `skel` in `app.css`.
- Files: `public/app.css`, `public/home.html`, `public/groups.html` (cache version `?v=246` on all pages).

## v245 — Always show the newest Home page (no stale cache)
- Pages and files are now re-checked on every open, so Telegram can no longer show an old Home (old QR icon / Open Google Sheet bar) after an update.
- Files: `server.js`.

## v242 — Product IDs with letters: CH1A … CH100A, CH1B … CH100B, CH1C …
- **Every product type has its own code and its own letter sequence.** Shoe shelf: `CH1A, CH2A … CH100A`, then `CH1B … CH100B`, then `CH1C …` (after Z: `CH1AA …`). Console `CON`, chest drawer `CD`, centre `CTR`, TV `TV`, dining `DT`, coffee `CT`, wardrobe `WD`, bed `BD`, sofa `SF`, cabinet `CB`, mirror `MR`, any other type `OT` — each starts again at `1A`.
- Used by the Workshop list preview, Send to workshop (customer orders, Standard and Custom products), Products and the QR labels (e.g. **CH1A-E3**).
- Numbers only go up: a deleted ID is never handed out again. IDs made before v242 (like `CH4`) are **not renamed** and stay valid; the new letter IDs simply start at `1A`. **Start all new** (Home) restarts every type from `1A`.
- Files changed: `reports.js`.

## v241 — QR label: new look (black header · framed QR · footer line)
- The printed label (sticker, A4 sheet, 🖼 Save image, ⚙ QR settings preview) now has a **black header bar** — AMBAR FURNITURE on the left, **ORDER** or **READYMADE** on the right — a **rounded outer border**, the QR in its **own frame**, and a footer line **SCAN FOR ORDER DETAILS / SCAN FOR PRODUCT DETAILS**.
- Customer order label: customer name large; Customer ID, Order ID, Product ID (and any extra lines you switched on) as small capital label + bold value, short ones side by side. Readymade label: **PRODUCT ID** in an outlined box.
- Long text still wraps and shrinks so nothing is cut (70 × 40 mm and every other size, also the tall 100 × 150 mm).
- Files changed: `public/qrlabels.html`.

## v240 — QR label: professional design (print · sticker · A4 sheet · 🖼 Save image)
- New label look: **AMBAR FURNITURE** header with a rule, a clean divider between the QR and the text, small capital labels (CUSTOMER · ORDER · PRODUCT) with bold values and fine lines between rows, and the **Product ID as a white-on-black block** on readymade labels. The QR is 28 mm (easy to scan) on 70 × 40 mm; other sizes scale in proportion.
- Single-word values (Order ID, Customer ID, phone) stay on one line; long text still wraps and shrinks so nothing is cut (v239). The 🖼 saved image has the same design as the print.
- Files changed: `public/qrlabels.html`.

## v239 — Material: anyone in the group can Cut / Add from Telegram · QR label text never cut (70×40 mm)
- **Material ✂️ Cut / ➕ Add in the Telegram group topic now works for EVERY member of the group** — they do not need the bot, the mini app or an admin role. They press ✂️ CUT / ➕ ADD, use the button menu (type → material → quantity → ➕ another → ✅ OK) and each line is **saved in the mini app** as a waiting request (Material page → Confirmation, and Reports → Material after approval) with the person's Telegram name. The main admin's ✅ Approve / ❌ Reject buttons appear in the topic as before; **the stock changes only after the main admin approves** (the main admin's own lines still apply at once). The buttons work only inside the selected group; app admins keep their Cut / Add / Edit rights from Settings.
- **QR labels — long text is never cut any more (print, sticker, A4 sheet and 🖼 Save image).** Long lines now wrap onto more lines (no "…" and no 2/3-line limit), and if the text is still too tall for the label (70 × 40 mm or any chosen size) it is made smaller until everything fits. Short labels look exactly as before. The ⚙ QR settings preview does the same.
- Files changed: `material.js`, `public/qrlabels.html`.

## v238 — Material 📤 Send: buttons only · button wizard in Telegram · Send section on top (emoji only)
- **📤 Send now / daily now posts ONLY the ✂️ Cut and ➕ Add buttons** in the group topic (no material list any more).
- **Press ✂️ CUT or ➕ ADD → a button menu opens INSIDE THE GROUP topic (nothing in private chat).** Each press posts its own menu headed **✂️ CUT · 👤 name** or **➕ ADD · 👤 name**, so everyone sees who is doing what; only that person can press its buttons (others are told whose menu it is). The steps: choose the **material type** (buttons) → choose the **material** (buttons, with stock) → choose the **quantity 1–100** (buttons, 20 per page with ◀️ ▶️) → **➕ Add another material** (repeat) or **✅ OK**. OK applies every line with the same rules as the page: the main admin's changes apply at once and are posted in the group topic; other admins' lines wait for the main admin's ✅ / ❌. Cut checks the stock is enough. ⬅️ Back, ↩️ Remove last and ❌ Cancel are on every step. The finished menu stays in the group with the result of every line.
- **Material page: the Send section is now at the very top and shows only emoji:** 📤 (send now) · 🔁 switch (daily on/off) · 🕗 time · 💾 save · ⚠️ (no group chosen yet).
- Files changed: `material.js`, `public/material.html`.

## v237 — Material 📤 Send section (send now · daily on/off)
- **Material page: new 📤 Send section.** **📤 Send now** posts the material list (grouped, 🔴 low-stock marked) with **✂️ Cut** and **➕ Add** buttons in the selected group topic. Anyone with Material access can press it.
- **🔁 Send daily — ON / OFF switch + time** (main admin). When ON, the same message is posted every day at the chosen time (Africa/Addis_Ababa). A failed send is retried every 10 minutes (3 times at most). Shows "Last sent".
- **The buttons in the group:** pressing ✂️ Cut / ➕ Add sends the person a private "🧱 Open Material" button (Telegram does not allow Mini App buttons inside groups); the page opens straight on Cut or Add. Only the main admin and admins with Material access are allowed. If the person never pressed Start in the bot, a message tells them to.
- Files changed: `material.js`, `server.js`, `public/material.html`.

## v236 — Products ↩ Back · Material movements posted in the group topic
- **Products: ↩ Back buttons (Telegram mini app).** Finishing → Workshop · Stock → Finishing · Sold → Stock, one product or many selected. Moving back re-posts the product in the Telegram group of the section it returns to (Workshop group / Finishing group) with its ✅ button; the older posts stay closed. (The v235 reversed list order is removed — it was a misunderstanding.)
- **Material: every movement is posted in the selected group topic.** The main admin's own Cut / Add / New material / Edit (applied at once) are now posted there too, with the stock before → after and who did it. Other admins' requests (with ✅ Approve / ❌ Reject) and the decisions were already posted there.
- Files changed: `public/products.html`, `workshop.js`, `reports.js`, `material.js`.

## v235 — Products reversed in the mini app · Material ✂️ Cut / ➕ Add with many materials
- **Products (Telegram mini app only):** every list is shown in REVERSE order. The normal browser is unchanged. Hold-and-move still saves the right order.
- **Material page: ✂️ Cut and ➕ Add buttons at the top.** Press one → choose a material from the list of ALL materials (grouped, with the stock shown) → type the quantity → **➕ Add another material** for more → 📤 Send → a confirmation summary → sent. Cut checks the stock is enough.
- Each line goes through the same approval flow as before: the main admin's changes apply at once; other admins' requests wait for the main admin's ✅ / ❌ in the confirmation topic.
- Files changed: `public/products.html`, `public/material.html`.

## v234 — Products: new 🎨 Finishing section
- Products page now has **Workshop → Finishing → Stock → Sold**. A product sits in Workshop until it is moved, then in Finishing, then Stock.
- **Linked with Telegram:** moving Workshop → Finishing on the page posts the product in the **Finishing group** (with its ✅ Finished button), exactly like the workshop button; the old workshop button then shows "already sent". Finishing → Stock closes the finishing button. Pressing the Telegram buttons moves the product between the same sections on the page.
- The Finishing group must be chosen first (Workshop page → Finishing group).
- Files changed: `workshop.js`, `public/products.html`, `public/home.html`.

## v233 — Workshop buttons work at any time · send unconfirmed orders
- **Telegram buttons (✅ Finished product / ✅ Finished) never expire.** Unfinished workshop / finishing posts are never deleted from the saved data (only fully finished posts are trimmed, after 3000), so the buttons work after 100 or 1000 days. If a post was lost (older version, restored backup) the button rebuilds it from the Telegram post's own text.
- **Send to workshop: an order can be sent even if the customer has NOT confirmed it yet.** The "Waiting customer confirmation" block is gone; only a Rejected order is blocked.
- Files changed: `workshop.js`, `public/workshop.html`.

## v232 — Paid in full and Confirmed / Rejected: each has its OWN group topic
- **Two new assigned Telegram topics** (Home → Telegram groups, and Setup & Checks → Assigned Telegram groups): **💰 Paid in full** and **✅ Confirmed / ❌ Rejected**. Each must be its **own unique topic** — the server refuses a topic that is already used by the order group, the rating group or the other new topic. In a group with topics you must choose a topic; you can also **➕ create a new topic** from the picker (needs the "Manage topics" right on your account).
- **Sent from YOUR OWN Telegram account, never by the bot.** These notices are posted with the connected admin's user session (the admin who assigned the topic, else any main admin's account, else any connected account). If no account is connected the notice is **not** posted (no bot fallback) and the live spot shows 🔴 "No Telegram account connected". The bot does not need to be in the group for these two topics.
- What goes where: the customer's **confirm / reject** (button, answer link, poll, and "confirm + comment" / "reject + comment") → the Confirmed / Rejected topic; **💰 Paid in full** pressed by an admin → the Paid in full topic (with who recorded it and when). Plain comments, edits and the cross-check copy with its buttons stay in the order confirmation group (buttons need the bot).
- If a topic is not assigned, its notices still go to the order confirmation group as before.
- Each topic has a live connection spot, **Send test** (posted from your account) and **Remove**.
- API: `kind` may now be `order | rate | paid | decision` for `/api/notify-groups/set | test | clear`; `GET /api/notify-groups` and `/status` also return `paid` and `decision`; new `POST /api/notify-groups/topic-create`.
- Files changed: `server.js`, `public/groups.html`, `public/setup.html`, `public/home.html`.

## v231 — QR settings · one-time "Start all new" (Home) · faster app
- **⚙ QR settings** (QR Labels → third tab, main admin): decide what the **printed label** shows (customer-order label and readymade label) and what the **scanned page** shows. For each line / section: tick = show, untick = hide, **▲ ▼** = arrange, **➕** = add your own line or section (title + text), ✎ edit, 🗑 delete. Printed-label lines: customer name, Customer ID, Order ID, Product ID, phone, product name, size, order date, description. Scanned-page sections: Product photo, Product details, Customer information, **Order details (new, hidden by default)**, Product description. Live label preview; 💾 Save settings; ↩ Default. **Tap a section name (Product details · Customer information · Order details) to open it: every field inside can be shown / hidden, moved ▲ ▼, and you can ➕ add your own field** (e.g. Warranty). The customer-order label can also print Customer phone, other phone, Telegram, location, status, material, colour and order status. Hidden sections and hidden fields are not sent to the public scanned page at all.
- **🧹 Start all new** (Home → Administration, original main admin — NOT in QR Labels): ONE button, used ONE time, then it is gone for good (`start-new.json`). Backup first (and Google Sheet archive); then erases every Product ID (**numbering starts again from the beginning**), workshop / stock / sold products, Workshop models and sent list, materials and movements, driver records, and the QR printed marks + descriptions of those products. Orders only lose their "sent to the workshop" link so they can be sent again. **Customer ID and Customer Order Confirmation are not touched** (nor First Greeting, Customer Rating, Weekly Story). API: `GET /api/start-new/state`, `POST /api/start-new`. Backups made by it also restore the driver records and order links.
- **Faster:** (1) orders are answered at once from memory and refreshed in the background (was: a full Supabase download of all orders waited for after every 5 s); (2) pages are kept 30 s by the phone and then shown at once while a fresh copy loads (was no-cache), and Home quietly loads the main pages in the background; (3) no waiting before the next page opens (was 40 ms + fade), shorter splash; (4) Home no longer downloads the whole stock list at start and every 30 s — only when Stock view is open; badges refresh every 30 s instead of 12–15 s; (5) app files are kept a day (`?v=119`).
- Files changed: `server.js`, `qrlabels.js`, `driver.js`, `public/home.html`, `public/qrlabels.html`, `public/qrview.html`, `public/app.js`, `public/app.css`, every page (`?v=119`).

## v230 — Order form: all chosen product photos are shown
- Customer Order Confirmation → Product Photo: when you choose photos, the main photo is shown large and **every chosen photo is shown as a small picture** (the first is marked **Main**, it is the one on the order card).
- Fixed: the large preview box showed an empty broken picture before any photo was chosen.
- Files changed: `public/index.html`.

## v229 — Order confirmation is sent from YOUR OWN account first
- New order: the card + ✅ Confirm / ❌ Reject / 💬 Comment buttons and the answer link are now sent from the admin's **own connected Telegram account** first. **Telegram Business** is only the backup (used when the account is not connected or cannot send); the card without buttons from the account is the last step. (Before: Business first.)
- The edit-order path already worked this way.
- Telegram may show a small "via @bot" tag on a card sent from your own account (needed for the buttons).
- Files changed: `server.js`.

## v228 — Workshop / Finishing posts show the Product ID with its model
- Every new workshop order (customer order, Standard or Custom product) now shows its Product ID **with the model** in the workshop and finishing posts and in the piece buttons, e.g. **CH4-E3** (before: "CH4 · E3"). The model of an order comes from its Product model; if an order has none, the order ID is used so the ID is never without a model.
- Files changed: `workshop.js`.

## v227 — QR label: no description line · Stock → Telegram: several groups at once
- QR Labels (print, sticker, A4 sheet and 🖼 Save image): the description line (e.g. "Shoe Shelf · oak brown and white · Oak board with HDF board") is removed. The label shows the **Product ID with its model** (e.g. **CH4-E3**). An order whose product is not in the workshop yet has no Product ID, so its label shows the model until it is sent to the workshop.
- Reports → Stock → Telegram: "Add from my Telegram groups & channels" now shows a searchable list with tick boxes. Tick **2 or more** groups and press **➕ Add selected groups**. A topic of a group is still chosen with **🗂 Topic**.
- Files changed: `public/qrlabels.html`, `public/reports.html`.

## v226 — Workshop → Finishing → Stock (two-step flow restored)
- In the workshop group, **✅ Finished product** no longer puts the product in Stock. It posts the finished pieces to the **Finishing group** (with a **✅ Finished** button) and the products show **🎨 In finishing**.
- In the Finishing group, **✅ Finished** puts the pieces **In Stock**. As before, you can choose which pieces are finished when a post has several.
- The Finishing group must be chosen (Workshop page → Finishing group). If it is not, the button shows "First choose the finishing group" and nothing moves.
- The workshop post shows "🎨 Sent to Finishing"; the finishing post shows "📦 In Stock" for the finished pieces. Old single-product posts follow the same two steps.
- Files changed: `workshop.js`, `public/workshop.html`.

## v225 — Driver: the date calendar and the time clock open and save again (bug fix)
- Cause found by testing the page in a browser: the calendar and the clock tried to attach their buttons before they were on the page, so they stopped with an error and never opened (v219 – v224). They now open first, then attach their buttons.
- Tested end to end: row 📅 date and 🕒 time buttons, the Send sheet date/time (and the heading tap), −1 / +1 minute, the saved date and time shown on the product, the date and time sent to the driver group, Waiting → On the way → Delivered tabs, and the order form Delivery Date + Delivery Time.
- Files changed: `public/driver.html`.

## v224 — Driver: Waiting · On the way · Delivered tabs, full product description on tap
- The Driver page has three tabs: **⏳ Waiting**, **🚚 On the way** and **✅ Delivered** (each with its own count). A product moves from Waiting to On the way when it is sent to the driver group, and to Delivered when it is marked ✅ Delivered.
- Every product can be marked **✅ Delivered individually** (button on its row, or inside its details).
- Tapping a product opens **all its description**: product (ID, model, type, measurement, material, color, handle, service, order ID, note), customer (name, ID, phone, location + map), payment (price, advance, remaining balance, delivery fee) and delivery (status, order date and time, planned date and time, sent, delivered, sold out), with **Send to driver / Send again** and **Delivered** buttons. Delivered products open the same description.
- The old "Delivered products" button at the bottom was replaced by the Delivered tab.
- Files changed: `driver.js`, `public/driver.html`.

## v223 — Driver date/time sheet · Sold Out sending · Finished → Stock · SOLD OUT on the photo
- Driver → Send sheet: the whole "📅 Delivery date and 🕒 time" section is clickable (tap the heading, the date button or the time button). Any day can be chosen (past days are no longer greyed out). The clock has **−1 / +1** for the exact minute besides the hour and 5-minute buttons. The order's delivery time is shown beside the order's date.
- Sold Out (Customer ID → Send to workshop → Readymade, Products → Sold, Workshop): the screen no longer waits ("Sending…") for the customer-info update — it finishes as soon as the product is posted and marked Sold Out. A product already Sold Out (or being sent) can never be sent to the Sold Out group a second time.
- Workshop "✅ Finished product" now moves the product to **Stock immediately** (no finishing-group step; the finishing group is not needed any more for sending orders or products to the workshop).
- Sold Out products show **SOLD OUT** in bold on the product photo (Products and Workshop lists); the separate "🔴 Sold" label was removed.
- Files changed: `workshop.js`, `public/workshop.html`, `public/products.html`, `public/driver.html`.

## v222 — Order form: Delivery date + Delivery time (calendar and clock)
- New order / Edit order: **Delivery Date** (tap → Ethiopian calendar, pick any day) and the new **Delivery Time** (tap → clock: choose the hour, the minutes, or fine-tune with −1 / +1, **Now**, **Clear**, OK). The time is shown as AM/PM.
- The order card and the preview show "Delivery date & time" together. The time is saved with the order and can be changed later in Edit order.
- Driver section: when the order has a delivery time, it is pre-filled in the time button (still changeable before sending).
- Files changed: `public/index.html`, `server.js`, `driver.js`, `public/driver.html`.

## v215 — 🆕 Unprinted / ✅ Printed groups · small photo in the QR popup · no product status
- QR Labels has two groups: **Unprinted** (only labels not printed yet) and **Printed**. Pressing 🖨 Print moves the labels to Printed automatically. **✔ Mark printed** moves labels you printed or placed yourself; **↩ Unprinted** moves them back. Saved on the server (`qr-printed.json`, and Supabase when connected).
- Tapping a QR shows the product photo small above the label and the description box.
- Product status (In stock / Sold out / In workshop) removed from the QR list and the scanned page.
- Files changed: `qrlabels.js`, `public/qrlabels.html`, `public/qrview.html`.

## v214 — 📝 Product description written by the admin on the QR page
- Scan page order: 1) product photo + product info · 2) customer · 3) **Product description** (replaces the order card).
- QR Labels → tap a QR → write the description → **Save description**. Saved per label (`qr-descriptions.json`, and Supabase when connected) and shown on the scanned page. Main admin only.
- Files changed: `qrlabels.js`, `public/qrview.html`, `public/qrlabels.html`, `server.js`.

## v213 — 🏷 QR opens on the WEB · small QR icon in the Home corner
- Scanning a label QR now opens a normal web page (any phone browser, no Telegram): `/q/<payload>/<signature>`. The signature makes the link unguessable (key = `QR_SECRET`, else the bot token). Needs `PUBLIC_BASE_URL` (or `QR_WEB_URL`) set to the public address.
- The page shows the product photo in full (not cropped), then the product, customer and order information.
- QR Labels is now a small QR icon in the top-right corner of Home, beside the Ambar Furniture title (main admin only).
- Files changed: `qrlabels.js`, `public/qrview.html` (new), `public/qrlabels.html`, `public/home.html`, `server.js`.

## v212 — 🏷 QR Labels (main admin only, top of Home)
- Home → **QR Labels**: **Customer orders** label = QR + customer name + Customer ID + Order ID + Product ID with model (e.g. `0098` · `0098-03` · `CH12-E3`). **Readymade products** label = QR + Product ID with model only (e.g. `SH3-LUNA`) + description.
- Scanning a customer-order QR opens the full customer, order and product information; a readymade QR opens the product description (both main admin only).
- Print (70×40 mm sticker or A4 sheet) or 🖼 Save image (PNG). QR is drawn by the app itself (`public/qrcode.js`, no internet needed).
- QR link: `QR_APP_LINK` (your Mini App link) → else `https://t.me/<bot>?startapp=…` (needs the bot's Main Mini App set in BotFather) → else the web page link.
- Files changed: `qrlabels.js` (new), `public/qrlabels.html` (new), `public/qrcode.js` (new), `public/home.html`, `server.js`.

## v203 — 🛠 Workshop: select all · review all · send all at once
- Workshop → Standard / Custom: **Select all** (or tick several products) → **Review & send** → adjust each product's measurements and quantities in one sheet → **Review all** → **Send all at once** (one workshop post per measurement, same as the single Order).
- Files changed: `workshop.js`, `public/workshop.html`.

## v203 — 📨 Telegram Groups section hidden when the admin is not assigned
- Home → **Telegram Groups** (Order confirmation · Customer rating) now shows only for the main admin or an admin the main admin switched **📨 Telegram groups** ON for (Manage Admins → Section access). Everyone else does not see the section at all.
- Files changed: `public/home.html`.

## v202 — 📨 "Telegram groups" switch in Manage Admins
- Manage Admins → Section access has the **📨 Telegram groups** switch again (default OFF). An admin with it ON can choose / test / remove the shared Telegram groups (Order confirmation, Rating, Driver, Delivered, Workshop, Finished, Sold Out); their choice becomes the group used for ALL admins. Admins with it OFF still see the groups read-only, and the server refuses changes.
- Files changed: `server.js`, `driver.js`, `workshop.js`, `public/index.html`, `package.json`.

## v201 — 📨 The main admin's Telegram groups are used for ALL admins
- **One set of groups for everybody:** Order confirmation, Customer rating, Driver, Delivered, Workshop, Finished and Sold Out groups are the ones the **main admin** (original or assigned main admins) assigned. Every admin's messages go there. Assigned admins see the groups (Home → Telegram Groups) but cannot change them; the server refuses it.
- Per-admin groups from v195 and own choices from v198 are no longer used (an admin's own Driver/Workshop choice counts only while no main-admin group exists).
- Files changed: `server.js`, `driver.js`, `workshop.js`, `public/groups.html`, `package.json`.

## v200 — 👑 Assigned main admins = full access like the main admin
- An admin made a **main admin** in Manage Admins now has everything the original main admin has, including the whole **Administration** section (Google Sheet connection, Manage Admins, Setup & Checks, Start from ZERO / backups) and the right to give or take the 🛡 Administration switch. Before, assigned main admins never got the admin settings (v192).
- Their Telegram groups stay their own (falling back to the main admin's group), so they never overwrite the original main admin's groups.
- Files changed: `server.js`, `package.json`.

## v199 — 🛡 Administration = a permission in Manage Admins
- **New switch "🛡 Administration"** in Manage Admins → 🔑 Section access (default OFF). An assigned admin who has it sees the Home → **Administration** section (Connect Google Sheet · Manage Admins · Setup & Checks · Start from ZERO) and the server lets them use it (Admin Control, Google Sheet connection, Start from ZERO / backups, Setup).
- Only the **original main admin** can switch it ON/OFF (an admin who has it cannot give it to others, or to themselves, or take it away). View-only admins can never have it.
- Files changed: `server.js`, `reports.js`, `public/index.html`, `public/home.html`, `package.json`.

## v198 — 📨 The main admin's assigned groups work for ALL admins
- Every Telegram group the main admin assigned is now used by every admin who has not chosen one of their own: **Order confirmation, Customer rating, Driver, Delivered, Workshop, Finished and Sold Out** groups. An admin's own choice always wins; removing it goes back to the main admin's group.
- Files changed: `driver.js`, `workshop.js`, `server.js`, `package.json`.

## v197 — 🚚 Delivery date + time · 📷 Logo by photo · ✨ Animated emojis
- **Driver → 🚚 Send to driver:** the sheet now has **📅 Delivery date** and **🕒 Delivery time** to fill (both required; the date starts at the order's date or today, time at 09:00). Both go into the driver-group post (the date also in the Ethiopian calendar) and show on the product card as "📅 date · 🕒 time" once sent. The server refuses a send without a valid date and time.
- **Top logo by photo:** main admins tap the round logo on Home (📷 badge) → choose a photo (cropped square, shrunk automatically) or go back to the letter A. Saved on the server, so every admin sees the same logo. API: `GET/POST /api/brand-logo`.
- **Animated emojis on every page** (`public/emoji.js`): 👋 waves, ⭐ twinkles, 🔔 rings, 🚚 drives, ⏳ spins, ❤ beats, 🟢🔴 blink, 🛠 tilts, the rest bounce / wiggle / float / pulse. Also works on text that appears later. Off for "reduce motion".
- Files changed: `driver.js`, `server.js`, `public/driver.html`, `public/home.html`, `public/emoji.js` (new), every page in `public/` (one script line), `package.json`.

## v196 — 🏠 New Home arrangement + animated 3D symbols
- **Home page re-arranged** (as sketched): Customer Order Confirmation · Customer ID → Stock · Products → Customers & Marketing (First Greeting · Customer Rating · Weekly Story) → Reports · Material → Workshop · Driver → Telegram Groups → Administration. Section access (Manage Admins) still decides which tiles each admin sees.
- **New representative 3D symbols**, each gently floating / tilting: ID card (Customer ID), crate (Stock), sofa (Products), bar chart with moving bars (Reports), wood planks (Material), swinging hammer (Workshop), truck with turning wheels (Driver), paper plane (Telegram Groups). Motion is switched off automatically for people who use "reduce motion".
- Telegram Groups status text no longer says "Main admin only".
- Files changed: `public/home.html`, `package.json`.

## v195 — 📨 Telegram groups for EVERY admin · 👋 First greeting ON for everyone
- **Telegram groups (order confirmation + rating) are now for every admin**, not only the main admin. Each admin (main or assigned, not view-only) opens Home → Telegram groups and chooses their OWN groups (own account list, topics, paste a link, test, remove). The "Telegram groups" switch in Manage Admins is no longer needed.
- **Routing:** messages of an order go to the group of the admin who created it (cross-check copy, customer answers, comments, paid in full, edits, ratings). An admin with no group of their own falls back to the main admin's group. Stored as `notifyGroups.byAdmin[telegramId]`; the main admin's groups are unchanged.
- **👋 First Greeting is automatic and ON by default for every admin.** The moment a new person sends their first text in a private chat, that admin's greeting is sent back (plain text, once; nobody is greeted twice; earlier conversations get nothing). Each admin can switch their own greeting ON/OFF; the main admin can still switch any admin. Works through the admin's own Telegram account, the Business connection and the AMBAR bot.
- Files changed: `server.js`, `greetings.js`, `public/greeting.html`, `public/groups.html`, `public/home.html`, `public/index.html`, `package.json`.

## v194b — ✅ Delivered button in the mini app
- Driver page: every product now has **🚚 Send to driver** and **✅ Delivered**. Delivered (with a confirm) does the same as the Telegram button: the driver-group post becomes "✅ DELIVERED · name · time", the product leaves the Driver section and a DELIVERED post goes to the Delivered topic. New route `POST /api/driver/delivered` (needs the Driver "send" right).

## v194 — 🚚 Driver section on Home
- **New Home section "Driver"** (page `/driver.html`, module `driver.js`). It holds (1) FINISHED order products whose order has Delivery Type **By Ambar Delivery**, and (2) **Sold Out** products whose delivery was chosen as By Ambar Delivery. Divided by delivery category (⚡ Express / 🚚 Economy).
- **Sold Out → delivery choice:** Products → Sold sheet and Customer ID → Send to Sold Out now ask *Self Pick Up / By Ambar Delivery (Economy / Express)*. Products sold before that appear in "How does the customer get it?" until chosen (✏️ Delivery changes it later).
- **🚚 Send to driver:** posts the product (photo, Product ID-model, order ID, size, customer name / phone / location + map, balance, delivery fee) to the admin's assigned **Driver group/topic** from the admin's own Telegram account; right under it the AMBAR bot adds ONE **✅ Delivered** button. No connected account → the bot posts the card with the button.
- **✅ Delivered** (pressed by the driver in Telegram): the button post becomes "✅ DELIVERED · name · time", the product **vanishes** from the Driver section and a DELIVERED post goes to the assigned **Delivered topic**. A "Delivered products" list keeps the history.
- Manage Admins: new **🚚 Driver** switch + action rights (send · delivery choice · groups). The AMBAR bot must be an admin of the driver group.
- Files: `driver.js` (new), `public/driver.html` (new), `server.js`, `workshop.js`, `public/home.html`, `public/products.html`, `public/callers.html`, `public/index.html`.

## v193u — 🔗 link added back (for now) · 💬 Comment now asks Confirm or Reject
- The answer link ("🔗 መልስ ለመስጠት ክፈት") is back in the card caption on every route, so the customer can always answer even when Telegram refuses the buttons.
- When the customer taps **💬 Comment**, the card buttons change to **✅ Confirm Order & send comment · ❌ Reject Order & send comment · ↩ Back**. After choosing one the customer types the comment; the order becomes Confirmed or Rejected together with the comment (admins are told "CONFIRMED + comment" / "REJECTED + comment"; the comment is saved with the decision). Works for Business, inline (account) and bot cards.
- File: `server.js`.

## v193t — Card + buttons only from the admin's own account
- The AMBAR bot no longer sends the order card to the customer. It goes to the customer's personal chat from the admin's own Telegram account (Business first, then inline mode), with ✅ Confirm Order · ❌ Reject Order · 💬 Comment. If Telegram refuses the buttons the card still goes from the account alone, with the reason shown.
- File: `server.js`.

## v193s — Order card rebuilt: card + 3 buttons, nothing else
- Sending a confirmation card now sends ONE message: the card with exactly three buttons — **✅ Confirm Order · ❌ Reject Order · 💬 Comment**. No link button, no link text, no separate "Please answer your order below" message.
- Routes, in order: (1) Telegram Business, from the admin's own account; (2) the admin's own account through the bot's inline mode ("via @bot"); (3) the AMBAR bot (customer pressed Start); (4) the card alone from the admin's account, with a clear warning of the reason. The edited-order resend uses the same routes.
- The card image served to Telegram for the inline message is now answered from memory (faster, fewer timeouts).
- File: `server.js`.

## v193r — Card + buttons from the admin's account, never from the bot
- If the admin has Telegram Business connected (Settings → Business → Chatbots → the AMBAR bot), the card is sent FIRST through it: one message from the admin's own account, with the card and the 🔗 / ✅ Confirm / ❌ Reject / 💬 Comment buttons under it.
- Otherwise the admin's account sends the card and then the buttons message (inline mode). The bot-sent fallback of v193p is removed.
- File: `server.js`.

## v193q — 🏷 Product model opens and closes by tap
- In the order form the **🏷 Product model** section is now closed by default; tap its title to open the product slide list (tap again to close). The chosen model stays visible under the title even when closed.
- File: `public/index.html`.

## v193p — Buttons always reach the customer
- Order: (1) card with buttons from the admin's account, (2) "Please answer your order below" + buttons from the admin's account (inline mode), (3) NEW: if Telegram refuses that, the AMBAR bot sends the same message with the same 4 buttons into the customer's chat (needs the customer to have pressed Start in the bot). The plain link stays off.
- File: `server.js`.

## v193o — Buttons only, never the plain link
- The plain answer link is no longer sent by default. The customer gets the card and the "👇 Please answer your order below" message with the 🔗 / ✅ Confirm / ❌ Reject / 💬 Comment buttons (from the admin's own account via the bot's inline mode). If that fails after 4 tries the app shows the exact reason instead of silently sending a link. To bring the link back as a last resort set `ANSWER_LINK_FALLBACK=1` in Render.
- The inline query is answered from memory first (no slow database reload), which was the likely reason the buttons message timed out.
- File: `server.js`.

## v193n — "Please answer your order below" now has real buttons instead of a link
- The "👇 Please answer your order below" message (and "✏️ edited — please answer again") now carries the buttons **🔗 መልስ ለመስጠት ክፈት · ✅ Confirm Order · ❌ Reject Order · 💬 Comment** instead of a plain link. It is still sent from the admin's own Telegram account (via the bot's inline mode, shown as "via @bot"), never written by the bot itself.
- If Inline Mode is off for the bot (@BotFather → /setinline), it falls back to the old clickable link.
- Card caption no longer contains the link. Both the card-with-buttons and the buttons message are retried 3 times before any fallback; if the buttons still cannot be sent, the app now shows the exact reason (e.g. Inline Mode off) next to the plain-link fallback.
- File: `server.js`.

## v193m — "👇 Please answer your order below" comes from the admin's account, not the bot
- When the card is delivered by the admin's own Telegram account, the "Please answer your order below" message (and "✏️ edited — please answer again") is now written by that same account in the customer's private chat, with the clickable answer link. The AMBAR bot no longer writes it. (First choice is still the card with real Confirm / Reject / Comment buttons in the private chat; this message is the fallback.)
- File: `server.js`.

## v193l — Product model: choose from the Standard products by click
- Order form → **🏷 Product model**: a swipeable row of the **Standard products** (small photo + model name + type). Tap one to choose it (tap again to clear); it shows the models of the product type chosen above (with **Show all types**). **✏️ Other** opens a box to type a model yourself. The choice is internal (not on the card, not sent to the customer) and becomes the product's model in the workshop.
- New `GET /api/orders/models` (any admin who has Orders). Files: `public/index.html`, `server.js`, `workshop.js`.

## v193k — "Material model type" renamed to **Product model**
- The internal order-form section is now **🏷 Product model** (one box, not shown on the card, not sent to the customer). The workshop uses it as the product's model. Orders saved with the old name still work.

## v193j — Every admin sees ALL admins' orders
- Customer Order Confirmation list, Workshop order list / send-to-workshop and Customer Rating list now show the orders of every admin to every admin (before: an assigned admin only saw their own). Each order still shows who sent it. Cards and rating links are still sent from the account of the admin who created the order.
- Files: `server.js`, `workshop.js`, `ratings.js`.

## v193i — Internal "Material model type" in the order form · workshop message without customer info
- **Customer Order Confirmation form:** new dashed section **🧱 Material model type** (internal). It is NOT drawn on the card, NOT in the customer's caption and NOT on the customer's answer page. It is saved with the order, loads again in ✏️ Edit order, and the workshop uses it as the product's **model** (falls back to design / style / Order ID when empty).
- **Send order to workshop:** the workshop (and finishing) group message now shows only the **Order ID** — no customer name, phone, ID or location.
- Files: `public/index.html`, `server.js`, `workshop.js`.

## v193h — Order confirmation goes to the customer's USER chat, not from the bot
- New order and ✏️ edited order: the card (with 🔗 / ✅ Confirm / ❌ Reject / 💬 Comment buttons) is sent from the admin's own connected Telegram account into their normal chat with the customer. Then Telegram Business. The AMBAR bot is only the last resort (when the admin has neither) and the result message says so.
- The cross-check copy still goes to the assigned order group only.
- File: `server.js`.

## v193g — FIX: Telegram groups page said "You are not an assigned admin"
- `public/groups.html`: the line that sends the admin's Telegram identity with every request was outside its `<script>` tag (shown as text, never run), so the server could not recognise the admin. It is now inside the script, like every other page.

## v193f — Stock view slide lists · simpler Telegram groups
- **Stock view:** every product type (Shoe Shelf, TV Stand …) is its own section with a swipeable slide list of its products (sorted by ID).
- **Telegram groups (order confirmation + rating):** same simple look as the Workshop finishing / Sold Out groups — name + connection status on the left, **Choose group** / **Send test** on the right. Home shows just two tappable rows with the live status.

## v193e — Connect the order-confirmation + rating groups like the workshop groups; new "Telegram groups" section for admins
- New page **/groups.html** (Home → 📨 Connect groups): for the 🧾 order confirmation group and the ⭐ rating group — **Choose from my groups** (with forum topics), or paste a link / @username / id, **Save**, **Send test**, **Remove**, plus the live 🟢/🟡/🔴 connection spot.
- **Visible only to the main admin.** Assigned main admins and view-only admins never see it. In **Manage Admins** there is a new section tile **📨 Telegram groups** (OFF by default): the main admin can switch it on for a chosen assigned admin; otherwise the Home block, the page and `/api/notify-groups/*` are locked (403).
- The Home "Telegram connections" block now shows for the main admin or an allowed admin; Setup & Checks section 6 links to the new page.
- Files: `server.js`, `public/groups.html`, `public/home.html`, `public/index.html`, `public/setup.html`.

## v193d — Group connection spots on the Home page
- Home → Administration now shows **Telegram connections**: 🟢/🟡/🔴/⚪ for the customer order confirmation group and the customer rating group, with a 🔄 Check button and an "Assign groups ›" link (main admin only, same live check as Setup & Checks).

## v193c — Connection spot for the order and rating groups
- Setup & Checks → Assigned Telegram groups: each group now shows a live spot — 🟢 connected (bot is in the group / admin), 🟡 needs attention, 🔴 not connected (with the reason, e.g. bot not in group, muted, wrong id), ⚪ not assigned. Checked on page load, after Save/Remove, and with the 🔄 Check connections button (`GET /api/notify-groups/status`).

## v193b — Order confirmations and ratings go ONLY to the assigned Telegram groups
- The fallback to the admins' private chats with the AMBAR bot is removed. Cross-check copy (with 💰 Paid in full), customer answers, comments, edits, paid-in-full notices → the assigned **order group** only; new ratings → the assigned **rating group** only. If a group is not assigned, nothing is sent and the app says so (Setup & Checks shows ⚠ Not assigned yet).
- Files: `server.js`, `public/setup.html`.

## v193 — Customer order → workshop gets its own Product ID + model · Stock view grouped by product type
- **Customer ID → Move ➜ → 🆕 New product (order) → Order confirmation & send to workshop** now creates a real product: its own sequential **Product ID by type** (Shoe Shelf → CH1, TV Stand → TV1, Console → CON1 …, Others → OT1) with the order's model (design / style, else the Order ID), the order's measurement, material, colour and handle. It appears in **Products → Workshop** and is posted to the workshop group with the customer info and the Order ID.
- **Same next steps as every product:** workshop **✅ Finished product** → finishing group **✅ Finished** → **Stock** (an order product also shows the ORDER tag). Needs the workshop **and** finishing groups chosen. If the post fails, the product/ID is rolled back.
- **Send again** never creates a second ID: it re-posts the pieces still in the workshop (refused once the product is finished). The order keeps `productId`, `productCodes`.
- **Home → Stock view** is grouped by product type: Shoe Shelf, TV Stand, Console Table … each in its own section with a count, products sorted by ID; "Others" last. Search still works.
- Files: `workshop.js`, `public/home.html`, `CHANGELOG.md`.

## v192 — Admin settings only for the original main admin · view-only admins see every section · order confirmations and ratings go to assigned Telegram groups
- **Admin settings hidden.** Home → Administration (Connect Google Sheet, Manage Admins, Setup & Checks, Start from ZERO), the matching Settings buttons and Backups & restore are now shown **only to the original main admin** (Render `MAIN_ADMIN_TELEGRAM_ID` / `OWNER_TELEGRAM_IDS`, or the setup key). **Assigned main admins** keep full control of the daily work (all sections, material approvals) but no longer see or can call the admin settings; the server refuses `/api/setup/*`, `/api/zero/*`, `/api/notify-groups/*` and every Google-Sheet change for them (they can still open the sheet and connect their own Telegram account). `GET /api/me` returns `settings: true|false`.
- **View-only admins** now see **every section** (Orders, Customers, Greeting, Rating, Stories, Reports, Workshop, Material, Products, Stock view, Open Google Sheet) — still read-only (every write is refused with `VIEW_ONLY`) — and never the admin settings.
- **🧾 Customer order confirmation group.** Setup & Checks → *Assigned Telegram groups*: the main admin picks one group (+ optional topic) with Save / Send test / Remove. While it is set, the order card's cross-check copy (with 💰 Paid in full), the customer's answer (confirmed / rejected), comments, edits and paid-in-full notices are posted **in that group** and no longer in the admins' private chats with the bot. The Paid-in-full button works for any assigned admin pressing it in the group. Telegram does not allow web-app buttons in groups, so ✏️ Edit order there sends the edit link privately to the admin who pressed it. If the group is not set, the old behaviour stays.
- **⭐ Customer rating group.** Same picker: every new rating (stars, order, customer, comment) is posted in the assigned rating group instead of the bot's private chats.
- **🗓 Month end · Start from ZERO (Reports page + Workshop page, every main admin).** For monthly use only. A backup is saved first (and the Google-Sheet month tabs are archived); if either fails nothing is cleared. The balance **moves to the new month**: Standard, Workflow and In-stock products, every material with its quantity (each gets an "Opening balance" line as its first movement), Product-ID counters, saved Workshop models, jobs and groups. Only the finished month is cleared: Sold products, the material movement log, decided Cut / Add / Edit requests and the Workshop Sent log. **Never touches** Customer Order Confirmation, Customer ID, First Greeting, Customer Rating or Weekly Story. The old full Start from ZERO stays in the admin settings (original main admin) for a complete reset; both are listed in Backups & restore. API: `GET /api/month/preview`, `POST /api/month/close`.
- **README rewritten** for v192: roles and admin settings, where every Telegram message goes, the monthly routine, API table with who may call what, troubleshooting.
- Files: `server.js`, `reports.js`, `workshop.js`, `material.js`, `ratings.js`, `public/home.html`, `public/index.html`, `public/setup.html`, `public/reports.html`, `public/workshop.html`, `README.md`, `package.json`.

## v191 — Sold Out group connection back on the Workshop page · Start from ZERO keeps the customer side and makes a backup first · Backups & restore · admin control for every workshop-side part
- **Workshop → 📨 Telegram groups:** the **🔴 Sold Out group** (group + topic, Send test, Remove) is back next to the Workshop and Finishing groups. Products sold from stock (Customer ID → Move → Readymade, Products → Sold) are posted there with the customer info.
- **Start from ZERO** no longer touches **Customer Order Confirmation, Customer ID, First Greeting, Customer Rating or Weekly Story**. It erases only the workshop side: Reports products (workshop · stock · sold), materials and movements, saved Workshop models, the sent list, production jobs and material edit requests (Product IDs start again). Admins, Telegram groups and the Google-Sheet link stay.
- **Backup before every erase:** the whole workshop side is saved first (`data/backups/zero-….json` + Supabase). If the backup or the Google-Sheet archive fails, **nothing is erased**. **Settings → 💾 Backups & restore** lists the backups; **Restore** brings one back (the current data is saved as a new backup first, so a restore can be undone). `POST /api/zero/run`, `GET /api/zero/backups`, `POST /api/zero/restore` (main admin only). The old `/api/sheets/reset-all` now does the same safe reset.
- **Admin control selection (Manage Admins → 🔑 Section access):** new switch **📋 Products** (own switch; Material is now its own switch too — admins who had Workshop before keep Material + Products automatically). New **"What this admin may DO"** checkboxes (saved on tap) — Workshop: models · order · groups · sold out; Products: move to stock · sold / restock. The server refuses a turned-off action. Material keeps its Cut / Add / Edit choice on the Material page. The five customer-side parts are not part of this.
- Files: `server.js`, `workshop.js`, `reports.js`, `material.js`, `public/workshop.html`, `public/index.html`, `public/home.html`.

## v190 — Product detail + ✏️ Edit · several photos · several measurements (choose what to send) · type list ends with "Other" · description texts removed
- **Workshop → Standard / Custom:** tap a product to see **all its info** (all photos, type, measurements, material, color, handle, capacity, note) with **🛠 Order · ✏️ Edit · 🗑**. ✏️ Edit opens the same form filled in (`POST /api/workshop/catalog/update`); products already ordered keep their old info.
- **Product type** is chosen from a list that ends with **Other** — choosing Other opens a box to type the type. Same in the edit form.
- **Several photos:** choose many photos at once (up to 6 per product, ✕ to remove one) in the Standard / Custom form, and up to 8 on the **order page** (first photo = main photo of the order card; the rest are kept in `order.photos`).
- **Several measurements:** a saved product can have many measurements (➕ Add measurement). In **🛠 Order** each saved measurement shows with a quantity box — type a quantity for the ones to send (several at once, or ➕ Another measurement); each measurement is sent as its own post with the select-the-finished-pieces buttons.
- **Description texts removed** in all sections (small explanation lines and header subtitles are hidden; messages, errors and the Product ID preview stay).
- Files: `workshop.js`, `server.js`, `public/workshop.html`, `public/index.html`, `public/*.html` (styles), `public/app.css`.

## v189 — Choose the product type · prepared info lists · Product ID for every type · 🗑 Delete in Products · Sold needs a customer · one post per order with "select the finished pieces"
- **Workshop → Standard / Custom form:** the **product type is chosen** from a list (Shoe Shelf, Console Table, Chest Drawer, Center Table, TV Stand, Dining Table, Coffee Table, Wardrobe, Bed, Sofa, Cabinet, Mirror, Others). Material, Color, Handle and Shoe capacity are **prepared lists** to choose from (values saved before are added automatically; "✍️ Other" lets you type a new one). Shoe capacity shows only for Shoe Shelf; the measurement hint follows the type. The type is required.
- **Product ID for every product:** every type now has its own sequential ID prefix — CH (shoe shelf), CON, CD, CTR, TV, DT, CT, WD, BD, SF, CB, MR, and **OT** for Others / any other type (before, those used 1A, 1B …). The form shows the next ID; the order sheet shows the exact IDs the pieces will get (`GET /api/workshop/peek`). Existing IDs are unchanged and an ID is never reused.
- **Products page → 🗑 Delete:** a Delete button on every product (list, large view, detail) and **🗑 Delete (n)** for selected products. Main admin only (`POST /api/products/delete`).
- **Products page → Sold:** pressing **🔴 Sold** (one product or many selected) first opens **"attach the customer"** (search by name / ID / phone). The customer is saved on the product (shown as 👤 in Sold), and the sale is written in the customer's info (status → Customer). The server refuses Stock → Sold without a customer (`/api/products/advance`, `/api/workshop/product/sold`). New `GET /api/products/customers`.
- **Several same products in one order (e.g. ×2 or ×10):** they are sent as **ONE post** in the workshop group listing every Product ID. **✅ Finished product** opens a piece picker (☐ CH1 ☐ CH2 … · Select all · Done · Back): the workshop man selects the pieces that are finished and presses **Done**; those pieces go to the finishing group as one post, the workshop post shows what is still waiting, and the button stays until every piece is done. **The finishing group works the same way:** **✅ Finished** → select the pieces → they go to Stock; the post shows "In Stock" for them and keeps the button until all are finished. With only one piece left the button finishes it directly. Posts from v188 (one product per post) keep working.
- Files: `workshop.js`, `reports.js`, `public/workshop.html`, `public/products.html`.

## v188 — Workshop: Standard · Custom · Orders · Sent only · saved models are ordered with quantity + measurement · Telegram "Finished product" → finishing group → "Finished" → Stock
- **Workshop tabs:** only **📦 Standard · 🎨 Custom · 📋 Orders ↗ · 📤 Sent**. The Telegram groups bar has two groups: **📨 Workshop** and **🎨 Finishing**.
- **Standard / Custom = a catalog of saved models** (photo, model, type, measurement, material, color, handle, shoe capacity, note). A saved model stays only in its own section; it is not sent when saved. Custom has ⬆️ Move to standard; 🗑 deletes a model (products already ordered stay).
- **🛠 Order:** select a saved model, type the **quantity and measurement** (and a note) and send. One product per piece is created in **Products → Workshop** (Reports → Workflow, stage "In workshop") and posted to the **workshop group** with the button **✅ Finished product**.
- **Workshop man presses ✅ Finished product** → the product is posted to the **finishing group** with a **✅ Finished** button (stage "In finishing"). **Finishing presses ✅ Finished** → the product goes **In Stock** (Reports history records each step and who pressed). The pressed button turns into a "✔ …" line, so it cannot be pressed twice.
- These posts are sent by the **AMBAR bot** (only a bot can send buttons); it must be an admin of both groups. An order needs both groups chosen first. A product that could not be posted is not kept in Workflow.
- **📤 Sent** lists the sent products with photo, info, who/when and where each one is now (🛠 workshop · 🎨 finishing · 📦 stock · 🔴 sold), ☰ List / ▦ Large. Orders sent from the Orders tab stay as before.
- **Products page** shows "In workshop / In finishing" on the Workshop tab; manual advance and restock stay.
- Files: `workshop.js`, `reports.js`, `server.js` (callback `ws:`), `public/workshop.html`, `public/products.html`.

## v187 — Workshop sends only to the workshop group · full-info Standard / Custom · Sent products · new Products page (Workshop · Stock · Sold)
- **Workshop page** now has only the **📨 Workshop group**. The Sold Out group bar is gone from this page, so everything sent from Workshop goes to the workshop Telegram group only. (An already saved Sold Out group still works for Customer ID → Move → Readymade.)
- **📦 Standard** — add a product with its full info: photo, model, type, measurement, **material**, color, handle, **shoe capacity**, quantity, note. It is sent only to the workshop group (the post now shows material and shoe capacity too).
- **🎨 Custom** — prepare new models with the same full info and send them only to the workshop group; ⬆️ Move to standard stays.
- A saved product now **starts in Workflow** (= "Workshop products") instead of jumping straight into Stock. Sending it to the workshop group marks it as sent and sets its workshop stage.
- **📤 Sent** shows the **sent products** (photo, info, who/when, ×times, Send again) in **☰ List / ▦ Large**; sent orders come below; failed tries are listed only when something did not arrive. 🔄 Start from now still works.
- **📊 Products (new, Home → beside Stock view, same access as Stock view):** tabs **⏳ Workshop · 📦 Stock · 🔴 Sold**, **☰ List / ▦ Large** (remembered), search, tap a product for all its info.
  - **Advance:** Workshop → **Finished → Stock** · Stock → **Sold** · Sold → **♻️ Restock** (back In Stock). One product by its button, or **Select all** / tick several and advance them together.
  - Advancing and restocking need the Workshop (or Reports) section; Stock-view-only admins can look but not change; view-only admins cannot change anything.
- New API: `GET /api/products`, `POST /api/products/advance`. Reports history records every step. Files: `workshop.js`, `reports.js`, `server.js`, `public/workshop.html`, `public/products.html`, `public/home.html`.

## v186 — Workshop: small group bar · Standard / Custom list + large view · Custom → Standard · Sent starts from now
- **📨 Telegram groups** (Workshop group + Sold Out group) is one small bar that stays closed until tapped; the bar shows ✓ / ✗ for each group.
- **📦 Standard** and **🎨 Custom** list only the products you prepared in Workshop, with a **☰ List / ▦ Large** switch (large = big photo cards; the choice is remembered).
- **🎨 Custom:** each product has one button **⬆️ Move to standard** (`POST /api/workshop/to-standard`); the product leaves Custom and appears in Standard (kept in the product history).
- **📤 Sent** shows only what was sent **from now**: the first start of this version sets the starting point to "now" for each admin, and **🔄 Start from now** resets it again. Nothing is deleted (`POST /api/workshop/sent/reset`).
- Files: `workshop.js`, `reports.js`, `public/workshop.html`.

## v185 — Move → Readymade: select one or many products, then press Send
- Tapping a readymade product now only **selects** it (several allowed); the **🔴 Send (n) to Sold Out group** button sends them. Each sent product is marked Sold Out and the customer's info changes. No confirmation step. The explanatory notice under the selector was removed (a warning only shows when no Sold Out group is chosen). File: `public/callers.html`.

Newest first. Entries v178–v184 are the Material / Workshop / Move work done after v177; everything below "Earlier history" is the original change log, kept unchanged.

## v184 — any order can be sent · readymade = select (one or many) then Send · ♻️ Restock · Stock view + Open Google Sheet access
- **New product → workshop:** any order can be sent, whether or not the customer confirmed. Rejected orders are still blocked. The Move sheet shows if the customer confirmed.
- **Readymade product (Move ➜):** tapping a product sends it to the **Sold Out group at once**, marks it **Sold Out** and changes the customer's info (status → Customer, Last conversation). No confirmation step, no button.
- **♻️ Restock:** Workshop → Standard / Custom has a **🔴 Sold out** list; every sold product has **♻️ Restock** (returns it to In Stock). New route `POST /api/workshop/restock`.
- **Manage Admins:** two new switches, **🖼 Stock view** and **📄 Open Google Sheet**. Home hides those buttons when off; `GET /api/stock` needs Stock view, Reports or Workshop. Admins saved before this version keep both until the main admin saves their access again (`permsVer`).
- Files: `server.js`, `workshop.js`, `public/callers.html`, `public/workshop.html`, `public/home.html`, `public/index.html`.

## v183 — Workshop: Standard · Custom · Orders ↗ · stock sale updates the customer · animated "Move" button
- Workshop tabs: **📦 Standard** · **🎨 Custom** · **📋 Orders ↗** (opens the customer data page) · **📤 Sent**.
- Customer ID: the button beside the Customer ID is **Move ➜** with an animated arrow.
- A stock product sold to a customer updates that customer: status → **Customer**, Last conversation → "Bought from stock (Sold Out): CODE-MODEL"; the previous values go to the customer's history and the Google Sheet row is re-saved.
- Files: `workshop.js`, `server.js`, `public/workshop.html`, `public/callers.html`.

## v182 — Move: prepared confirmation step
- Own order → **🧾 Order confirmation & send to workshop** with a prepared confirmation page (customer, product, note, destination) and **✅ Confirm & send / ← Back**. (Readymade lost this step in v184.)
- File: `public/callers.html`.

## v181 — Material → Confirmation is a small closed bar
- ✅ Confirmation is a bar with the "N waiting" count that opens on tap; the red alert's "Review below" opens it. File: `public/material.html`.

## v180 — Material Settings is a small closed bar · separate ✏️ Edit permission
- ⚙️ Settings stays closed until tapped. Each admin has three ticks: **✂️ Cut · ➕ Add · ✏️ Edit**. Older selections keep Edit = their Add value.
- Files: `material.js`, `public/material.html`.

## v179 — Material confirmations go to a Telegram topic · choose who can Cut / Add
- The main admin picks one **confirmation group + topic** (Material → ⚙️ Settings). Every waiting request is posted there with ✅ Approve / ❌ Reject (only a main admin's press counts); the decision is posted in the same topic. **No private messages are sent** (this replaced the private bot messages of v178).
- Per-admin **Cut / Add** rights (and later Edit, v180). Admins not selected yet keep everything.
- Files: `material.js`, `public/material.html`, `server.js`.

## v178 — Material alerts · Sold Out group · customer flow for stock vs. orders
- **Material alert** on Home and on the Material page (red ringing banner, vibration on a new request, 8 s refresh). The sender sees **⏳ Waiting confirmation**.
- Workshop → Readymade lists/sends only **Standard saved** and **Custom** products (new field `wsSaved`; older Workshop products and Custom ones are detected automatically).
- **Sold Out group (+ topic)** chosen per admin on the Workshop page. A product that is in stock goes, with the customer's info, to that group and becomes Sold Out.
- Files: `material.js`, `workshop.js`, `reports.js`, `server.js`, `public/material.html`, `public/workshop.html`, `public/callers.html`, `public/home.html`.

---

# Earlier history (v77 – v177, unchanged)

## v177 — Material section on Home (Cut · Add · Edit with confirmation) · Workshop: newest orders, Sent products tab, Standard / Custom readymade
- **Home → Material** (new section, same style as Workshop) opens `/material.html`. The Material page shows every material (same data and same movement log as Reports → Material, which stays view-only) with three buttons per material: **✂️ Cut**, **➕ Add** and **✏️ Edit** (name, type, unit, low-stock alert and a stock correction). **🆕 New material** adds a material.
- **Confirmation.** The main admin's own Cut / Add / Edit apply at once. Every Cut / Add / New material / Edit made by any other admin goes to **⏳ Pending Admin Confirmation** at the top of the page; the stock does NOT change until the main admin presses **✅ Approve** (or **❌ Reject**). The sender sees his own waiting requests and the recently decided ones. Approved changes are logged in Reports → Material and the Google Sheet backup under the requester's name ("Approved by …" in the note). The Home row shows how many requests wait.
- **Access.** New admin section **🧱 Material** in Manage Admins. Admins who already have **Workshop** keep access to Material, so nobody has to be re-assigned.
- **Workshop → Order products** shows only the **newest orders that are not sent yet** (newest first, the latest one is marked). Orders already sent leave this list; rejected orders are hidden (they cannot be sent).
- **Workshop → 📤 Sent products** (new tab): all orders already sent (with Send again) and the sending log.
- **Workshop → Readymade** now has two types: **📦 Standard products** (regular models, as before) and **🎨 Custom products** (one-off custom designs: photo, name, type, measurement, **color**, quantity, handle, note). Both are saved into Stock and can be sent to the workshop group at once; custom products are marked CUSTOM in the Telegram post and in Home → Stock view. The **customer selection was removed** from the Readymade section (Customer ID → Send to workshop still sends a customer's info).
- Files changed: `material.js` (new), `public/material.html` (new), `workshop.js`, `public/workshop.html`, `reports.js` (custom + color on products), `server.js`, `public/home.html`, `public/index.html`, `package.json`, `README.md`. No change to the Google Apps Scripts. Check: `/api/workshop-version` → v177, `/api/material-version` → v177.

## v176 — Workshop rebuilt from scratch · Send to workshop from Customer ID · Stock view on Home
- **Old Workshop removed.** Production stages (workshop → finishing), materials, driver dispatch, Admin Confirmation, the monthly PDF report, Start from 0 and the Telegram stage buttons are gone (`pdfmini.js` deleted). Reports stays view-only (its Dispatch tab is removed; Material is read-only).
- **New Workshop (`workshop.js`, `public/workshop.html`).** Each admin chooses ONE workshop group (+ topic) once. The old workshop group of every admin is kept automatically on the first start. Posts go from the admin's own Telegram account, or from the AMBAR bot if the account is not connected (the bot must be in the group).
  - **📋 Order products** — every order with its customer. **Send** posts the product photo, order ID, measurement, details **and the customer info** (name, Customer ID, phone, location). An order already sent shows "Sent" (Send again is possible); rejected orders cannot be sent.
  - **🛋 Readymade products** — **➕ New readymade product** (photo, model, type, measurement, quantity, handle, note) is saved straight into **Stock** (Product IDs CH1…, CON1…, 1A… as before) and can be sent at once. Products already in stock can be sent one by one or many together, with an optional customer's info. Sold Out for everyone; delete for the main admin. Older Workflow products can be moved to Stock.
  - **🕘 Sent** — the log of everything sent (ok / failed with the reason).
- **Customer ID → 🛠 Send to workshop.** In the customer details (tap a customer), a button at the top beside the Customer ID opens that customer's orders (the newest unsent one is pre-selected) and the stock. Send → the workshop group, with this customer's info.
- **Home → Stock view.** Every in-stock product with its photo; tap a card for all info (ID, model, type, measurement, handle, category, capacity, location, kind, sales, dates, note). Search box, refreshes every 30 s. New route `GET /api/stock` (every assigned admin).
- Files changed: `workshop.js` (new), `public/workshop.html` (new), `public/callers.html`, `public/home.html`, `public/reports.html`, `public/index.html`, `reports.js` (`wsStockView`), `server.js`, `package.json`, `README.md`. Check: `/api/workshop-version` → v176.

## v175 — Material Add needs Main Admin confirmation; Confirmation Movements on top
- **Material Add → Pending Admin Confirmation.** When an admin (not the main admin) submits **New material** or **➕ Add** stock in Workshop → Material, nothing is added to the Material Stock. The request goes to a pending queue (`materialAddRequests` in the Reports data) and shows **⏳ Pending Admin Confirmation**; a pending "+qty" pill also appears on the material row. The submitter's Material topic (if chosen) gets a "waiting for confirmation" post.
- **Main admin** approves or rejects: **Approve** applies the add (new material or +qty, logged in Reports → Material and the Google Sheet backup under the requester's name, "Approved by …" in the note); **Reject** leaves the stock unchanged. A decision post goes to the Material topic. If a request can no longer be applied (e.g. the material was deleted), it is closed with a message. The main admin's own adds are applied at once (nobody above him to confirm). Cut behaviour is unchanged.
- **Confirmation Movements** is now the very first section on the Workshop page (above settings, tabs and everything else). Sender admin: own pending material requests and cuts, plus the last decided ones (✅ Approved / ❌ Rejected). Main admin: everything waiting, with Approve / Reject (shown only when something waits). It refreshes every 15 s.
- The Admin Confirmation sheet and the red number on Home / Workshop now count material adds and cuts together.
- New route `POST /api/workshop/material/add-decide` (main admin only). `/material/add` and `/material/move` return `pending: true` for non-main admins. Start from 0 keeps pending requests.
- Files changed: `reports.js`, `workshop.js`, `public/workshop.html`, `README.md`. Check: `/api/workshop-version` → v175.

## v174 — Modern dashboard, Admin Confirmation, view-only Reports, CH / CON product IDs, admin assignment
- **Admin Confirmation button** (Home, opposite the "Ambar Furniture" title; also in the Workshop header) — **main admin only**. Red number = pending inventory movements (material cut requests waiting for approval). The dot under it is the cutter status: amber and pulsing = "N cutter actions awaiting approval", green = "Cutter clear". Tapping it opens the confirmation sheet (Approve / Reject). New route `GET /api/workshop/confirmations` (main admin only, refreshed every 20 s on Home).
- **Reports is view-only** for Workflow, Stock, Stock view and Material. All write buttons are hidden, and every old write route (`/api/reports/product/*`, `/api/reports/material/*`) now answers 403. Create / edit / delete happen only in **Workshop**: Material tab (✏️ edit for Workshop admins; 🛠 fix stock, 🗑 delete for the main admin) and the new **Records** tab (✏️ edit for Workshop admins, 🗑 delete for the main admin). The same handlers are reused, so the Google Sheet backup is triggered exactly as before.
- **Workshop → Reports, live.** New Reports tab **🚚 Dispatch**: every driver dispatch (on the way / delivered) and every product in production, with the assigned admin. Workflow rows in Reports also show the assigned admin. Fed by `reportFeed()` of the Workshop module; Reports already refreshes every 5 s.
- **Sequential product IDs:** Shoe Shelf (footwear) → **CH1, CH2, CH3…**; Console products → **CON1, CON2…**. Numbers only go up; a deleted ID is never reused. Other product types keep 1A, 1B… Older Z-IDs stay as they are.
- **Assign admins to production activities** (Workshop → Progress): under each job in *In workshop* / *In finishing* a manager (main admin or any admin with the Workshop section) picks the admin responsible. The assigned admin can press Finished on that job even if another admin created it; the main admin can act on every job.
- **Main admin only:** Admin Confirmation, cut approval, product delete, material delete / stock fix / re-arrange, product undo / date correction, monthly report settings, Start from 0 (and the existing Reports connect / disconnect / reset).
- **Google Sheet:** same Apps Script, same one-way backup. The backup also re-runs by itself every 2 minutes if something changed since the last backup or the last backup failed (before: only on a new day).
- Files changed: `reports.js`, `workshop.js`, `server.js`, `public/home.html`, `public/workshop.html`, `public/reports.html`, `package.json`, `README.md`. No change to `reports-sheet-script.gs` — no new Apps Script deploy needed. Check: `/api/workshop-version` → v174.

## v173 — ⚙ Workshop settings: monthly PDF report + Start from 0
- **⚙ Settings button** (gear symbol, top right of the Workshop page). It opens a settings sheet with: the Telegram places (the old place settings), the **Monthly report** and **Start from 0**.
- **Monthly report (PDF, sent by the bot).** When an Ethiopian month is finished, the AMBAR **bot** sends one PDF to every main admin and the **new month starts** (the next report counts only the new month). The PDF holds everything: sold products, finished (moved to stock), in stock, in progress / workflow, workshop jobs, driver dispatches, all materials (in / out / stock now), material movements, standard products and the workshop activity — with product photos.
  - If the bot cannot send it (an admin never pressed Start in the AMBAR bot chat), it is retried every 10 minutes (about 2 days) and the settings sheet shows it as "Waiting to be sent".
  - Main admin can switch the automatic report off, and can switch on **"also start from 0 after it is sent"** (off by default). That automatic reset only clears the movements of the finished month.
  - **📄 Send this month's report to me now** sends the month so far to your own chat with the bot.
- **Start from 0** (main admin only, type ZERO). First the bot sends the full PDF (everything since the last start). If the PDF cannot be sent, **nothing is deleted** (a "Reset anyway (no PDF)" button appears). If the reports Google Sheet is connected, the old tabs are kept as "Archive …" like the Reports reset. Then only the old movements are cleared:
  - **Kept:** standard products · Progress (jobs in the workshop / finishing) and Workflow orders · products In Stock · every material and its stock · pending cut requests · deliveries still on the way.
  - **Cleared:** Sold products · the material movement list · decided cut requests · delivered driver dispatches · finished jobs that are already delivered (or sold) · the workshop activity log.
- The PDF is made inside the app (new file `pdfmini.js`, no new package). Text in other scripts (e.g. Amharic) cannot be drawn with the built-in PDF font and shows as "?".
- Files changed: `workshop.js`, `reports.js`, `server.js` (passes the main admin list), `public/workshop.html`, new `pdfmini.js`, `README.md`. Check: `/api/workshop-version` → v173.

## v172 — Each topic only once, Photo as photo, Delivered button in the driver topic, working material Cut
- **Each topic can be assigned only once.** The admin chooses his own places (Workshop, Finishing, Stock, Driver, Material). A topic already used by another admin, or by another place of the same admin, is hidden in the pickers, and Save refuses it too.
- **✂️ Cut** (Material tab) now cuts at once for the main admin: stock goes down, the movement is saved in **Reports → Material** (and the Google Sheet backup) and it is posted in the Material topic if one is chosen. Before, this button only sent a pending request.
- Material dispatch → Cut uses the same flow. A failed Telegram post (or no Material topic) no longer undoes the cut; it stays saved in Reports and the message tells you what happened.
- Other admins still send a cut request that the main admin approves.
- Dispatch photos are now sent as a real **photo** (before, the picture had no file name, so Telegram showed it as a file). Applies to every post sent from the admin's own account (workshop, finishing, stock, driver).
- **✅ Delivered** is now a button in the **driver topic**: right under the dispatch message the bot adds one small reply with the button (a user account cannot attach buttons; the dispatch itself is still sent from the admin's own account). The driver presses it when the product arrives: the button message changes to "✅ DELIVERED · name · time", and 
- No separate bot message about the delivery is sent to the admin any more (only the button message in the driver topic changes to ✅ DELIVERED).
- **Finished order** now lists only the **customers who have an available finished order** (real order record, not rejected, finished, not yet with the driver). Tap a customer → choose the product if there are several → the product and customer info open (photo, Product ID-Model, order ID, size, quantity, name, phone, location, balance) → 🚚 Send to driver.
- The mini app no longer has a Delivered button. Driver dispatch → **On the way** (waiting) and **✅ Delivered products** (full list with the time and who pressed it); the sheet refreshes by itself while open.
- The AMBAR bot must be in the driver group (as admin) so it can post the button.
- Files changed: `workshop.js`, `server.js` (forwards `wdel:`), `public/workshop.html`, `README.md`. Check: `/api/workshop-version` → v172.

## v171 — Dispatch rebuilt: two small buttons at the bottom
- The old **Send & Dispatch** tab (Driver dispatch + Material dispatch) was removed completely, with its route `/api/workshop/dispatch/send`.
- Production & Dispatch now ends with two small buttons fixed at the bottom of the page: **🚚 Driver dispatch** (badge = deliveries on the way) and **🧱 Material dispatch**. Each opens a sheet.
- **Driver dispatch** → posted in the Driver topic from the admin's own Telegram account (never the bot): product photo, Product ID-Model, customer name / phone / location (+ map link), **remaining balance** and an optional note.
  - 🛋 *Readymade sale*: choose a readymade product (Reports → Stock, or already Sold Out), pick the customer from the directory (or type), write the remaining balance.
  - 📦 *Finished order*: choose a finished order; customer and balance are filled from the order (Payment − Advance, or 0 when Paid in full) and can be edited. The order then leaves the old Progress "Send to driver" button.
  - **On the way** list with **✅ Delivered**: a Telegram user account cannot attach inline buttons, so the button is in the mini app. Pressing it posts "✅ DELIVERED" as a reply to the dispatch message in the Driver topic. **Remove** takes a wrong entry off the list (the Telegram message stays).
- **Material dispatch** → Material topic, from the admin's own account:
  - **✂️ Cut**: choose the material, write the amount → posted in the group AND taken off the stock (and written in the movement log / Sheet backup) at the same moment. If the Telegram post fails the stock is put back. Admins who are not the main admin still send a *cut request* that the main admin approves (v165 rule).
  - **📤 Send available materials**: every material with stock > 0 and its quantity.
- Fix: text-only posts from the user account were missing `parseMode: "html"`, so `<b>` tags appeared literally (also affected the v165 cut-request posts).
- Files changed: `workshop.js`, `reports.js` (wsCutNow, wsRevertCut, wsStockProducts), `public/workshop.html`, `README.md`. Check: `/api/workshop-version` → v171.

## v165 — Material cut approval + user-account topic sending
- Added a dedicated **Material topic** setting.
- Material **Cut** now creates a pending request; stock is reduced only after the **main admin approves** it.
- Main admin sees pending cuts in Workshop → Material and can Approve/Reject. Approved cuts are recorded in the shared material movement log and Google Sheet backup.
- Cut requests and approval/rejection notices are sent to the selected Material topic from the connected **user Telegram account**, not the bot.
- Workshop, Finishing, Stock and Driver production messages now send from the connected admin's **own Telegram account** to the selected topics.
- The mini app is the control center for approvals and production actions.
- Important: Telegram bot callback buttons are not used for these user-account production posts; the mini app controls the workflow.

## v164 Color, Send to driver, hide finished orders
- "Which order?" lists only UNFINISHED orders: an order whose products are all finished (or already sent to the driver) is not shown any more.
- Add sheet (when Order is chosen) and Custom product have a Color box: choose from the list or type any color. It is written in the workshop message under ADDITIONAL TEXTS.
- New optional DRIVER place in the Workshop settings (group + its Driver topic), like Workshop / Finishing / Stock.
- Finished ORDER → Stock post gets "🚚 Send to driver". READYMADE → after "🔴 Sold Out" the post gets "🚚 Send to driver" (not before). The same button is in Progress → Finished lately. The driver post has AMBAR FURNITURE, bold Product ID-Model, Order ID, measurement, quantity and (for orders) customer name, phone, location and delivery date. Sent once only.

## v163 "Which order?" shows all orders + typed order ID
- The "Which order?" box (Add sheet and Custom product) now lists ALL your orders (any status, even already sent), and has "✍ Type the order ID…" to type one by hand.
- The order ID (chosen or typed) is written in the workshop Telegram message as "Order ID: …" under the bold Product ID-Model lines.

## v162 Material search + add/cut only in Workshop
- Workshop → Material has a search box (name, type, unit, table).
- Reports → Material no longer has New material, ➕ Add or ✂️ Cut (buttons and server routes removed). Materials are added / cut only in Workshop; Reports keeps edit, fix stock, delete, drag order, history and the movements list.

## v161 Material section in Workshop
- New first tab "Material" at the top of the Workshop page: the same materials and movement log as Reports → Material (shared data, nothing duplicated).
- New material, ➕ Add and ✂️ Cut work from Workshop; changes show in Reports at once (and in its Google Sheet backup), and the other way round.

## v160 Workshop-only products, new Product IDs, short workshop message
- Reports no longer has "➕ New product" (and the /api/reports/product/add route is gone). Products are added only in the Workshop section. "➕ New material" stays.
- Reports → Stock view lists every product separately (own Product ID + model, e.g. Z1-E1); no more grouping with ×2, ×3.
- Product IDs: Shoe Shelf keeps Z1, Z2 … Every other product type / order uses 1A, 1B … 1Z, 2A … 2Z, 3A … The Workshop page previews the right IDs for each product type.
- Workshop Telegram message is now: AMBAR FURNITURE (top) · bold "ProductID-Model" (one line per unit, e.g. Z1-E1) · Measurement 120*35*120 · Quantity · Additional texts. (Finishing and Stock posts are unchanged.)

## v159 Workshop standard products + redesign
- Every admin with the Workshop section can now add, change and delete standard products (before, only the main admin saw the input).
- Standard tab: always-visible Add product button, an Add tile, search, and a clear empty state with an Add button.
- Every product sent to the workshop (readymade, order, custom) gets one Product ID per unit (orders too, from the same Z/Y/X sequence): Z1..Z40, Y1..Y40 … (E skipped), then OZ1..OZ40, OY1.. (quantity 4 = 4 IDs).
- Standard and custom products have a Product type (Shoe Shelf, Console Table, Chest Drawer, Center Table, TV Stand, Dining Table, Mirror, or Other). It is saved to Reports and shown in the Telegram message.
- Product IDs always start from the first free ID (Z1) and skip IDs already used.
- Choosing a standard product (or custom design) and a quantity shows the Product IDs it will get, live, in the Add sheet.
- Orders tab shows the Product ID each order will get (reserved so it matches the Telegram message). Telegram workshop message lists all Product IDs with a count.
- "List to send" shows the Product IDs each line will receive before it is sent to the workshop group.
- Progress tab now also lists every job linked to a product that is in Reports Workflow (e.g. N6 "In workshop"), even when another admin sent it.
- Workshop page redesigned: refreshed header, sticky icon tabs, softer cards, modern product grid.

## v158 Reports ↔ Workshop Workflow Products
- Workshop's Workflow Products tab is now a live view of every Reports product whose status is Workflow (READYMADE and ORDER), with Reports as the source of truth.
- Existing Reports products can be sent to Workshop and linked to a job; already-linked products show the current Workshop stage and cannot be sent twice.
- Workshop stage changes are written back to the Reports product (In workshop / In finishing). Finishing moves the same Reports product to Stock, so it leaves Workflow automatically.
- The Workshop tab is renamed Workflow Products and shows Reports product code, order type/reference, priority, and active stage.


## v157 Workshop reset and live synchronization
- Workshop queue now starts fresh at deployment cutover; older Workshop jobs remain stored but are hidden from the current board.
- Orders queue shows only eligible orders created after the cutover timestamp.
- Report Workflow products already linked to a Workshop job are removed from the Readymade send display and shown only in their current production stage.
- Reports refreshes every 5 seconds and Workshop every 10 seconds while visible, so Telegram Sold Out/Restock and stage changes appear promptly.
- Index page received responsive desktop/mobile layout polish.

# v153 — Workshop → Finishing → Stock chain, orderable confirmed orders, fixed Telegram group picker
- **Orders tab:** only orders the customer **CONFIRMED** and whose card was **DELIVERED** are listed and can be sent (button **Send** per order). Rejected, still-waiting and undelivered ("failed") orders are removed from the list, and the server refuses them too.
- **Telegram group selection fixed:** two places per admin — **Workshop** and **Finishing** — each a group or one topic of a group. Pick from "My groups" (groups with topics are marked), then pick the topic **by name** from a real topic list (no more typing a topic number). A pasted link is checked: a message number in a normal link is no longer mistaken for a topic. New **Check the bot** and a test message that goes to both places.
- **The chain:** a job (order / readymade / standard product / new design) is posted by the **AMBAR bot** in the **Workshop** topic with the button **🛠 Finished workshop** → it is posted in the **Finishing** topic with the button **✅ Finished** → the product moves to **Stock** in Reports. The same two buttons exist in the mini app (**Progress** tab).
- **Connected to Reports:** every job creates its product(s) in **Reports → Workflow** (ORDER or READYMADE, with the photo and a Prod ID); **✅ Finished** moves them to **Stock** (Ethiopian date + time, history line, Google Sheet backup). Readymade products already in Workflow can be sent from the **Readymade** tab.
- **Connected to the orders:** the order keeps `workshop` = stage (In workshop / In finishing / Finished · in stock) with who and when; the Orders tab shows it.
- The bot must be a member (best: admin) of the group — a Telegram user account cannot send buttons. Browsing groups/topics still uses the admin's own Telegram account.
- The old mode "without confirmation" was removed (only confirmed + delivered orders are orderable); an admin who had it is treated as "after the customer confirms".
- Files changed: `workshop.js`, `reports.js`, `server.js` (button callback + 2 context items), `public/workshop.html`. Check: `/api/workshop-version` → v153.

# v152 — Workshop: progress-only views, Custom product tab, Telegram sending fixed, modern look
- **Orders** tab now shows only orders IN PROGRESS (rejected by the customer and paid-in-full/completed orders are hidden). It is a view only — nothing is sent from it.
- **Readymade** tab now shows only UNFINISHED readymade products (still in Reports → Workflow). Finished (in stock) products are hidden. View only — no send.
- **Standard** tab has two sub-tabs: **Standard products** and **Custom product** (new design: photo + name + quantity + measurement + optional order + notes → added to the list → sent to the workshop).
- **Telegram fix:** a failed send was shown as "Sent" (the server overwrote `ok:false`). Now the real result and the Telegram error are shown, and the list is kept when sending fails.
- New modern design for `index.html` and `workshop.html`.
- Files changed: `workshop.js`, `reports.js`, `public/workshop.html`, `public/index.html`, `package.json`. Check: `/api/workshop-version` → v152.

# v151 — Workshop: STANDARD PRODUCTS → quantity + measurement → Order / Readymade → send
- Workshop page → new tab **🧰 Standard**. The **main admin** makes the standard products once (➕ New standard product: name + photo + standard measurements, one per line; ✏️ to change or delete). Every admin who has Workshop can choose from them.
- Tap a standard product → choose **Quantity** (− / + / type), **Measurement** (tap a standard one or type your own), and decide **📦 Order** or **🛋 Readymade**. For an **Order** you also pick *which order* (only your own orders) — its **Order ID** goes to the workshop. Add **additional notes** if needed.
- Each choice goes into a **list**; add as many products as you want, then **📨 Send list to workshop**. The workshop receives, per product: the standard photo + (ORDER: order ID) + product name + quantity + measurement + notes + who sent it. Sent from the admin's own Telegram account to the admin's own workshop group.
- Files changed: `workshop.js`, `public/workshop.html`, `package.json`. Check: `/api/workshop-version` → v151.

# v150 — WORKSHOP: send orders + readymade products to the private workshop Telegram group (per admin)
- New page **/workshop.html** (Home → **Workshop**) and new section **Workshop** in **Manage Admins** — the main admin ticks it for each individual admin. Main admins always have it.
- **Every admin has HIS OWN settings**: his own workshop group (+ topic) and his own sending mode. Picked from “My groups” (the groups his own Telegram account is in) or pasted as a link / @username / id (right-click-style: long-press a message in the group → Copy link; it also carries the topic).
- **Three ways for orders to reach the workshop** (per admin): 🖐 manual (button on each order) · ✅ automatically AFTER the customer confirms · ⚡ automatically WITHOUT confirmation, the moment the order is created. Sending manually an unconfirmed / rejected order asks “send without confirmation?” first.
- **Readymade products**: the in-stock readymade products of Reports (photo, size, handle, Prod Ids) are listed on the Workshop page — tick some (or all) and send them to the same group.
- Sent from the admin’s OWN connected Telegram account (not the bot). The workshop gets the product photo + production details only — **no phone, no payment, no customer contact**. A log of the last sends is shown on the page.
- Files: new `workshop.js`, `public/workshop.html`; changed `server.js`, `reports.js`, `public/index.html`, `public/home.html`, `package.json`. Check: `/api/workshop-version`.

# v149 — Fresh package of the Reports fix (no more “hasPerm is not a function”)
- Same fix as v147/v148, with the build tag raised to v149 so you can see the new files are really running: Reports → ⚙ must say `page v149 · server v149`. If the server part says v148 or OLD, the server was not updated: deploy the whole folder and restart.
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v148 — Version check for the “hasPerm is not a function” error
- The Reports ⚙ sheet now shows `page v148 · server v148`. If it says **server OLD (not updated)** or the error is still there, the server is still running old files: deploy the **whole folder** of this zip (server.js, reports.js, public/…, package.json) and restart / redeploy.
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v147 — Fix: “hasPerm is not a function” when opening Reports
- `reports.js` no longer depends on `server.js` passing `hasPerm` (older `server.js` files did not): it has its own safe check. If you still see an error after redeploying, make sure the **whole folder** (including `server.js`) from this zip is deployed, not only some files.
- Files changed: `reports.js`, `package.json`.

# v146 — Stock → Telegram: assign ALL sender admin accounts · each sends daily at its own time
- **Reports → ⚙ → Stock → Telegram → ⏰ Admin accounts that send the stock every day:** tick any admins (or **Select all admins**) and set a **time for each**. Every day, at its time, the stock is sent **from that admin's own Telegram account** (main admins, assigned main admins and assigned admins). The list shows who is connected and the last result of each sender.
- All senders use the same destinations (group / topic and the optional private admins). An admin whose Telegram account is not connected is skipped that day and shows ⚠️.
- **📨 Send now** still sends from the account of whoever presses it.
- Existing setting (single sender + time) is converted automatically.
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v145 — Stock → Telegram: add / remove groups & channels · pick the topic (also several)
- **➕ Add from my Telegram groups & channels** lists the groups and channels of the sender's own Telegram account (public or private). A group with topics shows a **topic list with tick boxes** — tick one or several topics (or "General / whole group") and press **Add**. Channels and groups without topics are added directly.
- Every added group shows **🗂 Topic** (change / choose the topic later) and **✕ Remove**. Main admins: add / remove / topic changes are saved immediately; other admins use them for their own send.
- Still possible: paste `@username` or a topic link. Private sending to admins stays optional.
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v144 — Stock → Telegram: private sending OPTIONAL · Telegram group (also private) + TOPIC
- **Reports → ⚙ → Stock → Telegram:** new **📣 Telegram group / channel** section. **🔎 Choose from my Telegram groups** lists the groups the sending person's own Telegram account is in (private ones too); if the group has topics, pick the **topic** and the stock goes into that topic. You can also paste a link/username (`@mygroup`, or a topic link like `https://t.me/c/1234567890/5`).
- **Sending privately to admins is now optional** — tick/untick **Also send privately to admins**; with it off only the group/topic gets the stock.
- Still sent from the account of whoever presses **Send now** (daily send: the chosen admin's account). READYMADE products only.
- The sending account must be a member of the group (admin for a channel) and allowed to post in the topic.
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v143 — Stock → Telegram: sent from YOUR own account · group / channel username
- **📨 Send now** works for every admin who can open Reports (main admin, assigned main admin, assigned admin). It is sent **from the account of the person who presses it** — never from someone else's. If that person's own Telegram account is not connected the app says so.
- **Daily automatic send:** the sender can now be any admin whose own Telegram account is connected (main admin switches it on).
- **New: 📣 Telegram group or channel username** (e.g. `@mychannel, @mygroup`, several allowed). The stock is sent there too. The sending account must be a member of the group / an admin of the channel.
- The sender is skipped in the recipients list (nobody messages himself). Last send shows who sent it.
- READYMADE products only (unchanged).
- Files changed: `reports.js`, `public/reports.html`, `package.json`.

# v142 — Stock view shows ORDER products · Telegram sends READYMADE only
- **Reports → 🖼 Stock view** shows every product in stock, READYMADE and ORDER; ORDER products carry an **ORDER** tag (card, list and the opened product).
- **📨 Daily stock → Telegram** (and Send now) sends **READYMADE products only** — ORDER products are never sent.
- Files changed: `public/reports.html`, `reports.js`, `package.json`.

# v141 — Stock view: tap a product → big photo + description, handle, capacity
- Opening a product in **Reports → Stock view** now shows the large photo (whole picture, not cropped), the **Description**, handle, shoe capacity, type and group, then every Prod Id with its own photo, description and note.
- Files changed: `public/reports.html`, `package.json`.

# v140 — Stock view: same model + same handle + same measurement = one product
- **Reports → 🖼 Stock view** (and the daily Telegram stock message): products count as the SAME product only when the **model name, handle type and measurement (Description)** are all the same (×2, ×3 …). A different handle **or** a different measurement makes a separate product with its own photo.
- Files changed: `public/reports.html`, `reports.js`, `package.json`.

# v139 — Interested customers in the Google Sheet: golden shiny text
- **Google Sheet → Customers Data:** new column **⭐ Interested In** (products + note). Every interested customer row (something in that column, or Status = Interested) shows in **bold shiny gold text (#FFD700) on a deep dark background** so it glows. It follows the data automatically (conditional format).
- To apply: redeploy; paste the new `google-sheet-script.gs` (version `v94`), Deploy → Manage deployments → ✏ → New version → Deploy, then Customers Data → sync all.
- Files changed: `server.js`, `google-sheet-script.gs`, `README.md`.

# v138 — Reports: clean, modern, less crowded design
- **Look only — every function is the same.** Calmer colours, more space, one summary strip, simple tabs, softer cards.
- **One main button per product / material** (✅ Finished · 💰 Sold · ➕ Add · ✂️ Cut). Edit, Dates & times, History, Undo, Fix stock and Delete are inside a **⋯** menu with clear names.
- Smaller headings, no all-capital labels, and the red text for finished / sold products is kept.
- Files changed: `public/reports.html`, `package.json`.

# v137 — Sheet: one-line texts · Workflow columns removed · black line after every stock · red low material · Fix stock · confirmations
- **Google Sheet (all tabs):** texts run **horizontally on one line** (no more wrapping downwards); every column is widened to fit its longest text.
- **Workflow tab:** removed *Delivery Date · Sales Name · LOCATION · CHANGES · COR.* (the app still keeps these fields).
- **Stock tab:** a **black line** at the end of every stock table (SHOE SHELF · OTHERS · GADGETS).
- **Material tab:** **10 DAY 1 · 2 · 3** is bigger and bolder; a material with quantity **below 5** has its whole row in **red** (also in the app list/cards and the PDF).
- **Mini app → Material:** new **🛠 Fix stock** button — type the real quantity when a wrong one was inserted. It is saved in *Recent movements* as a correction (who, date, time, reason) and the sheet follows.
- **Confirmation for all movements:** ➕ Add · ✂️ Cut · 🛠 Fix stock · 💰 Sold · new product / material · edits · date changes now ask "are you sure?" (showing before → after) before saving. Finished · Undo · Delete already asked.
- To apply: redeploy the folder; paste the new `reports-sheet-script.gs` (version `reports-13`), Deploy → Manage deployments → ✏ → New version → Deploy, then Reports → ☁ → Back up now.
- Files changed: `reports.js`, `public/reports.html`, `reports-sheet-script.gs`, `package.json`.

# v135 — Sheet: black text · black line between 10-DAY blocks · wrapped text · Sold type + dates/times in the app
- **Google Sheet (all tabs):** every text is **black**. Only red: **sold products** (Stock tab) and **products moved to Stock** (Workflow tab). Cells that had white/red text on a dark fill now use a lighter fill so the black text is readable.
- **Material tab:** a solid **black line** now separates **10 DAY 1 · 2 · 3** (and stays at the end).
- **Long text:** every cell wraps and the row grows to fit, so nothing is hidden or runs outside its box.
- **Mini app → Reports:** **💰 Sold** has *Sold type* (Automatic / S.TODAY / SOLD), sold date and sold time. New **🕒 Dates & times** button (Workflow, Stock, Sold; list and card) edits the Started, Finished (moved to Stock) and Sold date + clock time and the Sold type. Saved in the history and in the Google Sheet.
- To apply: redeploy the folder; paste the new `reports-sheet-script.gs` (version `reports-12`), Deploy → Manage deployments → ✏ → New version → Deploy, then Reports → ☁ → Back up now.
- Files changed: `reports.js`, `public/reports.html`, `reports-sheet-script.gs`, `package.json`.

# v134 — Customer ID ⇄ Telegram name · Material sheet: second table without the header
- **Customers Data → add / edit:** new **✈️ Telegram name** field next to the Customer ID. Pick the Telegram account (name · @username) the bot has seen; the link is saved on the customer and the same Customer ID then shows beside that Telegram name in the customers list, the customer view and the **Orders → choose customer** list (choosing it also picks the Customer ID and creates the Order ID). A customer with the same @username is matched automatically; one Telegram account can belong to only one Customer ID. Orders of a linked Telegram account get that Customer ID and Telegram name.
- **Google Sheet · Material tab:** only the first table keeps the weekday row and the heading (No · Material · Type · Unit · Avilable · Opening Stock · dates · Total Used · NOTE). The second table (LAMINATE, PLYWOOD & OTHERS) continues directly under the first, with no heading.
- **Red text** for products moved to Stock and for sold products is in the script since v133 — paste the newest `reports-sheet-script.gs` (version `reports-11`), Deploy → Manage deployments → ✏ → New version → Deploy, then Reports → ☁ → Back up now.
- Files changed: `server.js`, `public/callers.html`, `public/index.html`, `reports-sheet-script.gs`, `package.json`.

# v133 — Reports: red text for finished / sold · new month starts clean · Material in two tables (reference order) · hold & drag to rearrange
- **Workflow:** when a product is pressed **Finished → In Stock** it stays in Workflow for the rest of that Ethiopian month under **✅ Finished → In Stock**, with **red text** (app, PDF and Google Sheet row). In the new month it is gone from Workflow.
- **Stock:** when a product is **Sold** its text turns **red** (app Sold list, PDF, Google Sheet row). The **Sold** list shows this Ethiopian month only; **📂 Show earlier months** brings the older sales back.
- **New month sheet = available products only:** the new month's Workflow tab has only products still in progress; the Stock tab has only products still in stock. Finished and sold products stay in the tab of the month they happened in. (Nothing is deleted from the app.)
- **Material:** two tables, in the reference order. Table 1 *OAK & NORMAL MDF*: OAK 6, OAK 18, NORMAL MDF 6 · 10 · 12 · 18. Table 2 *LAMINATE, PLYWOOD & OTHERS*: LAMINATE 18 GRAY, 18 RED/WOOD, plywood/suf 6 · 8 · 12, chipped 12, LAMINATE 6 white, LAMINATE WHITE/cream 18, LAMINATE WHITE 18, AUSTRALIA 4 BY 5 · 7 BY 5, MORALE 4 BY 5 · 7 BY 5, uv black 18. They are created once with quantity 0 (a material you already had with the same name + type keeps its quantity and just moves into place). New materials are added at the end of table 2 unless you choose another table. The Google Sheet Material tab and the PDF use the same two tables and order.
- **✋ Hold and drag:** hold a material for about half a second, then drag it to a new place — inside its table or into the other table. The order is saved by itself and is used by the PDF and the Google Sheet. (Turned off while the search box is used.)
- **Start from 0** now re-creates the two reference tables (all at 0).
- To apply: redeploy the folder; paste the new `reports-sheet-script.gs` (version `reports-10`), Deploy → Manage deployments → ✏ → New version → Deploy.
- Files changed: `reports.js`, `reports-sheet-script.gs`, `public/reports.html`, `package.json`.

# v124 — Interested customers · Reports ⚙ settings · modern Reports & Weekly Story design
- **Reports:** Make PDF, Google Sheet backup, Daily stock → Telegram and Start from 0 now live in the **⚙ gear** (top right). The bottom bar and the "☁ Backup ✓ date" chip are removed.
- **Reports and Weekly Story** have a new, more professional look (header, tabs, cards, buttons, forms).
- **Interested / special customers** with product selection (order page after sending, Customers Data form, list filter).
- Fix: First Greeting `getAppAdmins is not a function`.

# v122 — First Greeting switch = main admin only · Reports: list view default, Stock view after Material, daily stock to Telegram, ORDER type, real sales name
- **First Greeting → 🤖 Automatic first greeting:** only the **main admin** can switch it ON/OFF. The main admin sees one switch per admin (main admins + assigned admins) and sets each one; an assigned admin sees the state, the switch is locked (🔒) and the server refuses the change. Assigned admins can still write their own greeting text.
- **Reports:** the **☰ List view is now the default** (▦ Cards still one tap away). **🖼 Stock view** now comes **after Material**.
- **📨 Daily stock → Telegram (Reports → 📨 Telegram, main admin):** every day at the chosen Addis Ababa time the Stock view is sent to **every admin** (main + assigned): one message per model (same model + same handle = one message ×N) with the **photo**, **📏 size** (Description), **👟 shoe capacity**, **🔧 handle type** and the Prod Ids. It is sent **from the main admin's own Telegram account** (the one connected with the QR) — not from the bot and not from the mini app. **📨 Send now** tests it. The main admin's Telegram account needs an existing chat with each admin (open one once if Telegram says it cannot find them).
- New product field **Shoe capacity** (e.g. 24 pairs). The product's **Description** is used as the size.
- **Order Type is now READYMADE / ORDER** (CUSTOM is replaced everywhere: app, PDF, Google Sheet; old records are converted).
- **Sales info = the real mini-app salesperson.** When you press 💰 Sold the Sales Name (suggested from the mini-app admins, empty = you) is saved as the sales info — in the app, the PDF and the Google Sheet STOCK tab (SELSE INFO column) instead of S.R / S.O.
- **Google Sheet:** new products are at the **bottom** (oldest first, newest last — also for products saved in the same minute) on the Workflow and Stock tabs. Paste the new `reports-sheet-script.gs` (version `reports-9`) and deploy a New version.
- Files changed: `greetings.js`, `reports.js`, `reports-sheet-script.gs`, `server.js`, `public/greeting.html`, `public/reports.html`, `package.json`.

# v121 — Customer view (Make order · Edit) · Reports: Handle type, product photo, Stock view, List view, Recent movements
- **Customers Data → 📋 Customers:** tap a customer and a **view** opens (all the customer's information) with two buttons: **🧾 Make order** (opens the order page with this customer already chosen — Customer ID, name, phone, location, @username and the automatic Order ID are filled) and **✏️ Edit** (opens the customer in the Add / Update form).
- **Reports → New product / Edit:** new **Handle type** field (suggests the handle types you already used) and a **📷 Product photo** upload (shrunk to a small JPEG in the phone; change or remove it when editing). The handle is also in the PDF and in the Google Sheet backup (inside the Description cell, so your sheet layout stays the same).
- **Reports → 🖼 Stock view (new section):** shows the products that are IN STOCK by photo. **Same model + same handle = ONE photo with ×2, ×3 …** (tap it to see every Prod Id and press 💰 Sold / ✏️ on each). **Same model but a different handle = a separate photo.** The moment you press *Finished → In Stock* in Workflow the product appears here.
- **▦ Cards / ☰ List switch** on Workflow, Stock, Stock view and Material (remembered on the phone). Cards also show the product photo.
- **Material:** **🕘 Recent movements** is now its own section (all adds, cuts and new materials, grouped by Ethiopian day) next to **🧱 Materials**.
- To apply: redeploy the folder; paste the new `reports-sheet-script.gs` (version `reports-8`), Deploy → Manage deployments → ✏ → New version → Deploy (only needed so the handle shows in the sheet).
- Files changed: `reports.js`, `reports-sheet-script.gs`, `public/reports.html`, `public/callers.html`, `public/index.html`, `package.json`. Photos are saved in `data/report-photos` and also in Supabase (`app_settings`, key `rphoto_<id>`) so they survive a restart.

# v120 — Admin section access · Ratings end at "Delivered" + customer info · Reports from 0 · Stock sheet = your reference
- **Manage Admins** (Home → Administration): each assigned admin gets a 🔑 *Section access* panel: Orders · Customers · First Greeting · Ratings · Weekly Story · **Reports**. Turn Reports on and the Reports section appears on that admin's Home page and its API opens for them. Existing admins keep their old access (everything except Reports). Backup connect/disconnect and Start from 0 stay main-admin only.
- **Ratings**: stages are *Not delivered yet → Delivered → Rated* (no "sent" stage). Tap a rated order to see the customer's full info, the order details and all their orders.
- **Reports → 🗑 Start from 0** (main admin): the current data is saved in the Google Sheet first (old tabs renamed "Archive …"), then everything is cleared. If the backup fails nothing is deleted. Paste the new reports-sheet-script.gs (version reports-7) and deploy a New version.
- Sold type is S.TODAY on the sale day and SOLD from the next day; the server refreshes the sheet when the Ethiopian day changes.

# v119 — Reports work INSIDE the app · Google Sheet = BACKUP in YOUR sheet layouts · Ethiopian date + clock · Rating sections
**The mini app is the main source.** Home → Reports (main admins only). Nothing is read from the Google Sheet.
- **🛠 Workflow** (WORKFLOW FOLLOW-UP columns): Prod Id · S.No · Model · Description · Order Type (READYMADE/CUSTOM) · Priority (LOW/MEDIUM/HIGH) · Start Date (automatic) · Status · Finished Date · Delivery Date · Sales Name · Location · Changes · Correction. A Prod Id can't be used twice (empty = P-0001, P-0002 …).
- **✅ Finished → In Stock** → **📦 Stock**, grouped SHOE SHELF / OTHERS / GADGETS (the "Stock group" chosen on the product). **💰 Sold** records the sale; Sold type is **S.TODAY** on the day of the sale and **SOLD** afterwards; Sales info is S.R (readymade) or S.O (order) unless you type another. ↩ fixes a mistake; 📜 shows the history of each product.
- **🧱 Material** (Material Report columns): Material · Type · Unit · Available · Opening stock · daily use · Total used · Note. ➕ New material · ➕ Add · ✂️ Cut (never below 0). Tables (groups) like your sheet: put materials in a group name, e.g. BOARD / LAMINATES.
- **Ethiopian date AND Ethiopian clock everywhere** (app, PDF, sheet notes): 13:15 → 7:15 ቀን, 21:00 → 3:00 ሌሊት, 06:00 → 12:00 ቀን.
- **☁ Google Sheet backup:** after every change (and automatically when a new Ethiopian month starts) the app sends a copy. For EVERY Ethiopian month the sheet gets 3 tabs copied from your own sheets: `Workflow · Hidar 2019` (WORKFLOW FOLLOW-UP), `Stock · Hidar 2019` (30 DAY REPORT with SHOE SHELF / OTHERS / GADGETS tables, totals, AVAILABLE/BALANCE boxes, legend), `Material · Hidar 2019` (Material Report with 10 DAY 1·2·3 blocks, weekdays, opening/available/total used, newest additions box). Hover a date cell to see its Ethiopian clock time. Tabs are overwritten on every backup — work in the app. Other tabs are never touched. Old months stay.
- **⭐ Rating page:** the Orders list is now split into separate sections: **📤 Delivered · not sent**, **🚚 Not delivered yet**, **✉️ Link sent · waiting**, **⭐ Rated orders** (each with its count).
- **To apply:** redeploy the folder; paste the new `reports-sheet-script.gs` (version `reports-6`) in the reports Google Sheet (Extensions → Apps Script), Deploy → Manage deployments → ✏ → New version → Deploy; then Reports → ☁ → Back up now.
- Files changed: `reports.js`, `reports-sheet-script.gs`, `public/reports.html`, `public/rating.html`, `public/home.html`, `package.json`.

# v118 — Reports (Workflow · Stock · Material) from a NEW Google Sheet · View-only admins
**Reports (main admins only)**
- New **Reports** tile on Home (inside the main-admin area). Tabs **Workflow / Stock / Material** show the sheet exactly as it looks (colours, merged cells). **📄 Make PDF** builds an A4-landscape PDF (header, page numbers, date) in the phone; then **⬇ Download**, **Open**, or **✈ Send to my Telegram** (the bot sends the PDF to your own chat — the reliable way inside Telegram).
- **The report you see in the app IS the PDF page** (same header, colours, page numbers) with Fit / − / + zoom. **✏️ Edit** mode: tap a cell to change it, **➕ Insert row below** or **🗑 Delete row** — saved straight into the sheet (formula cells are locked; every edit is written to the Activity Log). Main admins only.
- If a report is empty the page says why and offers **🔍 Check connection** (link → script → tabs → rows read per tab) and an inline tab picker.
- After updating, paste the new `reports-sheet-script.gs` (script version `reports-3`) in the NEW sheet and deploy a New version (needed for editing).
- Data comes LIVE from a **second Google Sheet**. The old order sheet and `google-sheet-script.gs` are unchanged and keep working. The new sheet uses its own script: **`reports-sheet-script.gs`** (reads, and saves your in-app edits).
- First time: Home → Reports → follow the steps on screen (copy script → paste in the NEW sheet's Apps Script → deploy as Web app → paste the `/exec` link → Connect). The link is saved permanently (file + Supabase) like the order sheet.
- **Render:** set ONLY `REPORTS_SCRIPT_URL` = the `/exec` link and redeploy. No key needed (`REPORTS_SCRIPT_KEY` / `REPORT_KEY` are optional). The tab list and Workflow/Stock/Material tabs are detected automatically.
- ⚙ Settings (on the Reports page): choose which sheet tab(s) belong to Workflow / Stock / Material (guessed from the tab names), reload the tab list, open the sheet, disconnect. A report can use several tabs (e.g. Stock = Shoe Shelf + Others + Gadgets); each tab starts a new PDF page.
- Only main admins can open it. Assigned and view-only admins get "main admins only". Env var: `REPORTS_SCRIPT_URL`.
- New files: `reports.js`, `reports-sheet-script.gs`, `public/reports.html`. Endpoints: `/api/reports/status|connect|map|disconnect|data|send-pdf|script`.

**View-only admins**
- ⚙ Manage Admins: tick **👁 View-only** when assigning or editing, or tap **👁 Make view-only / ✏️ Allow editing** on an admin's row. A main admin can't be view-only.
- A view-only admin can **watch** everything (all orders, customers, stories, greeting and rating pages) but **cannot create, edit, send, delete or connect anything**. The server refuses every write for them (403 `VIEW_ONLY`), and the app shows a **👁 View only** badge and a clear message. The Administration area and Reports are hidden for them.
- Files changed: `server.js`, `public/app.js`, `public/app.css`, `public/home.html`, `public/index.html`. No new packages. Redeploy the whole folder.

# v117 — Telegram connection is QR-only (main admin generates, assigned admin scans)
- The phone-number / SMS / login-code method is **removed** (endpoints `/api/my-account/send-code|verify|resend`, `/api/setup/send-code|verify` are gone).
- **Main admin:** ⚙ Settings → 👥 Manage Assigned Admins → tap **📱 Generate connection QR** on an admin's row (or **Generate my connection QR** for your own account).
- **Assigned admin:** Telegram → Settings → Devices → Link Desktop Device → scan the QR → confirm. The row turns **✓ Telegram account connected**.
- The QR works only for the Telegram ID it was generated for; if another account scans it, the login is refused and logged out. The QR refreshes automatically and expires after 5 minutes.
- If the scanning account has 2-step verification, the admin types their own password in the box shown under the QR.
- New endpoints (main admin / setup key only): `/api/setup/app-admins/qr-start|qr-poll|qr-password|qr-cancel`. Still needs `TG_API_ID` and `TG_API_HASH`.

## v116 — Weekly Story: smaller, clearer Admin overview
- The **👑 Admin overview** (All admins tab) is now compact: a 4-box summary (Admins · Connected · Running · Posted today / Failed), a red alert line only when something failed, and **one slim row per admin** (initial, name, MAIN badge, green/amber Telegram dot, running / today / failed). Tap **+** to create a plan for that admin.
- Admins with failures or no Telegram connection are listed **first**; a **Needs attention** filter appears only when there is something to fix. First 5 shown, **Show all** for the rest.
- **Tap an admin to see their plans:** the plan list below shows only the selected admin (tap again, or **✕ Show all admins**, to see everyone). The **+** button still creates a new plan for that admin.
- **No more bot messages about stories.** The bot no longer sends "plan assigned to you", "posted from your account" or "could not be posted" messages. Status is still visible on the Weekly Story page (Posted / Failed, and the red alert in the overview). To bring the messages back, set `STORY_BOT_MESSAGES=1` in Render.
- Files changed: `stories.js`, `public/stories.html`. Redeploy the whole folder.

## v115 — Story videos: memory fix (Render "exceeded its memory limit") · videos open faster
- **Cause:** videos were read into server memory whole (up to 200 MB) when saving, backing up, re-downloading after a restart, and — since v114 — once per assigned admin. On a small instance this restarted the server, which also made videos show "still loading".
- **Fixed:** nothing big is held in memory any more — files are streamed (hash, download from the backup, play). A big original is backed up only after it is converted (much smaller). Admins who get the same plan share ONE file on disk and the video is converted ONCE, then handed to every copy.
- Converting uses 1 thread and 720p (Telegram's own story size), so it needs far less memory.
- Opening a video no longer waits behind a long conversion queue: after a few seconds it plays the saved file as it is.
- Files changed: `stories.js`, `storyvideo.js`. Redeploy the whole folder.

## v114 — Weekly Story: assign ONE plan to several admins · "One story" removed
- The **🎯 One story** mode is removed. The Weekly Story page now has only the weekly plan (7 photos/videos, one per day).
- **Assign this plan to** (main admin): instead of choosing one admin, tick as many admins as you want (or **Select all admins**). The plan is created once and every ticked admin gets their **own copy** — the same photos, videos, captions, dates and time — posted from **that admin's own Telegram account**. Each admin is notified. Admins not yet connected to Telegram are fine: the plan is saved and posts when they connect.
- **One tap for everyone:** the top card **👥 All admins** selects every admin (and you) in one click; tap it again to go back to just you. Each admin card can still be ticked on its own.
- "Create plan for…" on the *All admins* tab now selects just that admin in the list. Normal admins still only create plans for themselves. Plans saved earlier (including old one-story plans) keep working.
- Files changed: `stories.js`, `public/stories.html`. No new packages, Google Sheet script unchanged. Redeploy the whole folder.

## v110 — Story videos: every format, every phone
- Weekly Story accepts **any video format** (MP4, MOV, MKV, AVI, WebM, 3GP, WMV, FLV, MPEG, HEVC/H.265 …). The server converts each one to H.264 + AAC MP4 (`storyvideo.js`), so it plays **inside the mini app** on every phone and posts to Telegram. Videos already in that format are only re-wrapped (fast).
- Needs ffmpeg: the `@ffmpeg-installer/ffmpeg` package is an *optional* dependency in `package.json` (ships the binary, no download step, so it can never break the deploy). Or set `FFMPEG_PATH`. Videos saved earlier are converted once, the first time they are opened.
- Without ffmpeg, only videos the phone itself can read (normally MP4/MOV) are accepted.
- Limits unchanged: 60 seconds and 200 MB per video. Converting can take up to about a minute per video.

## v107 — Speed-up · Open Google Sheet fixed at the bottom
- **Open Google Sheet** is now a button fixed at the **bottom** of Home (just above the tab bar) and opens the sheet straight away (no extra page).
- Faster server: gzip on pages/JSON, pages revalidate (304) instead of re-downloading, order list cached 5 s (refreshed after every save), Google "script version" check cached 5 min and skipped for the sheet button, customer-status sheet sync runs in the background.
- Faster pages: shorter page fade + splash, duplicate Telegram script removed, repeated `/api/me` calls on the order page merged into one.
- Home now scrolls all the way to the end (extra room under the last tiles).
- Story video that this phone cannot play inside the app: it first retries from a downloaded copy, then shows the preview picture and an **Open video in browser** button (the story is still saved and posted as is).
- Files changed: `server.js`, `public/stories.html`, `public/home.html`, `public/index.html`, `public/app.js`, `public/app.css`. Redeploy the whole folder.

## v106 — More main admins · Story full-screen preview · main admin manages other admins' stories · real-app feel
- **Connect Telegram disappears once connected.** On Home the *Connect Telegram* button is shown only until your own Telegram account is connected; after that it is gone (only *Open Google Sheet* stays). It comes back by itself if you ever disconnect.
- **Feels like a real app** (new shared files `public/app.css` + `public/app.js`, loaded by every page): bottom **tab bar** (Home · Orders · Customers · Stories), short **splash** when the app opens, smooth page transitions, a light **haptic tick** on every tap, no text-selection / rubber-band scrolling, swipe-down-to-close switched off, Telegram's header/background colours matched to the app, Telegram's back arrow closes the open panel first and otherwise goes Home, "No connection" notice when offline.
- **More MAIN ADMINS.** *Manage Admins* → every admin row has **👑 Make main admin** (or tick it when assigning). A main admin has the same full control as the original one: Manage Admins, Google Sheet, Start from ZERO, all stories, every area. Each main admin keeps their OWN Telegram account (never the original admin's). The original main admin (set in Render `MAIN_ADMIN_TELEGRAM_ID`) can never be removed or demoted inside the app; nobody can remove their own main-admin rights.
- **Weekly Story — see it full screen.** Tap any photo/video — while choosing (before saving), in *My plans*, in *All admins* and in the edit window — to open it **full screen**. A **video starts playing at once** (with controls). Swipe left/right (or ‹ ›) to go through the 7 days, swipe down or ✕ to close, caption is shown on top of the picture.
- **Main admin manages other admins' stories.** In *All admins* the main admin can **create a plan for an admin** (New week → *Create this plan for*), **✏️ edit** their plan (caption, time, duration, replace a photo/video), pause/resume/delete it and press **Post now / Post for <name>**. The story is posted **from THAT admin's own Telegram account** (the admin gets a bot message, the day shows "by <main admin>"). If that admin has not connected Telegram yet, the app says so clearly instead of posting from the wrong account. Normal admins still see and edit only their own plans.
- Files changed: `server.js`, `stories.js`, `public/*.html`, new `public/app.js`, `public/app.css`. No new packages, Google Sheet script unchanged. Redeploy the whole folder.

## v105 — Home page redesign (modern look, real 3D icons)
- All symbols are now **real 3D icons** (drawn in the page itself — no extra files, no internet needed, same look on every phone).
- **Customer Order Confirmation** and **Customer ID** are side by side at the top.
- **Connect Telegram** and **Open Google Sheet** are two buttons side by side in a bar that stays fixed at the **bottom** of the screen.
- **Administration** (main admin only): dark panel with Connect Google Sheet, Manage Admins, Setup & Checks, Start from ZERO (red, still asks twice).
- Only `public/home.html` changed. Redeploy the whole folder.

## v104 — Home: Connect Telegram, Google Sheet, Administration · old gear removed · back buttons
- The old ⚙ settings gear on the order form is **removed**. Everything it did is now on the **Home page**:
  - **My account → 🔗 Connect my Telegram account** (every admin).
  - **Google Sheet → 📊 Open Google Sheet** (every admin).
  - **Administration** (main admin only): **⚡ Connect Google Sheet**, **👥 Manage Assigned Admins**, **🗑 Start from ZERO** (still asks twice), **⚙️ Setup & Checks**.
- A Home tile opens that one action straight away (the order form stays hidden, a **← Home** bar is shown on top); closing the panel returns to Home. After *Start from ZERO* finishes you land on Home.
- **Back buttons:** every area page has **← Home** at the top, and Telegram's own back arrow (top bar) also returns to Home on all of them, including Setup.
- Redeploy the whole folder (`server.js` is unchanged; all changes are in `public/`).

## v103 — Mini App opens on the 🏠 Home page
- Opening the Mini App (`/`) now shows the **Home page** (choose an area). The **order form** moved to **/orders.html** (the old `/index.html` still works).
- The ✏️ **Edit order** button in the admin bot still opens the order form directly (`/?edit=<id>`).
- Every area page has a **← Home** button; the order form has one too.
- If `public/home.html` is missing, `/` falls back to the order form, so the app never breaks. Unknown addresses open Home.
- Redeploy the whole folder (`server.js` + all files in `public/`). In @BotFather keep the menu-button address as your plain site address.

## v101 — 🏠 Home page (new: /home.html)
- New start page with one big tile per area: **Customer Order Confirmation**, **Customer ID** (Customers Data), **First Greeting**, **Customer Rating**, **Weekly Story**, and **Setup & Admins** (main admin only). Tap a tile to open that area.
- Open it at `/home.html` (set it as the bot's menu-button address in @BotFather if you want it to be the first screen). The normal `/` page still opens the order form as before.
- Redeploy `server.js` and `public/home.html`.

## v100 — ⭐ Customer Rating (new page: /rating.html)
- New page **⭐ Customer Rating**, opened from ⚙ Settings → *Customers messages*. After an order is **delivered**, the customer gets ONE message with a private rating link.
- On the link (`/rate/<token>`, no login) the customer taps **1–5 stars** and may write a comment. One rating per order. Every admin gets a bot notification: `⭐ New rating 4/5`.
- **Orders tab:** every order you created (main admin: all). Press **✅ Delivered · send link** → the order is marked delivered and the link is sent the same way the order card was sent (the admin's own Telegram account → Telegram Business → AMBAR bot). **↻ Send again** is available until the customer rates.
- **🤖 Automatic switch (OFF by default, per admin):** when an order's **Delivery Date** arrives, the link is sent by itself, once. Orders more than 14 days past their Delivery Date, rejected orders and orders whose card was never delivered are skipped, so switching it on never floods old customers.
- **✉️ Message tab:** your own message text with `{name} {order} {product} {admin} {link}`; the link is always added even if you remove `{link}`.
- **⭐ Ratings tab:** average, number of ratings, every comment; main admin also sees the average per admin.
- **Needs `PUBLIC_BASE_URL`** (your https site address) set in Render — the page warns you if it is missing.
- New files: `ratings.js`, `public/rating.html`. Changed: `server.js` (route + module registration), `public/index.html` (Settings button). No new packages, Google Sheet script unchanged.
- Redeploy the whole folder (`server.js`, `ratings.js`, `public/index.html`, `public/rating.html`).

## v99 — Weekly Story: ✏️ Edit plan
- Every plan you made now has a **✏️ Edit** (pencil) button next to Pause / Delete, in **My plans**.
- In the edit window you can change: plan name, first story day (only before the first story is posted — it moves the whole week), post time, how long the story stays visible, who can see it, the posting account (main admin), the caption for all stories, "keep on profile", and the **own caption of each day**.
- Each day that is **not posted yet** also has **🔄 Replace photo / video** (photo ↔ video both work; the same file can't be used on two days).
- Stories already posted are never changed or posted again. Only the admin who made the plan can edit it (the main admin can still pause / resume / delete any plan).
- **File size limit raised to 200 MB** per photo or video (was 20 MB). Videos are still up to 60 seconds.
- Redeploy `stories.js` and `public/stories.html` (`server.js` unchanged).

## v98 — First Greeting: no customer list · Weekly Story: photos AND videos
- **First Greeting page:** the "Choose customers" section (search, checkboxes, Send greeting button) is removed. The greeting is now automatic only: write your text, switch the 🤖 Automatic first greeting ON/OFF. The Sent log stays.
- **Weekly Story:** each of the 7 days can now be a **photo or a video** — the admin picks whatever they want for every day (all photos, all videos, or a mix). Use **🖼 Add photos** / **🎬 Add videos**; ◀ ▶ reorders, captions work for both. Videos: MP4/MOV, up to 60 seconds and 20 MB each (Telegram story limits). A small preview picture is made on the phone for each video. Each item is still posted once, on its own day, from the admin's own account (or the Business connection for the main admin). Existing photo plans keep working unchanged.
- Video backups use Supabase Storage (same bucket as order images) when Supabase is connected.
- Redeploy `server.js` (unchanged), `stories.js`, `greetings.js` (unchanged), `public/`.

## v97 — Automatic greeting confirmed for ALL private chats
- The automatic first greeting goes to every person who messages privately for the first time — saved in Customers Data or not, saved in the phone contacts or not. The log marks people who are not in Customers Data. Same rules: once only, nothing for people you already chatted with.

## v96 — 🤖 Automatic first greeting (ON / OFF switch on the First Greeting page)
- New switch at the top of **⚙ Settings → 👋 First Greeting**. **ON:** the first time a NEW person writes to you in a private chat, your saved greeting text is sent back automatically (plain text, 2-4 s delay, once). **OFF:** nothing is sent automatically (manual sending still works).
- Works per admin: an assigned admin's switch covers messages to their own connected Telegram account. The main admin's switch also covers the shared Business connection and the AMBAR bot's private chat.
- "First text only": people you already had a conversation with get nothing, and nobody is ever greeted twice (also not if you or another admin already greeted them manually; matched to Customers Data by @username). Automatic greetings appear in the Sent log marked "automatic".
- The automatic text is your saved text (switching ON also saves what is in the text box). Redeploy `server.js`, `greetings.js`, `public/`.

## v95 — 👋 First Greeting (separate page, opened from the ⚙ Settings icon)
- **⚙ Settings → 👋 First Greeting (text only)** opens `public/greeting.html` (logic in `greetings.js`). It sends a customer their **first message: one plain text, nothing else** (no photo, no card, no buttons).
- Pick customers from Customers Data (search, "Not greeted yet" filter, up to 30 at a time). The text can use `{name}` (first name), `{fullname}` and `{admin}` (the sender's name), with a live preview.
- **A customer is greeted only once** — by any admin. Already-greeted customers are greyed out with who/when, and the server refuses a second greeting.
- **Separate per admin:** each admin has their own saved greeting text, sends only from their own connected Telegram account, and sees their own log. **Main admin:** also sees every admin's log and a sent/failed count per admin; with no personal account connected the main admin can greet through the shared Business connection (customers who opened the AMBAR bot only).
- Messages go out one by one (1.5 s apart) so Telegram does not rate-limit the account. Redeploy `server.js`, `greetings.js`, `public/`.

## v94 — 📸 Weekly Story (separate page, opened from the ⚙ Settings icon)
- **⚙ Settings → 📸 Weekly Story** opens its own page (`public/stories.html`, logic in `stories.js`). Add **7 photos once**: Day 1 = photo 1 … Day 7 = photo 7. Each photo is posted as a Telegram story **once, on its own day** and is never posted again (same picture twice is refused, a posted day cannot be re-posted, a day that passed is marked Missed instead of being posted late).
- Choose first day, daily post time, duration (24h recommended), who can see it, optional caption (for all days or per day). Photos are fitted to 1080x1920 on the phone.
- **Everyone works separately:** an assigned admin sees and posts only their own plans, only from their own connected Telegram account. **Main admin extras:** an "All admins" tab (who is connected, running plans, posted today, failures), pause / resume / delete any admin's plan, and the option to post from the shared Telegram Business connection (needs the "Manage stories" permission). Only a plan's own admin can press Post now.
- Failed posts retry 3 times (10 min apart), then the admin and main admin get a bot message.
- Needs the admin's Telegram account connected (TG_API_ID / TG_API_HASH as before). Redeploy `server.js`, `stories.js` and `public/`. No Google script change.

## v93 — Admin rename everywhere · Archived Orders without repeats · customer status follows orders
- **Renaming an admin (✏️) now updates everything:** their orders (Created By), the label of their connected Telegram account / sending account, Customers Data (Sales Name, created by) and the Google Sheet (re-synced automatically).
- **Archived Orders: one row per order, never repeated.** Cause: the script read the order ID from column 1 (Customer Name) instead of the real `ID` column, so an archived order was never recognised; every deploy's auto-sync brought it back and archived it again. Now the `ID` column is found by name, old repeated rows are removed once (first copy kept), columns are re-mapped safely after the new Telegram Name / Customer ID columns, and the highlight rules no longer pile up.
- **Customer status:** when a customer makes an order they become **Customer**, and the order status (Pending / Confirmed / Rejected) always follows that customer's **latest** order (an older order can no longer overwrite it). Customers with older orders (even without a saved Customer ID, matched by phone / @username) are fixed automatically at start and on every Sync.
- **To apply:** re-paste `google-sheet-script.gs` (Deploy → Manage deployments → Edit → New version → Deploy), redeploy `server.js`, then press Sync ALL once.

## v92 — ✏️ Edit button for assigned admins
- In **👥 Manage Assigned Admins** every admin row now has a yellow **✏️ pencil** next to Delete. Tap it to edit the **name, Telegram ID, phone and a note**, then Save (or Cancel). The setup page has the same under "Edit an assigned admin".
- Name changes apply to everything the admin does from then on (Sales Name, Created By). Old records keep the old name.
- Changing the **Telegram ID** disconnects the old personal Telegram connection; the new person opens the app and taps Connect my Telegram account. A duplicate ID or the main admin's ID is refused.
- Redeploy `server.js` + `public/` (no Google script change needed).

## v91 — New modern Dashboard + Telegram name & Customer ID in the last columns
- **Dashboard completely redesigned** (Google Sheet → `Dashboard` tab): dark header, one blue **Reporting period** box (Today · This week · This month · This year · All time), 4 order cards (Total / Pending / Confirmed / Rejected with %), 4 money cards (Total payment / Advance received / Balance still due / Average order), 4 colour-bar boxes (Payment status, Top products, Delivery type, Delivery service) and the **Latest 10 orders** table (now also shows Telegram name + Customer ID). Plain words, big numbers, no clutter.
- "This week" on the Dashboard now starts on **Monday**, the same as the other tabs.
- **Every order row now ends with two new columns: `Telegram Name` and `Customer ID`** (last two columns of every month tab, Orders View and the Latest-orders table). It is filled for **every admin's orders**: the Customer ID comes from Customers Data, the Telegram name from the customer's Telegram profile (falls back to the Customers Data name / @username). Customer ID is stored as text, so `0007` stays `0007`.
- **To apply:** re-paste `google-sheet-script.gs` into Apps Script and save (Deploy → Manage deployments → Edit → New version → Deploy), redeploy `server.js`, then press **Sync ALL** once so older orders get their Telegram name and Customer ID too.

## v90 — Find Customer searches ALL customers
- Before: Find Customer only looked inside the monthly order tabs, so a customer with no order could never be found.
- Now it searches the whole **Customers Data** tab (name, phone, additional phone, @username, Customer ID, Order id) AND every order tab (name, username, Chat ID, order code, phone). Partial phone numbers (5+ digits) and short Customer IDs (e.g. `2` = 0002) work.
- A customer with no orders shows their profile with "No orders yet for this customer."
- If several customers match (e.g. "abel"), the best match is shown in full and the others are listed under "OTHER MATCHING CUSTOMERS".
- Older orders whose customer is not in Customers Data are still found.
- The search box now works even before any order tab exists. **Re-paste `google-sheet-script.gs` into Apps Script and save** (new Web-app version if deployed as one), then press Sync ALL once.

## v89 — Google Sheet Dashboard fix
- **Root cause:** in `google-sheet-script.gs` (`buildDashboard`) each KPI tile first merged its whole 3×2 block into one cell and then tried to merge rows inside it. Google Sheets rejects that ("You must select all cells in a merged range…"), so the build stopped right after the title and period rows and the Dashboard stayed empty.
- **Fix:** the tile block now only gets its colour/border; the three rows inside are merged separately.
- The period drop-down (B3, merged B3:C3) is now detected by row/column, so changing it always refreshes the Dashboard.
- **You must re-paste `google-sheet-script.gs` into the sheet's Apps Script and save** (then, if it is deployed as a Web app: Deploy → Manage deployments → Edit → New version → Deploy). Then run `refreshDashboardNow` once, or press Sync ALL in the app.

## v88 — Admin "Connect my Telegram account": login-code fix
- The code request now reads Telegram's REAL delivery route (app / SMS / call) and tells the admin exactly where to look.
- New **Resend code (SMS / call)** button (uses Telegram's own ResendCode, so a code that never showed up in the app can be re-sent by SMS or call).
- New **Login without a code (QR / link)**: no code is delivered at all. The admin opens the link (or scans the QR from another device) in a Telegram app that is already logged in and confirms. 2-step passwords are supported.
- Endpoints added: `/api/my-account/resend`, `/api/my-account/qr-start`, `/api/my-account/qr-poll`, `/api/my-account/qr-password`.

# v87 — Main admin and assigned-admin access / account isolation

- Kept the app restricted to the main admin and Telegram IDs explicitly assigned by the main admin. Unassigned Telegram accounts remain blocked.
- Clarified the roles: the main admin controls the shared Telegram Business bot connection and assigns/removes users; assigned admins can use AMBAR and connect only their own Telegram account.
- Fixed main-admin account lookup: a main admin who connects their own Telegram account is now correctly recognized as their own sender account. Previously, the lookup could miss that account because it was stored with the main admin Telegram ID.
- Prevented personal-account fallback across users: an assigned admin cannot accidentally send from another admin’s connected Telegram session.
- Telegram personal-account login codes are still delivered only through Telegram’s own login flow (Telegram app / supported delivery option). AMBAR cannot force a code into the bot chat or forward it. The shared bot is connected separately through the main admin’s Telegram Business → Chatbots settings.

## v87 activation
1. Replace the existing application files with this ZIP’s files, preserving Render environment variables and persistent data.
2. Confirm `MAIN_ADMIN_TELEGRAM_ID` (or `OWNER_TELEGRAM_IDS`) is set to the main admin’s numeric Telegram ID in Render.
3. Keep `BOT_TOKEN` configured. For personal Telegram account connections, also keep `TG_API_ID` and `TG_API_HASH`.
4. Redeploy on Render.
5. The main admin opens AMBAR from the bot, assigns users in Admin Control, and connects the shared bot through Telegram Settings → Telegram Business → Chatbots. Assigned users then open the same Mini App from their own Telegram accounts.

## v86 – Telegram login delivery error and pending-session repair

- Added a specific explanation for Telegram's `SEND_CODE_UNAVAILABLE` response: it means Telegram has no further SMS/phone delivery option for that login attempt; it is not a code that AMBAR can send.
- Clarified that an in-app route is only Telegram's reported delivery route; AMBAR cannot verify that a service notification appeared or force Telegram to send it.
- Fixed both owner and assigned-admin code-request flows so a failed SMS attempt does not disconnect and discard a previously pending login session. A new pending session replaces the old one only after Telegram successfully returns a new code hash.
- Kept the normal Telegram code flow and the optional SMS request. Telegram still controls availability; do not repeatedly request codes while rate-limited.

## v85 – ADMIN TELEGRAM LOGIN DELIVERY FIX
- Corrected the delivery-route detection to use GramJS's actual `isCodeViaApp` result (the previous code looked for a raw `type` object that GramJS does not return).
- Added an optional “Request SMS instead” choice in the admin's Connect my Telegram account panel. Telegram may still decline SMS or choose another route; the app now reports that accurately.
- Added a busy state while requesting a code and clarified that AMBAR cannot confirm delivery or forward Telegram's private login code.
- Both the assigned-admin connection and setup/admin connection endpoints accept the SMS preference.
- This does not bypass Telegram delivery restrictions. The host must still have valid `TG_API_ID` and `TG_API_HASH`; Telegram controls whether app, SMS, or another route is available.

# v84 update (2026-11-19)

- Fixed admin sender selection: the main admin can choose which connected admin Telegram account sends a new order. Assigned admins can only send from their own connected account; the server ignores any attempt to select another admin.
- The Admin Control list now shows whether each assigned admin has connected their Telegram account.
- Improved Telegram account connection: login requests now report Telegram's actual delivery channel where available, return clearer errors for invalid API credentials, invalid phone numbers, expired codes and Telegram rate limits, and clean up failed login sessions.
- Clarified that Telegram login codes are delivered by Telegram to an already logged-in Telegram app session or by SMS if Telegram offers it. They are never sent by the AMBAR bot.
- Required server variables for personal-account connection: `TG_API_ID` and `TG_API_HASH` from https://my.telegram.org → API development tools. `BOT_TOKEN` alone cannot authorize a personal Telegram account.
- Deploy the updated app files (especially `server.js` and `public/index.html`) and restart the hosting service. No Google Apps Script update is needed for this release.

# v83 update (2026-11-19)

- Rebuilt the Dashboard with a self-contained renderer so a refresh cannot stop after the title and reporting-period rows. It writes all six KPI cards, archived count, product/delivery breakdowns, latest orders, and a visible source-count diagnostic in Dashboard cell A40.
- Dashboard order discovery now scans every plausible order-data tab by its own row-1 headers, rather than relying only on Ethiopian-month tab names. It excludes Customers Data, Dashboard, helper tabs, Orders View, and Archived Orders to avoid mixing customers or double-counting archived orders.
- Apps Script version: v83. Replace `google-sheet-script.gs`, save, deploy a **new web-app version**, then run `refreshDashboardNow` once from the Apps Script editor. Confirm the execution log says how many active order records were read; the Dashboard A40 line shows the same source count.
- This update changes only the Dashboard builder/reader in the Google Sheet script; the v82 customer-only order selection changes remain in the app files.

# v82 update (2026-11-19)

- Fixed the Dashboard data reader: it now reads each Ethiopian-month tab using that tab's own header row, so different/older column orders cannot make the Dashboard appear empty. The dashboard also has a manual `refreshDashboardNow` function that rebuilds ONLY the Dashboard tab from the existing month tabs.
- Main order index now permits order creation only after selecting an existing customer from the Customers Data list. Removed the “No Customer ID / type order code” option; Order ID stays automatic and the server rejects orders without a valid Customers Data customer.
- Apps Script version: v82. Replace `google-sheet-script.gs`, deploy a new web-app version, then run `refreshDashboardNow` once from Apps Script to rebuild the Dashboard only. Redeploy the app files so the customer-only selection rule is active.

# v81 update (2026-11-19)

- Fixed the Customers Data merge/freeze conflict by splitting the top directory banner and section labels at the frozen-column boundary; summary cards no longer merge frozen and scrollable columns.
- Customer Name is now column C and stays frozen with Customer ID and primary Phone Number. Additional Phone Number is moved to column D and scrolls normally. Existing v80 customer rows are migrated by swapping the old C/D values once, preserving their data.
- The customer overview remains at the top of Customers Data.
- Dashboard KPI cards are larger and more prominent; product, delivery type and delivery service breakdowns are displayed as bordered mini-cards with emphasized counts.
- Apps Script version: v81. Deploy the updated `google-sheet-script.gs` as a new web-app version and run `fixNow` once.

## v80 - Dashboard and verified failed-delivery archive

- Dashboard redesigned with clearer KPI cards, explanatory labels, readable product/delivery breakdowns, and a latest active-orders table. All metrics are calculated from actual active order rows for the selected reporting period.
- Archived Orders now receives only records whose Delivery Note contains BOTH the exact Mule failure marker (`Sent from: mule — ❌ NOT delivered`) and the entity error (`Could not find the input entity for`). It requires a real order ID, prevents duplicate IDs, copies the full original row plus archive timestamp/source, and removes the active row only after the archive append succeeds.
- Archived count uses unique non-empty order IDs, not the raw sheet row count. Archived orders stay excluded from active Dashboard totals.
- Customers Data directory remains at the top with live counts and revenue based on actual customer/order records.
- Apps Script version: v80. Paste `google-sheet-script.gs` into the bound Apps Script project, save, deploy a new version, then run `fixNow` / Refresh all sections.

## Latest update (v80b - sync result now confirms orders + customers share ONE Google Sheet)

## v80 - GUIDED FIX FOR "Customers: old Google script"

- When the Customers sync finds an old Google script, the app now says exactly which script version your link runs and shows a box with: **Copy new script**, **Open script.google.com**, and **Download customers (CSV backup)**. Paste the new script in a NEW project -> Deploy -> New deployment -> Web app (Me / Anyone) -> paste the new /exec link -> Connect & sync. The script creates the Google Sheet + Customers Data tab itself.
- New routes: GET /api/sheets/script, GET /api/sheets/customers.csv.

## Latest update (v79) - THREE SYNC BUTTONS, NO VERSION CHECK

- ⚙ Sheet connection now has three syncs: 1 = main order index (orders), 2 = Customers Data tab, 3 = ALL. Each one reports its own result.
- Removed: "Check script version", "Copy latest script" and the script-version block in the one-click connect. Orders keep syncing even with an older Google script; the Customers Data tab needs google-sheet-script.gs (included) pasted in a NEW project -> Deploy -> New deployment -> Web app (Me / Anyone); paste the new /exec link in ⚙ Sheet connection -> Connect. The script creates the Google Sheet and the Customers Data tab by itself.

## Previous update (v78) - ONE-CLICK CONNECT (⚙ Settings)

- ⚙ Settings -> "⚡ Connect Google Sheet (one click · all data)" uses the same original Apps Script link method on the main page. One button saves the link, checks the script version, creates every tab (incl. "Customers Data" in the SAME spreadsheet as the orders) and sends ALL data: orders + customers. Result lines are shown per part.
- Needs google-sheet-script.gs v78 (included). If the saved link runs an older script, the button says so and shows the fix steps.

## Previous update (v76) - SYNC ALL NOW INCLUDES CUSTOMERS + AUTO-CREATE GOOGLE SHEET (script v74)

- google-sheet-script.gs is now v74. If it is not linked to any sheet (or the sheet was deleted / cannot be opened) it CREATES a new Google Sheet in your Drive by itself and remembers it. Orders and the Customers Data tab always live in that ONE file. Run function `createNewSheet` in the editor to deliberately start with a fresh file.
- You MUST paste the new script, run `authorize` once, and deploy a NEW VERSION (or a New deployment and paste the new /exec link in ⚙ Sheet connection). "no version (very old script)" means the saved link still runs old code.

- The original Google Sheet panel is unchanged (📊 Google Sheet button / ⚙ Settings -> Sheet connection).
- "Sync ALL (orders + customers) to the sheet now" sends every order AND all customer information (Customers Data tab) to the same sheet, and reports each part separately (one failing never hides the other).

## Latest update

- Restored the original compact customer selector: type an ID, name, or phone in the search box, then choose a match from the single-line dropdown.
- The `Customers Data` tab is the permanent customer-record sheet in the same Google spreadsheet. New customers, edits, deletions, and full syncs write to that tab; it is kept as the first tab.

v73 - ONE SHARED GOOGLE SHEET + CUSTOMER SEARCH + LIVE ORDERS VIEW + GRAPHS
 - The order form index and Customers Data index use ONE Google spreadsheet and ONE Apps Script deployment. Customers Data is the first tab.
 - Orders View is restored as a combined view of every month, with Ethiopian calendar dates and newest order/time at the top. It refreshes after each save and full sync.
 - Graphs is restored and rebuilt from the live hidden _Data table; chart refresh runs after order changes.
 - /exec reports the short version field "v73" for reliable version checking.
 - Customer ID / name / phone search now displays matching choices immediately while typing, including normalized phone digits.
 - Run AMBAR -> Fix now (newest order on top) after updating the Apps Script to rebuild the tabs and charts.

v72 - SHEET CONNECTION PANEL: new buttons "Check script version" (shows which version your saved /exec link really runs vs the latest) and "Copy latest script" (copies google-sheet-script.gs so you can paste it in Apps Script). The expected version in the error message now follows the script file automatically.

v71 - NEWEST CUSTOMER ON TOP in the Customers Data tab (new customers are inserted right under the header; "Send all to Google Sheet" writes newest first). The script version is now "v71": open your Web app /exec link in a browser, it must show v71. If it shows an older version, the Google link saved in the app still runs the old script (paste the new google-sheet-script.gs -> Save -> Deploy -> Manage deployments -> Edit -> New version -> Deploy). The "Unknown action" message in the app now tells you which version the link answers with.

v70 - CUSTOMERS DATA + CUSTOMER-ID ORDER ID
 - "Callers Data" is renamed "Customers Data" (customers sometimes fill it themselves). Page: /customers.html (the old /callers.html still works). The Google Sheet tab is now "Customers Data" (an old "Callers" tab is renamed automatically, rows kept).
 - ORDER FORM: step 1 is the Customer ID. Choose the customer (search by ID / name / phone) -> Name, Phone, Location and @username are filled and the Order ID is made automatically (it is used as the Order Code, card and sheet).
   Order ID = Customer ID + Ethiopian month of the Order Date (today's month by default):  0007-03  (first order), 0007-03A (same customer orders again that month), 0007-03B, 0007-03C ...  A new month starts again at 0007-04.
   Each new Order ID is also added to that customer's "Order id" column in Customers Data. "No Customer ID" in the list lets you still type an order code by hand. To drop the "-" use ORDER_ID_SEP in server.js.
 - "Google Sheet NOT updated: Unknown action" = the Apps Script in Google is the OLD version. Paste the new google-sheet-script.gs -> Save -> Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy. The message in the app now says this.

v69 - CALLERS TAB IN THE MAIN GOOGLE SHEET: the "Callers" tab is a new section of the SAME spreadsheet as Dashboard / Find Customer / Analysis / month tabs (placed right after Analysis). It is now created automatically when the sheet connects (server start, Test, Sync ALL) and filled with every customer; later saves update their row. Paste the new google-sheet-script.gs -> Save -> Deploy -> New version, then restart.

v68 - CALLERS GOOGLE SHEET: every save on the Callers Data page is also written to a "Callers" tab (columns exactly as your list, Customer ID 0001... in column A, one row per customer; saving the same customer updates the same row). Needs the Apps Script Web app link (GOOGLE_SCRIPT_URL / main admin's Sheet connection).
 - You MUST paste the new google-sheet-script.gs -> Save -> Deploy -> Manage deployments -> New version, then restart the server.
 - Main admin: Customers tab -> "Send all to Google Sheet" back-fills / repairs the tab. Everyone: "Open Google Sheet (Callers tab)".
 - Fixed: the Callers page now shows the real reason when it cannot open (old server without the update, or your Telegram ID is not assigned) instead of one generic message.

CALLERS DATA (v67): new separate page /callers.html (open it from ⚙ Settings -> "📞 Callers Data"). Fields: Customer ID, Phone Number, Name, username, Location, Status, Last Conversation, Date, Time, Order Status, Rejection Reason, Sales Name, Total Spend, Order id, Source.
 - Customer ID is automatic: 0001, 0002, 0003 ... and is never reused (even after a delete).
 - One customer = one ID: the phone number is the key (0911..., +251911..., 251911... are the same customer). Typing a known phone opens that customer; saving updates the same ID and keeps the earlier conversation in "Earlier conversations".
 - Sales Name is filled automatically with the logged-in admin's name. Only the main admin can change it; only the main admin can delete a customer.
 - Stored in data/callers.json and in Supabase app_settings.callers_data (same as the admin list). Date is Ethiopian (yyyy/mm/dd). "Copy as table" pastes straight into Google Sheets.
 - The order confirmation page (index.html) is unchanged apart from the new Settings button.

FIND CUSTOMER (v66): phone search now accepts a leading 0 or + (0911..., +251911..., 251911... all find the same customer). Paste the new google-sheet-script.gs into Apps Script and deploy a new version.

ETHIOPIAN CALENDAR PICKER (v65): Order / Completion / Delivery date now open a calendar grid (Ethiopian months, Pagume 5/6 days, Today / Clear). Orders View now shows the exact Order, Completion and Delivery dates (yyyy/mm/dd) - paste the new google-sheet-script.gs into Apps Script and deploy a new version.

ETHIOPIAN CALENDAR UPDATE: every date is now Ethiopian.
 - Order Date / Completion Date / Delivery Date: the order form has Day · Month (Meskerem … Pagume) · Year pickers; the card shows the date as yyyy/mm/dd (e.g. 2019/03/05).
 - Google Sheet: those dates, plus Created At / Last Updated, are Ethiopian TEXT (yyyy/mm/dd). Google no longer turns them into Gregorian dates.
   Old rows (Gregorian) are converted automatically the next time the server starts / "Test" runs. Dashboard, Graphs (Daily/Weekly labels like "Hidar 5") and Orders View work from the Ethiopian dates.
 - To apply: paste the new google-sheet-script.gs into Apps Script, Save, Deploy -> New deployment (or "Manage deployments" -> New version), then restart the server.

Ambar Furniture v54
Customer answer page update:
The Telegram card still has exactly ONE button: መልስ ለመስጠት ክፈት.
On the answer page, customer can Confirm, Reject, or choose Comment.
After choosing Comment, they type the comment and choose exactly one of:
✅ Confirm & Send Comment
❌ Reject & Send Comment
The selected decision and comment are saved and sent to the admin together.

FILES IN THIS PROJECT
  package.json         – dependencies + start command (npm start)
  server.js            – the whole server, including the Google Sheet code
  public/index.html    – the order form page (product dropdown, Shoe Shelf sizes, main-admin 📊 Google Sheet button)
  public/setup.html    – the admin setup page
Deploy: keep this folder structure, run `npm install` then `npm start`.
(server.js also holds a built-in backup copy of both pages, used only if the public files are missing.)

Google Sheet control (main admin only)
--------------------------------------
Every order and every movement is written to a Google Sheet automatically:
  • Orders        – one row per order, always current (status, product, customer, delivery, comments, links)
  • Activity Log  – one new row per movement (created, delivered / not delivered, Confirmed, Rejected, comment, answer closed, admin assigned / removed, full sync)
  • Dashboard     – live totals and orders-by-product built from the two tabs above
The "📊 Google Sheet" button (and ⚙ settings: test / sync all) is shown ONLY to the main admin, and the server refuses everyone else.

One-time setup:
 1. Google Cloud Console → create a project → enable "Google Sheets API".
 2. IAM & Admin → Service Accounts → create one → Keys → Add key → JSON (download).
 3. Create a Google Sheet, click Share, add the service account e-mail (client_email in the JSON) as Editor.
 4. In Render → Environment add:
      GOOGLE_SHEET_ID               = the long id from the sheet URL (…/spreadsheets/d/<ID>/edit)
      GOOGLE_SERVICE_ACCOUNT_JSON   = the whole JSON file content
      SHEET_TIMEZONE                = optional, default Africa/Addis_Ababa
      PUBLIC_BASE_URL               = your app URL (so card / answer links in the sheet are full links)
 5. Redeploy, open the app as main admin, tap ⚙ → "Test connection", then "Sync ALL orders" to back-fill old orders.
The sheet is a one-way record (app → sheet). Editing cells in the sheet does not change orders in the app.


EASY Google Sheet connection (no Google Cloud, no API)
 1. Create a Google Sheet. Open Extensions -> Apps Script.
 2. Delete the existing code, paste everything from google-sheet-script.gs, click Save.
 3. Deploy -> New deployment -> gear icon -> "Web app". Execute as: Me. Who has access: Anyone. Click Deploy and allow permissions.
 4. Copy the Web app URL and set it on the server:  GOOGLE_SCRIPT_URL = <that URL>
    (optional password: set SECRET in the script and the same value in GOOGLE_SCRIPT_KEY)
 5. Restart the server, then use the Google Sheet button -> Test.

If you see "Google Script did not answer correctly":
 - Deploy -> Manage deployments -> pencil (Edit) -> Who has access = Anyone -> Version = New version -> Deploy.
 - Use the Web app URL ending in /exec (not /dev, not the sheet link).
 - Re-paste the latest google-sheet-script.gs, Save, then deploy a New version.
 - Open the /exec URL in a browser: it should show {"ok":true,"message":"AMBAR sheet connector is running."}

HTTP 401 / "asking to sign in" fix:
 - Apps Script -> Deploy -> New deployment -> gear -> Web app -> Execute as: Me, Who has access: Anyone -> Deploy.
 - Use the NEW /exec URL in GOOGLE_SCRIPT_URL (do not reuse the old deployment's URL) and restart the server.
 - Open the /exec URL in an Incognito window. It must show {"ok":true,...} with NO sign-in page.
 - If "Anyone" is not in the list, the Google account is a school/work account that blocks it. Use a personal @gmail.com account for the sheet and script.

GOOGLE FORM MODE (use this if the Web app link keeps giving HTTP 401)
 1. Create a Google Sheet. Open Extensions -> Apps Script, paste google-sheet-script.gs, Save.
 2. forms.google.com -> new form with ONE question, type "Paragraph" (not required). Settings -> Responses: turn OFF "Collect email addresses",
    "Limit to 1 response" and any "Restrict to users in ..." option.
 3. Form -> Responses tab -> "Link to Sheets" -> choose the sheet from step 1.
 4. Form -> three-dots menu -> "Get pre-filled link" -> type x in the box -> "Get link" -> copy the link.
 5. On the server set:  GOOGLE_FORM_URL = <that link>   and   GOOGLE_SHEET_URL = <your sheet's normal address, so the button can open it>
    Do NOT set GOOGLE_SCRIPT_URL (remove it).
 6. In Apps Script pick function "setupFormMode" -> Run -> allow permissions (one time).
 7. Restart the server, press Test. Orders appear in the Orders tab within about a minute.

"Cannot read properties of null (reading 'getSheetByName')":
 The script is not attached to your sheet. Either open the SHEET -> Extensions -> Apps Script and paste google-sheet-script.gs there,
 or put your sheet ID in SHEET_ID at the top of the script. Then Save, run function "authorize" once (allow), and
 Deploy -> New deployment -> Web app (Execute as Me, Anyone) and use the NEW /exec URL.

UPDATE: orders are saved to the Google Sheet in ONE step per order (new row, or the same row updated), with the Activity Log written by the script.
 - If saving fails, the order screen now shows "Google Sheet NOT updated: <reason>".
 - On every server start, all existing orders are synced into the sheet automatically; the main admin can also press Sync ALL.
 - After you change google-sheet-script.gs: Save -> Deploy -> New deployment, and use the new /exec URL.

GOOGLE SHEET LOOKS EMPTY? Your data is in the tab called "Orders" (bottom of the sheet). The new script puts Orders FIRST, removes the empty
default tab and formats it as a table (dark header, banded rows, filter buttons, colored Status, Delivery Type / Service columns).
After pasting the new google-sheet-script.gs: Save -> Deploy -> New deployment -> use the new /exec URL -> restart the server (or press Test)
so the formatting is applied. Tabs: Orders (table), Activity Log (table), Dashboard (totals, by product, by delivery type, by service, latest movements).

ETHIOPIAN MONTH TABS + START NEW MONTH
 - Each Ethiopian month gets its own tab in the Google Sheet (e.g. "Hidar 2019"). An order goes to the month of its Order Date
   (or its creation date if no Order Date). Later updates (confirm / reject / comments) stay in the same row.
 - Columns START WITH THE CUSTOMER INFORMATION: Customer Name, Phone, Telegram Username, Telegram Chat ID, Location, then the order details.
 - "▶ Start New Month" button (main admin only; the server refuses everyone else) creates / opens the tab of the current Ethiopian month.
 - Your old single "Orders" tab is renamed "Old Orders (backup)". When the server restarts, all existing orders are filed into the month tabs automatically
   (or press Sync ALL in the gear panel). You can delete the backup tab afterwards.
 - Dashboard totals add up ALL month tabs.
 - After pasting the new google-sheet-script.gs: Save -> Deploy -> New deployment -> new /exec URL -> restart the server.

v45 – SETTINGS MENU, ARCHIVE & START NEW, SUMMARY + GRAPHS
 - All control buttons now live inside ONE ⚙ settings icon (bottom right): Open Google Sheet, Summary, Graphs, Sheet test/sync (main admin),
   ♻ Archive old list & Start New (main admin), 👥 Manage Assigned Admins (main admin), 🔗 Connect my Telegram account.
 - ♻ Archive old list & Start New (main admin only, server-enforced): every month tab + the Activity Log are KEPT as "Archive <date> · …" tabs,
   a clean new month tab is created, and orders created before that moment are never written to the sheet again.
 - Google Sheet tabs now start with "Dashboard" (summary in numbers) and "Graphs" (charts), then the month tabs.
 - "Status" column now sits right after "Order Code" (existing tabs are re-mapped by column name automatically; no data is lost).
 - After pasting the new google-sheet-script.gs: Save -> Deploy -> New deployment -> new /exec URL -> restart the server.

v47 – PROFESSIONAL SHEET DESIGN
 - Order tabs: Roboto font, taller header with colour groups (gold = customer info, teal = Order Code + Status), frozen header + customer name,
   no gridlines, soft row banding, centered status/date columns, money columns formatted (#,##0), colour "pill" Status / Delivered / Paid In Full.
 - Dashboard: banner, 12 KPI tiles, breakdown tables (product / delivery type / service) and the latest 15 movements.
 - Graphs: banner + 6 charts (status, per-month stacked, product, delivery, delivery type, service) with the data tables underneath.
 - After pasting google-sheet-script.gs: Save -> Deploy -> New deployment -> new /exec URL -> restart the server (formatting is re-applied on start).

## Google Sheet tabs (modern layout)
- Dashboard, Graphs – totals and charts.
- **Find Customer** – type an @username, Telegram Chat ID, Order Code or phone in the yellow box (B4); the customer card plus that customer's Orders, Payments, Delivery and Product tables appear.
- Customers, Orders View, Payments (with Balance), Deliveries, Products – one filterable table per topic (live formulas over all month tabs).
- Month tabs (e.g. "Hidar 2019") hold the raw data, header colours grouped by topic. Do not type in the formula tabs.
After pasting the new google-sheet-script.gs: Save, Deploy -> Manage deployments -> New version, then restart the server (or press Test) so the tabs are built.

## v48 – SIMPLER SHEET + NO ZOOM
- Google Sheet tabs are now exactly: Dashboard · Find Customer · Orders View · Graphs · Activity Log · month (date) tabs (newest month first).
  Customers, Payments, Deliveries and Products tabs are no longer built and are deleted automatically (they were only formula views; no order data is lost).
  "Old Orders (backup)" is not touched – delete it by hand once you no longer need it.
- NEW ORDERS ARE ON TOP: every new order is inserted at row 2 of its month tab (right under the header). Existing month tabs are sorted newest-first
  on the next server start / Test, and "Sync ALL" files old orders oldest-first so the newest ends up on top. Orders View was already newest-first.
- Mini app is not zoomable: viewport has user-scalable=no / maximum-scale=1, plus pinch, double-tap and Ctrl+wheel zoom are blocked
  (index.html, setup.html and the customer answer page; server.js also injects it into the built-in fallback pages).
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment -> new /exec URL -> restart the server (or press Test).

## v49 – ONE "Start from ZERO" BUTTON (main admin only)
- ⚙ Settings → "🗑 Start from ZERO (backup + clear all)" replaces the old "Archive old list & Start New" button. Two confirmations are asked.
- What it does, in order: (1) writes every order to the Google Sheet, (2) the sheet keeps ALL current month tabs + the Activity Log as "Backup <date> · …" tabs
  and creates clean Dashboard / Orders / Log, (3) deletes all orders from the app database, (4) order numbering restarts at 1.
- If the sheet backup fails, nothing is deleted from the app. If the Google Sheet is not connected, the app is cleared without a sheet backup (the message says so).
- Server-enforced: only the main admin (owner) can call /api/sheets/reset-all. Uploaded photos already stored in Supabase Storage are not deleted.
- Note: the built-in fallback copy of index.html inside server.js is old; keep public/index.html in the deploy so the new button is shown.
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment -> new /exec URL -> restart the server.

## v50 – NO ACTIVITY LOG · NAME SEARCH · INTERACTIVE GRAPHS · AMBAR ASSISTANT
- **Activity Log removed.** The sheet no longer has an "Activity Log" tab (an old one is deleted automatically on the next server start / Test). The Dashboard's
  "Latest 15 movements" was replaced by "Latest 10 orders". Old "Backup … · Activity Log" tabs made by earlier "Start from ZERO" runs are NOT touched – delete them by hand if you wish.
- **Find Customer – search by NAME too.** In the yellow box type a name (or just part of it), @username, Chat ID, Order Code or phone. Row 5 tells you which customers matched
  (if a name matches several people the card shows the first one – type more of the name to narrow it down).
- **Dashboard + Graphs views.** Every graph has a yellow drop-down directly above it (Google Sheets cannot switch a graph by clicking the graph itself):
  * time graphs (Orders over time, Money over time, Dashboard "Trend"): **Daily · Weekly · Monthly · Yearly** (last 12 days / weeks / months / years;
    months and years are ETHIOPIAN, matching the month tabs; weeks start on Monday);
  * total graphs (status, product, delivery type, cards delivered, delivery service): **Today · This week · This month · This year · All time**;
  * the Dashboard numbers, breakdown tables and trend graph each have their own yellow box. Your last choice is kept when the sheet is rebuilt.
  * New look: one card header per graph, donut charts, stacked columns, softer grid, consistent colours (amber / green / red for Pending / Confirmed / Rejected).
- **Hidden tab "_Data"** is the live helper table behind the Dashboard and Graphs. Do not delete it (it is rebuilt automatically on every server start / Test).
- **🤖 Ambar Assistant** (index page, right after "Service Information"): an admin chooses *New feature* or *Correction*, writes it and presses Send.
  It is saved (data/assistant-notes.json, and Supabase `app_settings.assistant_notes` when Supabase is used) and sent by the bot to the main admin in Telegram.
  Assigned admins see their own notes; the main admin sees all of them and can press "Mark done".
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> Manage deployments -> New version (or New deployment, new /exec URL) -> restart the server (or press Test).

## v51 – ONE FEATURES BOX · ONE GRAPH BUTTON · ✏️ EDIT ORDER
- **Ambar Assistant removed** (card, server routes and notes storage). In Product Information there is now ONE box, "Additional features" (free text).
  It is printed on the order card, saved with the order and written to a new Google Sheet column "Additional Features" (after Drawer).
- **Graphs: ONE button.** The Graphs tab has a single yellow drop-down (cell B3): Daily · Weekly · Monthly · Yearly. It changes every graph together
  (time graphs = last 12 days/weeks/months/years; total graphs = Today / This week / This month / This year). The per-graph drop-downs are gone.
  The Dashboard tab is unchanged.
- **✏️ Edit order** button in the admin bot, on the cross-check copy, next to "💰 Customer paid in full" (it is there from the start; the paid button
  still appears after the customer confirms). It opens the order form pre-filled; "💾 Save changes" updates the SAME order:
  the same Google Sheet row is changed (no new row), the card image/caption is refreshed in the admin bot (and in the customer's chat when the bot sent it).
  Needs PUBLIC_BASE_URL set to your https address. The customer's Telegram chat ID is not editable.
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment -> new /exec URL -> restart the server (the new column and graph button are built on start).

## v52 – SEPARATE ANSWER BUTTON · PAY-FULL ALWAYS · EDIT RE-SENDS TO CUSTOMER · NO TREND · GRAPHS FIX
- Customer card sent by the bot: the answer link is ONLY the button "🔗 መልስ ለመስጠት ክፈት" (the extra text link inside the caption is gone).
- Admin bot: "💰 Customer paid in full" is always on the cross-check copy (no need to wait for the customer to confirm), next to "✏️ Edit order".
- Saving an edit re-sends the order to the customer as a new card titled "✏️ EDITED ORDER" with the answer button. The answer is reopened (status back to Pending)
  so the customer can confirm / reject / comment again. The same Google Sheet row is updated. Needs the customer's numeric Telegram chat ID (customer pressed Start).
- Google Sheet Dashboard: the TREND section is removed; Breakdown and Latest 10 orders moved up.
- Graphs tab: the total graphs now cover the same window as the time graphs (last 12 days / weeks / months / years), so they are no longer empty when "today" has no orders.
  The sheet is now built part by part: if one tab fails, the others are still built and the reason is shown in red in cell A3 of the Graphs tab.
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment -> new /exec URL -> restart the server.

## v53 – GRAPHS ALWAYS VISIBLE · EDITED ORDER RE-SENT · SEPARATE ANSWER BUTTON
- Graphs tab: the numbers behind the graphs are now calculated by the script and written as plain values (no formulas), so the charts cannot stay blank.
  They refresh when you change the yellow drop-down (B3), whenever an order is saved, and when the sheet is rebuilt. Totals cover the same last 12 days / weeks / months / years as the time graphs.
  The script also tries to install an "edit" trigger on setup (a permission prompt may appear when you deploy).
- Edited order: saving an edit re-sends it to the customer the same way the order first went: bot card -> Telegram Business -> your connected Telegram account.
  The message header says "✏️ EDITED ORDER". If it cannot be sent, the reason is shown on the edit screen.
- Cards sent from your own Telegram account: when the customer has pressed Start in the AMBAR bot, the answer link now comes as a SEPARATE message with a real button
  (a personal account cannot attach bot buttons). If the customer never pressed Start, the text link stays inside the card.
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment (allow permissions) -> new /exec URL -> restart the server.

## v54 – GRAPHS FILLED · EDIT CLOSED AFTER PAID IN FULL
- Graphs tab: the first column of every graph table (Nov 12, 2019 …) is now stored as plain TEXT. Before, Google Sheets turned it into dates / numbers, so the chart
  treated it as data and the real bars looked empty. Old rows are cleared on every refresh, the charts are told to use the first column as labels, and a pie with
  no orders shows a grey "(no orders)" slice instead of a blank circle.
- Every graph is drawn on its own; if one fails, the others still show and the reason is written in cell E3 (red). If the charts are ever deleted, they are drawn again
  automatically on the next order / drop-down change.
- Paid in full = order closed: after "💰 Customer paid in full" the ✏️ Edit order button disappears from the admin bot, the edit page shows "closed", and the server
  refuses any edit of that order. Everything else is unchanged.
- After updating: paste google-sheet-script.gs -> Save -> Deploy -> New deployment (allow permissions) -> new /exec URL -> restart the server (the Graphs tab is rebuilt on start).
- v54b: charts now send only basic options (colours, stacking, legend, donut, bar width, size); fonts / axis styling / chart-area options were removed because an unsupported option can leave an empty frame.

## v55 – GOOGLE SHEET: CONNECT ONCE, CONNECTED FOR ALL TIME
 - Main admin: ⚙ → 📊 Google Sheet → paste the Web app URL (…/exec) → "Connect & save permanently". The link is checked, then saved on disk AND in Supabase (`app_settings.google_sheet_connection`).
 - On every server start the saved link is restored automatically (before anything else), so a restart / redeploy never disconnects the sheet.
 - A wrong link never replaces a working saved one. Errors never erase the saved link.
 - If Google fails for a moment, the server quietly reconnects every 2 minutes, and each new order retries on its own.
 - Existing GOOGLE_SCRIPT_URL / GOOGLE_FORM_URL settings still work and are saved permanently on first start. Nothing else was changed.
 - For best permanence keep Supabase configured (Render's disk can be wiped on redeploy; Supabase keeps the link).

## v56 – CARD TO CUSTOMER + THANK-YOU AFTER FULL PAYMENT
 - Thank-you bug fixed: the check for the customer's chat ID was written with a broken pattern, so the message was never sent (and line breaks showed as "\n"). Now the customer gets the thank-you right after the admin presses "Paid in full"; the admin sees whether it was delivered.
 - Cards to customers: the bot sends the card to the customer when they have pressed Start. If not, the order is saved as "waiting" and the card is sent AUTOMATICALLY the moment the customer opens/starts the bot (matched by Telegram ID or @username). Admins get a note when it is delivered.
 - Telegram rule: a bot cannot message someone who never opened it, so the customer must open the bot once (the order warning shows the bot link to send them).

## v57 – CARD TO CUSTOMER: PERSONAL START LINK + FALLBACKS
 - If the card cannot be delivered when the order is saved, the admin warning now shows a personal link: https://t.me/<bot>?start=o_<order token>. When the customer opens it and presses Start, the card is delivered immediately (matched by the link itself, so it works even if the server forgot the customer's @username or ID, e.g. after a Render restart without Supabase).
 - Cards are also still auto-delivered when a known customer (by Telegram ID or @username) opens the bot.
 - If the card photo itself cannot be sent, the bot now falls back to a text message with the answer button instead of failing.
 - Telegram rule: a bot cannot message a person who never opened it, so a customer who never started the bot needs that one tap.
 - Keep Supabase configured so customers are remembered between restarts.

## v58 – CREATE & SEND ORDER CARD → SELECTED CUSTOMER
 - The "Select customer" list now shows everyone who pressed Start in the AMBAR bot, for the main admin AND for every assigned admin (before, assigned admins saw an empty list). Names are shown properly, and choosing one fills the customer's chat ID, @username and name.
 - "📨 Create & Send Order Card" sends the card with its button straight to the selected customer through the AMBAR bot. Assigned admins no longer need their own connected Telegram account for this.
 - If the customer has not pressed Start, the order is still saved and the personal start link (see v57) is shown.

## v59 – CARD REACHES THE SELECTED CUSTOMER (AND THE ADMIN BOT)
 - The order result now names exactly who received the card (customer name / @username) and warns if the chosen chat belongs to an admin account.
 - Admin accounts no longer appear in the "Select customer" list (they pressed Start too, but they are not customers).
 - When the admin has Telegram Business connected, the customer ALSO receives the card in their normal chat with the admin, in addition to the AMBAR bot copy. Admin cross-check copies in the AMBAR bot are unchanged.

## v60 – FOUR BUTTONS ON THE CUSTOMER'S ORDER CARD
 The card the customer receives now has four clickable buttons right under it:
 1. 🔗 መልስ ለመስጠት ክፈት – opens the answer page (unchanged)
 2. ✅ Confirm Order – confirms the order from the message itself
 3. ❌ Reject Order – rejects it
 4. 💬 Comment – the bot asks the customer to type the comment, saves it and tells the admins
 After an answer the buttons stay visible but locked, the card shows the final status, and the admin bot copies update as before. The order form and everything else are unchanged.

## v61 – CARD ALWAYS GETS SENT (button fallback)
 - The card is first sent with the 4 buttons. If Telegram refuses that keyboard for any reason, it is automatically re-sent with the 🔗 answer button only, and then with no buttons, so the customer always receives the card. Applies to the AMBAR bot send and the Telegram Business send.
 - If the card photo itself cannot be sent, a text message with the buttons is sent instead.
 - Real Telegram errors (blocked bot, customer never pressed Start, etc.) are shown in the order result.

## v62 – removed the 🔢 Summary (numbers) and 📈 Graphs page buttons from the settings panel (nothing else changed).

## v63 – fixed 'api is not defined' on 🗑 Start from ZERO (settings panel). Nothing else changed.


## v75 – DELIVERY FAILURES IN RED + COMPLETE LIVE SYNC
- Failed order-card deliveries now appear in the Delivery Note column as `Sent from: <admin> — ❌ NOT delivered (<reason>)` and the full order row is highlighted pale red in the month tab and Orders View.
- When an order is placed for a selected customer, Customers Data updates the customer status to `Customer`, the order status to `Pending`, and adds the order code. When the customer confirms or rejects, the order status in Customers Data follows that decision.
- Every order save and full sync rebuilds all derived tabs: Dashboard, Find Customer, Analysis, Orders View, Graphs and the hidden data source.
- Apps Script reports version `v78`. After updating, paste the included `google-sheet-script.gs` into Apps Script, Save, Deploy → Manage deployments → Edit → Version: New version → Deploy, then press Connect & sync EVERYTHING / Sync ALL in the app.


## v77 – MODERN SHEET + SAFE ORDER ARCHIVING

- Adds a dedicated **Archived Orders** tab. Archiving removes an order from active month tabs but preserves its complete row and archive timestamp/source.
- Adds the **AMBAR Orders** Google Sheets menu: Archive selected order, Restore selected archived order, and Refresh all sections.
- Select an order row in a month tab or Orders View, then choose **AMBAR Orders → Archive selected order…**. To bring it back, select its row in Archived Orders and choose **Restore selected archived order**.
- Full app syncs update an archived record in place rather than silently restoring it to active orders.
- Dashboard displays an Archived Orders count; active order totals remain separate from archived records.
- Connector version is `v77`.


## v78 – MODERN VIEWS, FAILED-DELIVERY ARCHIVE, SECOND PHONE & ETHIOPIAN DATES

- Updated the spreadsheet palette across generated views to a cleaner charcoal, orange and cream visual system, with clearer table headers and spacing.
- During every full rebuild/sync, orders whose row contains `Sent from: mule — ❌ NOT delivered` or the `Could not find the input entity for` delivery failure are moved out of active month tabs into `Archived Orders`, with archive timestamp and source tab retained. The archive table highlights delivery failures in pale red.
- Added `Additional Phone Number` to Customers Data and the customer form. Existing v77 customer-sheet data is migrated by inserting the new column after the primary phone, preserving the original values.
- Customer dates display as Ethiopian `DD/MM/YYYY`; the customer form accepts that format and keeps the internal Ethiopian date canonical.
- Added an `AMBAR Orders → Ethiopian date picker…` sidebar. Select a cell, choose Ethiopian day/month/year, and insert the date as `DD/MM/YYYY`. Dashboard date calculations accept both the existing `YYYY/MM/DD` values and the day-first format.
- Connector version is `v78`. After deploying the updated app files, paste the included `google-sheet-script.gs` into Apps Script, save, deploy a **New version**, then use **AMBAR Orders → Refresh all sections** or press the app's full sync.

NOTE: Archiving is performed on the next full rebuild/sync after this script is activated. The source order record is retained in `Archived Orders`; it is not permanently deleted.


## v79 – PROFESSIONAL DASHBOARD + CUSTOMER DIRECTORY SUMMARY
- Dashboard KPI cards are clearer and more readable, with a reporting-period selector, active order totals, status totals, payment, advance, and a separate archived-order count. Archived orders remain excluded from active totals.
- Customers Data now has a professional title band and five live KPI cards: Total Leads, Orders Placed, Rejections, Sold Readymade, and Total Revenue (Birr).
- Customer table headers and records move below the summary, with filters, frozen headings, readable widths, status colors and Ethiopian day/month/year dates retained. Existing v78 customer records are migrated safely by inserting summary rows above the old table.
- The customer summary refreshes when customer records are added, edited, deleted, fully synchronized, or when order data changes. Orders/rejections/readymade counts include archived order records so moving a failed delivery to the archive does not erase the business history.
- `Sold Readymade` counts order rows whose Product value contains the word “readymade”; `Total Revenue` sums the Customers Data `Total Spend` values.
- Apps Script connector version is `v79`. Paste the updated `google-sheet-script.gs`, save, deploy a New version, and refresh all sections.


## v154 — AMBAR Furniture workflow updates
- Workshop messages now use the AMBAR READYMADE PRODUCT / ORDERED PRODUCT format with Product ID and optional Order ID.
- Workshop Orders hide jobs already finished and in stock; My Last Sends can be filtered by result.
- Reports stock actions use Sold Out and Restock; restocking returns the item to In Stock with an audit-history entry.
- Reports product deletion is Main Admin-only and synchronizes removal from Workshop job lists.


## v166 — Material topic persistence + Workshop quick actions
- Fixed the Workshop state response so the saved Material topic is returned to the interface after reload; this was the reason the saved slot displayed “Not chosen yet” again.
- Added compact top-of-Workshop shortcuts to Material, Reports sold-out controls, and product records.
- Expanded the test-message success text to describe all configured destinations.


## v203 — Standard products: details chosen at order time
- New / edit **Standard product** no longer asks Material, Color, Handle or Note.
- Pressing **🛠 Order** on a standard product now asks Material, Color, Handle (choose list + Other) and Note; they go into the workshop post and the product info.
- Custom models are unchanged.


## v204 — Workshop: compact Standard products bar + ⚙️ Settings
- Standard products / Custom models header is now one slim modern bar (title + count, List/Large, ＋ New, search).
- "Month end · Start from ZERO" moved from the bottom of the page into the ⚙️ icon at the top (main admins only).


## v205 — Shoe capacity per measurement + hold & move
- Shoe Shelf products: every measurement now has its own shoe capacity (pairs). Shown in the product card/detail and asked (pre-filled, editable) in the Order sheet; the workshop post carries the capacity of the measurement being sent.
- Measurement rows (add/edit form and Order sheet) can be arranged by holding the ⠿ handle and moving.


## v206 — Products hold & move + data kept on every deploy
- Standard products / Custom models: hold the ⠿ handle and move to arrange (list and large view); the order is saved. (Off while a search is typed.)
- New automatic Telegram backup (backup.js / restore.js): the whole data folder (Workshop, Products, Material, Reports, Customers, groups, photos) is kept as one pinned file in the main admin chat with the bot, updated every 5 min when something changed and once more when a new version replaces the old one. On the next start, if the data folder is empty, it is restored before the app reads anything. Not used when Supabase is set.


## v207 — Shoe Shelf first in Stock + Start from ZERO in Settings
- Stock (Products → Stock, Reports → Stock and Stock view, Home → Stock view): Shoe Shelf products are listed first.
- Reports: "Start from ZERO" (month end) moved from the bottom of the page into ⚙ Report settings (main admins only). Same backup + two confirmations as before.


## v208 — Only the saved Workshop products are protected (quiet)
- The Telegram backup now keeps ONLY the saved Standard / Custom products and their photos (no customers, orders, reports, groups).
- It is one file with no text, sent only to the main admin\x27s private chat with the bot — never a group. The old larger v206 backup file is removed automatically.
- Updated every ~3 min when a product is added / edited / deleted / moved; restored by itself on the next start when the products are gone. Empty lists never replace a good backup. Not used when Supabase is set.


## v209 — Hold a product and move it (everywhere)
- Workshop → Standard / Custom: hold the product itself (or its ⠿) for a moment, then move it; no handle needed. A move never opens the product.
- Products page (Workshop · Stock · Sold): the same hold & move, saved for everyone. Without a saved order, Stock still lists Shoe Shelf first.
- Measurement rows keep their ⠿ hold & move.


## v216 — Workshop: prepare → review all → send all · Driver: Ethiopia date & time
- Workshop → Standard / Custom: **➕ Prepare** (was 🛠 Order) no longer sends. Choose the measurement(s), quantity, material / colour / handle and note, then **➕ Add to list**. Nothing goes to the workshop yet.
- A bar at the bottom shows what is prepared (products · pieces) with **👀 Review & send**. Prepared products stay saved on the phone until sent or cleared.
- Review: every product with its measurements and quantities (editable), ✏️ Edit details, 🗑 Remove, ➕ Add more products, then **✅ Send all to workshop** (one workshop post per measurement, as before). If one fails, only that one stays in the list.
- Select all / tick several products → **➕ Prepare selected** puts them in the list and opens the review.
- Each prepared product keeps its own material / colour / handle / note when sent.
- Driver: tap a product → date & time sheet. The date is chosen on an **Ethiopian-calendar** picker (past days off) and the time defaults to **Ethiopia time (Africa/Addis_Ababa)**, whatever the phone's own clock says. "Ethiopia now" is shown live in the sheet.
- Driver list unchanged in content: finished order products (By Ambar Delivery) and Sold Out readymade products going by Ambar Delivery.


## v217 — QR Labels: more print sizes + working download
- Print layout list keeps **Sticker 70×40 mm** and **A4 sheet** exactly as before and adds Sticker 50×30, 60×40, 80×50, 100×50, 100×70, 100×150 mm and **Other — type the size…** (width × height in mm, 20–300). The choice is remembered.
- The chosen size is used for 🖨 Print (page size follows the label) and for 🖼 Save image (PNG at 10 px per mm). The label layout, text and QR scale to the size; tall labels put the QR on top.
- ⬇ Download now works inside Telegram (Telegram's own download), falls back to the phone share sheet, then to a normal browser download. **⬇ Download all** saves the shown labels one after another.


## v218 — Driver: change the delivery date & time any time
- Every product in the Driver list has a **📅 Date & time** button (tapping the product opens the same sheet).
- Pick the day on the Ethiopian calendar or with **Today / Tomorrow / In 2 days / Next week**, and the time with the clock or quick times (08:00 … 16:00), in Ethiopia time.
- **💾 Save date & time only** keeps the schedule on the product without sending; **🚚 Send to driver group** sends it with that date and time. A product already sent can get a new day/time and be sent again.
- The list shows the chosen date (Ethiopian) and time on every product, sent or not.


## v219 — Driver: tap the date → calendar, tap the time → clock
- Every product in the Driver list now shows two buttons: **📅 date ▾** and **🕒 time ▾**. Tap the date → the Ethiopian calendar opens; pick the day. Tap the time → the clock opens; tap the hour and the minutes, then OK. The choice is saved on the product at once.
- The same two buttons are in the Send sheet (date → calendar, time → clock). The time uses our own clock picker, so it opens in Telegram on every phone. Times show as AM/PM.


## v220 — Day names in the driver message · payment fields when selling from stock
- The Telegram message to the driver now shows the delivery day by name, in Amharic, next to the date (ሰኞ, ማክሰኞ, ረቡዕ, ሃሙስ, አርብ, ቅዳሜ, እሁድ). The same day name is on the date button in the Driver list and sheet.
- The driver message now shows the money lines: Product price · Advance paid · **Remaining balance to collect** (or "Paid in full") · Delivery fee.
- Customer data → Move → 🛋 Readymade product: every chosen product has **Product balance (price)**, **Advance**, **Remaining balance** (filled automatically = price − advance, can be changed) and, when the choice is By Ambar Delivery, the **Delivery fee**.
- These amounts are posted in the Sold Out group message, saved with the product, and shown in the Driver section and in the driver's Telegram message.


## v221 — Driver sheet: quick buttons removed
- Removed the Today / Tomorrow / In 2 days / Next week and the 08:00 … 16:00 quick buttons. The date button opens the calendar and the time button opens the clock; that is the only way to choose.


## v243 — One bottom navigation bar everywhere · Google Sheet + QR Labels in one split button
- The bottom navigation bar (**Home · Orders · Customers · Stories**) is always visible on Home, Customer Order Confirmation, Customer ID and Weekly Story. On Home it now sits at the very bottom (the separate green "Open Google Sheet" / blue "Connect Telegram" bar is gone) and the shared files were version-bumped (`app.js?v=243`, `app.css?v=243`) so phones load the new version at once.
- New round **Quick** button in the middle of the bar. Tap it and it splits into **Google Sheet** (left) and **QR Labels** (right); tap one to open it. **Connect Telegram** appears in the middle of the split only until the admin's own account is connected. Tap the ✕, the dim background, or Telegram's back arrow to close.
- Same access rules as before: Google Sheet follows the admin's section access (not connected → the main admin is taken to Connect Google Sheet, others get a message); QR Labels is for main admins only. A button the admin may not use is simply not shown; if there is none, the Quick button is hidden.
- The small QR icon in the Home header was removed (it is inside the Quick button now).
- Files: `public/app.js`, `public/app.css`, `public/home.html` (version strings only).


## v244 — Workshop: new Standard / Custom products sit last · exact Product IDs in Review & send
- **＋ New** in Workshop → Standard and Workshop → Custom now puts the new product at the **end** of its list (it used to jump to the top). After saving, the list scrolls to it and highlights it for a moment. Your own hold & move order is kept; older lists are not reshuffled.
- **👀 Review all products** now shows, under every measurement row, the **exact Product IDs** that row will get when you press **Send all** (for example `🆔 Product IDs: WD3A, WD4A`). The numbers follow the order shown on the screen, count every product type on its own running number, and update as you change a quantity or remove a product. The confirmation message after sending lists the final IDs as before.
- Files: `workshop.js` (catalog add order, new `GET /api/workshop/peek-many`), `reports.js` (exports the ID-prefix helper), `public/workshop.html`.


## v249 — Quick → 🚚 Delivery: order products by delivery type · send to delivery · change type · Delivered view
- New **Delivery** button in the Quick menu (it fans out next to Google Sheet and QR Labels; shown to admins who have the Driver section). It opens the new page `/delivery.html`.
- Every customer **order product** is shown by its delivery type, with a live count on three colour tiles: **⚡ By Ambar · Express**, **🚚 By Ambar · Economy** and **🏠 Own delivery** (the customer's own delivery / pick up). Tabs: All · Express · Economy · Own delivery · ✅ Delivered, plus a search (product, order, customer, phone).
- **By Ambar products** → **🚚 Send to delivery**: choose the Ethiopian date + time, add a note, and it goes to the driver group with the ✅ Delivered button (the same as the Driver page). While it is with the driver it shows **🚚 On the way**; ✅ Delivered moves it to the Delivered view.
- **Own delivery products** → **⇄ Change type** (Express / Economy / Own, with an optional delivery fee) and **✅ Delivered** (customer received it; nothing is posted to any group).
- **⇄ Change type** works on every product that is not yet with the driver (also products still in the workshop). The change is saved on the customer's order, so the order record, the Driver page and the driver message follow it at once. A product already on the way or delivered cannot be changed.
- **✅ Delivered** view: all delivered products (Ambar and own delivery), newest first, with who delivered and when.
- Tap any product to see everything: product, customer, payment, delivery.
- Files: `driver.js` (new `/api/driver/board`, `/board/type`, `/board/own-delivered`), `server.js` (page route, order save + log passed to the driver module), `public/delivery.html` (new), `public/app.js` + `public/app.css` (Quick button), version strings `?v=249`.


## v250 — Shoe Shelf Product IDs start with SH (not CH)
- New Shoe Shelf Product IDs are now **SH1A, SH2A … SH100A, SH1B …** (the prefix was CH). The numbering continues after the last existing CH ID (for example, if the last one is CH7A the next is SH8A), so no number is reused.
- Products that already have a CH… ID keep it (printed QR labels and Telegram posts stay correct). Every other product type keeps its own prefix.
- Files: `reports.js` (prefix + counter), examples in `workshop.js`, `qrlabels.js`, `public/qrlabels.html`.



## v300 — Customer data → Readymade product (sold): 📷 Scan QR
- In Customer data → customer → **Move → 🛋 Readymade product** there is a new **📷 Scan QR** section above the stock list. Tap it and scan the QR label on the product: the matching product is **selected automatically** (highlighted and scrolled into view) and you continue with price, advance, delivery and 🔴 Send to Sold Out group as before. Scan again to add more products.
- Works with the signed web link and the plain label code. Inside Telegram it uses Telegram's own scanner; in a browser it uses the phone camera, with **📋 Paste link** as a fallback. Not limited to the main admin (it only selects a product in the list; marking sold still follows the usual rules).
- A product that is not in the Readymade stock list (already sold, still in the workshop, or an order product) shows a clear message instead of being selected.
- Files: `public/callers.html` only.


## v301 — Fix: black camera screen covered Customer ID on open
- The scanner's camera screen (added in v300) was showing as soon as Customer ID opened. It now stays hidden until you tap 📷 Scan QR.
- Files: `public/callers.html`.
