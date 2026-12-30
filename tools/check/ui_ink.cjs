// 字看不看得見：被別的東西蓋住、顏色跟底太接近（對比）。用截圖的像素算，底是圖片、半透明也量得到（12-23 翊文：「補」）。
// 為什麼：館長室的「37 靈感」看不見、手機開場的音樂鈕蓋住「新參觀者」，點擊檢查和版面檢查都說沒問題，是看圖才發現的。
// 做法：同一個畫面照三張：平常、把字變透明、再照一次平常。
//   第一張和第二張比：該有字的地方完全沒差別 ＝ 字被蓋住。有差別的那些點，拿第二張的顏色當底色，算字的對比（WCAG 的公式）。
//   第一張和第三張比：會動的地方（燈火、水）不準，跳過。
// 不單獨跑，由 ui_reach.cjs 的 look() 叫（npm run ui:reach、玩到一半的兩支都有）。量不到：畫在 canvas 裡的字、svg 裡的字、按不了的鈕（變灰是故意的）。
"use strict";
const zlib = require("zlib");

// 讀 Chrome 截圖的 PNG（8 位元、不交錯）。回 { w, h, n 一點幾個數字, d }
function decodePng(buf) {
  let p = 8, w = 0, h = 0, n = 0; const parts = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p), t = buf.toString("latin1", p + 4, p + 8), d = buf.subarray(p + 8, p + 8 + len);
    if (t === "IHDR") { w = d.readUInt32BE(0); h = d.readUInt32BE(4); n = { 0: 1, 2: 3, 6: 4 }[d[9]]; if (d[8] !== 8 || !n || d[12]) throw new Error("看不懂這種 PNG"); }
    if (t === "IDAT") parts.push(d);
    p += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(parts)), row = w * n, out = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)], s = y * (row + 1) + 1, o = y * row, u = o - row;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? out[o + x - n] : 0, b = y ? out[u + x] : 0; let v = raw[s + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const c = x >= n && y ? out[u + x - n] : 0, q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[o + x] = v;
    }
  }
  return { w, h, n, d: out };
}

const LIN = Array.from({ length: 256 }, (_, i) => { const c = i / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
const lum = (r, g, b) => 0.2126 * LIN[Math.round(r)] + 0.7152 * LIN[Math.round(g)] + 0.0722 * LIN[Math.round(b)];
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
const DIFF = 6; // 顏色差這麼多才算不一樣（0～255）

// 一行字：t = { x, y, w, h（網頁的 px）, fs 字多大, c [r,g,b,透明度] }；k＝截圖一格等於網頁幾分之一
// 回 { seen 看得到幾成（0～1，量不準回 null）, con 對比（沒有字的點回 null）, at 被蓋住的地方 }
function judge(t, A, B, A2, k = 1) {
  const x0 = Math.max(0, Math.round(t.x * k)), x1 = Math.min(A.w, Math.round((t.x + t.w) * k)), y0 = Math.max(0, Math.round(t.y * k)), y1 = Math.min(A.h, Math.round((t.y + t.h) * k));
  if (x1 - x0 < 4 || y1 - y0 < 4) return { seen: null, con: null };
  const cells = Math.max(1, Math.round((x1 - x0) / Math.max(6, t.fs * k))), cw = (x1 - x0) / cells, ink = new Array(cells).fill(0), shaky = new Array(cells).fill(0), cons = [], real = [];
  const far = (P, Q, i) => { for (let j = 0; j < 3; j++) if (Math.abs(P.d[i + (P.n > 2 ? j : 0)] - Q.d[i + (Q.n > 2 ? j : 0)]) >= DIFF) return true; return false; };
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const i = (y * A.w + x) * A.n, c = Math.min(cells - 1, Math.floor((x - x0) / cw));
    if (far(A, A2, i)) { shaky[c]++; continue; }
    if (!far(A, B, i)) continue;
    ink[c]++;
    const g = j => B.d[i + (B.n > 2 ? j : 0)], f = j => A.d[i + (A.n > 2 ? j : 0)], a = t.c[3];
    real.push(ratio(lum(f(0), f(1), f(2)), lum(g(0), g(1), g(2)))); // 圖上真的看到的：筆畫邊緣會糊，只會比實際低
    cons.push(ratio(lum(...[0, 1, 2].map(j => t.c[j] * a + g(j) * (1 - a))), lum(g(0), g(1), g(2))));
  }
  const size = cw * (y1 - y0), ok = ink.map((n, i) => (shaky[i] > size * 0.2 ? null : n >= 3)), sure = ok.filter(v => v !== null);
  cons.sort((a, b) => a - b); real.sort((a, b) => a - b);
  const gone = ok.findIndex(v => v === false);
  return { seen: sure.length < cells * 0.5 ? null : sure.filter(Boolean).length / sure.length, con: cons.length >= 8 ? Math.max(cons[cons.length >> 1], real[Math.floor(real.length * 0.9)]) : null, at: gone < 0 ? null : [t.x + (gone + 0.5) * (t.w / cells), t.y + t.h / 2] };
}
// 兩行字疊在一起：只比字真的佔的高度（行高比字高，上下行的框本來就會碰到）
function clashes(list) {
  const out = [], box = t => { const h = Math.min(t.h, t.fs * 0.9), y = t.y + (t.h - h) / 2; return [t.x, y, t.x + t.w, y + h]; };
  for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
    const a = list[i], b = list[j]; if (a.id.split(".")[0] === b.id.split(".")[0] || (a.bar || 0) !== (b.bar || 0)) continue; // 同一段字；一個在固定的列上、一個不在（內容本來就會捲到列底下）
    const p = box(a), q = box(b), x = Math.min(p[2], q[2]) - Math.max(p[0], q[0]), y = Math.min(p[3], q[3]) - Math.max(p[1], q[1]);
    if (x > 3 && y > 3 && x * y > 0.15 * Math.min((p[2] - p[0]) * (p[3] - p[1]), (q[2] - q[0]) * (q[3] - q[1]))) out.push([a, b]);
  }
  return out;
}
const need = t => (t.fs >= 24 || (t.fs >= 18.66 && t.bold) ? 3 : 4.5); // WCAG：大字 3、一般 4.5

