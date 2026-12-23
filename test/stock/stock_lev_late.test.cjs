// 留倉的除權息消息晚到（決定 0172）：node test/stock/stock_lev_late.test.cjs（npm test 也會跑）
// 消息比換日晚：部位還開著就補調；已經平掉就補收、補付。只管上線以後開始記的部位，不追討舊的
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load(); G.NUM.casino.grants = []; G.NUM.casino.stockLev.levByCredit = [[0, 5]]; try { fn(G); pass++; } catch (e) { fail++; console.error("✗ " + name + "\n  " + (e.stack || e.message)); } };
const D0 = "2026-11-16", D1 = "2026-11-17", ID = "handbrain";
const at = (day, hh) => { const [y, m, d] = day.split("-").map(Number); return Date.UTC(y, m - 1, d, hh - 8); };
const src = px => ({ now: () => ({ px, idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null });
const ev = (kind, ex, x) => ({ ev: [{ id: ID, kind, ex, amt: kind === "div" ? x : 0, r: kind === "split" ? x : 0 }] });
// 開一張留倉單（台股，價 1000，100 股，2 倍）
function open(G, side) {
  const h = G.casHouseFix(G.casHouseNew(), D0).house; h.bankroll = 500000000; G.casStockHouseFix(h).day = D0;
  const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 10000000;
  const op = G.casBookOpening(G.casBookSnap([w], h, 0, null));
  const r = G.casLevOpen(w, h, { id: ID, side, lev: 2, qty: 100, hold: true }, D0, at(D0, 10), src(1000));
  assert.ok(r.ok, r.reason);
  return { w, h, op, pos: r.pos };
}
const sweep = (G, s, px) => G.casLevSweep(s.w, s.h, D1, at(D1, 10), src(px));
const close = (G, s, px) => { const r = G.casLevClose(s.w, s.h, s.pos.no, D1, at(D1, 10), src(px)); assert.ok(r.ok, r.reason); };
const gap = (G, s) => G.casBookGap(G.casBookSnap([s.w], s.h, 0, null), s.op);
const worth = s => s.w.chips + s.w.lev.pos.reduce((a, p) => a + p.margin, 0) - ((s.w.loan && s.w.loan.list) || []).reduce((a, x) => a + x.amt, 0);
// 同一件事：消息準時到 vs 晚到，最後手上的錢要一樣（手續費用平倉價算，兩邊一樣）
function both(G, side, e, px) {
  const a = open(G, side); G.casStockSetDiv(a.h, e); close(G, a, px);
  const b = open(G, side); close(G, b, px); G.casStockSetDiv(b.h, e); sweep(G, b, px);
  assert.strictEqual(worth(b), worth(a), `晚到 ${worth(b)}，準時 ${worth(a)}`);
  const once = worth(b); sweep(G, b, px); assert.strictEqual(worth(b), once, "只補一次");
  assert.strictEqual(gap(G, b), 0, "帳要對得上");
}

T("股利晚到：放空的在除息日開盤先平掉，還是要付", G => both(G, "short", ev("div", D1, 20), 980));
T("股利晚到：做多的先平掉，稅後股利補給他", G => both(G, "long", ev("div", D1, 20), 980));
T("分割晚到：放空的平掉以後，多賺的收回來", G => both(G, "short", ev("split", D1, 2), 500));
T("分割晚到：做多的被當成腰斬平掉，虧的補回來", G => both(G, "long", ev("split", D1, 2), 500));
T("股利晚到、部位還開著：進場價補減，只減一次", G => {
  const s = open(G, "short"); sweep(G, s, 980);
  G.casStockSetDiv(s.h, ev("div", D1, 20)); sweep(G, s, 980);
  assert.strictEqual(s.w.lev.pos[0].entry, 980); sweep(G, s, 980); assert.strictEqual(s.w.lev.pos[0].entry, 980);
});
T("分割晚到、部位還開著：股數乘、進場價除，不動現在的價", G => {
  const s = open(G, "short"); sweep(G, s, 1000);
  G.casStockSetDiv(s.h, ev("split", D1, 2)); sweep(G, s, 500);
  const p = s.w.lev.pos[0]; assert.strictEqual(p.qty, 200); assert.strictEqual(p.entry, 500); assert.strictEqual(p.px, 500);
});
T("上線前開的部位（沒有記號）：已經知道的事件當作做過了，不追", G => {
  const s = open(G, "short"); sweep(G, s, 980); G.casStockSetDiv(s.h, ev("div", D1, 20)); delete s.w.lev.pos[0].xs; s.w.lev.pos[0].entry = 980;
  sweep(G, s, 980); assert.strictEqual(s.w.lev.pos[0].entry, 980);
});
T("除息日當天才開的單不管", G => {
  const s = open(G, "short"), c = () => worth(s); G.casStockSetDiv(s.h, ev("div", D0, 20));
  close(G, s, 1000); const w1 = c(); sweep(G, s, 1000); assert.strictEqual(c(), w1);
});

// ---------- 審查找到的（12-23）：標準只有一條，消息晚到，最後手上的錢要跟準時到一樣 ----------
const D2 = "2026-11-18";
const debt = w => ((w.loan && w.loan.list) || []).reduce((a, x) => a + x.amt, 0);
const money = w => w.chips + ((w.lev && w.lev.pos) || []).reduce((a, p) => a + p.margin, 0) - debt(w);
function start(G, chips = 400000000) {
  tick = 0;
  const h = G.casHouseFix(G.casHouseNew(), D0).house; h.bankroll = 5e9; G.casStockHouseFix(h).day = D0;
  const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = chips;
  return { w, h };
}
let tick = 0; // 時間一直往前（同一檔剛平倉有冷卻）
const later = day => at(day, 9) + (tick += 2000);
const op = (G, s, side, qty, o = {}) => { G.NUM.casino.stockLev.coolMin = 0; const day = o.day || D0, r = G.casLevOpen(s.w, s.h, { id: ID, side, lev: 2, qty, hold: o.hold !== false }, day, later(day), src(o.px || 1000)); assert.ok(r.ok, r.reason); return r.pos.no; };
const cl = (G, s, no, px, day = D1) => { const r = G.casLevClose(s.w, s.h, no, day, later(day), src(px)); assert.ok(r.ok, r.reason); };
const arrive = (G, s, e, day = D1, px = 1000) => { G.casStockSetDiv(s.h, e); G.casLevSweep(s.w, s.h, day, at(day, 12), src(px)); };
// 同一串操作跑兩次：事件先到、事件最後才到
function same(G, e, run, lastDay = D1) {
  const a = start(G); G.casStockSetDiv(a.h, e); run(a); G.casLevSweep(a.w, a.h, lastDay, at(lastDay, 12), src(1000));
  const b = start(G); run(b); arrive(G, b, e, lastDay);
  assert.strictEqual(money(b.w), money(a.w), `晚到 ${money(b.w)}，準時 ${money(a.w)}`);
}

for (const [name, e, px] of [["股利", ev("div", D1, 20), 900], ["分割", ev("split", D1, 2), 500]]) {
  T(`一天淨賺上限用完的兩張，${name}晚到：不能收沒拿到的錢`, G => same(G, e, s => { const a = op(G, s, "short", 100000), b = op(G, s, "short", 100000); cl(G, s, a, px); cl(G, s, b, px); }));
}
T("被上限截掉的單，隔天另外做一筆以後消息才到：上限不能重給一次", G => same(G, ev("div", D1, 20), s => {
  const a = op(G, s, "short", 100000); cl(G, s, a, 850);
  const b = op(G, s, "long", 1, { day: D2 }); cl(G, s, b, 1000, D2);
}, D2));
T("被截掉以後同一天又賠錢：不能多補", G => same(G, ev("div", D1, 20), s => {
  const a = op(G, s, "short", 100000); cl(G, s, a, 850);
  const b = op(G, s, "long", 100000, { day: D1, px: 1000 }); cl(G, s, b, 960);
}));
T("平掉大單後再開平 250 筆 1 股小單，紀錄擠不掉", G => same(G, ev("div", D1, 20), s => {
  cl(G, s, op(G, s, "short", 100000), 980);
  for (let i = 0; i < 250; i++) cl(G, s, op(G, s, "long", 1, { day: D1, px: 980 }), 980);
}));
T("停止跟單、小錢包併回來：紀錄跟著走", G => {
  const run = when => {
    const s = start(G), sub = G.casWalletFix(G.casWalletNew(), D0); sub.chips = 1000000;
    const f = { w: sub, h: s.h }, e = ev("div", D1, 20);
    if (when === "準時") G.casStockSetDiv(s.h, e);
    cl(G, f, op(G, f, "short", 1000), 980);
    s.w.chips += sub.chips; G.casLevKeptMove(sub, s.w, "c1"); // copy.js 刪小錢包以前叫的
    if (when === "晚到") arrive(G, s, e);
    return money(s.w);
  };
  assert.strictEqual(run("晚到"), run("準時"));
});
T("美金單補收：美金不夠先扣籌碼，不直接記借款", G => {
  const s = start(G); G.casStockFix(s.w); G.casFxaFix(s.w); G.casFxApply(s.h, { days: {}, day: D0, idx: 0, px: { fx_usdtwd: 32000 } });
  s.w.lev = null; G.casLevFix(s.w, D0);
  s.w.lev.xl = [{ h: true, no: 1, id: "greeneye", mk: "us", side: "short", qty: 100, entry: 100, px: 90, cur: "USD", fx: 32, day: D0, end: D1, paid: 100000, raw0: 100000, before: 0, cap: 1e9, margin: 500000, f: 0, fd: 0, xs: [] }];
  G.casStockSetDiv(s.h, { ev: [{ id: "greeneye", kind: "div", ex: D1, amt: 10, r: 0 }] }); const c0 = s.w.chips;
  G.casLevSweep(s.w, s.h, D1, at(D1, 12), src(90));
  assert.strictEqual(debt(s.w), 0, "不該記借款"); assert.ok(s.w.chips < c0, "要扣籌碼");
});
T("分割消息在換日後、開盤前到：現價一起換", G => {
  const s = start(G), shut = px => ({ now: () => ({ px, idx: -1, open: false }), path: () => [], close: () => null });
  op(G, s, "short", 100); G.casLevSweep(s.w, s.h, D1, at(D1, 6), shut(1000));
  G.casStockSetDiv(s.h, ev("split", D1, 2)); G.casLevSweep(s.w, s.h, D1, at(D1, 7), shut(1000));
  const p = s.w.lev.pos[0]; assert.strictEqual(p.entry, 500); assert.strictEqual(p.px, 500);
});

// 亂數比對：隨機開平（做多放空、賺賠、碰上限、跨天、留倉和當沖），除息或分割在某一步才到
T("亂數 300 組：晚到和準時最後一樣", G => {
  G.NUM.casino.stockLev.profitCap = 20000;
  for (let seed = 1; seed <= 300; seed++) {
    let x = seed * 2654435761 % 4294967296; const rnd = n => { x = (x * 1664525 + 1013904223) % 4294967296; return Math.floor(x / 4294967296 * n); };
    const split = rnd(2) === 1, e = split ? ev("split", D1, 1.25) : ev("div", D1, 10 + rnd(30));
    const plan = [], open = []; let n = 0;
    for (const day of [D0, D1, D2]) for (let i = 0; i < 2 + rnd(4); i++) {
      // 除權日起的價跟著分割走
      const base = split && day !== D0 ? 800 : 1000, px = base + (rnd(9) - 4) * 10; // 價差小一點：分割消息還沒到時被「當成腰斬」當場強平的，補算不回部位（決定 0172 的限制）
      if (open.length && rnd(2)) { const k = open.splice(rnd(open.length), 1)[0]; plan.push({ close: k.k, day, px }); }
      else { const hold = k => k; const k = { k: n++, day }; const h = rnd(3) > 0; plan.push({ open: k.k, day, px: base, side: rnd(2) ? "long" : "short", qty: 100 + rnd(20) * 100, hold: h }); if (h) open.push(k); else plan.push({ close: k.k, day, px }); }
    }
    const when = rnd(plan.length + 1);
    const run = late => {
      const s = start(G), no = {}; if (!late) G.casStockSetDiv(s.h, e);
      let day = D0;
      plan.forEach((p, i) => {
        day = p.day;
        if (late && i === when) G.casStockSetDiv(s.h, e);
        if (p.open != null) no[p.open] = op(G, s, p.side, p.qty, { day: p.day, px: p.px, hold: p.hold });
        else cl(G, s, no[p.close], p.px, p.day);
      });
      if (late && when === plan.length) G.casStockSetDiv(s.h, e);
      G.casLevSweep(s.w, s.h, D2, at(D2, 12), src(split ? 800 : 1000));
      for (const q of s.w.lev.pos.slice()) cl(G, s, q.no, split ? 800 : 1000, D2);
      return money(s.w);
    };
    const a = run(false), b = run(true);
    assert.ok(Math.abs(a - b) <= 2, `種子 ${seed}：晚到 ${b}，準時 ${a}（差 ${b - a}，事件第 ${when} 步才到，${split ? "分割" : "股利"}）\n${JSON.stringify(plan)}`);
  }
});

// ---------- 第二輪審查（12-23） ----------
const D3 = "2026-11-19";
const shut = px => ({ now: () => ({ px, idx: -1, open: false }), path: () => [], close: () => null });
T("除權日換日就被過夜費強平的單，分割晚到：平倉價也要除", G => {
  for (const side of ["long", "short"]) {
    const run = late => {
      const s = start(G, 1e9), e = ev("split", D1, 2);
      const o = G.casLevOpen(s.w, s.h, { id: ID, side, lev: 5, qty: 100000, hold: true }, D0, later(D0), src(1000)); assert.ok(o.ok, o.reason);
      const chips = s.w.chips; s.w.chips = 0; // 籌碼花光：過夜費從保證金扣
      const liq = G.casLevLiqPx(o.pos), px = Math.round((side === "long" ? liq + 0.01 : liq - 0.01) * 100) / 100;
      G.casLevSweep(s.w, s.h, D0, at(D0, 13), { now: () => ({ px, idx: 1, open: false }), path: (i, d, f) => (d === D0 && f < 1 ? [px] : []), close: () => null });
      if (!late) G.casStockSetDiv(s.h, e);
      G.casLevSweep(s.w, s.h, D1, at(D1, 7), shut(px));
      if (late) { G.casStockSetDiv(s.h, e); G.casLevSweep(s.w, s.h, D1, at(D1, 12), shut(px / 2)); }
      return money(s.w) - chips;
    };
    assert.ok(Math.abs(run(true) - run(false)) <= 2, `${side} 晚到 ${run(true)}，準時 ${run(false)}`);
  }
});
T("除權日整天沒價、隔天分割才到：現價一起換", G => {
  const run = late => {
    const s = start(G), e = ev("split", D1, 2); op(G, s, "short", 100);
    if (!late) G.casStockSetDiv(s.h, e);
    G.casLevSweep(s.w, s.h, D2, at(D2, 7), shut(1000));
    if (late) { G.casStockSetDiv(s.h, e); G.casLevSweep(s.w, s.h, D2, at(D2, 8), shut(1000)); }
    const p = Object.assign({}, s.w.lev.pos[0]);
    G.casLevSweep(s.w, s.h, D3, at(D3, 7), shut(1000));
    return [p.entry, p.px, p.qty, money(s.w)];
  };
  assert.deepStrictEqual(run(true), run(false));
});
for (const [side, px] of [["long", 1000], ["short", 980]]) T(`同一天後面平掉的館內股也吃淨賺上限（${side}）`, G => same(G, ev("div", D1, 20), s => {
  cl(G, s, op(G, s, side, 500000), px);
  const q = G.casLevOpen(s.w, s.h, { id: "food", side: "long", lev: 2, qty: 100000 }, D1, later(D1), src(1000)); assert.ok(q.ok, q.reason);
  cl(G, s, q.pos.no, 1150);
}));
T("滿了的時候，美金單照籌碼算大小，不會先被台股小單擠掉", G => {
  const s = start(G), usd = { no: 1, id: "greeneye", mk: "us", cur: "USD", fx: 32, h: true, qty: 10000, entry: 100, day: D0, end: D1 };
  const tw = i => ({ no: i + 2, id: ID, mk: "tw", h: true, qty: 1100, entry: 1000, day: D0, end: D1 });
  G.casLevFix(s.w, D0); s.w.lev.xl = [usd].concat(Array.from({ length: 199 }, (_, i) => tw(i)));
  const sub = { lev: { xl: [tw(500)] } }; G.casLevKeptMove(sub, s.w, "c");
  assert.strictEqual(s.w.lev.xl.length, 200); assert.ok(s.w.lev.xl.some(r => r.cur === "USD"), "美金單（3,200 萬籌碼）不該被 110 萬的台股單擠掉");
});
const SP = ev("split", D1, 1.25).ev[0], DV = ev("div", D2, 29).ev[0];
T("兩個消息倒著到（分割、之後的股利）：跟照順序一樣", G => {
  for (const closeIt of [true, false]) for (const side of ["long", "short"]) {
    const run = order => {
      const s = start(G), all = []; const put = e => { all.push(e); G.casStockSetDiv(s.h, { ev: all.slice() }); };
      if (!order) { put(SP); put(DV); }
      const no = op(G, s, side, 500000);
      G.casLevSweep(s.w, s.h, D1, at(D1, 10), src(800)); G.casLevSweep(s.w, s.h, D2, at(D2, 10), src(775));
      if (closeIt) cl(G, s, no, 775, D2);
      if (order) for (const e of order) { put(e); G.casLevSweep(s.w, s.h, D2, at(D2, 12), src(775)); }
      const p = s.w.lev.pos[0];
      return money(s.w) + (p ? G.casLevPnl(p, 775) : 0);
    };
    const want = run(null);
    for (const [name, order] of [["股利先到", [DV, SP]], ["分割先到", [SP, DV]]]) assert.ok(Math.abs(run(order) - want) <= 2, `${closeIt ? "已平" : "未平"} ${side} ${name} 差 ${run(order) - want}`);
  }
});
// 走完整的跟單：開始、跟著開、平掉、停止、結清
T("停止跟單、小錢包結清以後消息才到，跟準時一樣", G => {
  G.NUM.casino.copy.feePct = 0; // 停止跟單時抽成已經付了，晚到的重算不回頭改抽成（日誌的「還沒做」）
  G.NUM.casino.fxa.on = false;
  const run = late => {
    const s = start(G), e = ev("div", D1, 20);
    const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 1e8; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); return w; };
    const lead = mk(), fol = mk(), px = { [ID]: 1000 }, sr = { now: id => ({ px: px[id], idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null };
    s.h.stk.px[ID] = 1000;
    if (!late) G.casStockSetDiv(s.h, e);
    assert.ok(G.casCopyLeadPut(lead, 2000000, D0, s.h).ok); assert.ok(G.casCopyLeadSet(lead, true, s.h, D0).ok);
    assert.ok(G.casCopyFollow(fol, "L1", G.casCopySnap(lead, s.h, "帶單者", D0), { amt: 1000000 }, D0).ok);
    const o = G.casLevOpen(lead.cp.lead, s.h, { id: ID, side: "short", lev: 2, margin: 500000, hold: true }, D0, later(D0), sr); assert.ok(o.ok, o.reason);
    const F = fol.cp.f.L1; G.casCopySync(F, G.casCopySnap(lead, s.h, "帶單者", D0), s.h, D0, null, sr, fol); assert.strictEqual(F.lev.pos.length, 1);
    px[ID] = 980; s.h.stk.px[ID] = 980; s.h.stk.day = D1;
    assert.ok(G.casCopyStop(fol, "L1").ok);
    for (let i = 0; i < 3 && fol.cp.f.L1; i++) { G.casCopySync(fol.cp.f.L1, G.casCopySnap(lead, s.h, "帶單者", D1), s.h, D1, null, sr, fol); G.casCopySettle(fol, "L1", lead, s.h, D1, "跟單者"); }
    assert.ok(!fol.cp.f.L1, "小錢包要結清");
    if (late) G.casStockSetDiv(s.h, e);
    G.casLevSweep(fol, s.h, D1, at(D1, 15), sr);
    return money(fol);
  };
  assert.strictEqual(run(true), run(false));
});

// 混著來的亂數：台股留倉和當沖、館內股同一天平，上限很低，分割和股利分兩次、順序打亂地到
T("亂數 300 組（混市場、兩個事件）：晚到和準時最後一樣", G => {
  G.NUM.casino.stockLev.profitCap = 20000;
  const sp = ev("split", D1, 1.25).ev[0];
  for (let seed = 1; seed <= 300; seed++) {
    let x = seed * 2654435761 % 4294967296; const rnd = n => { x = (x * 1664525 + 1013904223) % 4294967296; return Math.floor(x / 4294967296 * n); };
    const events = [sp, ev("div", rnd(2) ? D2 : D1, 10 + rnd(30)).ev[0]];
    const plan = [], open = []; let n = 0;
    for (const day of [D0, D1, D2]) for (let i = 0; i < 3 + rnd(4); i++) {
      if (open.length && rnd(2)) { const k = open.splice(rnd(open.length), 1)[0]; plan.push({ close: k.k, day, px: k.inn ? 1000 + (rnd(9) - 4) * 30 : (day === D0 ? 1000 : 800) + (rnd(9) - 4) * 10 }); continue; }
      const inn = rnd(3) === 0, k = { k: n++, inn };
      plan.push({ open: k.k, day, inn, px: inn || day === D0 ? 1000 : 800, side: rnd(2) ? "long" : "short", qty: 100 + rnd(20) * 100, hold: !inn && rnd(3) > 0 });
      if (inn || !plan[plan.length - 1].hold) plan.push({ close: k.k, day, px: inn ? 1000 + (rnd(9) - 4) * 30 : (day === D0 ? 1000 : 800) + (rnd(9) - 4) * 10 }); else open.push(k);
    }
    const first = rnd(2), when = [rnd(plan.length + 1), rnd(plan.length + 1)].sort((a, b) => a - b), arr = [events[first], events[1 - first]];
    // 開平一筆時順便掃到的其他部位，要拿到那一檔自己的價
    const mk = (day, id, px) => ({ now: x => ({ px: x === id ? px : x === ID && day !== D0 ? 800 : 1000, idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null });
    const run = late => {
      const s = start(G), no = {}, have = [], put = e => { have.push(e); G.casStockSetDiv(s.h, { ev: have.slice() }); };
      if (!late) events.forEach(put);
      plan.forEach((p, i) => {
        if (late) when.forEach((w, j) => { if (w === i) put(arr[j]); });
        if (p.open != null) { const r = G.casLevOpen(s.w, s.h, { id: p.inn ? "food" : ID, side: p.side, lev: 2, qty: p.qty, hold: p.hold }, p.day, later(p.day), mk(p.day, p.inn ? "food" : ID, p.px)); assert.ok(r.ok, r.reason); no[p.open] = r.pos.no; }
        else { const q = s.w.lev.pos.find(v => v.no === no[p.close]), c = G.casLevClose(s.w, s.h, no[p.close], p.day, later(p.day), mk(p.day, q && q.id, p.px)); assert.ok(c.ok, c.reason); }
      });
      if (late) when.forEach((w, j) => { if (w === plan.length) put(arr[j]); });
      G.casLevSweep(s.w, s.h, D2, at(D2, 14), src(800));
      for (const q of s.w.lev.pos.slice()) cl(G, s, q.no, 800, D2);
      return money(s.w);
    };
    const a = run(false), b = run(true);
    assert.ok(Math.abs(a - b) <= 4, `種子 ${seed}：差 ${b - a}，事件 ${arr.map(e => e.kind + e.ex.slice(8))} 第 ${when} 步才到\n${JSON.stringify(plan)}`);
  }
});

// ---------- 外匯保證金、基金做高和放空、集團股、美股也吃同一個淨賺上限 ----------
const F0 = "2026-12-03", F1 = "2026-12-04"; // 週四、週五
T("同一天後面平掉的外匯保證金單：淨賺上限照順序重算", G => {
  G.NUM.casino.stockLev.profitCap = 20000;
  const at6 = m => Date.UTC(2026, 11, 4, -2, m), Q = { USDTWD: 33, USDJPY: 160, EURUSD: 1.08 };
  const run = late => {
    const s = start(G), e = ev("div", F1, 20), w = s.w;
    if (!late) G.casStockSetDiv(s.h, e);
    const no = op(G, s, "long", 100000, F0);
    let doc = null, last = -1;
    const tick = (to, q) => { for (let i = last + 1; i <= to; i++) { doc = G.fxDocTick(doc, G.fxFromQuotes(q), at6(i)); last = i; } G.casFxApply(s.h, doc); };
    cl(G, s, no, 1000, F1);
    tick(2, Q); assert.ok(G.casFxmXfer(w, s.h, { dir: "in", cur: "TWD", amt: 5000000 }, F1, at6(2)).ok);
    let r = G.casFxmOpen(w, s.h, { id: "fx_usdjpy", side: "long", lev: 10, margin: 1000000 }, F1, at6(2)); assert.ok(r.ok, r.reason);
    tick(3, Q); G.casFxmSweep(w, s.h, F1, at6(3));
    const up = Object.assign({}, Q, { USDJPY: 162 }); tick(8, up);
    r = G.casFxmClose(w, s.h, w.fxm.pos[0].no, F1, at6(8)); assert.ok(r.ok, r.reason); tick(9, up); G.casFxmSweep(w, s.h, F1, at6(9));
    assert.strictEqual(w.fxm.pos.length, 0);
    if (late) { G.casStockSetDiv(s.h, e); G.casLevSweep(w, s.h, F1, at(F1, 15), src(1000)); }
    return { net: G.lqNetOf(w.lev, F1).n, kept: (w.lev.xl || []).some(x => x.k === "o") };
  };
  const a = run(false), b = run(true);
  assert.ok(b.kept, "外匯那筆要記下來"); assert.ok(Math.abs(a.net - b.net) <= 2, "當天淨賺 晚到 " + b.net + " 準時 " + a.net);
});
for (const id of ["cafe", "greeneye"]) T("同一天混著平：" + id + " 也吃淨賺上限", G => {
  G.NUM.casino.stockLev.profitCap = 20000;
  G.NUM.casino.fxa.on = false;
  const other = id === "cafe" ? "food" : id;
  same(G, ev("div", D1, 20), s => {
    s.h.stk.px[other] = 1000;
    cl(G, s, op(G, s, "short", 100000), 980);
    const q = G.casLevOpen(s.w, s.h, { id: other, side: "long", lev: 2, qty: 1000 }, D1, later(D1), src(1000)); assert.ok(q.ok, q.reason);
    cl(G, s, q.pos.no, 1150);
  });
});
T("籌碼很少、過夜費強平，兩個事件分兩次到", G => {
  const all = [ev("split", D1, 1.25).ev[0], ev("div", D2, 29).ev[0]];
  for (const side of ["long", "short"]) for (const chips of [210000, 300000]) {
    const run = late => {
      const s = start(G, chips), have = [], put = e => { have.push(e); G.casStockSetDiv(s.h, { ev: have.slice() }); };
      if (!late) all.forEach(put);
      op(G, s, side, 400);
      G.casLevSweep(s.w, s.h, D1, at(D1, 10), src(800)); G.casLevSweep(s.w, s.h, D2, at(D2, 10), src(775));
      for (const q of s.w.lev.pos.slice()) cl(G, s, q.no, 775, D2);
      if (late) for (const e of [all[1], all[0]]) { put(e); G.casLevSweep(s.w, s.h, D2, at(D2, 14), src(775)); }
      return money(s.w);
    };
    assert.ok(Math.abs(run(true) - run(false)) <= 4, side + " " + chips + " 差 " + (run(true) - run(false)));
  }
});

// ---------- 第三輪審查（12-23） ----------
T("紀錄滿 200 筆：後面同一天的其他單照樣記得住", G => {
  const other = G.OUT_STOCKS.find(x => x.id !== ID && G.casLevMarket(x.id) === "tw").id;
  for (const side of ["long", "short"]) same(G, ev("div", D1, 20), s => {
    s.h.stk.px[other] = 1000;
    const tiny = [];
    for (let i = 0; i < 199; i++) { const r = G.casLevOpen(s.w, s.h, { id: other, side: "long", lev: 2, qty: 1, hold: true }, D0, later(D0), src(1000)); assert.ok(r.ok, r.reason); tiny.push(r.pos.no); }
    for (const no of tiny) cl(G, s, no, 1000, D0 === D1 ? D0 : D1);
    cl(G, s, op(G, s, side, 500000), 1000);
    const q = G.casLevOpen(s.w, s.h, { id: "food", side: "long", lev: 2, qty: 100000 }, D1, later(D1), src(1000)); assert.ok(q.ok, q.reason);
    cl(G, s, q.pos.no, 1150);
  });
});
T("美金單重算淨賺上限：走美金，不動籌碼、不記借款", G => {
  G.NUM.casino.fxa.on = true;
  const US = "greeneye", US2 = "redclaw", e = { ev: [{ id: US, kind: "div", ex: D1, amt: 10, r: 0 }] };
  const run = late => {
    const s = start(G, 0), w = s.w;
    let doc = null; for (let i = 0; i < 3; i++) doc = G.fxDocTick(doc, G.fxFromQuotes({ USDTWD: 32, USDJPY: 160, EURUSD: 1.08 }), Date.UTC(2026, 10, 15, 22, i)); G.casFxApply(s.h, doc);
    G.fxaGet(w, s.h, "USD", 300000000, "swapIn", G.fxaChips(300000000, 32));
    if (!late) G.casStockSetDiv(s.h, e);
    const o = G.casLevOpen(w, s.h, { id: US, side: "long", lev: 2, qty: 30000, hold: true, pay: "usd" }, D0, later(D0), src(100)); assert.ok(o.ok, o.reason);
    cl(G, s, o.pos.no, 100);
    const q = G.casLevOpen(w, s.h, { id: US2, side: "long", lev: 2, qty: 20000, pay: "usd" }, D1, later(D1), src(100)); assert.ok(q.ok, q.reason);
    cl(G, s, q.pos.no, 115);
    if (late) G.casStockSetDiv(s.h, e);
    G.casLevSweep(w, s.h, D1, at(D1, 15), src(100));
    return { chips: w.chips, usd: G.casFxaFix(w).bal.USD, debt: ((w.loan && w.loan.list) || []).length };
  };
  const a = run(false), b = run(true);
  assert.strictEqual(b.chips, a.chips); assert.strictEqual(b.debt, 0); assert.ok(Math.abs(b.usd - a.usd) <= 2, "美金 晚到 " + b.usd + " 準時 " + a.usd);
});
T("集團股被莊家砍過的單：晚到不會補超過莊家付得出的", G => {
  G.NUM.casino.stockLev.profitCap = 100000; G.NUM.casino.world.expand = 0; G.NUM.casino.world.growYoy = false; G.NUM.casino.houseLoan.fix.on = false;
  const at15 = k => Date.parse(D1 + "T05:00:00+08:00") + k * 900000 + 1000;
  const run = late => {
    const s = start(G), w = s.w, h = s.h, e = ev("div", D1, 1); h.budget = 0;
    if (!late) G.casStockSetDiv(h, e);
    const no = op(G, s, "short", 100);
    h.stk.day = D1; G.gsAdvance(h, D1, at15(28));
    assert.ok(G.casLevClose(w, h, no, D1, at15(28), src(1000)).ok);
    const q = G.casLevOpen(w, h, { id: "g-daily", side: "long", lev: 5, qty: 30000 }, D1, at15(28)); assert.ok(q.ok, q.reason);
    h.gs.u["g-daily"].P *= 1.1; h.gs.u["g-daily"].tp[28] = h.gs.u["g-daily"].P; h.bankroll = 1000;
    assert.ok(G.casLevClose(w, h, q.pos.no, D1, at15(29)).ok);
    if (late) G.casStockSetDiv(h, e);
    G.casLevSweep(w, h, D1, at15(30), src(1000));
    return { bankroll: h.bankroll, chips: w.chips };
  };
  const a = run(false), b = run(true);
  assert.ok(b.bankroll >= 0, "莊家不能變負的：" + b.bankroll); assert.ok(b.chips <= a.chips + 2, "晚到 " + b.chips + " 準時 " + a.chips);
});
T("消息沒到就平掉記了跳空借款：補付時先抵掉本金和那部分手續費", G => {
  const e = ev("split", D1, 2);
  for (const chips of [1e8, 2100000]) /* 籌碼剛好夠開：虧超過保證金就要借 */ for (const auto of [false, true]) for (const partly of [false, true]) {
    const run = late => {
      const s = start(G, chips), w = s.w;
      let gift = 0;
      const src2 = { now: () => ({ px: 500, idx: 0, open: true, lag: null, stale: false }), path: (i, d, f) => (auto && d === D1 && f < 0 ? [500] : []), close: () => null };
      const o = G.casLevOpen(w, s.h, { id: ID, side: "long", lev: 5, qty: 10000, hold: true }, D0, later(D0), src(1000)); assert.ok(o.ok, o.reason); const no = o.pos.no;
      if (!late) G.casStockSetDiv(s.h, e);
      if (auto) G.casLevSweep(w, s.h, D1, at(D1, 9), src2);
      if (w.lev.pos.length) assert.ok(G.casLevClose(w, s.h, no, D1, later(D1), src2).ok);
      const loan = () => (w.loan && w.loan.list) || [];
      if (late && partly && loan().length) { w.chips += 100000; const rp = G.casRepayPart(w, loan()[0].id, 100000, D1, false, later(D1) + 36000000, s.h, { free: true }); assert.ok(rp.ok, rp.reason); gift = 100000; }
      if (late) { G.casStockSetDiv(s.h, e); G.casLevSweep(w, s.h, D1, at(D1, 21), src2); }
      return { net: w.chips - loan().reduce((a, x) => a + x.owe, 0) - gift };
    };
    const a = run(false), b = run(true);
    if (!partly) assert.ok(Math.abs(a.net - b.net) <= 2, `籌碼 ${chips} ${auto ? "自動平" : "自己平"}：晚到 ${b.net} 準時 ${a.net}`);
    else assert.ok(b.net <= a.net + 2 && b.net >= a.net - 100000 - 2, `還掉的那部分（利息先扣）不追；還過一部分：晚到 ${b.net} 準時 ${a.net}`);
  }
});

// ---------- 第四輪審查（12-23） ----------
T("跳空借款轉成分期後被補付抵掉：下次讀錢包不能長回來", G => {
  const s = start(G, 1e8), w = s.w;
  let P = 1000; const sr = { now: () => ({ px: P, idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null };
  const o = G.casLevOpen(w, s.h, { id: ID, side: "long", lev: 5, qty: 10000, hold: true }, D0, later(D0), sr); assert.ok(o.ok, o.reason);
  P = 700; assert.ok(G.casLevClose(w, s.h, o.pos.no, D1, later(D1), sr).ok);
  const x = w.loan.list[0]; assert.ok(x, "要有跳空借款");
  const sp = G.casLoanSplit(w, x.id, 4, 7, D2, s.h); assert.ok(sp.ok, sp.reason);
  const before = { amt: x.amt, owe: x.owe }, chips = w.chips;
  arrive(G, s, ev("div", D1, 20), D2, 700);
  const sum = () => (w.loan.list[0] ? { amt: w.loan.list[0].amt, owe: w.loan.list[0].owe } : { amt: 0, owe: 0 });
  const after = sum(); assert.ok(after.amt < before.amt, "抵掉一部分");
  assert.ok(Math.abs(after.owe - Math.round(before.owe * after.amt / before.amt)) <= 4, "分期手續費照剩下的本金：" + after.owe);
  G.casWalletFix(w, D2);
  assert.deepStrictEqual(JSON.stringify(sum()), JSON.stringify(after), "讀錢包以後一樣");
});
T("帶單帳戶的跳空借款已經搬到本人名下，補付還是抵得到；跟單小錢包也一樣", G => {
  G.NUM.casino.fxa.on = false;
  const mk = () => { const w = G.casWalletFix(G.casWalletNew(), D0); w.chips = 1e8; w.bond = Object.assign(w.bond || {}, { born: "2026-11-01" }); G.casLevFix(w, D0); w.lev.cr.pts = 100; return w; };
  const s = start(G), lead = mk(), fol = mk();
  let P = 1000; const sr = { now: () => ({ px: P, idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null };
  s.h.stk.px[ID] = 1000;
  assert.ok(G.casCopyLeadPut(lead, 4000000, D0, s.h).ok); G.casCopyLeadSet(lead, true, s.h, D0);
  const L = lead.cp.lead;
  assert.ok(G.casCopyFollow(fol, "L1", G.casCopySnap(lead, s.h, "帶單者", D0), { amt: 4000000, stop: 0 }, D0).ok);
  const o = G.casLevOpen(L, s.h, { id: ID, side: "long", lev: 5, qty: 10000, hold: true }, D0, later(D0), sr); assert.ok(o.ok, o.reason);
  const F = fol.cp.f.L1; G.casCopySync(F, G.casCopySnap(lead, s.h, "帶單者", D0), s.h, D0, null, sr, fol); assert.strictEqual(F.lev.pos.length, 1);
  P = 500; s.h.stk.px[ID] = 500;
  assert.ok(G.casLevClose(L, s.h, o.pos.no, D1, later(D1), sr).ok);
  G.casCopySync(F, G.casCopySnap(lead, s.h, "帶單者", D1), s.h, D1, null, sr, fol);
  G.casCopyTouch(lead, s.h, D1, later(D1)); G.casCopyTouch(fol, s.h, D1, later(D1));
  const owe = w => ((w.loan && w.loan.list) || []).reduce((a, x) => a + x.owe, 0);
  assert.ok(owe(lead) > 0 && owe(fol) > 0, "兩邊都記了跳空借款 " + owe(lead) + " " + owe(fol));
  G.casStockSetDiv(s.h, ev("split", D1, 2));
  for (let i = 0; i < 2; i++) { G.casCopyTouch(lead, s.h, D1, later(D1)); G.casCopyTouch(fol, s.h, D1, later(D1)); }
  assert.strictEqual(owe(lead), 0, "帶單者本人還欠 " + owe(lead)); assert.strictEqual(owe(fol), 0, "跟單者本人還欠 " + owe(fol));
});

// ---------- 第五輪審查（12-23） ----------
// 帶單帳戶開 n 張一樣的留倉單，除權日跌一半全部平掉；pay(lead) 在資料到之前做；回傳經理人的錢和欠的本金
function leadGap(G, late, n, pay, still) { // still：資料到的時候借款還在小錢包（中間沒人讀過錢包）
  G.NUM.casino.fxa.on = false; G.NUM.casino.stockLev.coolMin = 0; G.NUM.casino.stockLev.levByCredit = [[0, 5]];
  const s = start(G), lead = G.casWalletFix(G.casWalletNew(), D0);
  lead.chips = 1e8; lead.bond = Object.assign(lead.bond || {}, { born: "2026-11-01" }); G.casLevFix(lead, D0); lead.lev.cr.pts = 100;
  let P = 1000; const sr = { now: () => ({ px: P, idx: 0, open: true, lag: null, stale: false }), path: () => [], close: () => null };
  s.h.stk.px[ID] = 1000;
  assert.ok(G.casCopyLeadPut(lead, 4000000, D0, s.h).ok); G.casCopyLeadSet(lead, true, s.h, D0);
  const L = lead.cp.lead, nos = [];
  for (let i = 0; i < n; i++) { const o = G.casLevOpen(L, s.h, { id: ID, side: "long", lev: 5, qty: 10000 / n, hold: true }, D0, later(D0), sr); assert.ok(o.ok, o.reason); nos.push(o.pos.no); }
  if (!late) G.casStockSetDiv(s.h, ev("split", D1, 2));
  P = 500; s.h.stk.px[ID] = 500;
  for (const no of nos) if (L.lev.pos.some(p => p.no === no)) G.casLevClose(L, s.h, no, D1, later(D1), sr);
  if (!still) G.casCopyTouch(lead, s.h, D1, later(D1));
  const interest = pay ? pay(lead, s.h) : 0;
  if (late) G.casStockSetDiv(s.h, ev("split", D1, 2));
  if (still) G.casLevSweep(L, s.h, D1, later(D1));
  for (let i = 0; i < 2; i++) G.casCopyTouch(lead, s.h, D1, later(D1));
  const debt = ((lead.loan && lead.loan.list) || []).reduce((a, x) => a + x.amt, 0);
  return { fund: Math.floor(G.casCopyEquity(L, s.h)), own: lead.chips - debt, debt, interest };
}
const near = (a, b, msg) => assert.ok(Math.abs(a - b) <= 100, msg + " " + a + " / " + b);
T("一次超過 20 筆跳空借款，全部抵得到", G => {
  const a = leadGap(G, false, 25), b = leadGap(load(), true, 25);
  assert.strictEqual(b.debt, 0, "還欠本金 " + b.debt); near(b.fund, a.fund, "基金"); near(b.own, a.own, "經理人");
});
const repay = how => (lead, h) => {
  let interest = 0;
  for (const x of lead.loan.list.slice()) {
    const owe = x.owe, amt = x.amt;
    if (how === "all") { const r = G0.casRepay(lead, x.id, D1, false, later(D1) + 3600000, h); assert.ok(r.ok, r.reason); interest += owe - amt; }
    else { const r = G0.casRepayPart(lead, x.id, how, D1, false, later(D1) + 3600000, h); assert.ok(r.ok, r.reason); const y = lead.loan.list.find(z => z.id === x.id); interest += (owe - (y ? y.owe : 0)) - (amt - (y ? y.amt : 0)); }
  }
  return interest;
};
T("資料到的時候借款還在小錢包：抵掉就好，不能再退一次給經理人", G => {
  const a = leadGap(G, false, 1), b = leadGap(load(), true, 1, null, true);
  assert.strictEqual(b.debt, 0); near(b.fund, a.fund, "基金"); near(b.own, a.own, "經理人");
});
let G0 = null;
for (const [name, how] of [["全還", "all"], ["還一小部分", 500000], ["還一大部分", 2800000]]) T("經理人在資料到之前先" + name + "跳空借款：本金退得回來，不被持有人分走", G => {
  const a = leadGap(G, false, 1); G0 = load(); const b = leadGap(G0, true, 1, repay(how));
  assert.strictEqual(b.debt, 0, "還欠本金 " + b.debt); near(b.fund, a.fund, "基金"); near(b.own, a.own - b.interest, "經理人（少的只有已經付掉的利息）");
});

console.log(`stock_lev_late：${pass} 通過、${fail} 失敗`);
if (fail) process.exit(1);
