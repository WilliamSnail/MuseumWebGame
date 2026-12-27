// ================================================================
//  佩佩賽跑的規則（純函式，決定 0265，docs/規劃/多人/佩佩賽跑規劃.md）。還沒開（NUM.casino.race.on）。
//  時間、這一場的條件、加油和丟東西、跑的結果、下注限額和結算。機率和賠率在 race_odds.js。
//  全館同一個時間只有一場：第幾場、現在哪一步都照時鐘算。亂數由呼叫的人給（rnd：0～1），伺服器用 cryptoRng。
//  注的格式 bets：[{ uid, k: "first"|"two"|"pair"|"order", p 哪一隻, q 第二隻（只有 pair、order 有；pair 小的在前）, amt, m 賠率, npc }]。「誰第一 × 誰第二」20 種都看過，限額照最壞的那種。
// ================================================================
import { NUM } from "../core/config.js";
import { casRaceEff, casRaceSlow, casRaceCells, casRaceKey, casRaceLand, casRaceLane, casRaceStepP } from "./race_odds.js";
import { CAS_TRACK_VER } from "./race_track.js";
import { hashStr, mulberry32 } from "../core/logic_base.js";
import { casSbPay, casSbTop } from "./side_bets.js";
import { casPayLeft } from "./wallet.js";

export const CAS_RACE_STEPS = ["cheer", "bet", "run", "pay"];
export const CAS_RACE_KINDS = ["first", "two"];
// 猜兩隻的（決定 0277）：pair 連贏（順序不管）、order 照順序。NUM.casino.race.combo.on 關著就不收
export const CAS_RACE_COMBOS = ["pair", "order"];
// 一注挺哪幾隻；一注在機率、賠率、額度表裡的那一格
export const casRaceHorses = b => (b.q === undefined ? [b.p] : [b.p, b.q]);
export const casRaceCell = (table, b) => (b.q === undefined ? table[b.k][b.p] : table[b.k][b.p][b.q]);
const raceTop = k => (CAS_RACE_COMBOS.includes(k) ? NUM.casino.race.combo.top[k] : NUM.casino.race.top);
const raceRi = (rnd, n) => Math.floor(rnd() * n);
// ---------- 賽道和時間表（決定 0270） ----------
// 第 race 場的賽道：種子和幾格都只看場次號碼，誰算都一樣；跟抽輸贏的亂數（伺服器的）沒有關係
export function casRaceTrack(race) {
  const C = NUM.casino.race, r = mulberry32(hashStr("賽道|" + race));
  return { track: Math.floor(r() * 4294967296), ver: CAS_TRACK_VER, L: C.Lmin + Math.floor(r() * (C.Lmax - C.Lmin + 1)) };
}
// 跑的那一步幾秒：只看賽道多長，不能看結果（不然秒數會先洩漏輸贏）
export const casRaceRunSec = L => Math.ceil(NUM.casino.race.runBase + NUM.casino.race.runPerCell * L);
// 給玩家看的「大約跑幾秒」（開閘到第三名衝線）。casRaceRunSec 是「跑」整步的長度（含倒數、重看、等領獎），不要拿來寫給玩家
export const casRaceAboutSec = L => Math.round(NUM.casino.race.about.base + NUM.casino.race.about.perCell * L);
const casRaceSecs = L => { const S = NUM.casino.race.stepSec; return { cheer: S.cheer, bet: S.bet, run: casRaceRunSec(L), pay: S.pay }; };
const secSum = s => CAS_RACE_STEPS.reduce((a, k) => a + s[k], 0) * 1000;
const RACE_DAY = 86400000, RACE_PER_DAY = 1000;
// 一天的時間表：從 00:00 UTC（台灣早上八點）一場接一場排。場次號碼＝第幾天 × 1000 ＋ 當天第幾場。
// 剩下不夠再排一場的時間，加在當天最後一場的看馬那一步
let dayCache = null;
// 時間表的版本：排場次用到的數字。場上狀態記著，改了就知道號碼重排過
export const casRaceTableVer = () => JSON.stringify([NUM.casino.race.stepSec, NUM.casino.race.runBase, NUM.casino.race.runPerCell, NUM.casino.race.Lmin, NUM.casino.race.Lmax]);
function casRaceDayPlan(day) {
  const key = day + "|" + casRaceTableVer();
  if (dayCache && dayCache.key === key) return dayCache.list;
  const list = [], end = (day + 1) * RACE_DAY, most = secSum(casRaceSecs(NUM.casino.race.Lmax));
  for (let start = day * RACE_DAY; start < end;) {
    const race = day * RACE_PER_DAY + list.length, sec = casRaceSecs(casRaceTrack(race).L);
    if (start + secSum(sec) + most > end) sec.cheer += Math.floor((end - start - secSum(sec)) / 1000);
    list.push({ race, start, sec });
    start += secSum(sec);
  }
  dayCache = { key, list };
  return list;
}
// 這一場是哪一個遊戲日。場次從台灣早上八點起算，跟 UTC 日期一樣
export const casRaceDate = race => new Date(Math.floor(race / RACE_PER_DAY) * RACE_DAY).toISOString().slice(0, 10);
// 下一場的號碼
export function casRaceNext(race) {
  const day = Math.floor(race / RACE_PER_DAY), last = casRaceDayPlan(day).length - 1;
  return race % RACE_PER_DAY < last ? race + 1 : (day + 1) * RACE_PER_DAY;
}
// 現在是第幾場、哪一步：{ race, step, start 這一場開始, until 這一步結束, sec 這一場四步各幾秒 }（毫秒、秒）
export function casRaceAt(now) {
  const list = casRaceDayPlan(Math.floor(now / RACE_DAY));
  let lo = 0, hi = list.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (list[m].start <= now) lo = m; else hi = m - 1; }
  const { race, start, sec } = list[lo];
  let end = start;
  for (const step of CAS_RACE_STEPS) { end += sec[step] * 1000; if (now < end) return { race, step, start, until: end, sec }; }
  return { race, step: "pay", start, until: end, sec };
}

