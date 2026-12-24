// ================================================================
//  替收藏裡的佩佩換帽子：把規則（shared/social/hatswap.js）接到共用的視窗（core/ui_hat.js 的 openHatSwap）。決定 0231。
//  總開關（NUM.hats.open）沒開：沒有這顆鈕。鈕放在取名的旁邊。
//    hatSwapButton(key, after)   鈕；after(新的長相) 換好以後叫。換帽子等於換長相，畫面記著長相的要改用新的
//    askHatSwap(key, after)      直接打開視窗；不能換（受傷、在地下）說原因
//    canTakeOff(key, id)         牠頭上的第 id 頂現在拿不拿得下來
//    takeOff(key, id, after)     直接拿下來，回到手上。兩隻都有名字的，打開視窗先挑
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { describePepe, fromKey, isFree } from "../../../shared/core/logic_base.js";
import { swapHat, swapList } from "../../../shared/social/hatswap.js";
import { P, frogHTML, persist } from "../core/ui_core.js";
import { btn, note, snd } from "../core/ui_dom.js";
import { openHatSwap } from "../core/ui_hat.js";
import { keysBelow, teamFollow } from "../rooms/cellar/crate_keep.js";

export function askHatSwap(key, after) {
  const l = swapList(P, key, { busy: keysBelow() }), e = P.pepes[key];
  if (!l.ok) { snd("error"); note(l.reason, "bad"); return null; }
  const pick = fromKey(key), more = [], hats = l.hats.filter((x, i, a) => a.findIndex(y => y.hat === x.hat && y.d === x.d && y.last === x.last) === i); // 壹樣的疊成壹格
  if (l.stack) more.push(`這種你有 ${e.n} 隻，換的是${e.nm || e.title ? "沒有名字的" : "其中"}壹隻。`);
  if (!isFree(P) && !l.hats.some(x => !x.free)) more.push("手上沒有別的帽子，去手作坊造。");
  return openHatSwap({ who: (!l.stack && e.nm) || describePepe(pick).title, now: l.now, note: more.join(""), draw: hat => frogHTML(Object.assign({}, pick, { 帽子: hat })),
    hats: hats.map((x, i) => ({ id: i, n: l.hats.filter(y => y.hat === x.hat && y.d === x.d && y.last === x.last).length, name: x.hat, pct: x.d, last: x.last, free: x.free, names: x.names, why: x.why })),
    onSwap: (i, keep) => {
      const x = hats[i], r = swapHat(P, key, x.hat, { id: x.id, keep, busy: keysBelow() });
      if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
      if (r.whole) teamFollow(key, r.key);
      persist(); note(`${x.hat === "沒有" ? "帽子拿下來了" : `換上${x.hat}了`}${r.joined ? "，跟長得壹樣的那隻放在壹起" : ""}。`, "good");
      if (after) after(r.key);
    } });
}
const BARE = "沒有";
export function canTakeOff(key, id) { const l = swapList(P, key, { busy: keysBelow(), off: id }), x = l.hats.find(y => y.hat === BARE); return !!x && !x.why; }
export function takeOff(key, id, after) {
  const r = swapHat(P, key, BARE, { off: id, busy: keysBelow() });
  if (r.names) { askHatSwap(key, after); return; }
  if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
  if (r.whole) teamFollow(key, r.key);
  snd("submit"); persist(); note("拿下來了，回到手上。", "good"); if (after) after(r.key);
}
export const hatSwapButton = (key, after) => (NUM.hats.open && P.pepes[key] ? btn("換帽子", () => askHatSwap(key, after), "small pnm-btn hatswap-open") : null);
