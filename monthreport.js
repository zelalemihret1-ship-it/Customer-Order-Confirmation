// v355 — MONTH END PDF: sold-out models by % (a section for every product type, e.g. Shoe Shelf) and material use by % (every material in its own block).
// Built from the month's data JUST BEFORE Month end clears it. Pure function: buildMonthReport(data) → Promise<Buffer>. Uses pdfkit (built-in Helvetica).
const PDFDocument = require("pdfkit");
const DA = require("./deliveryanalysis");

const INK = "#14231e", MUTED = "#6b7680", BRAND = "#0f3d30", BRAND2 = "#17604b", LINE = "#e0e5ea", GOLD = "#e0b22e", TRACK = "#eef0f3";
// Helvetica only knows Latin letters: anything else (e.g. Amharic) is shown as "?" instead of garbage
const t = v => String(v == null ? "" : v).replace(/[^ -ɏ]/g, "?").replace(/\s+/g, " ").trim();
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const r1 = n => Math.round(n * 10) / 10;
const fmtQ = n => { n = Math.round(num(n) * 100) / 100; return Number.isInteger(n) ? String(n) : String(n); };
const pct = (a, b) => (b > 0 ? r1((a / b) * 100) : 0);
const tally = (items, keyFn) => { const m = new Map(); for (const x of items) { const k = keyFn(x) || "(not written)"; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([name, n]) => ({ name, n })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)); };

function analyse({ products = [], materials = [], log = [] }) {
  const sold = products.filter(p => p.status === "sold");
  const types = tally(sold, p => t(p.ptype) || "Other").map(ty => {
    const list = sold.filter(p => (t(p.ptype) || "Other") === ty.name);
    return { name: ty.name, n: ty.n, pctAll: pct(ty.n, sold.length), models: tally(list, p => t(p.model) || "(no model)").map(x => ({ ...x, pct: pct(x.n, list.length) })), materials: tally(list, p => t(p.material)).map(x => ({ ...x, pct: pct(x.n, list.length) })) };
  });
  // material use = cuts minus reverted cuts; opening balance / corrections are not "use"
  const byMat = new Map(materials.map(m => [m.name, { name: t(m.name), unit: t(m.unit) || "unit", group: t(m.group) || "MATERIAL", type: t(m.type), qty: num(m.qty), min: num(m.min), cut: 0, added: 0, cuts: 0 }]));
  for (const l of log) {
    const m = byMat.get(l.material) || (byMat.set(l.material, { name: t(l.material), unit: t(l.unit) || "unit", group: t(l.group) || "MATERIAL", type: t(l.mtype), qty: 0, min: 0, cut: 0, added: 0, cuts: 0 }), byMat.get(l.material));
    const q = Math.abs(num(l.qty));
    if (l.type === "cut") { m.cut += q; m.cuts++; }
    else if (l.type === "add") { if (/revert/i.test(String(l.note || ""))) { m.cut -= q; m.cuts = Math.max(0, m.cuts - 1); } else m.added += q; }
  }
  const mats = [...byMat.values()].filter(m => m.name).map(m => ({ ...m, cut: Math.max(0, m.cut) }));
  const groups = new Map();
  for (const m of mats) { const k = m.group + "||" + m.unit; if (!groups.has(k)) groups.set(k, { group: m.group, unit: m.unit, items: [] }); groups.get(k).items.push(m); }
  const matGroups = [...groups.values()].map(g => { const total = g.items.reduce((s, m) => s + m.cut, 0); return { ...g, total, items: g.items.map(m => ({ ...m, pct: pct(m.cut, total) })).sort((a, b) => b.cut - a.cut || a.name.localeCompare(b.name)) }; }).sort((a, b) => a.group.localeCompare(b.group) || a.unit.localeCompare(b.unit));
  const dates = [...sold.map(p => String((p.sold && p.sold.at) || "").slice(0, 10)), ...log.map(l => String(l.d || ""))].filter(d => /^\d{4}\/\d{2}\/\d{2}$/.test(d)).sort();
  return { soldTotal: sold.length, types, matGroups, from: dates[0] || "", to: dates[dates.length - 1] || "", cutsTotal: mats.reduce((s, m) => s + m.cuts, 0), matsUsed: mats.filter(m => m.cut > 0).length };
}

