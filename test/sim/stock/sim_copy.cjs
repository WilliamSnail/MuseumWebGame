// 跟單的模擬（12-01，數值平衡；決定 0169、docs/規劃/經濟/跟單規劃.md；規則 shared/casino/copy.js）
//   node test/sim/stock/sim_copy.cjs               全部：60 個交易日（3 個種子）＋漏洞情境＋抽成的期望值（約幾分鐘）
//   node test/sim/stock/sim_copy.cjs 5 60          種子數、天數
//   node test/sim/stock/sim_copy.cjs holes         只跑漏洞情境和期望值（幾秒；改完規則重跑，看「有洞」變「已擋」）
// 用真的規則函式（casCopySync、casCopySettle、casStockBuyAmt、casLevOpen…）。價格是隨機漫步（平均不漲不跌，波動照 NUM.casino.stock 各股的 sd15）；
// 簡化：台股、美股同一個盤（390 分鐘）、沒有配股息、帶單者的買賣在下一分鐘被照著做、每 syncMin 分鐘全部掃一次（跟 functions/casino/copy.js 的 copyRun 同一個節奏）。
const { load } = require("../../load_shared.cjs");
const G = load({ __realMoney: true });
const N = G.NUM, C = N.casino, K = C.copy;
C.grants = [];
const fmt = n => Math.round(+n || 0).toLocaleString("en-US");
const pct = (x, d = 1) => (x * 100).toFixed(d) + "%";
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const gauss = r => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

