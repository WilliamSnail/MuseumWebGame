// ================================================================
//  館內 NPC 的行程（11-14，docs/規劃/NPC/館內NPC規劃.md 步驟 3；翊文：「不一定每天都要去五家店，有些隨機性」）
//  純函式。每位 NPC（旅客、委託人；劇情角色 trace 一律跳過）每天各抽一次「今天去哪幾家店」，也可能哪裡都不去、整天沒來館。
//  route 的權重（0～routeMax）當成「去這家店的相對機率」：權重 10 ≈ 很常去、權重 2 ≈ 偶爾。
//  每家店當天的 NPC 平均人數壓在 NUM.casino.stockIn.npcLambda（2.8k 的 λ ＝ 2，安全性的前提）：
//    p(NPC i 去店 s) ＝ min(1, w(i,s) ÷ routeMax × scale(s))，scale(s) ＝ λ ÷ Σ w(i,s)÷routeMax（名單變了、故事線改了權重，平均還是 λ）。
//  種子含伺服器祕密（玩家算不出誰哪天去哪），同樣的輸入同樣的輸出。
// ================================================================
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { npcCurrent } from "./core.js";

const NT_STORES = ["food", "bj", "job", "cellar", "craft"], NT_PLACES = NT_STORES.concat(["hall"]); // 展廳排在最後（抽的順序固定，加進來不改前面五家店的結果）
// day：遊戲日；secret：伺服器祕密；list：NPC 名單（server 給 NPC_LIST）；counters：全館進度（解鎖故事線的新 route 用）
// 回傳 { visits: { npcId: [店…] }, counts: { 店: 人數 } }
// 景氣分市場的來館倍率（決定 0121）：counters.mkv ＝ { day, f: 今天, g: 昨天 }；日子對不上或沒寫 ＝ 1
const ntMul = (counters, day, id) => { const k = counters && counters.mkv; if (!k || !k.f) return 1; const v = k.day === day ? k.f[id] : k.day && new Date(Date.parse(k.day + "T00:00:00Z") - 86400000).toISOString().slice(0, 10) === day && k.g ? k.g[id] : 1; return Number.isFinite(+v) && v > 0 ? +v : 1; };
// 天天來的常客（名單上 stay.daily）：route 寫了的地方每天都去，不抽；不算進大家的權重和（別人來的機會不變），
// 也不算進 counts（館內股的人數照舊，不然固定多幾位等於看得準的推力）。
export const npcDailySet = list => new Set((list || []).filter(n => n && n.stay && n.stay.daily === true).map(n => n.id));
// 照次數來的人（stay.perWeek、stay.night）：跟常客壹樣不算進權重和、不算進人數，別人的機會不變
const ntExtra = n => !!(n && n.stay && (n.stay.perWeek > 0 || n.stay.night === true));
// 不算進人數的人（常客、照次數來的、晚班）：行程的 counts 和逛店到店人數（館內股用的）都用這一份
export const npcUncounted = list => new Set((list || []).filter(n => n && n.stay && (n.stay.daily === true || ntExtra(n))).map(n => n.id));
// 今晚輪到哪幾位去賭場：按固定的順序壹天接壹天往下輪（人數在 nightPerDay 裡交替）
export function npcNightSet(day, secret, list) {
  const all = (list || []).filter(n => n && n.stay && n.stay.night === true).map(n => n.id).sort((a, b) => secretSeed(`${secret}|night|${a}`, day) - secretSeed(`${secret}|night|${b}`, day) || (a < b ? -1 : 1));
  if (!all.length) return new Set();
  const [lo, hi] = NUM.npc.nightPerDay, d = Math.round(Date.parse(day) / 86400000), odd = d % 2, from = Math.floor(d / 2) * (lo + hi) + (odd ? lo : 0);
  return new Set(Array.from({ length: Math.min(all.length, odd ? hi : lo) }, (_, i) => all[(from + i) % all.length]));
}
// 今天輪到哪一位常客下午就來（翊文 12-30：「每天輪一位」）：每天都來、晚上才到的常客（stay.from 在 18 點以後）按 id 排好，壹天接壹天輪；pmFrom 之前的日子照舊（回傳 null）
export const npcTakesTurn = n => !!(n && n.stay && n.stay.daily === true && n.stay.from && n.stay.from[0] >= 18);
export function npcEarlyToday(day, list) {
  if (day < NUM.npc.pmFrom) return null;
  const all = (list || []).filter(npcTakesTurn).map(n => n.id).sort();
  return all.length ? all[Math.round(Date.parse(day) / 86400000) % all.length] : null;
}
export function npcTrips(day, secret, list, counters) {
  const C = NUM.casino.stockIn, M = NUM.npc.routeMax || 10, cur = npcCurrent(day, counters, list);
  const wsum = {}, daily = npcDailySet(list), night = npcNightSet(day, secret, list);
  const extra = new Map((list || []).filter(ntExtra).map(n => [n.id, n.stay])); // npcCurrent 出來的沒有 stay：從名單查
  for (const s of NT_PLACES) wsum[s] = cur.reduce((a, n) => a + (daily.has(n.id) || extra.has(n.id) ? 0 : 1) * Math.max(0, Math.min(M, +(n.route || {})[s] || 0)) / M, 0);
  const visits = {}, counts = {};
  for (const s of NT_PLACES) counts[s] = 0;
  for (const n of cur) {
    if (daily.has(n.id)) { const all = NT_PLACES.filter(s => +(n.route || {})[s] > 0); if (all.length) visits[n.id] = all; continue; }
    if (night.has(n.id)) { visits[n.id] = ["bj"]; continue; } // 今晚只在賭場
    const rnd = mulberry32(secretSeed(`${secret}|${day}|${n.id}|trip`, day)), mine = [];
    if (extra.has(n.id)) { // 今天來不來看 perWeek；來了照 route 挑地方（至少壹處，牌桌照 route 也可以去）
      const at = NT_PLACES.filter(s => +(n.route || {})[s] > 0);
      if (!at.length || rnd() * 7 >= (extra.get(n.id).perWeek || 0)) continue;
      for (const s of at) if (rnd() * M < +n.route[s]) mine.push(s);
      visits[n.id] = mine.length ? mine : [at.slice().sort((a, b) => n.route[b] - n.route[a])[0]]; continue;
    }
    for (const s of NT_PLACES) {
      const lam = s === "hall" ? (NUM.casino.npcSpend && NUM.casino.npcSpend.hallLambda) || 0 : C.npcLambda;
      const w = Math.max(0, Math.min(M, +(n.route || {})[s] || 0)) / M, p = wsum[s] > 0 ? Math.min(1, w * lam / wsum[s] * ntMul(counters, day, n.id)) : 0, r = rnd(); // 每家店都抽一次（不管有沒有權重），亂數順序固定
      if (w > 0 && r < p) { mine.push(s); counts[s]++; }
    }
    if (mine.length) visits[n.id] = mine;
  }
  return { visits, counts };
}
