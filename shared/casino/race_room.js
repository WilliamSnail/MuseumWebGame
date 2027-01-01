// ================================================================
//  佩佩賽跑：全館那一場（純函式，決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第六節）。functions/casino/race.js 只管讀寫。
//  state 是一份文件，全部在裡面：這一場和下一場的條件、加油、丟的東西、注、跑的結果、旅客。
//  每個交易先叫 casRaceRoomAdvance（照時鐘補完：換場、凍結算賠率、抽結果、結算），再做動作。
//  ctx ＝ { wallets { uid: 錢包 }（state 裡有注、有加油的人都要先讀好）, house, day, secret, npcList, counters, rnd, save（動作那個人的存檔 profile，丟抱枕要）, saveDirty }
//  錢：注從錢包扣下以後先掛在 state 裡（對帳算桌上的錢）；第 4 步才結算：錢包拿回、差額進出莊家（來源 bj＝牌桌）。旅客的注下的當下就在莊家（跟牌桌一樣）。
//  押的時間過了才抽結果；給畫面的資料在那之前不會有結果。
// ================================================================
import { NUM, PILLOW_PARTS } from "../core/config.js";
import { CATS, allOpts, refPick, secretKey } from "../core/logic_base.js";
import { describePillow, isFree, taipeiDay } from "../core/logic.js";
import { casHouseMove, casCount } from "./book.js";
import { casPayAdd } from "./wallet.js";
import { casInSpent, casInUsed } from "../stock/in.js";
import { npcCasAccept, npcCasAsk, npcCasBlocked, npcCasChance, npcCasCool, npcCasCoolLeft, npcCasFix, npcCasInvitable, npcCasLine, npcCasPay, npcCasRefund, npcCasRoll, npcCasTop } from "./npc.js";
import { npcMvBack, npcMvBook, npcMvCancel, npcMvClear, npcMvComing, npcMvList, npcMvNo, npcMvOffWhy, npcMvShow, npcMvWait, npcMvWhere } from "./npc_move.js";
import { CAS_RACE_COMBOS, CAS_RACE_KINDS, casRaceHorses, casRaceStepAt, casRaceLen, casRaceSecs, casRaceTrack, casRaceBack, casRaceTableVer, casRaceBetNo, casRaceCap, casRaceCond, casRaceFull, casRaceMax, casRaceNet, casRacePlace, casRaceRunSec, casRaceAboutSec, casRaceSurgeDraw, casRaceSurgeEnd, casRaceSurgeFrom, casRaceReprice, casRaceRunNew, casRaceRunSeg, casRaceSettle, casRaceThrowNo, casRaceUp } from "./race.js";
import { casRaceFit, casRaceLand, casRaceLane, casRaceOdds, casRaceProbsAt } from "./race_odds.js";
import { casRaceSay, casRaceSayEnd, casRaceSayRun } from "./race_say.js";
import { casRaceYell, casRaceYellMine } from "./race_yell.js";
import { casRaceNpcBet, casRaceNpcCheer, casRaceNpcDrop, casRaceNpcFull, casRaceNpcLive, casRaceNpcMove, casRaceNpcRemember, casRaceNpcSit, casRaceNpcTidy, casRaceNpcUid } from "./race_npc.js";

const RACE_SEEN_MS = 30000, RACE_IDLE_MS = 3000, // 「他還在看」最多這麼久記一次
  RACE_AWAY_MS = 90000, RACE_NONCES = 20, RACE_COUNTDOWN_MS = 3000, RACE_CHAIN_MS = 5000, raceFive = f => [0, 1, 2, 3, 4].map(f);

export const casRaceRoomNew = () => ({ v: 1, rev: 0, race: null, cond: null, next: null, frozen: false, votes: {}, things: [], up: null, tie: false, was: null, odds: null, bets: [], run: null, settled: true,
  last: raceFive(() => []), say: [], sayN: 0, yells: {}, surge: null, surgeAt: null, recent: {}, looked: false, npcs: {}, npcDone: [], mem: {}, autoRace: null, who: {}, nonces: {}, lost: { day: null, n: 0 } });
