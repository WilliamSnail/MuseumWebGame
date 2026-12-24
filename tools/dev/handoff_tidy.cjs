// 整理 session 交接資料夾 .claude/交接/（不進 git），也找得到搬走的檔。12-24 翊文：「交接完成的有沒有分類好啊，會不會整個資料夾太亂」
//   npm run handoff:tidy                列出要搬哪些、為什麼留（只看不動）
//   npm run handoff:tidy -- --do        真的搬（只搬不刪）
//   npm run handoff:tidy -- --find 名字  那個檔現在在哪
//   npm run handoff:tidy -- --big       列出大的資料夾和檔（要不要刪由翊文決定，這支不刪）
//   --days N 幾天沒動算舊（預設 3）   --dir 路徑 指定資料夾（預設主資料夾的 .claude/交接）
// 放法：還在做的放 交接/地方/，做完的搬進 交接/舊/年-月/地方/。地方＝ owners.cjs 的那幾組，認不出來的放 其他/。
// 開工（npm run wt）會順便搬一次（auto），只印一行，搬壞了不擋開工。
// 不搬：README.md、留著.txt 裡寫的（還要用很久的，一行一個名字）、素材原檔資料夾（KEEP）、程式／content／規劃／決定／操作文件用名字提到的。
//   只有維護日誌提到的可以搬（日誌是紀錄，靠搬移紀錄找得到）。
// 「月-日_主題.md」和「月-日_主題_圖/」算同一組，有一個要留就一起留。只看進了 git 的檔，搬之前先 commit。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs");
const { GROUPS, ownerOf } = require("./owners.cjs");
const ROOT = path.join(__dirname, "..", "..");
const HOLD = "留著.txt";
const KEEP = ["README.md", HOLD, "舊", "館友證素材", "音效", "銀行配樂", "圖"]; // README 寫的素材原檔：不刪、不搬
const OTHER = "其他", PLACES = [...GROUPS.map(g => g.name), OTHER], DAYS = 3;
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
// 哪幾個名字被 repo 提到（維護日誌不算）。一次 git grep 問完；git 出錯當全部都有提到，寧可不搬
function mentionedSet(names, root = ROOT, run = spawnSync) {
  if (!names.length) return new Set();
  const r = run("git", ["-c", "core.quotepath=false", "grep", "-h", "-I", "-F", "-f", "-", "--", ".", ":!docs/維護日誌"], { cwd: root, encoding: "utf8", input: names.join("\n") + "\n", maxBuffer: 1 << 26 });
  if (r.status === 1) return new Set();
  if (r.status !== 0) return new Set(names);
  return new Set(names.filter(n => r.stdout.includes(n)));
}
// 放哪個地方：名字裡寫了哪個 session 就是它；不然照 owners.cjs 的字看名字和第一行標題
function placeOf(name, head = "") {
  const g = GROUPS.find(x => x.team.some(t => name.includes(t)));
  return g ? g.name : ownerOf(`${name} ${head}`, "") || OTHER;
}
// 同一組：「月-日_主題.md」和附圖的「月-日_主題_圖/」一起留或一起搬
const groupOf = it => (it.isDir ? it.name : it.name.replace(/\.[^.]+$/, "")).replace(/_圖$/, "");
const ym = ms => { const d = new Date(ms + 8 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
const idOf = it => (it.from ? `${it.from}/${it.name}` : it.name);

// 純判斷（測試用）：items = [{ name, touched, isDir, from?: 在哪個地方資料夾, head? }]，回傳每一項要搬去哪或為什麼留
function plan(items, opt) {
  const first = items.map(it => decide(it, opt)), held = new Map();
  first.forEach((x, i) => { if (!x.to && !KEEP.includes(items[i].name)) held.set(groupOf(items[i]), x.name); });
  return first.map((x, i) => { const g = held.get(groupOf(items[i])); return x.to && g ? { name: x.name, age: x.age, named: x.named, keep: `跟同組的 ${g} 一起留` } : x; });
}
function decide(it, { now, days = DAYS, isMentioned = () => false, taken = () => false, hold = new Set() }) {
  const age = Math.floor((now - it.touched) / DAY), r = { name: idOf(it), age, named: NAMED.test(it.name) || KEEP.includes(it.name) };
  if (!it.from && KEEP.includes(it.name)) return { ...r, keep: "素材或規則檔" };
  if (hold.has(it.name)) return { ...r, keep: `寫在 ${HOLD}` };
  if (age < days) return { ...r, keep: `${age} 天前還動過` };
  if (isMentioned(it.name)) return { ...r, keep: "repo 裡有檔案提到它" };
  const to = path.posix.join("舊", ym(it.touched), it.from || placeOf(it.name, it.head), it.name);
  if (taken(to)) return { ...r, keep: `舊/ 裡已經有同名的 ${to}` };
  return { ...r, to };
}
// 檔的第一行（認地方用）
function headOf(p) {
  if (!/\.md$/i.test(p)) return "";
  try { return (fs.readFileSync(p, "utf8").split("\n").find(l => l.trim()) || "").slice(0, 80); } catch (e) { return ""; }
}
// 頂層的項目，加上地方資料夾裡面的
function scan(dir) {
  const read = from => fs.readdirSync(path.join(dir, from)).map(name => {
    try { const p = path.join(dir, from, name), st = fs.statSync(p); return { name, from, touched: lastTouch(p), isDir: st.isDirectory(), head: st.isDirectory() ? "" : headOf(p) }; } catch (e) { return null; }
  }).filter(Boolean);
  const top = read("").filter(it => !(it.isDir && PLACES.includes(it.name)));
  return top.concat(...PLACES.filter(p => fs.existsSync(path.join(dir, p))).map(read));
}

// 留著.txt：# 開頭是說明
function holdList(dir) {
  try { return new Set(fs.readFileSync(path.join(dir, HOLD), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"))); } catch (e) { return new Set(); }
}
// mentioned 可以換（測試用：測試檔自己會提到假檔名，進了 git 就會被當成「有提到」）
function run({ dir = handoffDir(), now, days = DAYS, apply = false, log = console.log, mentioned = n => mentionedSet(n) } = {}) {
  if (!Number.isFinite(days) || days < 0) { log(`--days 要是 0 以上的數字，收到「${days}」`); return null; }
  if (!fs.existsSync(dir)) { log(`找不到交接資料夾：${dir}`); return null; }
  const items = scan(dir), t = now === undefined ? Date.now() : now;
  const held = mentioned(items.filter(it => Math.floor((t - it.touched) / DAY) >= days).map(it => it.name));
  const out = plan(items, { now: t, days, hold: holdList(dir), isMentioned: n => held.has(n), taken: to => fs.existsSync(path.join(dir, to)) });
  const move = out.filter(x => x.to), keep = out.filter(x => !x.to && x.age >= days && !KEEP.includes(x.name)), odd = out.filter(x => !x.named);
  log(`交接資料夾：${items.length} 項；${days} 天沒動、要搬 ${move.length} 項；舊的但留著 ${keep.length} 項`);
  move.forEach(x => log(`  搬　${x.name}（${x.age} 天）→ ${x.to}`));
  keep.forEach(x => log(`  留　${x.name}（${x.age} 天）：${x.keep}`));
  if (odd.length) { log(`檔名沒照「月-日_主題」的 ${odd.length} 項（新檔請照 README 命名）：`); odd.forEach(x => log(`  ${x.name}`)); }
  if (!apply) { if (move.length) log("只列出來；要搬加 --do"); return out; }
  // 搬一項記一項：中途出錯，已經搬的也查得到去哪了。一項搬不動（檔案開著）不影響別項
  out.moved = 0;
  for (const x of move) {
    const to = path.join(dir, x.to);
    if (fs.existsSync(to)) { log(`  跳過　${x.name}：${x.to} 剛剛出現同名的`); continue; }
    try { fs.mkdirSync(path.dirname(to), { recursive: true }); fs.renameSync(path.join(dir, x.name), to); } catch (e) { log(`  跳過　${x.name}：${e.code || e.message}`); continue; }
    fs.appendFileSync(path.join(dir, "舊", "搬移紀錄.txt"), `${x.name}\t${x.to}\n`);
    out.moved++;
  }
  log(`搬好了 ${out.moved} 項，記在 舊/搬移紀錄.txt`);
  return out;
}
// 開工時順便搬（new_worktree.cjs 叫）：只回一行話，沒搬到回空字串；出什麼錯都吞掉，不能擋開工
function auto(opt = {}) {
  try {
    const r = run({ ...opt, apply: true, log: () => {} });
    return r && r.moved ? `交接資料夾：${r.moved} 項舊的搬進 舊/（找檔：npm run handoff:tidy -- --find 名字）` : "";
  } catch (e) { return ""; }
}
// 找檔：名字裡有這幾個字的，現在在哪（含搬走的）
function find(word, dir = handoffDir()) {
  const out = [];
  const walk = (rel, depth) => {
    for (const d of fs.readdirSync(path.join(dir, rel), { withFileTypes: true })) {
      const p = path.posix.join(rel, d.name);
      if (d.name.includes(word)) out.push(d.isDirectory() ? p + "/" : p);
      else if (d.isDirectory() && depth < 4) walk(p, depth + 1);
    }
  };
  if (word && fs.existsSync(dir)) walk("", 0);
  return out;
}
// 大的項目（MB），由大到小
function big(dir = handoffDir(), min = 5) {
  if (!fs.existsSync(dir)) return [];
  const size = p => { try { const st = fs.statSync(p); return st.isDirectory() ? fs.readdirSync(p).reduce((t, n) => t + size(path.join(p, n)), 0) : st.size; } catch (e) { return 0; } };
  const names = scan(dir).map(idOf);
  return names.map(name => ({ name, mb: Math.round(size(path.join(dir, name)) / 1048576) })).filter(x => x.mb >= min).sort((a, b) => b.mb - a.mb);
}

module.exports = { plan, run, auto, find, big, placeOf, handoffDir, mentionedSet, KEEP, PLACES };

if (require.main === module) {
  const a = process.argv, val = k => { const i = a.indexOf(k); return i > 0 ? a[i + 1] : undefined; };
  const dir = val("--dir"), days = a.includes("--days") ? (val("--days") ? Number(val("--days")) : NaN) : DAYS;
  if (a.includes("--find")) { const l = find(val("--find"), dir); console.log(l.length ? l.join("\n") : "找不到。名字打少一點再試。"); process.exitCode = l.length ? 0 : 1; }
  else if (a.includes("--big")) big(dir).forEach(x => console.log(`${String(x.mb).padStart(5)} MB  ${x.name}`));
  else if (run({ apply: a.includes("--do"), days, dir }) === null) process.exitCode = 1;
}