// 這一場的長度、地板、五隻的狀態（下一場的在這一場開始時就抽好、公開）
export function casRaceCond(rnd, race = raceRi(rnd, 1e9)) {
  const C = NUM.casino.race, sum = C.formW.reduce((a, b) => a + b, 0);
  const form = () => { let x = rnd() * sum, f = 0; while (f < C.formW.length - 1 && x >= C.formW[f]) x -= C.formW[f++]; return f; };
  return { ...casRaceTrack(race), wax: rnd() < 0.5, form: [0, 1, 2, 3, 4].map(form) };
}

// 加油：votes [{ p, npc }]。館友一人兩票、旅客一票；最多票的那隻起跑多一格，同票抽一隻。回傳 { cheered: [五個票數], up, tie }
export function casRaceUp(votes, rnd) {
  const C = NUM.casino.race, cheered = [0, 0, 0, 0, 0];
  for (const v of votes || []) if (v.p >= 0 && v.p < 5) cheered[v.p] += v.npc ? C.votes.npc : C.votes.human;
  const top = Math.max(...cheered), best = [0, 1, 2, 3, 4].filter(i => cheered[i] === top);
  return { cheered, up: top ? best[raceRi(rnd, best.length)] : null, tie: top > 0 && best.length > 1 };
}

// 能不能丟（抱枕、香蕉皮）：一人一場每樣一個；一條跑道每樣一個，先到的算；旅客的抱枕全部加起來最多一個。回傳原因或 null
export function casRaceThrowNo(things, uid, k, p, npc) {
  if (k !== "pillow" && k !== "banana") return "沒有這樣東西。";
  if (!Number.isInteger(p) || p < 0 || p > 4) return "沒有這條跑道。";
  const d = k === "pillow" ? 1 : -1;
  if ((things || []).some(t => t.by === uid && t.d === d)) return k === "pillow" ? "這一場你丟過抱枕了。" : "這一場你丟過香蕉皮了。";
  if ((things || []).some(t => t.p === p && t.d === d)) return k === "pillow" ? "這條跑道已經有抱枕了。" : "這條跑道已經有香蕉皮了。";
  if (k === "pillow" && npc && (things || []).filter(t => t.d === 1 && t.npc).length >= NUM.casino.race.npcPillows) return "旅客的抱枕丟過了。";
  return null;
}

// 落在第幾格（算賠率以前抽好）：第 itemMin 格到終點前 itemTail 格，同一條跑道的兩樣至少隔 gap 格。回傳填了 at 的新陣列
export function casRacePlace(L, things, rnd) {
  const C = NUM.casino.race, out = [];
  for (const t of things || []) {
    const free = [];
    for (let c = C.itemMin; c <= L - C.itemTail; c++) if (!out.some(o => o.p === t.p && Math.abs(o.at - c) < C.gap)) free.push(c);
    out.push({ ...t, at: free[raceRi(rnd, free.length)] });
  }
  return out;
}

