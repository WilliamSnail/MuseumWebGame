// 星盤鎖：一天一個（規劃 docs/規劃/玩法/星盤鎖和銅門規劃.md）。純規則，只改傳進來的 P。
// 三個環各蹲著一隻佩佩，臉朝上、右、下、左（位置 0～3，順時針）。四條線索，答案剛好一個，少任何一條都解不出來（test/cellar/ring_lock.test.cjs 全部列出來驗過）。
// 轉外圈，中圈跟著轉；轉中圈，內圈跟著轉；轉內圈只有自己動。
// 存檔 P.cellar.lock：{ seed, date, tries, st, hint, start, last, week, papers, used, doors, doorDate, doorTries }
//   n 累計次數 { solve 解開, hint 其中用過提示, pry 硬撬 }（只拿來算有沒有人玩，tools/fb/cellar_status.cjs）；
//   seed 這個存檔自己的種子（每個人題目不同，重新整理還是同一題）；st：open｜solved｜pried；last 上次停的位置；
//   papers 這週拿到幾張紙片、used 用掉幾張；doors { 週: { left } } 開過的門（copper_door.js）。換參觀者不會清掉（只清 P.cellar.run）。
import { NUM } from "../core/config.js";
import { RNG, hashStr, isFree, mulberry32, todayStr } from "../core/logic_base.js";
import { isoWeek } from "../story/core.js";
import { LOCK_DAYS } from "./lock_text.js";

const ringMod = n => ((n % 4) + 4) % 4;
const isRingPos = v => Array.isArray(v) && v.length === 3 && v.every(n => Number.isInteger(n) && n >= 0 && n < 4);
const sameRing = (a, b) => a.every((v, i) => v === b[i]);
const lockCount = v => Number.isInteger(v) && v > 0 ? v : 0;

// 轉一格：ring 0 外、1 中、2 內；dir 1 順時針、-1 逆時針。回傳新的位置，不改原本的
export function turnRing(pos, ring, dir) {
  const d = dir < 0 ? -1 : 1;
  return pos.map((v, i) => i === ring || i === ring + 1 ? ringMod(v + d) : v);
}
// 線索：line＝環 r 在哪條線上（a 0 上下、1 左右）；not＝環 r 不在 p；rel＝環 s 在環 r 的順時針第 d 格
export function clueOk(c, pos) {
  if (c.k === "line") return pos[c.r] % 2 === c.a;
  if (c.k === "not") return pos[c.r] !== c.p;
  return ringMod(pos[c.s] - pos[c.r]) === c.d;
}
// 給答案，出四條線索：兩條關係把三個環綁在一起（剩 4 種），line 剩 2 種，not 排掉另一種。line 和 not 一定說不同的環，不然兩條合起來就直接講出位置
export function makeClues(ans, rng) {
  const pairs = [[0, 1], [0, 2], [1, 2]], skip = Math.floor(rng() * 3);
  const out = pairs.filter((_, i) => i !== skip).map(([r, s]) => ({ k: "rel", r, s, d: ringMod(ans[s] - ans[r]) }));
  const a = Math.floor(rng() * 3), b = (a + 1 + Math.floor(rng() * 2)) % 3;
  out.push({ k: "line", r: a, a: ans[a] % 2 }, { k: "not", r: b, p: ringMod(ans[b] + 2) });
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}
// 三隻看同一邊的答案不骰出來，留給 LOCK_DAYS 指定的日子
export function makeLock(seed, date) {
  const rng = mulberry32(hashStr(`ringlock:${seed}:${date}`));
  let ans = LOCK_DAYS[date] || null;
  while (!ans || (!LOCK_DAYS[date] && ans[0] === ans[1] && ans[1] === ans[2])) ans = [0, 0, 0].map(() => Math.floor(rng() * 4));
  return { ans: ans.slice(), clues: makeClues(ans, rng) };
}

