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

console.log(`stock_lev_late：${pass} 通過、${fail} 失敗`);
if (fail) process.exit(1);
