// 基金經理人看持有人名單（shared/casino/fund_holders.js、functions 的 op "holders"）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
(async () => {
  const G = load(), { casFundHolders } = G;
  const lead = () => ({ cp: { lead: { on: true, chips: 1000000, units: 10000, ext: 4000, hold: {}, lev: { pos: [] }, ver: 0 } } });
  const holder = (units, extra) => ({ cp: Object.assign({ u: units ? { boss: { units, put: 1, hwm: 1, since: "2026-12-01", q: [] } } : { boss: { units: 0, q: [{ no: 1, k: "sub", amt: 500000, t: 1 }] } } }, extra) });
  const lv = { lv: { boss: { nick: "x", nav: 1, seq: 2, q: [{ no: 2, k: "open", side: "short", lev: 3, margin: 9999, t: 1 }], pos: [{ no: 1, side: "long", lev: 2, margin: 100, im: 100, units: 2, entry: 1 }] } } };
  const list = [{ nick: "小", w: holder(1000) }, { nick: "大", w: holder(3000, lv) }, { nick: "排隊中", w: holder(0) }];
  const r = JSON.parse(JSON.stringify(casFundHolders(lead(), "boss", list, { stock: {} }))); // vm 裡的陣列原型不同，轉一手再比
  assert.deepStrictEqual(r.rows.map(x => x.nick), ["大", "小"], "照值多少排；只有排隊單的不列");
  assert.deepStrictEqual(r.rows[0].lv, [{ side: "long", lev: 2 }], "只看成交了的做高放空");
  assert.strictEqual(r.rows.reduce((a, x) => a + x.value, 0) + r.other + r.own, r.total, "合計等於基金的值");
  assert.ok(r.total > 0 && Math.abs(r.rows[0].share - 0.3) < 1e-9);
  for (const x of r.rows) assert.deepStrictEqual(Object.keys(x).sort(), ["kind", "lv", "nick", "share", "since", "value"], "不帶 uid、錢包其他東西");
  const miss = casFundHolders(lead(), "boss", list.slice(0, 1), { stock: {} });
  assert.ok(miss.other > 0, "名單找不到的單位另外一行，不算成經理人的");
  assert.strictEqual(casFundHolders({}, "boss", list, {}).rows.length, 0, "沒開基金帳戶");
  // 伺服器只認登入的 uid
  const src = fs.readFileSync(path.join(__dirname, "../../functions/casino/copy.js"), "utf8"), line = src.split("\n").find(l => l.includes('op === "holders"'));
  assert.ok(line && line.includes("fundBuyers(me.uid)") && !/d\.uid|d\[/.test(line), "名單只能照登入者的 uid 給");
  console.log("基金持有人名單的測試都過了");
})().catch(e => { console.error(e); process.exit(1); });
