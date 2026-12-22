// 長線藍圖和「漏看玩家」節錄，從帳本 main.core.arc 產生（12-11；以前手改藍圖、手剪節錄，跟帳本會越差越遠）
//   npm run story:arc                         寫到 .claude/交接/長線開發藍圖.md（含謎底，不進 repo）
//   npm run story:arc -- --miss W51,W02,W08 --out <檔>   只留這幾週，給試讀者
"use strict";
const fs = require("fs"), path = require("path");
const { timeline } = require("./event_check.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const list = v => (Array.isArray(v) ? v : []);
const cell = v => String(v == null ? "" : v).replace(/\|/g, "／").replace(/\n/g, " ");
const table = (head, rows) => [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map(r => `| ${r.map(cell).join(" | ")} |`)].join("\n");
const objTable = rows => { const keys = Object.keys(list(rows)[0] || {}); return keys.length ? table(keys, list(rows).map(r => keys.map(k => r[k]))) : ""; };

function render(arc, deliverables, outside) {
  const part = (title, body) => (body ? [`## ${title}`, body] : []);
  return [`# 長線開發藍圖（從帳本產生，不要手改；改帳本 main.core.arc 再跑 npm run story:arc）`, arc["說明"] || "",
    ...part("故事", list(arc["故事"]).join("\n")), ...part("規矩", arc["規矩"]),
    ...part("分週", objTable(arc.weeks)), ...part("收尾建議（未定）", arc["收尾建議"]), ...part("館外", outside), ...part("跟書的對照", objTable(arc["書"])),
    ...part("每週要開發什麼", objTable(arc["開發"])), ...part("照研究過的做法檢查", objTable(arc["做法檢查"])),
    ...part("要交的檔", objTable(list(deliverables).map(d => ({ 交什麼: d.what, 誰: d.who, 哪天要用: d.from, 檔名: d.find }))))].filter(Boolean).join("\n\n") + "\n";
}
function miss(arc, weeks) {
  const rows = weeks.map(w => { const r = list(arc.weeks).find(x => x.week.startsWith(w)); if (!r) throw new Error(`藍圖裡沒有 ${w}`); return r; });
  return "你只看到下面這幾週。\n\n" + objTable(rows) + "\n";
}
module.exports = { render, miss };

if (require.main === module) {
  const a = process.argv.slice(2), arg = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null; };
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8")), arc = L.main && L.main.core && L.main.core.arc;
  if (!arc) { console.error("帳本沒有 main.core.arc"); process.exit(1); }
  const weeks = arg("--miss"), out = path.resolve(ROOT, arg("--out") || path.join(".claude", "交接", weeks ? "試讀_漏看.md" : "長線開發藍圖.md"));
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, weeks ? miss(arc, weeks.split(",")) : render(arc, L.main.deliverables && L.main.deliverables.list, timeline(L, true).join("\n")));
  console.log("寫好 " + out);
}