// 讀存檔，順便換日、換週。舊存檔沒有這一欄就補上
export function ensureLock(P, date = todayStr()) {
  const c = P.cellar || (P.cellar = { best: 0, cleared: {}, won: {}, floorsDone: {}, run: null });
  const L = c.lock && typeof c.lock === "object" && !Array.isArray(c.lock) ? c.lock : (c.lock = {});
  if (!Number.isInteger(L.seed)) L.seed = Math.floor(RNG() * 0x7fffffff);
  if (!L.doors || typeof L.doors !== "object" || Array.isArray(L.doors)) L.doors = {};
  const week = isoWeek(date);
  if (L.week !== week) { L.week = week; L.papers = 0; L.used = 0; }
  L.papers = lockCount(L.papers); L.used = lockCount(L.used); L.tries = lockCount(L.tries);
  if (L.date !== date || !isRingPos(L.start)) {
    // 開始的樣子＝上次停的樣子，外圈被動過一格；第一次就照題目骰
    const { ans } = makeLock(L.seed, date);
    let s = isRingPos(L.last) ? turnRing(L.last, 0, 1) : [0, 1, 2].map(i => hashStr(`start:${L.seed}:${i}`) % 4);
    while (sameRing(s, ans)) s = turnRing(s, 0, 1);
    Object.assign(L, { date, tries: 0, st: "open", hint: null, start: s });
  }
  return L;
}
// 累計一次（換日、換週都不清）
function lockTally(L, k) { const n = L.n && typeof L.n === "object" && !Array.isArray(L.n) ? L.n : (L.n = {}); n[k] = lockCount(n[k]) + 1; }
// 給畫面看的（不含答案；給了提示的那一環才有位置）
export function lockView(P, date = todayStr()) {
  const L = ensureLock(P, date), q = makeLock(L.seed, date), left = Math.max(0, NUM.lockDoor.tries - L.tries);
  return { date, start: L.start.slice(), clues: q.clues, st: L.st, left, canPry: L.st === "open" && left === 0,
    hint: L.hint == null ? null : { ring: L.hint, side: q.ans[L.hint] }, papers: L.papers - L.used };
}
function lockPay(P, n) { if (isFree(P)) return 0; P.insp += n; return n; }
// 試著打開。錯了回 bad：第一條對不上的線索是第幾條（0 開始）
export function tryLock(P, pos, date = todayStr()) {
  const L = ensureLock(P, date);
  if (L.st !== "open") return { ok: false, reason: "done" };
  if (!isRingPos(pos)) return { ok: false, reason: "pos" };
  if (L.tries >= NUM.lockDoor.tries) return { ok: false, reason: "tries" };
  const { clues } = makeLock(L.seed, date), bad = clues.findIndex(c => !clueOk(c, pos));
  L.last = pos.slice(); L.tries++;
  if (bad >= 0) return { ok: false, reason: "wrong", bad, left: NUM.lockDoor.tries - L.tries };
  L.st = "solved"; L.papers++;
  lockTally(L, "solve"); if (L.hint != null) lockTally(L, "hint");
  return { ok: true, insp: lockPay(P, L.hint == null ? NUM.lockDoor.solve : NUM.lockDoor.hinted), papers: L.papers - L.used };
}
// 提示：說出一個環的位置。一天一次，這天的靈感少一點，紙片照拿
export function hintLock(P, date = todayStr()) {
  const L = ensureLock(P, date);
  if (L.st !== "open" || L.hint != null || L.tries >= NUM.lockDoor.tries) return null;
  const { ans } = makeLock(L.seed, date);
  L.hint = hashStr(`hint:${L.seed}:${date}`) % 3;
  return { ring: L.hint, side: ans[L.hint] };
}
// 次數用完還是打不開：硬撬。有一點靈感，沒有紙片
export function pryLock(P, date = todayStr()) {
  const L = ensureLock(P, date);
  if (L.st !== "open" || L.tries < NUM.lockDoor.tries) return { ok: false };
  L.st = "pried"; lockTally(L, "pry");
  return { ok: true, insp: lockPay(P, NUM.lockDoor.pry) };
}
