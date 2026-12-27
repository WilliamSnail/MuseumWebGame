// 路線圖（docs/未來更新.md）併分支時兩邊的行自動都留；哪一邊刪掉的行（做完了）不帶回來（12-27：每支 PR 都改它，一直撞）。
// npm run merge:main 和 ship 撞到路線圖時用它（tools/release/merge_main.cjs）。直接打 git merge 不會用到。
// GitHub 網頁上 PR 還是會寫衝突：本機 npm run merge:main 一次、推上去就好了，不用手改。
//   node tools/release/merge_rows.cjs 共同的舊版 我的版本 對方版本      （結果寫回「我的版本」那個檔）
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("../dev/child.cjs");

const lines = s => String(s).split("\r\n").join("\n").split("\n");
const count = list => list.reduce((m, l) => m.set(l, (m.get(l) || 0) + 1), new Map());
const isRow = l => /^\s*(- |\|)/.test(l); // 只管清單行和表格行；標題、空行照一般併法

// 回傳併好的字
function mergeRows(base, ours, theirs) {
  const crlf = String(ours).includes("\r\n");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "rows-"));
  try {
    const [o, b, t] = [["ours", ours], ["base", base], ["theirs", theirs]].map(([n, s]) => { const p = path.join(dir, n); fs.writeFileSync(p, lines(s).join("\n")); return p; });
    const r = spawnSync("git", ["merge-file", "-p", "--union", o, b, t], { encoding: "utf8" });
    if (r.status !== 0) throw new Error("git merge-file 失敗：" + r.stderr);
    const B = count(lines(base)), O = count(lines(ours)), T = count(lines(theirs));
    // 每一行最後該有幾份：舊版的份數，扣掉任一邊刪掉的，再加兩邊各自新增的（兩邊加了一模一樣的行只算一次）
    const want = l => { const x = B.get(l) || 0, y = O.get(l) || 0, z = T.get(l) || 0; return Math.min(x, y, z) + Math.max(y - x, z - x, 0); };
    const seen = new Map();
    const out = lines(r.stdout).filter(l => {
      if (!isRow(l)) return true;
      const n = (seen.get(l) || 0) + 1; seen.set(l, n);
      return n <= want(l);
    }).join("\n");
    return crlf ? out.split("\n").join("\r\n") : out;
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

module.exports = { mergeRows };
if (require.main === module) {
  const [base, ours, theirs] = process.argv.slice(2);
  fs.writeFileSync(ours, mergeRows(fs.readFileSync(base, "utf8"), fs.readFileSync(ours, "utf8"), fs.readFileSync(theirs, "utf8")));
}
