// ================================================================
//  書的翻頁（12-24；01-02 可以拉著翻）：舊的那頁連字壹起捲起來翻走，新的字就在底下。往回翻就是反過來蓋上。
//    pageReady(書)  翻開書的時候叫，先載立體的部分；turnPage(書, 往哪邊, 換字)  翻壹頁（按鈕、鍵盤）
//    pageDrag(書, { can(往哪邊), show(往哪邊) → { keep, drop }, flip(往哪邊) })  拉著翻。show 先把那壹頁擺在底下、什麼都不算數；放手翻過去叫 keep，彈回來叫 drop
//      手指：書上哪裡都能橫著拉，直的還是捲頁。滑鼠：抓紙邊（字的外面），字上面照樣可以選取；靠近紙邊，角會翹起來，按壹下就翻
//  攤開左右兩頁的書（.spread，01-02）：拉右頁往後、拉左頁往前，紙繞著中間的書背翻，跟手指壹樣快。
//  還沒載好、沒有顯示卡、畫布有人在用（骰子、拿到徽章）：直接換字；拉超過 40 像素放手就換。
//  翻到壹半又按：上壹張馬上收掉，翻新的。立體的部分在 fx/page_3d.js。
// ================================================================
import { stillMotion } from "./ui_dom.js";
import { gpuOk } from "../fx/gl_ok.js";
import { solid3d } from "../fx/gl_warm.js";

const box = solid3d("翻頁", () => import("../fx/page_3d.js"));
const can = () => !stillMotion() && !document.hidden && gpuOk();
const free = () => (can() && !document.querySelector(".gl-over") ? box.now() : null);
export function pageReady(book) { return can() ? box.ready().then(x => x && x.paperReady(book)) : Promise.resolve(); }
let now = null; // 正在翻的那壹張
const stop = () => { if (now) { const t = now; now = null; t.end(); } };
const calm = book => book.querySelectorAll(".page.enter").forEach(pg => pg.classList.remove("enter")); // 進場的動畫會往下偏幾像素，拿掉才量得準
document.addEventListener("visibilitychange", () => { if (document.hidden) stop(); });
if (typeof window !== "undefined") window.addEventListener("resize", stop);

export function turnPage(book, d, draw) {
  stop();
  const x = free(); if (!x) { pageReady(book); draw(); return false; }
  let old = null; try { old = x.readPage(book); } catch (e) { /* 拍不到字：直接換 */ }
  draw(); if (!old) return false;
  calm(book);
  try { const t = now = x.pagePlay(book, d, old); if (t) t.done.then(() => { if (now === t) now = null; }); return !!t; } catch (e) { now = null; return false; }
}

