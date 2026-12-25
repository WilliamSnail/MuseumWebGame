// 佩佩賽跑押籌碼：即時賠率算不算得出來、莊家優勢守不守得住、一場多長。規則在 sim_pepe_race.cjs
//   node test/sim/boardgame/sim_race_odds.cjs [場數=600] [種子=1] [跑道格數=16]
// 一段：先加油（最多人加油的那隻，這段多跑一格）、丟抱枕 → 算賠率 → 押第一次 → 跑三隻 → 重算賠率 → 押第二次 → 跑兩隻 → 結算
const { ri, shuffle, copy, move, rank, start, best, L } = require("./sim_pepe_race.cjs");
const N = +process.argv[2] || 600, EDGE = 0.04, MAXM = 20;
const PERM = n => n < 2 ? [[...Array(n).keys()]] : PERM(n - 1).flatMap(p => Array.from({ length: n }, (_, i) => [...p.slice(0, i), n - 1, ...p.slice(i)]));
// 這段第一的機率，全部排出來算（不是抽樣，所以沒有誤差）。順序是跑的時候才抽，沒有人先知道。things 只看不拿掉，跟真的跑一樣：踩到就收掉
function exact(cells, left, up, things) {
  const a = [0, 0, 0, 0, 0], z = [0, 0, 0, 0, 0]; let all = 0;
  const go = (c, rest, w, th) => {
    if (!rest.length || c[L].length) { const r = rank(c); a[r[0]] += w; z[r[4]] += w; all += w; return; }
    for (let i = 0; i < rest.length; i++) for (let n = 1; n <= 3; n++) { const d = copy(c); let t2 = th; move(d, rest[i], n + (rest[i] === up ? 1 : 0), th, x => { t2 = Object.assign({}, th); for (const k in t2) if (t2[k] === x) delete t2[k]; }); go(d, rest.filter((_, j) => j !== i), w / rest.length / 3, t2); }
  };
  go(cells, left, 1, things); return Object.assign(a.map(x => x / all), { last: z.map(x => x / all) });
}
const odds = (p, e = EDGE) => (p > 0 ? Math.min(MAXM, Math.floor((1 - e) / p * 10 + 1e-9) / 10) : 0);
if (require.main !== module) { module.exports = { exact, odds, EDGE }; return; }
const ret = {}, add = (k, win, m) => { const r = ret[k] || (ret[k] = [0, 0, 0]); r[0]++; r[1] += win ? m : 0; r[2] += win ? 1 : 0; };
let legs = 0, ms = 0, calls = 0, worst = 0, fav = [0, 0, 0], sure = 0, legN = [], cal = {};
for (let g = 0; g < N; g++) {
  const c = start(); let n = 0;
  while (!c[L].length) {
    n++; const up = ri(5), th = {}, free = []; for (let i = 1; i < L; i++) if (!c[i].length) free.push(i); if (free.length) th[free[ri(free.length)]] = { d: 1 }; // 有人加油、丟了一個抱枕
    let left = [0, 1, 2, 3, 4]; const bets = [];
    for (const [t, k] of [[0, 3], [1, 2]]) {
      if (c[L].length) break; const t0 = process.hrtime.bigint(), p = exact(c, left, up, th), d = Number(process.hrtime.bigint() - t0) / 1e6; ms += d; calls++; worst = Math.max(worst, d);
      const m = p.map(x => odds(x)), top = best(p), low = best(p.map(x => (x > 0.02 ? -x : -9))); fav[t] += p[top]; if (m[top] <= 1) sure++;
      bets.push([`第${t + 1}次 押最可能的`, top, m[top], p], [`第${t + 1}次 押最不可能的`, low, m[low]], [`第${t + 1}次 押加油的那隻`, up, m[up]], [`第${t + 1}次 亂押`, ...(x => [x, m[x]])(ri(5))]);
      const q = p.last, m2 = q.map(x => odds(x)), bot = best(q), rr = ri(5); bets.push([`第${t + 1}次 押墊底最可能的`, bot, m2[bot], null, 4], [`第${t + 1}次 亂押墊底`, rr, m2[rr], null, 4]);
      for (let i = 0; i < k && !c[L].length; i++) { const x = left.splice(ri(left.length), 1)[0]; move(c, x, 1 + ri(3) + (x === up ? 1 : 0), th, y => { for (const q in th) if (th[q] === y) delete th[q]; }); }
    }
    const rr = rank(c), w = rr[0]; for (const [k, x, m, q] of bets) { if (!k.endsWith('最可能的') || q == null) continue; q.forEach((v, i) => { const b = Math.min(9, Math.floor(v * 10)), z = cal[b] || (cal[b] = [0, 0, 0]); z[0]++; z[1] += v; z[2] += i === w ? 1 : 0; }); } for (const [k, x, m, , at] of bets) if (m >= 1.1) add(k, x === rr[at || 0], m);
  }
  legs += n; legN.push(n);
}
legN.sort((a, b) => a - b);
console.log(`跑道 ${L} 格：一場 ${(legs / N).toFixed(1)} 段（${legN[Math.floor(N * .05)]}～${legN[Math.floor(N * .95)]}）；算一次賠率平均 ${(ms / calls).toFixed(1)} 毫秒、最慢 ${worst.toFixed(0)}；最可能的那隻：第一次 ${Math.round(fav[0] / legs * 100)}%、第二次 ${Math.round(fav[1] / legs * 100)}%；賠率不到 1.1 不能押的 ${sure} 次`);
console.log('算的機率對不對（算的／真的）：' + Object.keys(cal).map(b => `${(cal[b][1] / cal[b][0] * 100).toFixed(1)}/${(cal[b][2] / cal[b][0] * 100).toFixed(1)}`).join('｜'));
for (const k in ret) { const [a, b, w] = ret[k]; console.log(`${k}：押 1 拿回 ${(b / a).toFixed(3)}，中 ${Math.round(w / a * 100)}%（${a} 筆）`); }