const IDS = ["greeneye", "redclaw", "silverapple", "nightindex", "quantumfrog", "islandforge", "handbrain"];
// 只留模擬用到的幾支：規則每算一次市值都掃過整份股票清單，全部 56 支的話 60 天要跑幾十分鐘（結果一樣）
const trim = () => G.STOCK_IDS.splice(0, G.STOCK_IDS.length, ...IDS);
const SD15 = Object.assign({}, C.stock.us.sd15, C.stock.tw.sd15);
const MIN = 390;
const addDays = (s, n) => { const d = new Date(Date.UTC(...s.split("-").map((x, i) => (i === 1 ? +x - 1 : +x)))); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const tradeDays = (from, n) => { const out = []; for (let d = from; out.length < n; d = addDays(d, 1)) { const w = new Date(d + "T00:00:00Z").getUTCDay(); if (w !== 0 && w !== 6) out.push(d); } return out; };

// ---------- 世界、價格來源 ----------
function mkWorld(start) {
  const house = G.casHouseFix(G.casHouseNew(), start).house;
  G.casStockHouseFix(house);
  for (const id of IDS) house.stk.px[id] = 1000;
  const W = { house, day: start, closed: false, ser: {}, wallets: [] };
  W.src = {
    now: id => ({ px: house.stk.px[id], idx: Math.max(0, ((W.ser[W.day] || {})[id] || []).length - 1), open: !W.closed, lag: null, stale: false }),
    path: (id, d, from) => (((W.ser[d] || {})[id]) || []).slice(from + 1),
    close: (id, d) => { const a = (W.ser[d] || {})[id]; return a && a.length ? a[a.length - 1] : null; },
  };
  return W;
}
function mkWallet(W, chips) {
  const w = G.casWalletFix(G.casWalletNew(), W.day);
  w.chips = chips; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" });
  W.wallets.push(w); return w;
}
// 跟伺服器的 casCopyTouch 一樣，只是價格來源用模擬的
function touch(W, w, t) {
  for (const s of G.casCopySubs(w)) { G.casLevSweep(s, W.house, W.day, t, W.src); G.casStockPegSync(s, W.house); }
}
const bookNow = W => G.casBookSnap(W.wallets, W.house, 0, W.day);
const bookBase = s => G.casBookTotal(s) - G.casBookMinted(s) + G.casBookBurned(s);

// ---------- 帶單的打法 ----------
const buy = (W, L, id, amt) => G.casStockBuyAmt(L, W.house, id, Math.floor(amt), W.day, null);
const sellAll = (W, L, id) => G.casStockSellAmt(L, W.house, id, "max", W.day, null);
const held = L => G.STOCK_IDS.filter(id => G.stUnits(L.stk, id) > 0);
const allIn = (L, lev) => Math.floor(L.chips / (1 + 0.003 * lev)); // 保證金幾乎用光（留手續費、利息）
const openLev = (W, L, id, side, lev, margin) => G.casLevOpen(L, W.house, { id, side, lev, margin: Math.floor(margin) }, W.day, null, W.src);
const closeAll = (W, L) => { let did = false; for (const p of L.lev.pos.slice()) if (G.casLevClose(L, W.house, p.no, W.day, null, W.src).ok) did = true; return did; };
const STYLES = {
  "長抱（4 支各四分之一）": (W, L, d, m) => { if (d === 0 && m === 5) { const each = L.chips / 4; return ["greeneye", "silverapple", "nightindex", "islandforge"].map(id => buy(W, L, id, each).ok).some(Boolean); } return false; },
  "常換股（每半小時換一支）": (W, L, d, m, r) => {
    if (d === 0 && m === 5) { const each = L.chips / 3; ["greeneye", "redclaw", "handbrain"].forEach(id => buy(W, L, id, each)); return true; }
    if (m % 30 !== 15) return false;
    const h = held(L); if (!h.length) return false;
    const out = h[Math.floor(r() * h.length)], rest = IDS.filter(id => !h.includes(id));
    sellAll(W, L, out); buy(W, L, rest[Math.floor(r() * rest.length)], L.chips); return true;
  },
  "開 2 倍槓桿（每天一筆、一半本金）": (W, L, d, m, r) => {
    if (m === 30) return openLev(W, L, IDS[Math.floor(r() * 5)], r() < 0.5 ? "long" : "short", 2, L.chips / 2).ok;
    return m === 300 ? closeAll(W, L) : false;
  },
  "大漲大跌（每天全押 2 倍）": (W, L, d, m, r) => (m === 5 ? openLev(W, L, "quantumfrog", r() < 0.5 ? "long" : "short", 2, allIn(L, 2)).ok : false),
  "大漲大跌（現股全押一支）": (W, L, d, m) => (d === 0 && m === 5 ? buy(W, L, "quantumfrog", L.chips).ok : false),
  "盤中賣現股改開槓桿": (W, L, d, m, r) => {
    if (m === 5) return buy(W, L, "greeneye", L.chips * 0.9).ok;
    if (m === 100) { for (const id of held(L)) sellAll(W, L, id); openLev(W, L, "redclaw", r() < 0.5 ? "long" : "short", 2, L.chips * 0.8); return true; }
    return m === 300 ? closeAll(W, L) : false;
  },
};
const FOLLOWERS = [
  { name: "最小", amt: K.followMin, stop: K.stopPct, wallet: 1000000 },
  { name: "中", amt: 300000, stop: K.stopPct, wallet: 1000000 },
  { name: "大、錢包是空的", amt: 3000000, stop: 0, wallet: 0 },
];
const LEAD_PUT = 5000000;

function run(seed, nDays) {
  trim();
  const days = tradeDays("2026-12-07", nDays), W = mkWorld(days[0]), r = mulberry(seed * 7919 + 17);
  const leads = Object.entries(STYLES).map(([name, act], i) => {
    const w = mkWallet(W, LEAD_PUT);
    G.casCopyLeadPut(w, LEAD_PUT, W.day, W.house); G.casCopyLeadSet(w, true, W.house, W.day);
    return { i, name, act, w, rng: mulberry(seed * 131 + i), snap: G.casCopySnap(w, W.house, name, W.day), opens: 0 };
  });
  const fols = [];
  for (const L of leads) for (const f of FOLLOWERS) {
    const w = mkWallet(W, f.amt + f.wallet), key = "L" + L.i;
    G.casCopyFollow(w, key, L.snap, { amt: f.amt, stop: f.stop }, W.day);
    fols.push({ L, f, w, key, sig: "", fee: 0, fair: 0, ih: f.amt, skip: 0, opened: 0, ended: false, start: f.amt + f.wallet, gap: [] });
  }
  const opening = bookBase(bookNow(W));
  const extByDay = []; let maxGap = 0;
  const F = x => x.w.cp.f[x.key];
  const settle = x => {
    const f = F(x); if (!f || !G.casCopySettleDue(f, W.day)) return;
    const eq = G.casCopyEquity(f, W.house), fair = Math.floor(Math.max(0, eq - x.ih) * K.feePct / 100);
    x.fair += fair; if (fair > 0) x.ih = eq - Math.min(fair, f.chips);
    const z = G.casCopySettle(x.w, x.key, x.L.w, W.house, W.day, "跟單者");
    x.fee += z.fee || 0; if (!x.w.cp.f[x.key]) x.ended = true;
  };
  const sync = x => {
    const f = F(x); if (!f) return;
    touch(W, x.w);
    const before = Object.keys(f.map).length, had = Object.assign({}, f.map);
    G.casCopySync(f, x.L.snap, W.house, W.day, null, W.src);
    for (const k of Object.keys(f.map)) if (had[k] == null) { if (f.map[k] === 0) x.skip++; else x.opened++; }
    x.sig = G.casCopySig(x.L.snap);
  };
  const reSnap = L => { G.casCopyLeadMark(L.w, W.house, W.day); L.snap = G.casCopySnap(L.w, W.house, L.name, W.day); };
  const lastWeek = { w: G.casCopyWeek(days[0]) };
  days.forEach((day, d) => {
    const ext0 = W.house.ext || 0;
    W.day = day; W.closed = false; W.house.stk.day = day;
    // 週一 05:00（開盤前，價是上週收盤）結抽成
    if (G.casCopyWeek(day) !== lastWeek.w) { lastWeek.w = G.casCopyWeek(day); for (const x of fols) { if (F(x)) { touch(W, x.w); settle(x); } } }
    W.ser[day] = Object.fromEntries(IDS.map(id => [id, []]));
    delete W.ser[days[d - 2]];
    if (d > 0) for (const id of IDS) { const s = SD15[id] / 100 * Math.sqrt(26) * 0.5; W.house.stk.px[id] = G.stPx(W.house.stk.px[id] * Math.exp(s * gauss(r) - s * s / 2)); } // 隔夜跳空
    for (const L of leads) { touch(W, L.w); reSnap(L); }
    for (let m = 0; m < MIN; m++) {
      for (const id of IDS) { const s = SD15[id] / 100 / Math.sqrt(15); W.house.stk.px[id] = G.stPx(W.house.stk.px[id] * Math.exp(s * gauss(r) - s * s / 2)); W.ser[day][id].push(W.house.stk.px[id]); }
      const full = m % K.syncMin === 0;
      for (const x of fols) if (F(x) && (full || x.sig !== G.casCopySig(x.L.snap))) { sync(x); settle(x); }
      for (const L of leads) {
        if (full) { touch(W, L.w); }
        const l = L.w.cp.lead, n0 = l.lev.seq, did = L.act(W, l, d, m, L.rng);
        L.opens += l.lev.seq - n0;
        if (did) l.ver += 1;
        if (did || full) reSnap(L);
      }
    }
    W.closed = true; // 收盤：槓桿自動平倉
    for (const L of leads) { touch(W, L.w, 1); reSnap(L); }
    for (const x of fols) if (F(x)) { touch(W, x.w, 1); sync(x); settle(x); }
    extByDay.push((W.house.ext || 0) - ext0);
    maxGap = Math.max(maxGap, Math.abs(G.casBookGap(bookNow(W), opening)));
  });
  const act = W.house.act || {};
  return {
    maxGap, extByDay, capital: LEAD_PUT * leads.length + fols.reduce((a, x) => a + x.f.amt, 0), act,
    leads: leads.map(L => ({ name: L.name, ret: G.casCopyEquity(L.w.cp.lead, W.house) / LEAD_PUT - 1, earn: L.w.cp.earn, opens: L.opens })),
    fols: fols.map(x => {
      const f = F(x), total = x.w.chips + (f ? G.casCopyEquity(f, W.house) : 0), net = (total - x.start) / x.f.amt;
      return { style: x.L.name, name: x.f.name, net, gross: net + x.fee / x.f.amt, fee: x.fee / x.f.amt, feeAbs: x.fee, fair: x.fair, ended: x.ended || !f || f.end, skip: x.skip, opened: x.opened, leadOpens: x.L.opens };
    }),
  };
}

function report(seeds, nDays) {
  const runs = []; for (let s = 1; s <= seeds; s++) { const t = Date.now(); runs.push(run(s, nDays)); console.error(`種子 ${s} 跑完（${((Date.now() - t) / 1000).toFixed(0)} 秒）`); }
  console.log(`\n== ${nDays} 個交易日 × ${seeds} 個種子（帶單帳戶各 ${fmt(LEAD_PUT)}，每位帶單者 ${FOLLOWERS.length} 位跟單者）==`);
  console.log("報酬 ＝ 跟單者整個人（錢包＋跟單帳戶）多了多少 ÷ 撥進去的錢。「加回抽成」跟「帶單」比 ＝ 跟得上嗎。");
  for (const style of Object.keys(STYLES)) {
    const ls = runs.map(r => r.leads.find(l => l.name === style));
    console.log(`\n【${style}】帶單帳戶報酬 平均 ${pct(mean(ls.map(l => l.ret)))}（各種子 ${ls.map(l => pct(l.ret, 0)).join("、")}）；收到抽成 平均 ${fmt(mean(ls.map(l => l.earn)))}；開槓桿 平均 ${mean(ls.map(l => l.opens)).toFixed(0)} 筆`);
    for (const f of FOLLOWERS) {
      const xs = runs.map(r => ({ x: r.fols.find(y => y.style === style && y.name === f.name), l: r.leads.find(l => l.name === style) }));
      const diff = xs.map(o => o.x.gross - o.l.ret);
      const skip = xs.reduce((a, o) => a + o.x.skip, 0), op = xs.reduce((a, o) => a + o.x.opened, 0), stopped = xs.filter(o => o.x.ended).length;
      console.log(`  ${f.name.padEnd(8, "　")} ${fmt(f.amt).padStart(10)}：實拿 ${pct(mean(xs.map(o => o.x.net)))}、抽成 ${pct(mean(xs.map(o => o.x.fee)), 2)}（照規劃應收 ${fmt(mean(xs.map(o => o.x.fair)))}、實收 ${fmt(mean(xs.map(o => o.x.feeAbs)))}）｜跟帶單差 平均 ${pct(mean(diff), 2)}、最大 ${pct(Math.max(...diff.map(Math.abs)), 2)}${skip + op ? `｜槓桿跟到 ${op}、跳過 ${skip}` : ""}${stopped ? `｜停了 ${stopped}/${seeds}` : ""}`);
    }
  }
  const ext = runs.flatMap(r => r.extByDay), cap = runs[0].capital;
  console.log(`\n外面世界那池（海外 ext，正＝錢進池子）：全部跟單帳戶一天淨流量 平均 ${fmt(mean(ext))}、最大流出 ${fmt(-Math.min(0, ...ext))}、最大流入 ${fmt(Math.max(0, ...ext))}（跟單的本金合計 ${fmt(cap)}）`);
  console.log(`手續費、稅（每個種子 ${nDays} 天平均）：現股手續費 ${fmt(mean(runs.map(r => r.act.stockFee || 0)))}、證交稅 ${fmt(mean(runs.map(r => r.act.stockTax || 0)))}、槓桿費用 ${fmt(mean(runs.map(r => r.act.levFee || 0)))}、持有成本 ${fmt(mean(runs.map(r => r.act.stockHold || 0)))}`);
  console.log(`casBookGap 每天收盤檢查，最大絕對值：${Math.max(...runs.map(r => r.maxGap))}（0 才對）`);
}

// ---------- 漏洞情境（確定性的，改完規則重跑） ----------
function holes() {
  trim();
  console.log("\n== 漏洞情境 ==");
  const D = "2026-12-07", A = "greeneye", say = (bad, name, detail) => console.log(`${bad ? "✗ 有洞" : "✓ 已擋"}　${name}\n    ${detail}`);
  const world = (chips = 20000000) => {
    const W = mkWorld(D); W.ser[D] = Object.fromEntries(IDS.map(id => [id, [1000]])); W.house.stk.day = D;
    const lead = mkWallet(W, 20000000), fol = mkWallet(W, chips); return { W, lead, fol };
  };
  const setLead = (s, put = 2000000) => { G.casCopyLeadPut(s.lead, put, D, s.W.house); G.casCopyLeadSet(s.lead, true, s.W.house, D); return s.lead.cp.lead; };
  const follow = (s, amt, stop = 0) => { G.casCopyFollow(s.fol, "L", G.casCopySnap(s.lead, s.W.house, "帶單者", D), { amt, stop }, D); return s.fol.cp.f.L; };
  const sync = (s, F) => G.casCopySync(F, G.casCopySnap(s.lead, s.W.house, "帶單者", D), s.W.house, D, null, s.W.src);
  const weekly = (s, F, price, weeks) => { let fee = 0; s.W.house.stk.px[A] = price; for (let i = 1; i <= weeks; i++) fee += G.casCopySettle(s.fol, "L", s.lead, s.W.house, addDays(D, 7 * i), "跟單者").fee; return fee; };

  // 1 抽成從錢包付，最高水位卻照「已經從跟單帳戶扣掉」算
  { const s = world(); const L = setLead(s); buy(s.W, L, A, L.chips); const F = follow(s, 1000000); sync(s, F);
    const gain = G.casCopyEquity(F, s.W.house), fee = weekly(s, F, 1200, 8), g = G.casCopyEquity(F, s.W.house) - 1000000, want = Math.floor(g * K.feePct / 100);
    say(fee > want + 5, "抽成從跟單者錢包付時，同一段獲利被重複抽", `漲一次之後 8 週價格不動：賺 ${fmt(g)}，應抽 ${fmt(want)}，實抽 ${fmt(fee)}（跟單帳戶現金 ${fmt(F.chips)}，開始市值 ${fmt(gain)}）。原因：hwm = 市值 − 應抽，但從錢包付的部分沒有讓跟單帳戶變少`); }
  // 2 錢包清空就付不到，最高水位照樣往上移
  { const s = world(1000000); const L = setLead(s); buy(s.W, L, A, L.chips); const F = follow(s, 1000000); sync(s, F);
    const fee = weekly(s, F, 1200, 1), g = G.casCopyEquity(F, s.W.house) - 1000000, want = Math.floor(g * K.feePct / 100);
    G.casCopyStop(s.fol, "L"); sync(s, F); const l0 = s.lead.chips; G.casCopySettle(s.fol, "L", s.lead, s.W.house, addDays(D, 8), "跟單者"); const end = s.lead.chips - l0;
    say(fee + end < want * 0.9, "跟單者結抽成前把錢包清空（存銀行、買股票），帶單者幾乎收不到", `應抽 ${fmt(want)}，週結實抽 ${fmt(fee)}，停止時再抽 ${fmt(end)}。跟單帳戶滿倉時現金是 0；規劃第四節寫「現金不夠就照比例賣股票付」，程式沒有賣（週一 05:00 也沒開盤）`); }
  // 3 顯示的報酬率可以做假
  { const s = world(); const L = setLead(s, 1000000); buy(s.W, L, A, L.chips); s.W.house.stk.px[A] = 1500; G.casCopyLeadMark(s.lead, s.W.house, D);
    sellAll(s.W, L, A); const real = G.casCopyEquity(L, s.W.house) / 1000000 - 1; G.casCopyLeadTake(s.lead, 900000, D, s.W.house);
    const shown = G.casCopySnap(s.lead, s.W.house, "x", D).retAll;
    const s2 = world(); const L2 = setLead(s2, 1000000); buy(s2.W, L2, A, L2.chips); s2.W.house.stk.px[A] = 500; sellAll(s2.W, L2, A); G.casCopyLeadPut(s2.lead, 9000000, D, s2.W.house);
    const shown2 = G.casCopySnap(s2.lead, s2.W.house, "x", D).retAll;
    say(shown > real + 0.1 || shown2 > -0.4, "帶單者撥出、撥進就能改自己的報酬率和回檔", `實際賺 ${pct(real)}，拿回 90 萬之後顯示 ${pct(shown)}；實際賠 50%，再撥進 900 萬之後顯示 ${pct(shown2)}。要改成淨值單位法（撥進撥出只增減單位數）`); }
  // 4 槓桿跟不上
  for (const [label, id, margin] of [["美股、留 0.6% 現金", A, L => allIn(L, 2)], ["台股、現金用光", "islandforge", L => Math.floor(L.chips * 0.9987)]]) {
    const s = world(); const L = setLead(s); const o = openLev(s.W, L, id, "long", 2, margin(L)); const F = follow(s, 1000000); sync(s, F);
    say(F.lev.pos.length === 0, `帶單者全押槓桿（${label}）：跟單者付得出保證金加費用嗎`, `帶單開倉 ${o.ok ? "成功" : "失敗"}、保證金占市值 ${pct(G.casCopySnap(s.lead, s.W.house, "x", D).lev[0].f, 2)}；跟單者${F.lev.pos.length ? "跟到了" : "開不了，map 記 0（跳過），之後也不再試"}`); }
  { const s = world(); const L = setLead(s); buy(s.W, L, A, L.chips); const F = follow(s, 1000000); sync(s, F);
    sellAll(s.W, L, A); openLev(s.W, L, "redclaw", "long", 2, L.chips * 0.8); sync(s, F);
    say(F.lev.pos.length === 0, "帶單者同一分鐘內賣現股、開槓桿：跟單者先開槓桿才賣現股，錢不夠就永遠跳過", `跟單者之後持有：槓桿 ${F.lev.pos.length} 筆、現股 ${G.STOCK_IDS.filter(id => G.stUnits(F.stk, id) > 0).length} 支、現金 ${fmt(F.chips)}`); }
  { const s = world(); const L = setLead(s, 20000000); L.lev.cr.pts = 10; const o = openLev(s.W, L, A, "long", 3, 2000000); const F = follow(s, 1000000); sync(s, F);
    say(o.ok && F.lev.pos.length === 0, "帶單帳戶的信用升級後開 3 倍以上：跟單帳戶是 0 級，開不了", `帶單帳戶本金夠大的開倉會自己累積信用（一天最多 5 點，2 級要 10 點），跟單帳戶小額開倉累積不到（openMin ${fmt(C.stockLev.credit.openMin)}）`); }
  // 5 欠錢的人用帶單帳戶繞過限制
  { const s = world(); const L = setLead(s); s.lead.chips = -5000000; const o = G.casCopyLeadOpen(s.lead, s.W.house, { id: A, side: "long", lev: 2, margin: 500000 }, D, null, s.W.src), t = G.casCopyLeadTake(s.lead, 100000, D, s.W.house);
    say(o.ok, "錢包是負的（欠款到期被扣）照樣能在帶單帳戶開槓桿", `開槓桿 ${o.ok ? "成功" : "被擋"}；拿錢回錢包 ${t.ok ? "可以（會先補負數）" : "被擋"}。錢包本身欠款時不能開槓桿（lqDebtWhy），帳戶裡沒有借款所以沒擋；到期扣款也扣不到帳戶裡的錢`); }
  // 6 滿倉的小錢包不付持有成本
  { const s = world(); const L = setLead(s); buy(s.W, L, A, L.chips); const f0 = s.W.house.budget;
    for (let i = 0; i <= 30; i++) { s.W.house.stk.day = addDays(D, i); G.casStockPegSync(L, s.W.house); }
    const paid = s.W.house.budget - f0, want = Math.floor(2000000 * C.stock.holdPct / 100 * 30);
    say(paid < want / 2, "滿倉的帶單、跟單帳戶 30 天不用付持有成本", `200 萬滿倉 30 天應付約 ${fmt(want)}，實付 ${fmt(paid)}（只扣現金，現金 0 就免）。錢包把現金存銀行也一樣，是舊行為；跟單帳戶讓它變成自動的`); }
  // 7 帶單者挑高點關掉，提早結抽成
  { const s = world(); const L = setLead(s); buy(s.W, L, A, L.chips); const F = follow(s, 1000000); sync(s, F);
    s.W.house.stk.px[A] = 1200; G.casCopyLeadSet(s.lead, false, s.W.house, D); sync(s, F); const z = G.casCopySettle(s.fol, "L", s.lead, s.W.house, addDays(D, 2), "跟單者");
    say(z.fee > 0, "帶單者週中漲高時按關閉：馬上結抽成（等週一可能就沒有了）", `週三高點關掉 → 抽 ${fmt(z.fee)}；之後帶單者可以再打開，跟單者要自己重跟（最高水位重算）。要不要擋是規則的決定`); }
  console.log(`\n每日上限：一個人現在最多有 ${2 + K.maxFollow} 個小錢包（自己、帶單、跟 ${K.maxFollow} 位），槓桿「一天淨賺上限」和「部位上限」每個分開算：0 級淨賺上限合計 ${fmt(G.casLevProfitCap(0) * (2 + K.maxFollow))}（原本 ${fmt(G.casLevProfitCap(0))}）。期望值沒有變高（費用照收），變的是單日最多能從海外拿多少。`);
}

// ---------- 抽成的期望值（簡化：每天一步、股價平均不漲不跌、照最高水位每 5 天結一次） ----------
function feeEv(N_ = 20000, days = 60) {
  console.log(`\n== 抽成的期望值（${fmt(N_)} 次、${days} 個交易日；跟單本金當 100）==`);
  const feeR = K.feePct / 100;
  console.log("打法（日波動、每天成本）           跟單者實拿  帶單者收  不設停損/停損30%   帶單者自己帳戶期望  要幾倍本金的跟單者，抽成才蓋得過帶單者自己的成本");
  for (const [name, sd, cost] of [["分散長抱", 0.012, C.stock.holdPct / 100], ["單一支現股", 0.039, C.stock.holdPct / 100], ["每天 2 倍全押（台股）", 0.078, 2 * (2 * C.stock.feeOut.tw + C.stockLev.byMk.tw.taxPct) / 100 + C.stockLev.byMk.tw.interestPct / 100], ["每天 2 倍全押（美股）", 0.078, C.stockLev.byMk.us.interestPct / 100]]) {
    const row = [0, 30].map(stop => {
      const r = mulberry(99); let fee = 0, net = 0, own = 0;
      for (let k = 0; k < N_; k++) {
        let v = 100, h = 100, paid = 0, u = 100, dead = false;
        for (let d = 1; d <= days; d++) {
          const m = Math.exp(sd * gauss(r) - sd * sd / 2) - cost; u *= m;
          if (!dead) v *= m;
          if (!dead && stop && v <= 100 * (1 - stop / 100)) dead = true;
          if (d % 5 === 0 && v > h) { const f = (v - h) * feeR; v -= f; paid += f; h = v; }
        }
        fee += paid; net += v - 100; own += u - 100;
      }
      return { fee: fee / N_, net: net / N_, own: own / N_ };
    });
    console.log(`${(name + `（${pct(sd)}、${pct(cost, 2)}）`).padEnd(30, " ")} ${row.map(x => x.net.toFixed(2)).join(" / ").padStart(14)}  ${row.map(x => x.fee.toFixed(2)).join(" / ").padStart(12)}  ${row[0].own.toFixed(2).padStart(10)}  ${row[0].own < 0 ? (-row[0].own / row[0].fee).toFixed(2) + " 倍" : "—"}`);
  }
  console.log("帶單者可以在自己錢包開相反方向（對沖掉帳戶的漲跌，只剩成本），跟單者的抽成就變成不太受漲跌影響的收入；錢是跟單者付的，海外和館方沒有多付。波動越大，抽成越多、跟單者越虧。");
}

// 分身互跟能搬多少：分身跟本尊，虧到一定程度就停掉重跟（最高水位歸零），把每一段漲幅都讓本尊抽
function altEv(N_ = 20000) {
  const feeR = K.feePct / 100, sd = 0.078, weeks = 12;
  console.log(`\n== 分身互跟（分身的跟單帳戶每週有賠就停掉重跟；${weeks} 週、每天 2 倍全押等級的波動）==`);
  for (const refollow of [false, true]) {
    const r = mulberry(5); let moved = 0, lost = 0;
    for (let k = 0; k < N_; k++) {
      let v = 100, h = 100, paid = 0;
      for (let w = 0; w < weeks; w++) {
        for (let d = 0; d < 5; d++) v *= Math.exp(sd * gauss(r) - sd * sd / 2);
        if (v > h) { const f = (v - h) * feeR; v -= f; paid += f; h = v; } else if (refollow) h = v;
      }
      moved += paid; lost += v + paid - 100;
    }
    console.log(`  ${refollow ? "賠了就重跟" : "一直跟著　"}：搬到本尊 ${(moved / N_).toFixed(2)}（本金 100）、分身加本尊合計 ${(lost / N_).toFixed(2)}（約 0 ＝ 沒有憑空多錢；本尊帳戶的漲跌另外算）`);
  }
  console.log(`  對照：搬走分身的錢要承擔分身帳戶 ±${(sd * Math.sqrt(weeks * 5) * 100).toFixed(0)}% 左右的漲跌，搬得慢、不保證金額；比現有的館友拍賣管道差很多。`);
}

if (require.main === module) {
  const heavy = require("../../../tools/dev/heavy.cjs"); heavy.low(); heavy.waitTurn("模擬 sim_copy"); // 低優先、跟別的大量計算排隊
  const a = process.argv[2];
  if (a === "holes") { holes(); feeEv(); altEv(); }
  else { report(Math.max(1, +a || 3), Math.max(5, +process.argv[3] || 60)); holes(); feeEv(); altEv(); }
}
module.exports = { run };
