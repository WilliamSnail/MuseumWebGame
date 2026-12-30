// 賽馬結算卡：同壹隻分好幾次押的合成壹行（node test/web/race_lines.test.cjs）
const assert = require("assert");

(async () => {
  const L = await import("../../web/src/rooms/casino/race_lines.js");
  const name = g => `${["紅", "黃", "綠", "黑", "虹彩"][g.p]}${g.k === "first" ? "第壹" : "前兩名"}`, num = String;
  const six = Array.from({ length: 6 }, (_, i) => ({ k: "first", p: 1, amt: 1000 * (i + 1), m: 2.7 }));

  const rows = (b, order, n = name) => L.resultRows(b, order).map(r => `${n(r.g)} ${r.hit ? "中了" : "沒中"}　押 ${num(r.g.amt)}${r.hit ? `，拿回 ${num(r.pay)}` : ""}`);
  const one = rows(six, [1, 0, 2, 3, 4]);
  assert.deepStrictEqual(one, ["黃第壹 中了　押 21000，拿回 56700"], "押 6 次只有壹行，金額是 6 筆加起來");
  assert.deepStrictEqual(rows(six, [0, 1, 2, 3, 4]), ["黃第壹 沒中　押 21000"]);

  const two = rows([...six, { k: "first", p: 2, amt: 500, m: 3 }], [2, 0, 1, 3, 4]);
  assert.deepStrictEqual(two, ["綠第壹 中了　押 500，拿回 1500", "黃第壹 沒中　押 21000"], "押兩隻各壹行，中的在前");

  const moved = six.map((b, i) => ({ ...b, m0: i ? 3.4 : 3.6 }));
  assert.deepStrictEqual(L.movedLines(moved, name), ["賠率變過：黃第壹 開跑時 ×2.7"]);
  assert.deepStrictEqual(L.movedLines(six.map(b => ({ ...b, m0: 3.4 })), name), ["賠率變過：黃第壹 ×3.4 → ×2.7"]);

  assert.deepStrictEqual(L.fold(["甲", "甲", "乙", "甲"]), ["甲 ×3", "乙"]);
  assert.strictEqual(L.capLines(["1", "2", "3", null, "4", "5"]).length, 5);
  assert.deepStrictEqual(L.capLines(["1", "2", "3", "4", "5", "6", "7"]), ["1", "2", "3", "4", "5"]);
  const bet = { k: "first", p: 1, amt: 5000 };
  assert.deepStrictEqual(L.stakeOf([bet], [bet, bet], 1), [{ k: "first", n: 3, amt: 15000, units: [5000, 5000, 5000] }], "按 3 次（兩次還沒回）也要算 3 次");
  assert.deepStrictEqual(L.stakeOf([bet, { ...bet, k: "two" }], [], 1).map(x => x.k), ["first", "two"], "兩種押法分開");
  // 猜兩隻的（決定 0277）：連贏不管順序、照順序要對；不同的第二隻分開兩行
  const pair = { k: "pair", p: 1, q: 2, amt: 100, m: 8 }, seq = { k: "order", p: 2, q: 1, amt: 100, m: 16 };
  const win = g => `${g.k}${g.p}${g.q}`;
  assert.deepStrictEqual(rows([pair, seq], [2, 1, 0, 3, 4], win), ["order21 中了　押 100，拿回 1600", "pair12 中了　押 100，拿回 800"]);
  assert.deepStrictEqual(rows([pair, seq], [1, 2, 0, 3, 4], win), ["pair12 中了　押 100，拿回 800", "order21 沒中　押 100"]);
  assert.strictEqual(L.groupBets([pair, { ...pair }, { ...pair, q: 3 }]).length, 2, "第二隻不壹樣不能合");
  console.log("race_lines ok");
})().catch(e => { console.error(e); process.exit(1); });
