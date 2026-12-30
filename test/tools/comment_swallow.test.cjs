// tools/check/comment_swallow.cjs 的測試：抓得到 12-04、12-05 那四次，舉例用的說明不擋，現在的 repo 是乾淨的
const assert = require("assert");
const { swallowed, scanRepo } = require("../../tools/check/comment_swallow.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.message); } };
T("抓得到真的吃掉程式的", () => {
  assert.ok(swallowed('    if (r.ok) { r.pos.no = q.no; } // 排隊的開倉成交了：寫一句（測試 12-04） else fqNote(F, casFill(T.openFail, { name: x }));'));
  assert.ok(swallowed('    hold: { on: true }, // 留倉（決定 0172）：台股留倉單平倉課稅 maxLagMin: 3, levByCredit: [[0, 2]], forcePct: 50, interestPct: 0.15,'));
  assert.ok(swallowed('  const taxRate = x ? 0.3 : y, // 留倉單照一般證交稅 0.3%（決定 0172） taxDue = taxRate > 0 ? Math.max(1, Math.ceil(n)) : 0, tax = Math.min(taxDue, e);'));
});
T("說明裡的資料形狀、短的例子不擋", () => {
  assert.strictEqual(swallowed("// 每筆的樣子：house.npcw.arc[id] = { st, prev, rec, since, end? }"), null);
  assert.strictEqual(swallowed('// 畫面送 bankDo("stock", { op: "buy"|"sell", id, n })'), null);
  assert.strictEqual(swallowed('const u = "https://example.com/a"; // 網址裡的 // 不算'), null);
  assert.strictEqual(swallowed("x = 1; // 純中文說明，後面沒有程式"), null);
});
T("現在的 repo 沒有被吃掉的程式", () => { const bad = scanRepo(); assert.deepStrictEqual(bad, []); });
{ // 被吃掉的程式裡面又有中文字（12-22：crate_check 的「走路每秒幾格」一直沒檢查）
  const { swallowed: sw } = require("../../tools/check/comment_swallow.cjs");
  assert.ok(sw('  let fps = 0; // 量三次取最好的，會忽高忽低 await B.send("x", { rate: 1 }); say("慢 4 倍時走路", fps);'));
  assert.ok(sw('  a(); // 說明到這裡 const b = f("中文"); go(b);'));
  assert.ok(sw('  const y = await bid(B); // 公開喊價：至少多一口 check("丙、乙出價", y.ok === true); if (!y.ok) return;'), "12-25：檢查自己被吃掉"); // 換行就好
  assert.ok(sw('  P.sanity = 31; // 存檔讀回來才會一樣 P.mood = 62;'), "12-25：很短的也要抓");
  assert.strictEqual(sw('  a(); // 存成這樣 house.led = { mint: {}, flow: {} }'), null, "說明裡舉例的，沒有停在分號");
  assert.strictEqual(sw("  a(); // 等 await 的那一步好了再往下，if 沒過就算了"), null);
}
console.log(`${pass} passed, ${fail} failed（行尾註解吃掉程式）`);
process.exit(fail ? 1 : 0);
