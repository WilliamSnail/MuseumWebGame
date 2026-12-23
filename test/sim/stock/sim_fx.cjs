// 外匯的數值（12-04，數值平衡；決定 0171、docs/規劃/經濟/外匯規劃.md）
//   node test/sim/stock/sim_fx.cjs --fetch        抓資料到 .claude/scratch/fxdata（不進 repo）：Yahoo 公開圖表介面的 TWD=X、JPY=X、EURUSD=X，
//                                           1 分鐘（最近 29 天）、5 分鐘（60 天）、1 小時（730 天）、日線（10 年），約 17 MB
//   node test/sim/stock/sim_fx.cjs [資料夾]        算全部
//   node test/sim/stock/sim_fx.cjs holes           只用真的規則重現漏洞（不用資料；改完規則重跑看「有洞」變「已擋」）
// 只用價格的百分比變動，跟遊戲價放大幾倍無關。日圓/台幣 ＝ 美元/台幣 ÷ 美元/日圓（同一個時間點）。
// 「下一次更新的價成交」：看到第 t 分鐘的價下單，用第 t+1 分鐘的價成交；平倉也一樣。
const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_fx"); // 低優先、跟別的大量計算排隊
const fs = require("fs"), path = require("path");
const args = process.argv.slice(2);
const DIR = args.find(a => !a.startsWith("--") && a !== "holes") || path.join(__dirname, "..", "..", "..", ".claude", "scratch", "fxdata");
const RAW = { TWD: "TWD=X", JPY: "JPY=X", EUR: "EURUSD=X" };
const PAIRS = [["usdtwd", "美元/台幣"], ["jpytwd", "日圓/台幣"], ["eurusd", "歐元/美元"], ["usdjpy", "美元/日圓"]];
const SPREADS = [0.005, 0.01, 0.015, 0.02, 0.03, 0.05, 0.08, 0.1]; // 一邊（開、平各收一次），% 名目
const SUGGEST = { usdtwd: 0.03, jpytwd: 0.04, eurusd: 0.02, usdjpy: 0.02 }; // 一邊 %（跟 NUM.casino.fx.spread 的草稿一樣），下面第 4、5 節用它算
const pct = (x, d = 3) => (x * 100).toFixed(d) + "%";
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
const quant = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
const day = t => new Date((t + 3 * 3600) * 1000).toISOString().slice(0, 10); // 遊戲日：台灣 05:00 ＝ UTC 21:00 換日