// 一段字切成幾塊：全形空白、不斷行空白的地方沒有墨，不能算進「看得到幾成」。回 [[從, 到]…]
const chunks = s => [...s.matchAll(/[^\s]+(?:[ \t\r\n]+[^\s]+)*/g)].map(m => [m.index, m.index + m[0].length]);

// 在頁面裡跑：現在畫面上看得到的每一行字
const TEXTS = `(() => {
  const chunks = ${chunks};
  const vw = innerWidth, vh = innerHeight, cs = e => getComputedStyle(e), ids = window.__inkIds || (window.__inkIds = new Map([[document, 0]])), out = [];
  const top = [...document.querySelectorAll("[aria-modal=true], dialog[open], .nb-layer, .mini-layer, .crate-veil, .crate-asks, .crate-rl, .nav-drawer, [data-only]")].filter(e => cs(e).display !== "none" && cs(e).visibility !== "hidden" && +cs(e).opacity > .05 && [...e.querySelectorAll("button, a[href], input, select, summary, [role=button]")].some(x => x.getBoundingClientRect().width > 1) && (e.matches("[data-only], .nav-drawer") || e.getBoundingClientRect().width > vw * .5)).pop();
  const w = document.createTreeWalker(top || document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const s = n.nodeValue.replace(/\\s+/g, " ").trim(), e = n.parentElement; if (!s || !e || /^[\\p{P}\\p{S}\\s]+$/u.test(s) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION|TITLE|TEXTAREA)$/.test(e.tagName)) continue;
    if (e.closest("svg, [aria-hidden=true], [inert], :disabled, [aria-disabled=true], .l2-hl, [class*=marquee], [class*=ticker]")) continue;
    if (e.checkVisibility && !e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true })) continue;
    const st = cs(e); if ((st.webkitBackgroundClip || st.backgroundClip) === "text") continue;
    let op = 1, bar = 0, ell = 0, L = 0, R = vw, T = 0, B = vh, pos = "static";
    for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
      const c = cs(p); op *= +c.opacity; if (c.textOverflow === "ellipsis" && p.scrollWidth > p.clientWidth + 1) ell = 1; if (!bar && (c.position === "fixed" || c.position === "sticky")) { if (!ids.has(p)) ids.set(p, ids.size); bar = ids.get(p); }
      const cut = p !== document.body && !(pos === "absolute" && c.position === "static" && c.transform === "none") && pos !== "fixed";
      if (cut && (c.overflowX !== "visible" || c.overflowY !== "visible")) { const q = p.getBoundingClientRect(); if (c.overflowX !== "visible") { L = Math.max(L, q.left); R = Math.min(R, q.right); } if (c.overflowY !== "visible") { T = Math.max(T, q.top); B = Math.min(B, q.bottom); } }
      if (cut || p === e) pos = c.position;
    }
    if (op < .1) continue;
    const col = (st.webkitTextFillColor || st.color).match(/[\\d.]+/g).map(Number); if (/^color\\(/.test(st.color) || (col[3] !== undefined && col[3] < .05)) continue;
    const r = document.createRange(); if (!ids.has(n)) ids.set(n, ids.size);
    chunks(n.nodeValue).flatMap(([a, b]) => { r.setStart(n, a); r.setEnd(n, b); return [...r.getClientRects()]; }).forEach((q, i) => {
      const x = Math.max(q.left, L), y = Math.max(q.top, T), x2 = Math.min(q.right, R), y2 = Math.min(q.bottom, B);
      if (x2 - x < 6 || y2 - y < q.height * .8) return; /* 切掉的不算蓋住，另外有人管 */
      out.push({ id: ids.get(n) + "." + i, bar, ell, s: s.slice(0, 12), el: e.tagName.toLowerCase() + (typeof e.className === "string" && e.className.trim() ? "." + e.className.trim().split(/\\s+/)[0] : ""), x, y, w: x2 - x, h: y2 - y, fs: parseFloat(st.fontSize), bold: +st.fontWeight >= 700, c: [col[0], col[1], col[2], (col[3] === undefined ? 1 : col[3]) * op] });
    });
  }
  return { vw, vh, list: out };
})()`;
const WHO = (id, x, y) => `(() => { const n = [...window.__inkIds].find(([, i]) => i === ${+String(id).split(".")[0]}), e = n && n[0].parentElement, h = document.elementFromPoint(${x}, ${y}); if (!h || !e || h.contains(e) || e.contains(h)) return ""; const c = typeof h.className === "string" ? h.className.trim().split(/\\s+/).slice(0, 2).join(".") : "", t = (h.innerText || h.getAttribute("aria-label") || "").replace(/\\s+/g, " ").trim().slice(0, 10); return h.tagName.toLowerCase() + (c ? "." + c : "") + (t ? "「" + t + "」" : ""); })()`;
// 暫停以前先把一秒內的短動畫播完：剛跳出來的泡泡停在淡入半路，會量成字太淡（12-27 賽馬旅客泡泡 1.5）
const STYLE = clear => `(() => { for (const a of document.getAnimations()) { const t = a.effect && a.effect.getComputedTiming(); if (t && t.iterations !== Infinity && t.duration <= 1000) a.finish(); } let s = document.getElementById("__ink"); if (!s) { s = document.createElement("style"); s.id = "__ink"; document.head.append(s); } s.textContent = "*,*::before,*::after{animation-play-state:paused!important;transition:none!important}" + ${clear ? "'*,*::before,*::after{color:transparent!important;-webkit-text-fill-color:transparent!important}'" : "''"}; return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(1)))); })()`;
// 捲到哪裡：0 最上面、1 最下面。整頁會捲就捲整頁，不然捲最大的那個框。回能捲幾個畫面高
const SCROLL = at => `(() => { const pg = document.scrollingElement, y = e => { const s = getComputedStyle(e).overflowY; return (s === "auto" || s === "scroll") && e.scrollHeight > e.clientHeight + 4; }; const box = pg.scrollHeight > pg.clientHeight + 4 ? pg : [...document.body.querySelectorAll("*")].filter(y).sort((a, b) => b.clientHeight * b.clientWidth - a.clientHeight * a.clientWidth)[0]; if (!box) return 0; const m = box.scrollHeight - box.clientHeight; box.scrollTo({ top: m * ${at}, behavior: "instant" }); return m / box.clientHeight; })()`;

