// 找現成的工具：寫新腳本、新檢查以前先找（12-23，翊文：「我為什麼沒有先用工具」「工具索引之類的」）
// 用法：npm run tool -- 排隊              搜做什麼用的（好幾個詞＝都要有：npm run tool -- 瀏覽器 大小）
//       npm run tool -- --all            全部列出來，照資料夾分
//       npm run tool -- --like 檔案      這支跟哪幾支最像（新工具上線前 log_proof.cjs 會自動比）
// 找的是：檔頭註解（前 20 行）、npm 指令的名字、tools/README.md 那一列、檔名。沒有另外一份清單要維護，所以檔頭要寫別人會拿來搜的字。
// 為什麼要有：工具有兩百多支，README 有一百多列，要先知道名字才翻得到。12-23 一天就重做了三支（排隊用電腦、比對式改檔、好幾種大小照圖）。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
// 大家會打的字 → 檔頭常用的字。找不到東西時，先看是不是該在這裡加一條
const SAME = { 截圖: ["照圖", "照一張", "照手機"], 照圖: ["截圖", "照一張"], 排隊: ["輪到", "waitturn", "讓出電腦"], 佔電腦: ["誰在用電腦"], 記憶體: ["誰在用電腦", "gb"], 改檔: ["改很多檔", "改很多處"], 搬檔: ["搬", "move_paths"], 改名: ["改名", "rename"], 尺寸: ["大小", "寬"], 大小: ["尺寸"], 按鈕: ["按鈕", "點不"], 正式站: ["正式", "firebase"], 錯誤: ["錯", "失敗"], 登入: ["假帳號", "登入"], 多人: ["多人", "一起", "party"], 模擬器: ["模擬器", "emulator"], 用字: ["用字", "壹", "字"], 難度: ["模擬", "平衡", "難度"], 公告: ["公告", "notice"], 日誌: ["日誌", "log"], 部署: ["上線", "部署"], 圖: ["素材", "圖"] };
const listFiles = () => { const { execFileSync } = require("./child.cjs"), ls = x => execFileSync("git", ["-c", "core.quotepath=off", "ls-files", ...x, "tools", "test/sim"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean); return [...new Set([...ls([]), ...ls(["-o", "--exclude-standard"])])].filter(f => /\.(c|m)?js$|\.py$/.test(f) && fs.existsSync(path.join(ROOT, f))); };
// 檔頭註解：開頭連續的註解行，去掉符號
function headLines(text) {
  const out = [];
  for (const raw of String(text).split("\n").slice(0, 40)) {
    const l = raw.trim(); if (!l || /^#!|^["']use strict/.test(l)) continue;
    if (!/^(\/\/|\/\*|\*|#|""")/.test(l) && !(out.open)) break;
    if (/^"""/.test(l)) out.open = !out.open || (l.length > 3 && l.endsWith('"""') ? false : !out.open);
    const s = l.replace(/^\/\*+|\*+\/$|^\*+|^\/\/+|^#+|"""/g, "").replace(/[=\-─]{3,}/g, "").trim(); if (s) out.push(s);
    if (out.length >= 20) break;
  }
  return out.slice();
}
// 每支工具一列：{ file, cmds, head[], row }
function rows({ files = listFiles(), read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), scripts = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts, readme = fs.readFileSync(path.join(ROOT, "tools", "README.md"), "utf8") } = {}) {
  const table = readme.split("\n").filter(l => l.startsWith("|"));
  return files.map(f => ({ file: f, base: path.basename(f), cmds: Object.keys(scripts).filter(k => scripts[k].includes(f)), head: headLines(read(f)), row: table.filter(l => l.includes(f) || new RegExp("(^|[^\\w])" + path.basename(f).split(".").join("\\.") + "\\b").test(l)).map(l => l.split("|").map(x => x.trim()).filter(Boolean).join(" ")).join(" ") }));
}
// 每個詞都要對到（同義的也算）；對到檔頭第一句、指令名、檔名的排前面
function search(list, words) {
  const ws = words.map(w => w.toLowerCase()).filter(Boolean); if (!ws.length) return [];
  const alts = w => [w, ...(SAME[w] || [])].map(x => x.toLowerCase());
  return list.map(r => {
    const top = [r.head[0] || "", r.cmds.join(" "), r.base].join(" ").toLowerCase(), all = [top, r.head.join(" "), r.row].join(" ").toLowerCase(); let s = 0;
    for (const w of ws) { const own = top.includes(w) ? 6 : all.includes(w) ? 3 : 0, near = own ? 0 : alts(w).some(x => top.includes(x)) ? 2 : alts(w).some(x => all.includes(x)) ? 1 : 0; if (!own && !near) return null; s += own + near; }
    const at = ws.map(w => (r.head[0] || "").toLowerCase().indexOf(w)).filter(i => i >= 0);
    return { r, s: s + (r.cmds.length ? 1 : 0) + (at.length ? 2 - Math.min(...at) / 60 : 0) - (/^test\/sim\//.test(r.file) ? 2 : 0) }; // 字出現在檔頭第一句越前面的越像；模擬腳本往後排
  }).filter(Boolean).sort((a, b) => b.s - a.s || (a.r.file < b.r.file ? -1 : 1)).map(x => x.r);
}
// 最像的幾支：拿檔頭前 6 行的「兩個字一組」去比，越少見的字組越算數（大家都有的「用法」「檔案」不算）
const pairs = t => { const s = new Set(); for (const m of String(t).matchAll(/[\u4e00-\u9fff]{2,}/g)) for (let i = 0; i + 2 <= m[0].length; i++) s.add(m[0].slice(i, i + 2)); for (const m of String(t).toLowerCase().matchAll(/[a-z]{4,}/g)) s.add(m[0]); return s; };
function like(list, head, not = "", n = 3) {
  const all = list.filter(r => r.file !== not && !/^test\/sim\//.test(r.file)).map(r => ({ r, p: pairs(r.head.slice(0, 6).join(" ") + " " + r.row) })), seen = new Map(), mine = pairs(head.slice(0, 6).join(" "));
  all.forEach(x => x.p.forEach(g => seen.set(g, (seen.get(g) || 0) + 1)));
  return all.map(x => ({ r: x.r, s: [...mine].reduce((t, g) => t + (x.p.has(g) ? Math.log(all.length / seen.get(g)) : 0), 0) / Math.sqrt(8 + x.p.size) })).filter(x => x.s > 0).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.r);
}
const how = r => r.head.find(l => /用法|npm run|node tools/.test(l)) || "";
const show = r => `${r.cmds.length ? "npm run " + r.cmds.join("、") + "　" : ""}${r.file}\n    ${(r.head[0] || "（檔頭沒寫用途）").slice(0, 150)}${how(r) && how(r) !== r.head[0] ? `\n    ${how(r).slice(0, 170)}` : ""}`;
function main(argv) {
  const list = rows();
  if (argv[0] === "--like") { const f = String(argv[1] || "").split("\\").join("/"), hit = like(list, headLines(fs.readFileSync(path.join(ROOT, f), "utf8")), f, 5); hit.forEach(r => console.log(show(r) + "\n")); return 0; }
  if (argv.includes("--all")) { let d = ""; for (const r of list.sort((a, b) => (a.file < b.file ? -1 : 1))) { const x = path.dirname(r.file); if (x !== d) console.log(`\n## ${(d = x)}`); console.log(`  ${r.base}${r.cmds.length ? "（npm run " + r.cmds[0] + "）" : ""}　${(r.head[0] || "（檔頭沒寫用途）").slice(0, 80)}`); } return 0; }
  const words = argv.filter(x => !x.startsWith("--")); if (!words.length) { console.log("用法：npm run tool -- 排隊　（好幾個詞＝都要有；--all 全部列出來）"); return 1; }
  let hit = search(list, words), loose = false; if (!hit.length && words.length > 1) { loose = true; const n = new Map(); words.forEach(w => search(list, [w]).slice(0, 8).forEach(r => n.set(r, (n.get(r) || 0) + 1))); hit = [...n].sort((a, b) => b[1] - a[1]).map(x => x[0]); }
  if (!hit.length) { console.log(`沒有找到「${words.join(" ")}」。換個說法再試一次（做什麼用、會用到什麼）；真的沒有再寫新的，檔頭第一句寫上別人會搜的字。`); return 1; }
  console.log(`${loose ? "沒有全部對到的，先列最接近的" : `找到 ${hit.length} 支`}${hit.length > 8 ? "，前 8 支（多打一個詞會更準）" : ""}：\n`); hit.slice(0, 8).forEach(r => console.log(show(r) + "\n")); return 0;
}
module.exports = { rows, search, like, headLines, SAME };
if (require.main === module) process.exit(main(process.argv.slice(2)));
