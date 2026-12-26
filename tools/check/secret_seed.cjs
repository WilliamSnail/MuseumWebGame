// 伺服器的亂數種子要走共用的一支（shared/core/logic_base.js）
const fs = require("fs"), path = require("path"), cp = require("../dev/child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const SEC = /\$\{(?:ctx\.)?(?:secret|sec|salt|ART_SECRET|SECRET)\b[^}]*\}|hashStr\([^)]*\b(?:secret|sec|salt)\b/;
const bad = [];
for (const f of cp.execSync("git ls-files --cached --others --exclude-standard shared functions", { cwd: ROOT }).toString().split("\n")) {
  if (!f.endsWith(".js") || f.startsWith("functions/shared/")) continue;
  fs.readFileSync(path.join(ROOT, f), "utf8").split("\n").forEach((line, i) => {
    if (!/^\s*\/\//.test(line) && SEC.test(line) && !/secretKey\(|secretSeed\(|sha256Hex\(|secretRng\(/.test(line)) bad.push(`${f}:${i + 1}`);
  });
}
if (bad.length) { console.log("✗ 祕密要走 secretSeed：\n  " + bad.join("\n  ")); process.exit(1); }
console.log("祕密種子：都走 secretSeed");
