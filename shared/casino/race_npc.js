// ================================================================
//  佩佩賽跑的旅客（純函式，決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第四節）：誰在跑道邊、幫誰加油、丟什麼、押什麼。
//  錢走旅客現成那一套（shared/casino/npc.js）：npcCasBet 決定押多少、npcCasTake 從他的存款出、npcCasPay 賠回去；不占館友的額度。
//  跑道邊最多 NUM.casino.race.watchers 位，全館共用；沒有人邀、又有館友在看的時候，會自己來一兩位。
//  state 是 race_room.js 的那一份；ctx ＝ { house, day, secret, npcList, counters, rnd }。
// ================================================================
import { casRaceCell, casRaceDate } from "./race.js";
import { NUM } from "../core/config.js";
import { mulberry32, secretSeed } from "../core/logic_base.js";
import { npcCasAccept, npcCasBet, npcCasFree, npcCasInvitable, npcCasKeep, npcCasLate, npcCasLeaveWhy, npcCasSpare, npcCasStyle, npcCasTake, npcCasTop } from "./npc.js";
import { casRaceThrowNo } from "./race.js";
import { CAS_RACE_REGULARS, casRaceSay } from "./race_say.js";
import { npcMvComing, npcMvDone, npcMvDrop, npcMvLate, npcMvLeaving, npcMvShow, npcMvWhere } from "./npc_move.js";

export const RACE_PID = "race"; // 旅客在哪一桌（house.npcCas.at 的 pid）
export const casRaceNpcUid = id => "npc:" + id;
const person = (ctx, id) => (ctx.npcList || []).find(n => n && n.id === id);
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];
// 第幾名的機率最大／最小（能押的裡面）。odds 是這一種押法的五個賠率，0 ＝ 不能押
const best = (odds, sign) => { let at = -1; for (let p = 0; p < 5; p++) if (odds[p] && (at < 0 || (odds[p] - odds[at]) * sign > 0)) at = p; return at; };
const sleepy = state => [0, 1, 2, 3, 4].filter(p => state.cond.form[p] === 2);

// 一位坐到跑道邊
export function casRaceNpcSit(state, ctx, n, host, now) {
  npcCasTop(ctx.house, n); // 四位常客身上見底就先補（跟牌桌一樣）
  const until = npcCasAccept(ctx.house, ctx.day, n, RACE_PID, host, now, ctx.secret, "race");
  state.npcs[n.id] = { name: n.name, host: host || null, until };
  casRaceSay(state, ctx, n.id, "sit");
}
// 座位續期：還很久的不重寫（不然每個人 tick 一次就寫一次莊家）
function raceNpcKeep(ctx, id, host, now) {
  const at = ((ctx.house.npcCas || {}).at || {})[id], dive = ((ctx.house.npcCoop || {}).at || {})[id];
  if (at && at.pid === RACE_PID && at.until - now > NUM.casino.npcCas.leaseMs / 2 && !(dive && dive.until > now)) return true;
  return npcCasKeep(ctx.house, ctx.day, id, RACE_PID, host, now);
}
// 走掉：時間到、拿不出錢；沒有館友在看就全部走
export function casRaceNpcTidy(state, ctx, now, watched) {
  for (const [id, s] of Object.entries(state.npcs)) {
    const n = person(ctx, id), late = npcCasLate(ctx.day, id);
    const gone = !watched || !n || (!late && now >= s.until) || !!npcCasLeaveWhy(ctx.house, ctx.day, n, late ? Math.max(s.until, late) : s.until, now) || !raceNpcKeep(ctx, id, s.host, now);
    if (!gone || state.bets.some(b => b.uid === casRaceNpcUid(id) && !state.settled)) continue; // 押了還沒結算的，結算完再走
    if (watched) casRaceSay(state, ctx, id, "leave");
    npcCasFree(ctx.house, id, RACE_PID); delete state.npcs[id];
  }
}
// 沒有旅客、有館友在看：現在有空的來一兩位（同一場抽到的一樣）
export function casRaceNpcDrop(state, ctx, now) {
  if (Object.keys(state.npcs).length || state.autoRace === state.race) return;
  state.autoRace = state.race;
  const rnd = mulberry32(secretSeed(`${ctx.secret}|${state.race}|racedrop`, casRaceDate(state.start))), free = npcCasInvitable(ctx.house, ctx.day, now, ctx.secret, ctx.npcList, ctx.counters);
  // 別桌約好的不半路帶走
  for (let i = free.length - 1; i >= 0; i--) if (npcMvWhere(ctx.house, free[i].id, now, RACE_PID, "race") !== "free") free.splice(i, 1);
  for (let k = 1 + Math.floor(rnd() * 2); k > 0 && free.length; k--) {
    const [x] = free.splice(Math.floor(rnd() * free.length), 1), n = person(ctx, x.id);
    if (n) casRaceNpcSit(state, ctx, n, null, now);
  }
}

