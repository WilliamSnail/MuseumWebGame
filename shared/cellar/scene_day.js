// ================================================================
//  某壹天的地下有哪些場景（網頁用）。伺服器那邊是 functions/coop/scenes.js，同壹天、同壹個編號找出來的要壹樣
//    scOfDay(W, 哪壹天, 示範的今天)  { date, W, D 那天的每日檔, day 每日場景, mach 另外開的機關房, thing 這週那樣東西, bases 每層的常設場景, gates 每層的守門, scenes 全部排好 }。W 是那壹天的那壹週（story/core.js 的 storyWeek），沒有就 null
//    scFind(X, 編號)                 在那壹天的場景裡找；那天沒有這場回 null
//  壹起下去的要照出發那天找（board_party.js 的 bpDay），不要拿今天的清單找：走到壹半過了早上五點，每日場景換了、星期壹連常設場景都換了，
//  找不到就整場沒有獎勵；找得到的，箱子上的日期也變成今天，布包會多骰壹次（12-25）
//  純函式，不碰 P、不碰畫面
// ================================================================
import { todayOf, weekMonday } from "../story/core.js";
import { scBases, scDayChest, scGates, scWeekThing, scWithThing } from "./scene.js";
import { SCENE_POOL } from "./scene_pool.js";
import { SCENE_DAY, SCENE_FLOORS } from "./scene_try.js";

export function scOfDay(W, date, demo = null) {
  const D = (W && todayOf(W)) || null, mon = weekMonday(date), thing = W ? scWeekThing(W, W.dayNo) : null, day = D && D.cellarScene ? scDayChest(D.cellarScene, date) : demo, mach = D && D.cellarRoom ? scDayChest(D.cellarRoom, date) : null; // mach：劇情場景那天另外開的機關房（決定 0296）
  const bases = Object.fromEntries(Object.entries(scBases(mon, W, SCENE_POOL, SCENE_FLOORS, date)).map(([n, sc]) => [n, scWithThing(sc, thing)])), gates = scGates(mon, bases, SCENE_POOL, SCENE_FLOORS, date);
  return { date, W: W || null, D, day, mach, thing, bases, gates, scenes: [day, mach].concat(Object.values(bases), Object.values(gates)).filter(Boolean) };
}
export const scFind = (X, id) => [SCENE_DAY].concat(X.scenes).find(x => x.id === id) || null;
