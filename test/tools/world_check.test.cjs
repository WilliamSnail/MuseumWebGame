// 世界擴展準則的檢查（tools/content/world/canon_check.cjs）：node test/tools/world_check.test.cjs（npm test 也會跑）
const assert = require("assert");
const W = require("../../tools/content/world/canon_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };

const src = 'lines: ["框是空的。\\n畫站在走廊中間。", "照片的框，是壹面[[鏡子|mirror]]。"]';
const read = f => (f === "a.js" ? src : null);
const doc = rows => `<!-- 事實清單：說明 -->\n\n| 編號 | 原句 | 檔案 | 看得到 | 規則 | 定於 |\n|---|---|---|---|---|---|\n${rows.join("\n")}\n\n<!-- /事實清單 -->`;
const row = (o = {}) => { const r = { id: "F01", quote: "框是空的。畫站在走廊中間。", file: "`a.js`", seen: "地下", rules: "1", since: "第 1 代", ...o }; return `| ${r.id} | ${r.quote} | ${r.file} | ${r.seen} | ${r.rules} | ${r.since} |`; };
const errs = (...rows) => W.checkFacts(doc(rows), read);
const has = (list, s) => assert.ok(list.some(x => x.includes(s)), `要報「${s}」，實際：${JSON.stringify(list)}`);

T("合格的壹列", () => assert.deepStrictEqual(errs(row()), []));
T("跨兩句、可以點的字照畫面上的樣子", () => assert.deepStrictEqual(errs(row({ quote: "畫站在走廊中間。／照片的框，是壹面鏡子。", rules: "4、6" })), []));
T("原句抄錯壹個字要報", () => has(errs(row({ quote: "框是空的。畫站在走廊裡面。" })), "找不到原句"));
T("檔案不存在要報", () => has(errs(row({ file: "`b.js`" })), "檔案不存在"));
T("編號跳號要報", () => has(errs(row(), row({ id: "F03" })), "應該是 F02"));
T("看得到、規則、定於要合格", () => {
  has(errs(row({ seen: "大家" })), "看得到");
  has(errs(row({ rules: "17" })), "規則要是");
  has(errs(row({ since: "" })), "定於");
});
T("退役的詞要報", () => has(errs(row({ quote: "差壹隻" })), "退役"));
T("沒有清單要報", () => has(W.checkFacts("# 沒有表", read), "找不到事實清單"));

const { scriptHash } = require("../../tools/content/story/read_check.cjs");
const SCORES = { 恐怖迷: 8, 推理迷: 8, 文學讀者: 8, 一般玩家: 8, 漏看玩家: 7 };
const reviewed = (s, o = {}) => ({ readers: SCORES, round: 3, ...s, readHash: scriptHash(s), ...o });
const wk = (o = {}) => ({ script: reviewed({ note: "新設定對到規則 4、6。" }), vol: 1, ladder: "被數", grow: "往外長", ...o });
const led = weeks => W.checkLedger({ extend: { weeks } });
T("寫齊的週不報", () => assert.deepStrictEqual(led({ "2026-W50": wk() }), []));
T("FROM 以前的週、還沒寫劇本的週不查", () => assert.deepStrictEqual(led({ "2026-W49": { script: { note: "" } }, "2026-W52": { kind: "x" } }), []));
T("沒寫規則、vol、ladder、grow 都要報", () => {
  const e = led({ "2026-W50": { script: { note: "沒寫" } } });
  ["規則", "vol", "ladder", "grow"].forEach(s => has(e, s));
});
T("不存在的規則號碼要報", () => has(led({ "2026-W50": wk({ script: { note: "規則 4、19" } }) }), "規則 19"));
T("同壹卷階梯跳兩階要報；單週變淺、換卷不算", () => {
  has(led({ "2026-W50": wk({ ladder: "被看" }), "2026-W51": wk({ ladder: "被借" }) }), "不跳");
  assert.deepStrictEqual(led({ "2026-W50": wk({ ladder: "被借" }), "2026-W51": wk({ ladder: "看見" }), "2026-W52": wk({ ladder: "被借" }) }), []);
  assert.deepStrictEqual(led({ "2026-W50": wk({ ladder: "看見" }), "2026-W51": wk({ ladder: "被借", vol: 2 }) }), []);
});
T("原味：W51 起每天看得到佩佩的東西，整週有壹句括號的你", () => {
  const d = t => ({ must: [{ where: "書", text: t }] }), s = (a, b) => reviewed({ note: "規則 4。", d1: d(a), d2: d(b) });
  assert.deepStrictEqual(led({ "2026-W52": wk({ script: s("運動服掛在門口。", "(你決定不去想)牠蹲著。") }) }), []);
  has(led({ "2026-W52": wk({ script: s("抽屜開了。", "(你笑了)帽子在動。") }) }), "d1 看不到佩佩");
  const add = s("抽屜開了。", "(你笑了)帽子在動。");
  add.d1.add = [{ where: "房間", text: "牠蹲著。" }]; // 補句也算
  assert.deepStrictEqual(led({ "2026-W52": wk({ script: add }) }), []);
  has(led({ "2026-W52": wk({ script: s("牠蹲著。", "帽子在動。") }) }), "括號");
  assert.deepStrictEqual(led({ "2026-W50": wk({ script: s("抽屜開了。", "門關了。") }) }), []);
});
T("試讀：W52 起劇本要五位讀者每位 7 分、滿三輪、定稿後沒再改", () => {
  const base = { note: "規則 4。", d1: { must: [{ where: "書", text: "牠蹲著。(你沒有看)" }] } };
  const w = script => ({ "2026-W52": wk({ script }) });
  assert.deepStrictEqual(led(w(reviewed(base))), []);
  has(led(w(base)), "五位讀者");
  has(led(w(reviewed(base, { readers: { ...SCORES, 漏看玩家: 6 } }))), "不到 7");
  has(led(w(reviewed(base, { round: 2 }))), "至少 3");
  has(led(w({ ...reviewed(base), d1: { must: [{ where: "書", text: "牠蹲著。(你偷看了)" }] } })), "改過了");
});
T("被請進去不是階梯", () => has(led({ "2026-W50": wk({ ladder: "被請進去" }) }), "ladder"));
T("變淺以後還是照走到過最深的那階算", () => assert.deepStrictEqual(led({ "2026-W49": wk({ ladder: "被借" }), "2026-W50": wk({ ladder: "看見" }), "2026-W51": wk({ ladder: "被借" }) }), []));
T("跨年的週照順序算", () => has(led({ "2027-W01": wk({ ladder: "被借" }), "2026-W53": wk({ ladder: "看見" }) }), "2027-W01"));
T("連續四週往下挖要報，三週不報", () => {
  const down = n => Object.fromEntries(Array.from({ length: n }, (_, i) => [`2026-W${50 + i}`, wk({ grow: "往下挖" })]));
  assert.deepStrictEqual(led(down(W.MAX_DOWN)), []);
  has(led(down(W.MAX_DOWN + 1)), "往下挖");
});
T("現在的 repo 過得了，事實清單約 30 條以上", () => {
  const r = W.checkAll();
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.facts >= 30, "只有 " + r.facts);
});

console.log(`${pass} passed, ${fail} failed（世界擴展準則）`);
process.exit(fail ? 1 : 0);
