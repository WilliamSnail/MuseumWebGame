// 佩佩賽跑的賠率模擬（決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第三節）：五隻各一條跑道、同時跑，每一拍走 0～4 格，照能力、狀態、長度、地板抽。
// 誰第一、前兩名的機率全部算出來（不是抽樣），再真的跑，看算的對不對、哪種押法會賺、好不好看。
// 用法：node test/sim/casino/sim_race_odds.cjs [場數 2000] [種子 1]；場數寫 0 ＝ 只列每隻在每種場地會贏的機率（全部算出來）
const N = +(process.argv[2] || 2000), EDGE = 0.04, TOP = 20, LOW = 1.1, NAME = ["紅", "黃", "綠", "黑", "虹彩"];
// 能力 1～5：sp 速度、st 耐力、kick 衝刺、foot 腳步；run 跑法 1 衝前面、0 跟中間、-1 放後面；mood 狀態影響幾倍
const PEPE = [{ sp: 5, st: 2, kick: 2, foot: 2, run: 1 }, { sp: 3, st: 2, kick: 2, foot: 5, run: 0 }, { sp: 3, st: 5, kick: 2, foot: 3, run: 0 }, { sp: 3, st: 2, kick: 5, foot: 3, run: -1 }, { sp: 3, st: 3, kick: 3, foot: 3, run: 0, mood: 2 }];
const LEN = [20, 28, 36], LENN = ["短", "中", "長"], FLOOR = ["乾的", "剛打蠟"], BASE = [0.10, 0.20, 0.31, 0.25, 0.14];
const K = { sp: 0.07, st: 0.08, tire: 14, kick: 0.11, kickAt: 10, foot: 0.075, run: 0.10, form: 0.10 };
let seed = +process.argv[3] || 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n), T = 60; // 超過 T 拍的機率小到不算
// 站在第 x 格時，下一拍走 0～4 格的機率。能力只改「比較容易走多格還是少格」；每隻只看自己，所以可以全部算出來
function stepP(i, x, L, wax, form) {
  const a = PEPE[i], q = Math.max(0, x) / L;
  let z = K.sp * (a.sp - 3) + K.form * (1 - form) * (a.mood || 1) + (q < 1 / 3 ? K.run * a.run : q > 2 / 3 ? -K.run * a.run : 0);
  z += K.st * (a.st - 3) * Math.max(0, x - K.tire) / 10 + (L - x <= K.kickAt ? K.kick * (a.kick - 3) : 0) + (wax ? K.foot * (a.foot - 3) : 0);
  const w = BASE.map((b, k) => b * Math.exp(z * (k - 2))), s = w[0] + w[1] + w[2] + w[3] + w[4]; return w.map(v => v / s);
}
const table = (i, L, wax, form) => Array.from({ length: L }, (_, x) => stepP(i, x, L, wax, form));
// 抱枕、香蕉皮在第 c 格，跨過去就多一格／少一格。照格子由小到大處理，每樣只算一次（used 是用過哪幾樣），不然退回去會再滑一次
function land(x, s, things, used) { let y = x + s, u = used; things.forEach(([c, d], i) => { if (!(u >> i & 1) && x < c && y >= c) { y += d; u |= 1 << i; } }); return [y, u]; }
// 每隻的成績：先看第幾拍到，再看衝過頭幾格。數字越小越好
const keyOf = (t, over) => t * 6 - Math.min(5, over);
function dist(tb, L, plus, things) {
  const M = 1 << things.length, out = new Float64Array(T * 6 + 6), to = new Int16Array(L * M * 5); let at = new Float64Array(L * M); at[plus * M] = 1; // 站在哪一格 × 踩過哪幾樣
  for (let x = 0; x < L; x++) for (let u = 0; u < M; u++) for (let s = 0; s < 5; s++) { const [y, w] = land(x, s, things, u); to[(x * M + u) * 5 + s] = y >= L ? -1 - (y - L) : y * M + w; }
  for (let t = 1, rest = 1; t <= T && rest > 1e-12; t++) { const nx = new Float64Array(L * M); rest = 0; for (let i = 0; i < L * M; i++) { const q = at[i]; if (!q) continue; const p = tb[Math.floor(i / M)]; for (let s = 0; s < 5; s++) { const n = to[i * 5 + s], v = q * p[s]; if (n < 0) out[keyOf(t, -1 - n)] += v; else { nx[n] += v; rest += v; } } } at = nx; }
  return out;
}
function probs(D) { // 同一拍、衝過頭一樣多 ＝ 平手，抽籤
  const M = D[0].length, tail = D.map(d => { const a = new Float64Array(M + 1); for (let i = M - 1; i >= 0; i--) a[i] = a[i + 1] + d[i]; return a; });
  const first = [0, 0, 0, 0, 0], two = [0, 0, 0, 0, 0];
  for (let i = 0; i < 5; i++) for (let k = 0; k < M; k++) { const me = D[i][k]; if (me < 1e-15) continue;
    let st = [[1, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; // st[贏我的有幾隻][平手有幾隻]，贏我的兩隻以上就不用算
    for (let j = 0; j < 5; j++) if (j !== i) { const eq = D[j][k], lo = tail[j][k + 1], hi = Math.max(0, 1 - eq - lo), n = [[0, 0, 0, 0, 0], [0, 0, 0, 0, 0]]; for (let a = 0; a < 2; a++) for (let b = 0; b < 5; b++) { const v = st[a][b]; if (!v) continue; n[a][b] += v * lo; if (b < 4) n[a][b + 1] += v * eq; if (!a) n[1][b] += v * hi; } st = n; }
    for (let b = 0; b < 5; b++) { first[i] += me * st[0][b] / (b + 1); two[i] += me * (st[0][b] * Math.min(1, 2 / (b + 1)) + st[1][b] / (b + 1)); } }
  return { first, two };
}
const odds = p => Math.min(TOP, Math.floor((1 - EDGE) / p * 10) / 10);
if (!N) { // 每種場地、所有狀態全部算
  const all = [0, 0, 0, 0, 0]; let lo = 1, hi = 0;
  for (let l = 0; l < 3; l++) for (let wax = 0; wax < 2; wax++) {
    const D = [0, 1, 2, 3, 4].map(i => [0, 1, 2].map(f => dist(table(i, LEN[l], wax, f), LEN[l], 0, []))), sum = [0, 0, 0, 0, 0], W = [0.25, 0.5, 0.25];
    for (let n = 0; n < 243; n++) { const f = [0, 1, 2, 3, 4].map(i => Math.floor(n / 3 ** i) % 3), w = f.reduce((a, x) => a * W[x], 1); probs(f.map((x, i) => D[i][x])).first.forEach((p, i) => { sum[i] += w * p; lo = Math.min(lo, p); hi = Math.max(hi, p); }); }
    sum.forEach((p, i) => { all[i] += p / 6; }); console.log(`${LENN[l]}（${LEN[l]} 格）${FLOOR[wax]}：` + sum.map((p, i) => `${NAME[i]} ${Math.round(p * 100)}%`).join("、"));
  }
  console.log("平均：" + all.map((p, i) => `${NAME[i]} ${(p * 100).toFixed(1)}%`).join("、") + `；單場最低 ${(lo * 100).toFixed(0)}%、最高 ${(hi * 100).toFixed(0)}%`); process.exit(0);
}
const R = {}, cal = { first: [], two: [] }, add = (k, hit, m) => { if (m < LOW) return; const r = R[k] || (R[k] = [0, 0, 0, 0]); r[0]++; if (hit) { r[1] += m; r[2]++; r[3] += m * m; } };
let ms = 0, slow = 0, beats = 0, lead = 0, late = 0, close = 0, photo = 0, fav = 0, cheerA = 0, cheerB = 0, oA = 0, oB = 0, no = 0;
const home = [0, 0, 0, 0, 0];
for (let g = 0; g < N; g++) {
  const L = LEN[ri(3)], wax = ri(2), form = Array.from({ length: 5 }, () => [0, 1, 1, 2][ri(4)]), tb = form.map((f, i) => table(i, L, wax, f)), up = ri(5), th = [[], [], [], [], []], plus = i => i === up ? 1 : 0;
  const was = probs(tb.map(t => dist(t, L, 0, []))), only = probs(tb.map((t, i) => dist(t, L, plus(i), []))); cheerA += was.first[up]; cheerB += only.first[up]; oA += odds(was.first[up]); oB += odds(only.first[up]);
  if (rnd() < 0.6) th[ri(5)].push([4 + ri(L - 10), 1]); if (rnd() < 0.6) { const j = ri(5), c = 4 + ri(L - 10); if (!th[j].some(x => Math.abs(x[0] - c) < 2)) th[j].push([c, -1]); } th.forEach(a => a.sort((p, q) => p[0] - q[0]));
  const t0 = process.hrtime.bigint(), P = probs(tb.map((t, i) => dist(t, L, plus(i), th[i]))), d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; slow = Math.max(slow, d);
  const left = th.map(a => a.map(x => x.slice())); // 真的跑用另一種寫法：踩到就從跑道上拿掉，才對得出算法有沒有錯
  const pos = [0, 1, 2, 3, 4].map(plus), key = [0, 0, 0, 0, 0]; let t = 0, top = -1, at34 = -1, done = false;
  while (key.some(k => !k)) { t++; for (let i = 0; i < 5; i++) if (!key[i]) { let x = rnd(), k = 0; const p = tb[i][pos[i]]; while (k < 4 && x >= p[k]) x -= p[k++]; const from = pos[i]; pos[i] += k; while (left[i].length && from < left[i][0][0] && pos[i] >= left[i][0][0]) pos[i] += left[i].shift()[1]; if (pos[i] >= L) key[i] = keyOf(t, pos[i] - L); }
    if (done) continue; if (key.some(k => k)) { done = true; beats += t; continue; }
    const b = pos.indexOf(Math.max(...pos)); if (top < 0) top = b; else if (pos[b] > pos[top]) { lead++; top = b; } if (at34 < 0 && pos[top] >= L * 0.75) at34 = top; }
  const rk = [0, 1, 2, 3, 4].map(i => [key[i], rnd(), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map(x => x[2]); home[rk[0]]++;
  if (at34 >= 0 && rk[0] !== at34) late++; const k0 = key[rk[0]], k1 = key[rk[1]]; if (Math.ceil(k0 / 6) === Math.ceil(k1 / 6)) close++; if (k0 === k1) photo++;
  for (const [k, hit] of [["first", i => rk[0] === i], ["two", i => rk[0] === i || rk[1] === i]]) {
    P[k].forEach((p, i) => { const c = cal[k][Math.floor(p * 10)] || (cal[k][Math.floor(p * 10)] = [0, 0, 0]); c[0]++; c[1] += p; if (hit(i)) c[2]++; });
    const name = k === "first" ? "第一" : "前兩名", hot = P[k].indexOf(Math.max(...P[k])), cold = P[k].indexOf(Math.min(...P[k])), any = ri(5); if (k === "first") fav += P[k][hot]; if (odds(P[k][hot]) < LOW) no++;
    for (const [w, i] of [["最可能的", hot], ["最不可能的", cold], ["加油的那隻", up], ["亂押", any], ["有香蕉皮的", th.findIndex(a => a.some(x => x[1] < 0))], ["有抱枕的", th.findIndex(a => a.some(x => x[1] > 0))]]) if (i >= 0) add(`${name} 押${w}`, hit(i), odds(P[k][i])); }
}
const pc = x => Math.round(x / N * 100) + "%";
console.log(`到第一名衝線 ${(beats / N).toFixed(1)} 拍；換第一名 ${(lead / N).toFixed(1)} 次；跑到四分之三時的第一名最後沒贏 ${pc(late)}；前兩名同一拍衝線 ${pc(close)}、完全平手要抽籤 ${pc(photo)}；最熱門的 ${pc(fav)}；各隻贏 ${home.map((n, i) => NAME[i] + pc(n)).join("、")}；算一次賠率平均 ${(ms / N).toFixed(2)} 毫秒、最慢 ${slow.toFixed(0)}；不能押的 ${no}`);
console.log(`幫一隻加油：會第一的機率 ${pc(cheerA)} → ${pc(cheerB)}，賠率 ${(oA / N).toFixed(1)} → ${(oB / N).toFixed(1)}`);
for (const k of ["first", "two"]) console.log(`${k === "first" ? "第一" : "前兩名"}，算的／真的：` + cal[k].filter(Boolean).filter(c => c[0] > 100).map(c => `${(c[1] / c[0] * 100).toFixed(1)}/${(c[2] / c[0] * 100).toFixed(1)}`).join("｜"));
for (const k of Object.keys(R)) { const [n, s, h, q] = R[k], m = s / n; console.log(`${k}：押 1 拿回 ${m.toFixed(3)}（誤差 ±${(2 * Math.sqrt(Math.max(0, q / n - m * m) / n)).toFixed(3)}），中 ${Math.round(h / n * 100)}%（${n} 筆）`); }