// 跑分段抽（決定 0268：跑的時候還能丟東西，還沒抽的結果不存在）。c ＝ { L, wax, form, up, things（有 at） }
export const casRaceRunNew = c => ({ pos: [0, 1, 2, 3, 4].map(p => (c.up === p ? NUM.casino.race.cheerPlus : 0)), used: [0, 0, 0, 0, 0], fin: [null, null, null, null, null],
  beats: [], beatMs: NUM.casino.race.beatMs, order: null, close: null, tie: null, gain: { up: [0, 0, 0, 0, 0], turn: [0, 0, 0, 0, 0] } });
// 這一場誰在上坡或彎道追回最多（跟最前面那隻的差距縮短幾格）：{ p, cell, n }，不到 2 格回 null。全部到了以後才給畫面
export function casRaceBack(run) {
  let best = null;
  for (const cell of ["up", "turn"]) (run.gain ? run.gain[cell] : []).forEach((n, p) => { if (n >= 2 && (!best || n > best.n)) best = { p, cell, n }; });
  return best;
}
// 衝一下（決定 0271）。抽不抽中開跑時就定了（不看誰在什麼時候喊、不能重抽）：回傳五格，中的是 0～1 的數字（之後換成第幾拍），沒中是 null。不給畫面看
export const casRaceSurgeDraw = (horses, rnd) => [0, 1, 2, 3, 4].map(p => (horses.includes(p) && rnd() < NUM.casino.race.yell.surge.rate ? rnd() : null));
// 可以衝的最後一拍（不含）
export const casRaceSurgeEnd = L => Math.floor(casRaceAboutSec(L) * 1000 / NUM.casino.race.beatMs * NUM.casino.race.yell.surge.upTo);
// 現在抽到第 done 拍了，衝得到的第一拍；剩下不到 span 拍回 null（免得看準關鍵那幾拍才喊）
export function casRaceSurgeFrom(L, done) {
  const S = NUM.casino.race.yell.surge, lo = Math.max(done, S.from);
  return casRaceSurgeEnd(L) - lo >= S.span ? lo : null;
}
// 抽下一段。live＝跑的時候丟的、這一段開頭落下的 [{ p, d }]。boost＝衝一下 [五格：第幾拍｜-1｜null]，那一拍多走一格（算在這一拍走幾格裡，畫面照拍數走就對得上）。
// 全部到了才寫 order、close、tie
export function casRaceRunSeg(c, run, live, rnd, boost) {
  const lanes = [0, 1, 2, 3, 4].map(p => casRaceLane(c.things, p)), cells = casRaceCells(c), eff = casRaceEff(cells, c.L), { pos, used, fin, beats } = run;
  for (const t of live || []) if (!fin[t.p]) [pos[t.p], used[t.p]] = casRaceLand(pos[t.p], t.d, lanes[t.p], used[t.p]);
  for (let k = 0; k < NUM.casino.race.segBeats && !run.order; k++) {
    const row = [0, 0, 0, 0, 0], lead = () => Math.max(...pos.map(x => Math.min(x, c.L))), was = [], front = lead();
    for (let p = 0; p < 5; p++) {
      if (fin[p] || pos[p] >= c.L) continue; // 被抱枕推過終點的不用走
      was[p] = { cell: cells[pos[p]], gap: front - pos[p] };
      const w = casRaceStepP(p, pos[p], c.L, c.wax, c.form[p], cells[pos[p]], casRaceSlow(pos[p], beats.length + 1, eff));
      let x = rnd(), s = 0; while (s < 4 && x >= w[s]) x -= w[s++];
      if (boost && boost[p] === beats.length) { s += 1; (run.surge || (run.surge = [])).push({ p, beat: beats.length }); }
      row[p] = s;
      [pos[p], used[p]] = casRaceLand(pos[p], s, lanes[p], used[p]);
    }
    beats.push(row);
    const now = lead();
    was.forEach((x, p) => { if (x && run.gain && run.gain[x.cell]) run.gain[x.cell][p] += x.gap - (now - Math.min(pos[p], c.L)); });
    for (let p = 0; p < 5; p++) if (!fin[p] && pos[p] >= c.L) fin[p] = { beat: beats.length, key: casRaceKey(beats.length, pos[p] - c.L), draw: rnd() };
    if (fin.every(Boolean)) {
      run.order = [0, 1, 2, 3, 4].sort((a, b) => fin[a].key - fin[b].key || fin[a].draw - fin[b].draw);
      const [a, b] = run.order;
      run.close = fin[a].beat === fin[b].beat; run.tie = fin[a].key === fin[b].key;
    }
  }
  return run;
}
// 沒有人丟、一次跑完（測試、模擬用）：跟分段抽是同一串亂數
// 回傳 { beats [[五個這一拍走幾格]], order [第一到第五的跑道], close 前兩名同一拍衝線, tie 前兩名一樣遠（用抽的）, beatMs }
export function casRaceRun(c, rnd) {
  const run = casRaceRunNew(c);
  while (!run.order) casRaceRunSeg(c, run, [], rnd);
  return { beats: run.beats, order: run.order, close: run.close, tie: run.tie, beatMs: run.beatMs };
}

