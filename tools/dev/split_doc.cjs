// 把一份太大的文件照段落拆成幾份，原檔留下當索引（11-29：經濟體系規劃 2,039 行、規劃 1,424 行，研究建議一頁一系統、每頁能獨立讀）
// 用法：node tools/dev/split_doc.cjs 設定.json
//   設定：{ "src": "docs/…/大檔.md", "dir": "docs/…/拆出來的資料夾", "keep": 前面留在索引的行數,
//           "parts": [ { "from": 開始行（從 1 算）, "name": "1-錢怎麼流", "title": "錢怎麼流" }, … ] }
//   每份到下一份的開始行前一行為止；最後一份到檔尾。原文照抄，不改字。
//   索引：原檔留前 keep 行，加上「拆成哪幾份」和「每個小節在哪一份」的表（舊的「第幾節」照這張找）。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
function split(cfg, text) {
  const lines = text.split("\n"), out = {}, NOTE = lines.slice(0, cfg.keep).find(l => l.includes("決定 0168"));
  const parts = cfg.parts.map((p, i) => ({ ...p, to: i + 1 < cfg.parts.length ? cfg.parts[i + 1].from - 1 : lines.length }));
  const srcName = path.posix.basename(cfg.src);
  for (const p of parts) {
    const head = [`# ${srcName.replace(/\.md$/, "")}：${p.title}`, "", `> 11-29 從 \`${cfg.src}\` 拆出來（原文照抄）。索引和其他部分在 \`${cfg.src}\`。`];
    if (NOTE) head.push(NOTE);
    out[`${cfg.dir}/${p.name}.md`] = head.concat("", lines.slice(p.from - 1, p.to)).join("\n").replace(/\n*$/, "\n");
  }
  const idx = lines.slice(0, cfg.keep).concat("", "## 拆成這幾份（11-29）", "", "原文照抄、沒改字；舊的「第幾節」照下面的表找。", "", "| 份 | 內容 | 原本的行 |", "|---|---|---|",
    ...parts.map(p => `| [\`${p.name}.md\`](${encodeURI(path.posix.relative(path.posix.dirname(cfg.src), `${cfg.dir}/${p.name}.md`))}) | ${p.title} | ${p.from}～${p.to} |`), "", "## 每個小節在哪一份", "", "| 小節 | 在哪一份 |", "|---|---|");
  for (const p of parts) lines.slice(p.from - 1, p.to).forEach(l => { if (/^#{2,3} /.test(l)) idx.push(`| ${l.replace(/^#+\s*/, "").split("|").join("／").slice(0, 70)} | \`${p.name}.md\` |`); });
  out[cfg.src] = idx.join("\n") + "\n";
  return out;
}
module.exports = { split };
if (require.main === module) {
  const cfg = JSON.parse(fs.readFileSync(process.argv[2], "utf8").replace(/^\uFEFF/, ""));
  const files = split(cfg, fs.readFileSync(path.join(ROOT, cfg.src), "utf8"));
  for (const [f, t] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(ROOT, f)), { recursive: true }); fs.writeFileSync(path.join(ROOT, f), t); console.log("寫了 " + f + "（" + t.split("\n").length + " 行）"); }
}
