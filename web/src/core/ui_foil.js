// ================================================================
//  閃卡（12-24，共用）：稀有以上的佩佩，滑鼠滑過、手指按著、傾斜手機，卡面會反光。樣式 css/core/foil.css（字首 foil）。
//  小卡：在本來的元素上加 foilOf(稀有度) 這個 class 就好，滑到的那壹張才亮，其他的都不動。
//  大卡：foilCard(佩佩的圖, 佩佩) 包成壹張卡，會跟著斜；第三個給 true，傾斜手機也會動（iPhone 要先按「傾斜手機看反光」，進館的時候不問）。
//  反光只蓋在圖和卡面，不蓋字。手移開會慢慢回正，然後就停住。
//  整頁只聽壹次滑鼠；壹格畫面最多算壹次；沒有自己開迴圈。裝置設成減少動態：卡面照樣有顏色，只是不會動。
// ================================================================
import { ROLLED, rarityRank } from "../../../shared/core/logic.js";
import { drag } from "../fx/fx_drag.js";
import { UI, btn, h, motionOff } from "./ui_dom.js";

export const isFoil = r => rarityRank(r) >= rarityRank("稀有");
export const foilOf = r => (isFoil(r) ? " foil" : "");
const still = () => motionOff() || matchMedia("(prefers-reduced-motion: reduce)").matches;

let lit = null, spot = null, due = 0; // lit：現在亮的那壹張；spot：手指或滑鼠在哪
const clamp = v => Math.max(0, Math.min(1, v));
function shine(el, x, y) { el.style.setProperty("--fx", clamp(x).toFixed(3)); el.style.setProperty("--fy", clamp(y).toFixed(3)); el.classList.add("foil-on"); }
function dim() { spot = null; if (!lit) return; lit.classList.remove("foil-on"); lit.style.removeProperty("--fx"); lit.style.removeProperty("--fy"); lit = null; }
function paint() {
  due = 0; if (!lit || !spot) return;
  if (!lit.isConnected) { lit = null; return; }
  const r = lit.getBoundingClientRect(); if (r.width) shine(lit, (spot[0] - r.left) / r.width, (spot[1] - r.top) / r.height);
}
function point(e) {
  const el = e.target instanceof Element ? e.target.closest(".foil") : null;
  if (el !== lit) dim();
  if (!el || drag.active || still()) { dim(); return; } // 正在拖著交出去：先關掉
  lit = el; spot = [e.clientX, e.clientY]; if (!due) due = requestAnimationFrame(paint);
}
if (typeof document !== "undefined") {
  for (const k of ["pointermove", "pointerdown"]) document.addEventListener(k, point, { passive: true });
  for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, e => { if (e.pointerType !== "mouse") dim(); }, { passive: true });
  document.documentElement.addEventListener("pointerleave", dim);
}

// ---------- 傾斜手機 ----------
// 拿著的角度每個人不壹樣：以剛打開那壹下當中間，再慢慢跟過去，換個姿勢拿也會回到中間。斜 18 度就到邊。
const FAR = 18, FOLLOW = 0.02, TINY = 0.012;
export function tiltSpot(s, beta, gamma) {
  if (!s.mid) s.mid = [beta, gamma];
  const db = beta - s.mid[0], dg = gamma - s.mid[1];
  if (Math.abs(db) > 90 || Math.abs(dg) > 60) { s.mid = [beta, gamma]; return s.at = [0.5, 0.5]; } // 翻面的時候角度會跳，重新當中間
  s.mid[0] += db * FOLLOW; s.mid[1] += dg * FOLLOW;
  const x = clamp(0.5 + dg / FAR / 2), y = clamp(0.5 + db / FAR / 2);
  if (s.at && Math.abs(x - s.at[0]) < TINY && Math.abs(y - s.at[1]) < TINY) return null; // 手抖：不重畫
  return s.at = [x, y];
}
let allowed = false, stop = null;
const needAsk = () => typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function" && !allowed;
function tiltOn(el) {
  if (stop) stop();
  const s = {}; let next = null, raf = 0;
  const draw = () => { raf = 0; if (next && el !== lit) shine(el, next[0], next[1]); }; // 手指正按著：聽手指的
  const turn = e => {
    if (!el.isConnected) { stop(); return; }
    if (e.beta == null || e.gamma == null) return;
    const at = tiltSpot(s, e.beta, e.gamma); if (at) { next = at; if (!raf) raf = requestAnimationFrame(draw); }
  };
  const mine = stop = () => { removeEventListener("deviceorientation", turn); cancelAnimationFrame(raf); if (stop === mine) stop = null; };
  addEventListener("deviceorientation", turn); UI.cleanup.push(mine);
}

// 大卡。art：佩佩的圖（已經做好的元素）。不到稀有就原樣還回去。tilt：跟著手機斜（壹次只給壹張：圖鑑的「看閃卡」）
export function foilCard(art, pick, tilt) {
  const r = pick[ROLLED]; if (!isFoil(r)) return art;
  const card = h("div", { class: "foil foil-big", dataset: { r } }, h("div", { class: "foil-card" }, h("i", { class: "foil-back", "aria-hidden": "true" }), art, h("i", { class: "foil-light", "aria-hidden": "true" })));
  if (!tilt || still() || !matchMedia("(pointer: coarse)").matches || typeof DeviceOrientationEvent === "undefined") return card;
  if (!needAsk()) { tiltOn(card); return card; }
  const yes = () => { askBtn.remove(); allowed = true; if (card.isConnected) tiltOn(card); };
  const askBtn = btn("傾斜手機看反光", () => DeviceOrientationEvent.requestPermission().then(a => { if (a === "granted") yes(); else askBtn.remove(); }, () => askBtn.remove()), "small foil-ask", { hidden: true });
  // 新版的 Chrome 也有「要先問」的功能，但它本來就允許：查得到已經允許就不用按。iPhone 查不到（會丟錯），才放那顆鈕
  const show = () => { askBtn.hidden = false; };
  try { navigator.permissions.query({ name: "gyroscope" }).then(p => (p.state === "granted" ? yes() : show()), show); } catch (e) { show(); }
  return h("div", { class: "foil-wrap" }, card, askBtn);
}
