// ================================================================
//  樓梯口的帽盒（帽子和道具的第四步，翊文 12-23 同意；規劃 docs/規劃/玩法/地下帽子和道具.md 第六節）：
//    走進去、牠還沒動以前，從盒子裡挑壹頂自己有的帽子，給自己的壹隻佩佩戴，上去就放回盒子。
//    hatboxOf(P, day)          今天盒子裡的：[{ hat, used 今天戴過了 }]
//    hatboxReady(P, day)       還能戴的名字（出發的時候記進這壹場的 rack，單人、多人同壹份）
//    hatboxUse(P, day, hat)    用到了才算戴過（開打，或靠它看懂、說話…，board.js 的 bdHatStuck）。同壹頂壹天壹次；叫兩次沒關係。回傳有沒有新記
//  哪三頂：自己打開過、在地下有本事的，照日期輪；九頂鴨舌帽不放（要用材料做，決定 0223）。換到誰頭上、原本那頂怎麼停，看 crew.js 的 crewWear
//  存檔（只加不刪）：P.cellar.hats { date, used: [帽子] }
// ================================================================
import { NUM } from "../core/config.js";
import { daysBetween, isCapMat } from "../core/logic_base.js";
import { CREW_HAT } from "./crew.js";

const hbUsed = (P, day) => { const x = P && P.cellar && P.cellar.hats; return x && x.date === day && Array.isArray(x.used) ? x.used : []; };
export function hatboxOf(P, day) {
  const mine = (P && P.unlocked && P.unlocked.帽子) || [], pool = Object.keys(CREW_HAT).filter(k => mine.includes(k) && !isCapMat(k)), n = Math.min(NUM.cellarBoard.hatbox, pool.length), used = hbUsed(P, day);
  const from = pool.length ? (Math.max(0, daysBetween("2026-01-01", day)) * n) % pool.length : 0, today = Array.from({ length: n }, (_, i) => pool[(from + i) % pool.length]); // 每天往後輪三頂：四頂以上，今天和明天壹定不壹樣
  return today.map(hat => ({ hat, used: used.includes(hat) }));
}
export const hatboxReady = (P, day) => hatboxOf(P, day).filter(x => !x.used).map(x => x.hat);
export function hatboxUse(P, day, hat) {
  if (!P || !P.cellar || !CREW_HAT[hat]) return false; const used = hbUsed(P, day); if (used.includes(hat)) return false;
  P.cellar.hats = { date: day, used: used.concat(hat) }; return true;
}
