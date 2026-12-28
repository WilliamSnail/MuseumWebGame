// 索引要列齊（11-29：tools/README 漏了腳本和 npm 指令、content/README 漏了資料夾）。npm test 擋。
//   1. tools/ 底下每一層的每支腳本，tools/README.md 要寫到它的名字，或寫到能涵蓋它的「前綴*」（例如 day_* 涵蓋 day_check）。
//   2. package.json 的每個 npm 指令，tools/README.md 或 AGENTS.md 要寫到。
//   3. content/ 的每個子資料夾，content/README.md 要寫到。
//   4. docs/規劃/<系統>/ 的每份規劃，那個資料夾的 README 要列到。
//   5. .github/workflows/ 的每支流程，GitHub流程和金鑰.md 要寫到；fb_task.cjs 的每個固定動作，伺服器除錯.md 要寫到（12-28：各漏了好幾個）。
// 用法：node tools/check/index_cover.cjs
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const read = f => { try { return fs.readFileSync(path.join(ROOT, f), "utf8"); } catch (e) { return ""; } };
// 不用列的（寫原因）
const SKIP_TOOLS = new Set(["README"]);
// 整個資料夾寫一行就好的
const EACH_DIR = new Set(["tools/check/walk/"]); // 每個新玩法一支的實打腳本，寫法一樣，檔頭寫打什麼
function covered(name, text) {
  if (text.includes(name)) return true;
  for (const m of text.matchAll(/([a-z][a-z0-9_]*)\*/g)) if (name.startsWith(m[1])) return true; // day_* 這種
  return false;
}
function check(files, readText = read) {
  const bad = [];
  const toolsReadme = readText("tools/README.md"), agents = readText("AGENTS.md");
  const deep = f => { const d = path.posix.dirname(f) + "/"; return d.split("/").length > 3 && EACH_DIR.has(d) && toolsReadme.includes(d); };
  for (const f of files.filter(f => /^tools\/.+\/[^/]+\.(c|m)?js$/.test(f))) {
    const name = path.basename(f).replace(/\.(c|m)?js$/, "");
    if (!SKIP_TOOLS.has(name) && !deep(f) && !covered(name, toolsReadme)) bad.push(`${f}：tools/README.md 沒寫到 ${name}（加進那個資料夾的那一行）`);
  }
  const flow = readText("docs/操作/GitHub流程和金鑰.md"), fix = readText("docs/操作/伺服器除錯.md");
  for (const f of files.filter(f => /^\.github\/workflows\/[^/]+\.yml$/.test(f))) if (!flow.includes(path.basename(f))) bad.push(`${f}：docs/操作/GitHub流程和金鑰.md 的表沒寫到這支流程`);
  const acts = /const ACTIONS = \[([^\]]+)\]/.exec(readText("tools/fb/fb_task.cjs"));
  for (const m of (acts ? acts[1] : "").matchAll(/"([\w-]+)"/g)) if (!new RegExp("`" + m[1] + "(?![\\w-])").test(fix)) bad.push(`固定動作 ${m[1]}：docs/操作/伺服器除錯.md 第一節的表沒寫到`);
  let scripts = {};
  try { scripts = JSON.parse(readText("package.json")).scripts || {}; } catch (e) { /* 沒有 */ }
  for (const s of Object.keys(scripts)) if (!toolsReadme.includes(s) && !agents.includes(s)) bad.push(`npm run ${s}：tools/README.md 和 AGENTS.md 都沒寫到（加進 tools/README.md 的指令表）`);
  const contentReadme = readText("content/README.md");
  for (const d of [...new Set(files.filter(f => /^content\/[^/]+\//.test(f)).map(f => f.split("/")[1]))]) if (!contentReadme.includes(d)) bad.push(`content/${d}/：content/README.md 沒寫到這個資料夾`);
  for (const f of files.filter(f => /^docs\/規劃\/[^/]+\/[^/]+\.md$/.test(f) && !f.endsWith("/README.md"))) {
    const dir = path.posix.dirname(f), readme = readText(dir + "/README.md");
    if (!readme.includes(path.posix.basename(f))) bad.push(`${f}：${dir}/README.md 沒列到這份`);
  }
  return bad;
}
module.exports = { covered, check };
if (require.main === module) {
  const { execFileSync } = require("../dev/child.cjs");
  const files = execFileSync("git", ["-c", "core.quotepath=off", "ls-files"], { cwd: ROOT, encoding: "utf8" }).split("\n").filter(Boolean);
  const bad = check(files);
  bad.forEach(x => console.log("✗ " + x));
  console.log(bad.length ? `索引漏列：${bad.length} 處` : "索引：都列齊了");
  process.exit(bad.length ? 1 : 0);
}
