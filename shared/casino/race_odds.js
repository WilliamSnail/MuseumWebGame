// ================================================================
//  佩佩賽跑的機率和賠率（純函式，決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第二、三節）
//  五隻各一條跑道、同時跑；每一拍走 0～4 格。每隻只看自己，所以「誰第一、前兩名」可以全部算出來（不是抽樣），沒有誤差可以鑽。
//  真的跑（race.js 的 casRaceRun）跟這裡用同一支 casRaceStepP、casRaceLand，賠率和實際才對得上。
//  一場的條件 c ＝ { L 長度, wax 打蠟, form [五隻 0 很好｜1 普通｜2 想睡], up 被加油的那隻｜null, things [{ p, at, d 1 抱枕｜-1 香蕉皮 }] }
// ================================================================
import { NUM } from "../core/config.js";

const RACE_T = 60; // 超過 RACE_T 拍的機率小到不算

// 站在第 x 格時，下一拍走 0～4 格的機率。能力只改「比較容易走多格還是少格」
export function casRaceStepP(i, x, L, wax, form) {
  const C = NUM.casino.race, a = C.pepe[i], K = C.k, q = Math.max(0, x) / L;
  let z = K.speed * (a.speed - 3) + K.form * (1 - form) * (a.mood || 1) + (q < 1 / 3 ? K.style * a.style : q > 2 / 3 ? -K.style * a.style : 0);
  z += K.stamina * (a.stamina - 3) * Math.max(0, x - K.tireAt) / 10 + (L - x <= K.dashAt ? K.dash * (a.dash - 3) : 0) + (wax ? K.feet * (a.feet - 3) : 0);
  const w = C.base.map((b, k) => b * Math.exp(z * (k - 2))), s = w.reduce((u, v) => u + v, 0);
  return w.map(v => v / s);
}

// 從第 x 格走 s 格。things 是同一條跑道的 [{ at, d }]，照格子由小到大排好；used 是踩過哪幾樣（位元）。
// 跨過去就多一格／少一格，每樣只算一次（退回去再跑過同一格不會再踩）。回傳 [新的格子, used]
export function casRaceLand(x, s, things, used) {
  let y = x + s, u = used;
  for (let i = 0; i < things.length; i++) { const c = things[i]; if (!(u >> i & 1) && x < c.at && y >= c.at) { y += c.d; u |= 1 << i; } }
  return [y, u];
}

// 照每一拍走完：回踩過哪幾樣（位元照 casRaceLane 的順序）。結算寫「你丟的有沒有踩到」用。
// live＝跑的時候丟的（有 beat）：在那一拍開始前先讓那一隻多一格／少一格
export function casRaceUsed(beats, p, lane, from, live = []) {
  let x = from, used = 0;
  beats.forEach((beat, b) => {
    for (const t of live) if (t.p === p && t.beat === b) [x, used] = casRaceLand(x, t.d, lane, used);
    [x, used] = casRaceLand(x, beat[p], lane, used);
  });
  return used;
}

// 同一條跑道的東西，照格子由小到大
export const casRaceLane = (things, p) => (things || []).filter(t => t.p === p && t.at != null).sort((a, b) => a.at - b.at);

// 每隻的成績：先看第幾拍到，再看衝過頭幾格（最多算 5）。數字越小越好
export const casRaceKey = (beat, over) => beat * 6 - Math.min(5, over);

// 一隻的成績分布：index ＝ casRaceKey
function raceDist(table, L, start, things, used = 0) {
  const M = 1 << things.length, out = new Float64Array(RACE_T * 6 + 6), to = new Int16Array(L * M * 5);
  for (let x = 0; x < L; x++) for (let u = 0; u < M; u++) for (let s = 0; s < 5; s++) {
    const [y, w] = casRaceLand(x, s, things, u);
    to[(x * M + u) * 5 + s] = y >= L ? -1 - (y - L) : y * M + w;
  }
  let at = new Float64Array(L * M); at[start * M + used] = 1; // 站在哪一格 × 踩過哪幾樣
  for (let t = 1, rest = 1; t <= RACE_T && rest > 1e-12; t++) {
    const nx = new Float64Array(L * M); rest = 0;
    for (let i = 0; i < L * M; i++) {
      const q = at[i]; if (!q) continue;
      const p = table[Math.floor(i / M)];
      for (let s = 0; s < 5; s++) { const n = to[i * 5 + s], v = q * p[s]; if (n < 0) out[casRaceKey(t, -1 - n)] += v; else { nx[n] += v; rest += v; } }
    }
    at = nx;
  }
  return out;
}

