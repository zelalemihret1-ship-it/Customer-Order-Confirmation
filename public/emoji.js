// v197 — animated emojis on every page.
// Every emoji in the page text is wrapped in <span class="emo e-…"> and moves (wave, bounce, wiggle, pulse, ring, drive, twinkle…).
// Works for text added later too (MutationObserver). Text content stays the same, so nothing else in the app is affected.
// People who use "reduce motion" see still emojis.
(function () {
  if (window.__emoAnim) return; window.__emoAnim = true;
  const css = `
.emo{display:inline-block;margin:0 .06em;transform-origin:50% 70%;will-change:transform;animation-duration:2.6s;animation-iteration-count:infinite;animation-timing-function:ease-in-out}
@keyframes eBounce{0%,100%{transform:translateY(0) scale(1)}40%{transform:translateY(-.28em) scale(1.12)}60%{transform:translateY(0) scale(.94,1.06)}}
@keyframes eWiggle{0%,100%{transform:rotate(0)}20%{transform:rotate(-14deg)}40%{transform:rotate(12deg)}60%{transform:rotate(-8deg)}80%{transform:rotate(5deg)}}
@keyframes ePulse{0%,100%{transform:scale(1);opacity:1}50%{transform:scale(1.22);opacity:.78}}
@keyframes eFloat{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-.18em) rotate(4deg)}}
@keyframes eWave{0%,60%,100%{transform:rotate(0)}10%{transform:rotate(16deg)}20%{transform:rotate(-10deg)}30%{transform:rotate(18deg)}40%{transform:rotate(-6deg)}50%{transform:rotate(12deg)}}
@keyframes eTwinkle{0%,100%{transform:scale(1) rotate(0);filter:brightness(1)}50%{transform:scale(1.25) rotate(18deg);filter:brightness(1.3)}}
@keyframes eRing{0%,50%,100%{transform:rotate(0)}5%{transform:rotate(18deg)}10%{transform:rotate(-16deg)}15%{transform:rotate(12deg)}20%{transform:rotate(-10deg)}25%{transform:rotate(6deg)}30%{transform:rotate(0)}}
@keyframes eDrive{0%,100%{transform:translateX(-.14em)}50%{transform:translateX(.18em)}}
@keyframes eSpin{to{transform:rotate(360deg)}}
@keyframes eBeat{0%,100%{transform:scale(1)}14%{transform:scale(1.28)}28%{transform:scale(1)}42%{transform:scale(1.2)}70%{transform:scale(1)}}
@keyframes eBlink{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.82)}}
@keyframes eTilt{0%,100%{transform:rotate(-10deg) translateY(0)}50%{transform:rotate(10deg) translateY(-.12em)}}
.e-bounce{animation-name:eBounce}.e-wiggle{animation-name:eWiggle}.e-pulse{animation-name:ePulse}.e-float{animation-name:eFloat;animation-duration:3.2s}
.e-wave{animation-name:eWave;animation-duration:2.4s;transform-origin:70% 80%}.e-twinkle{animation-name:eTwinkle;animation-duration:2.2s}
.e-ring{animation-name:eRing;animation-duration:3s;transform-origin:50% 10%}.e-drive{animation-name:eDrive;animation-duration:1.6s}
.e-spin{animation-name:eSpin;animation-duration:2.4s;animation-timing-function:linear}.e-beat{animation-name:eBeat;animation-duration:1.5s}
.e-blink{animation-name:eBlink;animation-duration:1.6s}.e-tilt{animation-name:eTilt;animation-duration:2.8s}
@media (prefers-reduced-motion:reduce){.emo{animation:none!important}}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  const RE = /(?:\p{Extended_Pictographic}|[\u{1F1E6}-\u{1F1FF}]{2})(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*|[0-9#*]️?⃣/gu;
  const SKIP = new Set(["SCRIPT", "STYLE", "TEXTAREA", "OPTION", "SELECT", "INPUT", "TITLE", "NOSCRIPT", "CODE", "PRE"]);
  const SPECIAL = [
    [/👋|🤚|🖐/u, "wave"], [/⭐|🌟|✨|💫|★/u, "twinkle"], [/🔔|📣|📢|⏰/u, "ring"], [/🚚|🚛|🚗|🛵|🏍|✈|🚀|➡/u, "drive"],
    [/⏳|⌛|🔄|♻|⚙|🔁|🔃/u, "spin"], [/❤|💚|💛|💙|💜|🧡|💰/u, "beat"], [/🟢|🔴|🟡|🟠|⚪|🔵|🟣|⚠|🔒/u, "blink"],
    [/🛠|🔧|🔨|✏|📝|🖊|✍|🎨/u, "tilt"], [/✅|✔|☑|📅|🕒|📞|📍|🗺|🧾|📩|📨/u, "pulse"]
  ];
  const POOL = ["bounce", "wiggle", "float", "pulse", "tilt"];
  const hash = s => { let h = 0; for (const c of s) h = (h * 31 + c.codePointAt(0)) >>> 0; return h; };
  const kindOf = e => { for (const [re, k] of SPECIAL) if (re.test(e)) return k; return POOL[hash(e) % POOL.length]; };
  const PLAIN = new Set(["©", "®", "™", "‼", "⁉", "ℹ", "↔", "↕", "↩", "↪", "▪", "▫", "◾", "◽", "☑"]); // text-like signs stay still

  function wrap(node) {
    const t = node.nodeValue;
    if (!t || t.length > 4000) return;
    RE.lastIndex = 0; if (!RE.test(t)) return; RE.lastIndex = 0;
    const p = node.parentElement; if (!p || SKIP.has(p.tagName) || p.closest(".emo,svg,[contenteditable='true'],[data-noemo]")) return;
    const frag = document.createDocumentFragment(); let last = 0, m, any = false;
    while ((m = RE.exec(t))) {
      const e = m[0], cp = e.codePointAt(0);
      if (cp < 0x2190 && !/[\u{1F000}-\u{1FFFF}]/u.test(e) || PLAIN.has(e.replace(/️/g, "")) || /^[0-9#*]/.test(e)) continue;
      if (m.index > last) frag.appendChild(document.createTextNode(t.slice(last, m.index)));
      const s = document.createElement("span"); s.className = "emo e-" + kindOf(e); s.textContent = e;
      s.style.animationDelay = "-" + ((hash(e + m.index) % 2000) / 1000).toFixed(2) + "s"; s.setAttribute("aria-hidden", "true");
      frag.appendChild(s); last = m.index + e.length; any = true;
    }
    if (!any) return;
    if (last < t.length) frag.appendChild(document.createTextNode(t.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }
  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) return wrap(root);
    if (root.nodeType !== 1 || SKIP.has(root.tagName) || root.closest && root.closest(".emo,svg")) return;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.parentElement && SKIP.has(n.parentElement.tagName)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const list = []; while (w.nextNode()) list.push(w.currentNode);
    list.forEach(wrap);
  }
  let queue = new Set(), raf = 0;
  const flush = () => { raf = 0; const q = queue; queue = new Set(); q.forEach(n => { if (n.isConnected) scan(n); }); };
  const later = n => { queue.add(n); if (!raf) raf = requestAnimationFrame(flush); };
  const start = () => {
    scan(document.body);
    new MutationObserver(ms => {
      for (const m of ms) {
        if (m.type === "characterData") { if (m.target.parentElement && !m.target.parentElement.closest(".emo")) later(m.target); }
        else m.addedNodes.forEach(n => { if (n.nodeType === 1 && n.classList && n.classList.contains("emo")) return; later(n); });
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
})();
