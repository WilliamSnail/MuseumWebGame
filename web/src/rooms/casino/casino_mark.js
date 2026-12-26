// ================================================================
//  Hamachi Casino 的標誌（12-23，翊文：「可以做壹個 Hamachi Casino 的標誌放上去嗎」）：中間籌碼圓章，裡面壹條躍起的青甘魚（Hamachi），左右是店名。印在桌布中間，換掉原本壹直放著的賠率（賠率在「怎麼玩」）。
//  只有壹份畫法：平面的桌子（markEl）和立體的桌布（blackjack_table_3d.js）都用 drawMark。自己畫的，不是找來的圖。
// ================================================================
export const MARK = [1024, 232], TALL = [560, 430]; // 圖的大小：橫的（圓章在中間）、直的（圓章在上面，給窄的桌子）
const BODY = "M-74 10 C-50 -26 -4 -36 34 -22 C52 -15 64 -5 72 7 C58 17 40 24 18 25 C-16 27 -48 20 -74 10 Z", TAIL = "M-66 11 C-82 0 -92 -16 -104 -34 C-108 -12 -100 2 -92 11 C-102 22 -108 36 -104 54 C-92 38 -80 22 -66 11 Z", FIN = "M-34 -20 C-22 -42 0 -50 22 -46 C12 -38 10 -32 14 -25 Z M-18 23 C-20 36 -28 44 -40 48 C-40 36 -40 28 -36 20 Z M22 22 C22 32 16 40 6 44 C6 36 4 30 4 24 Z", SPADE = "M0 -15 C7 -5 15 -1 15 7 C15 14 6 16 3 10 L6 18 L-6 18 L-3 10 C-6 16 -15 14 -15 7 C-15 -1 -7 -5 0 -15 Z";
// 壹個字壹個字排開，剛好排滿 room 這麼寬
function spell(g, word, x, y, room) { const all = [...word], w = all.map(c => g.measureText(c).width), gap = (room - w.reduce((a, b) => a + b, 0)) / (all.length - 1); all.forEach((c, i) => { g.fillText(c, x + w[i] / 2, y); x += w[i] + gap; }); }
// small：縮很小的圖示用（魚放大、外圈的格子少、沒有波紋）
export function drawMark(g, font, tall, ink = "#ecca78", small = false) {
  const P = s => new Path2D(s), ring = (r, w) => { g.lineWidth = w; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); };
  g.save(); g.translate(tall ? 280 : 512, tall ? 142 : 116); if (tall) g.scale(1.25, 1.25); g.fillStyle = g.strokeStyle = ink; g.lineCap = "round";
  // 圓章：兩圈、中間八段像籌碼的邊
  ring(110, small ? 7 : 4); if (!small) ring(86, 2.5); g.lineCap = "butt"; g.lineWidth = 15; const n = small ? 4 : 8, half = small ? 0.3 : 0.2; for (let i = 0; i < n; i++) { const a = (i + 0.5) * Math.PI * 2 / n; g.beginPath(); g.arc(0, 0, 98, a - half, a + half); g.stroke(); } g.lineCap = "round";
  g.save(); g.translate(small ? 10 : 4, small ? -12 : -8); g.rotate(-0.36); g.scale(small ? 0.98 : 0.74, small ? 0.98 : 0.74); [BODY, TAIL, FIN].forEach(s => g.fill(P(s)));
  g.globalCompositeOperation = "destination-out"; g.lineWidth = 5; g.stroke(P("M-66 7 C-30 -6 6 -10 40 -7")); g.lineWidth = 4; g.stroke(P("M43 -16 C36 -4 37 8 44 18")); g.beginPath(); g.arc(56, -2, 4.6, 0, 7); g.fill(); g.restore(); // 側面那條線、鰓、眼睛：挖空露出桌布
  g.lineWidth = 4; if (!small) g.stroke(P("M-54 40 Q-41 30 -28 40 M54 40 Q41 30 28 40")); g.save(); g.translate(0, small ? 62 : 50); if (small) g.scale(1.3, 1.3); g.fill(P(SPADE)); g.restore();
  // 店名、上下兩條細線
  g.textBaseline = "middle"; g.textAlign = "center";
  if (tall) { g.scale(0.8, 0.8); [["HAMACHI", 80, 188, 500], ["CASINO", 50, 256, 290]].forEach(([word, px, y, room]) => { g.font = `800 ${px}px Georgia, ${font}`; spell(g, word, -room / 2, y, room); }); g.lineWidth = 4; [-1, 1].forEach(s => { g.beginPath(); g.moveTo(s * 170, 256); g.lineTo(s * 250, 256); g.stroke(); }); g.restore(); return; }
  g.font = `800 63px Georgia, ${font}`;
  [["HAMACHI", -1], ["CASINO", 1]].forEach(([word, s]) => {
    spell(g, word, s < 0 ? -486 : 136, 4, 350);
    [-52, 54].forEach(y => { g.lineWidth = 3; g.beginPath(); g.moveTo(s * 138, y); g.lineTo(s * 470, y); g.stroke(); g.save(); g.translate(s * 482, y); g.rotate(Math.PI / 4); g.fillRect(-5, -5, 10, 10); g.restore(); });
  });
  g.restore();
}
// k：畫大幾倍（放得很大的時候才不會糊）
export function markEl(cls, tall, k = 1) {
  const c = document.createElement("canvas"), g = c.getContext("2d"); c.className = cls; c.setAttribute("aria-hidden", "true"); [c.width, c.height] = (tall ? TALL : MARK).map(n => n * k);
  g.scale(k, k); drawMark(g, "serif", tall); return c;
}
// 整頁在等的畫面（正在入座、翻開轉盤…）：大大的標誌，字在下面（12-23 翊文）。賭場裡只用這壹個。
// 晚壹點點才淡入，很快就好的時候不會閃壹下（casino_wait.css）
export function markWait(text) {
  const tall = matchMedia("(max-width: 760px) and (orientation: portrait)").matches, box = document.createElement("div"), p = document.createElement("p");
  box.className = "cas-wait" + (tall ? " tall" : ""); box.setAttribute("role", "status"); p.textContent = text; box.append(markEl("cas-wait-mark", tall, 2), p);
  return waiting(box);
}
// 放進整個框裡。還在等的時候會重畫好幾次：字壹樣就留著原本的，不要壹直重新淡入
export function waitIn(surface, text) {
  const now = surface.firstElementChild; if (now && now.classList.contains("cas-wait") && now.textContent === text) return; surface.replaceChildren(markWait(text));
}

