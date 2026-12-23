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

console.log(`stock_lev_late：${pass} 通過、${fail} 失敗`);
if (fail) process.exit(1);