function buildMonthReport(data) {
  const A = analyse(data), now = data.now || {}, by = t(data.by) || "Admin";
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 48, bottom: 48, left: 44, right: 44 }, bufferPages: true, info: { Title: "AMBAR Furniture - Month end report", Author: "AMBAR Furniture" } });
    const chunks = []; doc.on("data", c => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const L = doc.page.margins.left, W = doc.page.width - L - doc.page.margins.right, BOT = doc.page.height - doc.page.margins.bottom;
    const need = h => { if (doc.y + h > BOT) doc.addPage(); };
    const h1 = (txt, sub) => { need(60); doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(18).text(t(txt), L, doc.y); if (sub) doc.moveDown(0.15).fillColor(MUTED).font("Helvetica").fontSize(10).text(t(sub)); doc.moveDown(0.5); doc.moveTo(L, doc.y).lineTo(L + W, doc.y).lineWidth(2).strokeColor(GOLD).stroke(); doc.moveDown(0.7); };
    const h2 = txt => { need(40); doc.fillColor(BRAND2).font("Helvetica-Bold").fontSize(11.5).text(t(txt).toUpperCase(), L, doc.y); doc.moveDown(0.4); };
    // one row: label · value · % · bar
    const row = (label, value, p, o = {}) => {
      need(20); const y = doc.y, lw = o.lw || 190, bx = L + lw + 78, bw = W - lw - 78 - 52;
      doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(10).fillColor(INK).text(t(label), L, y, { width: lw - 6, height: 13, ellipsis: true, lineBreak: false });
      doc.fillColor(MUTED).text(t(value), L + lw, y, { width: 72, align: "right", lineBreak: false });
      doc.roundedRect(bx, y + 2, bw, 8, 4).fillColor(TRACK).fill();
      if (p > 0) doc.roundedRect(bx, y + 2, Math.max(3, bw * Math.min(100, p) / 100), 8, 4).fillColor(o.color || BRAND2).fill();
      doc.fillColor(INK).font("Helvetica-Bold").text(r1(p) + "%", L + W - 48, y, { width: 48, align: "right", lineBreak: false });
      doc.y = y + 18;
    };
    const kpi = (x, y, label, val) => { const w = (W - 24) / 4; doc.roundedRect(x, y, w, 52, 8).fillColor("#f4f7f5").fill(); doc.fillColor(BRAND).font("Helvetica-Bold").fontSize(20).text(String(val), x + 10, y + 8, { width: w - 16, lineBreak: false }); doc.fillColor(MUTED).font("Helvetica").fontSize(9).text(label, x + 10, y + 33, { width: w - 16, lineBreak: false }); };

    // ── page 1: summary ──
    doc.rect(0, 0, doc.page.width, 92).fillColor(BRAND).fill();
    doc.fillColor("#fff").font("Helvetica-Bold").fontSize(22).text("AMBAR FURNITURE", L, 26);
    doc.font("Helvetica").fontSize(12).fillColor("#d7e8e0").text("Month end report  -  sold models and material use", L, 54);
    doc.y = 112;
    doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("Period (Ethiopian dates): " + (A.from ? A.from + "  to  " + A.to : "no dated records") + "     Made: " + t((now.d || "") + " " + (now.t || "")) + "     By: " + by, L, doc.y, { width: W });
    doc.moveDown(1);
    const ky = doc.y, kw = (W - 24) / 4 + 8; kpi(L, ky, "Pieces sold out", A.soldTotal); kpi(L + kw, ky, "Product types sold", A.types.length); kpi(L + 2 * kw, ky, "Materials used", A.matsUsed); kpi(L + 3 * kw, ky, "Material cuts", A.cutsTotal);
    doc.y = ky + 70;
    h2("Sold out by product type");
    if (!A.types.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No product was sold out in this month.", L, doc.y);
    A.types.forEach(ty => row(ty.name, ty.n + " pcs", ty.pctAll, { bold: true }));
    doc.moveDown(0.8);
    h2("Material use (cuts) - biggest share of each group");
    if (!A.matGroups.length || !A.cutsTotal) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No material was cut in this month.", L, doc.y);
    A.matGroups.filter(g => g.total > 0).forEach(g => { const m = g.items[0]; row(g.group + " / " + g.unit + ": " + m.name, fmtQ(m.cut) + " " + g.unit, m.pct, { lw: 230 }); });
    doc.moveDown(0.6);
    doc.fillColor(MUTED).font("Helvetica").fontSize(8.5).text("Percentages: sold models = share of the pieces sold in that product type; materials = share of what was cut in the same group and unit (different units are never added together).", L, doc.y, { width: W });

    // ── one section per product type ──
    for (const ty of A.types) {
      doc.addPage();
      h1(ty.name + " - sold out", ty.n + " piece" + (ty.n === 1 ? "" : "s") + " = " + ty.pctAll + "% of everything sold out this month");
      h2("Models sold (share of " + ty.name + ")");
      ty.models.forEach(m => row(m.name, m.n + " pcs", m.pct));
      doc.moveDown(0.8);
      h2("Material of the sold " + ty.name + " (share of pieces)");
      ty.materials.forEach(m => row(m.name, m.n + " pcs", m.pct, { color: GOLD }));
    }

    // ── material use: a section for every group, every material in its own block ──
    const real = A.matGroups.filter(g => g.items.length);
    if (real.length) {
      doc.addPage();
      h1("Material use", "Share of the cuts of this month, inside the same group and unit");
      for (const g of real) {
        need(80); h2(g.group + "  -  unit: " + g.unit + "  -  total cut " + fmtQ(g.total));
        for (const m of g.items) {
          need(78);
          const y = doc.y; doc.roundedRect(L, y, W, 68, 9).lineWidth(0.8).strokeColor(LINE).stroke();
          doc.fillColor(INK).font("Helvetica-Bold").fontSize(11.5).text(m.name + (m.type ? "  (" + m.type + ")" : ""), L + 12, y + 8, { width: W - 24, lineBreak: false, ellipsis: true });
          const bw = W - 24 - 60; doc.roundedRect(L + 12, y + 28, bw, 9, 4.5).fillColor(TRACK).fill(); if (m.pct > 0) doc.roundedRect(L + 12, y + 28, Math.max(3, bw * m.pct / 100), 9, 4.5).fillColor(BRAND2).fill();
          doc.fillColor(INK).font("Helvetica-Bold").fontSize(11).text(m.pct + "%", L + W - 62, y + 26, { width: 50, align: "right", lineBreak: false });
          doc.fillColor(MUTED).font("Helvetica").fontSize(9.5).text("Used (cut): " + fmtQ(m.cut) + " " + g.unit + " in " + m.cuts + " cut" + (m.cuts === 1 ? "" : "s") + "     Added: " + fmtQ(m.added) + "     Balance now: " + fmtQ(m.qty) + (m.min && m.qty <= m.min ? "   LOW (alert at " + fmtQ(m.min) + ")" : ""), L + 12, y + 46, { width: W - 24, lineBreak: false, ellipsis: true });
          doc.y = y + 76;
        }
        doc.moveDown(0.4);
      }
    }

    // ── v366: delivery analysis (deliveries of the month: by type, by driver, time on the road) ──
    { const now0 = now.d || "", monthStart = now0 ? now0.slice(0, 7) + "/01" : "", from0 = A.from && monthStart && A.from < monthStart ? A.from : (monthStart || A.from), D = DA.analyseDelivery(DA.inRange(data.deliveries || [], from0 || "9999", now0 || A.to || "0000"));
      doc.addPage(); h1("Delivery analysis", "Deliveries marked delivered from " + (from0 || "-") + " to " + (now0 || "-") + " (Ethiopian dates)");
      const ky = doc.y, kw = (W - 24) / 4 + 8; kpi(L, ky, "Delivered", D.total); kpi(L + kw, ky, "By Ambar delivery", D.ambar); kpi(L + 2 * kw, ky, "Own / pick up", D.own); kpi(L + 3 * kw, ky, "With a Start time", D.started); doc.y = ky + 70;
      if (!D.total) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No product was delivered in this month.", L, doc.y);
      else {
        h2("Delivered by delivery type"); D.byType.forEach(x => row(x.name, x.n + " pcs", x.pct, { bold: true }));
        doc.moveDown(0.6); h2("Delivered by driver"); if (!D.byDriver.length) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No driver deliveries.", L, doc.y); D.byDriver.forEach(x => row(x.name, x.n + " pcs", x.pct, { color: GOLD }));
        doc.moveDown(0.8); h2("Time (Start to Delivered)");
        if (!D.started) doc.fillColor(MUTED).font("Helvetica").fontSize(10).text("No delivery has a Start time yet - the driver presses Start when he leaves.", L, doc.y);
        else { doc.fillColor(INK).font("Helvetica").fontSize(10.5).text("Average time on the road: " + DA.fmtMin(D.avgRoad) + "   -   fastest " + DA.fmtMin(D.fastest) + "   -   slowest " + DA.fmtMin(D.slowest), L, doc.y, { width: W }); doc.moveDown(0.3);
          doc.text("Average wait before the driver left (sent to Start): " + DA.fmtMin(D.avgWait) + "   -   sent to delivered: " + DA.fmtMin(D.avgTotal), L, doc.y, { width: W }); }
      } }

    // footer on every page
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) { doc.switchToPage(range.start + i); doc.page.margins.bottom = 0; doc.fillColor(MUTED).font("Helvetica").fontSize(8).text("AMBAR Furniture - month end report  -  page " + (i + 1) + " of " + range.count, L, doc.page.height - 32, { width: W, align: "center", lineBreak: false }); }
    doc.end();
  });
}
module.exports = { buildMonthReport, analyse };