async function fetchAll() {
  fs.mkdirSync(DIR, { recursive: true });
  const get = async (s, q) => { const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?${q}`, { headers: { "User-Agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(20000) }); const c = (await r.json()).chart.result[0], k = c.indicators.quote[0]; return (c.timestamp || []).map((t, i) => [t, k.open[i], k.high[i], k.low[i], k.close[i]]).filter(x => x[4] > 0); };
  const now = Math.floor(Date.now() / 1000), D = 86400;
  for (const [id, s] of Object.entries(RAW)) {
    const m = new Map();
    for (let a = now - 29 * D; a < now; a += 7 * D) for (const x of await get(s, `interval=1m&period1=${a}&period2=${Math.min(now, a + 7 * D)}`)) m.set(x[0], x);
    const out = { "1m": [...m.values()].sort((a, b) => a[0] - b[0]) };
    for (const [iv, range] of [["5m", "60d"], ["1h", "730d"], ["1d", "10y"]]) out[iv] = await get(s, `interval=${iv}&range=${range}`);
    fs.writeFileSync(path.join(DIR, id + ".json"), JSON.stringify(out));
    console.log("抓到", id, Object.entries(out).map(([k, v]) => `${k} ${v.length}`).join("、"));
  }
}
const files = {};
const raw = id => files[id] || (files[id] = JSON.parse(fs.readFileSync(path.join(DIR, id + ".json"), "utf8")));
// 一對、一種間隔 → [[t, 收盤]]
function series(pair, iv) {
  const key = x => (iv === "1d" ? day(x[0] + 12 * 3600) : x[0]);
  const one = id => raw(id)[iv].map(x => [x[0], x[4], key(x)]);
  if (pair === "usdtwd") return one("TWD");
  if (pair === "usdjpy") return one("JPY");
  if (pair === "eurusd") return one("EUR");
  const j = new Map(one("JPY").map(x => [x[2], x[1]]));
  return one("TWD").filter(x => j.has(x[2])).map(x => [x[0], x[1] / j.get(x[2]), x[2]]);
}
// 壞價：一根跳很遠、下一根又跳回大半（資料來源的雜訊；遊戲伺服器也應該擋這種）
function clean(s, thr) {
  const out = s.slice(); let bad = 0;
  for (let i = 1; i < out.length - 1; i++) { const a = out[i][1] / out[i - 1][1] - 1, b = out[i + 1][1] / out[i][1] - 1; if (Math.abs(a) > thr && a * b < 0 && Math.abs(b) > 0.7 * Math.abs(a)) { out[i] = [out[i][0], out[i - 1][1], out[i][2]]; bad++; } }
  return { s: out, bad };
}
const stepSec = { "1m": 60, "5m": 300, "1h": 3600 };
// 連續的報酬（中間沒有缺很久）
function rets(s, iv) { const out = []; for (let i = 1; i < s.length; i++) if (!stepSec[iv] || s[i][0] - s[i - 1][0] <= stepSec[iv] * 1.6) out.push({ t: s[i][0], r: s[i][1] / s[i - 1][1] - 1, i }); return out; }
const clean1m = pair => { const s = series(pair, "1m"), r = rets(s, "1m").map(x => Math.abs(x.r)).sort((a, b) => a - b); return clean(s, Math.max(0.0008, quant(r, 0.99) * 2)); };

function noise() {
  console.log("== 1 一分鐘的正常波動（最近 29 天）==");
  console.log("貨幣對      分鐘數   壞價  標準差    中位數|r|  p90      p99      p99.9    最大     一天的波動（sd）");
  for (const [p, name] of PAIRS) {
    const c = clean1m(p), r = rets(c.s, "1m").map(x => x.r), a = r.map(Math.abs).sort((x, y) => x - y);
    const d = series(p, "1d"), dr = rets(d, "1d").map(x => x.r).slice(-750);
    console.log(`${name.padEnd(6, "　")} ${String(r.length).padStart(7)} ${String(c.bad).padStart(5)}  ${pct(sd(r))}  ${pct(quant(a, 0.5))}   ${pct(quant(a, 0.9))}  ${pct(quant(a, 0.99))}  ${pct(quant(a, 0.999))}  ${pct(a[a.length - 1])}  ${pct(sd(dr), 2)}`);
  }
}

// 只看遊戲裡的價就能做的打法：上一分鐘動超過 k 個標準差 → 順著或反著做，下一分鐘的價進、h 分鐘後下單平倉
function predict() {
  console.log("\n== 2 只看遊戲價能不能猜（下一次更新的價成交；毛利＝還沒扣價差，單位是價格的 %）==");
  console.log("貨幣對      最好的打法（門檻、方向、抱幾分鐘）     次數/天   毛利/次    前半／後半         要蓋掉它：一邊價差 ≥");
  const best = {};
  for (const [p, name] of PAIRS) {
    const s = clean1m(p).s, rs = rets(s, "1m"), sig = sd(rs.map(x => x.r)), days = new Set(s.map(x => day(x[0]))).size, mid = s[Math.floor(s.length / 2)][0];
    let top = null;
    for (const k of [1, 2, 3, 5]) for (const dir of [1, -1]) for (const h of [1, 2, 5, 15, 60]) {
      const g = []; let next = 0;
      for (const x of rs) { const i = x.i; if (i < next || Math.abs(x.r) < k * sig || i + h + 1 >= s.length || s[i + h + 1][0] - s[i][0] > (h + 1) * 60 * 1.6) continue; g.push({ t: x.t, v: dir * Math.sign(x.r) * (s[i + h + 1][1] / s[i + 1][1] - 1) }); next = i + h + 1; }
      if (g.length < 60) continue;
      const m = mean(g.map(y => y.v)), a = g.filter(y => y.t < mid).map(y => y.v), b = g.filter(y => y.t >= mid).map(y => y.v);
      const stable = Math.min(mean(a), mean(b)); // 前後兩半都要賺才算
      if (!top || stable > top.stable) top = { k, dir, h, n: g.length, m, a: mean(a), b: mean(b), stable, t: m / (sd(g.map(y => y.v)) / Math.sqrt(g.length)) };
    }
    best[p] = top;
    console.log(`${name.padEnd(6, "　")} >${top.k}sd、${top.dir > 0 ? "順著" : "反著"}、${String(top.h).padStart(2)} 分鐘（t=${top.t.toFixed(1)}）`.padEnd(38) + ` ${(top.n / days).toFixed(1).padStart(6)}   ${pct(top.m, 4)}   ${pct(top.a, 4)}／${pct(top.b, 4)}   ${pct(Math.max(0, top.m) / 2, 4)}`);
  }
  console.log("  （40 種打法裡挑最好的，本來就會高估；t < 3 的多半是運氣。）");
  return best;
}

// 掛單撿「跳一下又回來」的價：事先掛在現價外 d 的限價單，碰到就成交，成交後馬上下單平倉（下一分鐘的價）
function resting(spread) {
  console.log("\n== 2 之二 掛限價單撿跳動（每分鐘在現價外 d 掛多、空各一張；成交後下一個價平倉；扣建議價差後的淨利，價格 %）==");
  console.log("成交方式：甲＝規劃寫的（碰到那一分鐘的價就成交）；乙＝碰到後，用「再下一分鐘」的價成交");
  console.log("貨幣對      d       甲：次數/天  每次淨利    一天合計    乙：次數/天  每次淨利    一天合計");
  for (const [p, name] of PAIRS) {
    const s = series(p, "1m"), days = new Set(s.map(x => day(x[0]))).size, cost = 2 * spread[p] / 100; // 故意不清壞價：資料來源的雜訊就是這裡要看的
    for (const d of [0.001, 0.0015, 0.002, 0.003]) {
      const run = late => {
        let n = 0, sum = 0;
        for (let i = 0; i + 4 < s.length; i++) {
          if (s[i + 4][0] - s[i][0] > 600) continue;
          const move = s[i + 1][1] / s[i][1] - 1; if (Math.abs(move) < d) continue;
          const dir = move < 0 ? 1 : -1, fill = late ? i + 2 : i + 1; // 往下碰到 → 買；往上 → 放空
          sum += dir * (s[fill + 1][1] / s[fill][1] - 1) - cost; n++; i += 2;
        }
        return `${(n / days).toFixed(1).padStart(9)}  ${(n ? pct(sum / n, 3) : "—").padStart(9)}  ${pct(sum / days, 2).padStart(9)}`;
      };
      console.log(`${name.padEnd(6, "　")} ${pct(d, 2)}  ${run(false)}  ${run(true)}`);
    }
  }
}

// 最壞情況：玩家比我們的價快一分鐘（知道下一次更新往哪走），只在划算的時候做
function oracle() {
  console.log("\n== 3 最壞情況：玩家知道下一分鐘的方向（成交價落後真實行情一整分鐘時）==");
  console.log("一邊價差 → 每天有幾分鐘「動得比來回價差大」、全抓到一天能賺（價格 %；乘倍數＝保證金 %）");
  console.log("貨幣對     " + SPREADS.map(s => (s + "%").padStart(14)).join(""));
  for (const [p, name] of PAIRS) {
    const s = clean1m(p).s, r = rets(s, "1m").map(x => Math.abs(x.r)), days = new Set(s.map(x => day(x[0]))).size;
    console.log(`${name.padEnd(5, "　")} ` + SPREADS.map(sp => { const c = r.filter(v => v > 2 * sp / 100); return `${(c.length / days).toFixed(0)}次 ${pct(c.reduce((a, v) => a + v - 2 * sp / 100, 0) / days, 2)}`.padStart(14); }).join(""));
  }
  console.log("  價差擋不住「知道下一分鐘」的人（要擋到一天不到一次，一邊要 0.05～0.1%，50 倍下一來一回就吃掉保證金的 5～10%）。要靠成交規則擋：見日誌。");
}

// 強平線：任意時間進場、抱到當天 05:00（或強平），用 1 分鐘價逐分鐘檢查
function liq(spread) {
  console.log("\n== 4 強平線（任意一分鐘進場、多空各一半、抱到當天 05:00；扣建議價差；單位：保證金 %）==");
  console.log("forcePct ＝ 保證金剩不到幾 % 就平（股票是 50）。");
  console.log("貨幣對     倍數  forcePct  被強平的比例  平均損益   賠超過保證金（每萬筆）  那些人多賠平均");
  for (const [p, name] of PAIRS) {
    const s = clean1m(p).s, byDay = new Map(); s.forEach(x => { const d = day(x[0]); (byDay.get(d) || byDay.set(d, []).get(d)).push(x[1]); });
    for (const lev of [20, 50, 100, 150]) for (const force of [50, 30, 20]) {
      let n = 0, hit = 0, sum = 0, bad = 0, badSum = 0;
      for (const a of byDay.values()) for (let i = 1; i + 30 < a.length; i += 7) for (const dir of [1, -1]) {
        const entry = a[i]; let eq = 1, liqd = false;
        for (let j = i + 1; j < a.length; j++) { eq = 1 + dir * lev * (a[j] / entry - 1); if (eq <= force / 100) { liqd = true; break; } }
        const cost = 2 * spread[p] / 100 * lev, net = Math.max(-1, eq - 1) - Math.min(cost, Math.max(0, eq));
        n++; sum += net; if (liqd) hit++; if (eq < 0) { bad++; badSum -= eq; }
      }
      console.log(`${name.padEnd(5, "　")} ${String(lev).padStart(4)}  ${String(force).padStart(6)}    ${pct(hit / n, 1).padStart(8)}   ${pct(sum / n, 1).padStart(8)}   ${(bad / n * 1e4).toFixed(1).padStart(14)}          ${bad ? pct(badSum / bad, 0) : "—"}`);
    }
  }
}

// 兩年多的 1 小時資料（含大行情）：一小時才看一次，強平比例偏低、「賠超過」偏高
function liqLong(spread) {
  console.log("\n同一件事用 1 小時資料（約 2.8 年，含 2025-05 台幣急升）；一小時才檢查一次，所以「賠超過保證金」是高估：");
  console.log("貨幣對     倍數  forcePct  被強平的比例  平均損益   賠超過保證金（每萬筆）");
  for (const [p, name] of PAIRS) {
    const s = clean(series(p, "1h"), 0.008).s, byDay = new Map(); s.forEach(x => { const d = day(x[0]); (byDay.get(d) || byDay.set(d, []).get(d)).push(x[1]); });
    for (const lev of [20, 50, 100, 150]) for (const force of [50, 30, 20]) {
      let n = 0, hit = 0, sum = 0, bad = 0;
      for (const a of byDay.values()) for (let i = 0; i + 1 < a.length; i++) for (const dir of [1, -1]) {
        let eq = 1; for (let j = i + 1; j < a.length; j++) { eq = 1 + dir * lev * (a[j] / a[i] - 1); if (eq <= force / 100) { hit++; break; } }
        const cost = 2 * spread[p] / 100 * lev; sum += Math.max(-1, eq - 1) - Math.min(cost, Math.max(0, eq)); n++; if (eq < 0) bad++;
      }
      console.log(`${name.padEnd(5, "　")} ${String(lev).padStart(4)}  ${String(force).padStart(6)}    ${pct(hit / n, 1).padStart(8)}   ${pct(sum / n, 1).padStart(8)}   ${(bad / n * 1e4).toFixed(1).padStart(14)}`);
    }
  }
}

// 跳空：不同間隔裡一根動超過 0.5／1／2% 的次數
function tails() {
  console.log("\n== 5 大行情（賠超過保證金要多大：50 倍、強平線 50% 時，從剛要強平再一口氣跳 1% 以上；從沒虧到歸零要一口氣 2%）==");
  console.log("貨幣對     間隔  涵蓋          >0.5% 次  >1% 次  >2% 次  最大（日期）");
  for (const [p, name] of PAIRS) for (const iv of ["1m", "5m", "1h", "1d"]) {
    const s = iv === "1m" ? clean1m(p).s : clean(series(p, iv), iv === "1d" ? 0.025 : 0.008).s;
    const r = rets(s, iv); if (!r.length) continue;
    const years = (s[s.length - 1][0] - s[0][0]) / 86400 / 365, mx = r.reduce((m, x) => (Math.abs(x.r) > Math.abs(m.r) ? x : m), r[0]);
    const c = th => r.filter(x => Math.abs(x.r) > th).length;
    console.log(`${name.padEnd(5, "　")} ${iv.padStart(3)}  ${(years >= 0.5 ? years.toFixed(1) + " 年" : (years * 365).toFixed(0) + " 天").padEnd(8, " ")} ${String(c(0.005)).padStart(8)} ${String(c(0.01)).padStart(7)} ${String(c(0.02)).padStart(7)}   ${pct(mx.r, 2)}（${new Date(mx.t * 1000).toISOString().slice(0, 16).replace("T", " ")}）`);
  }
  console.log("週末：每天 05:00 全部平倉（含週六清晨），部位不會跨週末；週一開盤的跳空只有掛單會碰到（用開盤那一分鐘的價成交）。");
  console.log("週末跳空（日線資料看不出開盤價，用 1 小時資料裡中斷超過 24 小時前後的價）：");
  for (const [p, name] of PAIRS) { const s = series(p, "1h"), g = []; for (let i = 1; i < s.length; i++) if (s[i][0] - s[i - 1][0] > 24 * 3600) g.push(Math.abs(s[i][1] / s[i - 1][1] - 1)); g.sort((a, b) => a - b); console.log(`  ${name}：${g.length} 次，中位數 ${pct(quant(g, 0.5), 2)}、p95 ${pct(quant(g, 0.95), 2)}、最大 ${pct(g[g.length - 1], 2)}`); }
}

// 台幣的時間差：台北開盤前後。TWD 晚上是離岸價、成交少；開盤（台北 09:00＝UTC 01:00）會不會一次補跳，而且能不能先猜到
function twHours(spread) {
  console.log("\n== 5 之二 台幣照時段（台北時間；5 分鐘資料 82 天、1 小時資料 2.8 年）==");
  const s5 = series("usdtwd", "5m"), r5 = rets(clean(s5, 0.008).s, "5m"), by = Array.from({ length: 24 }, () => []);
  for (const x of r5) by[(Math.floor(x.t / 3600) + 8) % 24].push(x.r);
  console.log("台北幾點   5 分鐘標準差   完全沒動的比例");
  for (const h of [5, 6, 7, 8, 9, 10, 11, 14, 16, 18, 21, 0, 3]) console.log(`  ${String(h).padStart(2)} 點      ${pct(sd(by[h]), 3)}        ${pct(by[h].filter(v => v === 0).length / Math.max(1, by[h].length), 0)}`);
  const at = (pair, iv) => { const m = new Map(series(pair, iv).map(x => [x[0], x[1]])), ts = [...m.keys()].sort((a, b) => a - b); return t => { let lo = 0, hi = ts.length - 1, ans = null; while (lo <= hi) { const md = (lo + hi) >> 1; if (ts[md] <= t) { ans = ts[md]; lo = md + 1; } else hi = md - 1; } return ans != null && t - ans < 4 * 3600 ? m.get(ans) : null; }; };
  for (const iv of ["5m", "1h"]) {
    const twd = at("usdtwd", iv), jpy = at("usdjpy", iv), eur = at("eurusd", iv), s = series("usdtwd", iv), days = [...new Set(s.map(x => Math.floor(x[0] / 86400)))];
    const rows = [], jumps = [];
    for (const d of days) {
      const u = h => d * 86400 + (h - 8) * 3600; // 台北 h 點
      const prev = u(16) - 86400, a = [twd(u(8)), twd(u(10)), jpy(prev), jpy(u(8)), eur(prev), eur(u(8)), twd(prev)];
      if (a.some(v => v == null)) continue;
      const usd = (a[3] / a[2] - 1) - (a[5] / a[4] - 1); // 昨天下午到今早，美元對日圓、歐元的強弱（遊戲裡就看得到）
      const move = a[1] / a[0] - 1; jumps.push(Math.abs(move));
      if (Math.abs(usd) > 0.002) rows.push(Math.sign(usd) * move - 2 * spread / 100);
    }
    jumps.sort((a, b) => a - b);
    console.log(`  ${iv}：台北 08→10 點台幣動幅 中位數 ${pct(quant(jumps, 0.5), 2)}、p95 ${pct(quant(jumps, 0.95), 2)}、最大 ${pct(jumps[jumps.length - 1], 2)}｜照「昨晚美元強弱」在 08 點下單、10 點平倉：${rows.length} 次、扣價差每次 ${pct(mean(rows), 3)}（t=${(mean(rows) / (sd(rows) / Math.sqrt(rows.length))).toFixed(1)}）、勝率 ${pct(rows.filter(v => v > 0).length / rows.length, 0)}`);
  }
}

// 期望值和一天最多
function money() {
  const { load } = require("../../load_shared.cjs");
  const G = load({ __realMoney: true }), L = G.NUM.casino.stockLev, M = n => (n / 1e8 >= 1 ? (n / 1e8).toFixed(1) + " 億" : Math.round(n / 1e4).toLocaleString("en-US") + " 萬");
  console.log("\n== 6 期望值（猜不出方向的人，平均就是賠價差）==");
  console.log("貨幣對     一邊價差  來回（20 倍／50 倍，保證金 %）  一天做 5 趟 50 倍");
  for (const [p, name] of PAIRS) console.log(`${name.padEnd(5, "　")} ${SUGGEST[p]}%     ${(2 * SUGGEST[p] * 20).toFixed(1)}%／${(2 * SUGGEST[p] * 50).toFixed(1)}%                    −${(10 * SUGGEST[p] * 50).toFixed(0)}%`);
  console.log("\n== 7 一天最多從海外拿多少（沿用股票槓桿的一天淨賺上限；每個帳戶各算）==");
  const cap = lv => G.casLevProfitCap(lv), lim = lv => G.casLevPosLimit(lv);
  console.log(`  淨賺上限：0 級 ${M(cap(0))}、3 級 ${M(cap(3))}、10 級 ${M(cap(10))}；本金上限：0 級 ${M(lim(0))}、10 級 ${M(lim(10))}（股票槓桿現在的數字，forcePct ${L.forcePct}）`);
  for (const [lev, move] of [[20, 0.01], [50, 0.01], [150, 0.01]]) console.log(`  ${lev} 倍、同一邊、一天走 ${pct(move, 0)}：賺滿 0 級上限只要本金 ${M(cap(0) / (lev * move))}；滿本金上限的話理論上賺 ${M(lim(0) * lev * move)}，超過上限的不給`);
  console.log(`  全館 10 人、每人 1 個帳戶、3 級：一天最多流出 ${M(10 * cap(3))}；每人 5 個帳戶（跟單）：${M(50 * cap(3))}。賠的那邊沒有上限（賠到保證金）。`);
}

// 用真的規則（shared/stock/fx_trade.js）重現洞。不需要抓資料
function holes() {
  const { load } = require("../../load_shared.cjs");
  const D = "2026-12-04", at = m => Date.UTC(2026, 11, 3, 22, m); // 台北 12-04 06:00 起第 m 分鐘
  const run = fn => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.fxm.closeOld = false; return fn(G); }; // 走舊的主錢包路徑（12-06 closeOld 打開後主錢包不能開新單，這支就跑不動了；帶單、跟單的小錢包還在用同一套規則）
  const world = (G, upto = 2) => {
    const house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
    const w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000000;
    const s = { house, w, doc: null };
    s.tick = (m, usd) => { s.doc = G.fxDocTick(s.doc, usd == null ? null : G.fxFromQuotes({ USDTWD: usd, USDJPY: 160, EURUSD: 1.08 }), at(m)); G.casFxApply(house, s.doc); };
    for (let m = 0; m <= upto; m++) s.tick(m, 33);
    s.step = m => { G.casFxSweep(w, house, D, at(m)); G.casLevSweep(w, house, D, at(m)); };
    return s;
  };
  const order = { id: "fx_usdtwd", side: "long", lev: 20, margin: 1000000 };
  const say = (bad, name, detail) => console.log(`${bad ? "✗ 有洞" : "✓ 已擋"}　${name}\n    ${detail}`);
  console.log("== 用真的規則重現 ==");
  run(G => { const s = world(G), c0 = s.w.chips;
    G.casFxOrder(s.w, s.house, Object.assign({ px: 32950, days: 1 }, order), D, at(2));
    s.tick(3, 32.95); s.step(3); s.tick(4, 33); const p = s.w.lev.pos[0];
    if (p) G.casFxClose(s.w, s.house, p.no, D, at(4)); s.tick(5, 33); s.step(5);
    const got = s.w.chips - c0;
    say(got > 0, "掛單吃到跳一下又回來的價", `價 33.000 → 一分鐘 32.950 → 回 33.000，掛單用 32.950 成交，下一分鐘平倉：本金 100 萬 20 倍淨賺 ${Math.round(got).toLocaleString("en-US")}`); });
  run(G => { const s = world(G), c0 = s.w.chips;
    G.casFxOpen(s.w, s.house, order, D, at(2)); s.tick(3, 33); s.step(3);
    const p = s.w.lev.pos[0]; G.casLevSet(s.w, s.house, { no: p.no, take: 33040 }, D, at(3));
    s.tick(4, 33.05); s.step(4); s.tick(5, 33); s.step(5);
    say(s.w.chips - c0 > 0 && !s.w.lev.pos.length, "停利吃到跳一下又回來的價", `停利 33.040，一分鐘跳到 33.050 又回 33.000：用 33.050 平倉，淨賺 ${Math.round(s.w.chips - c0).toLocaleString("en-US")}`); });
  run(G => { const s = world(G), c0 = s.w.chips;
    const r = G.casFxOpen(s.w, s.house, order, D, at(2)); const c = G.casFxClose(s.w, s.house, r.no, D, at(2)); s.tick(3, 33); s.step(3); // 主 session 12-04：排隊的開倉不能取消，只會再排一張平倉（下一分鐘開了又平，付兩次價差）；要走到下一分鐘才看得出來
    say(c.ok && s.w.chips >= c0, "排隊中的市價單可以免費取消", `下單後、下一個價出來前，看即時行情不對就取消，不花錢。等於多一分鐘偷看（現在：開了又平，籌碼 ${Math.round(s.w.chips - c0).toLocaleString("en-US")}）`); });
  run(G => { const s = world(G);
    G.casFxOrder(s.w, s.house, Object.assign({ px: 32950, days: 1 }, order), D, at(2)); const c = G.casFxCancel(s.w, 1);
    say(c.ok && !s.w.fx.o.length, "掛單可以在成交前一刻免費撤掉", "看到即時行情已經穿過掛單價很多（要被套），在我們的價更新前撤單（坑的第三節：取消也算動作）"); });
  run(G => { const s = world(G);
    G.casFxOpen(s.w, s.house, order, D, at(2)); s.tick(4, 33.1); s.step(4); // 第 3 分鐘排程沒跑
    const p = s.w.lev.pos[0];
    say(!!p && p.entry === 33000, "排程漏一分鐘時，排隊單用「補上去的舊價」成交", `下單時 33.000；第 3 分鐘沒抓、第 4 分鐘是 33.100；成交價 ${p ? p.entry : "—"}`); });
  run(G => { const s = world(G);
    G.casFxOpen(s.w, s.house, order, D, at(2)); s.tick(3, null); s.step(3);
    const p = s.w.lev.pos[0];
    say(!!p, "那一分鐘抓不到價（標未更新），排隊單照樣用舊價成交", `成交價 ${p ? p.entry : "—"}；應該等到有新的價`); });
  // 12-07 決定 0185：算不算新報價改看「報價時間離現在多久」。來源的報價時間只到分鐘
  const tq = (G, s, m, usd, ago) => { const qt = at(m) - ago * 1000; s.doc = G.fxDocTick(s.doc, G.fxFromQuotes({ USDTWD: usd, USDJPY: 160, EURUSD: 1.08 }, { t: { USDTWD: qt, USDJPY: qt, EURUSD: qt } }), at(m)); G.casFxApply(s.house, s.doc); };
  run(G => { const s = world(G);
    G.casFxOpen(s.w, s.house, order, D, at(2)); tq(G, s, 3, 33.1, 121); s.step(3);
    const p = s.w.lev.pos[0];
    say(!!p, "來源給兩分鐘前的價（報價時間離現在 121 秒），排隊單用它成交", `成交價 ${p ? p.entry : "—"}；上限 ${G.NUM.casino.fx.quoteMaxAgeSec} 秒，超過的不拿來成交`); });
  run(G => { const s = world(G);
    tq(G, s, 3, 33, 1); G.casFxOpen(s.w, s.house, order, D, at(3)); tq(G, s, 4, 33.02, 61); s.step(4); // 第 4 分鐘早抓，拿到跟第 3 分鐘同一個報價時間、價是新的
    const p = s.w.lev.pos[0];
    console.log(`ℹ 對照　同一個報價時間連兩分鐘（離現在 61 秒、價是新的）：${p ? "成交在 " + p.entry + "（新規則算新報價）" : "不成交（舊規則）"}`); });
  // 12-08 決定 0188：超過 staleMin 分鐘沒有新報價，台幣和美金之間照最後的匯率成交、價差 quietSpread。
  //  洞的樣子：遊戲裡的價停住，外面（別的報價來源）已經動了 move%；照舊價換進美金，等新報價出來換回籌碼
  //  外幣持有上限 12-08 拿掉了（決定 0189，capLimit 0）：沒有上限時拿 REF 這麼多來算，賺賠跟金額成正比
  const REF = 50000000;
  const trip = (move, tweak) => run(G => { if (tweak) tweak(G);
    const s = world(G), N = G.NUM.casino.fx.staleMin, capped = G.NUM.casino.fxa.capLimit > 0, amt = capped ? G.NUM.casino.fxa.capLimit : REF, c0 = (s.w.chips = Math.max(s.w.chips, amt)), up = 33 * (1 + move / 100), sweep = m => G.casFxaSweep(s.w, s.house, D, at(m));
    for (let m = 3; m <= 3 + N; m++) s.tick(m, null);
    const r = G.casFxaSwap(s.w, s.house, { from: "TWD", to: "USD", amt }, D, at(3 + N));
    s.tick(4 + N, null); sweep(4 + N);
    const quiet = !!(s.w.fxa && s.w.fxa.bal.USD > 0);
    s.tick(5 + N, up); sweep(5 + N);
    if (s.w.fxa && s.w.fxa.bal.USD > 0) G.casFxaSwap(s.w, s.house, { from: "USD", to: "TWD", amt: "max" }, D, at(5 + N));
    s.tick(6 + N, up); sweep(6 + N);
    return { ok: !!r.ok, quiet, capped, got: Math.round(s.w.chips - c0), amt, qs: G.NUM.casino.fxa.quietSpread, ns: G.NUM.casino.fxa.spread["USD-TWD"] }; });
  const num = n => n.toLocaleString("en-US"), SEEN = 0.457; // 611 個交易日（Yahoo 60 分鐘線，台北 05:00 到 09:00）頭到尾最大的變動
  const base = trip(SEEN);
  say(base.got > 0, "沒有新報價時照舊價換美金，等新報價出來換回（看別的來源知道外面已經動了）",
    `外面動 ${SEEN}%（611 天裡最大）：${base.capped ? "上限 " + num(base.amt) + " 籌碼全換" : "沒有上限，拿 " + num(base.amt) + " 籌碼換（賺賠跟金額成正比）"}，${base.quiet ? "照舊價成交" : "沒成交"}，來回淨 ${num(base.got)}。要動超過 ${(base.qs + base.ns).toFixed(2)}% 才有賺（價差 ${base.qs}% ＋ 換回 ${base.ns}%）`);
  for (const mv of [0.2, 0.6, 1]) { const x = trip(mv); console.log(`ℹ 對照　外面動 ${mv}%：來回淨 ${num(x.got)}${x.got > 0 ? "（611 天裡頭到尾沒有動這麼多的；中間高低差超過 0.5% 的有 5 天、最大 0.834%）" : ""}`); }
  { const x = trip(SEEN, G => { G.NUM.casino.fxa.quietSpread = 0; }); console.log(`ℹ 對照　關掉（quietSpread 0，12-08 以前）：${x.ok ? "排得進去" : "不能下單"}，來回淨 ${num(x.got)}`); }
  { const x = trip(1, G => { G.NUM.casino.fxa.quietSpread = G.NUM.casino.fxa.spread["USD-TWD"]; }); console.log(`ℹ 對照　要是沒報價時只收平常的價差：外面動 1% 來回淨 ${num(x.got)}（所以這時候的價差要比這段時間會動的幅度大）`); }
}

(async () => {
  if (args.includes("holes")) return holes();
  if (args.includes("--fetch")) await fetchAll();
  if (!fs.existsSync(path.join(DIR, "TWD.json"))) { console.log(`沒有資料：先跑 node test/sim/stock/sim_fx.cjs --fetch（會抓到 ${DIR}）`); process.exit(1); }
  noise(); predict(); resting(SUGGEST); oracle(); liq(SUGGEST); liqLong(SUGGEST); tails(); twHours(SUGGEST.usdtwd); money(); holes();
})();
