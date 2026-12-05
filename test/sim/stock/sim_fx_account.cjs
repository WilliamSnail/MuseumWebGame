// 外資帳戶的模擬（12-05，數值平衡；docs/規劃/經濟/外資帳戶規劃.md）。只是規劃用，遊戲規則還沒寫。
//   node test/sim/stock/sim_fx_account.cjs            不用資料的部分：舊美股持股搬家的誤差、三種貨幣繞一圈（用假的隨機價）、最壞情況
//   node test/sim/stock/sim_fx_account.cjs [資料夾]   另外用真實匯率算繞一圈、台幣慢半拍能不能猜
//     資料用 sim_fx.cjs --fetch 抓的（預設 .claude/scratch/fxdata，不進 repo）
// 換匯一律「看到第 t 分鐘的價下單，用第 t+1 分鐘的價成交」。換到的外幣取到最小單位（美分、日圓、歐分），捨去。
const fs = require("fs"), path = require("path");
const DIR = process.argv[2] || path.join(__dirname, "..", "..", "..", ".claude", "scratch", "fxdata");
const pct = (x, d = 3) => (x * 100).toFixed(d) + "%";
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const sd = a => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
let seed = 20261205;
const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd())) * Math.cos(2 * Math.PI * rnd());
const SPREAD = { usd: 0.0003, jpy: 0.0004, eur: 0.0005, usdjpy: 0.0002, eurusd: 0.0002, eurjpy: 0.0004 }; // 一邊。歐元/台幣沒有這一對：用美元/台幣 ＋ 歐元/美元 ＝ 0.05%

// ---------- 1 舊美股持股搬家 ----------
// 新的美股價 ＝ 美金價（單位：美分，小數兩位），錢的單位是美分。股數不變。舊價（籌碼）÷ 現在用的匯率 × 100。
async function migrate() {
  const { load } = require("../../load_shared.cjs");
  const G = await load();
  const stPx = v => Math.round(v * 100) / 100, value = (px, units) => Math.floor(Math.round(px * 100) * units / 10000 / 100); // 跟 stUnitsValue 同一種捨去
  void G;
  let n = 0, maxAbs = 0, maxRel = 0, sumOld = 0, sumNew = 0, maxPnl = 0;
  for (let i = 0; i < 200000; i++) {
    const fx = 29 + rnd() * 5, usd = Math.exp(Math.log(3) + rnd() * Math.log(500)), oldPx = stPx(fx * usd);
    const units = Math.max(1, Math.floor(Math.exp(rnd() * Math.log(1e9)))); // 萬分之一股，最多 10 萬股
    const old = value(oldPx, units); if (old < 1000) continue;
    const cost = Math.floor(old * (0.5 + rnd())), newPx = stPx(oldPx / fx * 100), cents = value(newPx, units), now = Math.floor(cents * fx / 100), costC = Math.floor(cost / fx * 100);
    n++; sumOld += old; sumNew += now; maxAbs = Math.max(maxAbs, Math.abs(now - old)); maxRel = Math.max(maxRel, Math.abs(now - old) / old);
    if (costC > 0) maxPnl = Math.max(maxPnl, Math.abs((cents / costC) - (old / cost)));
  }
  console.log("== 1 舊美股持股搬家（隨機持股 " + n + " 筆，市值 1,000 籌碼以上；匯率 29～34）==");
  console.log("市值換算差：最大 " + maxAbs.toLocaleString("en-US") + " 籌碼、相對最大 " + pct(maxRel, 4) + "；全部加總差 " + pct(sumNew / sumOld - 1, 6));
  console.log("帳面報酬率差：最大 " + pct(maxPnl, 4));
  console.log("搬家不動籌碼（持股是資產不是錢），股數不變。");
}

