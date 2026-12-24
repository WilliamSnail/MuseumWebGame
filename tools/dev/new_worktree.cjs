// 開一個工作資料夾：從最新的 origin/main 開分支，接好 node_modules（翊文 11-09：「需要腳本的也寫好」）。
//   同時做好幾件事的時候用，子代理一人一個，才不會互相蓋掉。接依賴用 junction，不用重裝，也不會佔空間。
//
//   npm run wt -- --name econ --branch claude/拚經濟        放進工作副本資料夾（wtBase：主資料夾叫 main 時是它旁邊的 wt\，不然是主資料夾的 .claude\worktrees\）
//   npm run wt -- --dir C:\某處\econ --branch claude/拚經濟  自己指定位置
//   ……一定要加 --road "這次要做什麼"：寫進 docs/未來更新.md〈正在做的〉，當這個分支的第一個提交（翊文 12-24：「你都有先寫roadmap再繼續改嗎」）
//       路線圖已經有那一行，就寫那行裡的幾個字；真的不用寫（一句話的修正）就 --road "不用：原因"。做完把那行刪掉，合併前會查（log_proof.cjs）
//   ……--mine "原因"            這塊平常是別的 session 負責（owners.cjs）就開不了；要自己做，寫原因（至少 5 個字），會寫進路線圖那一行（12-24）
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
const ROAD = "docs/未來更新.md", DOING = "## 一、正在做的";
const NOROAD = /^不用[：:]\s*\S.{4,}/;
// 「誰」後面補上自己做的原因；那一行沒寫「誰」就加一欄
function addMine(line, who, mine) {
  if (line.includes("自己做：")) return line;
  const note = `（自己做：${mine}）`, m = /｜\s*誰\s*[^｜\r]*/.exec(line);
  if (!m) return line.replace(/\r?$/, end => `｜誰 ${who}${note}${end}`);
  const at = m.index + m[0].trimEnd().length; return line.slice(0, at) + note + line.slice(at);
}
// 路線圖先寫（純函式）：有這一行就原樣還回來（給了 mine 就補上原因）；沒有就加在〈正在做的〉最前面
function roadText(text, say, branch, who, mine) {
  const L = text.split("\n"), at = L.findIndex(l => /^\s*- (⬜|🔶|⏳)/u.test(l) && l.includes(say));
  if (at >= 0) { const hit = L[at]; if (mine) L[at] = addMine(hit, who, mine); return { text: L.join("\n"), hit: L[at] }; }
  const i = L.findIndex(l => l.startsWith(DOING)); if (i < 0) throw new Error(`${ROAD} 找不到「${DOING}」`);
  L.splice(L[i + 1] === "" ? i + 2 : i + 1, 0, `- 🔶 **${say}**（分支 \`${branch}\`）｜誰 ${who}${mine ? `（自己做：${mine}）` : ""}`); return { text: L.join("\n"), hit: "" };
}
function parseArgs(argv) {
  const o = { dir: null, name: null, branch: null, where: null, road: null, remove: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--remove") o.remove = true;
    else if (a === "--dir" || a === "--name" || a === "--branch" || a === "--where" || a === "--road") { if (argv[i + 1] === undefined) throw new Error(`${a} 後面要有內容`); o[a.slice(2)] = argv[++i]; }
    else if (a === "--mine") { const why = String(argv[++i] || "").trim(); if (why.length < 5 || why.startsWith("--") || /[｜\n（）]/.test(why)) throw new Error("--mine 後面要寫為什麼自己做（至少 5 個字，不要用｜和全形括號）"); o.mine = why; }
    else throw new Error(`看不懂「${a}」`);
  }
  if (!o.dir && !o.name) throw new Error("要有 --name（放進工作副本資料夾）或 --dir（自己指定位置）");
  if (o.dir && o.name) throw new Error("--name 和 --dir 只能給一個");
  if (o.name && !nameOk(o.name)) throw new Error("--name 只能是資料夾名字，不能有斜線、空白");
  if (!o.remove && !branchOk(o.branch)) throw new Error("--branch 要是 claude/ 開頭、沒有空白");
  if (!o.remove && (!o.road || o.road.trim().length < 4 || (/^不用/.test(o.road) && !NOROAD.test(o.road)))) throw new Error(`開工先寫路線圖：加 --road "這次要做什麼"，會幫你寫進 ${ROAD}；已經有那一行就寫裡面的幾個字；真的不用寫就 --road "不用：原因"`);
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

function main() {
  const o = parseArgs(process.argv.slice(2)), here = path.join(__dirname, "..", ".."), root = mainRoot(here), dir = o.name ? path.join(wtBase(root), o.name) : path.resolve(o.dir);
  if (!o.remove) { const no = ownerBlock(o, require("./sign.cjs").me().session); if (no) throw new Error(no); } // 在建任何東西之前擋
  if (o.remove) {
    // 先拿掉 junction：不然後面刪資料夾有機會刪到依賴本體
    LINKS.forEach(l => { const p = path.join(dir, l); if (fs.existsSync(p) && fs.lstatSync(p).isSymbolicLink()) fs.rmSync(p, { recursive: false, force: true }); });
    git(["worktree", "remove", "--force", dir], root);
    console.log(`收掉了 ${dir}`);
    return;
  }
  if (fs.existsSync(dir)) throw new Error(`已經有 ${dir}`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  for (let n = 0; ; n++) { try { git(["fetch", "-q", "origin"], root); break; } catch (err) { if (n >= 4 || !/lock/.test(err.message)) throw err; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000); } } // 別的 session 剛好也在抓：等兩秒再試
  git(["worktree", "add", "-q", "-b", o.branch, dir, "origin/main"], root);
  for (const l of LINKS) {
    const target = path.join(root, l);
    if (!fs.existsSync(target)) throw new Error(`主資料夾沒有 ${l}：先在 ${root} 跑 npm install`);
    fs.symlinkSync(target, path.join(dir, l), "junction");
  }
  fs.mkdirSync(path.join(dir, ".claude"), { recursive: true }); // 放 spec.json、PR 說明用（不進 git），免得每次手動 mkdir（11-22）
  { const t = NOROAD.test(o.road) ? "" : require("./road_match.cjs").startText(o.road.trim(), dir); if (t) console.log(t); } // 做過的、已經寫在路線圖的，先講（12-24：同一件事派出去做了兩次）
  if (!NOROAD.test(o.road)) { // 路線圖是第一個提交，做到一半別人就看得到
    const f = path.join(dir, ROAD), m = require("./sign.cjs").me(), was = fs.readFileSync(f, "utf8"), r = roadText(was, o.road.trim(), o.branch, [m.who, m.session].filter(Boolean).join("・"), o.mine);
    if (r.text !== was) { fs.writeFileSync(f, r.text); git(["add", "--", ROAD], dir); git(["commit", "-q", "-m", `路線圖：${o.road.trim()}\n\nAI: ${m.ai || "（沒登記）"}`], dir); }
    if (r.hit) console.log(`路線圖有這一行，狀態自己改成 🔶、做完刪掉：\n  ${r.hit.trim().slice(0, 160)}`);
    else console.log(`路線圖寫好了（${ROAD}〈正在做的〉第一行）。要分幾步，在下面加「  - ⬜ …」；做完整行刪掉`);
  }
  { const w = require("./team.cjs").warnWaiting(); if (w) console.log(w); } // 有沒有別人交接過來的（12-23）
  try { // 開工就看有沒有人在改同一個地方（12-23：兩個 session 同時改賭場，做了好幾個小時才知道）
    const N = require("./nearby.cjs"), l = N.scanNow().filter(x => path.resolve(x.dir) !== path.resolve(dir)); N.mark(dir, { where: o.where || o.name || "", head: git(["rev-parse", "HEAD"], dir), at: Date.now() });
    console.log(o.where ? N.findText(o.where, N.find(o.where, l)) : N.listText(l, dir) + "\n下次加 --where 要改的地方（例如 --where 賭場），別人才查得到你");
  } catch (e) { /* 看不到不擋 */ }
  console.log(`好了：${dir}（${o.branch}）`);
}

if (require.main === module) { try { main(); } catch (e) { console.error(`✗ ${e.message}`); process.exit(1); } }
module.exports = { parseArgs, branchOk, nameOk, wtBase, roadText, ownerBlock, ROAD };
