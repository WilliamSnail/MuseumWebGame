// 槓桿留倉的數字（12-04，數值平衡；docs/規劃/經濟/槓桿留倉規劃.md）
//   node test/sim/stock/sim_hold.cjs --fetch    抓台股、美股 10 年日線（含股利、拆股）到 .claude/scratch/holddata（不進 repo）
//   node test/sim/stock/sim_hold.cjs            算股票（要先抓過）和外匯（用 sim_fx.cjs --fetch 抓的 .claude/scratch/fxdata）
//   node test/sim/stock/sim_hold.cjs holes      只用真的規則重現漏洞（不用資料）
// 只用價格的百分比變動。「跳空」＝這一場的開盤 ÷ 上一場的收盤（加回除息的股利）。美股用正常盤開盤代替盤前第一個價。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_hold"); // 低優先、跟別的大量計算排隊
const fs = require("fs"), path = require("path");
const { load } = require("../../load_shared.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, ".claude", "scratch", "holddata"), FXDIR = path.join(ROOT, ".claude", "scratch", "fxdata");
const args = process.argv.slice(2);
const G = load(), NUM = G.NUM, S = NUM.casino.stock, L = NUM.casino.stockLev;
const US_HOLD_FEE = 0.05; // 建議：美股留倉的手續費 %（一邊；當沖照舊是 0）
const pct = (x, d = 3) => (x * 100).toFixed(d) + "%";
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sum = a => a.reduce((s, x) => s + x, 0);
const money = n => (Math.abs(n) >= 1e8 ? (n / 1e8).toFixed(1) + " 億" : Math.round(n / 1e4).toLocaleString("en-US") + " 萬");
// 代號只放在 functions，這裡從原始碼讀
function symbols() {
  const grab = (file, name) => { const s = fs.readFileSync(path.join(ROOT, "functions", "stock", file), "utf8"), m = s.match(new RegExp("export const " + name + " = (\\{[^}]*\\})")); return new Function("return " + m[1])(); };
  const tw = grab("stock_tw.js", "TW_SYMBOLS"), us = grab("stock_us.js", "US_SYMBOLS");
  return Object.entries(tw).map(([id, c]) => ({ id, mk: "tw", sym: c + (c === "4743" ? ".TWO" : ".TW") })).concat(Object.entries(us).map(([id, sym]) => ({ id, mk: "us", sym })));
}
async function fetchAll() {
  fs.mkdirSync(DIR, { recursive: true });
  const bad = [];
  for (const x of symbols()) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${x.sym}?interval=1d&range=10y&events=div%2Csplit`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) });
      fs.writeFileSync(path.join(DIR, x.id + ".json"), JSON.stringify((await r.json()).chart.result[0]));
    } catch (e) { bad.push(x.sym + " " + e.message); }
  }
  console.log("抓完。失敗：", bad.length ? bad.join("；") : "無");
}
const INDEX = ["bigindex", "nightindex"], LEVERED = ["vaultbrick", "blackbarrel"]; // 指數基金；兩倍商品
function loadStock(x) {
  const f = path.join(DIR, x.id + ".json");
  if (!fs.existsSync(f)) return null;
  const j = JSON.parse(fs.readFileSync(f, "utf8")), q = j.indicators.quote[0], off = j.meta.gmtoffset || 0;
  const dayOf = t => new Date((t + off) * 1000).toISOString().slice(0, 10), divs = {};
  for (const d of Object.values((j.events || {}).dividends || {})) divs[dayOf(d.date)] = (divs[dayOf(d.date)] || 0) + d.amount;
  const bars = j.timestamp.map((t, i) => ({ d: dayOf(t), o: q.open[i], c: q.close[i], h: q.high[i], l: q.low[i] })).filter(b => b.o > 0 && b.c > 0);
  const rows = [];
  for (let i = 1; i < bars.length; i++) {
    const p = bars[i - 1], b = bars[i], nights = Math.round((Date.parse(b.d) - Date.parse(p.d)) / 86400000), dv = (divs[b.d] || 0) / p.c;
    if (nights > 20) continue; // 長期停牌
    const gap = (b.o / p.c - 1) + dv, day = b.c / b.o - 1;
    if (Math.abs(gap) > 3 || (x.mk === "tw" && Math.abs(gap) > 0.25)) continue; // 壞資料（台股有漲跌停；超過 25% 是新上市或沒調整的減資）
    rows.push({ d: b.d, nights, gap, dv, day, cc: (1 + gap) * (1 + day) - 1 });
  }
  return Object.assign({ rows }, x);
}
const stocks = () => symbols().map(loadStock).filter(Boolean);
const groups = A => [["台股 16 支", A.filter(s => s.mk === "tw")], ["美股個股", A.filter(s => s.mk === "us" && !INDEX.includes(s.id) && !LEVERED.includes(s.id))], ["美股指數 2 支", A.filter(s => INDEX.includes(s.id))], ["兩倍商品 2 支", A.filter(s => LEVERED.includes(s.id))]];
const all = list => list.flatMap(s => s.rows);
// 一次進出的固定成本（占部位）：手續費兩邊＋台股證交稅（taxPct）
const trip = (mk, taxPct, fee) => 2 * (fee != null ? fee : S.feeOut[mk] || 0) / 100 + (mk === "tw" ? taxPct / 100 : 0);
const sugTrip = mk => trip(mk, S.taxPct, mk === "us" ? US_HOLD_FEE : null);
// 每一晚的過夜費（占保證金）
const nightLong = (mk, lev, drag) => (lev - 1) * L.byMk[mk].interestPct / 100 + lev * drag / 100;
const nightShort = (mk, lev) => lev * L.byMk[mk].borrowPct / 100;

function drift(A) {
  console.log("== 1 資料和跳空的漂移（10 年日線；股利加回、未扣稅）==");
  console.log("組別           支數  天數    收到開（每場）  平日夜   週末/連假  開到收    收到收（每場）  每個日曆日");
  for (const [n, list] of groups(A)) {
    const r = all(list), wk = r.filter(x => x.nights === 1), we = r.filter(x => x.nights >= 3);
    console.log(`${n.padEnd(8, "　")} ${String(list.length).padStart(4)} ${String(r.length).padStart(6)}   ${pct(mean(r.map(x => x.gap))).padStart(8)}     ${pct(mean(wk.map(x => x.gap))).padStart(8)} ${pct(mean(we.map(x => x.gap))).padStart(8)}  ${pct(mean(r.map(x => x.day))).padStart(8)}  ${pct(mean(r.map(x => x.cc))).padStart(8)}      ${pct(sum(r.map(x => x.cc)) / sum(r.map(x => x.nights))).padStart(8)}`);
  }
}
function holding(A) {
  console.log("\n== 2 做多一直抱著留倉：每個日曆日的期望值（占保證金；股利扣 30% 稅；沒算進出一次的手續費）==");
  console.log("「只收利息」＝規劃現在寫的；「＋0.025%」＝每晚另外照部位收現股的持有成本（stock.holdPct）");
  console.log("組別           倍數   漂移（毛）  只收利息→淨     ＋0.025%→淨    要打平的每晚持有成本（占部位）");
  for (const [n, list] of groups(A)) {
    const r = all(list), mk = n.startsWith("台") ? "tw" : "us", per = sum(r.map(x => x.cc - 0.3 * x.dv)) / sum(r.map(x => x.nights));
    for (const lev of [1, 3, 5]) {
      const gross = lev * per, a = gross - nightLong(mk, lev, 0), b = gross - nightLong(mk, lev, S.holdPct), need = Math.max(0, a / lev);
      console.log(`${n.padEnd(8, "　")} ${String(lev).padStart(3)}×  ${pct(gross).padStart(8)}   ${pct(a).padStart(9)}      ${pct(b).padStart(9)}      ${pct(need)}`);
    }
  }
  const per = A.map(s => ({ s, v: sum(s.rows.map(x => x.cc - 0.3 * x.dv)) / sum(s.rows.map(x => x.nights)) })).sort((a, b) => a.v - b.v);
  console.log(`  單支的每日曆日漂移：中位數 ${pct(per[Math.floor(per.length / 2)].v)}，超過 0.025% 的有 ${per.filter(x => x.v > 0.00025).length}／${per.length} 支（10 年大多頭、又只挑活下來的股票，高估）`);
}
function weekend(A) {
  console.log("\n== 3 只抱一晚／一個週末（收盤前開、下一場開盤平；每次占部位的淨利，扣手續費、稅、過夜費）==");
  console.log("成本照 3 倍算再除以 3。「現在寫的」＝台股平倉課當沖稅 0.15%、只收利息；「建議」＝台股課 0.3%、美股留倉手續費一邊 0.05%、做多另收 0.025%/晚");
  console.log("組別           哪一晚     次數    跳空平均   做多(現在)  做多(建議)  放空(建議)");
  for (const [n, list] of groups(A)) {
    const mk = n.startsWith("台") ? "tw" : "us", r = all(list);
    for (const [wn, f] of [["平日一晚", x => x.nights === 1], ["週末/連假", x => x.nights >= 3]]) {
      const u = r.filter(f), g = mean(u.map(x => x.gap - 0.3 * x.dv)), nn = mean(u.map(x => x.nights)), lev = 3;
      const open = (lev - 1) / lev * L.byMk[mk].interestPct / 100, openS = L.byMk[mk].borrowPct / 100;
      const now = g - trip(mk, L.byMk[mk].taxPct) - open - nn * nightLong(mk, lev, 0) / lev;
      const sug = g - sugTrip(mk) - open - nn * nightLong(mk, lev, S.holdPct) / lev;
      const sh = -mean(u.map(x => x.gap)) - sugTrip(mk) - openS - nn * nightShort(mk, lev) / lev;
      console.log(`${n.padEnd(8, "　")} ${wn.padEnd(6, "　")} ${String(u.length).padStart(6)}   ${pct(g).padStart(8)}   ${pct(now).padStart(8)}    ${pct(sug).padStart(8)}   ${pct(sh).padStart(8)}`);
    }
  }
  // 挑股票：前半段挑週末（和每晚）做多最賺的 5 支，看後半段
  console.log("  挑最會跳的：前 5 年挑跳空最高的 5 支，後 5 年做多的淨利（建議的成本、3 倍、占部位、每次）");
  for (const [wn, f] of [["平日一晚", x => x.nights === 1], ["週末/連假", x => x.nights >= 3]]) {
    for (const mk of ["tw", "us"]) {
      const list = A.filter(s => s.mk === mk && !LEVERED.includes(s.id)), half = "2021-12-01";
      const pick = list.map(s => ({ s, v: mean(s.rows.filter(x => f(x) && x.d < half).map(x => x.gap)), n: s.rows.filter(x => f(x) && x.d < half).length })).filter(x => x.n > 100).sort((a, b) => b.v - a.v).slice(0, 5);
      const u = pick.flatMap(p => p.s.rows.filter(x => f(x) && x.d >= half)), nn = mean(u.map(x => x.nights));
      const net = mean(u.map(x => x.gap - 0.3 * x.dv)) - sugTrip(mk) - 2 / 3 * L.byMk[mk].interestPct / 100 - nn * nightLong(mk, 3, S.holdPct) / 3;
      console.log(`    ${mk === "tw" ? "台股" : "美股"} ${wn}：前半平均跳空 ${pct(mean(pick.map(p => p.v)))} → 後半跳空 ${pct(mean(u.map(x => x.gap)))}、淨 ${pct(net)}／次（${pick.map(p => p.s.id).join("、")}）`);
    }
  }
}
function yearly(A) {
  console.log("\n  平日一晚的跳空（股利扣 30%）／隔天開到收，逐年（全部股票平均）：");
  console.log("  年     台股               美股個股           美股指數");
  const G3 = groups(A).slice(0, 3).map(g => all(g[1]).filter(x => x.nights === 1));
  const years = [...new Set(G3[0].map(x => x.d.slice(0, 4)))].sort().slice(1);
  for (const y of years) console.log(`  ${y}  ` + G3.map(r => { const u = r.filter(x => x.d.startsWith(y)); return (pct(mean(u.map(x => x.gap - 0.3 * x.dv))) + "／" + pct(mean(u.map(x => x.day)))).padEnd(19); }).join(""));
}
function exdiv(A) {
  console.log("\n== 4 除息前後（除息日那一晚抱過去；股利占前收盤）==");
  for (const mk of ["tw", "us"]) {
    const u = all(A.filter(s => s.mk === mk)).filter(x => x.dv > 0), d = u.map(x => x.dv), tax = mk === "tw" ? S.div.taxTw : S.div.taxUs;
    console.log(`  ${mk === "tw" ? "台股" : "美股"}：${u.length} 次，股利平均 ${pct(mean(d), 2)}、最大 ${pct(Math.max(...d), 1)}。做多股利不扣稅的話，比現股多拿 ${pct(mean(d) * tax / 100, 3)}／次（平均）、${pct(Math.max(...d) * tax / 100, 2)}（最大）；除息事件晚到、放空在除息日開盤先平掉的話白賺整個股利`);
  }
}
function gaps(A) {
  console.log("\n== 5 最壞跳空（賠超過保證金 ＝ 倍數 × 反向跳空 − 1；放空怕往上跳、做多怕往下跳）==");
  console.log("市場   最大往下   最大往上    超過這麼多的晚數（10 年全部股票合計）：10%   20%    33%    50%");
  for (const mk of ["tw", "us"]) {
    const r = all(A.filter(s => s.mk === mk)), g = r.map(x => x.gap - x.dv);
    console.log(`${mk === "tw" ? "台股" : "美股"}   ${pct(Math.min(...g), 1).padStart(7)}   ${pct(Math.max(...g), 1).padStart(7)}                                     ` + [0.1, 0.2, 0.333, 0.5].map(t => String(g.filter(v => Math.abs(v) > t + 0.001).length).padStart(5)).join("  "));
  }
  console.log("\n  最大的 10 次（美股）：");
  const top = A.filter(s => s.mk === "us").flatMap(s => s.rows.map(x => ({ id: s.id, sym: s.sym, d: x.d, g: x.gap, n: x.nights }))).sort((a, b) => Math.abs(b.g) - Math.abs(a.g)).slice(0, 10);
  for (const t of top) console.log(`    ${t.sym.padEnd(5)} ${t.d}  ${pct(t.g, 1).padStart(7)}（${t.n} 晚）`);
  console.log("\n  賠超過保證金的部分（莊家要墊的借款），每 1 元保證金、開在最壞那一晚：");
  console.log("  倍數    做多最壞   放空最壞    美股每「支·晚」平均墊（做多／放空）");
  for (const lev of [2, 3, 5]) {
    const g = all(A.filter(s => s.mk === "us")).map(x => x.gap - x.dv), bl = g.map(v => Math.max(0, -lev * v - 1)), bs = g.map(v => Math.max(0, lev * v - 1));
    console.log(`  ${lev}×    ${Math.max(...bl).toFixed(2).padStart(7)}   ${Math.max(...bs).toFixed(2).padStart(7)}      ${pct(mean(bl), 4)}／${pct(mean(bs), 4)}`);
  }
  console.log("\n  全館一晚（10 人、都壓同一支最壞的股票；本金上限照信用，倍數 5× 要 4 級）：");
  const g = all(A.filter(s => s.mk === "us")).map(x => x.gap - x.dv), up = Math.max(...g), dn = -Math.min(...g);
  console.log("  每人留倉本金上限   倍數   外面世界最多被抽（全部壓對）   莊家最多墊（全部壓錯）");
  for (const [cap, tag] of [[L.posLimit, "現在的 5 億"], [50000000, "5,000 萬"], [20000000, "2,000 萬"]]) {
    for (const lev of [3, 5]) {
      const lv = 4, M = cap * (100 + L.stepPct * lv) / 100, prof = L.profitCap * (100 + L.stepPct * lv) / 100;
      const win = 10 * Math.min(prof, M * lev * Math.max(up, dn)), win0 = 10 * M * lev * Math.max(up, dn), bad = 10 * M * Math.max(0, lev * up - 1);
      console.log(`  ${tag.padEnd(9, "　")} ${String(lev).padStart(3)}×   ${money(win).padStart(10)}（沒有淨賺上限時 ${money(win0)}）   ${money(bad).padStart(10)}`);
    }
  }
  console.log("\n  全館每支美股留倉名目有上限時，單支一晚最多墊（3×）：" + [5e7, 1e8, 2e8].map(n => `上限 ${money(n)} → 放空 ${money(n * Math.max(0, up - 1 / 3))}、做多 ${money(n * Math.max(0, dn - 1 / 3))}`).join("；"));
  console.log("\n  兩個帳號對作（同一支各開多、空，輸的那個不還借款）：淨拿 ＝ min(贏的賺, 淨賺上限) − 輸掉的保證金；4 級、5×、本金 ＝ 淨賺上限的一半");
  const M = L.profitCap * 1.8 / 2, cap = L.profitCap * 1.8;
  const vals = all(A.filter(s => s.mk === "us")).map(x => Math.min(cap, 5 * Math.abs(x.gap - x.dv) * M) - M);
  console.log(`    隨便挑一晚：平均 ${money(mean(vals))}；挑得到 |跳空| > 20% 的晚上（${vals.filter(v => v > 0).length} 次／${vals.length}）才賺，那些晚上平均賺 ${money(mean(vals.filter(v => v > 0)))}、最多 ${money(cap - M)}`);
}
// ---------- 外匯 ----------
function fxSeries(iv) {
  const one = f => JSON.parse(fs.readFileSync(path.join(FXDIR, f + ".json"), "utf8"))[iv];
  const T = one("TWD"), J = one("JPY"), E = one("EUR");
  const conv = a => a.map(x => ({ t: x[0], o: x[1], h: x[2], l: x[3], c: x[4] }));
  const jm = new Map(J.map(x => [iv === "1d" ? new Date((x[0] + 43200) * 1000).toISOString().slice(0, 10) : x[0], x]));
  const cross = T.map(x => { const y = jm.get(iv === "1d" ? new Date((x[0] + 43200) * 1000).toISOString().slice(0, 10) : x[0]); return y ? { t: x[0], o: x[1] / y[1], h: x[4] / y[4], l: x[4] / y[4], c: x[4] / y[4] } : null; }).filter(Boolean);
  return [["美元/台幣", conv(T), 0.03], ["日圓/台幣", cross, 0.04], ["歐元/美元", conv(E), 0.02], ["美元/日圓", conv(J), 0.02]];
}
// 壞價：一根跳很遠、下一根跳回大半
const clean = (a, thr) => a.filter((x, i) => { if (!i || i === a.length - 1) return true; const u = x.c / a[i - 1].c - 1, v = a[i + 1].c / x.c - 1; return !(Math.abs(u) > thr && u * v < 0 && Math.abs(v) > 0.7 * Math.abs(u)); });
function fx() {
  if (!fs.existsSync(path.join(FXDIR, "TWD.json"))) return console.log("\n（沒有外匯資料：先跑 node test/sim/sim_fx.cjs --fetch）");
  console.log("\n== 6 外匯：週末跳空（1 小時資料約 2.8 年：週末前最後一根收盤 → 週末後第一根收盤）==");
  console.log("貨幣對      週末數   平均(有號)   中位數|r|   p99      最大往上   最大往下");
  const weekendsBy = {};
  for (const [n, raw] of fxSeries("1h")) {
    const a = clean(raw, 0.006), w = [];
    for (let i = 1; i < a.length; i++) if (a[i].t - a[i - 1].t > 40 * 3600 && a[i].t - a[i - 1].t < 110 * 3600) w.push(a[i].c / a[i - 1].c - 1);
    const ab = w.map(Math.abs).sort((x, y) => x - y);
    weekendsBy[n] = w;
    console.log(`${n.padEnd(6, "　")} ${String(w.length).padStart(6)}   ${pct(mean(w)).padStart(8)}    ${pct(ab[Math.floor(ab.length / 2)])}   ${pct(ab[Math.floor(ab.length * 0.99)], 2)}   ${pct(Math.max(...w), 2).padStart(7)}   ${pct(Math.min(...w), 2).padStart(7)}`);
  }
  console.log("\n  一天、一週的最大反向（10 年日線；一天 ＝ 前收盤到當天最高/最低，一週 ＝ 5 個交易日收盤到收盤。日線偶有壞高低點，超過 8% 的丟掉）");
  console.log("貨幣對      一天最大   一天 p99.9    5 天最大   每晚平均漲跌(有號)   10 年起點到終點");
  const dayW = {};
  for (const [n, a] of fxSeries("1d")) {
    const one = [], five = [], r = [];
    for (let i = 1; i < a.length; i++) { const p = a[i - 1].c, v = Math.max(Math.abs(a[i].c / p - 1), ...[a[i].h, a[i].l].map(x => Math.abs(x / p - 1)).filter(x => x < 0.08)); if (Math.abs(a[i].c / p - 1) < 0.08) { one.push(v); r.push(a[i].c / p - 1); } }
    for (let i = 5; i < a.length; i++) { const v = Math.abs(a[i].c / a[i - 5].c - 1); if (v < 0.15) five.push(v); }
    one.sort((x, y) => x - y); five.sort((x, y) => x - y); dayW[n] = one;
    console.log(`${n.padEnd(6, "　")} ${pct(one[one.length - 1], 2).padStart(8)}   ${pct(one[Math.floor(one.length * 0.999)], 2).padStart(8)}   ${pct(five[five.length - 1], 2).padStart(8)}      ${pct(mean(r), 4).padStart(9)}          ${pct(a[a.length - 1].c / a[0].c - 1, 1)}`);
  }
  const force = NUM.casino.fx.forcePct;
  console.log(`\n== 7 外匯留倉倍數（強平線 ${force}%）==`);
  console.log("倍數   強平要反向   賠超過保證金要反向   10 年日線裡「一天內」碰強平的比例（四對平均，單邊約一半）   2.8 年週末跳空超過（強平／超過保證金）次數");
  const days = Object.values(dayW).flat(), wk = Object.values(weekendsBy).flat();
  for (const lev of [5, 10, 20, 30, 50]) {
    const liq = (100 - force) / 100 / lev, bad = 1 / lev;
    console.log(`${String(lev).padStart(3)}×     ${pct(liq, 2).padStart(7)}        ${pct(bad, 2).padStart(7)}              ${pct(days.filter(v => v > liq).length / days.length / 2, 3).padStart(8)}                                   ${wk.filter(v => Math.abs(v) > liq).length}／${wk.filter(v => Math.abs(v) > bad).length}（共 ${wk.length}）`);
  }
  console.log("\n== 8 外匯每晚收多少（占部位 %；一年 ＝ ×365）；週五抱到週一 ＝ 3 晚 ==");
  console.log("每晚        一年      10 倍時每晚占保證金   週末（3 晚＋價差來回 0.06%）10 倍占保證金");
  for (const n of [0.005, 0.01, 0.015, 0.02]) console.log(`${(n + "%").padEnd(9)} ${(n * 365).toFixed(1).padStart(5)}%     ${(n * 10).toFixed(2).padStart(6)}%                ${((3 * n + 0.06) * 10).toFixed(2)}%`);
}
// 台幣早上跟不跟得上：美元對歐元、日圓在台股收匯後動的方向，台北 08:00 的台幣價反映了嗎？沒反映的話 08:00 照方向開、12:00 平
function monday() {
  if (!fs.existsSync(path.join(FXDIR, "TWD.json"))) return;
  const one = f => JSON.parse(fs.readFileSync(path.join(FXDIR, f + ".json"), "utf8"))["1h"], T = one("TWD"), E = one("EUR"), J = one("JPY");
  const finder = a => t => { let lo = 0, hi = a.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m][0] <= t) lo = m; else hi = m - 1; } return a[lo]; };
  const t = finder(T), e = finder(E), j = finder(J), H = 3600, rows = [];
  for (const d of [...new Set(T.map(x => new Date((x[0] + 8 * H) * 1000).toISOString().slice(0, 10)))]) {
    const m = Date.parse(d + "T00:00:00Z") / 1000 - 8 * H, wd = new Date(d + "T00:00:00Z").getUTCDay();
    if (wd < 1 || wd > 5) continue;
    const ref = wd === 1 ? m - 2 * 86400 + 5 * H : m - 86400 + 16 * H, a = t(m + 8 * H), b = t(m + 12 * H);
    if (b[0] <= m + 9 * H) continue;
    const usd = (-(e(m + 8 * H)[4] / e(ref)[4] - 1) + (j(m + 8 * H)[4] / j(ref)[4] - 1)) / 2, after = b[4] / a[4] - 1;
    if (Math.abs(after) < 0.05) rows.push({ mon: wd === 1, usd, v: Math.sign(usd) * after });
  }
  console.log("\n== 8 之二 台幣早上跟不跟得上（1 小時資料；照美元對歐元、日圓的方向，08:00 開美元/台幣、12:00 平；毛利，價差來回 0.06%）==");
  for (const [n, f] of [["週一", x => x.mon], ["週一、美元動超過 0.1%", x => x.mon && Math.abs(x.usd) > 0.001], ["週二～五", x => !x.mon], ["週二～五、美元動超過 0.1%", x => !x.mon && Math.abs(x.usd) > 0.001]]) {
    const v = rows.filter(f).map(x => x.v), m = mean(v), sdv = Math.sqrt(mean(v.map(x => (x - m) ** 2))), h = v.length >> 1;
    console.log(`${n.padEnd(15, "　")} ${String(v.length).padStart(4)} 次  毛利 ${pct(m)}（t=${(m / sdv * Math.sqrt(v.length)).toFixed(1)}；前半 ${pct(mean(v.slice(0, h)))}、後半 ${pct(mean(v.slice(h)))}）`);
  }
}
// ---------- 用真的規則重現 ----------
function holes() {
  const say = (bad, name, detail) => console.log(`${bad ? "✗ 有洞" : "✓ 已擋"}　${name}\n    ${detail}`);
  console.log("\n== 9 用真的規則重現（shared/stock/lev.js 現在的樣子）==");
  const D = "2026-12-04", t = Date.UTC(2026, 11, 4, 16, 0);
  const src = px => ({ now: () => ({ px: px.v, idx: 10, open: true, lag: 0, stale: false }), path: () => [], close: () => px.v });
  const fresh = () => { const H = load(); H.NUM.casino.grants = []; const house = H.casHouseFix(H.casHouseNew(), D).house; H.casStockHouseFix(house); const w = H.casWalletFix(H.casWalletNew(), D); w.chips = 1e9; return { H, house, w }; };
  { const { H, house, w } = fresh(), px = { v: 1000 }, D2 = "2026-12-05";
    const r = H.casLevOpen(w, house, { id: "bigindex", side: "long", lev: 1, margin: 10000000, hold: true }, D, t, src(px));
    const c0 = w.chips; if (r.ok) H.casLevSweep(w, house, D2, t + 86400000, { now: () => ({ px: px.v, idx: 0, open: true }), path: () => [px.v], close: () => px.v });
    const night = c0 - w.chips;
    say(!r.ok || !(r.cost.total > 0 && night > 0), "美股 1 倍做多留倉：開倉和過夜都要收得到錢（決定 0172）", r.ok ? `部位 ${money(r.pos.notional)}：開倉費用 ${Math.round(r.cost.total).toLocaleString("en-US")}、過一晚 ${Math.round(night).toLocaleString("en-US")}` : r.reason); }
  { const { H, house, w } = fresh(), day2 = "2026-12-03";
    H.casLevFix(w, D);
    const cap = H.casLevProfitCap(H.casLevLevel(w)), c0 = w.chips;
    for (let i = 0; i < 6; i++) w.lev.pos.push({ no: i + 1, id: "greeneye", side: "long", lev: 2, qty: 100000, entry: 100, notional: 10000000, margin: 5000000, fee: 0, day: i % 2 ? D : day2, at: 0, chk: 0, peg: 0, px: 100 });
    const px = { v: 300 };
    H.casLevSweep(w, house, D, t, { now: () => ({ px: px.v, idx: 10, open: false }), path: () => [], close: () => px.v });
    const got = w.chips - c0 - 30000000;
    say(got > cap * 2.01, "一天淨賺上限：兩個日子的倉交錯結算，最多各拿一個上限", `上限 ${money(cap)}；同一次結算 6 筆（開倉日交錯兩天，每筆賺 2,000 萬），實拿 ${money(got)}`); }
}
(async () => {
  if (args.includes("--fetch")) return fetchAll();
  if (args.includes("holes")) return holes();
  const A = stocks();
  if (!A.length) console.log("（沒有股票資料：先跑 --fetch）"); else { drift(A); yearly(A); holding(A); weekend(A); exdiv(A); gaps(A); }
  fx(); monday(); holes();
})();
