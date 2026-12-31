// 開一個工作資料夾：從最新的 origin/main 開分支，接好 node_modules（翊文 11-09：「需要腳本的也寫好」）。
//   同時做好幾件事的時候用，子代理一人一個，才不會互相蓋掉。接依賴用 junction，不用重裝，也不會佔空間。
//
//   npm run wt -- --name econ --branch claude/拚經濟        放進工作副本資料夾（wtBase：主資料夾叫 main 時是它旁邊的 wt\，不然是主資料夾的 .claude\worktrees\）
//   npm run wt -- --dir C:\某處\econ --branch claude/拚經濟  自己指定位置
//   ……一定要加 --road "這次要做什麼"：寫進 docs/未來更新.md〈正在做的〉，當這個分支的第一個提交（翊文 12-24：「你都有先寫roadmap再繼續改嗎」）
//       路線圖已經有那一行，就寫那行裡的幾個字；真的不用寫（一句話的修正）就 --road "不用：原因"。做完把那行刪掉，合併前會查（log_proof.cjs）
//   ……--mine "原因"            這塊平常是別的 session 負責（owners.cjs）就開不了；要自己做，寫原因（至少 5 個字），會寫進路線圖那一行（12-24）
//   ……再加 --where 賭場     要改哪裡。會登記起來讓別的 session 查得到，也會馬上說現在有沒有人在改（12-23）
//   npm run wt -- --look claude/某分支                    只是拿來看（照圖、開本機網頁）：固定開在工作副本資料夾的 review，detached，不登記、不寫路線圖（12-24）
//       review 已經在：沒有沒提交的改動就切過去，有就擋下來。看完 npm run wt -- --name review --remove
//   npm run wt -- --name econ --remove                     收掉（只拿掉資料夾和 junction，依賴本體不會動；--dir 也可以）
// 12-08 翊文：「好多wt」（E 槽第一層堆了 9 個 wt_*，而且 wt_clean 只掃 .claude\worktrees\，放在外面的不會自己收）→ 加 --name，平常都用它，wt_clean 掃同一個地方。
const fs = require("fs"), path = require("path");
const { spawnSync, runLater } = require("./child.cjs");
const { LINKS, isLink, guard } = require("./deps.cjs");
const branchOk = b => !!b && /^claude\/./.test(b) && !/\s/.test(b);
const lookOk = b => !!b && !/\s|\.\./.test(b) && !b.startsWith("-");
const nameOk = n => !!n && !/[\\/:*?"<>|\s]/.test(n) && n !== "." && n !== "..";
// 工作副本放哪：主資料夾叫 main（上一層是整個開發用的根資料夾）→ 根資料夾的 wt\；不然 → 主資料夾的 .claude\worktrees\（Claude Desktop 開給 session 的也放這裡）
const wtBase = root => (path.basename(root) === "main" ? path.join(path.dirname(root), "wt") : path.join(root, ".claude", "worktrees"));
const RR = require("./road_read.cjs"), ROAD = RR.ROAD, DOING = "## 一、正在做的";
// 這個 session 那一組有自己的進度檔就寫那裡；那一行已經在哪一份就用那一份；都沒有照舊寫路線圖
function roadFile(dir, say, group) {
  const files = RR.read(dir), has = files.find(f => f.text.split("\n").some(l => /^\s*- (⬜|🔶|⏳)/u.test(l) && l.includes(say)));
  return has ? has.file : (files.find(f => f.group && f.group === group) || { file: ROAD }).file;
}
const NOROAD = /^不用[：:]\s*\S.{4,}/;
// 「誰」後面補上自己做的原因；那一行沒寫「誰」就加一欄
function addMine(line, who, mine) {
  if (line.includes("自己做：")) return line;
  const note = `（自己做：${mine}）`, m = /｜\s*誰\s*[^｜\r]*/.exec(line);
  if (!m) return line.replace(/\r?$/, end => `｜誰 ${who}${note}${end}`);
  const at = m.index + m[0].trimEnd().length; return line.slice(0, at) + note + line.slice(at);
}
// 路線圖先寫（純函式）：有這一行就原樣還回來（給了 mine 就補上原因）；沒有就加在〈正在做的〉最前面
function roadText(text, say, branch, who, mine, heading = DOING, file = ROAD) {
  const L = text.split("\n"), at = L.findIndex(l => /^\s*- (⬜|🔶|⏳)/u.test(l) && l.includes(say));
  if (at >= 0) { const hit = L[at]; if (mine) L[at] = addMine(hit, who, mine); return { text: L.join("\n"), hit: L[at] }; }
  const i = L.findIndex(l => l.startsWith(heading)); if (i < 0) throw new Error(`${file} 找不到「${heading}」`);
  L.splice(L[i + 1] === "" ? i + 2 : i + 1, 0, `- 🔶 **${say}**（分支 \`${branch}\`）｜誰 ${who}${mine ? `（自己做：${mine}）` : ""}`); return { text: L.join("\n"), hit: "" };
}
function parseArgs(argv) {
  const o = { dir: null, name: null, branch: null, where: null, road: null, remove: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--remove") o.remove = true;
    else if (a === "--look") { o.look = String(argv[++i] || "").replace(/^origin\//, ""); if (!lookOk(o.look)) throw new Error("--look 後面要寫要看哪個分支（例如 claude/某分支）"); }
    else if (a === "--dir" || a === "--name" || a === "--branch" || a === "--where" || a === "--road") { if (argv[i + 1] === undefined) throw new Error(`${a} 後面要有內容`); o[a.slice(2)] = argv[++i]; }
    else if (a === "--mine") { const why = String(argv[++i] || "").trim(); if (why.length < 5 || why.startsWith("--") || /[｜\n（）]/.test(why)) throw new Error("--mine 後面要寫為什麼自己做（至少 5 個字，不要用｜和全形括號）"); o.mine = why; }
    else throw new Error(`看不懂「${a}」`);
  }
  if (o.look) {
    if (o.dir || o.name || o.branch || o.where || o.road || o.mine || o.remove) throw new Error("--look 只是拿來看的，只給分支就好，不要加別的");
    return o;
  }
  if (!o.dir && !o.name) throw new Error("要有 --name（放進工作副本資料夾）或 --dir（自己指定位置）");
  if (o.dir && o.name) throw new Error("--name 和 --dir 只能給一個");
  if (o.name && !nameOk(o.name)) throw new Error("--name 只能是資料夾名字，不能有斜線、空白");
  if (!o.remove && !branchOk(o.branch)) throw new Error("--branch 要是 claude/ 開頭、沒有空白");
  if (!o.remove && (!o.road || o.road.trim().length < 4 || (/^不用/.test(o.road) && !NOROAD.test(o.road)))) throw new Error(`開工先寫路線圖：加 --road "這次要做什麼"，會幫你寫進路線圖（或你那組的進度檔）；已經有那一行就寫裡面的幾個字；真的不用寫就 --road "不用：原因"`);
  return o;
}
function git(args, cwd) {
  const r = spawnSync("git", ["-c", "core.quotepath=false", ...args], { cwd, encoding: "utf8" });
  if (r.status !== 0) throw new Error(`git ${args[0]} 失敗：${(r.stderr || r.stdout).trim().slice(-300)}`);
  return r.stdout.trim();
}
// 這塊是別人負責的、又沒寫為什麼自己做：回傳要印的話。沒登記名字的（別台電腦、Yuga 的 AI）和「不用寫路線圖」的不擋
function ownerBlock(o, session) {
  if (o.remove || o.mine || !session || session === "雲端" || NOROAD.test(o.road)) return "";
  const O = require("./owners.cjs"), owner = O.ownerOf([o.where, o.road].filter(Boolean).join("，"), session);
  return owner ? O.blockText(owner) : "";
}
// 主資料夾（放著真正的 node_modules）
const mainRoot = cwd => path.dirname(path.resolve(cwd, git(["rev-parse", "--git-common-dir"], cwd)));

// 抓最新的。別的 session 剛好也在抓：等兩秒再試
function fetchOrigin(root) {
  for (let n = 0; ; n++) { try { git(["fetch", "-q", "origin"], root); return; } catch (err) { if (n >= 4 || !/lock/.test(err.message)) throw err; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000); } }
}
// 先拿掉 junction：不然後面刪資料夾有機會刪到依賴本體（wt_clean 也用這個）
function dropLinks(dir) {
  LINKS.forEach(l => { const p = path.join(dir, l); if (isLink(p)) fs.rmSync(p, { recursive: false, force: true }); });
  const stuck = LINKS.filter(l => isLink(path.join(dir, l))); if (stuck.length) throw new Error(`${stuck.join("、")} 的 junction 拿不掉，先不收（硬收可能刪到主資料夾的依賴）`);
}
// 接好依賴（junction）、擋 npm ci 的 .npmrc、放雜物的 .claude。已經接好的跳過
function setUp(root, dir) {
  for (const l of LINKS) {
    const target = path.join(root, l), at = path.join(dir, l);
    if (!fs.existsSync(target)) throw new Error(`主資料夾沒有 ${l}：先在 ${root} 跑 npm install`);
    if (!isLink(at)) fs.symlinkSync(target, at, "junction");
  }
  guard(dir); // 副本裡跑 npm ci 不清到主資料夾（deps.cjs）
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true }); // 放 spec.json、PR 說明、照片用（不進 git），免得每次手動 mkdir（11-22）
}
// 開一份只拿來看的副本（翊文 12-24：能派的都派出去；看別組的 PR 要一句指令就開得起來）
function look(root, branch) {
  const dir = path.join(wtBase(root), "review"), ref = `origin/${branch}`, had = fs.existsSync(dir);
  if (had) {
    // 一定要是自己的工作副本：普通資料夾裡跑 git 會跑到外層的 repo
    if (!fs.existsSync(path.join(dir, ".git"))) throw new Error(`${dir} 已經在，可是不是工作副本，先看裡面是什麼再刪掉`);
    const dirty = git(["status", "--porcelain"], dir);
    if (dirty) throw new Error(`${dir} 裡有沒提交的改動，不蓋掉：\n${dirty.split("\n").slice(0, 8).join("\n")}\n先處理掉（或 npm run wt -- --name review --remove 整份收掉）再看`);
  }
  fetchOrigin(root);
  try { git(["rev-parse", "--verify", "-q", `${ref}^{commit}`], root); } catch (e) { throw new Error(`GitHub 上沒有分支 ${branch}（推上去了嗎？名字打對了嗎？）`); }
  if (had) git(["checkout", "-q", "--detach", ref], dir);
  else { fs.mkdirSync(path.dirname(dir), { recursive: true }); git(["worktree", "add", "-q", "--detach", dir, ref], root); }
  setUp(root, dir);
  console.log(`好了：${dir}（在看 ${branch}）\n最新的提交：${git(["log", "-1", "--format=%h %s"], dir)}\n開本機網頁：在那個資料夾跑 npm run dev -- --port 5392 --strictPort\n看完收掉：npm run wt -- --name review --remove`);
}

