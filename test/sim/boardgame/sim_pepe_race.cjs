// 佩佩賽跑的規則模擬（docs/規劃/多人/佩佩賽跑規劃.md）。還沒有正式的規則檔，規則先寫在這裡；之後 shared/ 有了就改讀那份。
//   node test/sim/boardgame/sim_pepe_race.cjs [場數=4000] [種子=1] [跑道格數=20]
// 印三樣：每一步猜得準不準（拿來定分數）、一場幾段幾步、各種玩法的平均分和拿第一的比例
const [N = 4000, SEED = 1, L = 20] = process.argv.slice(2).map(Number);
const PEPES = 5, STEPS = [1, 2, 3];
let s = SEED >>> 0;
const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n), shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = ri(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// cells[格] ＝ 由下往上的佩佩；things[格] ＝ { d: +1 抱枕／-1 香蕉皮, by }
const copy = c => c.map(x => x.slice());
function move(cells, p, n, things, hit) {
  const at = cells.findIndex(x => x.includes(p)), k = cells[at].indexOf(p), up = cells[at].splice(k);
  let to = Math.min(L, at + n), under = false;
  const th = things && things[to];
  if (th && to < L) { if (hit) hit(th); under = th.d < 0; to += th.d; }
  cells[to] = under ? up.concat(cells[to]) : cells[to].concat(up);
}
const rank = cells => { const r = []; for (let i = L; i >= 0; i--) for (let j = cells[i].length - 1; j >= 0; j--) r.push(cells[i][j]); return r; };
const start = () => { const c = Array.from({ length: L + 1 }, () => []); for (const p of shuffle([0, 1, 2, 3, 4])) c[ri(3)].push(p); return c; };
// 這段剩下的隨便跑 m 次：每隻第一、第二的機率
function guess(cells, left, things, m = 60) {
  const a = Array(PEPES).fill(0), b = Array(PEPES).fill(0);
  for (let i = 0; i < m; i++) { const c = copy(cells); for (const p of shuffle(left.slice())) { move(c, p, STEPS[ri(3)], things); if (c[L].length) break; } const r = rank(c); a[r[0]]++; b[r[1]]++; }
  return { first: a.map(x => x / m), second: b.map(x => x / m) };
}
function guessAll(cells, left, m = 60) { // 整場：一段一段跑到有人過終點
  const a = Array(PEPES).fill(0);
  for (let i = 0; i < m; i++) { const c = copy(cells); let l = left.slice(); while (!c[L].length) { if (!l.length) l = [0, 1, 2, 3, 4]; move(c, l.splice(ri(l.length), 1)[0], STEPS[ri(3)]); } a[rank(c)[0]]++; }
  return a.map(x => x / m);
}
const best = a => a.indexOf(Math.max(...a));
module.exports = { rnd, ri, shuffle, copy, move, rank, start, guess, guessAll, best, L };
if (require.main !== module) return;

// 一、猜得準不準：每一步、每一段，照機率挑最可能的那隻，真的中的比例
const acc = Array.from({ length: 5 }, () => [0, 0, 0]), all = {}, legsN = [], stepsN = [];
let upset = 0, lastWin = 0, ride = 0, moves = 0;
for (let g = 0; g < Math.min(N, 1500); g++) {
  const c = start(); let legs = 0, steps = 0; const pend = []; let lead0 = -1, last0 = -1;
  while (!c[L].length) {
    legs++; const left = shuffle([0, 1, 2, 3, 4]), mine = [], r0 = rank(c); lead0 = r0[0]; last0 = r0[4];
    pend.push([legs, best(guessAll(c, left, 80))]);
    for (let t = 0; t < 5 && !c[L].length; t++) { mine.push([t, best(guess(c, left.slice(t), null, 80).first)]); const at = c.findIndex(x => x.includes(left[t])); moves++; if (c[at].length - 1 > c[at].indexOf(left[t])) ride++; move(c, left[t], STEPS[ri(3)]); steps++; }
    const r = rank(c); for (const [t, p] of mine) { acc[t][2]++; if (r[0] === p) acc[t][0]++; else if (r[1] === p) acc[t][1]++; }
  }
  const w = rank(c)[0]; if (w !== lead0) upset++; if (w === last0) lastWin++;
  for (const [l, p] of pend) { (all[l] = all[l] || [0, 0])[1]++; if (p === w) all[l][0]++; }
  legsN.push(legs); stepsN.push(steps);
}
const pc = (a, b) => Math.round(a / b * 100) + "%", avg = a => (a.reduce((x, y) => x + y, 0) / a.length).toFixed(1), q = (a, f) => a.slice().sort((x, y) => x - y)[Math.floor(a.length * f)];
console.log("猜這段第一（挑最可能的）：", acc.map((x, t) => `第${t + 1}步 中${pc(x[0], x[2])} 第二${pc(x[1], x[2])}`).join("｜"));
console.log("猜整場第一：", Object.entries(all).filter(([, v]) => v[1] > 80).map(([l, v]) => `第${l}段 ${pc(v[0], v[1])}`).join("｜"));
console.log(`一場 ${avg(legsN)} 段（${q(legsN, .05)}～${q(legsN, .95)}）、${avg(stepsN)} 步（${q(stepsN, .05)}～${q(stepsN, .95)}）；最後一段開始時第一名最後沒贏 ${pc(upset, legsN.length)}、最後一名逆轉 ${pc(lastWin, legsN.length)}；有載人的移動 ${pc(ride, moves)}`);
