// ================================================================
//  抬頭（鏡 6）：仰視全畫面——磚往玻璃收攏、玻璃上的東西（美術統籌，12-18）
//  - 幕的 show: "glass"：有人蹲在玻璃上、名牌貼在左邊（館友名）。圖 web/public/lookup/up.webp
//  - 幕的 show: "pencil"：空玻璃，鉛筆壹筆壹筆寫館友名、敲壹下、多壹條縫；不畫人。圖 web/public/lookup/clean.webp
//  - 圖都 git 不收，到那週才進；沒有圖就回 false，幕改回原本的小玻璃
//  - 慢慢放大到玻璃，字才看得清；落灰、波紋、裂縫都只演壹次（不是無限循環）；點畫面可以跳到最後
// ================================================================
import { h, snd } from "../core/ui_dom.js";

const DUST = 14;
// 裂縫的座標跟圖壹樣（672×1456）；玻璃約在 (337, 341)、半徑約 109
const CRACK = "M276 266 L295 288 L292 301 L316 318 L331 345 L345 352 L366 368";
export function openLookUp(nick, mode = "tag") {
  if (document.querySelector(".lk-layer")) return Promise.resolve(false);
  const pencil = mode === "pencil";
  return new Promise(res => {
    const img = new Image();
    img.onerror = () => res(false);
    img.onload = () => {
      const name = nick || "你";
      const dust = pencil ? [] : Array.from({ length: DUST }, (_, i) => h("i", { class: "lk-dust", style: `left:${8 + ((i * 37) % 84)}%;top:${4 + ((i * 11) % 22)}%;--d:${(i % 5) * 0.7}s;--t:${5 + (i % 4)}s` }));
      const n = Math.max(1, name.length);
      const mark = pencil
        ? h("span", { class: "lk-pen", style: `--n:${n}` }, h("b", null, name))
        : h("span", { class: "lk-tag", style: `--n:${n}` }, name);
      const extra = pencil ? [
        h("div", { class: "lk-ring" }),
        h("div", { class: "lk-crack", html: `<svg viewBox="0 0 672 1456" preserveAspectRatio="none" aria-hidden="true"><path d="${CRACK}" pathLength="1" fill="none" stroke="#4A4A54" stroke-width="0.9" stroke-opacity=".85" stroke-linecap="round" stroke-linejoin="round"/></svg>` }),
      ] : [];
      const frame = h("div", { class: "lk-frame" }, h("img", { class: "lk-pic", src: img.src, alt: "" }), mark, ...extra, ...dust);
      const go = h("button", { type: "button", class: "btn primary lk-go" }, "……");
      const layer = h("div", { class: "lk-layer" + (pencil ? " lk-pencil" : ""), role: "dialog", "aria-label": pencil ? "玻璃上用鉛筆寫著名字" : "抬頭看到的玻璃" }, h("div", { class: "lk-stage" }, frame, h("div", { class: "lk-bar" }, go)));
      const timers = [];
      const at = (ms, fn) => timers.push(setTimeout(fn, ms));
      go.onclick = e => { e.stopPropagation(); snd("click"); timers.forEach(clearTimeout); layer.remove(); res(true); };
      layer.addEventListener("click", () => { if (!layer.classList.contains("done")) { timers.forEach(clearTimeout); layer.classList.add("on", "zoom", "write", "knock", "crack", "done"); } }); // 點壹下跳到最後
      document.body.append(layer);
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("on")));
      at(1800, () => layer.classList.add("zoom")); // 先看整張，再慢慢靠近玻璃
      if (pencil) {
        const wr = 4200, dur = 500 * n; // 每個字約半秒
        at(wr, () => layer.classList.add("write"));
        at(wr + dur + 700, () => { layer.classList.add("knock"); snd("click"); }); // 敲壹下
        at(wr + dur + 1100, () => layer.classList.add("crack")); // 多壹條縫
        at(wr + dur + 2300, () => layer.classList.add("done"));
      }
    };
    img.src = pencil ? "/lookup/clean.webp" : "/lookup/up.webp";
  });
}