// ---------- 2 三種貨幣繞一圈 ----------
// 三個基本報價：u 美元/台幣、j 美元/日圓、e 歐元/美元。四種外幣價全部由它們算出來。
const twdOf = (q, c) => (c === "USD" ? q.u : c === "JPY" ? q.u / q.j : c === "EUR" ? q.u * q.e : 1);
const MINOR = { TWD: 1, USD: 100, JPY: 1, EUR: 100 };
const down = (c, v) => Math.floor(v * MINOR[c] + 1e-7) / MINOR[c];
const one = c => (c === "USD" ? SPREAD.usd : c === "JPY" ? SPREAD.jpy : SPREAD.eur);
// 換一次。direct：美元↔日圓、美元↔歐元可以直接換（用同一分鐘的交叉匯率，收那一對的價差）；歐元↔日圓經過美元
function swap(q, from, to, amt, direct) {
  if (from === "TWD") return down(to, amt / twdOf(q, to) * (1 - one(to)));
  if (to === "TWD") return down(to, amt * twdOf(q, from) * (1 - one(from)));
  if (direct) return down(to, amt * twdOf(q, from) / twdOf(q, to) * (1 - SPREAD[[from, to].includes("EUR") ? ([from, to].includes("USD") ? "eurusd" : "eurjpy") : "usdjpy"]));
  return swap(q, "TWD", to, swap(q, from, "TWD", amt, false), false); // 一律經過台幣（兩次價差）
}
const LOOPS = [["TWD", "USD", "JPY", "TWD"], ["TWD", "JPY", "USD", "TWD"], ["TWD", "USD", "EUR", "TWD"], ["TWD", "EUR", "JPY", "TWD"]];
function loops(name, path, step) {
  console.log("\n== 2 繞一圈（" + name + "；每次 1,000 萬台幣）==");
  console.log("路線                      同一分鐘算（理想）      照下一個價、一步一步走：平均／標準差／賺的比例");
  for (const L of LOOPS) for (const direct of [true, false]) {
    let same = -Infinity; const got = [];
    for (let i = 0; i + (L.length - 1) * step + 1 < path.length; i += 7) {
      let a = 1e7, b = 1e7;
      for (let k = 0; k + 1 < L.length; k++) { a = swap(path[i], L[k], L[k + 1], a, direct); b = swap(path[i + k * step + 1], L[k], L[k + 1], b, direct); }
      same = Math.max(same, a / 1e7 - 1); got.push(b / 1e7 - 1);
    }
    console.log(`${L.join("→").padEnd(22)}${direct ? "直接換" : "經台幣"}  最好 ${pct(same, 4).padStart(9)}      ${pct(mean(got), 4).padStart(9)}／${pct(sd(got), 3)}／${pct(got.filter(x => x > 0).length / got.length, 1)}（${got.length} 次）`);
  }
}
function fakePath(n) {
  const out = []; let q = { u: 32.5, j: 157, e: 1.08 };
  for (let i = 0; i < n; i++) { out.push(q); q = { u: q.u * (1 + 0.00026 * gauss()), j: q.j * (1 + 0.0001 * gauss()), e: q.e * (1 + 0.00011 * gauss()) }; }
  return out;
}

