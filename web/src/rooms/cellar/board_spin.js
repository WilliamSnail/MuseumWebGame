// ================================================================
//  地下：電腦按住滑鼠右鍵左右拖，轉地圖（翊文 12-24）。怎麼轉在 board_turn.js、board_view.js，這裡只管滑鼠和那顆鈕。
//    makeSpin({ stage, view, seen }) → { on 正在拖, paint() 轉了以後叫壹次, hint() 第壹次進場教壹句, free() }
//  只聽滑鼠：手機、平板用手指點都不變。快按兩下右鍵、或按「轉回來」，回到原本的角度。
// ================================================================
import { BD_TEXT } from "../../../../shared/cellar/board_text.js";
import { h, snd } from "../../core/ui_dom.js";

const TWICE = 380, STILL = 5, T = BD_TEXT.ui; // 兩下隔多久算快按；動不到幾 px 算沒有拖
export const canSpin = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
export function makeSpin({ stage, view, seen }) {
  let drag = null, last = 0, ended = -1e4, raf = 0, tipT = 0; const spin = { on: false };
  const back = h("button", { type: "button", class: "crate-unspin", hidden: true, onClick: () => { snd("click"); view.turn(0, 0.35); } }, h("span", { "aria-hidden": "true" }, "↺"), T.unspin), tip = h("p", { class: "crate-spintip", hidden: true }, T.spin);
  stage.append(back, tip);
  const shut = () => { clearTimeout(tipT); tip.hidden = true; };
  const go = () => { raf = 0; if (drag) view.turn(drag.from + (drag.x - drag.x0) / (view.cellW() * 3)); }; // 手拖到哪，前面那排就跟到哪
  const down = e => { if (e.pointerType !== "mouse" || e.button !== 2 || drag) return; drag = { id: e.pointerId, x0: e.clientX, x: e.clientX, from: view.angle, far: 0 }; try { stage.setPointerCapture(e.pointerId); } catch (x) { /* 拖出去就停在那裡 */ } };
  const move = e => { if (!drag || e.pointerId !== drag.id) return; if (!(e.buttons & 2)) { up(e); return; } drag.x = e.clientX; drag.far = Math.max(drag.far, Math.abs(drag.x - drag.x0)); if (drag.far < STILL) return; if (!spin.on) { spin.on = true; stage.classList.add("spinning"); shut(); } if (!raf) raf = requestAnimationFrame(go); };
  const up = e => {
    if (!drag || e.pointerId !== drag.id) return; if (raf) { cancelAnimationFrame(raf); go(); } const still = drag.far < STILL; drag = null; stage.classList.remove("spinning"); setTimeout(() => { spin.on = false; }, 0);
    if (!still) { last = 0; ended = performance.now(); return; } if (performance.now() - last < TWICE) { last = 0; view.turn(0, 0.35); } else last = performance.now();
  };
  const menu = e => { if (drag || performance.now() - ended < 300 || stage.contains(e.target)) e.preventDefault(); }; // 拖到地圖外面才放開，也不要跳出選單
  stage.addEventListener("pointerdown", down); stage.addEventListener("pointermove", move); stage.addEventListener("pointerup", up); stage.addEventListener("pointercancel", up); document.addEventListener("contextmenu", menu, true);
  return Object.assign(spin, {
    paint() { back.hidden = Math.abs(view.angle) < 0.03; },
    hint() { if (!canSpin() || seen.has("spin")) return; seen.add("spin"); tip.hidden = false; tipT = setTimeout(shut, 9000); return true; },
    free() { shut(); cancelAnimationFrame(raf); document.removeEventListener("contextmenu", menu, true); },
  });
}
