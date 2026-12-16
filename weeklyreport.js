// v362/v363 — WEEKLY or MONTHLY ANALYSIS PDF: sold models by product type (photo, model, Product IDs, pieces, %), material of the sold pieces by %, and material cut by %.
// Pure function: buildWeeklyReport({ analysis, photos, by, fmtD }) → Promise<Buffer>. analysis = reports.js weeklyAnalysis(); photos = { photoId: JPEG Buffer }. Uses pdfkit (built-in Helvetica).
const PDFDocument = require("pdfkit");
const INK = "#14231e", MUTED = "#6b7680", BRAND = "#0f3d30", BRAND2 = "#17604b", LINE = "#e0e5ea", GOLD = "#e0b22e", TRACK = "#eef0f3", BLUE = "#14598f";
const t = v => String(v == null ? "" : v).replace(/[^ -ɏ]/g, "?").replace(/\s+/g, " ").trim(); // Helvetica = Latin only; other letters (e.g. Amharic) show as "?"
const fq = n => { n = Math.round((Number(n) || 0) * 100) / 100; return String(n); };
const MN = ["Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit", "Megabit", "Miazia", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"];
const fD = d => { const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(d || ""); return m ? (+m[3]) + " " + (MN[+m[2] - 1] || m[2]) + " " + m[1] : String(d || ""); };
const DN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function buildWeeklyReport({ analysis: A, photos = {}, by = "Admin" }) {
  const MO = A.mode === "month", PW = MO ? "month" : "week", TTL = MO ? "Monthly" : "Weekly";
  const delta = (n, p) => n === p ? "same as last " + PW + " (" + p + ")" : (n > p ? "+" + (n - p) : "-" + (p - n)) + " vs last " + PW + " (" + p + ")";
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 48, left: 44, right: 44 }, bufferPages: true, info: { Title: "AMBAR Furniture - " + TTL + " analysis", Author: "AMBAR Furniture" } });
    const chunks = []; doc.on("data", c => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const L = doc.page.margins.left, W = doc.page.width - L - doc.page.margins.right, BOT = doc.page.height - doc.page.margins.bottom;
    const need = h => { if (doc.y + h > BOT) doc.addPage(); };
    const h1 = (txt, sub) => { need(70); doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(16).text(t(txt), L, doc.y, { width: W }); if (sub) doc.moveDown(0.1).fillColor(MUTED).font("Helvetica").fontSize(9.5).text(t(sub), { width: W }); doc.moveDown(0.3); doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(2).strokeColor(GOLD).stroke(); doc.moveDown(0.6); };
    const h2 = txt => { need(40); doc.fillColor(BRAND2).font("Helvetica-Bold").fontSize(10.5).text(t(txt).toUpperCase(), L, doc.y, { width: W }); doc.moveDown(0.35); };
    const bar = (x, y, w, p, color) => { doc.roundedRect(x, y, w, 7, 3.5).fillColor(TRACK).fill(); if (p > 0) doc.roundedRect(x, y, Math.max(3, w * Math.min(100, p) / 100), 7, 3.5).fillColor(color).fill(); };
    // label · note · bar · %
    const row = (label, note, p, color) => {
      need(30); const y = doc.y, lw = 210, bx = L + lw + 8, bw = W - lw - 8 - 48;
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(t(label), L, y, { width: lw, height: 12, ellipsis: true, lineBreak: false });
      if (note) doc.font("Helvetica").fontSize(8.5).fillColor(MUTED).text(t(note), L, y + 12, { width: lw, height: 11, ellipsis: true, lineBreak: false });
      bar(bx, y + 4, bw, p, color);
      doc.font("Helvetica-Bold").fontSize(10).fillColor(INK).text(p + "%", L + W - 44, y + 1, { width: 44, align: "right", lineBreak: false });
      doc.y = y + (note ? 28 : 20);
    };
    // model row: name · % · ALL its photos (the Standard product photo first, then any different photo of the sold pieces) · Product IDs · bar
    const mrow = m => {
      const ph = m.photos || [], PS = 54, H = 124; need(H + 6); const y = doc.y;
      doc.roundedRect(L, y, W, H, 8).lineWidth(0.7).strokeColor(LINE).stroke();
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(12).text(t(m.name), L + 10, y + 8, { width: W - 90, height: 15, ellipsis: true, lineBreak: false });
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(15).text(m.pct + "%", L + W - 78, y + 7, { width: 68, align: "right", lineBreak: false });
      doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text(m.n + " pc" + (m.n === 1 ? "" : "s") + "  -  " + t(m.codes.join(", ")), L + 10, y + 25, { width: W - 90, height: 11, ellipsis: true, lineBreak: false });
      const items = ph.length ? ph : [{ id: "", std: false }];
      items.forEach((f, i) => {
        const x = L + 10 + i * (PS + 8), py = y + 40, buf = f.id && photos[f.id];
        if (buf) { try { doc.save(); doc.roundedRect(x, py, PS, PS, 6).clip(); doc.image(buf, x, py, { cover: [PS, PS], align: "center", valign: "center" }); doc.restore(); } catch { doc.restore(); } }
        else { doc.roundedRect(x, py, PS, PS, 6).fillColor(TRACK).fill(); doc.fillColor(MUTED).font("Helvetica").fontSize(7.5).text("no photo", x, py + 23, { width: PS, align: "center", lineBreak: false }); }
        if (f.id) doc.fillColor(f.std ? BRAND2 : MUTED).font("Helvetica-Bold").fontSize(6.5).text(f.std ? "STANDARD" : "SOLD PIECE", x - 4, py + PS + 3, { width: PS + 8, align: "center", lineBreak: false });
      });
      if (m.morePhotos) doc.fillColor(MUTED).font("Helvetica-Bold").fontSize(10).text("+" + m.morePhotos + " more", L + 10 + items.length * (PS + 8), y + 40 + 20, { lineBreak: false });
      bar(L + 10, y + H - 14, W - 20, m.pct, BRAND2);
      doc.y = y + H + 6;
    };

    // ── page 1: header + summary ──
    doc.rect(0, 0, doc.page.width, 92).fillColor(BRAND).fill();
    doc.fillColor("#fff").font("Helvetica-Bold").fontSize(22).text("AMBAR FURNITURE", L, 26);
    doc.font("Helvetica").fontSize(12).fillColor("#d7e8e0").text(TTL + " analysis  -  sold models and material cut", L, 54);
    doc.y = 110;
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(13).text((MO ? "Month: " : "Week: ") + fD(A.week.start) + "  to  " + fD(A.week.end) + (A.week.current ? "  (this " + PW + ")" : ""), L, doc.y, { width: W });
    doc.moveDown(0.2).fillColor(MUTED).font("Helvetica").fontSize(9.5).text((MO ? "Ethiopian month, Ethiopian dates" : "Monday to Sunday, Ethiopian dates") + "     Made: " + t((A.now && A.now.d || "") + " " + (A.now && A.now.t || "")) + "     By: " + t(by), { width: W });
    doc.moveDown(0.9);
    const ky = doc.y, kw = (W - 24) / 3 + 8, kb = (x, label, val, sub) => { doc.roundedRect(x, ky, kw - 8, 62, 8).fillColor("#f4f7f5").fill(); doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(22).text(String(val), x + 10, ky + 8, { width: kw - 28, lineBreak: false }); doc.fillColor(INK).font("Helvetica").fontSize(9).text(label, x + 10, ky + 36, { width: kw - 28, lineBreak: false }); doc.fillColor(MUTED).fontSize(7.5).text(t(sub), x + 10, ky + 48, { width: kw - 28, lineBreak: false }); };
    kb(L, "Pieces sold out", A.soldTotal, delta(A.soldTotal, A.prevSoldTotal)); kb(L + kw, "Product types sold", A.types.length, "types with a sale this " + PW); kb(L + 2 * kw, "Material cuts", A.cutsTotal, A.cutGroups.length + " group(s) used");
    doc.y = ky + 80;
    h2("Sold out by day");
    const max = Math.max(1, ...A.days.map(d => d.n)), N = A.days.length, dw = W / N, by0 = doc.y + 56, gp = N > 8 ? 2 : 8;
    A.days.forEach((d, i) => { const x = L + i * dw + gp / 2, w = dw - gp, h = d.n ? Math.max(6, 46 * d.n / max) : 0; doc.roundedRect(x, by0 - 46, w, 46, 3).fillColor(TRACK).fill(); if (h) doc.roundedRect(x, by0 - h, w, h, 3).fillColor(BLUE).fill(); if (d.n) doc.fillColor(INK).font("Helvetica-Bold").fontSize(N > 8 ? 6.5 : 9).text(String(d.n), x - 2, by0 - 58 + (N > 8 ? 4 : 0), { width: w + 4, align: "center", lineBreak: false }); const lab = N > 8 ? (i % 5 === 0 || i === N - 1 ? String(+d.d.slice(8)) : "") : DN[i] + " " + (+d.d.slice(8)); if (lab) doc.fillColor(MUTED).font("Helvetica").fontSize(8).text(lab, x - 6, by0 + 4, { width: w + 12, align: "center", lineBreak: false }); });
    doc.y = by0 + 24;
    h2("Sold out by product type");
    if (!A.types.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("Nothing was sold out in this " + PW + ".", L, doc.y);
    A.types.forEach(ty => row(ty.name, ty.n + " pcs  -  " + delta(ty.n, ty.prevN), ty.pctAll, BRAND2));
    doc.moveDown(0.6);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("Percentages: models and materials of sold pieces = share of the pieces sold in that type; material cut = share of what was cut in the same group and unit (different units are never added together; reverted cuts are not counted). Photos: the Standard product photo first, then any different photo of the sold pieces.", L, doc.y, { width: W });

    // ── a section for every product type ──
    for (const ty of A.types) {
      doc.addPage();
      h1(ty.name + " - sold out", ty.n + " piece" + (ty.n === 1 ? "" : "s") + " = " + ty.pctAll + "% of everything sold out this " + PW + "  -  " + delta(ty.n, ty.prevN));
      h2("Models sold (share of " + ty.name + ")");
      ty.models.forEach(mrow);
      doc.moveDown(0.4);
      h2("Material of the sold " + ty.name + " (share of pieces)");
      ty.materials.forEach(m => row(m.name, m.n + " pc" + (m.n === 1 ? "" : "s"), m.pct, GOLD));
    }

    // ── material cut ──
    doc.addPage();
    h1("Material cut", "Share of this " + PW + "'s cuts, inside the same group and unit");
    if (!A.cutGroups.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No material was cut in this " + PW + ".", L, doc.y);
    for (const g of A.cutGroups) {
      need(70); h2(g.group + "  -  unit: " + g.unit + "  -  total cut " + fq(g.total));
      g.items.forEach(m => row(m.name, fq(m.cut) + " " + g.unit + " in " + m.cuts + " cut" + (m.cuts === 1 ? "" : "s") + (m.balance != null ? "  -  balance now " + fq(m.balance) : ""), m.pct, BRAND2));
      doc.moveDown(0.4);
    }

    // ── v366: delivery analysis ──
    if (A.delivery) {
      const D = A.delivery, DAm = require("./deliveryanalysis");
      doc.addPage(); h1("Delivery analysis", "Deliveries marked delivered in this " + PW);
      if (!D.total) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No product was delivered in this " + PW + ".", L, doc.y);
      else {
        doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(D.total + " delivered  -  " + D.ambar + " by Ambar delivery  -  " + D.own + " own / pick up  -  " + D.started + " with a Start time", L, doc.y, { width: W }); doc.moveDown(0.8);
        h2("Delivered by delivery type"); D.byType.forEach(x => row(x.name, x.n + " pcs", x.pct, BRAND2));
        doc.moveDown(0.4); h2("Delivered by driver"); if (!D.byDriver.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No driver deliveries.", L, doc.y); D.byDriver.forEach(x => row(x.name, x.n + " pcs", x.pct, GOLD));
        doc.moveDown(0.6); h2("Time (Start to Delivered)");
        if (!D.started) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No delivery has a Start time yet - the driver presses Start when he leaves.", L, doc.y, { width: W });
        else { doc.fillColor(INK).font("Helvetica").fontSize(10.5).text("Average time on the road: " + DAm.fmtMin(D.avgRoad) + "   -   fastest " + DAm.fmtMin(D.fastest) + "   -   slowest " + DAm.fmtMin(D.slowest), L, doc.y, { width: W }); doc.moveDown(0.3);
          doc.text("Average wait before the driver left (sent to Start): " + DAm.fmtMin(D.avgWait) + "   -   sent to delivered: " + DAm.fmtMin(D.avgTotal), L, doc.y, { width: W }); }
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) { doc.switchToPage(range.start + i); doc.page.margins.bottom = 0; doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("AMBAR Furniture - " + PW + "ly analysis " + fD(A.week.start) + " to " + fD(A.week.end) + "  -  page " + (i + 1) + " of " + range.count, L, doc.page.height - 32, { width: W, align: "center", lineBreak: false }); }
    doc.end();
  });
}
module.exports = { buildWeeklyReport };
