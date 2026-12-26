// 用到沒宣告的名字（tools/check/undef_names.cjs，12-24）：打錯字、搬程式漏帶的抓得到，正常的寫法不亂報。node test/tools/undef_names.test.cjs
const assert = require("assert"), { undef, scan } = require("../../tools/check/undef_names.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL " + n + "\n  " + e.message); } };
const names = (code, file) => undef(code, file).map(x => x.name);

T("別的函式裡才有的名字，在這裡用不到（npm run team 那次）", () => assert.deepStrictEqual(names('function a() { return sign.me(); }\nfunction b() { const sign = require("./sign.cjs"); return sign; }'), ["sign"]));
T("try 裡宣告的，catch 用不到（整點補登記那次）", () => assert.deepStrictEqual(undef('import { x } from "./x.js";\nfor (const r of x) {\n  try { const d = r.get(); d.go(); } catch (e) { console.warn(d.id, e); }\n}', "a.js"), [{ name: "d", line: 3 }]));
T("沒宣告就給值（分號打成逗號的反過來）也算", () => assert.deepStrictEqual(names('const a = 1; mail = "x"; console.log(a, mail);'), ["mail"]));
T("同一個名字只報一次", () => assert.deepStrictEqual(names("foo(); foo(); bar();"), ["foo", "bar"]));
T("正常的寫法不報：解構、參數、別名、Node 和網頁的名字", () => assert.deepStrictEqual(names('const { a: b, ...c } = require("x"); module.exports = (d, [e] = []) => [b, c, d, e, __dirname, process.env.X, document.body, fetch, typeof b];'), []));
T("mjs 的 import、最外層 await", () => assert.deepStrictEqual(names('import fs, { join as j } from "x";\nexport const k = await fs.read(j("a"));', "a.mjs"), []));
T("瀏覽器的名字只有 web/ 可以用；shared/ 連 document 都不行", () => {
  assert.deepStrictEqual(names("alert(1); __APP_VERSION__;", "web/src/a.js"), []);
  assert.deepStrictEqual(names("alert(1);", "tools/a.cjs"), ["alert"]);
  assert.deepStrictEqual(names("export const a = () => document.body;", "shared/a.js"), ["document"]);
});
T("整個專案現在一個都沒有，而且真的看到檔", () => { const r = scan(); assert.ok(r.files > 300, "只看到 " + r.files + " 支"); assert.deepStrictEqual(r.bad, []); });

console.log(`用到沒宣告的名字：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
