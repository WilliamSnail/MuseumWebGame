// 重產自動產生、會進 git 的索引：docs/規則/檔案表.md、docs/決定/README.md（11-29）、規劃索引的「狀態」欄（12-24）
// ship 在跑測試前、併 main 之後都會叫；合併撞到這兩份時，merge_main 也用它重產，不用人解。
// 用法：node tools/content/regen.cjs
const REGEN = ["docs/規則/檔案表.md", "docs/決定/README.md"];
// 素材索引（docs/素材/README.md）也重產，但不列進 REGEN：那份上半是人寫的，合併撞到時不能整份重產蓋掉（12-22）
function regen() { require("./file_index.cjs").write(); require("./decision_index.cjs").write(); require("../assets/gen_index.cjs").write(); require("./pack/cellar_pack.cjs").write(); require("./pack/npc_pack.cjs").write(); require("./plan_index.cjs").write(); return REGEN; }
const LISTS = [...REGEN, "docs/素材/README.md"];
// 在 GitHub 上跑 main 的測試（部署前）時，這三張表過期只提醒、不擋（12-24）：幾個 PR 接連合併，各自都對、合起來就過期，三個改好的都上不了線。
// 下一個 ship 併 main 以後會重產，不用另外補。編號重複、圖沒寫說明這種真的錯照樣擋。
const onMain = env => env.GITHUB_ACTIONS === "true" && env.GITHUB_REF === "refs/heads/main";
function blocking(errs, env = process.env, say = console.log) {
  const stale = onMain(env) ? errs.filter(x => LISTS.some(f => x.startsWith(f)) && x.includes("不是最新")) : [];
  stale.forEach(x => say("（只提醒，不擋部署）" + x));
  return errs.filter(x => !stale.includes(x));
}
module.exports = { REGEN, regen, blocking };
if (require.main === module) { regen(); console.log("重產了：" + REGEN.join("、")); }