const PEEK_MS = 4000; // 角翹著最多多久（畫布要還給別人用）
export function pageDrag(book, o) {
  let g = null, peek = null; // g：手指或滑鼠正按著；peek：只是翹著的那張
  const spot = e => { const b = book.getBoundingClientRect(), k = book.offsetWidth / b.width; return [(e.clientX - b.left) * k, (e.clientY - b.top) * k]; };
  // 紙邊：字的外面那條，最少 36 像素。1 右邊、-1 左邊、0 不是
  const open = () => book.classList.contains("spread");
  const side = e => { const b = book.getBoundingClientRect(), p = book.querySelector(".page").getBoundingClientRect(), q = open() ? book.querySelector(".page-r").getBoundingClientRect() : p, x = e.clientX; return e.target.closest("button, a") || x < b.left || x > b.right ? 0 : x > Math.min(q.right, b.right - 36) ? 1 : x < Math.max(p.left, b.left + 36) ? -1 : 0; };
  const corner = (y, H) => (y > H * 0.72 ? H : y < H * 0.28 ? 0 : y); // 靠近上下兩頭就抓角
  const lower = () => { if (!peek) return; const p = peek; peek = null; clearTimeout(p.tm); p.sheet.fly(false); };
  const raise = (low = true, d = 1) => {
    const x = !g && !now && o.can(d) && free(); if (!x) return;
    let s = null; try { calm(book); const old = x.readPage(book); s = old && x.liftPage(book, d, old, null, () => { if (now === s) now = null; if (peek && peek.sheet === s) { clearTimeout(peek.tm); peek = null; } }); } catch (e) { s = null; }
    if (!s) return; now = s; s.grab(low ? s.H : 0); s.at(d * (s.W - 84), low ? s.H - 72 : 72); peek = { sheet: s, low, d, tm: setTimeout(lower, PEEK_MS) };
  };
  const start = (d, e) => {
    g.d = d; try { book.setPointerCapture(g.id); } catch (err) { /* 已經放開了 */ } const sel = window.getSelection && window.getSelection(); if (sel && g.touch) sel.removeAllRanges();
    let s = null, view = null; const clean = () => { if (now === s) now = null; if (view) { view.drop(); view = null; } book.classList.remove("dragging"); };
    if (peek && d === peek.d && peek.sheet.live()) { clearTimeout(peek.tm); s = peek.sheet; g.from = peek.low ? s.H : 0; peek = null; view = o.show(d); s.real(box.now().readPage(book)); s.onEnd(clean); } else {
      stop(); const x = free(); if (!x) { pageReady(book); return; }
      try { calm(book); const old = x.readPage(book); if (!old) return; view = o.show(d); const cur = x.readPage(book); s = cur && x.liftPage(book, d, old, cur, clean); } catch (err) { s = null; }
      if (!s) { clean(); return; }
      s.grab(g.from = corner(g.y, s.H)); }
    now = s; book.classList.add("dragging"); g.sheet = s; g.keep = () => { const v = view; view = null; if (v) v.keep(); };
    g.full = open() ? 2 * s.W : s.W; g.fast = Math.max(1, Math.min(2, g.full / Math.max(1, d > 0 ? g.x : book.offsetWidth - g.x))); // 從中間拉：手指到書背那邊，紙也要到得了
    pull(e);
  };
  const pull = e => { const [x, y] = spot(e), s = g.sheet; s.at(g.d > 0 ? s.W + (x - g.x) * g.fast : -s.W + (x - g.x) * 2 * s.W / g.full * g.fast, g.from + (y - g.y)); };
  const drop = (e, ok) => {
    const t = g; g = null; if (!t) return; if (book.hasPointerCapture && book.hasPointerCapture(t.id)) book.releasePointerCapture(t.id);
    const [x] = spot(e), dx = x - t.x;
    if (!t.d) { if (ok && !t.touch && t.side && Math.abs(dx) < 4 && o.can(t.side)) o.flip(t.side); return; } // 滑鼠按壹下紙邊
    if (!t.sheet) { if (ok && dx * t.d < -40) o.flip(t.d); return; }
    if (!t.sheet.live()) return;
    const rate = (x1, at) => (e.timeStamp > at ? (x - x1) / (e.timeStamp - at) * -t.d : 0), a = t.track.find(p => e.timeStamp - p[0] < 90), last = a ? rate(a[1], a[0]) : 0, v = last > -0.1 && e.timeStamp - t.at < 250 ? Math.max(last, rate(t.x, t.at)) : last, flick = Math.max(0.28, Math.min(0.5, t.sheet.W / 1000)), // 放手前那壹下有多快；整下很短的看整段（機器慢的時候中間的點會少掉）
      half = open() ? t.sheet.where() * t.d < t.sheet.W / 4 : t.d > 0 ? t.sheet.where() < t.sheet.W / 2 : t.sheet.where() > 0;
    const go = ok && (v > flick || (half && v > -flick)); if (go) t.keep(); t.sheet.fly(go);
  };
  book.addEventListener("pointerdown", e => {
    if (!e.isPrimary || e.button) return; const touch = e.pointerType !== "mouse", s = side(e); if (touch ? e.target.closest(".book-nav, .book-top, .book-map") : !s) return;
    if (!touch) { e.preventDefault(); book.focus({ preventScroll: true }); } // 不要開始選字
    const [x, y] = spot(e); g = { id: e.pointerId, touch, side: touch ? 0 : s, x, y, at: e.timeStamp, d: 0, track: [] }; if (touch) lower();
  });
  book.addEventListener("pointermove", e => {
    if (!g) { if (e.pointerType !== "mouse") return; const s = side(e); book.classList.toggle("edge", !!s && o.can(s)); if (s > 0 || (s && open())) { if (peek && peek.d !== s) lower(); if (!peek && book.__rest !== s) raise(spot(e)[1] > book.offsetHeight / 2, s); book.__rest = s; } else { book.__rest = 0; lower(); } return; }
    if (e.pointerId !== g.id) return; const [x, y] = spot(e), dx = x - g.x, dy = y - g.y; g.track.push([e.timeStamp, x]); if (g.track.length > 12) g.track.shift();
    if (g.sheet) { if (g.sheet.live()) pull(e); return; } if (g.d) return;
    if (g.touch && Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { g = null; return; } // 在捲頁
    if (Math.abs(dx) < (g.touch ? 10 : 4)) return; const d = dx < 0 ? 1 : -1; if ((g.side && g.side !== d) || !o.can(d)) return; start(d, e);
  });
  book.addEventListener("pointerup", e => { if (g && e.pointerId === g.id) drop(e, true); });
  ["pointercancel", "lostpointercapture"].forEach(k => book.addEventListener(k, e => { if (g && e.pointerId === g.id && (k === "pointercancel" || e.target === book)) drop(e, false); })); // 手指壹按下去是字那壹塊先接著，換成書來接的時候那塊也會說「放掉了」，不算
  book.addEventListener("pointerleave", () => { if (!g) { book.__rest = 0; lower(); } });
  // 手機沒有「靠近」：剛打開書，角翹壹下當提示
  if (window.matchMedia("(pointer: coarse)").matches && o.can(1)) pageReady(book).then(() => setTimeout(() => { if (!book.isConnected || g || o.can(-1)) return; raise(); const p = peek; setTimeout(() => { if (p && peek === p) lower(); }, 620); }, 700));
}
