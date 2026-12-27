// 賽馬四種押法（第一、前兩名、連贏、照順序）每押 1 拿回多少。機率全部精確算（不抽樣），賠率照規則：(1−edge)÷機率、往下捨一位、封頂。
// 含喊加油衝一下（決定 0271）：押的兩隻各自可能在某一拍多走一格。
// 開賽前的 20 種拿來跟規則算的（casRaceProbs 的 order）對；衝一下、丟東西要改過的分布，規則沒有給，這裡自己算。數值平衡寫的。
// 用法：node test/sim/casino/sim_race_combo.cjs [repo 路徑] [場數 200] [種子 1]（路徑給 . 就是現在這份）
const path = require("path");
const repo = path.resolve(process.argv[2] || path.join(__dirname, "../../.."));
const G = require(path.join(repo, "test/sim/core/load.cjs")).load(), C = G.NUM.casino.race;
const N = +(process.argv[3] || 200), R = G.mulberry32(+process.argv[4] || 1), ri = n => Math.floor(R() * n);
const T = 130, W = T * 6 + 12, H = [0, 1, 2, 3, 4];

// 一隻的成績分布（跟 race_odds.js 的 raceDist 一樣，多一個 boost：那一拍多走一格；null＝沒有）
function dist(c, i, boost) {
  const cells = G.casRaceCells(c), lane = G.casRaceLane(c.things, i), L = c.L, M = 1 << lane.length;
  const eff = G.casRaceEff(cells, c.L); // 上坡的追趕比法（決定 0282）
  const tb = [false, true].map(b => Array.from({ length: L }, (_, x) => G.casRaceStepP(i, x, L, c.wax, c.form[i], cells[x], b)));
  const mk = plus => { const to = new Int32Array(L * M * 5); for (let x = 0; x < L; x++) for (let u = 0; u < M; u++) for (let s = 0; s < 5; s++) { const [y, w] = G.casRaceLand(x, s + plus, lane, u); to[(x * M + u) * 5 + s] = y >= L ? -1 - (y - L) : y * M + w; } return to; };
  const to0 = mk(0), to1 = mk(1), out = new Float64Array(W);
  let at = new Float64Array(L * M); at[(c.up === i ? C.cheerPlus : 0) * M] = 1;
  for (let t = 1, rest = 1; t <= T && rest > 1e-12; t++) {
    const nx = new Float64Array(L * M), to = boost === t - 1 ? to1 : to0; rest = 0;
    for (let n = 0; n < L * M; n++) {
      const q = at[n]; if (!q) continue;
      const x = Math.floor(n / M), p = tb[+G.casRaceSlow(x, t, eff)][x];
      for (let s = 0; s < 5; s++) { const d = to[n * 5 + s], v = q * p[s]; if (d < 0) out[G.casRaceKey(t, -1 - d)] += v; else { nx[d] += v; rest += v; } }
    }
    at = nx;
  }
  return out;
}

// 「誰第一 × 誰第二」20 種：成績＝key＋抽籤（0～1 均勻），同一個 key 裡用三點高斯積分，跟「一樣遠的抽籤」一模一樣
const GQ = [[0.5 - Math.sqrt(0.15), 5 / 18], [0.5, 8 / 18], [0.5 + Math.sqrt(0.15), 5 / 18]];
function orders(D) {
  const tail = D.map(d => { const a = new Float64Array(W + 1); for (let k = W - 1; k >= 0; k--) a[k] = a[k + 1] + d[k]; return a; });
  const O = H.map(() => [0, 0, 0, 0, 0]);
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) {
    let before = 0, sum = 0; // before：i 在更小的 key
    for (let k = 0; k < W; k++) {
      const dj = D[j][k], di = D[i][k];
      if (dj > 1e-15) for (const [t, w] of GQ) {
        let v = dj * (before + di * t);
        for (let m = 0; m < 5; m++) if (m !== i && m !== j) v *= tail[m][k + 1] + D[m][k] * (1 - t);
        sum += w * v;
      }
      before += di;
    }
    O[i][j] = sum;
  }
  return O;
}
const probs = O => {
  const first = H.map(i => H.reduce((a, j) => a + O[i][j], 0)), two = H.map(i => H.reduce((a, j) => a + O[i][j] + O[j][i], 0));
  const pair = [], order = [];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) if (i !== j) { order.push({ p: i, q: j, P: O[i][j] }); if (i < j) pair.push({ p: i, q: j, P: O[i][j] + O[j][i] }); }
  return { first: H.map(p => ({ p, P: first[p] })), two: H.map(p => ({ p, P: two[p] })), pair, order };
};
const mult = (P, top) => { const m = P > 0 ? Math.min(top, Math.floor((1 - C.edge) / P * 10 + 1e-9) / 10) : top; return m >= C.low ? m : 0; };
const KINDS = ["first", "two", "pair", "order"], NAME = { first: "第一", two: "前兩名", pair: "連贏", order: "照順序" };
const TOPS = [20, 50, 100, 200, 1e9];

