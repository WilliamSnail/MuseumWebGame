// ================================================================
//  佩佩賽跑的機率和賠率（純函式，決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第二、三節）
//  五隻各一條跑道、同時跑；每一拍走 0～4 格。每隻只看自己，所以「誰第一、前兩名」可以全部算出來（不是抽樣），沒有誤差可以鑽。
//  真的跑（race.js 的 casRaceRun）跟這裡用同一支 casRaceStepP、casRaceLand，賠率和實際才對得上。
//  一場的條件 c ＝ { L 幾格, track 賽道種子, ver 賽道版本（沒有 track＝全平全直）, wax 打蠟, form [五隻 0 很好｜1 普通｜2 想睡], up 被加油的那隻｜null, things [{ p, at, d 1 抱枕｜-1 香蕉皮 }] }
// ================================================================
import { NUM } from "../core/config.js";
import { casTrackMake } from "./race_track.js";

const RACE_T = 130; // 超過 RACE_T 拍的機率小到不算（最長 105 格、最慢那隻平均 60 拍上下）
const RACE_MEMO = 600; // 一場五隻，夠放一百多場

// 每一格是什麼：flat、turn、up、down。c.cells 給了就用它（測試、算喜好用的假賽道）
const trackCache = new Map();
export function casRaceCells(c) {
  if (c.cells) return c.cells;
  if (c.track === undefined) return [];
  const id = `${c.track}|${c.ver}|${c.L}`;
  if (!trackCache.has(id)) { if (trackCache.size > 20) trackCache.clear(); trackCache.set(id, casTrackMake(c.track, { ver: c.ver, L: c.L }).cells); }
  return trackCache.get(id);
}

// 站在第 x 格時，下一拍走 0～4 格的機率。能力只改「比較容易走多格還是少格」
export function casRaceStepP(i, x, L, wax, form, cell = "flat", behind = false) {
  const C = NUM.casino.race, a = C.pepe[i], K = C.k, q = Math.max(0, x) / L;
  let z = K.form * (1 - form) * (a.mood || 1) + (q < 1 / 3 ? K.style * a.style : q > 2 / 3 ? -K.style * a.style : 0);
  z += K.stamina * (a.stamina - 3) * Math.max(0, x - K.tireAt) / 10 + (q >= 1 - K.dashFrac ? K.dash * (a.dash - 3) : 0) + (wax ? K.feet * (a.feet - 3) : 0);
  z += cell === "up" ? K.climb * (a.climb - 3) : cell === "down" ? K.downAll : cell === "turn" ? K.turn * (a.turn - 3) : K.speed * (a.speed - 3);
  z *= Math.sqrt(K.ref / L); // 賽道越長拍數越多，同樣的差距累積得越多，所以每一拍小一點
  if (behind) z += C.catchUp.z; // 落後的那一拍跑得比較拚（不照賽道長短打折）
  const w = (cell === "up" ? C.upBase : C.base).map((b, k) => b * Math.exp(z * (k - 2))), s = w.reduce((u, v) => u + v, 0);
  return w.map(v => v / s);
}

// 上坡本來就慢：追趕比步調的時候，每一格上坡多算一點，免得爬坡的時候大家都算落後、又被追趕拉快。
// 回傳 eff[x]＝站在第 x 格等於走了幾格平路
const raceMean = w => w.reduce((a, b, k) => a + b * k, 0) / w.reduce((a, b) => a + b, 0);
export function casRaceEff(cells, L) {
  const extra = raceMean(NUM.casino.race.base) / raceMean(NUM.casino.race.upBase) - 1, out = [0];
  for (let x = 0; x < L; x++) out.push(out[x] + 1 + (cells[x] === "up" ? extra : 0));
  return out;
}

