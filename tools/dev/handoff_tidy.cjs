// 整理 session 交接資料夾 .claude/交接/（不進 git），也找得到搬走的檔。
// 12-24 翊文：「交接完成的有沒有分類好啊」「交接好的可以搬到TO_DELETE嗎?」
//   npm run handoff:tidy                    列出要搬哪些、為什麼留（只看不動）
//   npm run handoff:tidy -- --do            真的搬
//   npm run handoff:tidy -- --now 名字      這件做完了，不等天數現在就搬（收尾時用）；劇情的要加 --story-ok（延伸劇情世界確認過）
//   npm run handoff:tidy -- --find 名字     那個檔現在在哪
//   npm run handoff:tidy -- --big           列出大的資料夾和檔
//   --days N 幾天沒動算做完（預設 7）   --dir 路徑 指定交接資料夾   --out 路徑 指定搬去哪
// 放法：還在做的放 交接/地方/，做完的搬到 to_delete/交接/年-月/地方/（地方＝下面 PLACE_WORDS 那幾個，認不出來放 其他/）。
// 這支只搬不刪。to_delete 裡的翊文隨時會刪，所以擋得緊，下面這些不搬：
//   素材原檔、玩家回報、留著.txt 裡寫的、維護日誌以外的 repo 檔案提到的、AI 記憶提到的、劇情和還沒播的圖（看名字）。
// 「月-日_主題.md」和「月-日_主題_圖/」算同一組，有一個要留就一起留。repo 只看進了 git 的檔，搬之前先 commit。
// 開工（npm run wt）會叫 auto 順便搬，只印一行，搬壞不擋開工。預設關著：交接資料夾裡有「自動搬.txt」才搬（第一次手動搬完、總 session 點頭才放）。
const fs = require("fs"), path = require("path"), os = require("os"), { spawnSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", "..");
const HOLD = "留著.txt", LOG = "搬移紀錄.txt", SWITCH = "自動搬.txt";
const KEEP = ["README.md", HOLD, LOG, SWITCH, "舊", "館友證素材", "音效", "銀行配樂", "圖"]; // README 寫的素材原檔不搬
// 地方：翊文自己打開看得懂的名字。照順序認第一個（帽子、地下在劇情前面：「地下W05」是地下）
const PLACE_WORDS = [
  ["帽子", /帽/], ["地下", /地下|星盤|銅門|解謎/],
  ["劇情", /劇|帳本|導演本|有人|第00張|新地圖|底下那一座|W\d|(?<![圖說明])書(?!館)|旅客|揭發|分鏡|世界|交代人|台詞|歌詞|三幕|試讀|文化部/],
  ["銀行股票", /銀行|基金|股|外匯|匯率|外資|跟單|帶單|留倉|槓桿|集團|理專|財經|稅|借款/],
  ["賭場", /賭場|牌桌|撲克|轉盤|籌碼|融合/], ["圖書館", /圖書館/], ["館友證", /館友證/], ["畫廊", /畫廊|拍賣|一幅畫/],
  ["大廳", /大廳|首頁/], ["手作坊", /手作坊/], ["地圖", /地圖|場景|房間|溫室/],
  ["介面", /介面|版面|頁籤|畫面|動畫|手機|按鈕|樣圖|截圖|美術|貼紙|排版/],
  ["流程工具", /流程|分支|工作副本|資料夾|對帳|檢查|腳本|session|分工|實測|測試|整理|架構|藍圖|規矩/],
];
const OTHER = "其他", PLACES = [...PLACE_WORDS.map(p => p[0]), OTHER], DAYS = 7;
const NAMED = /^\d{2}-\d{2}_/;
const MATERIAL = /素材|原檔|翊文給的/, PLAYER = /玩家|回報|feedback/i;
const STORY = /劇|帳本|週檔|W\d|導演本|第00張|新地圖|底下那一座|三幕|解謎|(?<![圖說明])書(?!館)|分鏡|揭發|有人|旅客|地圖|謎|星盤|銅門|世界觀|克蘇魯|溫室|世界|卷|擴展準則|台詞|歌詞|交代人|角色|story/i;
const DAY = 86400000;

// 交接資料夾在主資料夾；從工作副本（wt/名字）跑也要找得到
function handoffDir(root = ROOT) {
  const here = path.join(root, ".claude", "交接");
  if (fs.existsSync(here)) return here;
  // wt/名字 → ../../main；.claude/worktrees/名字 → 往上三層就是主資料夾
  for (const c of [path.join(root, "..", "..", "main", ".claude", "交接"), path.join(root, "..", "..", "..", ".claude", "交接")]) if (fs.existsSync(c)) return c;
  return here;
}
// 搬去哪：主資料夾叫 main 就放它旁邊的 to_delete/交接，不然放主資料夾的 .claude/to_delete/交接
function trashDir(dir) {
  const root = path.resolve(dir, "..", "..");
  return path.basename(root) === "main" ? path.join(path.dirname(root), "to_delete", "交接") : path.join(root, ".claude", "to_delete", "交接");
}
// 最後修改時間：資料夾取裡面最新的那個檔
function lastTouch(p) {
  const st = fs.statSync(p);
  if (!st.isDirectory()) return st.mtimeMs;
  let t = st.mtimeMs;
  for (const n of fs.readdirSync(p)) { try { t = Math.max(t, lastTouch(path.join(p, n))); } catch (e) { /* 讀不到就略過 */ } }
  return t;
}
// 比對時去掉副檔名（記憶、文件常常只寫檔名不寫 .md）
const stem = n => n.replace(/\.(md|txt|json|html|cjs|png|jpe?g|webp|gif)$/i, "");
// 哪幾個名字被 repo 提到（維護日誌不算）。一次 git grep 問完；git 出錯當全部都有提到，寧可不搬
function mentionedSet(names, root = ROOT, run = spawnSync) {
  if (!names.length) return new Set();
  const r = run("git", ["-c", "core.quotepath=false", "grep", "-h", "-I", "-F", "-f", "-", "--", ".", ":!docs/維護日誌"], { cwd: root, encoding: "utf8", input: names.map(stem).join("\n") + "\n", maxBuffer: 1 << 26 });
  if (r.status === 1) return new Set();
  if (r.status !== 0) return new Set(names);
  return new Set(names.filter(n => r.stdout.includes(stem(n))));
}
// AI 記憶（~/.claude/projects/這個專案*/memory）提到的。讀不到當全部都有提到
function memorySet(names, dir, projects = path.join(os.homedir(), ".claude", "projects")) {
  try { // 讀不到記憶（資料夾沒有、讀壞）就當全部有提到
    const slug = path.resolve(dir, "..", "..", "..").replace(/[^A-Za-z0-9]/g, "-"), texts = [];
    for (const p of fs.readdirSync(projects).filter(n => n.startsWith(slug))) {
      const m = path.join(projects, p, "memory");
      if (fs.existsSync(m)) for (const f of fs.readdirSync(m).filter(f => f.endsWith(".md"))) texts.push(fs.readFileSync(path.join(m, f), "utf8"));
    }
    if (!texts.length) return new Set(names);
    const all = texts.join("\n");
    return new Set(names.filter(n => all.includes(stem(n))));
  } catch (e) { return new Set(names); }
}
// 放哪個地方：先看名字；名字看不出來看內容，哪個地方的字出現最多次就是哪個
function placeOf(name, body = "") {
  const named = PLACE_WORDS.find(p => p[1].test(name));
  if (named) return named[0];
  const top = PLACE_WORDS.map(p => [p[0], (body.match(new RegExp(p[1].source, "g")) || []).length]).sort((a, b) => b[1] - a[1])[0];
  return top[1] ? top[0] : OTHER;
}
// 同一組：「月-日_主題.md」和附圖的「月-日_主題_圖/」一起留或一起搬
const groupOf = it => `${it.from || ""}/${(it.isDir ? it.name : it.name.replace(/\.[^.]+$/, "")).replace(/_圖$/, "")}`;
const ym = ms => { const d = new Date(ms + 8 * 3600000); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`; };
const idOf = it => (it.from ? `${it.from}/${it.name}` : it.name);

// 純判斷（測試用）：items = [{ name, touched, isDir, from?: 在哪個子資料夾, head?, inner?: 裡面的檔名 }]
function plan(items, opt) {
  const first = items.map(it => decide(it, opt)), held = new Map();
  first.forEach((x, i) => { if (!x.to && !KEEP.includes(items[i].name)) held.set(groupOf(items[i]), x.name); });
  return first.map((x, i) => { const g = held.get(groupOf(items[i])); return x.to && g ? { name: x.name, age: x.age, named: x.named, keep: `跟同組的 ${g} 一起留` } : x; });
}
function decide(it, { now, days = DAYS, repo = () => false, memory = () => false, hold = new Set(), taken = () => false, storyOk = false }) {
  const age = Math.floor((now - it.touched) / DAY), r = { name: idOf(it), age, named: NAMED.test(it.name) || KEEP.includes(it.name) };
  const no = keep => ({ ...r, keep }), names = [it.name, ...(it.inner || [])];
  if (!it.from && KEEP.includes(it.name)) return no("素材或規則檔");
  if (hold.has(it.name)) return no(`寫在 ${HOLD}`);
  if (age < days) return no(`${age} 天前還動過`);
  if (names.some(n => MATERIAL.test(n))) return no("素材原檔");
  if (names.some(n => PLAYER.test(n))) return no("玩家回報");
  if (repo(it.name)) return no("repo 裡有檔案提到它");
  if (memory(it.name)) return no("AI 記憶裡有提到它");
  const place = PLACES.includes(path.posix.basename(it.from || "")) ? path.posix.basename(it.from) : placeOf(it.name, it.head);
  if (!storyOk && (place === "劇情" || names.some(n => STORY.test(n)))) return no("劇情的，要延伸劇情世界確認");
  const to = path.posix.join(ym(it.touched), place, it.name);
  if (taken(to)) return no(`to_delete 裡已經有同名的 ${to}`);
  return { ...r, to };
}
// 檔的開頭（認地方用）；資料夾看裡面的檔名
function headOf(p) {
  if (!/\.(md|txt|json|html)$/i.test(p)) return "";
  try { return fs.readFileSync(p, "utf8").slice(0, 3000); } catch (e) { return ""; }
}
function innerNames(p) {
  try { return fs.readdirSync(p, { withFileTypes: true }).flatMap(d => [d.name, ...(d.isDirectory() ? innerNames(path.join(p, d.name)) : [])]); } catch (e) { return []; }
}
// 頂層的項目、地方資料夾裡面的、舊/ 裡面的
function scan(dir) {
  const out = [];
  const read = from => {
    for (const name of fs.readdirSync(path.join(dir, from))) {
      const p = path.join(dir, from, name), rel = path.posix.join(from, name);
      try {
        const isDir = fs.statSync(p).isDirectory();
        if (isDir && !from && (PLACES.includes(name) || name === "舊")) { read(rel); continue; }
        if (isDir && from.startsWith("舊") && (PLACES.includes(name) || name === "截圖" || /^\d{4}-\d{2}$/.test(name))) { read(rel); continue; }
        if (from === "舊" && name === LOG) continue;
        const inner = isDir ? innerNames(p) : [];
        out.push({ name, from, isDir, touched: lastTouch(p), head: isDir ? inner.join("\n") : headOf(p), inner });
      } catch (e) { /* 讀不到就略過 */ }
    }
  };
  read("");
  return out;
}
// 留著.txt：# 開頭是說明
function holdList(dir) {
  try { return new Set(fs.readFileSync(path.join(dir, HOLD), "utf8").split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#"))); } catch (e) { return new Set(); }
}

// repo、memory 可以換（測試用：測試檔自己會提到假檔名）。only：只處理這幾個名字，不看天數
function run({ dir = handoffDir(), out: trash, now, days = DAYS, apply = false, only, storyOk = false, log = console.log, repo = n => mentionedSet(n), memory } = {}) {
  if (!Number.isFinite(days) || days < 0) { log(`--days 要是 0 以上的數字，收到「${days}」`); return null; }
  if (!fs.existsSync(dir)) { log(`找不到交接資料夾：${dir}`); return null; }
  const to = trash || trashDir(dir), t = now === undefined ? Date.now() : now;
  let items = scan(dir);
  if (only) {
    const missing = only.filter(n => !items.some(it => it.name === n || idOf(it) === n));
    if (missing.length) { log(`交接資料夾裡沒有：${missing.join("、")}`); return null; }
    const wanted = new Set(items.filter(it => only.includes(it.name) || only.includes(idOf(it))).map(groupOf));
    items = items.filter(it => wanted.has(groupOf(it)));
    days = 0;
  }
  const names = items.filter(it => Math.floor((t - it.touched) / DAY) >= days).map(it => it.name);
  const inRepo = repo(names), inMemory = (memory || (n => memorySet(n, dir)))(names);
  const res = plan(items, { now: t, days, storyOk, hold: holdList(dir), repo: n => inRepo.has(n), memory: n => inMemory.has(n), taken: x => fs.existsSync(path.join(to, x)) });
  const move = res.filter(x => x.to), keep = res.filter(x => !x.to && x.age >= days && !KEEP.includes(x.name)), odd = res.filter(x => !x.named && !x.name.startsWith("舊/"));
  log(`交接資料夾：${items.length} 項；${days} 天沒動、要搬 ${move.length} 項；舊的但留著 ${keep.length} 項`);
  move.forEach(x => log(`  搬　${x.name}（${x.age} 天）→ ${x.to}`));
  keep.forEach(x => log(`  留　${x.name}（${x.age} 天）：${x.keep}`));
  if (odd.length && !only) { log(`檔名沒照「月-日_主題」的 ${odd.length} 項（新檔請照 README 命名）：`); odd.forEach(x => log(`  ${x.name}`)); }
  res.moved = 0;
  if (!apply) { if (move.length) log("只列出來；要搬加 --do"); return res; }
  fs.mkdirSync(to, { recursive: true });
  // 舊的搬移紀錄搬到交接資料夾頂層，找檔看得到
  const oldLog = path.join(dir, "舊", LOG), newLog = path.join(dir, LOG);
  if (fs.existsSync(oldLog) && !fs.existsSync(newLog)) fs.renameSync(oldLog, newLog);
  // 搬一項記一項：中途出錯，已經搬的也查得到去哪了。一項搬不動（檔案開著）不影響別項
  for (const x of move) {
    const dest = path.join(to, x.to);
    if (fs.existsSync(dest)) { log(`  跳過　${x.name}：${x.to} 剛剛出現同名的`); continue; }
    try { fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.renameSync(path.join(dir, x.name), dest); } catch (e) { log(`  跳過　${x.name}：${e.code || e.message}`); continue; }
    fs.appendFileSync(newLog, `${x.name}\tto_delete/交接/${x.to}\n`);
    res.moved++;
  }
  log(`搬好了 ${res.moved} 項到 ${to}，記在 ${LOG}`);
  return res;
}
// 開工時順便搬（new_worktree.cjs 叫）：只回一行話，沒搬到回空字串；出什麼錯都吞掉，不能擋開工
function auto(opt = {}) {
  try {
    const dir = opt.dir || handoffDir(), to = opt.out || trashDir(dir);
    if (!fs.existsSync(path.join(dir, SWITCH))) return ""; // 預設關著
    const r = run({ ...opt, dir, out: to, apply: true, log: () => {} });
    return r && r.moved ? `交接資料夾：${r.moved} 項做完的搬到 to_delete/交接/（找檔：npm run handoff:tidy -- --find 名字）` : "";
  } catch (e) { return ""; }
}
// 找檔：名字裡有這幾個字的，現在在哪（含搬走的）
function find(word, dir = handoffDir(), trash = trashDir(dir)) {
  const out = [];
  const walk = (base, label, rel, depth) => {
    for (const d of fs.readdirSync(path.join(base, rel), { withFileTypes: true })) {
      const p = path.posix.join(rel, d.name);
      if (d.name.includes(word)) out.push(label + p + (d.isDirectory() ? "/" : ""));
      else if (d.isDirectory() && depth < 4) walk(base, label, p, depth + 1);
    }
  };
  if (word) for (const [base, label] of [[dir, ""], [trash, "to_delete/交接/"]]) if (fs.existsSync(base)) walk(base, label, "", 0);
  return out;
}
// 大的項目（MB），由大到小
function big(dir = handoffDir(), min = 5) {
  if (!fs.existsSync(dir)) return [];
  const size = p => { try { const st = fs.statSync(p); return st.isDirectory() ? fs.readdirSync(p).reduce((t, n) => t + size(path.join(p, n)), 0) : st.size; } catch (e) { return 0; } };
  return scan(dir).map(idOf).map(name => ({ name, mb: Math.round(size(path.join(dir, name)) / 1048576) })).filter(x => x.mb >= min).sort((a, b) => b.mb - a.mb);
}

module.exports = { plan, run, auto, find, big, placeOf, handoffDir, trashDir, mentionedSet, memorySet, KEEP, PLACES };

if (require.main === module) {
  const a = process.argv, val = k => { const i = a.indexOf(k); return i > 0 ? a[i + 1] : undefined; };
  const dir = val("--dir"), days = a.includes("--days") ? (val("--days") ? Number(val("--days")) : NaN) : DAYS;
  const now = a.flatMap((x, i) => (x === "--now" && a[i + 1] ? [a[i + 1]] : []));
  if (a.includes("--find")) { const l = find(val("--find"), dir); console.log(l.length ? l.join("\n") : "找不到。名字打少一點再試。"); process.exitCode = l.length ? 0 : 1; }
  else if (a.includes("--big")) big(dir).forEach(x => console.log(`${String(x.mb).padStart(5)} MB  ${x.name}`));
  else if (a.includes("--now") && !now.length) { console.log("--now 後面要寫名字"); process.exitCode = 1; }
  else {
    const r = run({ apply: now.length > 0 || a.includes("--do"), only: now.length ? now : undefined, storyOk: now.length > 0 && a.includes("--story-ok"), days, dir, out: val("--out") });
    if (r === null) process.exitCode = 1;
  }
}