// 現在在看的館友（90 秒內叫過）
export const casRaceWatching = (state, now) => Object.keys(state.who).filter(uid => now - state.who[uid].seen < RACE_AWAY_MS);
// 結算要碰到錢包的人（交易裡先讀好）
export const casRaceUids = state => [...new Set([...state.bets.filter(b => !b.npc).map(b => b.uid), ...Object.keys(state.votes).filter(uid => !state.votes[uid].npc)])];
// 這一次交易要鎖哪幾個錢包：要結算時（到了結算步、秒數表換版、或上一場沒結就換場）的押的和加油的人；押的那個人自己。其他時候不碰錢包
export function casRaceNeed(state, uid, act, now) {
<<<<<<< HEAD
  const at = casRaceAt(state, now), old = state.race != null && (state.rules || 1) !== CAS_RACE_RULES; // 別版規則收的注要整場退回，也要錢包
  const settle = !state.settled && state.race != null && (old || state.tt !== casRaceTableVer() || at.race !== state.race || at.step === "pay");
=======
  const at = casRaceAt(now), old = state.race != null && (state.rules || 1) !== CAS_RACE_RULES; // 別版規則收的注要整場退回，也要錢包
  const settle = !state.settled && state.race != null && (old || state.tt !== casRaceTableVer() || at.race !== state.race || (at.race === state.race && at.step === "pay"));
>>>>>>> origin/claude/賽馬鎖錢包
  return [...new Set([...(settle ? casRaceUids(state) : []), ...(uid && act === "bet" ? [uid] : [])])];
}
// 還沒結算的館友注（對帳算「桌上的錢」）
export const casRaceInplay = state => (!state || state.settled ? 0 : state.bets.reduce((a, b) => a + (b.npc ? 0 : b.amt), 0));
// 跨早上五點的那一場，賠多少算在開場那天
// 那一場自己記著幾點開始、四步各幾秒（決定 0270；沒記的是一輪 80 秒那時候開的）
const raceStartOf = state => (state.start !== undefined ? state.start : state.race * 80000), raceDay = state => taipeiDay(raceStartOf(state));
const raceSecs = state => state.sec || { cheer: 20, bet: 20, run: 25, pay: 15 };
// 現在是哪一場、哪一步（決定 0306）。場上那一場還沒走完就是它；走完了換下一場：剛走完（5 秒內有人碰）接著上一場的結束時間開，
// 斷掉很久、改過秒數或規則，就從現在開。號碼＝開場的秒數，只會變大（以前是天 × 1000 起算，一天超過 1000 場會撞到隔天）
export function casRaceAt(state, now) {
  const has = state.race != null, same = has && (state.rules || 1) === CAS_RACE_RULES && state.tt === casRaceTableVer();
  const end = has ? raceStartOf(state) + casRaceLen(raceSecs(state)) : 0;
  if (same && now < end) return casRaceStepAt(state.race, raceStartOf(state), raceSecs(state), now);
  const start = same && now - end < RACE_CHAIN_MS ? end : now, race = Math.max(has ? state.race + 1 : 0, Math.floor(start / 1000));
  const L = same && state.next ? state.next.L : casRaceTrack(race).L; // 下一場公開過了就照公開的
  return casRaceStepAt(race, start, casRaceSecs(L), now);
}
// ---------- 按好了就提早開跑（決定 0306） ----------
// state.ready＝{ step, by: { uid: true } }：只算看馬、押這兩步，換步就作廢。在場的人＝90 秒內有動靜的館友，旅客不用按
const raceReadyBy = (state, step) => (state.ready && state.ready.step === step ? state.ready.by : {});
export function casRaceReadyCount(state, step, now) {
  const here = casRaceWatching(state, now), by = raceReadyBy(state, step);
  return { n: here.filter(uid => by[uid]).length, of: here.length };
}
// 在場的人都按了、這一步還能提早結束
export function casRaceAllReady(state, now) {
  if (state.race == null) return false;
  const at = casRaceAt(state, now);
  if (at.race !== state.race || !(at.step === "cheer" ? !state.frozen : at.step === "bet" && state.frozen && !state.run && !state.settled)) return false;
  const c = casRaceReadyCount(state, at.step, now);
  return c.of > 0 && c.n === c.of;
}
// 把這一步改短到現在：看馬 → 馬上開始押；押 → 馬上進開跑倒數
function raceReadyCut(state, now) {
  const at = casRaceAt(state, now), sec = { ...raceSecs(state) }, used = (now - raceStartOf(state)) / 1000;
  sec[at.step] = Math.max(0, used - (at.step === "bet" ? sec.cheer : 0));
  state.sec = sec; state.ready = null;
}
// 場上的注是哪一版規則收的（能力、機率的算法）。改算法就加一：沒結算的注不能拿另一套抽，整場退回（上線、退版兩邊都是）
export const CAS_RACE_RULES = 4; // 2＝決定 0270 的隨機賽道和六項能力；3＝決定 0282 上坡跑得比較慢；4＝多了連贏、照順序（決定 0277）
// 退了的人，錢包記一筆 back（幾點退的）：十分鐘內打開畫面會看到一句說明
const RACE_BACK_MS = 600000;
function raceRefund(state, ctx, now) {
  for (const b of state.bets) {
    const w = b.npc ? null : ctx.wallets[b.uid];
    if (b.npc) npcCasRefund(ctx.house, b.uid.slice(4), b.amt);
    else if (!w) throw new Error("退注少了錢包"); // 寧可整筆交易失敗，也不能把人的注吃掉（要讀哪些看 casRaceNeed）
    else { w.chips += b.amt; w.raceLast = { race: state.race, net: 0, back: now }; }
  }
  ctx.house.hold = null;
  Object.assign(state, { bets: [], run: null, settled: true });
}
const raceLost = (state, day) => (state.lost.day === day ? state.lost.n : 0);
// 這一場的限額。自己先留起來的那一份（house.hold）不算在「別人用掉的」裡；旅客的注已經收在莊家裡、還沒定輸贏，先扣掉
export function casRaceRoomCap(state, house, day) {
  const held = state.settled ? 0 : state.bets.reduce((a, b) => a + (b.npc ? b.amt : 0), 0);
  return casRaceCap(Object.assign({}, house, { hold: null, bankroll: house.bankroll - held }), day, raceLost(state, raceDay(state)));
}

