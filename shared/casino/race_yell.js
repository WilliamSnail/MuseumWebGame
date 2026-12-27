// ================================================================
//  賽馬：跑的時候喊加油。純函式：只改傳進來的 state（race_room.js 的那一份）。不改賠率、不收籌碼，也不給獎勵。
//  只能挑寫好的句子；每人一場最多 NUM.casino.race.yell.perRace 次、兩次中間至少 gapSec 秒。
//  例外（決定 0271）：喊的是自己押的那隻，記在 yells[uid].on，那隻這場有機會衝一下（race.js 的 casRaceSurgeDraw、race_room.js）。
//  喊的話放在 state.say（part "yell"，畫面照旅客的泡泡冒），不佔旅客的句數。
// ================================================================
import { NUM } from "../core/config.js";
import { CAS_RACE_TEXT } from "./text.js";
import { casRaceHorses } from "./race.js";

export const RACE_YELLS = ["{隻}，衝啊！", "快快快！", "再壹格！", "不要睡！", "追上去！", "看前面！"];
export const casRaceYellText = (i, p) => RACE_YELLS[i].split("{隻}").join(CAS_RACE_TEXT.name[p] + "佩佩");
// 給自己那一份：還能喊幾次、什麼時間（毫秒）以後才能再喊
export function casRaceYellMine(state, uid) {
  const C = NUM.casino.race.yell, x = (state.yells || {})[uid] || { n: 0, at: 0 };
  return { left: Math.max(0, C.perRace - x.n), next: x.n ? x.at + C.gapSec * 1000 : 0 };
}
// p 喊給哪一隻、i 第幾句
export function casRaceYell(state, uid, p, i, now) {
  if (!Number.isInteger(p) || p < 0 || p > 4) return { ok: false, reason: "沒有這隻。" };
  if (!Number.isInteger(i) || i < 0 || i >= RACE_YELLS.length) return { ok: false, reason: "沒有這一句。" };
  const mine = casRaceYellMine(state, uid);
  if (!mine.left) return { ok: false, reason: "這場喊夠了。" };
  if (now < mine.next) return { ok: false, reason: "喘口氣，等一下再喊。" };
  const box = state.yells || (state.yells = {});
  const on = (box[uid] && box[uid].on) || [];
  box[uid] = { n: NUM.casino.race.yell.perRace - mine.left + 1, at: now, on: state.bets.some(b => b.uid === uid && casRaceHorses(b).includes(p)) && !on.includes(p) ? on.concat(p) : on };
  state.say.push({ n: ++state.sayN, uid, text: casRaceYellText(i, p), at: null, part: "yell", kind: "yell" });
  return { ok: true };
}