// ---------- 3 真實資料：台幣有沒有慢半拍 ----------
function realPath() {
  const get = id => new Map(JSON.parse(fs.readFileSync(path.join(DIR, id + ".json"), "utf8"))["1m"].map(x => [x[0], x[4]]));
  const U = get("TWD"), J = get("JPY"), E = get("EUR");
  return [...U.keys()].filter(t => J.has(t) && E.has(t)).sort((a, b) => a - b).map(t => ({ t, u: U.get(t), j: J.get(t), e: E.get(t) }));
}
// 看得到的訊號：過去 k 分鐘美元對日圓、歐元的強弱。美元變強而台幣還沒動 → 猜台幣接著貶（買美元）
function leadLag(P) {
  console.log("\n== 3 台幣慢半拍：照過去 k 分鐘的美元強弱換美元，下一個價成交、抱 h 分鐘換回（毛利＝還沒扣價差）==");
  const ok = (a, b) => P[b].t - P[a].t <= (b - a) * 60 * 1.6;
  const dol = (a, b) => (Math.log(P[b].j / P[a].j) - Math.log(P[b].e / P[a].e)) / 2;
  const rows = [];
  for (const sess of [["全部", () => true], ["美股盤中（台灣 21:30～05:00）", t => { const m = ((t + 8 * 3600) % 86400) / 60; return m >= 1290 || m < 300; }]])
    for (const k of [1, 3, 5, 15]) for (const h of [1, 5, 15, 60]) for (const thr of [1, 2, 4]) {
      const sig = []; for (let i = k; i < P.length; i += 1) if (ok(i - k, i)) sig.push(dol(i - k, i));
      const s = sd(sig), g = []; let next = 0;
      for (let i = k; i + h + 1 < P.length; i++) {
        if (i < next || !sess[1](P[i].t) || !ok(i - k, i) || !ok(i, i + h + 1)) continue;
        const x = dol(i - k, i) - Math.log(P[i].u / P[i - k].u); // 美元整體強弱 － 台幣已經反映的
        if (Math.abs(x) < thr * s) continue;
        g.push(Math.sign(x) * (P[i + h + 1].u / P[i + 1].u - 1)); next = i + h + 1;
      }
      if (g.length >= 40) rows.push({ sess: sess[0], k, h, thr, n: g.length, m: mean(g), t: mean(g) / (sd(g) / Math.sqrt(g.length)) });
    }
  rows.sort((a, b) => b.m - a.m);
  console.log("時段                          k   h  門檻   次數    毛利/次     t     （美元/台幣來回價差 " + pct(2 * SPREAD.usd, 3) + "）");
  for (const r of rows.slice(0, 10)) console.log(`${r.sess.padEnd(18, "　")} ${String(r.k).padStart(3)} ${String(r.h).padStart(3)}  ${r.thr}sd ${String(r.n).padStart(6)}   ${pct(r.m, 4).padStart(9)}  ${r.t.toFixed(1)}`);
  console.log("  （" + rows.length + " 種裡挑最好的 10 種，本來就會高估。）");
}

// ---------- 4 最壞情況 ----------
async function worst() {
  const { load } = require("../../load_shared.cjs");
  const G = await load(), N = G.NUM, F = N.casino.fx, L = N.casino.stockLev;
  console.log("\n== 4 現貨的上限和最壞情況（外幣上限照外匯本金上限，隨信用放大）==");
  console.log("信用  每人外幣上限      換一次滿額的價差（美元/台幣）  台幣一天動 1%／3%／8% 這個人最多賺");
  const man = v => Math.round(v / 10000).toLocaleString("en-US") + " 萬";
  for (const lv of [0, 3, 5, 10]) {
    const cap = Math.floor(F.posLimit * (100 + L.stepPct * lv) / 100);
    console.log(`${String(lv).padStart(3)}   ${man(cap).padStart(10)}      ${Math.round(cap * SPREAD.usd).toLocaleString("en-US").padStart(8)}                    ${man(cap * 0.01)}／${man(cap * 0.03)}／${man(cap * 0.08)}`);
  }
  const top = Math.floor(F.posLimit * (100 + L.stepPct * L.credit.maxLevel) / 100);
  console.log("全館 10 人都 10 級、同一個方向：本金 " + man(top * 10) + "，台幣一天動 3% ＝ " + man(top * 10 * 0.03) + "、8%（兩天急升那種）＝ " + man(top * 10 * 0.08) + "。錢從海外那一池出。");
}

(async () => {
  await migrate();
  loops("假的隨機價，沒有漂移；一步隔 1 分鐘", fakePath(40000), 1);
  loops("假的隨機價；一步隔 60 分鐘", fakePath(60000), 60);
  if (fs.existsSync(path.join(DIR, "TWD.json"))) { const P = realPath(); loops("真實 1 分鐘價；一步隔 1 分鐘", P, 1); leadLag(P); }
  else console.log("\n（沒有真實匯率資料：先跑 node test/sim/stock/sim_fx.cjs --fetch，才算得出真實價的繞一圈和台幣慢半拍。）");
  await worst();
})();
