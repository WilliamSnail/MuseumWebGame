// 找素材（tools/assets/find_asset.cjs、素材關鍵字.json）：翊文 12-22「讓以後可以快速查找」
const assert = require("assert");
const { search, page } = require("../../tools/assets/find_asset.cjs"), { keywords, list, hidden } = require("../../tools/assets/gen_index.cjs");
let pass = 0, fail = 0;
const T = (n, f) => { try { f(); pass++; } catch (e) { fail++; console.error("✗ " + n + "：" + e.message); } };
const R = (rel, kw, use) => ({ rel: "web/public/" + rel, kw, what: "", use: use || "", cat: "其他", dim: "", used: "" });
T("git 不收的圖不列進索引（還沒公開的）", () => assert.deepStrictEqual([...hidden(["web/public/lobby/land.webp", "node_modules/x.webp"])], ["node_modules/x.webp"]));
T("{a,b} 展開成好幾張，說明那行不算", () => assert.deepStrictEqual(keywords({ 說明: "x", "a/b-{l,r}": "角", "a/c": "底" }), { "a/b-l": "角", "a/b-r": "角", "a/c": "底" }));
T("關鍵字對到的排在只有用途對到的前面；好幾個詞都要有", () => {
  const rows = [R("a.webp", "木框", "可以掛燈"), R("b.webp", "燈 亮著"), R("c.webp", "燈 熄滅")];
  assert.deepStrictEqual(search(rows, ["燈"]).map(r => r.rel.slice(11)), ["b.webp", "c.webp", "a.webp"]);
  assert.deepStrictEqual(search(rows, ["燈", "熄滅"]).map(r => r.rel.slice(11)), ["c.webp"]);
  assert.strictEqual(search(rows, []).length, 0);
});
T("現在的素材：每張都有關鍵字，常找的東西找得到", () => {
  const rows = list(); assert.deepStrictEqual(rows.filter(r => !r.kw).map(r => r.rel), []);
  ["傘", "椅子", "燈", "鞋子", "箭頭", "紙箱", "四角", "木框"].forEach(w => assert.ok(search(rows, [w]).length, w + " 找不到"));
});
T("圖庫頁：資料裡的 < 不會把 script 斷掉", () => assert.ok(!page([R("a.webp", "</script>")]).includes('"k":"</script>')));
console.log(`${pass} passed, ${fail} failed（找素材）`);
process.exit(fail ? 1 : 0);