function raceRoll(state, at, ctx) {
  const { race } = at, kept = state.next && state.tt === casRaceTableVer() ? state.next : null, after = race + 1; // after 只是抽下一場賽道的種子
  state.cond = kept ? Object.assign(kept, { race }) : Object.assign(casRaceCond(ctx.rnd, race), { race });
  if (!kept) Object.assign(state.cond, casRaceFit(state.cond));
  state.next = casRaceCond(ctx.rnd, after);
  Object.assign(state.next, casRaceFit(state.next));
  Object.assign(state, { prev: state.race, ready: null, race, rules: CAS_RACE_RULES, tt: casRaceTableVer(), start: at.start, sec: at.sec, frozen: false, votes: {}, things: [], up: null, tie: false, odds: null, bets: [], run: null, settled: false, npcDone: [], say: [], yells: {}, surge: null, surgeAt: null, looked: false });
  state.was = casRaceOdds({ ...state.cond, up: null, things: [] });
}
// 算賠率以前做完所有會改變結果的事：加油抽籤、東西落在哪裡
function raceFreeze(state, ctx) {
  const u = casRaceUp(Object.values(state.votes), ctx.rnd);
  state.up = u.up; state.tie = u.tie;
  state.things = casRacePlace(state.cond.L, state.things, ctx.rnd);
  state.odds = casRaceOdds({ ...state.cond, up: state.up, things: state.things });
  state.frozen = true;
}
function raceSettle(state, ctx) {
  const order = state.run.order, rows = casRaceSettle(state.bets, order), npcs = {};
  let stake = 0, paid = 0, won = 0, lost = 0;
  for (const r of rows) {
    lost += r.pay - r.amt;
    if (r.npc) { const x = npcs[r.uid] || (npcs[r.uid] = { bet: 0, payout: 0 }); x.bet += r.amt; x.payout += r.pay; continue; }
    const w = ctx.wallets[r.uid];
    stake += r.amt; paid += r.pay;
    if (!w) throw new Error("結算少了錢包"); // 同上
    w.chips += r.pay;
    w.raceLast = { race: state.race, net: rows.filter(x => x.uid === r.uid).reduce((a, x) => a + x.pay - x.amt, 0) }; // 走開的人回來看得到上一場
    w.st.chipsMax = Math.max(w.st.chipsMax || 0, w.chips);
  }
  for (const uid of new Set(state.bets.filter(b => !b.npc).map(b => b.uid))) {
    const net = rows.filter(r => r.uid === uid).reduce((a, r) => a + r.pay - r.amt, 0);
    won += Math.max(0, net);
    ctx.wallets[uid].st.raceNet += net; // 每週榜單的賽馬王：只記帳；退回的注不走這裡
  }
  if (stake || paid) casHouseMove(ctx.house, "bj", stake - paid);
  if (won > 0) casPayAdd(ctx.house, ctx.day, won);
  for (const [uid, x] of Object.entries(npcs)) npcCasPay(ctx.house, ctx.day, uid.slice(4), x.bet, { payout: x.payout });
  if (state.bets.length) casCount(ctx.house, "raceRuns");
  const opened = raceDay(state);
  state.lost = { day: opened, n: raceLost(state, opened) + lost };
  ctx.house.hold = null;
  state.last = state.last.map((l, p) => [order.indexOf(p) + 1, ...l].slice(0, 5));
  for (const [uid, v] of Object.entries(state.votes)) { // 你幫牠加油過幾場、牠贏幾場（只給自己看）
    const w = v.npc ? null : ctx.wallets[uid];
    if (!w) continue;
    const f = w.raceFan || (w.raceFan = { n: [0, 0, 0, 0, 0], win: [0, 0, 0, 0, 0] });
    f.n[v.p]++; if (order[0] === v.p) f.win[v.p]++;
  }
  casRaceNpcRemember(state, order);
  casRaceSayEnd(state, ctx, rows);
  state.settled = true;
}
// ---------- 跑的時候丟東西（決定 0268） ----------
// 第 k 段什麼時候抽（也是丟進第 k 段的截止）：那一段開播前 lockSec 秒
const raceLockAt = (state, k) => { const C = NUM.casino.race; return raceRunStart(state) + k * C.segBeats * C.beatMs - C.lockSec * 1000; };
// 這壹次 tick 不用進交易：自己「在看」的記號還新，而且——看馬、押：這壹步已經開好（押：賠率出來了），${RACE_IDLE_MS / 1000} 秒內剛有人照時鐘補過（旅客的事最多晚這幾秒）；
// 跑：沒有到期的段；結算：結完了。伺服器用它決定要不要進交易（大家同壹刻催，不必都搶同壹份）
export function casRaceIdle(state, uid, nick, now) {
  if (casRaceAllReady(state, now)) return false;
  const at = casRaceAt(state, now), me = state.who && state.who[uid], run = state.run;
  if (at.race !== state.race || (state.rules || 1) !== CAS_RACE_RULES || state.tt !== casRaceTableVer() || !me || me.name !== nick || now - me.seen >= RACE_SEEN_MS) return false;
  if (at.step === "pay") return !!state.settled;
  if (at.step === "cheer" || at.step === "bet") {
    const ran = state.ran;
    return state.frozen === (at.step === "bet") && !run && !!ran && ran.step === at.step && now - ran.at >= 0 && now - ran.at < RACE_IDLE_MS;
  }
  if (!state.frozen || !run) return false;
  return !!run.order || now < raceLockAt(state, run.beats.length / NUM.casino.race.segBeats);
}
// 收下了、下一段開頭才落下的
const racePending = state => state.things.filter(t => t.beat === state.run.beats.length);
// 跑的時候丟一樣：收就改賠率、放上跑道；不收回原因（什麼都不動）。扣抱枕由呼叫的人在同一個交易裡做
function raceLive(state, ctx, uid, k, p, npc) {
  const run = state.run;
  if (state.bets.some(b => b.uid === uid)) return { reason: "你押了，這場不能丟。" };
  if (!run || run.order) return { reason: "來不及丟了。" };
  if (k !== "pillow" && k !== "banana") return { reason: "沒有這樣東西。" };
  if (!Number.isInteger(p) || p < 0 || p > 4) return { reason: "沒有這條跑道。" };
  const d = k === "pillow" ? 1 : -1, pending = racePending(state);
  if (state.things.some(t => t.beat != null && t.by === uid && t.d === d)) return { reason: k === "pillow" ? "跑的時候你丟過抱枕了。" : "跑的時候你丟過香蕉皮了。" };
  if (pending.some(t => t.p === p && t.d === d)) return { reason: k === "pillow" ? "這條跑道剛剛有人丟抱枕了。" : "這條跑道剛剛有人丟香蕉皮了。" };
  if (run.fin[p]) return { reason: "牠已經到了。" };
  const lane = casRaceLane(state.things, p);
  let x = run.pos[p], used = run.used[p];
  for (const t of pending) if (t.p === p) [x, used] = casRaceLand(x, t.d, lane, used);
  if (d < 0 && x <= 0) return { reason: "牠還在起跑線，踩不到。" };
  const thing = { p, at: null, d, by: uid, beat: run.beats.length };
  if (state.bets.length) {
    const c = { ...state.cond, up: state.up, things: state.things };
    const m = casRaceReprice(state.bets, casRaceProbsAt(c, run, pending), casRaceProbsAt(c, run, pending.concat(thing)), casRaceRoomCap(state, ctx.house, ctx.day));
    if (!m) return { reason: "這隻現在丟不得。" };
    state.bets.forEach((b, i) => { const n = m[i]; if (n.m !== b.m) { if (b.m0 === undefined) b.m0 = b.m; b.m = n.m; } if (n.x !== b.m || b.x !== undefined) b.x = n.x; });
    const human = state.bets.filter(b => !b.npc);
    if (human.length) ctx.house.hold = { day: ctx.house.hold ? ctx.house.hold.day : ctx.day, n: Math.max(0, ...casRaceNet(human)) };
  }
  if (npc) thing.npc = true;
  state.things.push(thing);
  return { thing };
}
// 喊過自己押的 p 的館友
const raceYellers = (state, p) => Object.keys(state.yells || {}).filter(uid => (state.yells[uid].on || []).includes(p)); // 猜兩隻的注兩隻都算自己押的
// 有人喊了：抽這一段以前把拍子定下來（在還沒送到畫面的拍子裡挑）。只定一次；沒中、來不及是 -1
function raceSurgePlace(state) {
  const at = state.surgeAt, L = state.cond.L;
  if (!state.surge || !at) return;
  for (let p = 0; p < 5; p++) {
    if (at[p] !== null || !raceYellers(state, p).length) continue;
    const lo = casRaceSurgeFrom(L, state.run.beats.length), u = state.surge[p];
    at[p] = u === null || lo === null ? -1 : lo + Math.floor(u * (casRaceSurgeEnd(L) - lo));
  }
}
// 喊了還有機會衝的：自己押的、還沒有人替牠喊過、路還夠長。不看抽中沒有（不能洩漏）
function raceSurgeCan(state, uid) {
  if ((state.run && state.run.order) || casRaceSurgeFrom(state.cond.L, state.run ? state.run.beats.length : 0) === null) return [];
  return [...new Set(state.bets.filter(b => b.uid === uid).flatMap(casRaceHorses))].filter(p => !raceYellers(state, p).length);
}
// 鈕上要講清楚：done＝我自己喊過（算數了）的馬；by＝我押的馬被別人先喊了 { 馬: 那個人的名字 }
function raceYelled(state, uid) {
  const done = ((state.yells || {})[uid] || {}).on || [], by = {};
  for (const p of state.bets.filter(b => b.uid === uid).flatMap(casRaceHorses)) {
    if (done.includes(p)) continue;
    const first = raceYellers(state, p).find(u => u !== uid), who = first && state.bets.find(x => x.uid === first);
    if (who) by[p] = who.name;
  }
  return { done: done.slice(), by };
}
// 把過了截止的段照順序抽出來；all＝結算了，剩下的全部抽完
function raceRunTo(state, ctx, now, all) {
  if (!state.run) {
    state.run = casRaceRunNew({ ...state.cond, up: state.up, things: state.things });
    state.surge = casRaceSurgeDraw(state.bets.filter(b => !b.npc).flatMap(casRaceHorses), ctx.rnd);
    state.surgeAt = [null, null, null, null, null];
  }
  const run = state.run, c = { ...state.cond, up: state.up, things: state.things };
  while (!run.order && (all || now >= raceLockAt(state, run.beats.length / NUM.casino.race.segBeats))) {
    const from = run.beats.length, npc = casRaceNpcLive(state, ctx);
    if (npc && !raceLive(state, ctx, npc.uid, npc.k, npc.p, true).reason) casRaceSay(state, ctx, npc.id, npc.k === "pillow" ? "tosspillow" : "tossbanana", from);
    raceSurgePlace(state);
    casRaceRunSeg(c, run, racePending(state), ctx.rnd, state.surgeAt);
    for (const s of run.surge || []) if (!s.by) s.by = raceYellers(state, s.p); // 只記衝的那一刻喊過的人
    casRaceSayRun(state, ctx, from);
  }
}
// 這一場走到現在該做的事
function raceCatchUp(state, ctx, step, now) {
  if (step === "cheer") return;
  if (!state.frozen) raceFreeze(state, ctx);
  if (step === "bet") return;
  if (!state.settled) raceRunTo(state, ctx, now, step === "pay");
  if (step === "pay" && !state.settled) raceSettle(state, ctx);
}
// 照時鐘補完。回傳有沒有改到
export function casRaceRoomAdvance(state, ctx, now) {
  // other＝注是別版規則收的（退回）；moved＝改過秒數或長度（照常結掉、換場）
  const other = state.race != null && (state.rules || 1) !== CAS_RACE_RULES, moved = state.race != null && state.tt !== casRaceTableVer();
  const snap = () => JSON.stringify([state.race, state.sec, state.frozen, state.run && state.run.beats.length, state.settled, Object.keys(state.npcs), Object.keys(state.votes).length, state.bets.length]);
  const before = snap();
  let at = casRaceAt(state, now);
  if (other) { if (!state.settled) raceRefund(state, ctx, now); state.next = null; }
  if (state.race !== at.race) {
    if (state.race != null && !state.settled) raceCatchUp(state, ctx, "pay", now); // 上一場沒有人碰：先結掉（只結一次）
    if (other || moved) state.next = null;
    raceRoll(state, at, ctx);
  }
  raceStepDo(state, ctx, at, now);
  // 這一步的事做完（旅客也加油、下完注了）才看大家是不是都好了
  if (casRaceAllReady(state, now)) { raceReadyCut(state, now); raceStepDo(state, ctx, casRaceAt(state, now), now); }
  return before !== snap();
}
// 走到這一步該做的事
function raceStepDo(state, ctx, at, now) {
  // 看馬、押兩步記壹下「剛補過」（casRaceIdle 用）；還新的不重寫
  if (((at.step === "cheer" && !state.frozen) || (at.step === "bet" && !state.run && !state.settled)) && !(state.ran && state.ran.step === at.step && now - state.ran.at < RACE_IDLE_MS)) state.ran = { step: at.step, at: now };
  const watching = casRaceWatching(state, now).length > 0;
  if (at.step === "cheer" && !state.frozen) { casRaceNpcTidy(state, ctx, now, watching); if (watching) { casRaceNpcDrop(state, ctx, now); casRaceNpcCheer(state, ctx); } }
  raceCatchUp(state, ctx, at.step, now);
  casRaceNpcMove(state, ctx, now, casRaceWatching(state, now)); // 別桌約走的、走過來的：押之前先處理
  if (at.step === "bet" && !state.run && !state.settled) casRaceNpcBet(state, ctx);
}

