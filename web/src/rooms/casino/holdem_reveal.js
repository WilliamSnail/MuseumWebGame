// ================================================================
//  德州賭神版：戴眼鏡看牌的顯影特效（翊文 12-26：「像黑科技壹樣把對手底牌攤在眼前」）。
//    revealCards(surface, { kind, from, cards, title, keep, done }) → { stop() }
//      kind   "west" 隱形的：變暗、掃描線、牌背變透明、壹格壹格顯影；"us" 有框的：畫面有雜訊，淡淡閃兩下才清楚
//      from   對手桌上那幾張蓋著的牌（元件），從那裡飛出來、再縮回去；cards 看到的牌，數量跟 from 壹樣
//      title  上面那行字；keep 不能變暗的元件（倒數）；done 演完或被跳過時叫壹次
//  只在用的人自己的網頁叫。別人的畫面、桌上的元件都不動，也沒有聲音，不然會洩底。
//  不等它：倒數照走。演的時候點哪裡都只是跳過，不會按到底下的「蓋牌」「全下」（翊文 12-26）；跳過以後馬上就能按。整段畫在壹張畫布上，演完就拿掉。只能用 import() 載入（牌背跟立體牌桌同壹張圖）。
// ================================================================
import { CAS_RANKS, CAS_SUITS } from "../../../../shared/casino/core.js";
import { stillMotion } from "../../core/ui_dom.js";
import { canvasOf, seeded } from "../../fx/gl_stage.js";
import { backArt } from "./blackjack_table_3d.js";

export const LOOK = {
  west: { ms: 2600, dim: 0.72, ray: "#5ff5e6", deep: "#04292c", ink: "#c9fffa", noise: 0 },
  us: { ms: 1900, dim: 0.34, ray: "#b9d98a", deep: "#1c2414", ink: "#e9f5c8", noise: 1 },
};
const COLS = 12, ROWS = 17, RATIO = 1.4, W = 240, H = W * RATIO; // 壹張牌切成幾格；圖先畫成 240 寬
const clamp = v => Math.max(0, Math.min(1, v)), span = (t, a, b) => clamp((t - a) / (b - a)), ease = t => t * t * (3 - 2 * t), hump = (t, a, b) => Math.sin(Math.PI * span(t, a, b)), mix = (a, b, t) => a + (b - a) * t;

// 牌面兩張圖：真的顏色，和還在顯影時的單色
export function faceArt(card, look) {
  const suit = Math.floor(card / 13), red = suit === 1 || suit === 2, text = [CAS_RANKS[card % 13], CAS_SUITS[suit]];
  const draw = (paper, ink, glow) => canvasOf(W, H, g => {
    g.beginPath(); g.roundRect(0, 0, W, H, 18); g.clip(); g.fillStyle = paper; g.fillRect(0, 0, W, H); g.fillStyle = ink; g.textBaseline = "alphabetic"; if (glow) { g.shadowColor = ink; g.shadowBlur = 14; }
    g.textAlign = "center"; g.font = "700 92px Georgia, serif"; g.fillText(text[0], 54, 88); g.font = "56px Georgia, serif"; g.fillText(text[1], 52, 146); g.font = "170px Georgia, serif"; g.fillText(text[1], 158, 306);
  });
  return { real: draw("#fbf7ea", red ? "#b3261e" : "#1b1b1b"), mono: draw(look.deep, look.ink, true) };
}
const grain = seed => canvasOf(96, 96, g => { const r = seeded(seed), d = g.createImageData(96, 96); for (let i = 0; i < d.data.length; i += 4) { const v = r() * 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 120 * r(); } g.putImageData(d, 0, 0); });

