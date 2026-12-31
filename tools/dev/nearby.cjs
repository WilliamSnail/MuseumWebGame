// 這台電腦上誰正在改哪裡：看每個工作副本，還沒推、還沒開 PR 的也看得到（翊文 12-23：「看一下流程，為什麼剛剛撞再一起都沒發現要修一下」）。
// 為什麼：12-23 兩個 session 同時改賭場的 4 支檔，沒有人知道。npm run team 那時只看 GitHub 的 PR，可是大家做到上線才開 PR，中間好幾個小時互相看不到。
//   npm run team                       會列出這台電腦上正在改的，和跟我改到同一個檔的
//   npm run team -- --who 賭場          派工作、開工之前先問：誰正在改這裡
//   npm run wt -- --name x --branch claude/x --where 賭場    開工就登記；還沒改任何檔，別人也查得到。有人在改會馬上說
//   node tools/dev/nearby.cjs --json   給別的程式讀
// 哪個副本是誰開的，記在那個副本自己的 git 資料夾（museum.json，不進 repo）：各寫各的不會互相蓋掉，副本收掉就跟著不見。別台電腦的看 PR（team.cjs）。
const fs = require("fs"), path = require("path"), { execFile, spawnSync } = require("./child.cjs");
const ROOT = path.join(__dirname, "..", ".."), DAY = 86400000, OLD = 3 * DAY, AT_ONCE = 12;
// 不提醒的：合併時程式會自己處理的（清單讀 merge_main.cjs，不另外抄）、一則一檔的日誌和公告、大家都在寫的未來更新
const SKIP = /^docs\/維護日誌\/|^docs\/未來更新\.md$|^docs\/進度\/|^\.claude\/|^content\/notices\//;
const common = f => SKIP.test(f) || require("../release/merge_main.cjs").canAuto(f);
const same = (a, b) => path.resolve(a).toLowerCase() === path.resolve(b).toLowerCase();
// --no-optional-locks：只是看，不要去鎖別人的副本（不然他剛好在提交會失敗）
const git = (dir, args) => new Promise(ok => execFile("git", ["--no-optional-locks", "-c", "core.quotepath=off", "-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 26 }, (e, out) => ok(e ? "" : out)));
const gitNow = (dir, args) => { const r = spawnSync("git", ["--no-optional-locks", "-c", "core.quotepath=off", "-C", dir, ...args], { encoding: "utf8", maxBuffer: 1 << 26 }); return r.status === 0 ? r.stdout : ""; };

// ---------- 誰開的 ----------
function noteFile(dir) { try { const m = /^gitdir: (.+)$/m.exec(fs.readFileSync(path.join(dir, ".git"), "utf8")); return m ? path.join(path.resolve(dir, m[1].trim()), "museum.json") : ""; } catch (e) { return ""; } } // 主資料夾的 .git 是資料夾，不登記
const noteOf = dir => { try { return JSON.parse(fs.readFileSync(noteFile(dir), "utf8")); } catch (e) { return {}; } };
// 登記這個副本是誰的、要改哪裡。已經有名字的不蓋掉（別人進來跑一下工具，不會變成他的）
function mark(dir = ROOT, o = {}) {
  try {
    const f = noteFile(dir); if (!f) return; const had = noteOf(dir), who = had.who || o.who || require("./sign.cjs").me().session || "", next = Object.assign({}, had, o, who ? { who } : {});
    if (JSON.stringify(next) !== JSON.stringify(had)) fs.writeFileSync(f, JSON.stringify(next));
  } catch (e) { /* 登記不了不擋別人做事 */ }
}
// 沒登記過的：看他改的維護日誌裡寫的 session
const fromLog = (dir, files) => { for (const f of files.filter(x => x.startsWith("docs/維護日誌/") && x.endsWith(".md"))) { try { const m = /^session: *(.+)$/m.exec(fs.readFileSync(path.join(dir, f), "utf8").slice(0, 600)); if (m) return m[1].trim(); } catch (e) { /* 刪掉的 */ } } return ""; };

// ---------- 掃一遍 ----------
// 正在建立的（git 先鎖住，檔案還沒放完）跳過：不然會變成刪了幾千個檔
const parseTrees = s => s.split(/\r?\n\r?\n/).filter(b => !/^locked initializing/m.test(b)).map(b => ({ dir: (/^worktree (.+)$/m.exec(b) || [])[1], branch: (/^branch refs\/heads\/(.+)$/m.exec(b) || [])[1] || "", head: (/^HEAD (.+)$/m.exec(b) || [])[1] || "" })).filter(x => x.dir && x.branch && x.branch !== "main");
const parseStatus = s => s.split(/\r?\n/).filter(Boolean).map(l => l.slice(3).split(" -> ").pop().split("\"").join("").trim());
// 最後動過的時間。改名的檔內容時間是舊的，所以也看 ctime；刪掉的看資料夾
const mtime = p => { for (const x of [p, path.dirname(p)]) { try { const s = fs.statSync(x); return Math.max(s.mtimeMs, s.ctimeMs); } catch (e) { /* 刪掉了 */ } } return 0; };
const DIFF = ["diff", "--name-only", "--no-renames", "origin/main...HEAD"], STATUS = ["status", "--porcelain", "-uall", "--no-renames"]; // 不認改名：舊名字、新名字都列，別人還在改舊名字的才對得到
const lines = s => s.split(/\r?\n/).filter(Boolean);
// 這個副本改了哪些檔。不能先把 git 印的東西去掉頭尾空白：第一行開頭的空白是欄位，去掉以後檔名會少一個字（team.cjs 以前就是這樣，常常對不到）
const filesOf = (dir = ROOT) => [...new Set(lines(gitNow(dir, DIFF)).concat(parseStatus(gitNow(dir, STATUS))))];
async function scan({ root = ROOT, now = Date.now() } = {}) {
  // 併進 main 的、最後提交的時間，都一次問完：一個副本只要再看一次有沒有還沒提交的（55 個副本 14 秒 → 3 秒）
  const [list, done, refs] = await Promise.all([git(root, ["worktree", "list", "--porcelain"]), git(root, ["branch", "--merged", "origin/main", "--format=%(refname:short)"]), git(root, ["for-each-ref", "--format=%(committerdate:unix) %(refname:short)", "refs/heads"])]);
  const trees = parseTrees(list), merged = new Set(done.split(/\r?\n/)), last = new Map(refs.split(/\r?\n/).map(l => [l.slice(l.indexOf(" ") + 1), +l.split(" ")[0] * 1000])), out = []; let i = 0;
  const one = async t => {
    const [a, b] = await Promise.all([merged.has(t.branch) ? "" : git(t.dir, DIFF), git(t.dir, STATUS)]);
    const loose = parseStatus(b), files = [...new Set(lines(a).concat(loose))].filter(f => !f.startsWith(".claude/")), r = noteOf(t.dir);
    const planned = r.where && (r.head === t.head || !merged.has(t.branch)); // 剛開的、提交過還沒上線的都算。上線了（併進 main、HEAD 也變了）就不再算
    if (!files.length && !planned) return;
    const at = Math.max(a ? last.get(t.branch) || 0 : 0, r.at || 0, ...loose.map(f => mtime(path.join(t.dir, f)))); if (now - at > OLD) return;
    out.push({ dir: t.dir, branch: t.branch, who: r.who || fromLog(t.dir, files), where: planned ? r.where : "", files, at });
  };
  await Promise.all(Array.from({ length: AT_ONCE }, async () => { while (i < trees.length) await one(trees[i++]); }));
  return out.sort((x, y) => y.at - x.at);
}
// 給不能等的程式用（ship、team、wt 都是一步一步跑的）：另開一支掃。掃不了要說看不到（off），不能說成沒有人在改
function scanNow() { const r = spawnSync(process.execPath, [__filename, "--json"], { cwd: ROOT, encoding: "utf8", timeout: 40000, maxBuffer: 1 << 26 }); try { return JSON.parse(r.stdout); } catch (e) { return Object.assign([], { off: true }); } }
const BLIND = "（這次看不到這台電腦上別的工作副本，先傳訊息問一聲）";

// ---------- 撞到了沒 ----------
// git diff -U0 → 每個檔動到舊檔的哪幾行 { 檔: [[從, 到]] }
function hunks(diff) { const o = {}; let f = null; for (const l of diff.split("\n")) { const h = /^@@ -(\d+)(?:,(\d+))? /.exec(l); if (l.startsWith("diff --git ")) f = (/ b\/(.+)$/.exec(l) || [])[1]; else if (h && f) (o[f] = o[f] || []).push([+h[1], +h[1] + Math.max(0, (h[2] === undefined ? 1 : +h[2]) - 1)]); } return o; }
const NEAR = 10, near = (a = [], b = []) => a.some(x => b.some(y => x[0] <= y[1] + NEAR && y[0] <= x[1] + NEAR));
const hunksOf = (dir, files) => { const base = gitNow(dir, ["merge-base", "origin/main", "HEAD"]).trim(); return base ? hunks(gitNow(dir, ["diff", "-U0", "--no-renames", base, "--", ...files])) : {}; };
function clash(mine, list, me) { const m = new Set(mine.filter(f => !common(f))); return list.filter(x => !same(x.dir, me)).map(x => Object.assign({}, x, { same: x.files.filter(f => m.has(f)) })).filter(x => x.same.length); }
const short = (l, n = 5) => l.slice(0, n).map(f => path.posix.basename(f)).join("、") + (l.length > n ? ` 等 ${l.length} 支` : "");
const ago = (at, now = Date.now()) => { const m = Math.max(0, Math.round((now - at) / 60000)); return m < 60 ? `${m} 分鐘前` : m < 1440 ? `${Math.round(m / 60)} 小時前` : `${Math.round(m / 1440)} 天前`; };
const name = x => (x.who ? `${x.who}（${x.branch}）` : x.branch);
const clashText = l => l.map(x => `⚠ ${name(x)} 也在改：${short(x.same)}${x.near && x.near.length ? `。其中 ${short(x.near)} 改到同一段` : ""}`).join("\n");
function warn(mine, me = ROOT, list = scanNow()) {
  if (list.off) return BLIND; const l = clash(mine, list, me); if (!l.length) return "";
  const my = hunksOf(me, [...new Set(l.flatMap(x => x.same))]); l.forEach(x => { const h = hunksOf(x.dir, x.same); x.near = x.same.filter(f => near(my[f], h[f])); });
  return clashText(l) + "\n  先傳訊息跟他說一聲：誰先上線、誰來併（docs/操作/session分工.md「不要互相踩到」）";
}

// ---------- 誰正在改這裡 ----------
// 看登記的地方、分支名字、檔的路徑、檔開頭的說明（每支檔第一段都寫它是做什麼的，所以用中文也找得到）
function headOf(dir, f) { for (const d of [dir, ROOT]) { try { const h = fs.openSync(path.join(d, f), "r"), b = Buffer.alloc(600), n = fs.readSync(h, b, 0, 600, 0); fs.closeSync(h); return b.toString("utf8", 0, n).split("\n").slice(0, 2).join("\n"); } catch (e) { /* 刪掉的看自己這份 */ } } return ""; }
const GAME = /^(web|shared|functions|content)\//; // 檔頭的說明只看遊戲的檔：工具的說明常拿別的地方當例子
// 中文地名 → 路徑裡的字：讀畫面的名字表（art.js 的 NAMES），那裡沒有的補在 MORE。「賭場」找得到 casino/ 裡沒寫「賭場」的檔
const MORE = { bank: "銀行", crate: "地下", coop: "地下" };
function places(word) { let m = ""; try { m = (/const NAMES = \{([^}]*)\}/.exec(fs.readFileSync(path.join(ROOT, "web/src/core/art.js"), "utf8")) || [])[1] || ""; } catch (e) { /* 只用 MORE */ } return [...m.matchAll(/(\w+): "([^"]+)"/g)].map(x => [x[1], x[2]]).concat(Object.entries(MORE)).filter(([, n]) => n.includes(word) || word.includes(n)).map(x => x[0].toLowerCase()); }
function find(word, list, head = headOf) {
  const w = String(word).trim().toLowerCase(), at = places(w), low = s => String(s || "").toLowerCase(), has = s => low(s).includes(w), inPlace = f => at.some(p => new RegExp("(^|[/_.-])" + p).test(low(f)));
  return list.map(x => Object.assign({}, x, { hit: x.files.filter(f => !common(f) && (has(f) || inPlace(f) || (GAME.test(f) && has(head(x.dir, f))))), said: has(x.where) || has(x.branch) || at.some(p => low(x.where).includes(p)) })).filter(x => x.hit.length || x.said).sort((a, b) => b.hit.length - a.hit.length);
}
const findText = (word, l, now) => (l.length ? `「${word}」這裡有 ${l.length} 個分支在改：\n` + l.map(x => `  ${name(x)}｜${x.hit.length ? short(x.hit, 6) : "剛開工，還沒改到檔"}｜${ago(x.at, now)}`).join("\n") + "\n  先傳訊息問一聲，再派工作、再動手。沒寫名字的，看分支名字和檔案猜是誰。" : `「${word}」這裡現在沒有人在改。`);
const listText = (l, me = ROOT, now) => { if (l.off) return BLIND; const o = l.filter(x => !same(x.dir, me)); return o.length ? "這台電腦上正在改的（還沒上線）：\n" + o.map(x => { const f = x.files.filter(y => !common(y)); return `  ${name(x)}｜${x.where ? `要改：${x.where}｜` : ""}${f.length ? short(f, 4) : "只有文件"}｜${ago(x.at, now)}`; }).join("\n") : "這台電腦上沒有別人在改。"; };

module.exports = { clash, clashText, filesOf, find, findText, hunks, listText, mark, near, places, parseStatus, parseTrees, scan, scanNow, warn };
if (require.main === module) scan().then(l => console.log(process.argv.includes("--json") ? JSON.stringify(l) : listText(l, "")));
