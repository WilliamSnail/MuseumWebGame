// ================================================================
//  黑白格小房間：按「再往前」三下，視點壹步比壹步高（美術統籌，12-18）
//  - 入口：大廳導覽圖上的壹顆鈕（ui_lobby.js 叫 ADDONS.lobbyWalk）；哪天開看 WALK_FROM（跟帳本的劇本同壹天）
//  - 三張圖同壹間房：每步畫面整張往下移、放大壹點，牆縫、門把、格子就壹起變「更高了」
//  - 圖放 web/public/walk/step1～3.jpg（git 不收）；缺圖顯示灰塊。推開以後的畫面在 walk_after.js
// ================================================================
import { todayStr } from "../../../shared/core/logic.js";
import { ADDONS } from "../core/ui_core.js";
import { UI, h, snd } from "../core/ui_dom.js";
import { loadAfter, openAfter } from "./walk_after.js";

export const WALK_FROM = "2027-01-26"; // 跟帳本的劇本同壹天，不一樣 test/web/walk_date.test.cjs 會擋
const STEPS = ["第壹步", "第貳步", "第參步"];
const open = () => !!UI.walkPreview || todayStr() >= WALK_FROM;

export function openWalk(start = 0) {
  if (document.querySelector(".wk-layer")) return;
  let step = Math.max(0, Math.min(2, start)), pushed = false;
  const pics = STEPS.map((t, i) => h("img", { class: "wk-pic", src: `/walk/step${i + 1}.jpg`, alt: "", onerror: e => e.target.replaceWith(h("span", { class: "wk-pic wk-gray" }, `${t}（圖不在這台機器上）`)) }));
  const frame = h("div", { class: "wk-frame" }, ...pics);
  const go = h("button", { type: "button", class: "btn primary wk-go" }, "再往前");
  const out = h("button", { type: "button", class: "btn ghost wk-out" }, "退出");
  const layer = h("div", { class: "wk-layer", role: "dialog", "aria-modal": "true", "aria-label": "黑白格小房間" }, h("div", { class: "wk-stage" }, frame, h("div", { class: "wk-bar" }, out, go)));
  const show = () => {
    layer.dataset.step = String(step);
    pics.forEach((p, i) => { p.classList.toggle("on", i === step); });
    go.textContent = step >= 2 ? "推開" : "再往前";
    if (step >= 2) loadAfter();
  };
  const close = () => { layer.classList.add("wk-shake"); setTimeout(() => layer.remove(), 400); }; // 門關上，畫面震壹下
  const push = async () => { if (pushed) return; pushed = true; if (!await openAfter(layer)) layer.remove(); }; // 沒有放檔案就直接關
  go.onclick = () => { snd("click"); if (step >= 2) { push(); return; } step++; show(); };
  out.onclick = () => { snd("click"); close(); };
  show();
  document.body.append(layer);
  if (start > 2) push(); // 開發版 #walk:4
}

// 大廳導覽圖上的入口
function mountWalk(map) {
  if (!open()) return;
  map.append(h("button", { type: "button", class: "l2-walkbtn", onClick: () => openWalk(0) }, h("b", null, "黑白格的門")));
}
ADDONS.lobbyWalk = mountWalk;
