// 決定紀錄的索引（tools/content/decision_index.cjs）：node test/tools/decision_index.test.cjs（npm test 也會跑）
const assert = require("assert");
const D = require("../../tools/content/decision_index.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

T("重號要擋", () => {
  assert.deepStrictEqual(Object.keys(D.DUP_OK), [], "舊重號都改號了，白名單要是空的");
  assert.deepStrictEqual(D.dupes([{ num: "9998" }, { num: "9998" }, { num: "9999" }]), ["9998"]);
});
T("照標題分系統；被取代的在標題後面註明", () => {
  assert.strictEqual(D.groupOf({ title: "賭場的 21 點" }), "賭場");
  assert.strictEqual(D.groupOf({ title: "不做真錢、不課金" }), "基本規矩和名字");
  assert.strictEqual(D.groupOf({ title: "完全不相干的事" }), "其他");
  const md = D.render([{ num: "0001", file: "0001-a.md", title: "股票", status: "被第 0002 篇取代", date: "2026-11-01" }]);
  assert.ok(md.includes("（被第 0002 篇取代）")); assert.ok(md.includes("## 銀行、股票、經濟（1）"));
});
T("現在的 repo：索引是最新的、編號沒有新的重號", () => { assert.deepStrictEqual(require("../../tools/content/regen.cjs").blocking(D.check()), []); });

console.log(`${pass} passed, ${fail} failed（決定索引）`);
process.exit(fail ? 1 : 0);
