// 怪物圖鑑和守門掉的東西：地下走完一場，結算（pay.js）時記。純函式，只改傳進來的 P
import { CELLAR_FOES, LIMITED_ITEMS } from "../core/config.js";
import { todayStr } from "../core/logic_base.js";
import { grantLimited } from "../social/signin.js";

// 怪物圖鑑（11-22）：每種怪第壹次安靜下來記壹筆 P.cellar.foes[怪物 id] ＝ 日期。只認 CELLAR_FOES 裡的。回傳 true＝這次新記的
export function foeLog(P, id, day = todayStr()) {
  if (!P || !P.cellar || typeof P.cellar !== "object" || typeof id !== "string" || !CELLAR_FOES.some(f => f.id === id)) return false;
  if (!P.cellar.foes || typeof P.cellar.foes !== "object" || Array.isArray(P.cellar.foes)) P.cellar.foes = {};
  if (P.cellar.foes[id]) return false;
  P.cellar.foes[id] = day; return true;
}
// 守門掉的限定品（只好看）：回傳 grantLimited 的結果（這隻怪不掉東西回 null）
export function foeDrop(P, id, day = todayStr()) {
  const it = LIMITED_ITEMS.find(x => x.from === "foe" && x.foe === id);
  return it ? grantLimited(P, it.id, day) : null;
}
