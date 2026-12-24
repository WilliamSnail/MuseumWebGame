// ================================================================
//  融合前的開關「小孩不要用我的帽子」（決定 0231）：融合室、兩個人壹起融合都用這份。
//  總開關（NUM.hats.open）沒開、自由模式、爸媽戴的帽子不會用到手上的：什麼都不放。
//    keepHats(keys)                 爸媽戴的、會用掉手上壹頂的帽子：{ can 手上有得用的, no 手上沒有的 }；沒有就是 null
//    hatKeepRow(keys, on, onFlip)   壹條開關；手上都沒有可以用的，就只寫壹句（開關沒有用處）
//    keepOn(keys, on)               真的要傳給規則的：看不到開關的時候壹律當沒開
//  規則在 shared/core/systems.js 的 fusionBare；鴨舌帽不會遺傳，不算在裡面。
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { fromKey, isFree } from "../../../shared/core/logic_base.js";
import { hatFor, isCapMat, isUsedHat } from "../../../shared/social/hatcraft.js";
import { P } from "../core/ui_core.js";
import { h } from "../core/ui_dom.js";
import { hatPic } from "../core/ui_hat.js";

export function keepHats(keys) {
  if (!NUM.hats.open || !P || isFree(P)) return null;
  const all = [...new Set(keys.map(k => (fromKey(k) || {}).帽子))].filter(n => n && isUsedHat(n) && !isCapMat(n));
  return all.length ? { can: all.filter(n => hatFor(P, n)), no: all.filter(n => !hatFor(P, n)) } : null;
}
export const keepOn = (keys, on) => { const k = keepHats(keys); return !!(on && k && k.can.length); };
const named = list => list.map(n => `「${n}」`).join("");
export function hatKeepRow(keys, on, onFlip) {
  const k = keepHats(keys);
  if (!k) return null;
  if (!k.can.length) return h("p", { class: "hatkeep none" }, hatPic(k.no[0]), h("span", null, `手上沒有能用的${named(k.no)}，小孩遺傳到也不會戴。`));
  return h("button", { type: "button", role: "switch", "aria-checked": String(!!on), class: "hatkeep" + (on ? " on" : ""), onClick: () => onFlip(!on) },
    hatPic(k.can[0]), h("span", null, h("b", null, "小孩不要用我的帽子"), h("small", null, on ? "開著：小孩不戴，我的帽子留著" : `關著：遺傳到${k.can.length > 1 ? "帽子" : k.can[0]}，就戴走我手上壹頂`)), h("i", { "aria-hidden": "true" }, h("u")));
}
