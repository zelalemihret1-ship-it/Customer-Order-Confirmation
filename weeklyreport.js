// v362 — WEEKLY ANALYSIS PDF: sold models by product type (photo, model, Product IDs, pieces, %), material of the sold pieces by %, and material cut by %.
// Pure function: buildWeeklyReport({ analysis, photos, by, fmtD }) → Promise<Buffer>. analysis = reports.js weeklyAnalysis(); photos = { photoId: JPEG Buffer }. Uses pdfkit (built-in Helvetica).
const PDFDocument = require("pdfkit");
const INK = "#14231e", MUTED = "#6b7680", BRAND = "#0f3d30", BRAND2 = "#17604b", LINE = "#e0e5ea", GOLD = "#e0b22e", TRACK = "#eef0f3", BLUE = "#14598f";
const t = v => String(v == null ? "" : v).replace(/[^ -ɏ]/g, "?").replace(/\s+/g, " ").trim(); // Helvetica = Latin only; other letters (e.g. Amharic) show as "?"
const fq = n => { n = Math.round((Number(n) || 0) * 100) / 100; return String(n); };
const MN = ["Meskerem", "Tikimt", "Hidar", "Tahsas", "Tir", "Yekatit", "Megabit", "Miazia", "Ginbot", "Sene", "Hamle", "Nehase", "Pagume"];
const fD = d => { const m = /^(\d{4})\/(\d{2})\/(\d{2})$/.exec(d || ""); return m ? (+m[3]) + " " + (MN[+m[2] - 1] || m[2]) + " " + m[1] : String(d || ""); };
const DN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const delta = (n, p) => n === p ? "same as last week (" + p + ")" : (n > p ? "+" + (n - p) : "-" + (p - n)) + " vs last week (" + p + ")";

