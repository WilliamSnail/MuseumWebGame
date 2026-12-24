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
  assert.ok(md.includes("（被第 0002 篇取代）")); assert.ok(md.includes("## 銀行、股票、經濟"));
});
T("後面那篇寫取代哪一篇，前面那篇的狀態要寫到它（12-24）", () => {
  const old = "- 狀態：有效", neu = "- 狀態：有效（取代決定 0101 的倍率）";
  assert.strictEqual(D.unmarked({ "0101": old, "0102": neu }).length, 1);
  assert.deepStrictEqual(D.unmarked({ "0101": "- 狀態：倍率被第 0102 篇取代；其他有效", "0102": neu }), []);
  assert.deepStrictEqual(D.unmarked({ "0101": "- 狀態：有效\n\n> 倍率現在看 0102", "0102": neu }), [], "開頭的提示框也算");
  assert.deepStrictEqual(D.replacesOf("0102", "第 1 條被第 0101 篇取代"), [], "被取代的方向相反"); assert.deepStrictEqual(D.replacesOf("0102", "不要整批取代文字（見 0101）"), []); assert.deepStrictEqual(D.replacesOf("0102", "這篇會被取代 0105"), []);
  const { partlyText } = require("../../tools/content/new_doc.cjs"), t = partlyText("# 0101\n\n- 狀態：有效\n", "0102", "倍率");
  assert.ok(t.includes("- 狀態：倍率被第 0102 篇取代；其他照舊（有效）")); assert.deepStrictEqual(D.unmarked({ "0101": t, "0102": neu }), [], "doc:new 的 partly 寫出來的，檢查要過");
});
T("現在的 repo：索引是最新的、編號沒有新的重號", () => { assert.deepStrictEqual(require("../../tools/content/regen.cjs").blocking(D.check()), []); });

console.log(`${pass} passed, ${fail} failed（決定索引）`);
process.exit(fail ? 1 : 0);
