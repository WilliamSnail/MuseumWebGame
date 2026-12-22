// 選過的事，後面讀得到（shared/story/choice.js、tools/content/day/choice_check.cjs，12-22）。例子都是假的內容
const assert = require("assert");
const G = require("../load_shared.cjs").load(), C = require("../../tools/content/day/choice_check.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.log("FAIL", n, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } }, J = x => JSON.parse(JSON.stringify(x));
const U = { text: "桌上有壹支筆。", byChoice: { from: "u-pen", yes: "桌上有壹支筆，是你放的。", no: "桌上有壹支筆，你沒有拿。" } }, S = { text: "門開著。", byChoice: { from: "s-door", 點頭: "門為你開著。", 搖頭: "門半開著。" } };
const files = (o = {}) => Object.assign({ "2027-W10/week.json": { start: "2027-03-08", title: "t" }, "2027-W10/d1.json": { date: "2027-03-08", understand: [{ id: "u-pen", text: "x", choice: { ask: "?", yes: { label: "拿" }, no: { label: "不拿" } } }, { id: "u-none", text: "y" }], scene: { id: "s-door", beats: [{ ask: [{ label: "點頭" }, { label: "搖頭" }], record: true }] } }, "2027-W10/d3.json": { date: "2027-03-10", recap: U, books: [{ id: "a", pages: ["第壹頁", S] }] } }, o);
const P = (o = {}) => Object.assign({ choices: {}, scenes: {} }, o), day3 = d => files({ "2027-W10/d3.json": Object.assign({ date: "2027-03-10" }, d) });

T("讀進來都是預設句；顯示時照自己選過的換；沒選過、改名、壞存檔都是預設句", () => {
  const f = files(), lib = G.storyLibrary(f), d = lib.weeks["2027-W10"].days[3], show = (p, s) => G.pickText(p, s, lib.choice);
  assert.strictEqual(d.recap, U.text); assert.deepStrictEqual(J(d.books[0].pages), ["第壹頁", S.text]); assert.ok(f["2027-W10/d3.json"].recap.byChoice, "原來的檔不能被改到");
  assert.strictEqual(show(P(), d.recap), U.text); assert.strictEqual(show(P({ choices: { "u-pen": { pick: "yes" } } }), d.recap), U.byChoice.yes); assert.strictEqual(show(P({ choices: { "u-pen": { pick: "no" } } }), d.recap), U.byChoice.no);
  assert.strictEqual(show(P({ scenes: { "s-door": { pick: "搖頭" } } }), S.text), S.byChoice.搖頭); assert.strictEqual(show(P({ scenes: { "s-door": { pick: "以前的按鈕" } } }), S.text), S.text); assert.strictEqual(show(P({ choices: { "u-old": { pick: "yes" } } }), U.text), U.text);
  for (const bad of [null, {}, { choices: [] }, { choices: { "u-pen": "yes" } }, { choices: { "u-pen": { pick: "from" } } }, { choices: { "u-pen": { pick: "constructor" } } }]) assert.strictEqual(show(bad, U.text), U.text);
  assert.strictEqual(show(P(), "沒有版本的句子"), "沒有版本的句子"); assert.strictEqual(show(P(), "constructor"), "constructor");
});
T("沒有這種寫法的內容不複製、不變", () => { const x = { a: ["b", { c: 1 }] }, b = {}; assert.strictEqual(G.choiceFlat(x, b), x); assert.deepStrictEqual(J(b), {}); assert.strictEqual(G.choiceVersions(x).length, 1); });
T("現在的內容：給伺服器、館史、快取的都是字串，沒有漏掉的物件", () => { const lib = G.storyLibrary(files()); assert.ok(!JSON.stringify(lib.weeks).includes("byChoice")); });
T("檢查：寫對的過；每個版本都攤得開", () => {
  assert.deepStrictEqual(C.choiceShape(files(), G), { has: true, errors: [] }); const r = C.choiceRuns(files(), G); assert.strictEqual(r.length, 3); assert.deepStrictEqual(r.map(x => x["2027-W10/d3.json"].recap), [U.text, U.byChoice.yes, U.byChoice.no]); assert.ok(!JSON.stringify(r).includes("byChoice"));
  assert.strictEqual(C.choiceShape({ "a/d1.json": { date: "2027-03-08", recap: "x" } }, G).has, false);
});
T("檢查擋得住：找不到、沒得選、幕沒有 record、不比這天早、少選項、多選項、太多處、公佈欄、句子重複", () => {
  const bad = (d, re, more) => { const e = C.choiceShape(Object.assign(day3(d), more || {}), G).errors.join("｜"); assert.match(e, re); }, by = o => ({ text: "句子。", byChoice: Object.assign({ from: "u-pen", yes: "a", no: "b" }, o) });
  bad({ recap: by({ from: "u-zz" }) }, /找不到/); bad({ recap: by({ from: "u-none" }) }, /沒有 choice/); bad({ recap: by({ no: "" }) }, /少了「no」/); bad({ recap: by({ maybe: "c" }) }, /「maybe」不是/); bad({ board: by() }, /公佈欄/);
  bad({ recap: by(), show: { text: [by(), { text: "另壹句。", byChoice: by().byChoice }] } }, /一天最多 2 處/); bad({ recap: by(), daily: [{ words: "句子。" }] }, /一模一樣的句子/); bad({ recap: by(), show: { text: by({ yes: "不同" }) } }, /換的字卻不同/); bad({ recap: { text: " ", byChoice: by().byChoice } }, /預設句/);
  bad({ recap: { text: "句。", byChoice: { from: "s-door", 點頭: "a", 搖頭: "b" } } }, /沒有寫 record/, { "2027-W10/d1.json": { date: "2027-03-08", scene: { id: "s-door", beats: [{ ask: [{ label: "點頭" }, { label: "搖頭" }] }] } } });
  assert.match(C.choiceShape({ "w/d1.json": Object.assign(J(files()["2027-W10/d1.json"]), { recap: U }) }, G).errors.join(), /要比這天/);
});
T("別人看得到的地方不會帶到我選了什麼：館友證、伺服器打包都不讀 choices、scenes", () => {
  const fs = require("fs"), path = require("path"), R = path.join(__dirname, "..", ".."), rd = f => fs.readFileSync(path.join(R, f), "utf8"); for (const f of fs.readdirSync(path.join(R, "shared/social")).filter(x => x.endsWith(".js"))) assert.ok(!/pickText|choicePicked|setChoiceBook/.test(rd("shared/social/" + f)), f);
  const walk = d => fs.readdirSync(path.join(R, d), { withFileTypes: true }).flatMap(e => (e.name === "node_modules" || d + "/" + e.name === "functions/shared" ? [] : e.isDirectory() ? walk(d + "/" + e.name) : e.name.endsWith(".js") ? [d + "/" + e.name] : [])); for (const f of walk("functions")) assert.ok(!/pickText|choicePicked/.test(rd(f)), f);
});
console.log(`選過的事後面讀得到：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
