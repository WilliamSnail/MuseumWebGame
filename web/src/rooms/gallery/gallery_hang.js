// 掛畫：把壹展的畫全部掛在看得到的牆上，不用左右滑。
// 畫框多寬多高也寫在每幅的 --fw、--fh，貼在畫框角落的東西（gallery_plate.css 的 .gp-look）照它擺。
// 每幅的寬高比不能變（看 svg 的 viewBox），牆有多大就算出最大的掛法：試壹排、兩排、三排，選畫最大的那種。牆的大小變了就重算。
import { h } from "../../core/ui_dom.js";

const ratioOf = el => { const s = el.querySelector(".frame > svg"), v = s && s.viewBox && s.viewBox.baseVal; return v && v.width && v.height ? v.width / v.height : .75; };
// 三幅以內：也試「牌子放在畫的右邊」（加 class side）。矮的視窗這樣畫大很多；大不到兩成半就照原本放下面
// items：[{ el, foot, stand }]。stand：站在地上的（雕像、櫃子、門），沒有畫框，跟畫分開排
// 電腦：牆的高度是固定的，試幾排，選畫最大的。手機（整頁捲）：高度不限，壹排最多三幅，畫滿寬度
const SIDE = 142; // 牌子放旁邊時占的寬（gallery_wall.css 的 .side 用一樣的數字）
// keep：{ top }，牆會往下捲的時候捲到哪。選壹幅整面會重畫，沒有它就跳回最上面
export function hang(items, keep) {
  const box = h("div", { class: "gw-hang" }, items.map(x => h("div", { class: "gw-p" + (x.stand ? " stand" : "") }, x.el, x.foot || null)));
  let last = "";
  const run = () => {
    if (!box.isConnected) { ro.disconnect(); return; }
    const cs = getComputedStyle(box), px = k => parseFloat(cs.getPropertyValue(k)) || 0, tall = cs.flexGrow === "0"; // 手機的樣式把 flex-grow 設成 0
    const W = box.clientWidth - px("padding-left") - px("padding-right"), H = tall ? Infinity : box.clientHeight - px("padding-top") - px("padding-bottom");
    if (last === W + "x" + H || W < 50) return; last = W + "x" + H;
    box.classList.remove("side"); // 先照「牌子在下面」量（cs 是活的，拿掉就讀到新的值）
    const gap = px("--gap"), cap = px("--cap"), edge = px("--edge"), least = px("--least") || (tall ? 92 : 158), ps = [...box.querySelectorAll(".gw-p")], n = ps.length, stands = items.filter(x => x.stand).length;
    const wide = (p, t) => { const e = p.classList.contains("stand") ? 0 : edge; return Math.floor((t - e * 2) * ratioOf(p) + e * 2); };
    const cut = per => { const L = []; for (let i = 0; i < n; i += per) L.push(ps.slice(i, i + per)); return L; };
    const tries = stands && stands < n ? [n, n - stands] : tall ? [n > 3 ? (n === 4 ? 2 : 3) : n] : [n, Math.ceil(n / 2), Math.ceil(n / 3)];
    const big = (L, cap0 = cap, side = 0) => { let lo = 40, hi = tall ? 230 : 520; while (hi - lo > 1) { const t = (lo + hi) / 2, ok = L.length * (t + cap0 + gap) - gap <= H && L.every(r => r.reduce((a, p) => a + Math.max(wide(p, t) + side, least), gap * (r.length - 1)) <= W); if (ok) lo = t; else hi = t; } return lo; };
    const best = (tall ? tries.slice(-1) : tries).map(per => { const L = cut(per); return { L, t: big(L) }; }).sort((a, b) => b.t - a.t)[0];
    // 畫很多、牆很矮：縮到比 --small 還小就看不清楚了，改成固定這麼大，壹排能放幾幅放幾幅，牆自己往下捲（我的收藏掛滿十二幅）
    const small = tall ? 0 : px("--small"), long = small > 0 && n > 3 && best.t < small; box.classList.toggle("long", long);
    if (long) { best.t = Math.min(small, Math.max(100, H - cap)); /* 第壹排連吊牌都要看得完 */ best.L = []; let x = W + 1; ps.forEach(p => { const w = Math.max(wide(p, best.t), least); if (x + gap + w > W) { best.L.push([]); x = -gap; } best.L[best.L.length - 1].push(p); x += gap + w; }); }
    const beside = tall || n > 3 ? 0 : big([ps], 0, SIDE), side = beside > best.t * 1.25 ? SIDE : 0, t = Math.floor(side ? beside : best.t);
    if (side) { best.L = [ps]; box.classList.add("side"); }
    box.querySelectorAll(".gw-br").forEach(x => x.remove());
    best.L.forEach((r, i) => { r.forEach(p => { const f = p.querySelector(".frame"), w = wide(p, t); f.style.height = t + "px"; f.style.width = w + "px"; p.style.width = Math.max(w + side, least) + "px"; p.style.setProperty("--fw", w + "px"); p.style.setProperty("--fh", t + "px"); }); if (i) r[0].before(h("i", { class: "gw-br" })); });
    if (long && keep && keep.top) box.scrollTop = keep.top;
  };
  if (keep) box.addEventListener("scroll", () => { if (box.classList.contains("long")) keep.top = box.scrollTop; }, { passive: true });
  box.addEventListener("fitnow", run); // 看完畫飛回牆上：要馬上知道每幅在哪（core/ui_swap.js）
  const ro = new ResizeObserver(run); ro.observe(box);
  requestAnimationFrame(run);
  return box;
}