export function casRacePillowKey(key) {
  if (typeof key !== "string" || key.length > 120) return false;
  const v = key.split("|"), ref = v.slice(PILLOW_PARTS.length).join("|");
  if (v.length <= PILLOW_PARTS.length || !PILLOW_PARTS.every((c, i) => c.options.some(o => o.name === v[i]))) return false;
  if (!ref) return true;
  const print = /^[pf]:/.test(ref) && refPick(ref);
  return !!print && CATS.every(c => allOpts(c).includes(print.pick[c]));
}
// 丟得出去的抱枕：擺在展台（或每週特展）上的那一個不能丟
export function casRacePillows(P) {
  if (!P || isFree(P)) return [];
  // 只認抱枕的 key
  const shown = key => [].concat(P.hall || [], (P.weekly && P.weekly.slots) || []).filter(s => s && s.kind === "pillow" && s.key === key).length;
  return Object.keys(P.pillows || {}).filter(casRacePillowKey).map(key => ({ key, name: describePillow(key).title, n: Math.floor(+P.pillows[key] || 0) - (shown(key) ? 1 : 0) })).filter(x => x.n > 0);
}

// ---------- 動作 ----------
const raceNo = (reason, code) => (code ? { ok: false, reason, code } : { ok: false, reason });
// 跑的時候丟不進去分兩種（畫面用）：late＝來不及了；no＝這樣丟不得。哪一種抱枕都沒扣
const raceLate = why => why === "來不及丟了。" || why === "這一場已經過了。";
const raceStepNo = (state, d, at, step) => (d.race !== state.race || at.race !== state.race ? "這一場已經過了。" : at.step !== step ? (step === "cheer" ? "現在不能加油、丟東西了。" : "現在不是押的時間。") : null);
function raceAct(state, ctx, uid, nick, d, now) {
  const at = casRaceAt(state, now), w = ctx && ctx.wallets[uid], act = String(d.act || ""); // ctx 沒有＝casRaceRoomLight
  if (act === "leave") { delete state.who[uid]; return { ok: true }; }
  if (act === "look" || act === "tick") return { ok: true };
  if (act === "ready") { // 好了／取消。只記在場子上，往前走是下一次完整交易的事
    const step = d.step === "bet" ? "bet" : "cheer", why = raceStepNo(state, d, at, step) || (step === "bet" ? (!state.frozen ? "賠率還沒出來。" : state.run || state.settled ? "已經要開跑了。" : null) : state.frozen ? "已經開始押了。" : null);
    if (why) return raceNo(why);
    const by = { ...raceReadyBy(state, step) };
    if ((d.on !== false) === !!by[uid]) return { ok: true, again: true }; // 沒有變：不寫
    if (d.on === false) delete by[uid]; else by[uid] = true;
    state.ready = { step, by };
    return { ok: true };
  }
  if (act === "cheer") {
    const why = raceStepNo(state, d, at, "cheer") || (state.frozen ? "現在不能加油了。" : null);
    if (why) return raceNo(why);
    if (d.p === null) delete state.votes[uid];
    else if (Number.isInteger(d.p) && d.p >= 0 && d.p < 5) state.votes[uid] = { p: d.p, npc: false, name: nick };
    else return raceNo("沒有這隻。");
    return { ok: true };
  }
  if (act === "throw") {
    const live = at.step === "run", why = live || at.step === "pay" ? (d.race !== state.race || at.race !== state.race ? "這一場已經過了。" : live ? null : "來不及丟了。")
      : raceStepNo(state, d, at, "cheer") || (state.frozen ? "現在不能丟了。" : casRaceThrowNo(state.things, uid, d.k, d.p, false));
    if (why) return raceNo(why, raceLate(why) ? "late" : undefined);
    const pillow = d.k === "pillow", P = ctx.save;
    if (pillow && !casRacePillows(P).some(x => x.key === d.key)) return raceNo("沒有這個抱枕可以丟。去抱枕部做一個。");
    let thing;
    if (live) { const r = raceLive(state, ctx, uid, d.k, d.p, false); if (r.reason) return raceNo(r.reason, raceLate(r.reason) ? "late" : "no"); thing = r.thing; }
    else state.things.push(thing = { p: d.p, at: null, d: pillow ? 1 : -1, by: uid });
    if (pillow) { // 收下了才扣，同一個交易
      P.pillows[d.key] -= 1; if (!(P.pillows[d.key] > 0)) delete P.pillows[d.key];
      ctx.saveDirty = true; thing.key = d.key;
    }
    return live ? { ok: true, beat: thing.beat } : { ok: true };
  }
  if (act === "yell") {
    const why = d.race !== state.race || at.race !== state.race ? "這一場已經過了。" : at.step !== "run" ? "跑的時候才能喊。" : null;
    return why ? raceNo(why) : casRaceYell(state, uid, d.p, d.i, now);
  }
  if (act === "bet") {
    const why = raceStepNo(state, d, at, "bet") || (!state.frozen ? "賠率還沒出來。" : state.run || state.settled ? "這一場的押注已經收了。" : null);
    if (why) return raceNo(why);
    const cap = casRaceRoomCap(state, ctx.house, ctx.day), r = casRaceBetNo(state.bets, uid, d.k, d.p, d.amt, state.odds, cap, w.chips, d.q);
    if (!r.ok) return r;
    w.chips -= r.amt;
    state.bets.push(Object.assign({ uid, name: nick, npc: false, k: d.k, p: r.p, amt: r.amt, m: r.m }, r.q === undefined ? null : { q: r.q }));
    ctx.house.hold = { day: ctx.day, n: Math.max(0, ...casRaceNet(state.bets.filter(b => !b.npc))) }; // 沒結算的先從莊家今天賠得起的額度留起來
    casInUsed(w, ctx.house, "bj", ctx.day); casInSpent(w, ctx.house, "bj", ctx.day, r.amt);
    return { ok: true };
  }
  if (act === "npcWho") {
    const seated = id => state.npcs[id], where = id => npcMvWhere(ctx.house, id, now, "race", "race");
    const free = raceNpcRoom(state, ctx, now) ? npcCasInvitable(ctx.house, ctx.day, now, ctx.secret, ctx.npcList, ctx.counters).filter(x => ["free", "stale", "here"].includes(where(x.id))).concat(npcMvList(ctx.house, ctx.day, now, ctx.npcList, "race", "race", ctx.secret, ctx.counters)) : [];
    const can = new Set(free.map(x => x.id)), off = npcCasBlocked(ctx.house, ctx.day, now, ctx.secret, ctx.npcList, ctx.counters).filter(x => !can.has(x.id)).map(x => npcMvOffWhy(ctx.house, x, now, "race", "race"));
    return { ok: true, list: free.filter(x => !seated(x.id)), off: off.filter(x => !seated(x.id)) };
  }
  if (act === "npcInvite") {
    const id = String(d.id || ""), n = (ctx.npcList || []).find(x => x && x.id === id);
    if (!n || state.npcs[id]) return raceNo(n ? "他已經在跑道邊了。" : "找不到這個人。");
    if (!raceNpcRoom(state, ctx, now)) return raceNo("跑道邊站滿了，等有人走。");
    const where = npcMvWhere(ctx.house, id, now, "race", "race"), far = where === "table" || where === "stale", no = npcMvNo(ctx.house, id, now, where);
    if (no) return raceNo(no);
    if (npcCasCoolLeft(ctx.house, ctx.day, uid, id, now) > 0) return raceNo("他剛剛才說不要，等一下再問。");
    if (!far) npcCasTop(ctx.house, n); // 別桌的：籌碼還在那邊，到了再補
    const movable = where === "table" ? npcMvList(ctx.house, ctx.day, now, ctx.npcList, "race", "race", ctx.secret, ctx.counters) : npcCasInvitable(ctx.house, ctx.day, now, ctx.secret, ctx.npcList, ctx.counters);
    if (!movable.some(x => x.id === id)) return raceNo("他現在不在館裡，或今天不想玩了。");
    const chance = npcCasChance(ctx.house, ctx.day, n, ctx.counters), ask = npcCasAsk(ctx.house, ctx.day, id), accepted = npcCasRoll(ctx.secret, ctx.day, uid, id, ask) < chance;
    const line = npcCasLine(n, accepted ? "accept" : "refuse", secretKey(`${ctx.secret}|${ctx.day}|${id}|race|${ask}`, ctx.day));
    if (accepted && far) { // 約好：原桌放了人，跑道邊下一次動作才站過來
      npcMvBook(ctx.house, ctx.day, id, now, "race", "race", uid);
      state.coming = npcMvShow(ctx.house, now, "race", "race", ctx.npcList);
      return { ok: true, invite: { accepted, coming: true, name: n.name, line: "好，我這邊完了就過去。" } };
    }
    if (accepted) casRaceNpcSit(state, ctx, n, uid, now);
    else npcCasCool(ctx.house, ctx.day, uid, id, now);
    return { ok: true, invite: { accepted, name: n.name, line } };
  }
  if (act === "npcCancel") {
    const id = String(d.npc || ""), w = npcMvWait(ctx.house, id, now);
    if (!npcMvCancel(ctx.house, id, now, "race", "race", uid)) return raceNo("沒有在等他了");
    npcMvBack(ctx, w);
    const list = npcMvShow(ctx.house, now, "race", "race", ctx.npcList);
    if (list.length) state.coming = list; else delete state.coming;
    return { ok: true };
  }
  return raceNo("不認得的動作。");
}
// 跑道邊還站不站得下：約了還沒到的也佔位子
const raceNpcRoom = (state, ctx, now) => Object.keys(state.npcs).length + npcMvComing(ctx.house, now, "race", "race").length < NUM.casino.race.watchers;
// 一個館友的一個動作（交易裡叫這支）：先記他在看（旅客看有沒有人在看）、照時鐘補完、再做動作。同一個 nonce 重送只算一次（回上次的結果）
export function casRaceRoomStep(state, ctx, uid, nick, d, now) {
  const was = state.who[uid];
  if (d.act === "leave") delete state.who[uid];
  else if (!was || now - was.seen >= RACE_SEEN_MS || was.name !== nick) state.who[uid] = { name: nick, seen: now };
  casRaceRoomAdvance(state, ctx, now);
  if (d.act === "leave" && !casRaceWatching(state, now).length) casRaceNpcTidy(state, ctx, now, false); // 最後一位館友走了，旅客當下就走
  if (d.act === "leave" && ctx.house.npcCas && npcMvClear(ctx.house, now, "race", "race", uid)) delete state.coming; // 約人的走了：他約的取消
  npcCasFix(ctx.house, ctx.day);
  const nonce = typeof d.nonce === "string" ? d.nonce.slice(0, 40) : "", seen = state.nonces[uid] || [], old = nonce && seen.find(x => x.id === nonce);
  if (old) return Object.assign({ again: true }, old.r);
  const r = raceAct(state, ctx, uid, nick, d, now);
  if (nonce && ["cheer", "throw", "bet", "npcInvite"].includes(d.act)) state.nonces[uid] = seen.concat({ id: nonce, r }).slice(-RACE_NONCES);
  return r;
}