// 邀別桌的旅客（決定 0278，npc_move.js）。放人：被約走的，押的那注結算完就走。收人：別桌放了、約他的館友還在看、站得下、押得起才站過來
// 沒站成的也要說壹聲。他不在跑道邊、沒有頭像可指，所以帶著名字
const turnedAway = (state, id, name, text) => state.say.push({ n: ++state.sayN, uid: casRaceNpcUid(id), name, text, at: null, part: "pre" });
export function casRaceNpcMove(state, ctx, now, watching) {
  const hs = ctx.house;
  if (!hs.npcCas) return;
  for (const id of Object.keys(state.npcs)) {
    if (!npcMvLeaving(hs, id, now, RACE_PID, "race") || state.bets.some(b => b.uid === casRaceNpcUid(id) && !state.settled)) continue;
    casRaceSay(state, ctx, id, "leave");
    npcCasFree(hs, id, RACE_PID); delete state.npcs[id];
    if (!state.bets.some(b => b.uid === casRaceNpcUid(id))) delete state.votes[casRaceNpcUid(id)]; // 沒押就走的：加油紀錄一起拿掉，不然名單上看起來還在
  }
  // 約定說他在跑道邊、其實沒有站著：記號拿掉
  for (const [id, w] of Object.entries(hs.npcCas.wait || {})) if (w && w.from === RACE_PID && w.fg === "race" && !state.npcs[id] && ((hs.npcCas.at || {})[id] || {}).pid === RACE_PID) npcCasFree(hs, id, RACE_PID);
  for (const [id, w] of npcMvComing(hs, now, RACE_PID, "race")) {
    if ((hs.npcCas.at || {})[id]) continue; // 原桌還沒放人
    const n = person(ctx, id), ok = !!n && watching.includes(w.host) && !casRaceNpcFull(state) && npcMvWhere(hs, id, now, RACE_PID, "race") !== "dive";
    if (ok) npcCasTop(hs, n); // 先補錢再看押不押得起
    npcMvDrop(hs, id);
    if (ok && npcCasSpare(hs, n) >= NUM.casino.minBet) { npcMvDone(hs, id, now); casRaceNpcSit(state, ctx, n, w.host, now); }
    else if (!ok && n) turnedAway(state, id, n.name, "坐滿了啊，下次吧。");
  }
  const list = npcMvShow(hs, now, RACE_PID, "race", ctx.npcList);
  for (const x of npcMvLate(state.coming, list, now)) if (!state.npcs[x.id]) turnedAway(state, x.id, x.name, "我那手打太久了，下次吧。"); // 跟兩張牌桌壹樣，不會默默不見
  if (list.length) state.coming = list; else delete state.coming;
}

// 第 1 步：每位加一次油；阿嬤看到想睡的丟抱枕（旅客的抱枕全部加起來最多一個，casRaceThrowNo 擋）
export function casRaceNpcCheer(state, ctx) {
  // 一場有一位看能力表講兩句
  const here = Object.keys(state.npcs);
  if (here.length && !state.looked) { // 兩位看能力表（同壹位抽到兩次就壹位）
    state.looked = true;
    const rnd = mulberry32(secretSeed(`${ctx.secret}|${state.race}|look`, casRaceDate(state.start))), left = here.slice();
    for (let k = 0; k < 2 && left.length; k++) casRaceSay(state, ctx, left.splice(Math.floor(rnd() * left.length), 1)[0], "look");
  }
  for (const [id, s] of Object.entries(state.npcs)) {
    const uid = casRaceNpcUid(id);
    if (state.votes[uid]) continue;
    const zz = sleepy(state), any = () => Math.floor(ctx.rnd() * 5), won = [0, 1, 2, 3, 4].find(p => state.last[p][0] === 1), mem = state.mem[id] || {};
    let p;
    if (id === "v-wei") p = won === undefined || mem.lost === won ? (won === undefined ? any() : (won + 1 + Math.floor(ctx.rnd() * 4)) % 5) : won;
    else if (id === "v-bin" || id === "v-weima") p = zz.length ? pick(zz, ctx.rnd) : any();
    else if (id === "v-jie") p = best(state.was.first, 1); // 能力最不合這場的（看板上賠率最高的），看著能力表講解
    else p = npcCasStyle(person(ctx, id)) === "careful" ? best(state.was.two, -1) : any();
    if (p < 0) p = any();
    state.votes[uid] = { p, npc: true, name: s.name };
    if (id === "v-weima" && zz.length && !casRaceThrowNo(state.things, uid, "pillow", p, true)) { state.things.push({ p, at: null, d: 1, by: uid, npc: true }); casRaceSay(state, ctx, id, "throw"); }
    else casRaceSay(state, ctx, id, "cheer");
  }
}

