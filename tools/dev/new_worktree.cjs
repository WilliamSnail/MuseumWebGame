// 開一個工作資料夾：從最新的 origin/main 開分支，接好 node_modules（翊文 11-09：「需要腳本的也寫好」）。
//   同時做好幾件事的時候用，子代理一人一個，才不會互相蓋掉。接依賴用 junction，不用重裝，也不會佔空間。
//
//   npm run wt -- --name econ --branch claude/拚經濟        放進工作副本資料夾（wtBase：主資料夾叫 main 時是它旁邊的 wt\，不然是主資料夾的 .claude\worktrees\）
//   npm run wt -- --dir C:\某處\econ --branch claude/拚經濟  自己指定位置
//   ……再加 --where 賭場     要改哪裡。會登記起來讓別的 session 查得到，也會馬上說現在有沒有人在改（12-23）
//   npm run wt -- --name econ --remove                     收掉（只拿掉資料夾和 junction，依賴本體不會動；--dir 也可以）
// 12-08 翊文：「好多wt」（E 槽第一層堆了 9 個 wt_*，而且 wt_clean 只掃 .claude\worktrees\，放在外面的不會自己收）→ 加 --name，平常都用它，wt_clean 掃同一個地方。
const fs = require("fs"), path = require("path");
const { spawnSync } = require("./child.cjs");

const LINKS = ["node_modules", path.join("functions", "node_modules")];
const branchOk = b => !!b && /^claude\/./.test(b) && !/\s/.test(b);
const nameOk = n => !!n && !/[\\/:*?"<>|\s]/.test(n) && n !== "." && n !== "..";
// 工作副本放哪：主資料夾叫 main（上一層是整個開發用的根資料夾）→ 根資料夾的 wt\；不然 → 主資料夾的 .claude\worktrees\（Claude Desktop 開給 session 的也放這裡）
const wtBase = root => (path.basename(root) === "main" ? path.join(path.dirname(root), "wt") : path.join(root, ".claude", "worktrees"));
function parseArgs(argv) {
  const o = { dir: null, name: null, branch: null, where: null, remove: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--remove") o.remove = true;
    else if (a === "--dir" || a === "--name" || a === "--branch" || a === "--where") { if (argv[i + 1] === undefined) throw new Error(`${a} 後面要有內容`); o[a.slice(2)] = argv[++i]; }
    else throw new Error(`看不懂「${a}」`);
  }
  if (!o.dir && !o.name) throw new Error("要有 --name（放進工作副本資料夾）或 --dir（自己指定位置）");
  if (o.dir && o.name) throw new Error("--name 和 --dir 只能給一個");
  if (o.name && !nameOk(o.name)) throw new Error("--name 只能是資料夾名字，不能有斜線、空白");
  if (!o.remove && !branchOk(o.branch)) throw new Error("--branch 要是 claude/ 開頭、沒有空白");
  return o;
}
function git(args, cwd) {
  const r = spawnSync("git", ["-c", "core.quotepath=false", ...args], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args[0]} 失敗：${(r.stderr || r.stdout).trim().slice(-300)}`);
  return r.stdout.trim();
}
// 主資料夾（放著真正的 node_modules）
const mainRoot = cwd => path.dirname(path.resolve(cwd, git(["rev-parse", "--git-common-dir"], cwd)));

function main() {
  const o = parseArgs(process.argv.slice(2)), here = path.join(__dirname, "..", ".."), root = mainRoot(here), dir = o.name ? path.join(wtBase(root), o.name) : path.resolve(o.dir);
  if (o.remove) {
    // 先拿掉 junction：不然後面刪資料夾有機會刪到依賴本體
    LINKS.forEach(l => { const p = path.join(dir, l); if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink()) fs.rmSync(p, { recursive: false, force: true }); });
    git(["worktree", "remove", "--force", dir], root);
    console.log(`收掉了 ${dir}`);
    return;
  }
  if (fs.existsSync(dir)) throw new Error(`已經有 ${dir}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  git(["fetch", "-q", "origin"], root);
  git(["worktree", "add", "-q", "-b", o.branch, dir, "origin/main"], root);
  for (const l of LINKS) {
    const target = path.join(root, l);
    if (!fs.existsSync(target)) throw new Error(`主資料夾沒有 ${l}：先在 ${root} 跑 npm install`);
    fs.symlinkSync(target, path.join(dir, l), "junction");
  }
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true }); // 放 spec.json、PR 說明用（不進 git），免得每次手動 mkdir（11-22）
  { const w = require("./team.cjs").warnWaiting(); if (w) console.log(w); } // 有沒有別人交接過來的（12-23）
  try { // 開工就看有沒有人在改同一個地方（12-23：兩個 session 同時改賭場，做了好幾個小時才知道）
    const N = require("./nearby.cjs"), l = N.scanNow().filter(x => path.resolve(x.dir) !== path.resolve(dir)); N.mark(dir, { where: o.where || o.name || "", head: git(["rev-parse", "HEAD"], dir), at: Date.now() });
    console.log(o.where ? N.findText(o.where, N.find(o.where, l)) : N.listText(l, dir) + "\n下次加 --where 要改的地方（例如 --where 賭場），別人才查得到你");
  } catch (e) { /* 看不到不擋 */ }
  console.log(`好了：${dir}（${o.branch}）`);
}

if (require.main === module) { try { main(); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); } }
module.exports = { parseArgs, branchOk, nameOk, wtBase };
