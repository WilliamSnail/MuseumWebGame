// 伺服器的亂數種子要走共用的一支（shared/core/logic_base.js）。node tools/check/secret_seed.cjs；測試在 test/core/secret_seed.test.cjs
const fs = require("fs"), path = require("path"), cp = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const NAME = "(?:secret|secretMem|sec\\d*|salt|SECRET|ART_SECRET)"; // 祕密只准叫這幾個名字
const IN_HOLE = new RegExp("\\b(?:secret|secretMem|salt|SECRET|ART_SECRET)\\b|twSecret\\(|^\\s*(?:ctx\\.)?sec\\d*\\b(?!\\s*[-*/%])");
const ALIAS = new RegExp("\\b([A-Za-z_$][\\w$]*)\\s*[=:]\\s*(?:await\\s+twSecret\\(\\)|ctx\\.secret\\b|(?:secret|ART_SECRET)\\s*[;,)}\\n])", "g");
const PULL = /\{[^{}=]*\bsecret\s*:\s*([A-Za-z_$][\w$]*)[^{}]*\}\s*=/g; // const { secret: 別名 } = …
const JOIN = /(?:\b(?:ctx\.)?(?:secret|ART_SECRET)\s*\+(?!\+))|(?:\+\s*(?:ctx\.)?(?:secret|ART_SECRET)\b)/g;
const TPL = /`(?:\\.|[^`\\$]|\$(?!\{)|\$\{(?:[^{}`]|\{[^{}]*\}|`[^`]*`)*\})*`/g;
const HOLE = /\$\{((?:[^{}`]|\{[^{}]*\}|`[^`]*`)*)\}/g;
function find(src) {
  // 註解清掉（留換行，行號不變）
  const s = src.replace(/\r/g, "").replace(/^[ \t]*\/\/.*$/gm, "").replace(/[ \t]\/\/ [^`\n]*$/gm, "");
  const bad = [], at = i => s.slice(0, i).split("\n").length;
  for (const m of s.matchAll(TPL)) {
    if (![...m[0].matchAll(HOLE)].some(h => IN_HOLE.test(h[1]))) continue;
    if (!/\b(?:secretKey|secretSeed|secretRng|sha256Hex)\(\s*$/.test(s.slice(0, m.index))) bad.push(at(m.index));
  }
  for (const m of s.matchAll(ALIAS)) if (!new RegExp("^" + NAME + "$").test(m[1])) bad.push(at(m.index));
  for (const m of s.matchAll(PULL)) if (!new RegExp("^" + NAME + "$").test(m[1])) bad.push(at(m.index));
  for (const m of s.matchAll(JOIN)) bad.push(at(m.index));
  return [...new Set(bad)].sort((a, b) => a - b);
}
module.exports = { find };
if (require.main === module) {
  const bad = [];
  for (const f of cp.execSync("git ls-files --cached --others --exclude-standard shared functions", { cwd: ROOT }).toString().split("\n")) {
    if (!f.endsWith(".js") || f.startsWith("functions/shared/")) continue;
    for (const n of find(fs.readFileSync(path.join(ROOT, f), "utf8"))) bad.push(`${f}:${n}`);
  }
  if (bad.length) { console.log("✗ 祕密要走 secretSeed：\n  " + bad.join("\n  ")); process.exit(1); }
  console.log("祕密種子：都走 secretSeed");
}