const base = {}, caps = {}, sur = {}, err = { v: 0 };
const acc = (box, key) => box[key] || (box[key] = { n: 0, s: 0, max: 0, over: 0, w: [] });
const put = (a, v) => { a.n++; a.s += v; if (v > a.max) a.max = v; if (v > 1 + 1e-9) a.over++; };
for (let g = 0; g < N; g++) {
  const c = G.casRaceCond(R, 70000000 + g); c.up = R() < 0.8 ? ri(5) : null;
  const th = [];
  if (R() < 0.5) th.push({ p: ri(5), d: 1 });
  if (R() < 0.5) th.push({ p: ri(5), d: -1 });
  c.things = G.casRacePlace(c.L, th, R);
  const D = H.map(i => dist(c, i, null)), P = probs(orders(D)), real = G.casRaceProbs(c);
  for (const i of H) err.v = Math.max(err.v, Math.abs(P.first[i].P - real.first[i]), Math.abs(P.two[i].P - real.two[i]));
  for (const o of P.order) err.v = Math.max(err.v, Math.abs(o.P - real.order[o.p][o.q]));
  // 1. 開賽前
  for (const k of KINDS) {
    const list = P[k], sorted = list.slice().sort((a, b) => b.P - a.P), any = list[ri(list.length)];
    for (const top of TOPS) {
      const ev = o => o.P * mult(o.P, top);
      for (const o of list) {
        const a = acc(caps, k + top); const m = mult(o.P, top); if (!m) continue;
        put(a, ev(o)); a.capped = (a.capped || 0) + ((1 - C.edge) / o.P > top ? 1 : 0); a.mult = (a.mult || 0) + m;
        const b = acc(caps, k + top + "var"); put(b, o.P * m * m - ev(o) * ev(o));
      }
      for (const [w, o] of [["最可能的", sorted[0]], ["最不可能的", sorted[sorted.length - 1]], ["亂押", any]]) if (mult(o.P, top)) put(acc(base, k + top + w), ev(o));
    }
  }
  // 2. 衝一下：每隻第一次喊在第幾段都可能；D[i] 混進「10% 在 lo～end 某一拍多一格」
  const end = G.casRaceSurgeEnd(c.L), S = C.yell.surge, los = [];
  for (let lo = S.from; end - lo >= S.span; lo += C.segBeats) los.push(lo);
  if (!los.length) continue;
  const beats = H.map(i => Array.from({ length: end }, (_, b) => (b >= S.from ? dist(c, i, b) : null)));
  const mix = lo => H.map(i => D[i].map((v, k) => { let s = 0; for (let b = lo; b < end; b++) s += beats[i][b][k]; return (1 - S.rate) * v + S.rate * s / (end - lo); }));
  for (const [when, lo] of [["一開跑就喊", los[0]], ["最晚才喊", los[los.length - 1]]]) {
    const M = mix(lo), one = i => D.map((d, j) => (j === i ? M[i] : d));
    const solo = H.map(i => probs(orders(one(i))));
    for (let i = 0; i < 5; i++) {
      for (const k of ["first", "two"]) { const m = mult(P[k][i].P, 20); if (m) put(acc(sur, k + "|" + when), solo[i][k][i].P * m); }
    }
    for (const k of ["pair", "order"]) for (const top of [20, 50, 100]) for (let n = 0; n < P[k].length; n++) {
      const o = P[k][n], m = mult(o.P, top); if (!m) continue;
      put(acc(sur, k + top + "只喊第一隻|" + when), solo[o.p][k][n].P * m);
      put(acc(sur, k + top + "只喊第二隻|" + when), solo[o.q][k][n].P * m);
      const both = probs(orders(D.map((d, j) => (j === o.p || j === o.q ? M[j] : d))));
      const v = both[k][n].P * m;
      put(acc(sur, k + top + "兩隻都喊|" + when), v);
      // 會挑的人：這一場這一注，不喊、喊其中一隻、兩隻都喊取最高
      put(acc(sur, k + top + "挑最好的喊法|" + when), Math.max(o.P * m, solo[o.p][k][n].P * m, solo[o.q][k][n].P * m, v));
    }
  }
}
const avg = a => (a.n ? a.s / a.n : 0);
console.log(`${N} 場；跟規則算的第一、前兩名、20 種最大差 ${err.v.toExponential(1)}`);
console.log("\n== 開賽前：每押 1 拿回（封頂 → 全部注的平均／最高、亂押、最熱門、最冷門、被封頂的比例、平均賠率、每押 1 淨輸贏的標準差）");
for (const k of KINDS) for (const top of TOPS) {
  if ((k === "first" || k === "two") && top !== 20) continue;
  const a = caps[k + top], v = caps[k + top + "var"];
  console.log(`${NAME[k]} 封 ${top > 1e6 ? "不封" : top}：平均 ${avg(a).toFixed(3)} 最高 ${a.max.toFixed(3)}｜亂押 ${avg(base[k + top + "亂押"]).toFixed(3)} 熱門 ${avg(base[k + top + "最可能的"]).toFixed(3)} 冷門 ${avg(base[k + top + "最不可能的"]).toFixed(3)}｜封頂 ${(a.capped / a.n * 100).toFixed(1)}% 賠率 ${(a.mult / a.n).toFixed(1)} 標準差 ${Math.sqrt(avg(v)).toFixed(1)}`);
}
console.log("\n== 喊加油衝一下以後（只有自己押的兩隻會衝）：平均／單一注最高／超過 1 的注");
for (const key of Object.keys(sur).sort()) { const a = sur[key]; console.log(`${key}：${avg(a).toFixed(3)}／${a.max.toFixed(3)}／${(a.over / a.n * 100).toFixed(1)}%`); }