export function revealCards(surface, { kind = "west", from, cards, title = "", keep = null, done = () => {} }) {
  const look = LOOK[kind], n = cards.length; let ended = false, raf = 0;
  if (!n || from.length !== n || stillMotion() || document.hidden) { done(); return { stop() {} }; }
  const box = surface.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), cv = canvasOf(Math.round(box.width * dpr), Math.round(box.height * dpr), () => {}), g = cv.getContext("2d");
  cv.className = "hdv"; cv.setAttribute("aria-hidden", "true"); surface.append(cv);
  const rel = el => { const r = el.getBoundingClientRect(); return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height }; };
  const start = from.map(rel), hole = keep && rel(keep), floor = hole && hole.y > box.height * 0.3 ? hole.y : box.height * 0.7;
  const big = Math.min(190, box.width * 0.3, (floor - 64) / RATIO * 0.86), gap = big * 0.14, wide = big * n + gap * (n - 1), top = Math.max(44, (floor - big * RATIO) / 2 + 12);
  const goal = cards.map((_, i) => ({ x: (box.width - wide) / 2 + i * (big + gap), y: top, w: big, h: big * RATIO }));
  const art = cards.map(c => faceArt(c, look)), back = backArt(), dust = look.noise ? [1, 2, 3].map(grain) : null, r = seeded(cards[0] + 7), order = cards.map(() => Array.from({ length: COLS * ROWS }, (_, k) => 0.62 * Math.floor(k / COLS) / ROWS + 0.38 * r()));

  // 壹張牌：scan 掃到哪、show 顯影到哪、real 變成真的顏色多少
  function card(i, q, scan, show, real, shake, solid) {
    const { x, y, w, h } = q, at = y + h * scan, a = art[i], cw = w / COLS, ch = h / ROWS; g.save(); g.shadowColor = look.ray; g.shadowBlur = 26 * dpr * Math.max(scan, show); g.fillStyle = look.deep; g.globalAlpha = 0.82 * solid; g.beginPath(); g.roundRect(x, y, w, h, w * 0.075); g.fill(); g.restore();
    g.save(); g.beginPath(); g.roundRect(x, y, w, h, w * 0.075); g.clip();
    // 掃過的地方牌背變透明，只剩壹層淡淡的
    if (scan < 1) { g.save(); g.beginPath(); g.rect(x, at, w, h); g.clip(); g.drawImage(back, x, y, w, h); g.restore(); }
    if (scan > 0) { g.save(); g.beginPath(); g.rect(x, y, w, h * scan); g.clip(); g.globalAlpha = 0.2 * (1 - show); g.drawImage(back, x, y, w, h); g.globalAlpha = 0.35 * (1 - real); g.strokeStyle = look.ray; g.lineWidth = 0.6; g.beginPath(); for (let k = 1; k < COLS; k++) { g.moveTo(x + k * cw, y); g.lineTo(x + k * cw, y + h); } for (let k = 1; k < ROWS; k++) { g.moveTo(x, y + k * ch); g.lineTo(x + w, y + k * ch); } g.stroke(); g.restore(); }
    // 壹格壹格顯影：先是單色的亮塊，再補上牌面
    if (show > 0 && show < 1) for (let k = 0; k < COLS * ROWS; k++) {
      const p = span(show, order[i][k] * 0.8, order[i][k] * 0.8 + 0.2); if (!p) continue; const c = k % COLS, l = Math.floor(k / COLS), X = x + c * cw, Y = y + l * ch;
      g.globalAlpha = p; g.drawImage(a.mono, c * W / COLS, l * H / ROWS, W / COLS, H / ROWS, X, Y, cw + 0.5, ch + 0.5); if (p < 1) { g.globalAlpha = (1 - p) * 0.9; g.fillStyle = look.ray; g.fillRect(X + 1, Y + 1, cw - 2, ch - 2); }
    }
    if (show >= 1) { g.globalAlpha = solid; g.drawImage(a.mono, x + shake, y, w, h); if (real > 0) { g.globalAlpha = real * solid; g.drawImage(a.real, x + shake, y, w, h); } }
    if (show > 0) { g.globalAlpha = 0.16 * (1 - real * 0.7); g.fillStyle = "#000"; for (let l = 0; l < h; l += 3) g.fillRect(x, y + l, w, 1); }
    if (scan > 0 && scan < 1) { const t = g.createLinearGradient(0, at - h * 0.22, 0, at); t.addColorStop(0, look.ray + "00"); t.addColorStop(1, look.ray + "b0"); g.globalAlpha = 1; g.fillStyle = t; g.fillRect(x, at - h * 0.22, w, h * 0.22); }
    g.restore();
    if (scan > 0 && scan < 1) { g.save(); g.shadowColor = look.ray; g.shadowBlur = 12 * dpr; g.fillStyle = "#fff"; g.fillRect(x - w * 0.07, at - 1, w * 1.14, 2); g.restore(); }
  }
  // 四個角的框
  const frame = (q, k) => { const pad = mix(18, 7, k), L = q.w * 0.16; g.globalAlpha = k; g.strokeStyle = look.ray; g.lineWidth = 2; g.beginPath(); [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([a, b]) => { const X = a < 0 ? q.x - pad : q.x + q.w + pad, Y = b < 0 ? q.y - pad : q.y + q.h + pad; g.moveTo(X, Y - b * L); g.lineTo(X, Y); g.lineTo(X - a * L, Y); }); g.stroke(); g.globalAlpha = 1; };

  // 縮回去的時候畫壹圈細邊：跟桌上那張牌的邊（.hdi-lit）接得起來
  const edge = (q, k) => { if (k <= 0) return; g.globalAlpha = k; g.strokeStyle = look.ray; g.lineWidth = 2; g.beginPath(); g.roundRect(q.x - 1, q.y - 1, q.w + 2, q.h + 2, q.w * 0.075 + 1); g.stroke(); g.globalAlpha = 1; };

  function draw(t) {
    const out = ease(span(t, 0.87, 1)), fly = ease(span(t, 0.04, 0.24)) * (1 - out), light = span(t, 0, 0.1) * (1 - out), scan = ease(span(t, 0.24, 0.46)), show = span(t, 0.42, 0.68), real = ease(span(t, 0.68, 0.78));
    const blink = look.noise ? Math.max(hump(t, 0.44, 0.54), hump(t, 0.58, 0.67)) : 0, seq = Math.floor(t * look.ms / 90); // 兩下，慢慢亮慢慢退；雜訊壹秒換十壹次，不會壹直閃眼睛
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, box.width, box.height); g.globalAlpha = light * look.dim; g.fillStyle = kind === "west" ? "#01090c" : "#0b0d06"; g.fillRect(0, 0, box.width, box.height); g.globalAlpha = 1;
    const now = start.map((s, i) => { const e = goal[i]; return { x: mix(s.x, e.x, fly), y: mix(s.y, e.y, fly), w: mix(s.w, e.w, fly), h: mix(s.h, e.h, fly) }; });
    // 從座位投出來的光
    if (fly > 0.05) now.forEach((q, i) => { const s = start[i], up = q.y + q.h / 2 > s.y; const l = g.createLinearGradient(0, s.y, 0, q.y + q.h / 2); l.addColorStop(0, look.ray + "70"); l.addColorStop(1, look.ray + "08"); g.globalAlpha = fly * (look.noise ? 0.3 : 0.6); g.fillStyle = l; g.beginPath(); g.moveTo(s.x, s.y + s.h / 2); g.lineTo(s.x + s.w, s.y + s.h / 2); g.lineTo(q.x + q.w, up ? q.y : q.y + q.h); g.lineTo(q.x, up ? q.y : q.y + q.h); g.fill(); });
    g.globalAlpha = 1;
    now.forEach((q, i) => { card(i, q, scan, show, real * (1 - blink * 0.8), look.noise && t < 0.76 ? Math.sin(seq * 7.3) * q.w * 0.025 : 0, 1 - out * 0.12); frame(q, light); edge(q, out); });
    if (dust && t < 0.86) now.forEach(q => { g.save(); g.beginPath(); g.roundRect(q.x, q.y, q.w, q.h, q.w * 0.075); g.clip(); g.globalAlpha = Math.max(blink * 0.6, mix(0.5, 0.12, span(t, 0.5, 0.78)) * span(t, 0.2, 0.3)); g.drawImage(dust[seq % 3], q.x, q.y, q.w, q.h); g.globalAlpha = 0.16; g.fillStyle = look.ink; g.fillRect(q.x, q.y + (t * 3 % 1) * q.h, q.w, q.h * 0.05); g.restore(); });
    if (title) { g.globalAlpha = fly; g.font = `700 ${box.width < 700 ? 16 : 20}px ${getComputedStyle(surface).fontFamily}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.lineWidth = 4; g.lineJoin = "round"; g.strokeStyle = "#02110f"; g.strokeText(title, box.width / 2, top - 18); g.fillStyle = look.ink; g.fillText(title, box.width / 2, top - 18); g.globalAlpha = 1; }
    if (hole) { g.save(); g.globalCompositeOperation = "destination-out"; g.beginPath(); g.roundRect(hole.x - 4, hole.y - 4, hole.w + 8, hole.h + 8, hole.h / 2 + 4); g.fill(); g.restore(); } // 倒數壹直是亮的
  }
  const end = () => { if (ended) return; ended = true; cancelAnimationFrame(raf); document.removeEventListener("visibilitychange", end); cv.remove(); done(); };
  const t0 = Date.now();
  const tick = () => { if (ended) return; const t = (Date.now() - t0) / look.ms; if (t >= 1 || !cv.isConnected) { end(); return; } draw(Math.max(0, t)); raf = requestAnimationFrame(tick); };
  // 等整下按完（click）才收掉。手指壹碰就收的話，手機會把那壹下算給底下的按鈕
  cv.addEventListener("click", e => { e.stopPropagation(); end(); }); document.addEventListener("visibilitychange", end); tick();
  return { stop: end };
}