// 第 2 步（賠率出來以後）：每位押一次。回傳這次押了的
export function casRaceNpcBet(state, ctx) {
  const out = [];
  for (const [id, s] of Object.entries(state.npcs)) {
    const uid = casRaceNpcUid(id), n = person(ctx, id);
    const seat = ((ctx.house.npcCas || {}).at || {})[id];
    if (!n || state.npcDone.includes(id) || (seat && seat.pid !== RACE_PID)) continue; // 被別桌請走的不在這邊再押
    state.npcDone.push(id);
    if (id === "v-weima" && ctx.rnd() >= 0.3) continue; // 阿嬤常常不押
    const vote = state.votes[uid] ? state.votes[uid].p : Math.floor(ctx.rnd() * 5), style = npcCasStyle(n);
    let k = "first", p = vote, mult = 1;
    if (id === "v-jie") p = best(state.odds.first, 1);
    else if (id === "v-bin") mult = 0.3;
    else if (id === "v-weima") { k = "two"; p = best(state.odds.two, -1); }
    else if (id !== "v-wei") {
      if (style === "careful") { k = "two"; p = best(state.odds.two, -1); }
      else if (style === "bold") p = best(state.odds.first, 1);
      else if (style === "basic") p = best(state.odds.first, -1);
    }
    if (p < 0 || !state.odds[k][p]) p = best(state.odds[k], -1);
    if (p < 0) continue;
    let two = null;
    // 猜兩隻的開著時（決定 0277）：四位常客大約三場一次改押兩隻，連贏和照順序都會押。杰哥第二隻挑熱門的，其他三位隨手配。賠率高，押小一點
    if (NUM.casino.race.combo.on && state.odds.order && CAS_RACE_REGULARS.includes(id) && ctx.rnd() < 1 / 3) {
      let a = p, b = id === "v-jie" ? best(state.odds.first, -1) : (p + 1 + Math.floor(ctx.rnd() * 4)) % 5;
      if (b < 0 || b === a) b = (a + 1) % 5;
      const kind = ctx.rnd() < 0.5 ? "order" : "pair";
      if (kind === "pair" && a > b) [a, b] = [b, a];
      if (state.odds[kind][a][b]) { k = kind; p = a; two = { q: b }; mult = 0.3; }
    }
    const amt = npcCasTake(ctx.house, id, npcCasBet(n, ctx.house, ctx.day, mult));
    if (!amt) continue;
    const bet = { uid, name: s.name, npc: true, k, p, ...two, amt, m: casRaceCell(state.odds, { k, p, ...two }) };
    state.bets.push(bet); out.push(bet);
    casRaceSay(state, ctx, id, two ? "bet2" : "bet");
  }
  return out;
}
// 跑的時候（決定 0268）：沒押的旅客，一場最多一位丟一樣，在第 2 或第 3 段。幫自己挺的那隻丟抱枕；那隻到了就丟香蕉皮給跑最前面的。
// 用祕密種子抽，不動到決定結果的那一串。回 { id, uid, k, p } 或 null
export function casRaceNpcLive(state, ctx) {
  const C = NUM.casino.race, run = state.run, rnd = mulberry32(secretSeed(`${ctx.secret}|${state.race}|racelive`, casRaceDate(state.start)));
  if (rnd() >= C.npcThrowP || state.things.some(t => t.npc && t.beat != null)) return null;
  if (run.beats.length !== C.segBeats * (1 + Math.floor(rnd() * 2))) return null;
  const free = Object.keys(state.npcs).filter(id => !state.bets.some(b => b.uid === casRaceNpcUid(id)));
  if (!free.length) return null;
  const id = pick(free, rnd), uid = casRaceNpcUid(id), mine = state.votes[uid], on = [0, 1, 2, 3, 4].filter(p => !run.fin[p]);
  if (!on.length) return null;
  if (mine && !run.fin[mine.p]) return { id, uid, k: "pillow", p: mine.p };
  return { id, uid, k: "banana", p: on.reduce((a, p) => (run.pos[p] > run.pos[a] ? p : a), on[0]) };
}
// 這一場結束：阿偉記下自己押（加油）的那隻有沒有輸
export function casRaceNpcRemember(state, order) {
  const v = state.votes[casRaceNpcUid("v-wei")];
  if (v) state.mem["v-wei"] = { lost: v.p === order[0] ? null : v.p };
}
export const casRaceNpcFull = state => Object.keys(state.npcs).length >= NUM.casino.race.watchers;
