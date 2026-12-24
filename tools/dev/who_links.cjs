// 誰提到它（反向連結）：給一個檔、一個決定編號或一個名字，列出哪些文件、決定、日誌、程式提到（12-23，翊文：「索引需不需要用雙向連結之類的」）
//   反向連結不要手寫在文件裡：手寫的又多一份要跟著改，很快就過期。要的時候用這支現查，永遠是對的。
//   什麼時候用：改一份規則、換掉一個決定、搬一個函式以前，看誰會受影響。
// 用法：npm run links -- docs/規劃/玩法/星盤鎖和銅門規劃.md
//       npm run links -- 0067            決定編號
//       npm run links -- planPortrait    函式、class、設定的名字（整個字對到才算）
//       npm run links -- NUM.casino.fx.staleMin   設定的數值：全名、或最後兩段（fx.staleMin）都算。npm run tune 改完會自己印
const fs = require("fs"), path = require("path"), { execFileSync } = require("./child.cjs"), ROOT = path.join(__dirname, "..", "..");
const GROUPS = [["規則、操作（寫錯會害下一個人做錯）", /^(AGENTS|README)\.md$|^docs\/(規則|操作)\/|^docs\/[^/]+\.md$|^content\/.*README\.md$|^content\/schedule\/|^tools\/.*\.md$/], ["規劃", /^docs\/規劃\//], ["決定", /^docs\/決定\//], ["程式", /\.(js|cjs|mjs|css|yml|py|json)$/], ["維護日誌", /^docs\/維護日誌\//]];
function asker(q) {
  if (/^\d{4}$/.test(q)) { const re = new RegExp(`(?:決定|第)\\s*${q}|決定/${q}-|[（、/]${q}(?=[）、/])`); return l => re.test(l); }
  if (/^NUM\./.test(q)) { const p = q.split(".").slice(1), esc = s => s.split(".").join("\\."), re = new RegExp(`(^|[^\\w$.])(NUM\\.)?(${[p.join("."), p.slice(-2).join(".")].map(esc).join("|")})(?![\\w$])`); return p.length > 1 ? l => re.test(l) : l => l.includes(q); }
  if (/[/.]/.test(q)) { const b = path.posix.basename(q.replace(/\\/g, "/")), stem = b.replace(/\.(md)$/, ""); return l => l.includes(b) || (stem !== b && l.includes(stem)); }
  const re = new RegExp("(^|[^\\w$])" + q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^\\w$]|$)"); return l => re.test(l);
}
function who(q, docs) {
  const hit = asker(q), self = q.replace(/\\/g, "/"), out = GROUPS.map(([name]) => ({ name, rows: [] }));
  for (const [f, t] of Object.entries(docs)) { if (f === self || (/^\d{4}$/.test(q) && f.startsWith(`docs/決定/${q}-`))) continue; const g = GROUPS.findIndex(([, re]) => re.test(f)); if (g < 0) continue; t.split("\n").forEach((l, i) => { if (hit(l)) out[g].rows.push({ at: `${f}:${i + 1}`, text: l.trim().slice(0, 90) }); }); }
  return out.filter(g => g.rows.length);
}
function load() { return Object.fromEntries(execFileSync("git", ["ls-files", "-z"], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }).split("\0").filter(f => /\.(md|js|cjs|mjs|css|yml|py)$|^content\/.*\.json$/.test(f) && !/檔案表\.md|改名對照|決定\/README|^content\/(weeks|notices)\//.test(f) && fs.existsSync(path.join(ROOT, f))).map(f => [f, fs.readFileSync(path.join(ROOT, f), "utf8")])); }
module.exports = { who, load };
if (require.main === module) {
  const a = process.argv.slice(2), q = a.find(x => !x.startsWith("--")); if (!q) { console.error("用法：npm run links -- 檔案、決定編號或名字 [--all]"); process.exit(1); }
  const r = who(q, load()), max = a.includes("--all") ? 1e9 : 12; if (!r.length) console.log("沒有人提到它");
  for (const g of r) { const files = new Set(g.rows.map(x => x.at.split(":")[0])); console.log(`\n${g.name}：${files.size} 份、${g.rows.length} 處`); if (g.name === "維護日誌") { [...files].slice(-3).forEach(f => console.log("  " + f)); continue; } g.rows.slice(0, max).forEach(x => console.log(`  ${x.at}　${x.text}`)); if (g.rows.length > max) console.log(`  …還有 ${g.rows.length - max} 處（--all 全部列）`); }
}
