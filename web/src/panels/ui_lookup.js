// ================================================================
//  抬頭（鏡 6）：仰視全畫面——磚往玻璃收攏、有人蹲在上面、名牌貼在玻璃上（美術統籌，12-18）
//  - 幕的 show: "glass" 那句叫 openLookUp(館友名)：圖放 web/public/lookup/up.webp（git 不收，到那週才進）
//  - 名牌上的字是程式寫的（圖上名牌留空）；慢慢放大到玻璃，字才看得清
//  - 落灰：幾顆灰往下飄壹次就停（不是無限循環）
//  - 沒有圖就回 false，幕改回原本的小玻璃
// ================================================================
import { UI, h, snd } from "../core/ui_dom.js";

const DUST = 14;
export function openLookUp(nick) {
  if (document.querySelector(".lk-layer")) return Promise.resolve(false);
  return new Promise(res => {
    const img = new Image();
    img.onerror = () => res(false);
    img.onload = () => {
      const dust = Array.from({ length: DUST }, (_, i) => h("i", { class: "lk-dust", style: `left:${8 + ((i * 37) % 84)}%;top:${4 + ((i * 11) % 22)}%;--d:${(i % 5) * 0.7}s;--t:${5 + (i % 4)}s` }));
      const name = nick || "你";
      const tag = h("span", { class: "lk-tag", style: `--n:${Math.max(1, name.length)}` }, name);
      const frame = h("div", { class: "lk-frame" }, h("img", { class: "lk-pic", src: img.src, alt: "" }), tag, ...dust);
      const go = h("button", { type: "button", class: "btn primary lk-go" }, "……");
      const layer = h("div", { class: "lk-layer", role: "dialog", "aria-label": "抬頭看到的玻璃" }, h("div", { class: "lk-stage" }, frame, h("div", { class: "lk-bar" }, go)));
      go.onclick = () => { snd("click"); layer.remove(); res(true); };
      document.body.append(layer);
      requestAnimationFrame(() => requestAnimationFrame(() => layer.classList.add("on")));
      setTimeout(() => layer.classList.add("zoom"), 1800); // 先看整張，再慢慢靠近玻璃
    };
    img.src = "/lookup/up.webp";
  });
}
