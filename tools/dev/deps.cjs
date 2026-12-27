// 套件在不在、工作副本裡的 npm ci 怎麼擋（12-28：有人在副本跑 npm ci，主資料夾的套件被清空，所有副本的檢查都出「找不到 acorn」）。
//   副本的 node_modules 是連到主資料夾的捷徑。npm ci 一開始就把 node_modules「裡面」的東西刪掉，順著捷徑刪到主資料夾。
//   擋法：副本裡放一個 .npmrc 寫 dry-run=true。npm 讀完設定才動手，dry-run 就不刪也不裝。
//   preinstall 擋不住：npm ci 是先刪完、裝完，才跑它。
//   start(資料夾)：quick、ship 一開始叫。補上擋的設定，套件少了回傳要印的話。這支不能用任何套件。
const fs = require("fs"), path = require("path");
const { spawnSync } = require("./child.cjs");

const LINKS = ["node_modules", path.join("functions", "node_modules")];
const isLink = p => { try { return fs.lstatSync(p).isSymbolicLink(); } catch (e) { return false; } };
const GUARD = /^\s*dry-run\s*=\s*true\s*$/m;
const NOTE = "# 這個工作副本的 node_modules 是連到主資料夾的捷徑：npm ci 會清空主資料夾的套件，所以這裡的 npm ci、npm install 只演不做。\n# 要加新套件：npm install 套件名 --no-dry-run（會換成副本自己的資料夾）。不要跑 npm ci --no-dry-run。\n# tools/dev/deps.cjs 放的，不進 git。\n";

// git 不看這兩個檔（寫在共用的 info/exclude：副本停在舊的提交也有效，不會被當成「沒提交的改動」）
function exclude(root) {
  const r = spawnSync("git", ["rev-parse", "--git-common-dir"], { cwd: root, encoding: "utf8" });
  if (r.status !== 0) return;
  const f = path.join(path.resolve(root, r.stdout.trim()), "info", "exclude");
  let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch (e) { /* 還沒有這個檔 */ }
  const add = ["/.npmrc", "/functions/.npmrc"].filter(l => !t.split(/\r?\n/).includes(l));
  if (!add.length) return;
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.appendFileSync(f, (t && !t.endsWith("\n") ? "\n" : "") + add.join("\n") + "\n");
}
// node_modules 是捷徑的地方，旁邊補上 .npmrc。主資料夾、雲端自己的 clone 是真的資料夾，不動
function guard(root) {
  const need = LINKS.filter(l => isLink(path.join(root, l))).map(l => path.join(root, path.dirname(l), ".npmrc"))
    .filter(f => { try { return !GUARD.test(fs.readFileSync(f, "utf8")); } catch (e) { return true; } });
  if (!need.length) return [];
  exclude(root);
  for (const f of need) { let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch (e) { /* 新的 */ } fs.writeFileSync(f, (t && !t.endsWith("\n") ? t + "\n" : t) + NOTE + "dry-run=true\n"); }
  return need;
}
// package.json 寫的套件，哪幾個不在。functions 沒裝過（連資料夾都沒有）不算：很多環境只裝根目錄的
function missing(root) {
  const out = [];
  for (const sub of ["", "functions"]) {
    const dir = path.join(root, sub), mods = path.join(dir, "node_modules");
    if (sub && !fs.existsSync(mods)) continue;
    let pkg; try { pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); } catch (e) { continue; }
    const names = Object.keys(Object.assign({}, pkg.dependencies, pkg.devDependencies)).filter(n => !fs.existsSync(path.join(mods, n, "package.json")));
    if (names.length) out.push({ sub, names });
  }
  return out;
}
// 要印的話（純函式，測試用）。main 是放真正套件的資料夾
const message = (list, main) => list.map(x => `✗ 套件被清空了，在 main 跑 npm ci（${x.sub ? path.join(main, x.sub) : main}）。少了：${x.names.slice(0, 5).join("、")}${x.names.length > 5 ? ` 等 ${x.names.length} 個` : ""}`).join("\n");
function start(root) {
  try { guard(root); } catch (e) { console.log(`⚠ 副本的 .npmrc 沒寫成（${e.message}）：不要在這裡跑 npm ci`); }
  const list = missing(root); if (!list.length) return "";
  const mods = path.join(root, "node_modules");
  let main = root; try { if (isLink(mods)) main = path.dirname(fs.realpathSync(mods)); } catch (e) { /* 捷徑指的地方整個不見 */ }
  return message(list, main);
}

module.exports = { LINKS, isLink, guard, missing, message, start };
