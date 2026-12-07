// 經理人的話（shared/casino/say.js、翊文 12-07）：node test/casino/say.test.cjs（npm test 也會跑）
// 字數上限、清掉換行和控制字元、改動紀錄不留舊字、不過濾、快照只帶公開的、館方清掉、文字界線。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(load()); pass++; } catch (e) { fail++; console.log("沒過：" + name + "\n  " + (e && e.message)); } };
const same = (a, b, m) => assert.strictEqual(JSON.stringify(a), JSON.stringify(b), m); // 載入器的物件跟測試不同世界，不能用 deepStrictEqual
const lead = () => ({ chips: 5, cp: { lead: { chips: 0, on: true }, f: {}, earn: 0 } });

T("上限讀 NUM（40 字），照字數不是位元組", G => {
  const max = G.NUM.casino.copy.sayMax;
  assert.strictEqual(max, 40); assert.strictEqual(G.casSayMax(), max);
  const w = lead();
  assert.strictEqual(G.casSaySet(w, "字".repeat(max), 1).ok, true);
  const r = G.casSaySet(w, "字".repeat(max + 1), 2);
  assert.strictEqual(r.ok, false); assert.ok(r.reason.includes(String(max)), r.reason);
  assert.strictEqual(w.cp.lead.say.text, "字".repeat(max), "超過的退回，不動原本的");
  assert.strictEqual(G.casSaySet(lead(), "😀".repeat(max), 1).ok, true, "表情符號 1 個字（不是 2 個位元）");
});
T("換掉 NUM 的上限，伺服器跟著變", G => {
  const keep = G.NUM.casino.copy.sayMax;
  try { G.NUM.casino.copy.sayMax = 5; assert.strictEqual(G.casSaySet(lead(), "六個字六個字", 1).ok, false); assert.strictEqual(G.casSaySet(lead(), "五個字喔喔", 1).ok, true); }
  finally { G.NUM.casino.copy.sayMax = keep; }
});
T("換行、控制字元、零寬字、方向字元都換成空白；連續空白縮成壹個", G => {
  const w = lead();
  assert.strictEqual(G.casSaySet(w, "  第壹行\n第二行\r\n\t第三‮行​尾  ", 1).ok, true);
  assert.strictEqual(w.cp.lead.say.text, "第壹行 第二行 第三 行 尾");
  assert.ok(!/[\n\r\t‮​]/.test(w.cp.lead.say.text));
});
T("不過濾：髒話、網址、別人的名字、「快買」照樣收（顯示時當純文字）", G => {
  const w = lead();
  for (const s of ["幹，快買！", "https://example.com/x", "<b>阿福</b> 的基金不要買", "<script>alert(1)</script>"]) {
    assert.strictEqual(G.casSaySet(w, s, 1).ok, true, s);
    assert.strictEqual(w.cp.lead.say.text, s);
  }
});
T("改動紀錄：只記時間和字數，不留舊的字；最多 10 筆；n 是改過幾次", G => {
  const w = lead();
  for (let i = 1; i <= 12; i++) G.casSaySet(w, "第" + "字".repeat(i) + "版", 1000 + i);
  const S = w.cp.lead.say;
  assert.strictEqual(S.n, 12); assert.strictEqual(S.log.length, 10); assert.strictEqual(S.at, 1012);
  same(Object.keys(S.log[0]).sort(), ["at", "len"]);
  assert.strictEqual(S.log[9].len, 1 + 12 + 1);
  assert.ok(!JSON.stringify(S.log).includes("字字"), "紀錄裡沒有舊的字");
});
T("跟現在壹樣不算改；清空算壹次（拿掉）", G => {
  const w = lead();
  assert.strictEqual(G.casSaySet(w, "你好", 1).ok, true);
  assert.strictEqual(G.casSaySet(w, " 你好 ", 2).ok, false, "去掉頭尾空白後壹樣");
  assert.strictEqual(w.cp.lead.say.n, 1);
  const off = G.casSaySet(w, "", 3);
  assert.strictEqual(off.ok, true); assert.strictEqual(w.cp.lead.say.text, ""); assert.strictEqual(w.cp.lead.say.n, 2);
  assert.strictEqual(G.casSayPub(w.cp.lead), null, "沒寫就不公開");
});
T("沒有基金帳戶不能寫、不動錢包；壞的 say 欄位會被修好", G => {
  const w = { chips: 9, cp: { lead: null, f: {}, earn: 0 } };
  const r = G.casSaySet(w, "你好", 1);
  assert.strictEqual(r.ok, false); assert.strictEqual(w.chips, 9); assert.strictEqual(w.cp.lead, null);
  assert.strictEqual(G.casSaySet({ chips: 1 }, "你好", 1).ok, false);
  const bad = lead(); bad.cp.lead.say = { text: 123, at: "x", n: -5, log: "abc" };
  assert.strictEqual(G.casSaySet(bad, "好", 7).ok, true);
  same(bad.cp.lead.say, { text: "好", at: 7, n: 1, log: [{ at: 7, len: 1 }] });
  const long = lead(); long.cp.lead.say = { text: "長".repeat(99), at: 1, n: 1, log: [] };
  assert.strictEqual(G.casSayPub(long.cp.lead).text.length, 40, "讀到太長的也截回上限");
});
T("公開的快照只帶 { text, at, n }；自己的畫面多帶紀錄和上限；casCopySnap 有 say", G => {
  const w = lead(); G.casSaySet(w, "這週加碼美股", 5000);
  same(G.casSayPub(w.cp.lead), { text: "這週加碼美股", at: 5000, n: 1 });
  const v = G.casSayView(w.cp.lead);
  assert.strictEqual(v.max, 40); same(v.log, [{ at: 5000, len: 6 }]);
  assert.strictEqual(G.casSayView(null), null);
  const D = "2026-12-07", house = G.casHouseFix(G.casHouseNew(), D).house; G.casStockHouseFix(house);
  const real = G.casWalletFix(G.casWalletNew(), D); real.chips = 100000000; real.bond = Object.assign(real.bond || {}, { born: "2026-11-01" });
  assert.ok(G.casCopyLeadPut(real, G.NUM.casino.copy.leadMin, D, house).ok);
  assert.strictEqual(G.casCopySnap(real, house, "測試", D).say, null, "沒寫就是 null");
  assert.ok(G.casSaySet(real, "這週加碼美股", 5000).ok);
  const snap = G.casCopySnap(real, house, "測試", D);
  same(snap.say, { text: "這週加碼美股", at: 5000, n: 1 });
  assert.ok(!JSON.stringify(snap).includes('"log"'), "快照不帶改動紀錄");
});
T("館方清掉：清空、留壹筆 x 紀錄、沒寫就不動；經理人之後可以再寫", G => {
  const w = lead(); G.casSaySet(w, "不妥的話", 10);
  const r = G.casSayClear(w, 20);
  assert.strictEqual(r.ok, true); assert.strictEqual(w.cp.lead.say.text, "");
  same(w.cp.lead.say.log[1], { at: 20, len: 0, x: 1 });
  assert.strictEqual(G.casSayClear(w, 30).ok, false);
  assert.strictEqual(G.casSaySet(w, "改好了", 40).ok, true);
  assert.strictEqual(G.casSayClear({ cp: { lead: null } }, 1).ok, false);
});
T("寫話不動錢：錢包的籌碼、帶單帳戶的錢都不變", G => {
  const w = lead(); w.chips = 777; w.cp.lead.chips = 555;
  G.casSaySet(w, "你好", 1); G.casSaySet(w, "", 2); G.casSayClear(w, 3);
  assert.strictEqual(w.chips, 777); assert.strictEqual(w.cp.lead.chips, 555);
});
T("文字：用「壹」不用「一」、沒有英文字母", G => {
  for (const k of Object.keys(G.CAS_SAY)) { const t = G.CAS_SAY[k]; assert.ok(!t.includes("一"), `${k}：${t}`); assert.ok(!/[A-Za-z]/.test(t.replace(/\{n\}/g, "")), `${k}：${t}`); }
  assert.ok(G.CAS_SAY.note.includes("不審核") && G.CAS_SAY.note.includes("不代表銀行"));
});

console.log(`${fail ? "✗" : "✓"} 經理人的話：${pass} 項通過、${fail} 項沒過`);
process.exit(fail ? 1 : 0);