// run：在頁面跑一段程式；send：CDP。deep：整頁都看（不然只看最上面和最下面）
async function ink({ run, send }, { deep = false } = {}) {
  const shot = async () => { const r = await send("Page.captureScreenshot", { format: "png", optimizeForSpeed: true }), d = (r.result || r).data; return decodePng(Buffer.from(d, "base64")); };
  const best = new Map(), pile = new Map();
  const better = (j, o) => (Math.abs(j.seen - o.seen) > 0.05 ? j.seen > o.seen : (j.con || 0) > (o.con || 0)), node = id => +id.split(".")[0], tried = new Set();
  const bad = b => b.j.seen < 0.7 || (b.j.con !== null && b.j.con < 3 && b.j.con < need(b.t));
  const look = async mid => {
    await run(STYLE(false)); const A = await shot(); const T = await run(TEXTS); await run(STYLE(true)); const B = await shot(); await run(STYLE(false)); const A2 = await shot(), k = A.w / T.vw;
    const clear = new Set();
    for (const t of T.list) {
      const j = judge(t, A, B, A2, k), old = best.get(t.id);
      if (mid && j.seen >= 0.7 && t.y > T.vh * 0.3 && t.y + t.h < T.vh * 0.7) tried.add(node(t.id)); // 太淡的一次看一批；被蓋住的要自己捲到中間才算看過
      if (j.seen === null) continue;
      if (j.seen >= 0.5) clear.add(t);
      if (!old || better(j, old.j)) best.set(t.id, { t, j, who: j.seen < 0.7 && j.at ? await run(WHO(t.id, ...j.at)) : "" });
    }
    for (const [a, b] of clashes([...clear])) pile.set(a.id, `${a.el}「${a.s}」 和 ${b.el}「${b.s}」`);
  };
  try {
    const room = await run(SCROLL(0)); await look();
    const n = room > 0.02 ? (deep ? Math.min(6, Math.ceil(room / 0.8)) : 1) : 0;
    for (let i = 1; i <= n; i++) { await run(SCROLL(i / n)); await look(); }
    // 只是剛好捲到固定的列、淡出的邊下面，不算：把它捲到中間再看一次（最多 20 次）
    for (let i = 0; i < 20; i++) { const b = [...best.values()].find(b => bad(b) && !tried.has(node(b.t.id))); if (!b) break; tried.add(node(b.t.id)); const here = await run(`(() => { const n = [...window.__inkIds].find(([, i]) => i === ${node(b.t.id)}), e = n && n[0].isConnected && n[0].parentElement; if (e) e.scrollIntoView({ block: "center", inline: "center", behavior: "instant" }); return !!e; })()`); if (!here) for (const k of [...best.keys()]) if (node(k) === node(b.t.id)) best.delete(k); /* 畫面重畫過（倒數到了）、這段字已經不在：不算，新的那段會自己量到 */ await look(true); }
    // 每秒重寫的字（倒數）：捲到中間那一下剛好換掉，舊的那段會留著「被蓋住」。不在畫面上的那段不算，新的那段自己量過了
    const gone = new Set(await run('[...(window.__inkIds || [])].filter(([n]) => n.nodeType === 3 && !n.isConnected).map(([, i]) => i)')); for (const [k, b] of [...best]) if (bad(b) && gone.has(node(k))) best.delete(k);
    await run(SCROLL(0));
  } finally { await run('(() => { const s = document.getElementById("__ink"); if (s) s.remove(); })()'); }
  const all = [...best.values()].filter(b => !bad(b) || tried.has(node(b.t.id))), left = best.size - all.length, name = b => `${b.t.el}「${b.t.s}」`, uniq = l => [...new Set(l)];
  const hid = all.filter(b => b.j.seen < 0.7 && !(b.j.con !== null && b.j.con < 1.15));
  const line = b => name(b) + (b.who ? " ← " + b.who : b.t.ell ? " ← 前面的字太長，被「…」擠掉" : ""), ids = {}; for (const b of [...all].sort((x, y) => bad(x) - bad(y))) /* 同樣的字有好幾段：照有問題的那段 */ ids[line(b)] = ids[name(b)] = b.t.id; for (const [id, s] of pile) ids[s] = id;
  return {
    ids, // 那一句 → 是哪段字（照圖用）
    hid: uniq(hid.map(line)),
    clash: uniq([...pile.values()]),
    faint: all.filter(b => b.j.con !== null && b.j.con < need(b.t)).map(b => ({ el: name(b), con: Math.round(b.j.con * 10) / 10, need: need(b.t) })),
    left, // 可疑、但來不及捲到中間確認的有幾段（不報，只說幾段）
    texts: all.length,
  };
}
module.exports = { decodePng, judge, clashes, chunks, need, ratio, lum, ink };