// 丟了就改賠率（決定 0268）：每一注 m' ＝ m × P ÷ P'，期望不變。before、after ＝ { first, two, pair, order } 丟之前、之後的機率。
// 館友的注只要有一筆出範圍（小於 1、大於 top、或淨贏超過上限）就回 null＝這樣東西不收。旅客的注照改、不擋，夾在 1～top。
// 回傳照 bets 順序的 { m, x }：x 是沒捨過的賠率（注上另存，下一次從它乘，連丟才不會越捨越少）；
// m 是 x 往下捨一位小數，畫面、付錢、算上限用它（casSbPay 只算到一位、用四捨五入，不先捨掉的話會多付）。+0.01 是不讓幾乎沒影響的一丟掉 0.1
export function casRaceReprice(bets, before, after, cap) {
  const next = [];
  for (const b of bets) {
    const P = casRaceCell(before, b), Q = casRaceCell(after, b), top = raceTop(b.k);
    const was = b.x === undefined ? b.m : b.x;
    if (Math.abs(P - Q) < 1e-12) { next.push({ m: b.m, x: was }); continue; }
    let x = Q > 0 ? was * P / Q : Infinity;
    if (b.npc) x = Math.max(1, Math.min(top, x));
    else if (!(x >= 1 - 1e-9 && x <= top + 1e-9)) return null;
    next.push({ m: Math.floor(Math.max(1, Math.min(top, x)) * 10 + 0.01) / 10, x });
  }
  const human = list => list.filter(b => !b.npc), now = human(bets), then = human(bets.map((b, i) => ({ ...b, m: next[i].m })));
  // 上限：不能超過；上限後來變小、本來就超過的，不能再變多
  const over = (a, z, limit) => Math.max(0, ...casRaceNet(z)) > Math.max(limit, 0, ...casRaceNet(a));
  if (over(now, then, cap.hall)) return null;
  for (const uid of new Set(now.map(b => b.uid))) if (over(now.filter(b => b.uid === uid), then.filter(b => b.uid === uid), cap.one)) return null;
  return next;
}

// ---------- 限額 ----------
// 這一筆在「第一是 i、第二是 j」時中不中
const raceHit = (b, i, j) => (b.k === "first" ? b.p === i : b.k === "two" ? b.p === i || b.p === j
  : b.k === "pair" ? (b.p === i && b.q === j) || (b.p === j && b.q === i) : b.p === i && b.q === j);
export const casRaceHit = (b, order) => raceHit(b, order[0], order[1]); // 結算卡判斷中不中用同壹份
const RACE_OUT = []; for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) RACE_OUT.push([i, j]);
// 20 種結果下，這些注各淨贏多少（拿回減押的）
export const casRaceNet = bets => RACE_OUT.map(([i, j]) => bets.reduce((a, b) => a + (raceHit(b, i, j) ? casSbPay(b.amt, b.m) : 0) - b.amt, 0));

