// ================================================================
//  黑白格小房間：推開以後的畫面（美術統籌，12-24；ui_walk.js 的「推開」叫 openAfter）
//  - 圖和字都不在程式裡：讀 web/public/walk/after.json（跟小房間的圖壹起放，git 不收）；沒有放就跟以前壹樣關門
//  - after.json：size 圖的寬高、pic 底圖、layers 疊上去的圖（on 是哪壹段才出現）、first／look／out 三段（box 鏡頭對哪裡、text 每行字、next 鈕的字）、back 回去鈕的字
//  - 壹張靜的圖，只有鏡頭動；不存檔，每次進來都從頭
//  - 開發版 #walk:4；沒有檔案時用灰塊和假的字，拿來量版面
// ================================================================
import { UI, h, snd } from "../core/ui_dom.js";
import { place } from "./walk_view.js";

const DIR = "/walk/";
const FAKE = { size: [1152, 864], layers: [], back: "回去",
  first: { box: [356, 85, 440, 500], text: ["這是測試用的第壹行，長度跟真的差不多，看看會不會換行。", "這是測試用的第貳行，也差不多這麼長，壹直寫到這裡才停，看看會不會太擠。"], next: "靠近壹點" },
  look: { box: [440, 430, 210, 110], text: ["靠近以後的測試字，差不多有這麼長，會不會擋到圖的重點，看這裡。"] },
  out: { box: [500, 330, 360, 300], text: ["要回去的時候的測試字，這壹句比較長，手機上會排到第參行，看看鈕會不會被擠下去。"] } };

const pic = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.alt = ""; i.src = src; });
let ready = null;
// 走到最後壹步先載好，推開才不用等
export function loadAfter() {
  if (!ready) ready = (async () => {
    try {
      const d = await fetch(DIR + "after.json").then(r => r.json());
      const [base, ...tops] = await Promise.all([d.pic, ...d.layers.map(l => l.src)].map(s => pic(DIR + s)));
      return Object.assign(d, { base, tops });
    } catch { ready = null; return UI.walkPreview ? Object.assign({}, FAKE, { base: h("span", { class: "wk-gray" }, "圖不在這台機器上"), tops: [] }) : null; }
  })();
  return ready;
}

// 沒有檔案回傳 false，叫的人自己關門
export async function openAfter(layer) {
  const d = await loadAfter();
  if (!d) return false;
  if (!layer.isConnected) return true; // 等的時候退出了
  const [w, ht] = d.size, scene = h("div", { class: "wa-scene", style: `width:${w}px;height:${ht}px` }, h("div", { class: "wa-base" }, d.base));
  d.tops.forEach((t, i) => {
    const [x, y, bw, bh] = d.layers[i].box;
    t.className = "wa-top"; t.dataset.on = d.layers[i].on; t.style.cssText = `left:${x}px;top:${y}px;width:${bw}px;height:${bh}px`; scene.append(t);
  });
  const text = h("div", { class: "wa-text", "aria-live": "polite" }), bar = h("div", { class: "wa-bar" });
  const foot = h("div", { class: "wa-foot" }, text, bar), stage = h("div", { class: "wa-stage" }, scene, foot);
  let at = "first";
  const aim = () => { const W = stage.clientWidth, H = stage.clientHeight, A = foot.offsetTop, v = place(d.size, d[at].box, W, A, A + (H - A) / 2); scene.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`; };
  const btn = (label, cls, fn) => h("button", { type: "button", class: "btn " + cls, onClick: () => { snd("click"); fn(); } }, label);
  const close = () => { look.disconnect(); layer.classList.add("wk-shake"); setTimeout(() => layer.remove(), 400); };
  const show = to => {
    at = stage.dataset.at = to;
    text.replaceChildren(...d[to].text.map(t => h("p", null, ...t.split(/(?<=。)/).map(x => h("span", null, x)))));
    if (to === "out") bar.replaceChildren(btn("關門", "primary wa-late", close));
    else bar.replaceChildren(btn(d.back, "ghost", () => show("out")), ...(d[to].next ? [btn(d[to].next, "primary", () => show("look"))] : []));
    aim();
  };
  const look = new ResizeObserver(aim); // 轉大小、字變多，鏡頭跟著重新對
  layer.replaceChildren(stage);
  show("first"); look.observe(stage); look.observe(foot);
  requestAnimationFrame(() => requestAnimationFrame(() => stage.classList.add("on"))); // 對好了才淡入，之後鏡頭才會慢慢移
  return true;
}
