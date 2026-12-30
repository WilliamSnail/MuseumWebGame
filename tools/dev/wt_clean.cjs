// 清掉用完的工作副本（.claude/worktrees/ 下面；主資料夾叫 main 時還有它旁邊的 wt/，12-08）。11-20 架構整理：一次堆了 108 個、很佔硬碟。
//   node tools/dev/wt_clean.cjs          只列出來。最後面是「超過 7 天沒動、還沒併」的：只列，不刪，要不要留由人決定
//   node tools/dev/wt_clean.cjs --do     真的刪
// 會刪的：git worktree 裡「沒有改動、HEAD 已經併進 origin/main」的；還有只剩 node_modules／dist／functions 的殘留資料夾（不是 worktree 了）。
// 12-05 起也收本機分支：已併進 main（或 squash 合併的 PR 的 head）、沒有工作副本在用、6 小時內沒 commit 的，--do 時 git branch -D。
// 12-25 起也收 GitHub 上的分支（沒開 PR 直接推的、合併後又推一筆的，GitHub 不會自己刪）：claude/ 開頭、內容全在 main、沒有工作副本在用、6 小時內沒動。
//   刪的時候帶著看到的版本號，剛好有人又推了就刪不掉。沒併的、別人開的（yuga/…）只列出來。審查時抓的 refs/remotes/pr/* 放超過 6 小時也收。
//   刪錯了：git push origin 代號:refs/heads/名字（代號在 wt_clean.log）。
// 不刪的：fbsnap、fbtool（固定動作用）、Claude Desktop 開給 session 的（名字像 wizardly-goldwasser-527b04，由 app 自己收）、現在所在的這個。
//   鎖住的一律不收：一直有人在用、又常常放好幾個小時的，自己跑 git worktree lock 路徑 --reason "誰在用"（12-24）
//   有沒進 git 的檔也不收，會列出來：git 收副本的時候只擋「沒提交」，不擋 .gitignore 裡的，照片、量到的資料會跟著不見（12-24）。可以重新產生的不算，清單在 REMAKE
//   多的檔全在 .claude/ 裡的（12-26）：先搬到主資料夾旁邊的 to_delete/工作副本留下的/日期_名字/（照原路徑），數目和大小一樣才收副本。只搬不刪。
//     to_delete 不在就照舊不收。.claude/ 裡的連結（junction）只拿掉連結，不走進去。搬了什麼記在 wt_clean.log
// 誰會叫它：npm run wt 開新副本、ship.cjs 上線成功，都在背景跑 --do（不等它）。12-24 以前只有 ship 會叫，改用 gh pr merge 合併以後就很少跑，副本堆到 72 個。
//   同時只跑一份（.git/wt_clean.lock）。刪了什麼記在 .git/wt_clean.log：分支有寫提交的代號，刪錯了用 git branch 名字 代號 就回得來。
// 一次問完（12-24，原本看清單要 41 秒）：併了沒用 for-each-ref --merged 問一次；已合併的 PR 記在 .git/wt_clean.json，只問新的；git status 只問真的要收的。
// git 的檔案監看（fsmonitor--daemon）：Git for Windows 安裝時預設開，每個 worktree 各起壹個常駐程式，刪了 worktree 它也不會走（11-21 堆到 60 個）。
//   這個 repo 不大（約 3,000 個檔），監看幫不了多少：--do 時把 repo 的 core.fsmonitor 設成 false，刪 worktree 前先叫它的監看停下來。
const fs = require("fs"), path = require("path"), { spawnSync, alive } = require("./child.cjs"), { wtBase, dropLinks, setUp } = require("./new_worktree.cjs");
// --no-optional-locks：git status 會順手更新索引檔，副本就變成「剛剛動過」。這支常常跑，不擋的話永遠收不掉（12-24）
const git = (args, cwd) => spawnSync("git", ["--no-optional-locks", "-c", "core.quotepath=off", ...args], { cwd, encoding: "utf8", maxBuffer: 1 << 26 });
const rows = r => String(r.stdout || "").split(/\r?\n/).filter(Boolean);
const common = git(["rev-parse", "--git-common-dir"], process.cwd()).stdout.trim();
const COMMON = path.resolve(process.cwd(), common), ROOT = path.dirname(COMMON);
const UP = path.basename(ROOT) === "main" ? [path.join(path.dirname(ROOT), ".claude", "worktrees")] : []; // 主資料夾叫 main 時，app 開的工作副本留在上壹層的 .claude/worktrees
const DIRS = [...new Set([path.join(ROOT, ".claude", "worktrees"), wtBase(ROOT), ...UP])]; // 12-08：npm run wt -- --name 開的也在這裡面（翊文：「已合併的工作副本為什麼不會自己收掉?」：以前用 --dir 開在 E 槽第一層，這支掃不到）
const KEEP = new Set(["fbsnap", "fbtool"]);
const SESSION = /^[a-z]+-[a-z]+-[0-9a-f]{6}$/;
// 沒進 git、可是可以重新產生的：依賴、打包、規則的複製、自動產生的總表和公告、模擬器的設定和紀錄、上線的草稿。其他的都當成有人要留的
const REMAKE = [/^(functions\/)?node_modules$/, /^(functions\/)?\.npmrc$/, /^(\.vite|dist|\.firebase|functions\/shared)$/, /^docs\/維護日誌\/README\.md$/, /^docs\/素材\/音效與特效總表\.md$/, /^shared\/game\/notices_data\.js$/, /^[\w.-]*debug\.log$/, /^firebase\.emu[^/]*\.json$/, /^body_tmp\.md$/, /^\.claude\/(ship([\d_.-][^/]*)?\.log|spec([\d_.-][^/]*)?\.json|pr([\d_.-][^/]*)?\.md)$/];
// git status --porcelain --ignored=matching 的結果 → { dirty 有幾個沒提交, extra 沒進 git、又不能重新產生的 }
function readStatus(text) {
  const l = String(text).split(/\r?\n/).filter(Boolean), extra = l.filter(x => x.startsWith("!! ")).map(x => x.slice(3).replace(/^"|"$/g, "").replace(/\/$/, "")).filter(x => !REMAKE.some(r => r.test(x)));
  return { dirty: l.filter(x => !x.startsWith("!! ")).length, extra };
}
// ---------- 只卡在 .claude/ 暫存檔的（12-26） ----------
const BOX = path.join(path.dirname(ROOT), "to_delete");
const inClaude = x => x === ".claude" || x.startsWith(".claude/");
const isLink = p => { try { return fs.lstatSync(p).isSymbolicLink(); } catch (e) { return false; } };
// 走一遍：{ files: { 相對路徑: 大小 }, links: [] }。連結只記下來，不走進去
function walk(dir, list, out = { files: {}, links: [] }) {
  for (const rel of list) {
    const p = path.join(dir, rel), st = fs.lstatSync(p);
    if (st.isSymbolicLink()) out.links.push(rel); else if (st.isDirectory()) walk(dir, fs.readdirSync(p).map(n => rel + "/" + n), out); else out.files[rel] = st.size;
  }
  return out;
}
const sameFiles = (a, b) => Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => a[k] === b[k]);
function dropLink(p) { fs.rmSync(p, { recursive: false, force: true }); if (isLink(p)) throw new Error(p + " 的連結拿不掉"); }
// 收副本前：拿掉 .claude 裡的連結，再把 extra 搬到 to（照原路徑）。回 { n, bytes, dest }；搬完對不上就丟錯，呼叫的人不收這個副本
function moveOut(d, extra, to, count = walk) {
  const top = path.join(d, ".claude");
  if (isLink(top)) dropLink(top); else if (fs.existsSync(top)) for (const l of walk(d, [".claude"]).links) dropLink(path.join(d, l));
  const items = extra.filter(x => fs.existsSync(path.join(d, x)));
  if (!items.length) return { n: 0, bytes: 0, dest: "" };
  let dest = to; for (let i = 2; fs.existsSync(dest); i++) dest = to + "_" + i;
  const before = count(d, items).files;
  for (const x of items) { fs.mkdirSync(path.dirname(path.join(dest, x)), { recursive: true }); fs.renameSync(path.join(d, x), path.join(dest, x)); }
  if (!sameFiles(before, count(dest, items).files)) throw new Error(`搬到 ${dest} 以後數目或大小對不上`);
  return { n: Object.keys(before).length, bytes: Object.values(before).reduce((a, b) => a + b, 0), dest };
}
const STUCK_MS = 2 * 86400e3;
function stuckText(list) {
  const n = {}; for (const x of list) n[x] = (n[x] || 0) + 1;
  return `已併、卡住超過 2 天的 ${list.length} 個${list.length ? "：" + Object.entries(n).map(([why, c]) => `${why} ${c} 個`).join("、") : ""}`;
}
const RECENT_MS = 6 * 3600e3, OLD_MS = 7 * 86400e3;
const here = path.resolve(process.cwd());
const doIt = process.argv.includes("--do"), quiet = process.argv.includes("--quiet");
const log = (...a) => { if (!quiet) console.log(...a); };
const mtime = f => { try { return fs.statSync(f).mtimeMs; } catch (e) { return 0; } };
const same = d => path.resolve(d).toLowerCase();
// 副本最後什麼時候動過。.git 是一個檔，寫著它的資料在哪（不用問 git）
function touchedAt(d) {
  try { const gd = path.resolve(d, fs.readFileSync(path.join(d, ".git"), "utf8").replace(/^gitdir:\s*/, "").trim()); return Math.max(...["index", "HEAD", "logs/HEAD"].map(x => mtime(path.join(gd, x)))); }
  catch (e) { return Date.now(); } // 看不懂就當成剛動過，不收
}
// 分支最後一次動：看紀錄裡最後一筆寫的時間。不能看檔案時間，git 自己整理時會全部改成今天（12-23 那次就是）
function movedAt(name, kind = "heads") { try { const m = /> (\d+) [+-]\d{4}/.exec(fs.readFileSync(path.join(COMMON, "logs", "refs", ...kind.split("/"), name), "utf8").trimEnd().split("\n").pop()); return m ? +m[1] * 1000 : 0; } catch (e) { return 0; } }
// 全部的副本和本機分支，一次問完。ms：最後一次提交，或分支最後一次動（剛開的分支，提交是 main 的舊提交，要看這個）
function snapshot() {
  const trees = new Map(git(["worktree", "list", "--porcelain"], ROOT).stdout.split(/\r?\n\r?\n/).map(b => ({ dir: (/^worktree (.+)$/m.exec(b) || [])[1], head: (/^HEAD (.+)$/m.exec(b) || [])[1] || "", branch: (/^branch refs\/heads\/(.+)$/m.exec(b) || [])[1] || "", locked: (/^locked ?(.*)$/m.exec(b) || [])[1] })).filter(x => x.dir).map(x => [same(x.dir), x]));
  const merged = new Set(rows(git(["for-each-ref", "--merged=origin/main", "--format=%(refname:short)", "refs/heads"], ROOT)));
  const branches = rows(git(["for-each-ref", "--format=%(refname:short)\t%(objectname)\t%(committerdate:unix)\t%(contents:subject)", "refs/heads"], ROOT)).map(l => {
    const [name, tip, at, ...say] = l.split("\t"); return { name, tip, commit: +at * 1000, ms: Math.max(+at * 1000, movedAt(name)), ancestor: merged.has(name), say: say.join(" ") };
  });
  return { trees, merged, branches };
}
const fetchMain = () => git(["fetch", "-q", "origin"], ROOT);
function plan(snap) {
  const out = { remove: [], leftover: [], kept: [], move: new Map(), stuck: [] }; // remove、leftover 放完整路徑；move：完整路徑 → 要先搬走的檔；stuck：卡住超過 2 天的原因
  const dirs = DIRS.filter(d => fs.existsSync(d));
  if (!dirs.length) return out;
  if (!snap) { fetchMain(); snap = snapshot(); }
  for (const DIR of dirs) for (const name of fs.readdirSync(DIR)) {
    const d = path.join(DIR, name);
    if (!fs.statSync(d).isDirectory()) continue;
    if (KEEP.has(name) || SESSION.test(name) || here === d || here.startsWith(d + path.sep)) { out.kept.push(name); continue; }
    if (!fs.existsSync(path.join(d, ".git"))) {
      const ls = x => { try { return fs.readdirSync(x); } catch (e) { return []; } }, rest = ls(d).filter(x => !["node_modules", "dist", "functions"].includes(x)).concat(ls(path.join(d, "functions")).filter(x => x !== "node_modules"));
      if (!rest.length && Date.now() - mtime(d) > 600e3) out.leftover.push(d); else out.kept.push(name); // 十分鐘內的不收：可能別人正在開副本，資料夾剛建好
      continue;
    }
    const t = snap.trees.get(same(d));
    if (!t) { out.kept.push(name + "（不是這個 repo 的工作副本）"); continue; }
    if (t.locked !== undefined) { out.kept.push(`${name}（鎖住了${t.locked ? "：" + t.locked.replace(/^"|"$/g, "") : ""}）`); continue; }
    // 6 小時內動過的不收（11-20：剛開、還沒改東西的 worktree 看起來也是「沒改動、已併進 main」，被收掉過一次）
    if (Date.now() - touchedAt(d) < RECENT_MS) { out.kept.push(name + "（6 小時內動過）"); continue; }
    const isIn = t.branch ? snap.merged.has(t.branch) : git(["merge-base", "--is-ancestor", t.head, "origin/main"], ROOT).status === 0; // 沒有分支的（只拿來看的）才單獨問
    if (!isIn && !mergedHeads().has(t.head)) { out.kept.push(name + "（還沒併進 main）"); continue; }
    // 要寫 matching：只寫 --ignored 會走進依賴資料夾，一份要 5 秒（12-24 量的，matching 是 0.2 秒）
    const st = git(["status", "--porcelain", "--ignored=matching"], d), { dirty, extra } = readStatus(st.stdout);
    const old = Date.now() - touchedAt(d) > STUCK_MS, stuck = why => { if (old) out.stuck.push(why); };
    if (st.status !== 0 || dirty) { out.kept.push(name + "（有改動）"); stuck("有改動"); continue; }
    if (extra.length) {
      const mine = extra.every(inClaude);
      if (!mine || !fs.existsSync(BOX)) { out.kept.push(`${name}（有沒進 git 的檔 ${extra.length} 個：${extra.slice(0, 4).join("、")}${extra.length > 4 ? "…" : ""}）`); stuck(mine ? "沒有 to_delete 可以搬" : ".claude/ 以外有沒進 git 的檔"); continue; }
      out.move.set(d, extra);
    }
    out.remove.push(d);
  }
  return out;
}
// ---------- 本機分支（12-05，翊文：「防止分支堆積」；本機堆到 888 個，867 個已併） ----------
// 併了沒：tip 在 origin/main 的歷史裡，或 tip 剛好是某個已合併 PR 的 head（squash 合併的 PR，git 的祖先關係認不出來）。
// 已合併 PR 的 head 用 REST 拿（雲端排程擋 GraphQL）；拿不到（沒網路、沒 gh）就只看祖先關係。
// 關掉的 PR 有一千九百多個，全部問一次要 15 秒；合併過的不會變，所以記下來，下次從最近動過的往回問，問到上次問過的就停。
const CACHE = path.join(COMMON, "wt_clean.json");
let PRS = null;
function askPrs(page) {
  const { ghRun, REPO } = require("../release/gh_lib.cjs");
  const r = ghRun(["api", `repos/${REPO}/pulls?state=closed&sort=updated&direction=desc&per_page=100&page=${page}`, "--jq", ".[] | [.updated_at, .head.sha, .head.ref, .number, (.merged_at != null)] | @tsv"], { ok: true });
  if (r.status !== 0) throw new Error("問不到 PR");
  return rows(r).map(l => { const [at, sha, ref, no, ok] = l.split("\t"); return { at, sha, ref, no: +no, merged: ok === "true" }; });
}
// 純函式（ask 給假的就能測）：old 是上次記的。回 { at 問到哪個時間, merged 已合併的 head, shut 關掉沒併的 { 分支: 編號 } }
function morePrs(old, ask) {
  const o = old && old.at && Array.isArray(old.merged) ? old : { at: "", merged: [], shut: {} }, merged = new Set(o.merged), shut = Object.assign({}, o.shut); let at = o.at;
  for (let page = 1; page <= 200; page++) {
    const l = ask(page);
    for (const x of l) { if (x.at > at) at = x.at; if (x.merged) merged.add(x.sha); else if (!(shut[x.ref] > x.no)) shut[x.ref] = x.no; }
    if (l.length < 100 || (o.at && l[l.length - 1].at < o.at)) break;
  }
  return { at, merged: [...merged], shut };
}
function prs() {
  if (PRS) return PRS;
  let old = null; try { old = JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch (e) { /* 第一次 */ }
  try { PRS = morePrs(old, askPrs); fs.writeFileSync(CACHE, JSON.stringify(PRS)); }
  catch (e) { PRS = { at: "", merged: (old && old.merged) || [], shut: (old && old.shut) || {} }; } // 問不到：用上次記的，合併過的不會變
  return PRS;
}
const mergedHeads = () => new Set(prs().merged);
const isMerged = (tip, isAncestor, heads = mergedHeads()) => isAncestor || heads.has(tip);
// 純函式：哪些本機分支可以刪。branches：[{ name, tip, ms（tip 的 commit 時間）, ancestor（tip 在 origin/main 裡） }]
// 不刪：main、現在所在的分支、任何工作副本正在用的分支、6 小時內有 commit 的、還沒併的
function branchPlan(branches, { inUse = new Set(), heads = new Set(), now = Date.now() } = {}) {
  const out = { remove: [], kept: [] };
  for (const b of branches) {
    if (b.name === "main" || inUse.has(b.name)) { out.kept.push(b.name + "（在用）"); continue; }
    if (now - b.ms < RECENT_MS) { out.kept.push(b.name + "（6 小時內動過）"); continue; }
    if (!isMerged(b.tip, b.ancestor, heads)) { out.kept.push(b.name + "（還沒併）"); continue; }
    out.remove.push(b.name);
  }
  return out;
}
// ---------- GitHub 上的分支、審查時抓的 PR（12-25） ----------
// 併進 main 會不會多出東西：不會＝內容已經全在 main 了（合併後又推一筆「併 main」的，祖先關係認不出來）
function nothingNew(tip, cwd = ROOT) {
  const r = git(["merge-tree", "--write-tree", "origin/main", tip], cwd);
  return r.status === 0 && r.stdout.trim() === git(["rev-parse", "origin/main^{tree}"], cwd).stdout.trim();
}
// 有哪些要問 GitHub：這台電腦記的 refs/remotes/origin 會留著別人已經刪掉的。剛推、還沒抓下來的，當成剛動過
function farSnapshot() {
  const inMain = new Set(rows(git(["for-each-ref", "--merged=origin/main", "--format=%(objectname)", "refs/remotes/origin"], ROOT)));
  const info = new Map(rows(git(["for-each-ref", "--format=%(refname:lstrip=3)\t%(objectname)\t%(committerdate:unix)\t%(contents:subject)", "refs/remotes/origin"], ROOT)).map(l => { const [name, tip, at, ...say] = l.split("\t"); return [name, { tip, at: +at * 1000, say: say.join(" ") }]; }));
  return rows(git(["ls-remote", "--heads", "origin"], ROOT)).map(l => {
    const [tip, ref] = l.split("\t"), name = ref.replace(/^refs\/heads\//, ""), x = info.get(name), known = x && x.tip === tip;
    return { name, tip, say: known ? x.say : "", ms: known ? Math.max(x.at, movedAt(name, "remotes/origin")) : Date.now(), ancestor: inMain.has(tip) };
  });
}
// 回 { remove: [分支], ask: [{ name, why }] 只列出來的 }。main、在用的、6 小時內動過的不列
function farPlan(list, { inUse = new Set(), heads = new Set(), now = Date.now(), same = () => false } = {}) {
  const out = { remove: [], ask: [] };
  for (const b of list) {
    if (b.name === "main" || inUse.has(b.name) || now - b.ms < RECENT_MS) continue;
    const all = isMerged(b.tip, b.ancestor, heads) || same(b.tip);
    if (all && b.name.startsWith("claude/")) out.remove.push(b); else out.ask.push(Object.assign({}, b, { why: all ? "已經併了，不是 claude/ 開的" : "還沒併" }));
  }
  return out;
}
// 帶著看到的版本號刪：這中間有人又推了，GitHub 會拒絕
const dropFar = (b, cwd = ROOT) => git(["push", "-q", `--force-with-lease=refs/heads/${b.name}:${b.tip}`, "origin", `:refs/heads/${b.name}`], cwd).status === 0;
const prRefs = (now = Date.now()) => rows(git(["for-each-ref", "--format=%(refname)\t%(objectname)", "refs/remotes/pr"], ROOT)).map(l => { const [ref, tip] = l.split("\t"); return { ref, tip, ms: movedAt(ref.slice("refs/remotes/pr/".length), "remotes/pr") }; }).filter(x => now - x.ms > RECENT_MS);
const farText = l => (l.length ? `GitHub 上沒有人在用、要人決定的 ${l.length} 個（只列出來，不會刪）：\n` + l.map(b => `  ${new Date(b.ms).toISOString().slice(5, 10)} ${b.name}｜${b.say}（${b.why}${prs().shut[b.name] ? `，PR ${prs().shut[b.name]} 關掉沒併` : ""}）`).join("\n") : "GitHub 上沒有人在用、要人決定的：沒有");
const branchesInUse = snap => new Set([...snap.trees.values()].map(t => t.branch).filter(Boolean));
// 超過 7 天沒動、還沒併的分支，和有東西沒提交的副本：只列出來，不刪（12-24，要不要留由總 session 整批問翊文）
function stalePlan(snap, { heads = new Set(), now = Date.now(), dirty = () => 0, touched = touchedAt } = {}) {
  const tree = new Map([...snap.trees.values()].filter(t => t.branch).map(t => [t.branch, t])), out = [];
  for (const b of snap.branches) {
    const t = tree.get(b.name), ms = Math.max(b.ms, t ? touched(t.dir) : 0), left = b.name === "main" || now - ms <= OLD_MS ? 0 : t ? dirty(t.dir) : 0;
    if (b.name === "main" || now - ms <= OLD_MS || (isMerged(b.tip, b.ancestor, heads) && !left)) continue;
    out.push({ name: b.name, commit: b.commit, say: b.say, dir: t ? t.dir : "", left, merged: isMerged(b.tip, b.ancestor, heads) });
  }
  for (const t of snap.trees.values()) if (!t.branch && same(t.dir) !== same(ROOT) && now - touched(t.dir) > OLD_MS) { const left = dirty(t.dir); if (left) out.push({ name: "（沒有分支）", commit: touched(t.dir), say: "", dir: t.dir, left, merged: false }); }
  return out.sort((a, b) => a.commit - b.commit);
}
function staleText(list) {
  if (!list.length) return "超過 7 天沒動、還沒併的：沒有";
  const ahead = new Map(rows(git(["for-each-ref", "--no-merged=origin/main", "--format=%(refname:short) %(ahead-behind:origin/main)", "refs/heads"], ROOT)).map(l => l.split(" ")));
  const far = new Set(rows(git(["for-each-ref", "--format=%(refname:short)", "refs/remotes/origin"], ROOT)).map(x => x.replace(/^origin\//, "")));
  return `超過 7 天沒動、還沒併的 ${list.length} 個（只列出來，不會刪）：\n` + list.map(x => `  ${new Date(x.commit).toISOString().slice(5, 10)} ${x.name}｜${x.say}\n        ${[x.merged ? "已經併了" : `多 ${ahead.get(x.name) || "?"} 個提交`, prs().shut[x.name] ? `PR ${prs().shut[x.name]} 關掉沒併` : "", far.has(x.name) ? "GitHub 上也有" : "只有這台電腦有", x.dir ? "副本 " + x.dir : "", x.left ? `有 ${x.left} 個檔沒提交` : ""].filter(Boolean).join("，")}`).join("\n");
}
// 同時只跑一份。鎖的人已經不在、或鎖了十分鐘以上，就當成沒關好
const LOCK = path.join(COMMON, "wt_clean.lock");
function lock(file = LOCK) {
  for (let n = 0; n < 2; n++) {
    try { fs.writeFileSync(file, String(process.pid), { flag: "wx" }); process.on("exit", () => { try { fs.unlinkSync(file); } catch (e) { /* 已經沒了 */ } }); return true; } catch (e) { if (e.code !== "EEXIST") throw e; }
    let pid = 0; try { pid = +fs.readFileSync(file, "utf8"); } catch (e) { /* 剛好刪掉 */ }
    if (pid && alive(pid) && Date.now() - mtime(file) < 600e3) return false;
    try { fs.unlinkSync(file); } catch (e) { /* 別人先清掉了 */ }
  }
  return false;
}
const DONE = path.join(COMMON, "wt_clean.log");
function note(list) { // 只留最後 500 行
  if (!list.length) return; let old = []; try { old = fs.readFileSync(DONE, "utf8").split("\n").filter(Boolean); } catch (e) { /* 第一次 */ }
  const at = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16).split("T").join(" "); fs.writeFileSync(DONE, old.concat(list.map(x => `${at} ${x}`)).slice(-500).join("\n") + "\n");
}
function main() {
  if (doIt && !lock()) return log("已經有一份在收，這次不跑");
  fetchMain();
  let snap = snapshot(); const p = plan(snap);
  log(`可以刪：worktree ${p.remove.length} 個、殘留資料夾 ${p.leftover.length} 個；保留 ${p.kept.length} 個`);
  if (!doIt) {
    p.remove.concat(p.leftover).forEach(n => log("  " + n + (p.move.has(n) ? `（先搬走 ${p.move.get(n).join("、")}）` : "")));
    p.kept.filter(n => n.includes("（")).forEach(n => log("  保留 " + n)); // 寫得出原因的才列；session 的不列
    const removing = new Set(p.remove.map(d => snap.trees.get(same(d)).branch)), heads = mergedHeads();
    const bp = branchPlan(snap.branches, { inUse: new Set([...branchesInUse(snap)].filter(b => !removing.has(b))), heads });
    log(`本機分支可以刪 ${bp.remove.length} 個、保留 ${bp.kept.length} 個`);
    bp.remove.slice(0, 20).forEach(n => log("  " + n)); if (bp.remove.length > 20) log(`  …還有 ${bp.remove.length - 20} 個`);
    log(staleText(stalePlan(snap, { heads, dirty: d => rows(git(["status", "--porcelain"], d)).length })));
    const far = farPlan(farSnapshot(), { inUse: branchesInUse(snap), heads, same: nothingNew }), pr = prRefs();
    log(`GitHub 上的分支可以刪 ${far.remove.length} 個、審查時抓的 PR ${pr.length} 個`); far.remove.forEach(b => log("  " + b.name)); log(farText(far.ask));
    let last = ""; try { last = rows({ stdout: fs.readFileSync(DONE, "utf8") }).pop().slice(0, 16); } catch (e) { /* 還沒收過 */ }
    log(last ? `上一次收掉東西：${last}（收了什麼看 ${DONE}）` : "還沒有自己收過的紀錄");
    return log(stuckText(p.stuck));
  }
  if (git(["config", "--local", "--get", "core.fsmonitor"], ROOT).stdout.trim() !== "false") git(["config", "--local", "core.fsmonitor", "false"], ROOT); // 11-21：不要每個 worktree 都起壹個監看
  const did = [];
  const day = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  for (const d of p.remove) {
    try {
      const m = moveOut(d, p.move.get(d) || [], path.join(BOX, "工作副本留下的", `${day}_${path.basename(d)}`));
      if (m.n) did.push(`搬走 ${d}：${p.move.get(d).join("、")}（${m.n} 個檔，${m.bytes} 位元組）→ ${m.dest}`);
    } catch (e) { log("先不收 " + d + "：" + e.message); did.push(`沒收 ${d}：${e.message}`); continue; }
    try { dropLinks(d); } catch (e) { log("先不收 " + d + "：" + e.message); continue; } // 依賴的連結先拿掉，免得刪到主資料夾的依賴本體
    if ((git(["fsmonitor--daemon", "stop"], d), git(["worktree", "remove", d], ROOT)).status === 0) { did.push("副本 " + d); continue; }
    log("收不掉 " + d); if (fs.existsSync(path.join(d, ".git"))) try { setUp(ROOT, d); } catch (e) { /* 主資料夾沒有依賴 */ } // 有人剛好在用：依賴接回去
  }
  for (const d of p.leftover) { try { dropLinks(d); fs.rmSync(d, { recursive: true, force: true }); did.push("殘留資料夾 " + d); } catch (e) { log("刪不掉 " + d + "：" + e.message); } }
  git(["worktree", "prune"], ROOT);
  log(`刪了 ${did.filter(x => /^(副本|殘留資料夾) /.test(x)).length} 個`);
  // 本機分支：工作副本收掉之後再算一次「在用」；squash 合併的 git 不認，所以用 -D
  snap = snapshot(); const bp = branchPlan(snap.branches, { inUse: branchesInUse(snap), heads: mergedHeads() }), tip = new Map(snap.branches.map(b => [b.name, b.tip])), n = did.length;
  for (const b of bp.remove) if (git(["branch", "-D", b], ROOT).status === 0) did.push(`分支 ${b} ${tip.get(b)}`);
  log(`本機分支刪了 ${did.length - n} 個（保留 ${bp.kept.length} 個）`);
  const far = farPlan(farSnapshot(), { inUse: branchesInUse(snap), heads: mergedHeads(), same: nothingNew }), m = did.length;
  for (const b of far.remove) if (dropFar(b)) did.push(`GitHub 上的分支 ${b.name} ${b.tip}`); else log("刪不掉 GitHub 上的 " + b.name + "：剛剛有人推過，或連不上");
  for (const x of prRefs()) if (git(["update-ref", "-d", x.ref, x.tip], ROOT).status === 0) did.push(`審查時抓的 ${x.ref} ${x.tip}`);
  note(did); log(`GitHub 上的分支和審查時抓的 PR 刪了 ${did.length - m} 個`); log(farText(far.ask)); log(stuckText(p.stuck));
}
if (require.main === module) main();
module.exports = { moveOut, farPlan, dropFar, nothingNew, plan, readStatus, SESSION, branchPlan, isMerged, DIRS, morePrs, stalePlan, lock };