function main() {
  const o = parseArgs(process.argv.slice(2)), here = path.join(__dirname, "..", ".."), root = mainRoot(here);
  if (o.look) return look(root, o.look);
  const dir = o.name ? path.join(wtBase(root), o.name) : path.resolve(o.dir);
  if (!o.remove) { const no = ownerBlock(o, require("./sign.cjs").me().session); if (no) throw new Error(no); } // 在建任何東西之前擋
  if (o.remove) {
    const w = git(["worktree", "list", "--porcelain"], root).split(/\r?\n\r?\n/).find(b => path.resolve((/^worktree (.+)$/m.exec(b) || [])[1] || ".").toLowerCase() === dir.toLowerCase()) || ""; // 要在拿掉依賴以前看：git 不收鎖住的，會留下一份沒有依賴的副本
    if (/^locked/m.test(w)) throw new Error(`${dir} 鎖住了，有人一直在用。真的不用了，先跑 git worktree unlock "${dir}"`);
    dropLinks(dir);
    git(["worktree", "remove", "--force", dir], root);
    console.log(`收掉了 ${dir}`);
    return;
  }
  if (fs.existsSync(dir)) throw new Error(`已經有 ${dir}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  fetchOrigin(root);
  git(["worktree", "add", "-q", "-b", o.branch, dir, "origin/main"], root);
  setUp(root, dir);
  { const t = NOROAD.test(o.road) ? "" : require("./road_match.cjs").startText(o.road.trim(), dir); if (t) console.log(t); } // 做過的、已經寫在路線圖的，先講（12-24：同一件事派出去做了兩次）
  if (!NOROAD.test(o.road)) { // 路線圖是第一個提交，做到一半別人就看得到
    const m = require("./sign.cjs").me(), file = roadFile(dir, o.road.trim(), m.session || (m.who === "Yuga" ? "Yuga" : "")), f = path.join(dir, file), was = fs.readFileSync(f, "utf8"), heading = file === ROAD ? DOING : "## 要做的", r = roadText(was, o.road.trim(), o.branch, [m.who, m.session].filter(Boolean).join("・"), o.mine, heading, file);
    if (!m.ai) console.log('這個 session 還沒登記模型，提交的 AI 欄會是「沒登記」。登記一次：npm run team -- --me "名字" --ai "模型（工具）"');
    if (r.text !== was) { fs.writeFileSync(f, r.text); git(["add", "--", file], dir); git(["commit", "-q", "-m", `路線圖：${o.road.trim()}\n\nAI: ${m.ai || "（沒登記）"}`], dir); }
    if (r.hit) console.log(`路線圖有這一行，狀態自己改成 🔶、做完刪掉：\n  ${r.hit.trim().slice(0, 160)}`);
    else console.log(`路線圖寫好了（${file}〈${heading.replace(/^## (一、)?/, "")}〉第一行）。要分幾步，在下面加「  - ⬜ …」；做完整行刪掉`);
  }
  { const w = require("./team.cjs").warnWaiting(); if (w) console.log(w); } // 有沒有別人交接過來的（12-23）
  try { // 開工就看有沒有人在改同一個地方（12-23：兩個 session 同時改賭場，做了好幾個小時才知道）
    const N = require("./nearby.cjs"), l = N.scanNow().filter(x => path.resolve(x.dir) !== path.resolve(dir)); N.mark(dir, { where: o.where || o.name || "", head: git(["rev-parse", "HEAD"], dir), at: Date.now() });
    console.log(o.where ? N.findText(o.where, N.find(o.where, l)) : N.listText(l, dir) + "\n下次加 --where 要改的地方（例如 --where 賭場），別人才查得到你");
  } catch (e) { /* 看不到不擋 */ }
  { try { const t = require("./handoff_tidy.cjs").auto(); if (t) console.log(t); } catch (e) { /* 整理不了不擋開工 */ } } // 做完的交接檔順便收（12-24；預設關著，見 handoff_tidy.cjs）
  try { require("../release/pre_push.cjs").install(root); } catch (e) { /* 掛不上不擋開工 */ } // git push 前擋常紅的錯（12-27）
  try { require("./main_folder.cjs").syncMainFolder(root, { stay: true }); } catch (e) { /* 更新不了不擋開工 */ } // 主資料夾太舊就更新或提醒（12-24：停在舊的，從那裡開副本用的是舊工具）。放最後：前面還在用現在這份
  runLater(path.join(__dirname, "wt_clean.cjs"), ["--do", "--quiet"], root); // 順便在背景收掉用完的（12-24：以前只有 ship 會叫，堆到 72 個）。不等它
  console.log(`好了：${dir}（${o.branch}）`);
}

module.exports = { parseArgs, branchOk, nameOk, wtBase, dropLinks, setUp, roadText, roadFile, ownerBlock, ROAD };
if (require.main === module) { try { main(); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); } }
