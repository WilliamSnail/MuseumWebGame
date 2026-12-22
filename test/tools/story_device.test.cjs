// 一週最多一種手法（tools/content/story/device_check.cjs）：兩種會擋、一種不擋、舊的週不管、壞資料不丟錯
const assert = require("assert");
const { deviceErrors } = require("../../tools/content/story/device_check.cjs");
let pass = 0, fail = 0;
const T = (n, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("✗ " + n + "：" + e.message); } };

const ledger = (week, ...texts) => ({ extend: { weeks: { [week]: { script: Object.fromEntries(texts.map((text, i) => ["d" + (i + 1), { must: [{ where: "書", text }] }])) } } } });

T("一週兩種手法：擋，訊息寫哪兩種", () => {
  const e = deviceErrors(ledger("2027-W06", "樓下敲了八下。", "櫃子裡多了一隻。"));
  assert.strictEqual(e.length, 1);
  assert.ok(e[0].includes("八下九下") && e[0].includes("多出一個"), e[0]);
});
T("同一種用好幾次：不擋", () => assert.deepStrictEqual(deviceErrors(ledger("2027-W06", "敲了八下。", "又敲了九下。")), []));
T("四種寫法都認得", () => {
  for (const t of ["牌子是空的。", "一塊空白的名牌。", "紙上是你的筆跡。", "寫著你的名字。", "架上多出壹頂。"]) {
    assert.strictEqual(deviceErrors(ledger("2027-W07", t, "敲了八下。")).length, 1, t);
  }
});
T("長得像的字不算", () => assert.deepStrictEqual(deviceErrors(ledger("2027-W07", "八下午的事。", "你的字典多了很多灰。", "敲了九下。")), []));
T("稱呼不算，真的在敲還是算", () => {
  assert.deepStrictEqual(deviceErrors(ledger("2027-W07", "敲八下的那位下樓了。", "寫著你的名字。")), []);
  assert.strictEqual(deviceErrors(ledger("2027-W07", "敲八下的那位敲了八下。", "寫著你的名字。")).length, 1);
});
T("起擋的週以前不管", () => assert.deepStrictEqual(deviceErrors(ledger("2027-W05", "敲了八下。", "多了一隻。")), []));
T("沒有劇本、壞資料不丟錯", () => {
  assert.deepStrictEqual(deviceErrors({}), []);
  assert.deepStrictEqual(deviceErrors({ extend: { weeks: { "2027-W06": {} } } }), []);
});

console.log(`story_device.test：${pass} 過，${fail} 沒過`);
if (fail) process.exit(1);