// 只動場子的動作（喊加油這種）：不需要任何人的錢包和莊家，交易只讀、只寫場子。
// 列在這裡的動作，raceAct 那一段只能用 state、at。場子不往前走（往下走是催的事）。
export const RACE_LIGHT = ["yell", "ready"];
export function casRaceRoomLight(state, uid, nick, d, now) {
  if (state.race == null || (state.rules || 1) !== CAS_RACE_RULES) return { ok: false, reason: "這一場已經過了。" };
  const nonce = typeof d.nonce === "string" ? d.nonce.slice(0, 40) : "", seen = state.nonces[uid] || [], old = nonce && seen.find(x => x.id === nonce);
  if (old) return Object.assign({ again: true }, old.r); // 重送只算一次
  const r = raceAct(state, null, uid, nick, d, now);
  if (r.ok === false) return r; // 沒收：場子一個字都不動
  if (nonce) state.nonces[uid] = seen.concat({ id: nonce, r }).slice(-RACE_NONCES);
  const was = state.who[uid];
  if (!was || now - was.seen >= RACE_SEEN_MS || was.name !== nick) state.who[uid] = { name: nick, seen: now };
  return r;
}
// 場子有沒有落後時鐘（時間到了下一步、下一段，還沒人催）。落後的時候，公開那份會拿現在的步驟配舊的場子，不能推
export function casRaceLags(state, now) {
  const at = casRaceAt(state, now);
  if (at.race !== state.race || state.tt !== casRaceTableVer()) return true;
  if (at.step === "cheer") return false;
  if (!state.frozen) return true;
  if (at.step === "bet") return false;
  if (at.step === "pay") return !state.settled;
  return !state.run || (!state.run.order && now >= raceLockAt(state, state.run.beats.length / NUM.casino.race.segBeats));
}

