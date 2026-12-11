// 整理 session 交接信箱 .claude/交接/（不進 git）。12-11 翊文：「進度資料夾會不會很累需要整理？」「很亂」「照建議」。
//   node tools/dev/handoff_tidy.cjs          只列出來：要搬哪些、為什麼留、哪些檔名沒照「月-日_主題」
//   node tools/dev/handoff_tidy.cjs --do     真的搬（只搬不刪）
//   --days N   幾天沒動算舊（預設 14）   --dir 路徑   指定交接資料夾（預設主資料夾的 .claude/交接）
// 規則照 .claude/交接/README.md：
//   - 頂層超過 N 天沒動的搬進 舊/年-月/（照最後修改的月份）；png、jpg 搬進 舊/截圖/。搬過的記在 舊/搬移紀錄.txt。
//   - 不搬：README.md、舊/、素材原檔資料夾（KEEP），還有 repo 裡有檔案用名字提到的（git grep 找得到檔名；git 出錯也當有提到）。
//   - 「月-日_主題.md」和「月-日_主題_圖/」算同一組，有一個要留就一起留。
//   - 只看進了 git 的檔；還沒 commit 的分支提到的看不到，搬之前先 commit。
//   - 名字跟 舊/ 裡已有的撞到就不搬，列出來給人看。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const KEEP = ["README.md", "舊", "館友證素材", "音效", "銀行配樂", "圖"]; // README 寫的素材原檔：不刪、不搬
const PICS = /\.(png|jpe?g|webp|gif)$/i;
const NAMED = /^\d{2}-\d{2}_/;
const DAY = 86400000;

// 交接資料夾在主資料夾；從工作副本（wt/名字）跑也要找得到
function handoffDir(root = ROOT) {
  const here = path.join(root, ".claude", "交接");
  if (fs.existsSync(here)) return here;
  // wt/名字 → ../../main；.claude/worktrees/名字 → 往上三層就是主資料夾
  for (const c of [path.join(root, "..", "..", "main", ".claude", "交接"), path.join(root, "..", "..", "..", ".claude", "交接")]) if (fs.existsSync(c)) return c;
  return here;
}
// 最後修改時間：資料夾取裡面最新的那個檔
function lastTouch(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  let t = st.mtimeMs;
  for (const n of fs.readdirSync(p)) { try { t = Math.max(t, lastTouch(path.join(p, n))); } catch (e) { /* 讀不到就略過 */ } }
  return t;
}
// repo 裡有沒有檔案用名字提到它（決定紀錄、劇情帳本用路徑指過去的不能搬）
// git grep 結束碼：0 找到、1 沒找到、其他（git 壞了、不在 repo）當成「有提到」，寧可不搬
function mentioned(name, root = ROOT, run = spawnSync) {
  const r = run("git", ["-c", "core.quotepath=false", "grep", "-l", "-F", "--", name], { cwd: root, encoding: "utf8" });
  return r.status !== 1;
}
// 同一組：「月-日_主題.md」和附圖的「月-日_主題_圖/」一起留或一起搬
const groupOf = it => (it.isDir ? it.name : it.name.replace(/\.[^.]+$/, "")).replace(/_圖$/, "");
const ym = ms => { const d = new Date(ms + 8 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };

// 純判斷（測試用）：items = [{ name, touched, isDir }]，回傳每一項要搬去哪或為什麼留
function plan(items, opt) {
  const first = items.map(it => decide(it, opt)), held = new Map();
  first.forEach((x, i) => { if (!x.to && !KEEP.includes(x.name)) held.set(groupOf(items[i]), x.name); });
  return first.map((x, i) => { const g = held.get(groupOf(items[i])); return x.to && g ? { name: x.name, age: x.age, named: x.named, keep: `跟同組的 ${g} 一起留` } : x; });
}
function decide(it, { now, days = 14, isMentioned = () => false, taken = () => false }) {
  {
    const age = Math.floor((now - it.touched) / DAY);
    const r = { name: it.name, age, named: NAMED.test(it.name) || KEEP.includes(it.name) };
    if (KEEP.includes(it.name)) return { ...r, keep: "素材或規則檔" };
    if (age < days) return { ...r, keep: `${age} 天前還動過` };
    if (isMentioned(it.name)) return { ...r, keep: "repo 裡有檔案提到它" };
    const to = !it.isDir && PICS.test(it.name) ? path.posix.join("舊", "截圖", it.name) : path.posix.join("舊", ym(it.touched), it.name);
    if (taken(to)) return { ...r, keep: `舊/ 裡已經有同名的 ${to}` };
    return { ...r, to };
  }
}

// isMentioned 可以換（測試用：測試檔自己會提到假檔名，進了 git 就會被當成「有提到」）
function run({ dir = handoffDir(), now, days = 14, apply = false, log = console.log, isMentioned = n => mentioned(n) } = {}) {
  if (!Number.isFinite(days) || days < 0) { log(`--days 要是 0 以上的數字，收到「${days}」`); return null; }
  if (!fs.existsSync(dir)) { log(`找不到交接資料夾：${dir}`); return null; }
  const items = fs.readdirSync(dir).map(name => { const p = path.join(dir, name); return { name, touched: lastTouch(p), isDir: fs.statSync(p).isDirectory() }; });
  const out = plan(items, { now: now === undefined ? Date.now() : now, days, isMentioned, taken: to => fs.existsSync(path.join(dir, to)) });
  const move = out.filter(x => x.to), keep = out.filter(x => !x.to && x.age >= days && !KEEP.includes(x.name)), odd = out.filter(x => !x.named);
  log(`交接資料夾：${items.length} 項；${days} 天沒動、要搬 ${move.length} 項；舊的但留著 ${keep.length} 項`);
  move.forEach(x => log(`  搬　${x.name}（${x.age} 天）→ ${x.to}`));
  keep.forEach(x => log(`  留　${x.name}（${x.age} 天）：${x.keep}`));
  if (odd.length) { log(`檔名沒照「月-日_主題」的 ${odd.length} 項（新檔請照 README 命名）：`); odd.forEach(x => log(`  ${x.name}`)); }
  if (!apply) { if (move.length) log("只列出來；要搬加 --do"); return out; }
  // 搬一項記一項：中途出錯，已經搬的也查得到去哪了
  let n = 0;
  for (const x of move) {
    const to = path.join(dir, x.to);
    if (fs.existsSync(to)) { log(`  跳過　${x.name}：${x.to} 剛剛出現同名的`); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(path.join(dir, x.name), to);
    fs.appendFileSync(path.join(dir, "舊", "搬移紀錄.txt"), `${x.name}\t${x.to}\n`);
    n++;
  }
  log(`搬好了 ${n} 項，記在 舊/搬移紀錄.txt`);
  return out;
}

module.exports = { plan, run, handoffDir, mentioned, KEEP };

if (require.main === module) {
  const a = process.argv, i = a.indexOf("--days"), d = a.indexOf("--dir");
  const days = i > 0 ? (a[i + 1] === undefined || a[i + 1] === "" ? NaN : Number(a[i + 1])) : 14;
  const r = run({ apply: a.includes("--do"), days, dir: d > 0 ? a[d + 1] : undefined });
  if (r === null) process.exitCode = 1;
}
