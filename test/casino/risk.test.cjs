// 投資人風險屬性問卷（shared/casino/risk_text.js、risk.js）：node test/casino/risk.test.cjs（npm test 也會跑）
// 計分、分段、存檔、壞資料、文字界線（只是好玩：不擋申購、不改數值、不給獎勵）。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("沒過：" + name + "\n  " + (e && e.message)); } };

T("5 題、每題 3 個選項、分數是 0、1、2", G => {
  assert.strictEqual(G.RISK_QUIZ.length, 5);
  for (const q of G.RISK_QUIZ) { assert.strictEqual(q.opts.length, 3, q.id); assert.strictEqual(JSON.stringify(q.opts.map(o => o.s)), "[0,1,2]", q.id); }
});
T("全選第壹個 0 分、全選最後壹個 10 分、混著選加起來", G => {
  assert.strictEqual(G.casRiskScore([0, 0, 0, 0, 0]), 0);
  assert.strictEqual(G.casRiskScore([2, 2, 2, 2, 2]), 10);
  assert.strictEqual(G.casRiskScore([2, 1, 0, 1, 2]), 6);
});
T("答案不完整、超出範圍、不是整數：算不出分數", G => {
  for (const a of [null, undefined, "01201", [], [0, 0, 0, 0], [0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 3], [0, 0, 0, 0, -1], [0, 0, 0, 0, 1.5], [0, 0, 0, 0, "1"], [0, 0, 0, 0, null]]) assert.strictEqual(G.casRiskScore(a), null, JSON.stringify(a));
});
T("分段：0～3 保守、4～7 穩健、8～10 積極，邊界照 from", G => {
  const id = n => G.casRiskType(n).id;
  assert.deepStrictEqual([0, 3, 4, 7, 8, 10].map(id), ["safe", "safe", "steady", "steady", "bold", "bold"]);
  for (let i = 1; i < G.RISK_TYPES.length; i++) assert.ok(G.RISK_TYPES[i].from > G.RISK_TYPES[i - 1].from);
  assert.strictEqual(G.RISK_TYPES[0].from, 0);
});
T("每個總分 0～10 都對得到壹種結果", G => { for (let s = 0; s <= 10; s++) assert.ok(G.casRiskType(s) && G.casRiskType(s).name, String(s)); });
T("存檔：寫進 w.risk、重做會蓋掉、答案壞的不動錢包", G => {
  const w = { chips: 1234 };
  const bad = G.casRiskSet(w, [0, 0], 1000);
  assert.strictEqual(bad.ok, false); assert.strictEqual(w.risk, undefined);
  const r = G.casRiskSet(w, [2, 2, 2, 2, 2], 5000.9);
  assert.strictEqual(r.ok, true); assert.strictEqual(JSON.stringify(w.risk), JSON.stringify({ t: "bold", s: 10, at: 5000 }));
  assert.strictEqual(r.risk.name, "積極型");
  G.casRiskSet(w, [0, 0, 0, 0, 0], 6000);
  assert.strictEqual(w.risk.t, "safe"); assert.strictEqual(w.risk.at, 6000);
  assert.strictEqual(w.chips, 1234, "只是好玩：不碰籌碼");
  assert.deepStrictEqual(Object.keys(w).sort(), ["chips", "risk"]);
});
T("畫面看的：沒做過、壞資料是 null；做過有名字和標籤", G => {
  for (const w of [null, {}, { risk: null }, { risk: "x" }, { risk: { t: "nope", s: 3, at: 1 } }]) assert.strictEqual(G.casRiskView(w), null, JSON.stringify(w));
  const v = G.casRiskView({ risk: { t: "steady", s: 5, at: 99 } });
  assert.strictEqual(v.name, "穩健型"); assert.strictEqual(v.score, 5); assert.ok(v.tag && v.desc && v.planner);
  assert.strictEqual(G.casRiskView({ risk: { t: "safe", s: -4, at: "x" } }).score, 0);
});
T("館友證有這個欄位（casPassView 的 risk）", G => {
  const w = G.casWalletFix({}, "2026-12-07");
  assert.strictEqual(G.casPassView(w, null, "2026-12-07").risk, null);
  G.casRiskSet(w, [1, 1, 1, 1, 1], 1);
  assert.strictEqual(G.casPassView(w, null, "2026-12-07").risk.id, "steady");
});
T("文字：沒有「一」、沒有英文字母和 3 位數以上的數字、沒有主線用詞、不排名不保證", G => {
  const all = [];
  G.RISK_QUIZ.forEach(q => { all.push(q.q); q.opts.forEach(o => all.push(o.t)); });
  G.RISK_TYPES.forEach(t => all.push(t.name, t.tag, t.desc, t.planner));
  all.push(G.RISK_NOTE);
  for (const t of all) {
    assert.ok(!t.includes("一"), "用了「一」：" + t);
    assert.ok(!/[A-Za-z]/.test(t), "有英文字母：" + t);
    assert.ok(!/\d{3,}/.test(t), "有 3 位數以上的數字：" + t);
    for (const b of ["下去", "上來", "名牌", "位子", "編號"]) assert.ok(!t.includes(b), `用了「${b}」：${t}`);
    for (const b of ["最好", "最賺", "冠軍", "榜首", "穩賺", "保證", "必賺"]) assert.ok(!t.includes(b), `用了「${b}」：${t}`);
  }
  assert.ok(G.RISK_NOTE.includes("只是好玩") && G.RISK_NOTE.includes("不影響申購"));
});
T("阿利問卷的兩組台詞還在（quizAsk、quizDone）", G => { assert.ok(G.PLANNER_LINES.quizAsk.length >= 2 && G.PLANNER_LINES.quizDone.length >= 2); });

console.log(`${fail ? "✗" : "✓"} 投資人風險屬性問卷：${pass} 項通過、${fail} 項沒過`);
process.exit(fail ? 1 : 0);