// 追趕：第 beat 拍（從 1 算）開跑前站在第 x 格，算不算落後。比的是固定的「一般步調」，不是現在第一名：
// 每隻還是各算各的，賠率照樣全部算得出來。領先的不減
export function casRaceSlow(x, beat, eff) {
  const C = NUM.casino.race;
  return (eff ? eff[x] : x) < (beat - 1) * raceMean(C.base) - C.catchUp.behind;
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
// 同樣的輸入直接拿上次算的（館友每次讀畫面都要算賠率，12-27）。鍵要包住 raceDistNew 讀到的每一樣：
// 參數，和 casRaceSlow 讀的兩個設定。回傳的陣列大家共用，只能讀
const raceDistMemo = new Map();
function raceDist(tables, L, start, things, used, beat0, eff) {
  const C = NUM.casino.race, key = JSON.stringify([tables, L, start, things.map(t => [t.at, t.d]), used, beat0, eff, C.base, C.catchUp.behind]);
  let out = raceDistMemo.get(key);
  if (!out) {
    out = raceDistNew(tables, L, start, things, used, beat0, eff);
    if (raceDistMemo.size >= RACE_MEMO) raceDistMemo.delete(raceDistMemo.keys().next().value); // 丟最早存的
    raceDistMemo.set(key, out);
  }
  return out;
}
function raceDistNew([table, slow], L, start, things, used, beat0, eff) {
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
      const x = Math.floor(i / M), p = casRaceSlow(x, beat0 + t, eff) ? slow[x] : table[x];
      for (let s = 0; s < 5; s++) { const n = to[i * 5 + s], v = q * p[s]; if (n < 0) out[casRaceKey(t, -1 - n)] += v; else { nx[n] += v; rest += v; } }
    }
    at = nx;
  }
  return out;
}

// 五隻的分布 → 第一、前兩名的機率，和「誰第一 × 誰第二」20 種（同一拍、衝過頭一樣多 ＝ 平手，抽籤）
// order[i][j]＝i 第一、j 第二；pair[i][j]＝前兩名是這兩隻（兩個方向相加）
function raceOrderOf(D, tail) {
  const M = D[0].length, order = [0, 1, 2, 3, 4].map(() => [0, 0, 0, 0, 0]);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) {
    const rest = [0, 1, 2, 3, 4].filter(l => l !== i && l !== j);
    for (let k = 0, less = 0; k < M; less += D[i][k], k++) {
      const dj = D[j][k]; if (dj < 1e-15) continue;
      let e = [1, 0, 0, 0]; // e[t]：另外三隻都沒贏過 j、其中 t 隻跟 j 一樣
      for (const l of rest) { const eq = D[l][k], hi = tail[l][k + 1]; e = [e[0] * hi, e[1] * hi + e[0] * eq, e[2] * hi + e[1] * eq, e[3] * hi + e[2] * eq]; }
      const a = e[0] + e[1] / 2 + e[2] / 3 + e[3] / 4, b = e[0] / 2 + e[1] / 6 + e[2] / 12 + e[3] / 20; // i 比 j 快／跟 j 一樣
      order[i][j] += dj * (less * a + D[i][k] * b);
    }
  }
  return order;
}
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
  const order = raceOrderOf(D, tail);
  return { first, two, order, pair: order.map((row, i) => row.map((v, j) => v + order[j][i])) };
}

// 一場的機率：{ first: [五個], two: [五個] }
// [平常的, 落後時的]
const raceTable = (c, cells, i) => [false, true].map(behind => Array.from({ length: c.L }, (_, x) => casRaceStepP(i, x, c.L, c.wax, c.form[i], cells[x], behind)));
export function casRaceProbs(c) {
  const cells = casRaceCells(c), eff = casRaceEff(cells, c.L), D = [0, 1, 2, 3, 4].map(i => raceDist(raceTable(c, cells, i), c.L, c.up === i ? NUM.casino.race.cheerPlus : 0, casRaceLane(c.things, i), 0, 0, eff));
  return raceProbsOf(D);
}