// ---------- 一次只讓一個改場子 ----------
// 好幾個人、好幾台伺服器同時叫：誰拿到號碼牌（raceView/lock）誰進交易，別的等。伺服器和測試共用這兩支。
export const RACE_LOCK_MS = 6000; // 號碼牌最久拿多久（拿了的人當掉，別人接手）
// RTDB 交易用：cur＝現在掛著的牌。別人的還沒過期回 undefined（不改）
export const casRaceLockTake = (cur, id, now) => (cur && cur.id !== id && now - cur.t < RACE_LOCK_MS ? undefined : { id, t: now });
// d：idle() 沒事要做就回東西；take() 拿到牌回 true；free() 還牌；run() 進交易；sleep()、now()。
// must（押、丟、加油、開畫面這些）：等到底，等太久也照做。不是 must（催）：沒事就走；等太久回 null，不做、不重試（別人做完會推給大家）。
export async function casRaceTurn(d, must, waitMs = 5000) {
  const end = d.now() + waitMs;
  for (;;) {
    if (!must) { const got = await d.idle().catch(() => null); if (got) return got; }
    const mine = await d.take().catch(() => null);
    if (mine === null) return d.run(); // 牌子壞了：照舊直接做
    if (mine) {
      try {
        const got = must ? null : await d.idle().catch(() => null); // 拿到牌以前別人可能剛做完
        return got || (await d.run());
      } finally { await d.free().catch(() => {}); }
    }
    if (d.now() >= end) return must ? d.run() : null;
    await d.sleep();
  }
}
// 同一個 nonce 重送只算一次，所以帶 nonce 的動作丟了例外可以再做一次：做過了就拿到上次的結果。fatal(e)＝本來就該丟給畫面的
export async function casRaceTwice(fn, nonce, fatal) {
  try { return await fn(); } catch (e) { if (!nonce || fatal(e)) throw e; return fn(); }
}