function buildWeeklyReport({ analysis: A, photos = {}, by = "Admin" }) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 48, left: 44, right: 44 }, bufferPages: true, info: { Title: "AMBAR Furniture - Weekly analysis", Author: "AMBAR Furniture" } });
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
    // model row with its photo
    const mrow = m => {
      const H = 62; need(H + 6); const y = doc.y;
      doc.roundedRect(L, y, W, H, 8).lineWidth(0.7).strokeColor(LINE).stroke();
      const buf = m.photo && photos[m.photo];
      if (buf) { try { doc.save(); doc.roundedRect(L + 6, y + 6, 50, 50, 6).clip(); doc.image(buf, L + 6, y + 6, { cover: [50, 50], align: "center", valign: "center" }); doc.restore(); } catch { doc.restore(); } }
      else { doc.roundedRect(L + 6, y + 6, 50, 50, 6).fillColor(TRACK).fill(); doc.fillColor(MUTED).font("Helvetica").fontSize(7.5).text("no photo", L + 6, y + 28, { width: 50, align: "center", lineBreak: false }); }
      const tx = L + 66, tw = W - 66 - 70;
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(11.5).text(t(m.name), tx, y + 8, { width: tw, height: 14, ellipsis: true, lineBreak: false });
      doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text(t(m.codes.join(", ")), tx, y + 24, { width: tw, height: 11, ellipsis: true, lineBreak: false });
      bar(tx, y + 43, tw, m.pct, BRAND2);
      doc.fillColor(INK).font("Helvetica-Bold").fontSize(15).text(m.pct + "%", L + W - 66, y + 12, { width: 58, align: "right", lineBreak: false });
      doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(m.n + " pc" + (m.n === 1 ? "" : "s"), L + W - 66, y + 33, { width: 58, align: "right", lineBreak: false });
      doc.y = y + H + 6;
    };

    // ── page 1: header + summary ──
    doc.rect(0, 0, doc.page.width, 92).fillColor(BRAND).fill();
    doc.fillColor("#fff").font("Helvetica-Bold").fontSize(22).text("AMBAR FURNITURE", L, 26);
    doc.font("Helvetica").fontSize(12).fillColor("#d7e8e0").text("Weekly analysis  -  sold models and material cut", L, 54);
    doc.y = 110;
    doc.fillColor(INK).font("Helvetica-Bold").fontSize(13).text("Week: " + fD(A.week.start) + "  to  " + fD(A.week.end) + (A.week.current ? "  (this week)" : ""), L, doc.y, { width: W });
    doc.moveDown(0.2).fillColor(MUTED).font("Helvetica").fontSize(9.5).text("Monday to Sunday, Ethiopian dates     Made: " + t((A.now && A.now.d || "") + " " + (A.now && A.now.t || "")) + "     By: " + t(by), { width: W });
    doc.moveDown(0.9);
    const ky = doc.y, kw = (W - 24) / 3 + 8, kb = (x, label, val, sub) => { doc.roundedRect(x, ky, kw - 8, 62, 8).fillColor("#f4f7f5").fill(); doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(22).text(String(val), x + 10, ky + 8, { width: kw - 28, lineBreak: false }); doc.fillColor(INK).font("Helvetica").fontSize(9).text(label, x + 10, ky + 36, { width: kw - 28, lineBreak: false }); doc.fillColor(MUTED).fontSize(7.5).text(t(sub), x + 10, ky + 48, { width: kw - 28, lineBreak: false }); };
    kb(L, "Pieces sold out", A.soldTotal, delta(A.soldTotal, A.prevSoldTotal)); kb(L + kw, "Product types sold", A.types.length, "types with a sale this week"); kb(L + 2 * kw, "Material cuts", A.cutsTotal, A.cutGroups.length + " group(s) used");
    doc.y = ky + 80;
    h2("Sold out by day");
    const max = Math.max(1, ...A.days.map(d => d.n)), dw = W / 7, by0 = doc.y + 56;
    A.days.forEach((d, i) => { const x = L + i * dw + 8, w = dw - 16, h = d.n ? Math.max(6, 46 * d.n / max) : 0; doc.roundedRect(x, by0 - 46, w, 46, 4).fillColor(TRACK).fill(); if (h) doc.roundedRect(x, by0 - h, w, h, 4).fillColor(BLUE).fill(); doc.fillColor(INK).font("Helvetica-Bold").fontSize(9).text(String(d.n || ""), x, by0 - 60, { width: w, align: "center", lineBreak: false }); doc.fillColor(MUTED).font("Helvetica").fontSize(8).text(DN[i] + " " + (+d.d.slice(8)), x - 4, by0 + 4, { width: w + 8, align: "center", lineBreak: false }); });
    doc.y = by0 + 24;
    h2("Sold out by product type");
    if (!A.types.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("Nothing was sold out in this week.", L, doc.y);
    A.types.forEach(ty => row(ty.name, ty.n + " pcs  -  " + delta(ty.n, ty.prevN), ty.pctAll, BRAND2));
    doc.moveDown(0.6);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("Percentages: models and materials of sold pieces = share of the pieces sold in that type; material cut = share of what was cut in the same group and unit (different units are never added together; reverted cuts are not counted).", L, doc.y, { width: W });

    // ── a section for every product type ──
    for (const ty of A.types) {
      doc.addPage();
      h1(ty.name + " - sold out", ty.n + " piece" + (ty.n === 1 ? "" : "s") + " = " + ty.pctAll + "% of everything sold out this week  -  " + delta(ty.n, ty.prevN));
      h2("Models sold (share of " + ty.name + ")");
      ty.models.forEach(mrow);
      doc.moveDown(0.4);
      h2("Material of the sold " + ty.name + " (share of pieces)");
      ty.materials.forEach(m => row(m.name, m.n + " pc" + (m.n === 1 ? "" : "s"), m.pct, GOLD));
    }

    // ── material cut ──
    doc.addPage();
    h1("Material cut", "Share of this week's cuts, inside the same group and unit");
    if (!A.cutGroups.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No material was cut in this week.", L, doc.y);
    for (const g of A.cutGroups) {
      need(70); h2(g.group + "  -  unit: " + g.unit + "  -  total cut " + fq(g.total));
      g.items.forEach(m => row(m.name, fq(m.cut) + " " + g.unit + " in " + m.cuts + " cut" + (m.cuts === 1 ? "" : "s") + (m.balance != null ? "  -  balance now " + fq(m.balance) : ""), m.pct, BRAND2));
      doc.moveDown(0.4);
    }

    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) { doc.switchToPage(range.start + i); doc.page.margins.bottom = 0; doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("AMBAR Furniture - weekly analysis " + fD(A.week.start) + " to " + fD(A.week.end) + "  -  page " + (i + 1) + " of " + range.count, L, doc.page.height - 32, { width: W, align: "center", lineBreak: false }); }
    doc.end();
  });
}
module.exports = { buildWeeklyReport };