// 跑到一半的機率（決定 0268，改賠率用）。run＝race.js 的跑的狀態，live＝收下了、下一段開頭才落下的東西。
// 已經到的：名次定了（同一拍一樣遠的，抽籤也抽過了）。還沒到的從同一拍起算，一定排在到了的後面。
export function casRaceProbsAt(c, run, live = []) {
  const done = [0, 1, 2, 3, 4].filter(i => run.fin[i]).sort((a, b) => run.fin[a].key - run.fin[b].key || run.fin[a].draw - run.fin[b].draw);
  const cells = casRaceCells(c), eff = casRaceEff(cells, c.L), SHIFT = 5, D = [0, 1, 2, 3, 4].map(i => {
    const out = new Float64Array(SHIFT + RACE_T * 6 + 6);
    if (run.fin[i]) { out[done.indexOf(i)] = 1; return out; }
    const lane = casRaceLane(c.things, i);
    let x = run.pos[i], used = run.used[i];
    for (const t of live) if (t.p === i) [x, used] = casRaceLand(x, t.d, lane, used);
    if (x >= c.L) out[SHIFT + casRaceKey(1, x - c.L)] = 1; // 東西就把牠推過終點：下一拍算到
    else out.set(raceDist(raceTable(c, cells, i), c.L, x, lane, used, run.beats.length, eff).subarray(0, RACE_T * 6 + 6), SHIFT);
    return out;
  });
  return raceProbsOf(D);
}

// 賠率（含本金，壹位小數、往下捨，最高 top 倍）。不到 low 的不能押，寫 0
export function casRaceMult(p, top = NUM.casino.race.top) {
  const C = NUM.casino.race, m = p > 0 ? Math.min(top, Math.floor((1 - C.edge) / p * 10 + 1e-9) / 10) : top;
  return m >= C.low ? m : 0;
}
export function casRaceOdds(c) {
  const P = casRaceProbs(c);
  const out = { first: P.first.map(p => casRaceMult(p)), two: P.two.map(p => casRaceMult(p)) }, C = NUM.casino.race.combo;
  if (C.on) for (const k of ["pair", "order"]) out[k] = P[k].map((row, i) => row.map((p, j) => (i === j ? 0 : casRaceMult(p, C.top[k]))));
  return out;
}

// ---------- 畫面要的「最愛最怕」和「這場誰吃香」（決定 0270） ----------
// 第 p 隻最愛、最怕哪種賽道：{ love, fear }（寫在設定，跟能力放在一起）
export const casRaceLikes = p => ({ love: NUM.casino.race.pepe[p].love || null, fear: NUM.casino.race.pepe[p].fear || null });
// 這條賽道哪些特色很明顯
export function casRaceTraits(c) {
  const S = NUM.casino.race.see, cells = casRaceCells(c), part = k => cells.filter(x => x === k).length / c.L;
  return [c.L <= S.shortL && "short", c.L >= S.longL && "long", part("turn") >= S.turn && "turn", part("up") >= S.up && "up", part("flat") >= S.flat && "flat", c.wax ? "wax" : "dry"].filter(Boolean);
}
// 這一場誰吃香、誰吃虧：各 0～2 隻，看勝率（不看狀態、加油、東西）比牠平常高出、低了多少。
// 吃香：牠怕的東西這條賽道很明顯的不標。吃虧：牠最愛的東西很明顯的不標
export function casRaceFit(c) {
  const now = casRaceProbs({ L: c.L, track: c.track, ver: c.ver, cells: c.cells, wax: c.wax, form: [1, 1, 1, 1, 1], up: null, things: [] }).first, traits = casRaceTraits(c), usual = NUM.casino.race.see.usual, min = NUM.casino.race.see.fav;
  const list = (sign, ok) => [0, 1, 2, 3, 4].map(p => [p, (now[p] - usual[p]) * sign]).filter(([p, d]) => d >= min && ok(p)).sort((a, b) => b[1] - a[1]).slice(0, 2).map(x => x[0]);
  return { fav: list(1, p => !traits.includes(casRaceLikes(p).fear)), bad: list(-1, p => !traits.includes(casRaceLikes(p).love)) };
}