// ---------- 3. 跑的時候丟東西改賠率（決定 0268）：x＝現在的賠率×丟前機率÷丟後機率；超出 1～封頂，那樣東西就不收 ----------
// 從跑到一半的狀態算分布（跟 casRaceProbsAt 一樣）：到了的名次定了；push＝剛丟的那一格
function distAt(c, run, i, push, done) {
  const out = new Float64Array(W);
  if (run.fin[i]) { out[done.indexOf(i)] = 1; return out; }
  const lane = G.casRaceLane(c.things, i), L = c.L, M = 1 << lane.length, cells = G.casRaceCells(c);
  const eff = G.casRaceEff(cells, c.L); // 上坡的追趕比法（決定 0282）
  let x0 = run.pos[i], u0 = run.used[i]; if (push) [x0, u0] = G.casRaceLand(x0, push, lane, u0);
  if (x0 >= L) { out[5 + G.casRaceKey(1, x0 - L)] = 1; return out; }
  const tb = [false, true].map(b => Array.from({ length: L }, (_, x) => G.casRaceStepP(i, x, L, c.wax, c.form[i], cells[x], b)));
  const to = new Int32Array(L * M * 5); for (let x = 0; x < L; x++) for (let u = 0; u < M; u++) for (let s = 0; s < 5; s++) { const [y, w] = G.casRaceLand(x, s, lane, u); to[(x * M + u) * 5 + s] = y >= L ? -1 - (y - L) : y * M + w; }
  let at = new Float64Array(L * M); at[x0 * M + u0] = 1; const b0 = run.beats.length;
  for (let t = 1, rest = 1; t <= T && rest > 1e-12; t++) {
    const nx = new Float64Array(L * M); rest = 0;
    for (let n = 0; n < L * M; n++) { const q = at[n]; if (!q) continue; const x = Math.floor(n / M), p = tb[+G.casRaceSlow(x, b0 + t, eff)][x];
      for (let s = 0; s < 5; s++) { const d = to[n * 5 + s], v = q * p[s]; if (d < 0) { const k = 5 + G.casRaceKey(t, -1 - d); if (k < W) out[k] += v; } else { nx[d] += v; rest += v; } } }
    at = nx;
  }
  return out;
}
const thr = {}; let atErr = 0;
for (let g = 0; g < N * 4; g++) {
  const c = G.casRaceCond(R, 80000000 + g); c.up = ri(5); c.things = [];
  const D = H.map(i => dist(c, i, null)), O0 = probs(orders(D));
  const run = G.casRaceRunNew(c), segs = ri(8);
  for (let k = 0; k < segs && !run.order; k++) G.casRaceRunSeg(c, run, [], R);
  const p = ri(5), d = R() < 0.5 ? 1 : -1;
  if (run.order || run.fin[p] || (d < 0 && run.pos[p] <= 0)) continue;
  const done = H.filter(i => run.fin[i]).sort((a, b) => run.fin[a].key - run.fin[b].key || run.fin[a].draw - run.fin[b].draw);
  const D0 = H.map(i => distAt(c, run, i, 0, done)), before = probs(orders(D0));
  const after = probs(orders(H.map(i => (i === p ? distAt(c, run, i, d, done) : D0[i]))));
  const real = G.casRaceProbsAt(c, run); for (const i of H) atErr = Math.max(atErr, Math.abs(before.first[i].P - real.first[i]));
  for (const k of KINDS) for (const top of k === "first" || k === "two" ? [20] : [50, 100]) {
    const n = ri(O0[k].length), m = mult(O0[k][n].P, top); if (!m) continue;
    const P = before[k][n].P, Q = after[k][n].P, a = acc(thr, k + top);
    const x = Math.abs(P - Q) < 1e-12 ? m : Q > 0 ? m * P / Q : Infinity;
    put(a, x >= 1 - 1e-9 && x <= top + 1e-9 ? 0 : 1);
  }
}
console.log("\n== 跑的時候丟一樣東西，因為有一筆這種注（隨便一種）而不收的比例（跟 casRaceProbsAt 最大差 " + atErr.toExponential(1) + "）");
for (const key in thr) console.log(key + "：" + (avg(thr[key]) * 100).toFixed(1) + "%");
