// v366 — DELIVERY ANALYSIS (used by the Month end PDF and the Weekly / Monthly analysis PDF).
// Records come from driver.js deliveryRecords(): { group: express|economy|own, by, deliveredAt (Ethiopian "2019/04/03 10:20"), deliveredTs, sentTs, startedTs, own }
const TYPE = { express: "By Ambar Express", economy: "By Ambar Economy", own: "Own delivery / pick up" };
const pct = (a, b) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const avg = a => (a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0);
const inRange = (recs, from, to) => (recs || []).filter(r => { const d = String(r.deliveredAt || "").slice(0, 10); return d && d >= from && d <= to; });
const fmtMin = m => { m = Math.round(Number(m) || 0); return m < 60 ? m + " min" : Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0") + " min"; };
function tally(recs, keyFn) { const m = new Map(); for (const r of recs) { const k = keyFn(r) || "(not written)"; m.set(k, (m.get(k) || 0) + 1); } return [...m].map(([name, n]) => ({ name, n, pct: pct(n, recs.length) })).sort((a, b) => b.n - a.n || a.name.localeCompare(b.name)); }
function analyseDelivery(recs) {
  recs = Array.isArray(recs) ? recs : [];
  const road = recs.filter(r => r.startedTs && r.deliveredTs && r.deliveredTs >= r.startedTs).map(r => (r.deliveredTs - r.startedTs) / 60000);          // pressed Start → pressed Delivered
  const wait = recs.filter(r => r.sentTs && r.startedTs && r.startedTs >= r.sentTs).map(r => (r.startedTs - r.sentTs) / 60000);                         // posted to the driver → driver left
  const full = recs.filter(r => !r.own && r.sentTs && r.deliveredTs && r.deliveredTs >= r.sentTs).map(r => (r.deliveredTs - r.sentTs) / 60000);         // posted → delivered
  return { total: recs.length, ambar: recs.filter(r => r.group !== "own").length, own: recs.filter(r => r.group === "own" || r.own).length, started: road.length,
    byType: tally(recs, r => TYPE[r.group] || "Other"), byDriver: tally(recs.filter(r => !r.own), r => r.by),
    avgRoad: avg(road), avgWait: avg(wait), avgTotal: avg(full), fastest: road.length ? Math.round(Math.min(...road)) : 0, slowest: road.length ? Math.round(Math.max(...road)) : 0 };
}
module.exports = { analyseDelivery, inRange, fmtMin };
