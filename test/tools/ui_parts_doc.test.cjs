// 介面共用零件的目錄（docs/規則/介面共用零件.md）：寫的名字要真的在那支檔裡、有 export。改名、搬家忘了改目錄就紅
const fs = require("fs"), path = require("path"), assert = require("assert");
const root = path.join(__dirname, "..", ".."), doc = fs.readFileSync(path.join(root, "docs/規則/介面共用零件.md"), "utf8");
const rows = [...doc.matchAll(/^\| `(\w+)` \| `(web\/src\/[\w/]+\.js)` \|/gm)].map(m => [m[1], m[2]]);
let pass = 0; const bad = [];
assert.ok(rows.length >= 30, `目錄只讀到 ${rows.length} 列，表格的寫法是不是改了`);
for (const [name, file] of rows) {
  const p = path.join(root, file);
  if (!fs.existsSync(p)) bad.push(`${name}：沒有這支檔 ${file}`);
  else if (!new RegExp(`export (async )?(const|function|let) (?:[^;\\n]*, )?${name}\\b`).test(fs.readFileSync(p, "utf8"))) bad.push(`${name}：${file} 裡沒有 export 這個名字`);
  else pass++;
}
if (bad.length) console.log("✗ docs/規則/介面共用零件.md 跟程式對不上：\n  " + bad.join("\n  "));
console.log(`${pass} passed, ${bad.length} failed（介面共用零件的目錄）`);
process.exit(bad.length ? 1 : 0);