// 這一場最多能贏多少（唯一的入口）。house、day 跟轉盤一樣：莊家吃緊時一起變小；lost 賽跑今天淨賠了多少（館友＋旅客）。
// 回傳 { hall 館友合計, one 一個人, maxBet 一個人最多押, closed 原因｜null, small 現在是不是改收小注 }。
// 今天賠到 dayStop 以後：NUM.casino.race.stopped 是 null 就停收；寫了 { one, hall } 就改收小注
export function casRaceCap(house, day, lost) {
  const C = NUM.casino.race, shut = { hall: 0, one: 0, maxBet: 0, closed: "今天莊家賠不動了，明天再來。" };
  if (!house || !Number.isFinite(house.bankroll) || !Number.isFinite(lost)) return shut; // 數字壞掉就不收，不能變成「沒有上限」
  const left = casPayLeft(house, day), base = Math.max(0, Math.min(C.hallWin, Math.floor(house.bankroll / 15), left));
  let hall = base, one = Math.floor(base * C.share), closed = null, small = false;
  if (lost >= C.dayStop) {
    if (C.stopped) { hall = Math.min(hall, C.stopped.hall); one = Math.min(one, C.stopped.one); small = true; }
    else { hall = 0; one = 0; closed = "今天莊家賠不動了。"; }
  }
  if (!Number.isFinite(hall) || !Number.isFinite(one)) return shut;
  if (!closed && left <= 0) closed = shut.closed;
  return { hall, one, maxBet: Math.min(C.maxBet, casSbTop(house, day)), closed, small };
}

// uid 在這一隻、這種押法上還能押多少（bets 是這一場已經收的全部）。旅客的注不占館友的額度
export function casRaceMax(bets, uid, k, p, m, cap, q) {
  if (cap.closed || !(m > 1)) return 0;
  const mine = bets.filter(b => b.uid === uid), human = bets.filter(b => !b.npc), me = casRaceNet(mine), all = casRaceNet(human);
  let max = cap.maxBet - mine.reduce((a, b) => a + b.amt, 0);
  RACE_OUT.forEach(([i, j], o) => {
    if (!raceHit({ k, p, q }, i, j)) return;
    const room = Math.min(cap.one - me[o], cap.hall - all[o]);
    let amt = Math.max(0, Math.floor(room / (m - 1)));
    while (amt > 0 && casSbPay(amt, m) - amt > room) amt--;
    max = Math.min(max, amt);
  });
  return Math.max(0, max);
}
// 全館的額度滿了沒：一個沒押過的人連最少注都押不進去（公開那份的 full）
export const casRaceFull = (bets, odds, cap) => {
  const full = (k, p, m, q) => m > 1 && casRaceMax(bets, "", k, p, m, cap, q) < NUM.casino.minBet;
  return Object.fromEntries(CAS_RACE_KINDS.concat(CAS_RACE_COMBOS.filter(k => odds[k])).map(k => [k, odds[k].map((x, p) => (Array.isArray(x) ? x.map((m, q) => full(k, p, m, q)) : full(k, p, x)))]));
};

// 收不收這一筆。回傳 { ok: true, amt, m } 或 { ok: false, reason }
export function casRaceBetNo(bets, uid, k, p, amt, odds, cap, chips, q) {
  const no = reason => ({ ok: false, reason }), lane = x => Number.isInteger(x) && x >= 0 && x <= 4, combo = CAS_RACE_COMBOS.includes(k) && NUM.casino.race.combo.on && !!odds[k];
  if ((!CAS_RACE_KINDS.includes(k) && !combo) || !lane(p)) return no("押法不對。");
  if (combo ? !lane(q) || q === p : q !== undefined && q !== null) return no("押法不對。"); // 畫面沒帶的欄位送到伺服器會是 null
  if (k === "pair" && p > q) [p, q] = [q, p];
  if (cap.closed) return no(cap.closed);
  const two = combo ? { q } : null, m = casRaceCell(odds, { k, p, ...two });
  if (!m) return no(combo ? "這個組合現在不能押：賠率太低。" : "這隻現在不能押：賠率太低。");
  if (!Number.isInteger(amt) || amt < NUM.casino.minBet) return no(`最少押 ${NUM.casino.minBet}。`);
  if (!(amt <= chips)) return no("籌碼不夠。"); // 籌碼不是數字也不收
  const max = casRaceMax(bets, uid, k, p, m, cap, combo ? q : undefined);
  if (amt > max) return no(max < NUM.casino.minBet ? "這一場的額度滿了。" : `${combo ? "這個組合" : "這隻"}現在最多押 ${max.toLocaleString("en-US")}。`);
  return { ok: true, amt, m, p, ...two };
}

// 結算：order 是名次。回傳每一筆 { ...bet, hit, pay }（pay 含本金，沒中 0）
export function casRaceSettle(bets, order) {
  const [i, j] = order;
  return bets.map(b => { const h = raceHit(b, i, j); return { ...b, hit: h, pay: h ? casSbPay(b.amt, b.m) : 0 }; });
}
