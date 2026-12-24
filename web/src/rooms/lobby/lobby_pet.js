// 大廳門口打字的畫面（翊文 12-24 挑的：地圖旁邊壹條小舞台）。規則、存檔在 shared/story/pet_name.js，字從每日檔來（ADDONS.petOpen，ui_story.js）
//  petBar(portrait)      還沒打：壹條小舞台，整條都能按。沒開放、打好了是 null
//  petSign(map, portrait) 打好了：地圖門口多壹塊舊牌子，按了再看那幾句
//  打的字只當純文字。看範例：#lobby:pet、petask、petdone、petend
import { ART } from "../../core/art.js";
import { ADDONS, P, persist, ptNode, rerender } from "../../core/ui_core.js"; import { h, snd } from "../../core/ui_dom.js";
import { PET_MAX, PET_UI, petNameCheck, petNameOf, petNameSet } from "../../../../shared/story/pet_name.js";

const LOOK = [["綠", "開心"], ["黑", "傷心"], ["綠", "開心"], ["黃", "開心"], ["綠", "傷心"]];
const openNow = () => (ADDONS.petOpen ? ADDONS.petOpen() : null);
const plate = name => h("span", { class: "lbp-pl", style: { "--n": Math.max(3, [...name].length) } }, h("span", { class: "lbp-nm" }, name));
// 壹排蹲著的，第 me 隻前面的牌子是要寫字的那塊
const row = (n, me, name = "", worn = false) => h("span", { class: "lbp-row", "aria-hidden": "true" }, LOOK.slice(0, n).map(([color, mood], i) => h("span", { class: "lbp-one" + (i === me ? " me" + (worn ? " worn" : "") : "") },
  h("span", { class: "lbp-frog", html: ART.frog({ 稀有度: "普通", 心情: mood, 顏色: color, 帽子: "沒有", 姿勢: "斯拉夫蹲" }, { noBg: true }) }), i === me ? plate(name) : h("span", { class: "lbp-pl" }))));

export function petBar(portrait) {
  const o = openNow(); if (!o || petNameOf(P)) return null;
  return h("button", { type: "button", class: "lbp-bar" + (portrait ? " port" : ""), onClick: () => petCard() }, portrait ? row(3, 2) : row(5, 4), h("span", { class: "lbp-r" }, h("small", null, o.note), h("span", { class: "lbp-go" }, o.btn)));
}
export function petSign(map, portrait) {
  const name = petNameOf(P); if (!name || !openNow()) return;
  map.append(h("button", { type: "button", class: "lbp-sign" + (portrait ? " port" : ""), "aria-label": `${PET_UI.sign}：${name}`, onClick: () => petCard() }, portrait ? row(3, -1) : row(4, -1), h("span", { class: "lbp-old" }, h("span", { class: "lbp-nm" }, name))));
}
// 小框：還沒打就打字，打好了就看那幾句
export function petCard() {
  const o = openNow(); if (!o) return; const back = document.activeElement, was = document.querySelector(".lbp-veil"); if (was) was.remove();
  const veil = h("div", { class: "lbp-veil", role: "dialog", "aria-modal": "true", onClick: e => { if (e.target === veil && petNameOf(P)) close(); } }), close = () => { veil.remove(); const to = back && back.isConnected ? back : document.querySelector(".lbp-sign"); if (to) to.focus(); };
  veil.addEventListener("keydown", e => { if (e.key === "Escape" && !e.isComposing) { e.stopPropagation(); close(); } });
  const card = (cls, label, name, worn, ...kids) => { veil.className = "lbp-veil lbp-is-" + cls; veil.setAttribute("aria-label", label); veil.replaceChildren(h("div", { class: "lbp-card" }, h("div", { class: "lbp-stage" }, row(5, 2, name, worn)), h("div", { class: "lbp-body" }, ...kids))); };
  const end = () => { const name = petNameOf(P), shut = h("button", { type: "button", class: "lbp-b", onClick: close }, PET_UI.close); card("end", name, name, true, ...(o.after || []).map(t => h("p", { class: "lbp-say" }, ptNode(t))), h("div", { class: "lbp-bs" }, shut)); shut.focus(); };
  const ask = () => {
    const input = h("input", { type: "text", class: "lbp-in", autocomplete: "off", autocapitalize: "off", spellcheck: "false", "aria-label": o.btn }), n = h("span", { class: "lbp-n" }), say = h("p", { class: "lbp-msg", role: "status" });
    const look = () => { // 牌子上先寫給他看：整理過的字跟打的不壹樣，另外說清楚
      const r = petNameCheck(input.value), len = [...r.name].length, pl = veil.querySelector(".me .lbp-pl"), long = r.reason === "long"; n.textContent = `${len}／${PET_MAX}`; n.classList.toggle("bad", long); pl.replaceWith(plate(long ? "" : r.name));
      say.className = "lbp-msg" + (long ? " bad" : ""); say.textContent = long ? PET_UI.long : r.ok && r.name !== input.value.trim() ? PET_UI.will.split("{t}").join(r.name) : "";
    };
    const go = () => {
      const r = petNameSet(P, input.value); if (!r.ok && r.reason !== "done") { say.className = "lbp-msg bad"; say.textContent = PET_UI[r.reason]; snd("error"); input.focus(); return; }
      if (r.ok) { persist(); snd("stamp"); rerender(); } end();
    };
    input.addEventListener("input", look); input.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); go(); } });
    card("ask", o.btn, "", false, h("h3", null, o.btn), h("p", { class: "lbp-note" }, o.note, h("b", null, PET_UI.once)), h("label", { class: "lbp-box" }, input, n), say, h("div", { class: "lbp-bs" }, h("button", { type: "button", class: "lbp-b gold", onClick: go }, o.ok), h("button", { type: "button", class: "lbp-b", onClick: close }, o.back))); look(); input.focus();
  };
  document.body.append(veil); if (petNameOf(P)) end(); else ask();
}
Object.assign(ADDONS, { petBar, petSign, petCard });