// 五隻的分布 → 第一、前兩名的機率，和「誰第一 × 誰第二」20 種（同一拍、衝過頭一樣多 ＝ 平手，抽籤）
function raceProbsOf(D) {
  const M = D[0].length, tail = D.map(d => { const a = new Float64Array(M + 1); for (let i = M - 1; i >= 0; i--) a[i] = a[i + 1] + d[i]; return a; });
  const first = [0, 0, 0, 0, 0], two = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5; i++) for (let k = 0; k < M; k++) {
    const me = D[i][k]; if (me < 1e-15) continue;
    let st = [[1, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; // st[贏我的有幾隻][平手有幾隻]，贏我的兩隻以上就不用算
    for (let j = 0; j < 5; j++) if (j !== i) {
      const eq = D[j][k], lo = tail[j][k + 1], hi = Math.max(0, 1 - eq - lo), n = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]];
      for (let a = 0; a < 2; a++) for (let b = 0; b < 5; b++) { const v = st[a][b]; if (!v) continue; n[a][b] += v * lo; if (b < 4) n[a][b + 1] += v * eq; if (!a) n[1][b] += v * hi; }
      st = n;
    }
    for (let b = 0; b < 5; b++) { first[i] += me * st[0][b] / (b + 1); two[i] += me * (st[0][b] * Math.min(1, 2 / (b + 1)) + st[1][b] / (b + 1)); }
  }
  return { first, two };
}

// 一場的機率：{ first: [五個], two: [五個] }
export function casRaceProbs(c) {
  const D = [0, 1, 2, 3, 4].map(i => raceDist(Array.from({ length: c.L }, (_, x) => casRaceStepP(i, x, c.L, c.wax, c.form[i])), c.L, c.up === i ? NUM.casino.race.cheerPlus : 0, casRaceLane(c.things, i)));
  return raceProbsOf(D);
}

// 跑到一半的機率（決定 0268，改賠率用）。run＝race.js 的跑的狀態，live＝收下了、下一段開頭才落下的東西。
// 已經到的：名次定了（同一拍一樣遠的，抽籤也抽過了）。還沒到的從同一拍起算，一定排在到了的後面。
export function casRaceProbsAt(c, run, live = []) {
  const done = [0, 1, 2, 3, 4].filter(i => run.fin[i]).sort((a, b) => run.fin[a].key - run.fin[b].key || run.fin[a].draw - run.fin[b].draw);
  const SHIFT = 5, D = [0, 1, 2, 3, 4].map(i => {
    const out = new Float64Array(SHIFT + RACE_T * 6 + 6);
    if (run.fin[i]) { out[done.indexOf(i)] = 1; return out; }
    const lane = casRaceLane(c.things, i);
    let x = run.pos[i], used = run.used[i];
    for (const t of live) if (t.p === i) [x, used] = casRaceLand(x, t.d, lane, used);
    if (x >= c.L) out[SHIFT + casRaceKey(1, x - c.L)] = 1; // 東西就把牠推過終點：下一拍算到
    else out.set(raceDist(Array.from({ length: c.L }, (_, j) => casRaceStepP(i, j, c.L, c.wax, c.form[i])), c.L, x, lane, used).subarray(0, RACE_T * 6 + 6), SHIFT);
    return out;
  });
  return raceProbsOf(D);
}

// 賠率（含本金，壹位小數、往下捨，最高 top 倍）。不到 low 的不能押，寫 0
export function casRaceMult(p) {
  const C = NUM.casino.race, m = p > 0 ? Math.min(C.top, Math.floor((1 - C.edge) / p * 10 + 1e-9) / 10) : C.top;
  return m >= C.low ? m : 0;
}
export function casRaceOdds(c) {
  const P = casRaceProbs(c);
  return { first: P.first.map(casRaceMult), two: P.two.map(casRaceMult) };
}
