// 重產自動產生、會進 git 的索引：docs/規則/檔案表.md、docs/決定/README.md（11-29）
// ship 在跑測試前、併 main 之後都會叫；合併撞到這兩份時，merge_main 也用它重產，不用人解。
// 用法：node tools/content/regen.cjs
const REGEN = ["docs/規則/檔案表.md", "docs/決定/README.md"];
function regen() { require("./file_index.cjs").write(); require("./decision_index.cjs").write(); return REGEN; }
module.exports = { REGEN, regen };
if (require.main === module) { regen(); console.log("重產了：" + REGEN.join("、")); }
