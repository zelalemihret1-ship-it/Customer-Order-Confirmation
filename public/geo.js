// v365: "📍 Exact location" block for the Send-to-driver sheets (Driver + Delivery pages).
// GEO.html(id, init, loc)  → the HTML (put it under the Drop-off destination field)
// GEO.wire(id, init)        → makes it work; returns { get() } where get() → { lat, lng } | {} (empty) | { err }
// The driver gets the coordinates as a link in the post AND as a real Telegram location pin.
(function () {
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const ok = (la, lo) => isFinite(la) && isFinite(lo) && Math.abs(la) <= 90 && Math.abs(lo) <= 180 && !(la === 0 && lo === 0);
  const r6 = n => Math.round(n * 1e6) / 1e6;
  const N = "(-?\\d{1,3}(?:\\.\\d+)?)";
  const PATS = [new RegExp("^" + N + "\\s*[,;\\s]\\s*" + N + "$"), new RegExp("[?&/](?:q|query|ll|center|destination|daddr|saddr)=\\+?" + N + "\\s*[, ]\\s*" + N), new RegExp("!3d" + N + "!4d" + N), new RegExp("@" + N + "," + N), new RegExp("^geo:" + N + "," + N, "i")];
  function parse(text) {
    let t = String(text || "").trim(); if (!t) return null;
    try { t = decodeURIComponent(t); } catch (e) {}
    for (const re of PATS) { const m = t.match(re); if (m) { const la = parseFloat(m[1]), lo = parseFloat(m[2]); if (ok(la, lo)) return { lat: r6(la), lng: r6(lo) }; } }
    return null;
  }
  const url = g => "https://www.google.com/maps?q=" + g.lat + "," + g.lng;
  function html(id, init, loc) {
    const g = init && ok(+init.lat, +init.lng) && init.lat != null ? { lat: +init.lat, lng: +init.lng } : null;
    const find = loc ? "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(loc) : "https://www.google.com/maps";
    return '<div id="' + id + 'Box" style="margin-top:8px;border:1px solid #d6e4dd;background:#f4faf7;border-radius:12px;padding:10px">' +
      '<label style="margin-top:0">📍 Exact location <small style="font-weight:400;color:#6b7a73">(sent to the driver as a real map pin)</small></label>' +
      '<input type="text" id="' + id + 'In" inputmode="url" autocomplete="off" placeholder="Paste a Google Maps link or  9.0192, 38.7525" value="' + esc(g ? g.lat + ", " + g.lng : "") + '">' +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px">' +
      '<button type="button" class="btn sec" id="' + id + 'Me" style="flex:1;min-width:150px;padding:8px 10px;font-size:13px">📍 Use my current location</button>' +
      '<a class="btn sec" id="' + id + 'Find" href="' + esc(find) + '" target="_blank" rel="noopener" style="flex:1;min-width:150px;padding:8px 10px;font-size:13px;text-align:center;text-decoration:none">🗺 Find on Google Maps</a>' +
      '<button type="button" class="btn sec" id="' + id + 'Clr" style="padding:8px 10px;font-size:13px">✕ Clear</button></div>' +
      '<div id="' + id + 'St" style="font-size:12.5px;margin-top:6px;color:#6b7a73"></div></div>';
  }
  function wire(id, init) {
    const $ = s => document.getElementById(id + s), inp = $("In"), st = $("St");
    let cur = init && ok(+init.lat, +init.lng) && init.lat != null ? { lat: +init.lat, lng: +init.lng } : null, pend = false, bad = "";
    const show = (msg, cls) => { st.style.color = cls === "bad" ? "#a32d2d" : cls === "ok" ? "#1f7a4d" : "#6b7a73"; st.innerHTML = msg; };
    const showOk = () => show("✅ <b>" + cur.lat + ", " + cur.lng + "</b> · <a href=\"" + url(cur) + "\" target=\"_blank\" rel=\"noopener\">Open map</a> — goes to the driver with the product", "ok");
    const apply = (g, text) => { cur = g; bad = ""; pend = false; if (text !== false) inp.value = g.lat + ", " + g.lng; showOk(); };
    async function check() {
      const t = inp.value.trim(); bad = "";
      if (!t) { cur = null; pend = false; show("No exact location — the driver gets only the address text.", ""); return; }
      const g = parse(t); if (g) { apply(g, false); return; }
      pend = true; cur = null; show("Checking the link…", "");
      try {
        const r = await fetch("/api/driver/geo", { method: "POST", headers: Object.assign({ "Content-Type": "application/json" }, (window.authHeaders ? window.authHeaders() : {})), body: JSON.stringify({ text: t }) });
        const d = await r.json(); if (inp.value.trim() !== t) return;
        if (d && d.ok) apply({ lat: d.lat, lng: d.lng }); else { pend = false; bad = (d && d.error) || "Could not read this location."; show("⚠ " + esc(bad), "bad"); }
      } catch (e) { pend = false; bad = "Could not check the link. Check your connection, or type  latitude, longitude."; show("⚠ " + esc(bad), "bad"); }
    }
    let tm = null; inp.addEventListener("input", () => { clearTimeout(tm); cur = null; pend = true; bad = ""; tm = setTimeout(check, 700); });
    inp.addEventListener("paste", () => { clearTimeout(tm); setTimeout(check, 50); });
    inp.addEventListener("blur", () => { clearTimeout(tm); if (pend) check(); });
    $("Clr").onclick = () => { inp.value = ""; cur = null; pend = false; bad = ""; show("No exact location — the driver gets only the address text.", ""); };
    $("Me").onclick = () => {
      const got = (la, lo) => { if (ok(la, lo)) apply({ lat: r6(la), lng: r6(lo) }); else show("⚠ Could not read your location.", "bad"); };
      show("Getting your location…", "");
      const tgLM = window.Telegram && Telegram.WebApp && Telegram.WebApp.LocationManager;
      const viaTg = () => { try { tgLM.init(() => { if (!tgLM.isLocationAvailable) return show("⚠ Location is not available. Paste a Google Maps link instead.", "bad"); tgLM.getLocation(l => l ? got(l.latitude, l.longitude) : show("⚠ Location access was not allowed. Paste a Google Maps link instead.", "bad")); }); } catch (e) { show("⚠ Location is not available. Paste a Google Maps link instead.", "bad"); } };
      if (navigator.geolocation) navigator.geolocation.getCurrentPosition(p => got(p.coords.latitude, p.coords.longitude), () => { if (tgLM) viaTg(); else show("⚠ Location access was not allowed. Paste a Google Maps link instead.", "bad"); }, { enableHighAccuracy: true, timeout: 12000 });
      else if (tgLM) viaTg(); else show("⚠ This device cannot give its location. Paste a Google Maps link instead.", "bad");
    };
    if (cur) showOk(); else show("No exact location — the driver gets only the address text.", "");
    return {
      get() {
        const t = inp.value.trim(); if (!t) return {};
        if (cur) return { lat: cur.lat, lng: cur.lng };
        const g = parse(t); if (g) return { lat: g.lat, lng: g.lng };
        if (pend) return { err: "Wait — the exact location is still being checked." };
        return { err: bad || "The exact location is not valid. Paste a Google Maps link or \"latitude, longitude\", or press Clear." };
      }
    };
  }
  window.GEO = { html, wire, parse };
})();
