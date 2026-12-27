// ================================================================
//  替收藏裡的佩佩換帽子：把規則（shared/social/hatswap.js）接到共用的視窗（core/ui_hat.js 的 openHatSwap）。決定 0231。
//  總開關（NUM.hats.open）沒開：沒有這顆鈕。鈕放在取名的旁邊。
//    hatSwapButton(key, after)   鈕；after(新的長相) 換好以後叫。換帽子等於換長相，畫面記著長相的要改用新的
//    askHatSwap(key, after)      直接打開視窗；不能換（受傷、在地下）說原因
//    askHatSwapAny(keys, after)  同壹個樣子的好幾種稀有度（低到高）：先開最高的那隻，視窗裡可以改挑別隻（手作坊用，決定 0284）
//    swapFirst(keys)             上面那個先開哪壹隻：最高、而且現在能換的；都不能換就最高的
//    canTakeOff(key, id)         牠頭上的第 id 頂現在拿不拿得下來
//    takeOff(key, id, after)     直接拿下來，回到手上。兩隻都有名字的，打開視窗先挑
// ================================================================
import { NUM } from "../../../shared/core/config.js";
import { ROLLED, describePepe, fromKey, isFree } from "../../../shared/core/logic_base.js";
import { swapHat, swapList } from "../../../shared/social/hatswap.js";
import { P, frogHTML, persist, rdot } from "../core/ui_core.js";
import { btn, note, snd, stillMotion } from "../core/ui_dom.js";
import { flyShow, seenOne } from "../core/ui_got.js";
import { openHatSwap } from "../core/ui_hat.js";
import { gpuOk } from "../fx/gl_ok.js";
import { keysBelow, teamFollow } from "../rooms/cellar/crate_keep.js";

// 換好以後演壹段（hatswap_3d.js）。打開視窗就先載，按下去才不用等；等太久（人已經去做別的）就不演。又換了壹次：前壹段馬上收，不排隊
//   提示的那行字等戴好才出；不演、演不出來就馬上出，最晚 SAY_MS
const load = () => import("./hatswap_3d.js"), LATE_MS = 1500, SAY_MS = 2600, home = () => (document.querySelector(".codex-onescreen, .cx-detail") ? seenOne([".cx-detail .frog.big > svg", ".cell.sel"]) : null); let last = 0;
function show(key, to, text) {
  const t = performance.now(), pick = fromKey(key), me = ++last, live = () => me === last; let told = false; const land = () => { if (!told) { told = true; note(text, "good"); } };
  if (pick.帽子 === to || !gpuOk() || stillMotion()) { land(); return; }
  setTimeout(land, SAY_MS); flyShow(load, (x, host) => (!live() || performance.now() - t > LATE_MS ? null : x.hatPlay(host, pick, to, { live, land, home }))).then(land);
}

export function askHatSwap(key, after, keys) {
  const l = swapList(P, key, { busy: keysBelow() }), e = P.pepes[key];
  if (!l.ok) { snd("error"); note(l.reason, "bad"); return null; }
  if (gpuOk() && !stillMotion()) load().catch(() => {});
  const pick = fromKey(key), more = [], hats = l.hats.filter((x, i, a) => a.findIndex(y => y.hat === x.hat && y.d === x.d && y.last === x.last) === i); // 壹樣的疊成壹格
  if (l.stack) more.push(`這種你有 ${e.n} 隻，換的是${e.nm || e.title ? "沒有名字的" : "其中"}壹隻。`);
  if (!isFree(P) && !l.hats.some(x => !x.free)) more.push("手上沒有別的帽子，去手作坊造。");
  const kin = !keys || keys.length < 2 ? null : [...keys].reverse().map(k => { const r = fromKey(k)[ROLLED], x = swapList(P, k, { busy: keysBelow() }); return { on: k === key, label: [rdot(r), " ", r], why: x.ok ? "" : `${r}的那隻現在不能換：${x.reason}。`, go: () => askHatSwap(k, after, keys) }; });
  return openHatSwap({ kin, who: (!l.stack && e.nm) || describePepe(pick).title, now: l.now, note: more.join(""), draw: hat => frogHTML(Object.assign({}, pick, { 帽子: hat })),
    hats: hats.map((x, i) => ({ id: i, n: l.hats.filter(y => y.hat === x.hat && y.d === x.d && y.last === x.last).length, name: x.hat, pct: x.d, last: x.last, free: x.free, names: x.names, why: x.why })),
    onSwap: (i, keep) => {
      const x = hats[i], r = swapHat(P, key, x.hat, { id: x.id, keep, busy: keysBelow() });
      if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
      if (r.whole) teamFollow(key, r.key);
      persist(); const text = `${x.hat === "沒有" ? "帽子拿下來了" : `換上${x.hat}了`}${r.joined ? "，跟長得壹樣的那隻放在壹起" : ""}。`;
      if (after) after(r.key); show(key, x.hat, text);
    } });
}
export const swapFirst = keys => { const l = [...keys].reverse(), busy = keysBelow(); return l.find(k => swapList(P, k, { busy }).ok) || l[0]; };
export const askHatSwapAny = (keys, after) => askHatSwap(swapFirst(keys), after, keys);
const BARE = "沒有";
export function canTakeOff(key, id) { const l = swapList(P, key, { busy: keysBelow(), off: id }), x = l.hats.find(y => y.hat === BARE); return !!x && !x.why; }
export function takeOff(key, id, after) {
  const r = swapHat(P, key, BARE, { off: id, busy: keysBelow() });
  if (r.names) { askHatSwap(key, after); return; }
  if (!r.ok) { snd("error"); note(r.reason, "bad"); return; }
  if (r.whole) teamFollow(key, r.key);
  snd("submit"); persist(); if (after) after(r.key); show(key, BARE, "拿下來了，回到手上。");
}
export const hatSwapButton = (key, after) => (NUM.hats.open && P.pepes[key] ? btn("換帽子", () => askHatSwap(key, after), "small pnm-btn hatswap-open") : null);
