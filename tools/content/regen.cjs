// 重產自動產生、會進 git 的索引：docs/規則/檔案表.md、docs/決定/README.md（11-29）
// ship 在跑測試前、併 main 之後都會叫；合併撞到這兩份時，merge_main 也用它重產，不用人解。
// 用法：node tools/content/regen.cjs
const REGEN = ["docs/規則/檔案表.md", "docs/決定/README.md"];
// 素材索引（docs/素材/README.md）也重產，但不列進 REGEN：那份上半是人寫的，合併撞到時不能整份重產蓋掉（12-22）
function regen() { require("./file_index.cjs").write(); require("./decision_index.cjs").write(); require("../assets/gen_index.cjs").write(); require("./pack/cellar_pack.cjs").write(); return REGEN; }
module.exports = { REGEN, regen };
if (require.main === module) { regen(); console.log("重產了：" + REGEN.join("、")); }
