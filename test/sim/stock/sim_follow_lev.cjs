// 跟單倍數的模擬（12-05，數值平衡；docs/規劃/經濟/跟單規劃.md 的「跟單倍數」）
//   node test/sim/stock/sim_follow_lev.cjs              全部（期望值每個情境 1000 條路徑，約半小時）
//   node test/sim/stock/sim_follow_lev.cjs 40           路徑少一點，幾分鐘
//   node test/sim/stock/sim_follow_lev.cjs 1000 2       只跑期望值的第 2 個情境（0～5，可以分開同時跑）
// 跟單倍數還沒有寫進遊戲：這裡的「照 k 倍跟」是照規劃寫的原型（followK、partClose），
// 開倉、過夜費、強平、跳空借款、抽成都用真的規則（casLevOpen、casLevSweep、casLevClose、casCopySync、casCopySettle）。
// 1 倍跟單就是現在的 casCopySync。價格是自己給的；不配息。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const N = G.NUM, C = N.casino, K = C.copy;
C.grants = [];
const fmt = n => Math.round(+n || 0).toLocaleString("en-US");
const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const addDays = (s, n) => { const d = new Date(Date.UTC(...s.split("-").map((x, i) => (i === 1 ? +x - 1 : +x)))); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const isTrade = d => { const w = new Date(d + "T00:00:00Z").getUTCDay(); return w !== 0 && w !== 6; };
const US = "greeneye", TW = "handbrain";
G.STOCK_IDS.splice(0, G.STOCK_IDS.length, US, TW); // 規則每算一次市值都掃整份清單，只留用到的兩支
const D0 = "2026-12-07";
const NIGHT_RESERVE = 10; // 原型：跟單帳戶留這麼多晚的過夜費當現金
const AMT = 1000000;
const nightRate = k => ((k - 1) * C.stockLev.byMk.us.interestPct + k * C.stock.holdPct) / 100; // 做多一晚占帳戶本金

function world() {
  const house = G.casHouseFix(G.casHouseNew(), D0).house;
  G.casStockHouseFix(house);
  house.bankroll = 5e9;
  for (const id of [US, TW]) house.stk.px[id] = 1000;
  const W = { house, day: D0, closed: false, ser: {} };
  W.src = {
    now: id => ({ px: house.stk.px[id], idx: Math.max(0, (W.ser[W.day] || []).length - 1), open: !W.closed && isTrade(W.day), lag: null, stale: false }),
    path: (id, d, from) => (W.ser[d] || []).slice(from + 1),
    close: (id, d) => { const a = W.ser[d] || []; return a.length ? a[a.length - 1] : null; },
  };
  return W;
}
function wallet(W, chips, pts = 20) {
  const w = G.casWalletFix(G.casWalletNew(), W.day);
  w.chips = chips; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" });
  G.casLevFix(w, W.day); w.lev.cr.pts = pts;
  return w;
}

// ---------- 原型：部分平倉（把一筆拆成兩筆，平掉其中一筆） ----------
function partClose(W, F, p, ratio) {
  const q = Math.floor(p.qty * ratio);
  if (q <= 0) return;
  if (q >= p.qty) return G.casLevClose(F, W.house, p.no, W.day, null, W.src);
  const part = v => Math.floor(v * q / p.qty);
  const two = Object.assign({}, p, { no: ++F.lev.seq, qty: q, margin: part(p.margin), notional: part(p.notional), fee: part(p.fee) });
  p.qty -= q; p.margin -= two.margin; p.notional -= two.notional; p.fee -= two.fee;
  F.lev.pos.push(two);
  return G.casLevClose(F, W.house, two.no, W.day, null, W.src);
}
const mine = (F, id) => F.lev.pos.filter(p => p.id === id);
const mineEq = (W, F, id) => mine(F, id).reduce((a, p) => a + Math.max(0, G.casLevEquity(p, W.house.stk.px[id])), 0);
const closeShare = (W, F, id, ratio) => { for (const p of mine(F, id).slice()) partClose(W, F, p, ratio); };
const equity = (W, F) => G.casCopyEquity(F, W.house) - (F.owe || 0);
// 照 k 倍跟：帶單者這支的股數變了才動。目標 ＝ 帶單者這支占市值的比例 × 我的市值（當保證金），開 k 倍留倉多單
function followK(W, F, lead, id, k, seen) {
  const units = G.stUnits(lead.stk, id);
  if (units === seen.u) return;
  seen.u = units;
  const px = W.house.stk.px[id], f = units > 0 ? G.stUnitsValue(px, units) / G.casCopyEquity(lead, W.house) : 0;
  const base = Math.max(0, equity(W, F)), want = f * base, cur = mineEq(W, F, id);
  if (want < cur * 0.98) return closeShare(W, F, id, 1 - want / cur);
  if (want <= cur * 1.02) return;
  let m = Math.floor(Math.min(want - cur, Math.max(0, F.chips - (F.owe || 0) - base * nightRate(k) * NIGHT_RESERVE)));
  for (let i = 0; i < 40 && m >= K.minTrade; i++, m = Math.floor(m * 0.995)) if (G.casLevOpen(F, W.house, { id, side: "long", lev: k, margin: m, hold: true }, W.day, null, W.src).ok) return;
}
const gapLoans = w => ((w.loan && w.loan.list) || []).filter(x => x.gap).reduce((a, x) => a + x.amt, 0);

// ---------- 一條路徑：帶單者全押一支 → 第 20 天賣一半 → 第 40 天買回 → 第 60 天全賣、關掉帶單 ----------
function path(seed, o) {
  const r = mulberry(seed), W = world(), id = o.id;
  const draw = () => o.sign * gauss(r);
  const lw = wallet(W, 5000000);
  G.casCopyLeadPut(lw, 5000000, W.day, W.house); G.casCopyLeadSet(lw, true, W.house, W.day);
  const lead = lw.cp.lead;
  const snap = () => G.casCopySnap(lw, W.house, "帶單者", W.day);
  const fs = o.ks.map(k => {
    const w = wallet(W, AMT);
    G.casCopyFollow(w, "L", snap(), { amt: AMT, stop: o.stop }, W.day);
    return { k, w, seen: { u: 0 }, fee: 0, bad: 0, stopped: false, liq: false };
  });
  const step = x => {
    const F = x.w.cp.f.L; if (!F) return;
    F.lev.cr.pts = 20;
    G.casStockPegSync(F, W.house); // 現股的持有成本（跟遊戲的 casCopyTouch 一樣；只扣現金，現金 0 就沒得扣）
    const hitStop = () => F.stop > 0 && equity(W, F) * 100 <= F.put * (100 - F.stop);
    if (x.k === 1) { if (!F.end && hitStop()) x.stopped = true; G.casCopySync(F, snap(), W.house, W.day, null, W.src); }
    else {
      const out = G.casLevSweep(F, W.house, W.day, null, W.src);
      if (out.some(z => z.why === "liq")) x.liq = true;
      const bad = gapLoans(F); if (bad) { x.bad += bad; F.loan.list = []; } // 遊戲裡 cyMoveLoans 會掛到主人名下
      if (!F.end && hitStop()) { x.stopped = true; F.end = true; }
      if (!lead.on) F.end = true;
      if (F.end) closeShare(W, F, id, 1); else followK(W, F, lead, id, x.k, x.seen);
      if (F.owe > F.chips && F.lev.pos.length) { const eq = mineEq(W, F, id); if (eq > 0) closeShare(W, F, id, Math.min(1, (F.owe - F.chips) / eq * 1.05)); }
    }
    if (G.casCopySettleDue(F, W.day)) x.fee += G.casCopySettle(x.w, "L", lw, W.house, W.day, "跟單者").fee || 0;
  };
  let t = -1;
  for (let i = 0; t < 61 && i < 120; i++) {
    const day = addDays(D0, i); W.day = day; W.house.stk.day = day; W.ser[day] = [];
    if (!isTrade(day)) { W.closed = true; for (const x of fs) step(x); continue; }
    W.closed = false; t++;
    for (let m = 0; m < 6; m++) {
      const sd = o.sd / Math.sqrt(6);
      // 漂移照日曆日算：開盤那一步補上休市的日子
      const days = m === 0 && t > 0 && new Date(day + "T00:00:00Z").getUTCDay() === 1 ? 3 : 1;
      const mu = o.drift / 6 + (m === 0 ? o.drift * (days - 1) : 0);
      W.house.stk.px[id] = G.stPx(W.house.stk.px[id] * Math.exp(sd * draw() - sd * sd / 2 + mu));
      W.ser[day].push(W.house.stk.px[id]);
      G.casLevSweep(lead, W.house, day, null, W.src);
      if (m === 1) {
        if (t === 0 || t === 40) G.casStockBuyAmt(lead, W.house, id, lead.chips, day, null);
        if (t === 20) G.casStockSellAmt(lead, W.house, id, Math.floor(G.stUnitsValue(W.house.stk.px[id], G.stUnits(lead.stk, id)) / 2), day, null);
        if (t === 60) { G.casStockSellAmt(lead, W.house, id, "max", day, null); G.casCopyLeadSet(lw, false, W.house, day); }
      }
      for (const x of fs) step(x);
    }
    W.closed = true;
  }
  return fs.map(x => {
    const F = x.w.cp.f.L, total = x.w.chips + (F ? equity(W, F) : 0) - x.bad;
    return { k: x.k, net: total / AMT - 1, fee: x.fee / AMT, stopped: x.stopped, liq: x.liq, bad: x.bad / AMT, left: !!F };
  });
}

function ev(nPath, only) {
  console.log(`\n== 6 期望值：帶單者全押一支、第 20 天賣一半、第 40 天買回、第 60 個交易日結束（${fmt(nPath)} 條路徑；停損 ${K.stopPct}%）==`);
  console.log("市場、日波動、每個日曆日漂移          倍數  跟單者平均損益  付給帶單者  碰停損   碰強平    壞帳    比 1 倍多（同一批路徑，±兩個標準誤）  沒結束");
  const cases = [[US, "美股", 0.012, 0], [US, "美股", 0.025, 0], [US, "美股", 0.039, 0], [TW, "台股", 0.025, 0], [US, "美股指數漂移", 0.012, 0.00048], [US, "美股個股漂移", 0.025, 0.00086]];
  for (const [id, name, sd, drift] of only == null ? cases : [cases[only]]) {
    // 路徑成對：同一組亂數正著走、反著走（漂移不反），少很多雜訊
    const all = [];
    for (let s = 1; s <= Math.ceil(nPath / 2); s++) for (const sign of [1, -1]) all.push(path(s * 7919 + 3, { id, sd, drift, sign, stop: K.stopPct, ks: [1, 2, 3] }));
    for (let i = 0; i < 3; i++) {
      const u = all.map(a => a[i]), diff = []; for (let j = 0; j < all.length; j += 2) diff.push((all[j][i].net - all[j][0].net + all[j + 1][i].net - all[j + 1][0].net) / 2);
      const m = mean(diff), se = Math.sqrt(mean(diff.map(d => (d - m) ** 2)) / diff.length);
      console.log(`${(i ? "" : `${name} ${pct(sd)}、${pct(drift, 3)}`).padEnd(30, "　")} ${String(u[0].k).padStart(2)}×  ${pct(mean(u.map(x => x.net)), 2).padStart(9)}     ${pct(mean(u.map(x => x.fee)), 2).padStart(7)}  ${pct(mean(u.map(x => +x.stopped))).padStart(6)}  ${pct(mean(u.map(x => +x.liq))).padStart(6)}  ${pct(mean(u.map(x => x.bad)), 3).padStart(7)}   ${(i ? pct(m, 2) + "（±" + pct(2 * se, 2) + "）" : "—").padEnd(20, " ")} ${u.filter(x => x.left).length}`);
    }
  }
}

// ---------- 一晚跳空 ----------
function gapOne(k, g, side = "long") {
  const W = world(); W.ser[D0] = [1000];
  const F = wallet(W, AMT);
  let m = AMT; while (m > 0 && !G.casLevOpen(F, W.house, { id: US, side, lev: k, margin: m, hold: true }, D0, null, W.src).ok) m -= 500;
  const d1 = addDays(D0, 1), px = G.stPx(1000 * (1 + g));
  W.day = d1; W.house.stk.day = d1; W.house.stk.px[US] = px; W.ser[d1] = [px];
  G.casLevSweep(F, W.house, d1, null, W.src);
  if (F.lev.pos.length) G.casLevClose(F, W.house, F.lev.pos[0].no, d1, null, W.src); // 停損：開盤就平
  return { left: F.chips / AMT, bad: gapLoans(F) / AMT };
}
function gaps() {
  console.log("\n== 2 一晚跳空（跟單帳戶全部拿去開一筆做多，開盤第一個價平掉）：帳戶剩幾成／要跟莊家借幾成（占跟單帳戶本金）==");
  console.log("跳空      1 倍（現股）   2 倍              3 倍              5 倍");
  for (const g of [-0.1, -0.15, -0.25, -0.33, -0.398, -0.5, -0.6]) console.log(`${pct(g).padStart(7)}   剩 ${pct(1 + g, 0).padStart(4)}        ` + [2, 3, 5].map(k => { const x = gapOne(k, g); return `剩 ${pct(x.left, 0).padStart(4)}／借 ${pct(x.bad, 0).padStart(4)}`; }).join("   "));
  console.log("\n  帶單者放空、跟單者也乘倍數（美股往上最大一晚 +139.8%）：要借幾成");
  for (const g of [0.25, 0.5, 1.398]) console.log(`${("+" + pct(g)).padStart(8)}   ` + [1, 2, 4, 5].map(k => `${k} 倍 ${pct(gapOne(k, g, "short").bad, 0).padStart(4)}`).join("   "));
}

function worst() {
  console.log("\n== 3 最壞情況（跟單者信用 10 級，美股留倉做多）==");
  const cap = G.casLevPosLimit(10), lev = G.casLevMaxLev("us", 10), x = gapOne(lev, -0.398);
  console.log(`  每個小錢包本金上限 ${fmt(cap)}、最高 ${lev} 倍；最多跟 ${K.maxFollow} 位 ＝ ${K.maxFollow} 個跟單帳戶（上限分開算）`);
  console.log(`  ${lev} 倍、一晚 −39.8%（10 年最大）：每 1 元保證金要借 ${x.bad.toFixed(2)} 元；一個帳戶放滿最多借 ${fmt(cap * x.bad)}、${K.maxFollow} 個 ${fmt(cap * x.bad * K.maxFollow)}（跟自己手動開一樣，倍數沒有讓它變大）`);
  for (const [lead, k] of [[1, 2], [2, 2], [3, 2], [1, 3], [2, 3]]) { const L = Math.min(lead * k, lev); console.log(`    帶單者 ${lead} 倍、跟 ${k} 倍 → 實開 ${L} 倍：−39.8% 要借 ${pct(gapOne(L, -0.398).bad, 0)}（跟 1 倍是 ${lead === 1 ? "0%" : pct(gapOne(lead, -0.398).bad, 0)}）`); }
  const fx = N.casino.fx;
  console.log(`  外匯：留倉最多 ${fx.holdLev} 倍。週末跳空 2.8 年最大 1.48%（虧約 ${pct(0.0148 * fx.holdLev, 0)}、不用借）；5 個交易日反向 11% 那種要借約 ${pct(0.11 * fx.holdLev - 1, 0)}。`);
}

// ---------- 過夜費吃保證金：實際倍數 ----------
function erode() {
  console.log("\n== 4 價格完全不動，過夜費慢慢扣：實際倍數（部位 ÷ 帳戶淨值）==");
  console.log("倍數   不留現金：30 天  90 天  180 天     留 10 晚現金：30 天  90 天  180 天");
  for (const k of [2, 3, 5]) {
    const row = [0, NIGHT_RESERVE].map(res => {
      const W = world(); W.ser[D0] = [1000];
      const F = wallet(W, AMT);
      let m = Math.floor(AMT * (1 - nightRate(k) * res)); while (!G.casLevOpen(F, W.house, { id: US, side: "long", lev: k, margin: m, hold: true }, D0, null, W.src).ok) m -= 500;
      const out = [];
      for (let i = 1; i <= 180; i++) {
        const d = addDays(D0, i); W.day = d; W.house.stk.day = d; W.ser[d] = [1000]; G.casLevSweep(F, W.house, d, null, W.src);
        if (i === 30 || i === 90 || i === 180) out.push(F.lev.pos.length ? (F.lev.pos[0].notional / G.casCopyEquity(F, W.house)).toFixed(2) + "×" : "強平");
      }
      return out.join("  ");
    });
    console.log(`${k}×     ${row[0].padEnd(34)} ${row[1]}`);
  }
}
function cost() {
  const H = C.stock.holdPct / 100;
  console.log("== 1 持有成本（日曆日，占跟單帳戶本金，全部投入）==");
  console.log("倍數   一天       一年      比 1 倍多    要打平 1 倍跟單，股價每個日曆日要漲超過");
  for (const k of [1, 2, 3]) { const c = nightRate(k), need = k > 1 ? (c - H) / (k - 1) : 0; console.log(`${k}×    ${pct(c, 3)}   ${pct(c * 365, 1).padStart(6)}    ${pct(c - H, 3)}      ${k > 1 ? pct(need, 3) + "（一年約 " + pct(need * 365, 0) + "）" : "—"}`); }
  const fee = mk => C.stock.feeOut[mk] || 0;
  console.log(`  進出一次（占本金，另外開倉多收一天利息）：美股 1 倍現股 ${(2 * fee("us")).toFixed(2)}%；k 倍留倉 k × ${(2 * (fee("us") + C.stockLev.hold.usFeePct)).toFixed(2)}%。台股 1 倍現股 ${(2 * fee("tw") + C.stock.taxPct).toFixed(2)}%；k 倍留倉 k × ${(2 * fee("tw") + C.stockLev.hold.twTaxPct).toFixed(2)}%`);
}

const n = Math.max(20, +process.argv[2] || 1000), only = process.argv[3] == null ? null : +process.argv[3];
if (only == null) { cost(); gaps(); worst(); erode(); }
ev(n, only);