// ---------- 載好了：牌桌馬上畫好、馬上能按，標誌留在最上面淡掉（12-23 翊文：「大標誌結束的時候可以淡出嗎」） ----------
// 用的人什麼都不用做：放 markWait／waitIn，資料到了照常把畫面換掉就好。
// 標誌掛在木框上，不在會重畫的那塊裡：重畫不會閃，關掉賭場就跟著木框壹起不見。
// 還沒淡入就載好了、出來的是「連不上」這種字、換頁籤、裝置設成減少動態：直接收掉，不演。
const SEEN = 0.25, LEAVE = "[role=tab], .bj-nav button", FAILED = ".nb-surface > .nb-empty, .bj-main > .nb-empty";
let W = null, gone = null; // W：正在等的那壹個；gone()：把正在淡的那個收掉
const nowWait = frame => frame.querySelector(".cas-wait:not(.out)");
function waiting(box) {
  if (W && W.frame && W.frame.isConnected && nowWait(W.frame)) box.style.animationDelay = 200 - (performance.now() - W.since) + "ms"; // 等的時候重畫：接著原本的，不要重新淡入
  else { if (W && W.eye) W.eye.disconnect(); W = { box, since: performance.now() }; requestAnimationFrame(measure); }
  return box;
}
// 拿掉之後就量不到位置了，所以等的時候每壹格記著
function measure() {
  const w = W; if (!w) return;
  if (!w.frame) {
    w.frame = w.box.closest(".nb-frame"); if (!w.frame) { W = null; return; } // 還沒畫出來就載好了
    w.eye = new MutationObserver(() => check(w)); w.eye.observe(w.frame, { childList: true, subtree: true });
    w.frame.addEventListener("click", e => { if (e.target.closest(LEAVE)) { w.left = true; setTimeout(() => { w.left = false; }); } }, true);
  }
  if (!w.frame.isConnected) { w.eye.disconnect(); W = null; return; }
  const a = w.box.getBoundingClientRect(), b = w.frame.getBoundingClientRect();
  if (a.width) w.at = { left: a.left - b.left - w.frame.clientLeft, top: a.top - b.top - w.frame.clientTop, width: a.width, height: a.height, seen: +getComputedStyle(w.box).opacity };
  requestAnimationFrame(measure);
}
function check(w) {
  const now = nowWait(w.frame); if (now) { w.box = now; return; }
  w.eye.disconnect(); if (W === w) W = null;
  if (w.left || !w.at || w.at.seen < SEEN || !w.frame.isConnected || w.frame.querySelector(FAILED) || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  fadeOut(w);
}
function fadeOut({ frame, box, at }) {
  if (gone) gone();
  const eye = new MutationObserver(() => { if (nowWait(frame) || frame.querySelector(FAILED)) end(); }), leave = e => { if (e.target.closest(LEAVE)) end(); };
  const end = () => { eye.disconnect(); frame.removeEventListener("click", leave, true); clearTimeout(late); box.remove(); if (gone === end) gone = null; };
  const late = setTimeout(end, 900); gone = end; // 動畫沒跑完（分頁在背景）也要收掉
  box.removeAttribute("role"); box.setAttribute("aria-hidden", "true"); box.classList.add("out");
  Object.assign(box.style, { animationDelay: "", left: at.left + "px", top: at.top + "px", width: at.width + "px", height: at.height + "px" }); box.style.setProperty("--seen", at.seen);
  box.addEventListener("animationend", end); frame.addEventListener("click", leave, true); frame.append(box); eye.observe(frame, { childList: true, subtree: true });
}
