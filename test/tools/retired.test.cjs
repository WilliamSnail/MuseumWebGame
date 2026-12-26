// 退役的程式跟活的程式有沒有漏接（tools/check/retired.cjs）：node test/tools/retired.test.cjs（npm test 也會跑）
const assert = require("assert"), { check, WORDS } = require("../../tools/check/retired.cjs"); let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const R = "// " + "@retired 舊頁 到期 2027-01-31 換掉了", END = "// " + "@retired-end", OK = "// " + "@retired-ok ", go = (f, d = "2026-12-22", o = { words: [] }) => check(f, d, o);
T("功能只剩退役的在用：擋；活的也在用就沒事", () => { const f = { "a.js": "ADDONS.lost = x;", "b.js": `${R}\nif (ADDONS.lost) ADDONS.lost(1);\n${END}\n` }; assert.ok(/lost.*只剩退役/.test(go(f).bad.join())); assert.deepStrictEqual(go(Object.assign({ "c.js": "ADDONS.lost(2);" }, f)).bad, []); });
T("活的還在叫退役的：擋；新的也登記一個就沒事", () => { const f = { "old.js": `${R}\nADDONS.invite = () => {};`, "hall.js": "const go = () => ADDONS.invite();" }; assert.ok(/invite.*還在叫/.test(go(f).bad.join())); assert.deepStrictEqual(go(Object.assign({ "new.js": "ADDONS.invite = () => 1;" }, f)).bad, []); });
T("註解裡提到不算；比較（===）不算登記", () => { assert.deepStrictEqual(go({ "a.js": "ADDONS.x = 1; ADDONS.x();", "b.js": `${R}\n// ADDONS.y 說明\n${END}` }).bad, []); assert.ok(/還在叫/.test(go({ "a.js": "if (ADDONS.z === 1) f();", "b.js": `${R}\nADDONS.z = 1;` }).bad.join())); });
T("放過的要寫原因；用不到了要刪", () => { const f = { "a.js": `ADDONS.lock = x;\n${OK}lock 明天接`, "b.js": `${R}\nADDONS.lock();` }; assert.deepStrictEqual(go(f).bad, []); assert.ok(/不用放過/.test(go({ "a.js": OK + "lock 明天接" }).bad.join())); });
T("標記寫錯、沒收尾、多收尾：擋", () => { assert.ok(/寫法是/.test(go({ "a.js": "// " + "@retired 舊頁" }).bad.join())); assert.ok(/還沒寫/.test(go({ "a.js": `${R}\n${R}` }).bad.join())); assert.ok(/多了一個/.test(go({ "a.js": END }).bad.join())); });
T("到期只提醒", () => { const r = go({ "a.js": R }, "2027-02-01"); assert.strictEqual(r.bad.length, 0); assert.strictEqual(r.warn.length, 1); });
T("舊的說法：活的字串擋，註解和退役的不擋", () => { const w = { words: WORDS }; assert.strictEqual(go({ "a.js": "h(\"p\", null, \"帶 3 隻佩佩下去\")" }, "2026-12-22", w).bad.length, 1); assert.strictEqual(go({ "a.js": "// 帶 3 隻佩佩下去", "b.js": `${R}\n"心情相剋"` }, "2026-12-22", w).bad.length, 0); });
// 現在沒有要盯的開關（FLAGS 是空的），這裡用假的一個測擋法
const FLAGS = [{ name: "NUM.x", on: () => true, re: /藏在開關後面，玩家看不到/ }];
T("開關打開了，說明還寫玩家看不到：擋；歷史、待辦不查", () => { const t = "新的地下藏在開關後面，玩家看不到", o = d => ({ words: [], flags: FLAGS, docs: d }); assert.strictEqual(go({}, "2026-12-22", o({ "docs/規則/a.md": t })).bad.length, 1); assert.strictEqual(go({}, "2026-12-22", o({ "docs/維護日誌/a.md": t, "docs/未來更新.md": t })).bad.length, 0); });
T("靠人記的同步：要寫哪支測試會擋", () => { assert.ok(/靠人記/.test(go({ "a.js": "// 帳本改了這裡要跟著改\nconst x = 1;" }).bad.join())); assert.deepStrictEqual(go({ "a.js": "// 要跟著改：test/tools/links.test.cjs 會擋", "b.js": "// 數字會跟著改變" }).bad, []); });
T("文件裡的舊說法：照著做的文件擋；寫明不做、寫新決定、歷史文件不擋（12-23）", () => {
  const { checkWords, oldWords } = require("../../tools/check/retired.cjs"), w = [{ word: "橫拿|轉橫", decision: "0218", why: "不做了" }], n = d => checkWords(d, w).length;
  assert.strictEqual(n({ "docs/操作/a.md": "直拿和橫拿都要看" }), 1); assert.strictEqual(n({ "docs/操作/a.md": "手機橫拿不做了\n橫拿看決定 0218" }), 0); assert.strictEqual(n({ "docs/規劃/a.md": "橫拿", "docs/維護日誌/2026/a.md": "橫拿" }), 0);
  oldWords().forEach(x => { new RegExp(x.word); assert.ok(/^\d{4}$/.test(x.decision) && x.why, JSON.stringify(x)); });
});
T("改掉的旅客名字：內容和程式擋，歷史日誌、測試不擋（12-26）", () => {
  const { checkNames } = require("../../tools/check/retired.cjs"), n = f => checkNames(f).length;
  assert.strictEqual(n({ "content/npc/a.json": "\"傑哥\"", "shared/a.js": "// 阿傑" }), 2);
  assert.strictEqual(n({ "content/npc/a.json": "黑傑克、杰哥", "docs/維護日誌/a.md": "傑哥", "test/a.cjs": "阿傑" }), 0);
});
console.log(`退役的程式：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