// ---------- 給畫面看的（第六節的兩份） ----------
// 用這個時間算出來的畫面有沒有落後狀態（落後的不推）
export function casRaceBehind(state, now) {
  const at = casRaceAt(state, now), early = at.step === "cheer" || at.step === "bet";
  if (state.race != null && now < raceStartOf(state)) return true; // 用換場以前的時間算的
  return (at.race === state.race && ((state.frozen && at.step === "cheer") || (!!state.run && early) || (state.settled && at.step !== "pay")));
}
// 公開那份要不要跳過：現在掛著的比較新，或一模一樣
export function casRacePubSkip(cur, view) {
  if (!cur || cur.r < view.r) return false;
  if (cur.r > view.r) return true;
  return JSON.parse(cur.j).until > view.until || cur.j === JSON.stringify(view);
}
export function casRaceRoomView(state, house, day, now) {
  const at = casRaceAt(state, now), open = state.frozen && at.step !== "cheer", shown = !!state.run && (at.step === "run" || at.step === "pay"), paid = at.step === "pay" && state.settled;
  const pepe = form => raceFive(p => ({ form: form[p], last: state.last[p] }));
  const people = {};
  for (const [uid, x] of Object.entries(state.who)) if (now - x.seen < RACE_AWAY_MS) people[uid] = { uid, name: x.name, npc: false, away: false };
  for (const b of state.bets) if (!people[b.uid]) people[b.uid] = { uid: b.uid, name: b.name, npc: !!b.npc, away: !b.npc };
  for (const [uid, v] of Object.entries(state.votes)) if (!people[uid]) people[uid] = { uid, name: v.name, npc: !!v.npc, away: !v.npc };
  for (const [id, s] of Object.entries(state.npcs)) if (!people[casRaceNpcUid(id)]) people[casRaceNpcUid(id)] = { uid: casRaceNpcUid(id), name: s.name, npc: true, away: false };
  const rows = paid ? casRaceSettle(state.bets, state.run.order) : [];
  const who = Object.values(people).map(x => Object.assign(x, { cheer: state.votes[x.uid] ? state.votes[x.uid].p : null,
    bets: shown ? state.bets.filter(b => b.uid === x.uid).map(raceBetView) : [],
    net: paid && state.bets.some(b => b.uid === x.uid) ? rows.filter(r => r.uid === x.uid).reduce((a, r) => a + r.pay - r.amt, 0) : null }));
  const cap = casRaceRoomCap(state, house, day);
  return { r: state.rev, race: state.race, prev: state.prev, start: raceStartOf(state), ready: casRaceReadyCount(state, at.step, now), step: at.step, until: at.until, ...raceTrackView(state.cond), wax: state.cond.wax, runSec: raceSecs(state).run, next: { ...raceTrackView(state.next), wax: state.next.wax, pepe: pepe(state.next.form) },
    pepe: pepe(state.cond.form), was: state.was, odds: open ? state.odds : null, cheered: casRaceUp(Object.values(state.votes), () => 0).cheered, up: open ? state.up : null, tie: open ? state.tie : false,
    things: state.things.map(t => Object.assign({ p: t.p, at: open ? t.at : null, d: t.d, by: t.by }, t.key ? { key: t.key } : {}, t.beat != null ? { beat: t.beat } : {})),
    who, full: open ? casRaceFull(state.bets, state.odds, cap) : { first: raceFive(() => false), two: raceFive(() => false) },
    run: shown ? { start: raceRunStart(state), beatMs: state.run.beatMs, beats: state.run.beats, seg: NUM.casino.race.segBeats,
      next: state.run.order ? null : raceLockAt(state, state.run.beats.length / NUM.casino.race.segBeats), order: state.run.order, close: state.run.close, tie: state.run.tie, surge: state.run.surge || [], back: state.run.order ? casRaceBack(state.run) : null } : null,
    small: cap.small === true, coming: (state.coming || []).map(x => ({ id: x.id, name: x.name, host: x.host, until: x.until })), say: state.say.map(({ n, uid, text, at, part, name }) => (part === "yell" ? { n, uid, text, at, yell: true } : { n, uid, text, at, ...(name ? { name } : {}) })) };
}
// 賽道給畫面的部分：幾格、種子和版本（畫面自己用 casTrackMake 做出同一條）、誰吃香、跑那一步幾秒
const raceTrackView = c => (c.track === undefined ? { L: c.L } : { L: c.L, track: c.track, ver: c.ver, fav: c.fav || [], bad: c.bad || [], runSec: casRaceRunSec(c.L), aboutSec: casRaceAboutSec(c.L) });
// 一注給畫面看的樣子；猜兩隻的多一個 q，改過賠率的多一個 m0（押的時候的）
const raceBetView = ({ k, p, q, amt, m, m0 }) => Object.assign({ k, p, amt, m }, q === undefined ? null : { q }, m0 === undefined ? null : { m0 });
// 第一拍開始的時間：第 3 步開始後倒數三秒
function raceRunStart(state) {
  const S = raceSecs(state);
  return raceStartOf(state) + Math.round(S.cheer * 1000) + Math.round(S.bet * 1000) + RACE_COUNTDOWN_MS;
}
// 自己的那一份。P 沒給（別人結算時順便更新的）就不寫 pillows，伺服器留著原本的
export function casRaceRoomMine(state, house, day, uid, w, P, now) {
  const at = casRaceAt(state, now), open = state.frozen && at.step !== "cheer", cap = casRaceRoomCap(state, house, day);
  const mineBets = state.bets.filter(b => b.uid === uid), by = (d, live) => state.things.some(t => t.by === uid && t.d === d && (t.beat != null) === live);
  const fan = (w && w.raceFan) || { n: [0, 0, 0, 0, 0], win: [0, 0, 0, 0, 0] };
  const can = (k, p, m, q) => (open && at.step === "bet" ? casRaceMax(state.bets, uid, k, p, m, cap, q) : 0);
  const max = Object.fromEntries(CAS_RACE_KINDS.map(k => [k, raceFive(p => can(k, p, open && state.odds[k][p]))]));
  if (open) for (const k of CAS_RACE_COMBOS) if (state.odds[k]) max[k] = raceFive(p => raceFive(q => can(k, p, state.odds[k][p][q], q)));
  const mine = { race: state.race, ready: !!raceReadyBy(state, at.step)[uid], cheer: state.votes[uid] ? state.votes[uid].p : null, threw: { pillow: by(1, false), banana: by(-1, false) }, live: { pillow: by(1, true), banana: by(-1, true) }, bets: mineBets.map(raceBetView), max,
    fan: raceFive(p => ({ n: fan.n[p], win: fan.win[p] })),
    net: at.step === "pay" && state.settled && mineBets.length ? casRaceSettle(mineBets, state.run.order).reduce((a, r) => a + r.pay - r.amt, 0) : null, chips: w ? w.chips : 0,
    lastNet: w && w.raceLast && (w.raceLast.back ? now - w.raceLast.back < RACE_BACK_MS : w.raceLast.race !== state.race) ? Object.assign({ race: w.raceLast.race, net: w.raceLast.net }, w.raceLast.back ? { back: true } : null) : null };
  mine.yell = casRaceYellMine(state, uid);
  if (at.step === "run" && state.cond && state.race === at.race) Object.assign(mine.yell, { can: raceSurgeCan(state, uid) }, raceYelled(state, uid));
  if (P) mine.pillows = casRacePillows(P);
  return mine;
}
