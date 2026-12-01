/* AMBAR — tiny offline QR code generator (v212). No library, no internet needed, prints crisp (SVG).
   Byte mode · error correction M · versions 1–10 (up to 213 bytes). QRMini.svg(text) → SVG string, QRMini.matrix(text) → [[bool]]. */
(function (root) {
  "use strict";
  // version → [EC codewords per block, [[blocks, data codewords per block], …]]   (error correction level M)
  var EC = { 1: [10, [[1, 16]]], 2: [16, [[1, 28]]], 3: [26, [[1, 44]]], 4: [18, [[2, 32]]], 5: [24, [[2, 43]]], 6: [16, [[4, 27]]], 7: [18, [[4, 31]]], 8: [22, [[2, 38], [2, 39]]], 9: [22, [[3, 36], [2, 37]]], 10: [26, [[4, 43], [1, 44]]] };
  var ALIGN = { 1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30], 6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50] };

  function utf8(s) {
    var out = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c >= 0xD800 && c < 0xDC00 && i + 1 < s.length) { c = 0x10000 + ((c - 0xD800) << 10) + (s.charCodeAt(++i) - 0xDC00); }
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xC0 | (c >> 6), 0x80 | (c & 63));
      else if (c < 0x10000) out.push(0xE0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
      else out.push(0xF0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
    }
    return out;
  }
  function gfMul(a, b) { var r = 0; for (var i = 7; i >= 0; i--) { r = (r << 1) ^ ((r >>> 7) * 0x11D); r ^= ((b >>> i) & 1) * a; } return r & 255; }
  function rsDivisor(deg) {
    var r = []; for (var i = 0; i < deg - 1; i++) r.push(0); r.push(1);
    var root = 1;
    for (i = 0; i < deg; i++) { for (var j = 0; j < r.length; j++) { r[j] = gfMul(r[j], root); if (j + 1 < r.length) r[j] ^= r[j + 1]; } root = gfMul(root, 2); }
    return r;
  }
  function rsRemainder(data, div) {
    var r = div.map(function () { return 0; });
    data.forEach(function (b) { var f = b ^ r.shift(); r.push(0); div.forEach(function (c, i) { r[i] ^= gfMul(c, f); }); });
    return r;
  }
  function dataCapacity(v) { var n = 0; EC[v][1].forEach(function (g) { n += g[0] * g[1]; }); return n; }

  function makeCodewords(bytes) {
    var v = 0;
    for (var t = 1; t <= 10; t++) { var cc = t < 10 ? 8 : 16; if (4 + cc + bytes.length * 8 <= dataCapacity(t) * 8) { v = t; break; } }
    if (!v) throw new Error("QR text too long (max 213 bytes).");
    var bits = [];
    var put = function (val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
    var cap = dataCapacity(v) * 8;
    put(0, Math.min(4, cap - bits.length)); while (bits.length % 8) bits.push(0);
    for (var pad = 0xEC; bits.length < cap; pad ^= 0xEC ^ 0x11) put(pad, 8);
    var data = []; for (var i = 0; i < bits.length; i += 8) { var b = 0; for (var k = 0; k < 8; k++) b = (b << 1) | bits[i + k]; data.push(b); }
    // split into blocks, add error correction, interleave
    var ecLen = EC[v][0], div = rsDivisor(ecLen), blocks = [], pos = 0;
    EC[v][1].forEach(function (g) { for (var n = 0; n < g[0]; n++) { var d = data.slice(pos, pos + g[1]); pos += g[1]; blocks.push({ d: d, e: rsRemainder(d, div) }); } });
    var out = [], maxD = Math.max.apply(null, blocks.map(function (b) { return b.d.length; }));
    for (i = 0; i < maxD; i++) blocks.forEach(function (b) { if (i < b.d.length) out.push(b.d[i]); });
    for (i = 0; i < ecLen; i++) blocks.forEach(function (b) { out.push(b.e[i]); });
    return { v: v, cw: out };
  }

  function build(text) {
    var made = makeCodewords(utf8(String(text == null ? "" : text))), v = made.v, size = 17 + 4 * v;
    var mod = [], fn = [];
    for (var y = 0; y < size; y++) { mod.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    var setFn = function (x, y, dark) { if (x < 0 || y < 0 || x >= size || y >= size) return; mod[y][x] = !!dark; fn[y][x] = true; };
    var bit = function (n, i) { return ((n >>> i) & 1) !== 0; };
    // timing
    for (var i = 0; i < size; i++) { setFn(6, i, i % 2 === 0); setFn(i, 6, i % 2 === 0); }
    // finders (+ separators)
    [[3, 3], [size - 4, 3], [3, size - 4]].forEach(function (c) {
      for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) { var d = Math.max(Math.abs(dx), Math.abs(dy)); setFn(c[0] + dx, c[1] + dy, d !== 2 && d !== 4); }
    });
    // alignment
    var al = ALIGN[v], last = al.length - 1;
    al.forEach(function (ax, a) { al.forEach(function (ay, b) {
      if ((a === 0 && b === 0) || (a === 0 && b === last) || (a === last && b === 0)) return;
      for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) setFn(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }); });
    // version info (v >= 7)
    if (v >= 7) {
      var rem = v; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
      var vb = (v << 12) | rem;
      for (i = 0; i < 18; i++) { var a = size - 11 + (i % 3), b = Math.floor(i / 3); setFn(a, b, bit(vb, i)); setFn(b, a, bit(vb, i)); }
    }
    var formatBits = function (mask) {
      var data = (0 << 3) | mask, r = data; // error correction M = 00
      for (var k = 0; k < 10; k++) r = (r << 1) ^ ((r >>> 9) * 0x537);
      return ((data << 10) | r) ^ 0x5412;
    };
    var drawFormat = function (mask) {
      var f = formatBits(mask), k;
      for (k = 0; k <= 5; k++) setFn(8, k, bit(f, k));
      setFn(8, 7, bit(f, 6)); setFn(8, 8, bit(f, 7)); setFn(7, 8, bit(f, 8));
      for (k = 9; k < 15; k++) setFn(14 - k, 8, bit(f, k));
      for (k = 0; k < 8; k++) setFn(size - 1 - k, 8, bit(f, k));
      for (k = 8; k < 15; k++) setFn(8, size - 15 + k, bit(f, k));
      setFn(8, size - 8, true);
    };
    drawFormat(0); // reserve the format area so data never lands on it
    // data
    var n = 0, total = made.cw.length * 8;
    for (var right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (var vert = 0; vert < size; vert++) for (var j = 0; j < 2; j++) {
        var x = right - j, up = ((right + 1) & 2) === 0, yy = up ? size - 1 - vert : vert;
        if (!fn[yy][x] && n < total) { mod[yy][x] = bit(made.cw[n >>> 3], 7 - (n & 7)); n++; }
      }
    }
    var applyMask = function (m) {
      for (var y = 0; y < size; y++) for (var x = 0; x < size; x++) {
        var inv; switch (m) {
          case 0: inv = (x + y) % 2 === 0; break; case 1: inv = y % 2 === 0; break; case 2: inv = x % 3 === 0; break; case 3: inv = (x + y) % 3 === 0; break;
          case 4: inv = (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; break; case 5: inv = (x * y) % 2 + (x * y) % 3 === 0; break;
          case 6: inv = ((x * y) % 2 + (x * y) % 3) % 2 === 0; break; default: inv = ((x + y) % 2 + (x * y) % 3) % 2 === 0;
        }
        if (inv && !fn[y][x]) mod[y][x] = !mod[y][x];
      }
    };
    var penalty = function () {
      var p = 0, y, x, run, k, line;
      var lineScore = function (get) {
        var s = 0, i2, c, r2 = 1, str = "";
        for (i2 = 0; i2 < size; i2++) { c = get(i2); str += c ? "1" : "0"; if (i2 && c === get(i2 - 1)) { r2++; if (r2 === 5) s += 3; else if (r2 > 5) s++; } else r2 = 1; }
        var f = 0, idx; ["10111010000", "00001011101"].forEach(function (pat) { idx = -1; while ((idx = str.indexOf(pat, idx + 1)) !== -1) f++; });
        return s + f * 40;
      };
      for (y = 0; y < size; y++) p += lineScore(function (i2) { return mod[y][i2]; });
      for (x = 0; x < size; x++) p += lineScore(function (i2) { return mod[i2][x]; });
      for (y = 0; y < size - 1; y++) for (x = 0; x < size - 1; x++) { var c = mod[y][x]; if (c === mod[y][x + 1] && c === mod[y + 1][x] && c === mod[y + 1][x + 1]) p += 3; }
      var dark = 0; mod.forEach(function (r) { r.forEach(function (c) { if (c) dark++; }); });
      p += (Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1) * 10;
      return p;
    };
    var best = 0, bestP = Infinity;
    for (var m = 0; m < 8; m++) { applyMask(m); drawFormat(m); var pp = penalty(); if (pp < bestP) { bestP = pp; best = m; } applyMask(m); }
    applyMask(best); drawFormat(best);
    return mod;
  }

  function svg(text, o) {
    o = o || {};
    var m = build(text), n = m.length, q = o.quiet == null ? 4 : o.quiet, d = "";
    for (var y = 0; y < n; y++) { var x = 0; while (x < n) { if (m[y][x]) { var s = x; while (x < n && m[y][x]) x++; d += "M" + (s + q) + " " + (y + q) + "h" + (x - s) + "v1h-" + (x - s) + "z"; } else x++; } }
    var t = n + q * 2, fg = o.fg || "#000", bg = o.bg === undefined ? "#fff" : o.bg;
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + t + " " + t + '" shape-rendering="crispEdges"' + (o.size ? ' width="' + o.size + '" height="' + o.size + '"' : "") + ' role="img" aria-label="QR code">' +
      (bg ? '<rect width="' + t + '" height="' + t + '" fill="' + bg + '"/>' : "") + '<path d="' + d + '" fill="' + fg + '"/></svg>';
  }
  var api = { matrix: build, svg: svg };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.QRMini = api;
})(typeof window !== "undefined" ? window : this);
