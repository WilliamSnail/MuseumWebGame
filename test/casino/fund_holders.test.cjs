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
  assert.strictEqual(r.lv.length, 1, "只看成交了的做高放空，排隊的不算"); assert.strictEqual(r.lv[0].side + r.lv[0].lev + r.lv[0].nick, "long2大"); assert.ok(r.lv[0].value >= 0);
  assert.strictEqual(r.rows.reduce((a, x) => a + x.value, 0) + r.other + r.own, r.total, "合計等於基金的值");
  assert.ok(r.total > 0 && Math.abs(r.rows[0].share - 0.3) < 1e-9);
  for (const x of r.rows) assert.deepStrictEqual(Object.keys(x).sort(), ["kind", "nick", "share", "since", "value"], "不帶 uid、錢包其他東西");
  const miss = casFundHolders(lead(), "boss", list.slice(0, 1), { stock: {} });
  assert.ok(miss.other > 0, "名單找不到的單位另外一行，不算成經理人的");
  assert.strictEqual(casFundHolders({}, "boss", list, {}).rows.length, 0, "沒開基金帳戶");
  const only = casFundHolders(lead(), "boss", [{ nick: "只做高", w: { cp: { u: {}, lv: lv.lv } } }], { stock: {} }); assert.strictEqual(only.rows.length, 0, "只做高放空的不在持有人裡"); assert.strictEqual(only.lv.length, 1);
  // 伺服器那支（functions/casino/copy.js）真的呼叫壹次：換上假的資料庫。帶別人的 uid 進去，拿到的還是自己的
  const src = fs.readFileSync(path.join(__dirname, "../../functions/casino/copy.js"), "utf8").replace(/^import .*$/gm, "").replace(/^export /gm, "");
  const links = { fan: { nick: "我的客人", fl: ["me"] }, spy: { nick: "別人的客人", fl: ["other"] } };
  const holderOf = boss => ({ cp: { u: { [boss]: { units: 1000, put: 1, hwm: 1, since: "2026-12-01", q: [] } } } });
  const wallets = { "casinoWallets/fan": holderOf("me"), "casinoWallets/spy": holderOf("other") };
  const db = { collection: () => ({ where: (k, op, v) => ({ get: async () => ({ docs: Object.entries(links).filter(([, x]) => x[k].includes(v)).map(([id, x]) => ({ id, data: () => x })) }) }) }), doc: p => ({ get: async () => (wallets[p] ? { exists: true, data: () => ({ data: JSON.stringify(wallets[p]) }) } : { exists: false }) }) };
  const env = { onCall: fn => fn, onSchedule: () => null, getFirestore: () => db, FieldValue: {}, OUT_STOCKS: [], NUM: { casino: { copy: { on: true } } }, CAS_COPY: {}, FUND_OPS: [], NPC_LIST: [], taipeiDay: () => "2026-12-25", now: () => 0, casWalletFix: w => w,
    needMember: async req => ({ uid: req.auth.uid, nick: "經理" }), casFundHolders: G.casFundHolders, fundView: () => ({}), casMfView: () => null, casCopyFix: G.casCopyFix, shape: (ctx, x) => x, casCopyTouch: () => {}, casStockViewAll: () => ({}), levStock: () => ({}), casFxView: () => null,
    playCore: async (me, a1, o, fn) => fn({ w: lead(), house: { stock: {} }, uid: me.uid }) };
  const casinoCopy = new Function(...Object.keys(env), src + "\nreturn casinoCopy;")(...Object.values(env));
  const got = await casinoCopy({ auth: { uid: "me" }, data: { op: "holders", uid: "other", lead: "other", me: "other" } });
  assert.deepStrictEqual(got.holders.rows.map(x => x.nick).join(), "我的客人", "帶別人的 uid 進去，拿到的還是自己的名單");
  // 人數只算手上有單位的；還沒有 held 的舊文件不算基金
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casLeadCounts([{ fl: ["m"], held: ["m"] }, { fl: ["m"], held: [] }, { fl: ["m"] }, { leads: { m: "" }, held: ["m"] }]))), { m: 2 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(G.casFundHeld({ cp: { u: { a: { units: 5, put: 1, hwm: 1, q: [] }, b: { units: 0, q: [{ no: 1, k: "sub", amt: 100, t: 1, wait: [] }] } } } }))), ["a"]);
  // 除過 fa 的做高放空：現在值跟持有人自己看到的同壹個算法
  const adj = lead(); G.casCopyFix(adj).lead.fa = 2;
  const bet = { cp: { lv: lv.lv } }, got2 = G.casFundHolders(adj, "boss", [{ nick: "大", w: bet }], { stock: {} }), P = G.casCopyFix(adj).lead;
  const pos = G.casFundLvFix(bet).boss.pos[0];
  assert.strictEqual(got2.lv[0].value, G.casFundLvValue(pos, G.casCopyLvPx(P, { stock: {} })));
  assert.notStrictEqual(got2.lv[0].value, G.casFundLvValue(pos, G.casCopyNav(P, { stock: {} })), "沒除 fa 就不壹樣");
  console.log("基金持有人名單的測試都過了");
})().catch(e => { console.error(e); process.exit(1); });
