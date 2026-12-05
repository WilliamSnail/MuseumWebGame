// tools/dev/qa/qa_fxa.cjs 的純函式（外資帳戶搬家實測）：沒搬要老實說沒搬；照規劃搬好的要過；每一種搬壞要抓得到。node test/tools/qa_fxa.test.cjs
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const { snapshot, coverage, checkMigration, nextUsTime } = require("../../tools/dev/qa/qa_fxa.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const G = load(), copy = o => JSON.parse(JSON.stringify(o)), RATE = 32.5;

// 搬家前的假資料
function before() {
  const sub = () => ({ chips: 1000000, stk: { own: { greeneye: 30 }, cost: { greeneye: 300000 }, orders: [] }, lev: { pos: [] } });
  const wallets = {
    股: { chips: 5000000, stk: { own: { greeneye: 100 }, frac: { silverapple: 5555 }, cost: { greeneye: 1000000, silverapple: 5600 }, orders: [{ no: 1, kind: "buy", id: "flashcar", n: 3, hold: 27000 }, { no: 2, kind: "sell", id: "greeneye", n: 20, hold: 0 }, { no: 3, kind: "buy", id: "islandforge", n: 1, hold: 500 }] },
      lev: { pos: [{ no: 5, id: "squarewin", side: "long", hold: true, qty: 60, margin: 200000, entry: 9750, stop: 9100, take: null }, { no: 6, id: "redclaw", side: "short", qty: 30, margin: 150000, entry: 10000 }] } },
    帶: { chips: 100, stk: { own: {}, cost: {}, orders: [] }, lev: { pos: [] }, cp: { lead: sub(), f: {} } },
    跟: { chips: 100, stk: { own: {}, cost: {}, orders: [] }, lev: { pos: [] }, cp: { f: { u1: Object.assign(sub(), { nick: "帶" }) } } },
    欠: { chips: -50000, stk: { own: { greeneye: 10 }, cost: { greeneye: 100000 }, orders: [] }, lev: { pos: [] } },
  };
  const house = { stk: { fx: RATE, px: { greeneye: 10400, redclaw: 9300 } }, inv: { pool: { house: { own: { greeneye: 100 }, cost: { greeneye: 1000000 } } } } };
  return { wallets, house };
}
// 照規劃搬好的樣子
function migrated(src) {
  const { wallets, house } = copy(src);
  for (const w of Object.values(wallets)) {
    const one = (s, own) => {
      const keep = s.stk.orders.filter(o => !G.US_IDS.includes(o.id));
      s.chips += s.stk.orders.filter(o => G.US_IDS.includes(o.id)).reduce((a, o) => a + o.hold, 0); s.stk.orders = keep;
      if (own) for (const id of Object.keys(s.stk.cost)) if (G.US_IDS.includes(id)) s.stk.cost[id] = Math.floor(s.stk.cost[id] / RATE * 100);
      for (const p of s.lev.pos) if (G.US_IDS.includes(p.id)) { Object.assign(p, { legacy: true, cv: RATE }); for (const k of ["entry", "stop", "take"]) if (p[k]) p[k] = Math.round(p[k] / RATE * 100) / 100; }
    };
    one(w, true);
    if (w.cp && w.cp.lead) one(w.cp.lead, false);
    for (const s of Object.values((w.cp && w.cp.f) || {})) one(s, false);
    w.fxa = { mig: "2026-12-07", bal: { USD: 0, JPY: 0, EUR: 0 }, hold: { USD: 0, JPY: 0, EUR: 0 } };
  }
  for (const id of Object.keys(house.stk.px)) house.stk.px[id] = Math.round(house.stk.px[id] / RATE * 100) / 100;
  return { wallets, house };
}
const src = before(), base = snapshot(G, src.wallets, src.house);
const run = (m, extra = {}) => { const now = snapshot(G, m.wallets, m.house); return checkMigration(base, now, Object.assign({ gap: 0, house: m.house, blocked: { 欠: "欠錢的時候不能換外幣。" }, again: now }, extra)); };
const bad = rows => rows.filter(r => !r.ok).map(r => r.rule);

T("基準：匯率、零碎股單位、只收美股、各種情境", () => {
  assert.strictEqual(base.rate, RATE); assert.strictEqual(base.wallets.股.shares.silverapple, 5555); assert.strictEqual(base.wallets.股.orders.length, 2, "台股的單不算");
  assert.deepStrictEqual(coverage(base), []);
  assert.ok(coverage(snapshot(G, { 空: { chips: 0 } }, { stk: {} })).length >= 10, "空的要說哪些沒建到");
});
T("還沒搬：老實說還沒搬，不放行", () => {
  const rows = run(copy(src));
  assert.strictEqual(rows.length, 1); assert.ok(!rows[0].ok && rows[0].msg.includes("還沒搬"));
});
T("照規劃搬好：每一條都過", () => { const rows = run(migrated(src)); assert.deepStrictEqual(bad(rows), [], JSON.stringify(rows.filter(r => !r.ok))); assert.ok(rows.length > 20); });
T("每一種搬壞都抓得到", () => {
  const broke = (edit, rule, extra) => { const m = migrated(src); edit(m); assert.ok(bad(run(m, extra)).includes(rule), rule + " 沒抓到：" + bad(run(m, extra)).join("、")); };
  broke(m => { m.wallets.股.chips -= 1; }, "籌碼不動");
  broke(m => { m.wallets.股.stk.orders.push({ no: 9, kind: "sell", id: "greeneye", n: 1, hold: 0 }); }, "美股掛單全取消");
  broke(m => { m.wallets.股.stk.frac.silverapple = 5000; }, "股數不變");
  broke(m => { m.wallets.股.stk.cost.greeneye = 1000000; }, "成本換成美金");
  broke(m => { m.wallets.帶.cp.lead.stk.cost.greeneye = 9230; }, "帳戶成本留籌碼");
  broke(m => { m.wallets.股.lev.pos[0].margin = 6153; }, "舊槓桿保證金留籌碼");
  broke(m => { m.wallets.股.lev.pos[0].stop = 9100; }, "舊槓桿價換成美金");
  broke(m => { m.wallets.股.lev.pos.pop(); }, "舊槓桿還在");
  broke(m => { m.wallets.股.lev.pos[0].cur = "USD"; }, "舊槓桿標成舊單");
  broke(m => { m.wallets.股.fxa.hold.EUR = 3; }, "外幣帳對得上");
  broke(m => { delete m.wallets.欠.fxa; }, "有 w.fxa 和搬過的旗標");
  broke(m => { m.house.stk.px.greeneye = 10400; }, "美股價換成美金");
  broke(m => { m.house.inv.pool.house.cost.greeneye = 30769; }, "館方投資照舊籌碼記");
  broke(m => { m.wallets.股.fxa.bal.USD = 500; }, "外幣帳對得上");
  broke(() => {}, "籌碼總帳", { gap: 7 });
  broke(() => {}, "欠錢不能換外幣", { blocked: { 欠: null } });
  const m = migrated(src), twice = migrated(src); twice.wallets.股.stk.cost.greeneye = 1;
  assert.ok(bad(run(m, { again: snapshot(G, twice.wallets, twice.house) })).includes("不會搬第二次"));
});
T("nextUsTime：挑下一個平日 23:00（台北）", () => {
  assert.strictEqual(nextUsTime(Date.parse("2026-12-05T10:00:00+08:00")), "2026-12-07 23:00");
  assert.strictEqual(nextUsTime(Date.parse("2026-12-08T10:00:00+08:00")), "2026-12-08 23:00");
});
console.log(`${pass} passed, ${fail} failed（qa_fxa）`);
process.exit(fail ? 1 : 0);
