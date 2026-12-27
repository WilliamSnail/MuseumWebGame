// 佩佩賽跑的賠率模擬（決定 0265，docs/規劃/多人/佩佩賽跑規劃.md 第三節）：五隻各一條跑道、同時跑，每一拍走 0～4 格，照能力、狀態、賽道（長度、彎、坡）、地板抽。
// 誰第一、前兩名的機率全部算出來（不是抽樣），再真的跑，看算的對不對、哪種押法會賺、好不好看。
// 用法：node test/sim/casino/sim_race_odds.cjs [場數 2000] [種子 1]；場數寫 0 ＝ 只列每隻在每種場地會贏的機率（全部算出來）
// 機率、賠率、走一拍、踩東西都讀規則那幾支（shared/casino/race_odds.js、race.js），這裡不另外抄
const { load } = require("../core/load.cjs");
const G = load(), C = G.NUM.casino.race;
const N = +(process.argv[2] || 2000), LOW = C.low, NAME = ["紅", "黃", "綠", "黑", "虹彩"];
const LEN = [50, 75, 105], LENN = ["短", "中", "長"], FLOOR = ["乾的", "剛打蠟"];
let seed = +process.argv[3] || 1;
const rnd = () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const ri = n => Math.floor(rnd() * n), keyOf = G.casRaceKey;
const table = (i, c, cells) => [false, true].map(slow => Array.from({ length: c.L }, (_, x) => G.casRaceStepP(i, x, c.L, c.wax, c.form[i], cells[x], slow))); // [平常的, 落後時的]
const odds = G.casRaceMult; // 不能押的回 0
const probs = (c, form, up, th) => G.casRaceProbs({ ...c, form, up, things: th.flatMap((a, p) => a.map(([at, d]) => ({ p, at, d }))) });
if (!N) { // 照賽道長短分三堆，各抽賽道全部算（狀態都普通）
  const all = [0, 0, 0, 0, 0]; let lo = 1, hi = 0;
  for (let l = 0; l < 3; l++) for (let wax = 0; wax < 2; wax++) {
    const sum = [0, 0, 0, 0, 0]; let n = 0;
    for (let race = 0; n < 60; race++) { const t = G.casRaceTrack(race); if (Math.min(2, Math.floor((t.L - 50) / 19)) !== l) continue; n++; probs({ ...t, wax }, [1, 1, 1, 1, 1], null, []).first.forEach((p, i) => { sum[i] += p / 60; lo = Math.min(lo, p); hi = Math.max(hi, p); }); }
    sum.forEach((p, i) => { all[i] += p / 6; }); console.log(`${LENN[l]}賽道 ${FLOOR[wax]}：` + sum.map((p, i) => `${NAME[i]} ${Math.round(p * 100)}%`).join("、"));
  }
  console.log("平均：" + all.map((p, i) => `${NAME[i]} ${(p * 100).toFixed(1)}%`).join("、") + `；單場最低 ${(lo * 100).toFixed(0)}%、最高 ${(hi * 100).toFixed(0)}%`); process.exit(0);
}
const R = {}, cal = { first: [], two: [] }, add = (k, hit, m) => { if (m < LOW) return; const r = R[k] || (R[k] = [0, 0, 0, 0]); r[0]++; if (hit) { r[1] += m; r[2]++; r[3] += m * m; } };
let ms = 0, slow = 0, beats = 0, lead = 0, late = 0, close = 0, photo = 0, fav = 0, cheerA = 0, cheerB = 0, oA = 0, oB = 0, no = 0;
const home = [0, 0, 0, 0, 0];
for (let g = 0; g < N; g++) {
  const c = G.casRaceCond(rnd), L = c.L, form = c.form, cells = G.casRaceCells(c), tb = form.map((f, i) => table(i, c, cells)), up = ri(5), th = [[], [], [], [], []];
  const eff = G.casRaceEff(cells, c.L); // 上坡的追趕比法（決定 0282）
  const was = probs(c, form, null, []), only = probs(c, form, up, []); cheerA += was.first[up]; cheerB += only.first[up]; oA += odds(was.first[up]); oB += odds(only.first[up]);
  if (rnd() < 0.6) th[ri(5)].push([4 + ri(L - C.itemTail - 3), 1]); if (rnd() < 0.6) { const j = ri(5), c = 4 + ri(L - C.itemTail - 3); if (!th[j].some(x => Math.abs(x[0] - c) < 2)) th[j].push([c, -1]); } th.forEach(a => a.sort((p, q) => p[0] - q[0]));
  const t0 = process.hrtime.bigint(), P = probs(c, form, up, th), d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; slow = Math.max(slow, d);
  const left = th.map(a => a.map(x => x.slice())); // 真的跑用另一種寫法：踩到就從跑道上拿掉，才對得出算法有沒有錯
  const pos = [0, 1, 2, 3, 4].map(i => (i === up ? C.cheerPlus : 0)), key = [0, 0, 0, 0, 0]; let t = 0, top = -1, at34 = -1, done = false;
  while (key.some(k => !k)) { t++; for (let i = 0; i < 5; i++) if (!key[i]) { let x = rnd(), k = 0; const p = tb[i][+G.casRaceSlow(pos[i], t, eff)][pos[i]]; while (k < 4 && x >= p[k]) x -= p[k++]; const from = pos[i]; pos[i] += k; while (left[i].length && from < left[i][0][0] && pos[i] >= left[i][0][0]) pos[i] += left[i].shift()[1]; if (pos[i] >= L) key[i] = keyOf(t, pos[i] - L); }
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
