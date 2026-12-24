// 切到基金帳戶時，股票、外匯頁拿到的資料全是基金帳戶的，不能混進自己錢包的（web/src/rooms/bank/bank_lead.js 的 leadView）。node test/bank/lead_view.test.cjs（npm test 會壹起跑）
// 12-24 查到：自己開著外匯保證金帳戶的時候，基金帳戶的外匯頁會寫自己保證金帳戶可動的錢、列出自己的部位。
const assert = require("assert"), fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "..", "web", "src", "rooms", "bank", "bank_lead.js"), "utf8");
const a = src.indexOf("export function leadView"), body = src.slice(a, src.indexOf("\n}\n", a) + 2).replace("export ", "");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const make = (lead, leadStocks) => new Function("acct", "copyBox", body + "\nreturn leadView;")(() => lead, () => ({ r: { leadStocks } }));
const mine = { cash: 999, fx: { of: "我的" }, fxa: { cash: 999 }, fxm: { on: true, free: 888, positions: [{ no: 1 }] }, gs: {}, debt: {}, advisor: {}, stocks: { list: [] } };
const v = make({ chips: 5 }, { fx: { of: "基金" }, list: [{ id: "a", kind: "out" }, { id: "b", kind: "in" }] })(mine);
T("現金、外匯是基金帳戶的", () => { assert.equal(v.cash, 5); assert.equal(v.fx.of, "基金"); });
T("自己錢包的保證金帳戶、外資帳戶、集團股、欠款都拿掉", () => { for (const k of ["fxm", "fxa", "gs", "debt", "advisor"]) assert.equal(v[k], null, k); });
T("股票只留館外的", () => assert.deepEqual(v.stocks.list.map(x => x.id), ["a"]));
T("沒有基金帳戶、資料還沒到：回 null；原本那份沒被改到", () => { assert.equal(make(null, {})(mine), null); assert.equal(make({ chips: 1 }, null)(mine), null); assert.equal(mine.fxm.free, 888); });
console.log(`${pass} passed, ${fail} failed（切到基金帳戶的資料）`);
process.exit(fail ? 1 : 0);
