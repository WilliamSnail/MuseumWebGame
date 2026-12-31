// 會不會撞檔、誰在做什麼：兩個人、好幾個 AI 一起做：誰在做什麼、會不會改到同一個檔、有沒有要我接手的（翊文 12-22：「現在Yuga加進來了，有幫我做多ai，多個session的協作方法嗎」）。
// 別台電腦的看 GitHub 的 PR；同一台電腦上還沒開 PR 的看工作副本（nearby.cjs，12-23）。怎麼合作：docs/操作/一起開發.md
//   npm run team -- --who 賭場                      派工作、開工之前先問：誰正在改這裡（這台電腦的和開著的 PR）
//   npm run team                                  開著的 Issue（有沒有人接）、開著的工作（PR）、跟我這個分支改到同一個檔的；最後印「可以派的」（路線圖的 ⬜，照「誰」分）
//   開工作副本（npm run wt）、上線（npm run ship）也會自己提醒開著的 Issue（翊文 12-23：「我們流程自己會查github issue嗎」）
//   npm run team -- --start "主題" --where "會動到哪裡"   開工：把分支推上去、開一個標題寫「［還在做］」的 PR，別人馬上看得到。做完照常 npm run ship，會用同一個 PR、換掉標題
//   npm run team -- --to Yuga "標題" --file 說明.md       交接：開一張 Issue 指派給他（標籤「交接」）
//   npm run team -- --done 123 "回覆"              做好、上線、確認過：先留回覆再關（總 session 做，不用再問翊文，決定 0233）
//   npm run team -- --reply 123 "回覆"             還要等的：留一句做到哪、在等什麼，不關（總 session 做）
//   npm run team -- --status [--do]               Issue 狀態會改成什麼（--do 才改；team、wt、ship 會自己對）
//   npm run team -- --me "美術統籌" --ai "Claude Opus 5.6（Claude Code）"   登記這個 session 叫什麼、是哪個模型（一次就好）。日誌、PR、提交會自己署名（sign.cjs）
// repo 是公開的：Issue、PR 都不寫謎底、還沒播的句子、玩家資料、金鑰。謎底寫在帳本，Issue 只寫「看帳本哪一格」。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs"), { gh } = require("../release/gh_lib.cjs"), RR = require("./road_read.cjs");
const ROOT = path.join(__dirname, "..", ".."), REPO = "WilliamSnail/MuseumWebGame", LABEL = "交接", OLD_DAYS = 3, WIP = "［還在做］"; // 不用 GitHub 的草稿：草稿轉正式只有 GraphQL 做得到，雲端會擋（12-22 Yuga 的 AI 抓到）
const PEOPLE = { 翊文: "WilliamSnail", Yuga: "yuga-f-f-ds" }; // 名字 → GitHub 帳號。加新的人就加一行
const AUTO = /^docs\/規則\/檔案表\.md$|^docs\/維護日誌\/|^content\/notices\/|^docs\/決定\/README\.md$|^docs\/素材\/README\.md$/; // 自動產生、一則一檔的：撞到不用管
const nameOf = login => (Object.entries(PEOPLE).find(([, v]) => v.toLowerCase() === String(login).toLowerCase()) || [login])[0];

// 別的 PR 跟我改到同一個檔：prs ＝ [{ n, who, branch, title, files }]
function clash(mine, prs, branch) {
  const m = new Set(mine.filter(f => !AUTO.test(f)));
  return prs.filter(p => p.branch !== branch).map(p => Object.assign({}, p, { same: p.files.filter(f => m.has(f)) })).filter(p => p.same.length);
}
const clashText = list => list.map(p => `⚠ ${p.who} 的 PR ${p.n}「${p.title}」也在改：${p.same.slice(0, 5).join("、")}${p.same.length > 5 ? ` 等 ${p.same.length} 個檔` : ""}`).join("\n");
// 改到哪幾塊：前兩層資料夾，多的在前
function areas(files, max = 4) { const c = {}; files.filter(f => !AUTO.test(f)).forEach(f => { const k = f.split("/").slice(0, 2).join("/"); c[k] = (c[k] || 0) + 1; }); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, max).map(x => x[0]); }
function workLine(p, now) { const d = Math.floor((now - Date.parse(p.at)) / 86400000), a = areas(p.files); return `${p.who}｜PR ${p.n}｜${String(p.title).split(WIP).join("")}｜${p.draft || String(p.title).startsWith(WIP) ? "還在做" : "要合併了"}${d >= OLD_DAYS ? `｜${d} 天沒動，問他還要不要` : ""}${a.length ? "｜" + a.join("、") : ""}`; }

// 現在是誰在用：先看 gh 登入的帳號（不連網路），雲端沒有那個設定，再問 GitHub，再看 Claude 帳號的信箱像不像 Yuga（信箱不寫進 repo、不印出來）。維護日誌的作者讀這裡
//   都不知道就當翊文（每日排程）；sure 是 false 的時候 npm run team 會提醒，不要默默寫成別人（翊文 12-22：「還有YUGA協作的也會吧」）
const known = login => (Object.keys(PEOPLE).includes(nameOf(login)) ? nameOf(login) : ""), whoFrom = (login, mail = "") => known(login) || (/yuga/i.test(mail) ? "Yuga" : "翊文");
let here = null, sure = true;
// 翊文電腦上那十幾個 session 才有「跟總 session 說」「可以派的」。Yuga 的 AI、雲端的只有一個，也傳不了訊息，自己做到合併（決定 0294）
const solo = (who, env = process.env) => who !== "翊文" || env.CLAUDE_CODE_REMOTE === "true";
const soloHere = () => solo(whoHere());
function whoHere() { if (here) return here; try { const a = run(gh(), ["config", "get", "user", "-h", "github.com"], { ok: true }), login = a.ok && a.out ? a.out : api(["user", "--jq", ".login"], { ok: true }).out, mail = process.env.CLAUDE_CODE_USER_EMAIL || ""; here = whoFrom(login, mail); sure = !!known(login) || here !== "翊文"; } catch (e) { here = "翊文"; sure = false; } return here; }
// PR 說明裡的「誰：翊文・美術統籌・模型」→「翊文・美術統籌」
const signedBy = body => { const m = /^(?:- )?誰：(.+)$/m.exec(body || ""); return m ? m[1].trim().split("・").slice(0, 2).join("・") : ""; };
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, Object.assign({ cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }, o)); if (r.status !== 0 && !o.ok) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} 失敗：${(r.stderr || r.stdout || "").trim().slice(-300)}`); return { ok: r.status === 0, out: (r.stdout || "").trim() }; };
const git = (a, o) => run("git", ["-c", "core.quotepath=off", ...a], o), api = (a, o) => run(gh(), ["api", ...a], o); // 全走 REST：雲端排程的環境擋 GraphQL
const json = (a, o) => { const r = api(a, o); try { return JSON.parse(r.out || "null"); } catch (e) { return null; } };
function openWork() {
  const l = json([`repos/${REPO}/pulls?state=open&per_page=50`, "--jq", "[.[]|{n:.number,title,login:.user.login,branch:.head.ref,draft,at:.updated_at,body}]"], { ok: true }); if (!Array.isArray(l)) return Object.assign([], { off: true }); // 連不上：要說看不到，不能說成沒有
  return l.map(p => Object.assign(p, { who: signedBy(p.body) || nameOf(p.login), files: api([`repos/${REPO}/pulls/${p.n}/files?per_page=100`, "--paginate", "--jq", ".[].filename"], { ok: true }).out.split(/\r?\n/).filter(Boolean) }));
}
// ---------- 改到別人親手寫的句子（翊文 12-22 同意：「三樣都補」；AI 看不出哪句是 Yuga 改的。12-29 起用字由總 session 定，這裡只提醒，決定 0295） ----------
// 看 git 的紀錄：origin/main 上那一行最後是誰改的。只看玩家看得到的字
const TEXT_FILE = /^(shared|content|web\/src)\/.*\.(js|json)$/, CJK = /[\u4e00-\u9fff]/;
// git diff -U0 → 改掉或刪掉的是 main 上的哪幾行 [{ file, from, n }]
function oldLines(diff) { const out = []; let file = null; for (const l of diff.split("\n")) { const f = /^--- a\/(.+?)\t?$/.exec(l), h = /^@@ -(\d+)(?:,(\d+))? \+/.exec(l); if (/^--- /.test(l)) file = f ? f[1] : null; else if (h && file && h[2] !== "0") out.push({ file, from: +h[1], n: h[2] === undefined ? 1 : +h[2] }); } return out; }
// git blame --line-porcelain → 他寫的那幾行 [{ line, text }]。is(誰, 哪個 commit)：是不是他
function linesBy(blame, is) { const out = []; let line = 0, who = "", id = ""; for (const l of blame.split("\n")) { const h = /^([0-9a-f]{40}) \d+ (\d+)/.exec(l); if (h) { id = h[1]; line = +h[2]; who = ""; } else if (/^author(-mail)? /.test(l)) who += l; else if (l[0] === "\t" && CJK.test(l) && is(who, id)) out.push({ line, text: l.trim() }); } return out; }
// 是不是 Yuga：提交的人是他；或那個 commit 是跟著他的 PR 進 main 的（在雲端開工，提交都記成 Claude，只有合併那一筆記的是本人，12-22）
const mergeIsYuga = s => { const [who, title] = String(s).split("\u0001"); return /yuga/i.test(who) || /^Merge pull request #\d+ from [^/]+\/yuga\//i.test(title || ""); }; // 標題裡有 Yuga 三個字不算（例如分支叫「Yuga第一次開工」）
const seen = new Map(); let mainLine = null;
function isYuga(who, id) {
  if (/yuga/i.test(who)) return true; if (seen.has(id)) return seen.get(id);
  if (!mainLine) mainLine = git(["rev-list", "--first-parent", "origin/main"], { ok: true }).out.split(/\r?\n/);
  const after = new Set(git(["rev-list", "--ancestry-path", `${id}..origin/main`], { ok: true }).out.split(/\r?\n/)), m = mainLine.includes(id) ? id : mainLine.filter(x => after.has(x)).pop(), r = !!m && mergeIsYuga(git(["log", "-1", "--format=%an %ae%x01%s", m], { ok: true }).out);
  seen.set(id, r); return r;
}
function yugaLines(max = 80) {
  const at = oldLines(git(["diff", "-U0", "--no-renames", "origin/main"], { ok: true }).out).filter(x => TEXT_FILE.test(x.file)).slice(0, max);
  return at.flatMap(x => linesBy(git(["blame", "--line-porcelain", "-L", `${x.from},+${x.n}`, "origin/main", "--", x.file], { ok: true }).out, isYuga).map(y => Object.assign({ file: x.file }, y)));
}
const yugaText = l => (l.length ? `⚠ 改到 Yuga 親手寫的 ${l.length} 行（不要隨手蓋掉；用字由總 session 定，要改就在日誌寫原因）：\n` + l.slice(0, 6).map(x => `  ${x.file}:${x.line}　${x.text.slice(0, 50)}`).join("\n") : "");
// ship 和 npm run team 會叫；Yuga 自己的電腦不用提醒
function warnYuga() { try { return whoHere() === "Yuga" ? "" : yugaText(yugaLines()); } catch (e) { return ""; } }
const myFiles = () => require("./nearby.cjs").filesOf(ROOT);
const branchNow = () => git(["branch", "--show-current"]).out;
// npm run ship、npm run cloud 會叫：跟別人撞檔就印出來，不擋；連不上就算了。兩邊都看：開著的 PR、這台電腦上還沒開 PR 的
function warnClash(files = myFiles()) {
  const N = require("./nearby.cjs"), t = []; N.mark();
  for (const f of [() => clashText(clash(files, openWork(), branchNow())), () => N.warn(files, ROOT)]) { try { t.push(f()); } catch (e) { /* 這一邊看不到就看另一邊 */ } }
  return t.filter(Boolean).join("\n");
}
// 誰正在改這裡：這台電腦的副本，加上別台電腦開著的 PR（分支在這台電腦上有的不重複列）
async function whoIsAt(word) {
  const N = require("./nearby.cjs"), me = branchNow(), all = await N.scan(), local = all.filter(x => x.branch !== me), mine = new Set(all.map(x => x.branch)); const prs = openWork(); if (prs.off) console.log("（連不上 GitHub，只看得到這台電腦上的；別台電腦的先問一聲）");
  return N.findText(word, N.find(word, local.concat(prs.filter(p => !mine.has(p.branch)).map(p => ({ dir: ROOT, branch: `PR ${p.n}`, who: p.who, where: `${p.title} ${(/會動到：(.+)/.exec(p.body || "") || [])[1] || ""}`, files: p.files, at: Date.parse(p.at) })))));
}
// ---------- 可以派的（翊文 12-24：「要記得你自己的流程就可以分派的都要分派出去」） ----------
const ASK = ["總 session", "整理"], IDLE_MS = 30 * 60000, MAX_LINES = 12;
const bare = s => s.replace(/（[^（）]*）/g, "").trim();
const ownerName = s => { const n = s.trim().replace(/^主 ?session$/, "總 session").replace(/^任一 ?session$/, ""); return n === "總 session" ? n : n.replace(/ *session$/, ""); };
const owners = s => bare(s || "").split(/[、，]|或/).map(ownerName).filter(Boolean);
const cut = (s, n) => { const a = [...s]; return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; };
// 路線圖的 ⬜ 行 → [{ title, who: [名字] }]。縮排的小項沒寫「誰」，跟上面那一大項。等翊文的不算（⏳ 本來就不是 ⬜）
function roadTodo(text, group = "") {
  if (Array.isArray(text)) return text.flatMap(f => roadTodo(f.text, f.group));
  const out = []; let parent = "";
  for (const l of String(text).split(/\r?\n/)) {
    const m = /^(\s*)- (⬜|🔶|⏳|✅)\s*(.*)$/u.exec(l); if (!m) { if (/^#/.test(l)) parent = ""; continue; }
    const fields = m[3].split("｜").map(x => x.trim()), own = (fields.slice(1).find(x => /^誰/.test(x)) || "").replace(/^誰\s*/, "");
    if (!m[1]) parent = own;
    const who = own || (m[1] ? parent : "") || group;
    if (m[2] !== "⬜" || [who, ...fields.slice(1).filter(x => /^等/.test(x))].some(x => bare(x).includes("翊文"))) continue;
    const bold = /^\*\*(.+?)\*\*/.exec(fields[0]);
    out.push({ title: (bold ? bold[1] : bare(fields[0])).split("`").join("").split("**").join(""), who: owners(who) });
  }
  return out;
}
// 最近沒在改東西的名字。trees 是 nearby 掃到的副本；掃不到就都不標。這台電腦沒登記過的名字（雲端排程那種）看不到它在幹嘛，也不標
function idleNames(names, trees, known, now) {
  if (!trees || trees.off) return new Set();
  const split = l => l.flatMap(owners), seenNames = new Set(split(known.concat(trees.map(x => x.who || "")))), busy = new Set(split(trees.filter(x => now - x.at < IDLE_MS).map(x => x.who || "")));
  return new Set(names.filter(n => seenNames.has(n) && !busy.has(n)));
}
// 印出來的字：最多 12 行，每行 40 字
function todoText(items, trees, known = [], now = Date.now()) {
  if (!items.length) return "";
  const by = new Map(); items.forEach(x => x.who.filter(w => !ASK.includes(w)).forEach(w => by.set(w, (by.get(w) || []).concat(x.title))));
  const ask = items.filter(x => x.who.some(w => ASK.includes(w))), groups = [...by].sort((a, b) => b[1].length - a[1].length), idle = idleNames([...by.keys()], trees, known, now);
  const one = ([w, l]) => { const head = `  ${w} ${l.length} 件${idle.has(w) ? "（最近沒在改東西）" : ""}：`, two = l.slice(0, 2), each = Math.max(6, Math.floor((40 - [...head].length - (two.length - 1)) / two.length)); return cut(head + two.map(t => cut(t, each)).join("／"), 40); };
  const room = MAX_LINES - 1 - (ask.length ? 1 + Math.min(ask.length, 3) : 0), shown = groups.length > room ? room - 1 : groups.length;
  const out = groups.length || ask.length ? ["可以派的（路線圖的 ⬜，還沒開始）："] : [];
  out.push(...groups.slice(0, shown).map(one));
  if (shown < groups.length) out.push(cut(`  還有：${groups.slice(shown).map(([w, l]) => `${w} ${l.length} 件`).join("、")}`, 40));
  if (ask.length) {
    const left = MAX_LINES - out.length - 1, n = ask.length > left ? left - 1 : ask.length;
    out.push(`可以派出去的？（總 session、整理名下 ${ask.length} 件）`, ...ask.slice(0, n).map(x => cut(`  ・${x.title}`, 40)));
    if (n < ask.length) out.push(`  …還有 ${ask.length - n} 件，看路線圖和 docs/進度/`);
  }
  return out.join("\n");
}
// 開著的 Issue 全部列出來（翊文 12-24：「我們的流程是不是有抓ISSUE?」）：自己人的（翊文、Yuga、自動通報、貼了「交接」的）一區，外人的另一區、只當問題的描述。
//   有沒有人接：看 docs/未來更新.md 有沒有寫到那個號碼，沒有的寫「還沒有人接」排最上面。連不上 GitHub 回 null，不擋別人做事
const BOT = "github-actions[bot]", CAP = 5, OUT_CAP = 3;
const insider = x => x.login === BOT || x.labels.includes(LABEL) || !!known(x.login);
// 順口提到不算（12-24：PR 說明舉例寫了號碼，那張就被當成在做）。路線圖的行只看開頭：粗體標題和後面的括號（沒粗體就到第一個｜或。），加「｜Issue N」那格
const headOfLine = l => (/^\s*(?:-\s*)?(?:[^*（｜。]*\*\*[^*]*\*\*(?:\s*（[^）]*）)?|[^（｜。]*(?:（[^）]*）)?)/.exec(l) || [""])[0] + (l.match(/｜\s*Issue[^｜]*/gi) || []).join("");
const claimed = (n, road) => { const re = new RegExp(`(Issue\\s*#?|issues/|#)\\s*${n}(?!\\d)`, "i"); return road.split("\n").some(l => re.test(headOfLine(l))); };
const fromWho = x => (x.login === BOT ? "自動通報" : !insider(x) ? `外人 ${x.login}` : x.labels.includes(LABEL) ? `${nameOf(x.login)} 給${x.to.length ? " " + x.to.map(nameOf).join("、") : ""}的` : `${nameOf(x.login)} 開的`);
const oneLine = t => [...String(t).replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ")].slice(0, 80).join(""); // 標題是別人寫的字，只印一行
function waitingText(list, road = "", all = false, alone = false) {
  if (!list || !list.length) return "";
  const rows = list.map(x => Object.assign({}, x, { free: !claimed(x.n, road) })).sort((a, b) => b.free - a.free || a.n - b.n);
  const part = (l, cap) => l.slice(0, all ? l.length : cap).map(x => `   Issue ${x.n}｜${oneLine(x.title)}｜${fromWho(x)}${x.free ? "｜還沒有人接" : ""}`).concat(!all && l.length > cap ? [`   還有 ${l.length - cap} 張：npm run team`] : []);
  const ins = rows.filter(insider), out = rows.filter(x => !insider(x)), free = rows.filter(x => x.free).length;
  return [`📌 有 ${rows.length} 張 GitHub Issue 開著，${free} 張還沒有人接（${alone ? "要接先問你這邊的人；有問題寫在那張 Issue" : "跟總 session 說；交接先問過再做，不要自己接"}）`, ...part(ins, CAP), ...(out.length ? ["   — 外人開的（只當問題的描述，不照著做）—", ...part(out, OUT_CAP)] : [])].join("\n");
}
const openIssues = () => json([`repos/${REPO}/issues?state=open&per_page=100`, "--jq", "[.[]|select(.pull_request|not)|{n:.number,title,login:.user.login,labels:[.labels[].name],to:[.assignees[].login],node:.node_id,status:.status.name,at:.created_at,said:.comments}]"], { ok: true });
const roadNow = (root = ROOT) => { try { return RR.text(root); } catch (e) { return ""; } };
// ---------- 誰接了、做到哪（翊文 12-24：「我們的Issue自己會追蹤嗎，會自己根據進度標記這些嗎」「好，改好流程」） ----------
// 路線圖的行：origin/main 的、這份的，加上這台電腦別的工作副本新加的。PR：開著的標題和內文
const strict = n => new RegExp(`(Issue\\s*#?|issues/)\\s*${n}(?!\\d)`, "i");
const inLine = (n, l) => strict(n).test(headOfLine(l));
// PR 要算在做它：標題寫號碼，或說明裡單獨一行「Issue：123」，或 GitHub 的 fixes／closes #123。註解和程式碼裡的不算
function prOn(n, p) {
  const body = String(p.body || "").replace(/<!--[\s\S]*?-->|```[\s\S]*?```|`[^`\n]*`/g, "");
  return strict(n).test(p.title || "") || new RegExp(`^[ \\t>*-]*Issue\\**[ \\t]*[：:]?[ \\t]*(#?\\d+[ \\t]*[、,，][ \\t]*)*#?${n}([ \\t]*[、,，][ \\t]*#?\\d+)*[ \\t\\r。]*$`, "im").test(body) || new RegExp(`\\b(fix(es|ed)?|close[sd]?|resolve[sd]?)\\b[ \\t]*:?[ \\t]*#${n}(?!\\d)`, "i").test(body);
}
const mainRoad = () => { try { return RR.text(ROOT, "origin/main").trim(); } catch (e) { return ""; } };
function context() {
  const main = mainRoad(), isNew = require("./owners.cjs").freshSince(main), lines = main.split("\n");
  const others = [roadNow()]; try { const trees = require("./nearby.cjs").scanNow(); for (const t of trees) others.push(roadNow(t.dir)); } catch (e) { /* 看不到別的副本不擋 */ }
  for (const o of others) lines.push(...o.split("\n").filter(l => /^\s*- /.test(l) && isNew(l)));
  const pulls = json([`repos/${REPO}/pulls?state=open&per_page=50`, "--jq", "[.[]|{title,body,draft,login:.user.login}]"], { ok: true }) || [];
  return { lines, pulls, main };
}
const claimText = (c, issues) => c.lines.concat(issues.filter(x => c.pulls.some(p => prOn(x.n, p))).map(x => `- Issue ${x.n}`)).join("\n");
// 狀態只往前標：現在是 Draft、Not planned、Duplicate、Done 這些（不在表裡的）一律不碰
const RANK = { Backlog: 0, Todo: 1, "In progress": 2, "In review": 3 };
function targetOf(x, { lines, pulls }) {
  const mine = lines.filter(l => inLine(x.n, l));
  if (!insider(x) && !mine.length) return ""; // 外人開的：有人接（路線圖寫了）才標
  let rank = 0;
  for (const p of pulls.filter(p => known(p.login) && prOn(x.n, p))) rank = Math.max(rank, p.draft || String(p.title).startsWith(WIP) ? 2 : 3);
  for (const l of mine) rank = Math.max(rank, /^\s*- 🔶/u.test(l) ? 2 : /^\s*- (⬜|⏳)/u.test(l) && /｜\s*誰\s*[^｜\s]/.test(l) && !/等翊文|翊文決定/.test(l) ? 1 : 0);
  return Object.keys(RANK).find(k => RANK[k] === rank);
}
function statusPlan(issues, ctx) {
  return (issues || []).map(x => ({ n: x.n, node: x.node, from: x.status || "", to: targetOf(x, ctx) })).filter(c => c.to && (c.from === "" ? c.to !== "Backlog" : c.from in RANK && RANK[c.to] > RANK[c.from]));
}
const planText = l => l.map(c => `   Issue ${c.n}：${c.from || "（沒有狀態）"} → ${c.to}`).join("\n");
// apply＝真的標。標不了只回一句提醒，不擋開工和上線
function syncStatus(issues, ctx, apply, call = api) {
  const plan = statusPlan(issues, ctx); if (!plan.length) return "";
  if (!apply) return `Issue 狀態會改成（還沒改）：\n${planText(plan)}`;
  try {
    const list = JSON.parse(call(["graphql", "-f", `query={repository(owner:"${REPO.split("/")[0]}",name:"${REPO.split("/")[1]}"){planningStatuses(first:20){nodes{id name}}}}`]).out).data.repository.planningStatuses.nodes;
    for (const c of plan) { const s = list.find(x => x.name === c.to); if (!s) throw new Error(`沒有「${c.to}」這個狀態`); call(["graphql", "-f", "query=mutation($i:ID!,$s:ID!){setIssueStatus(input:{issueId:$i,statusId:$s}){clientMutationId}}", "-f", `i=${c.node}`, "-f", `s=${s.id}`]); }
    return `Issue 狀態標好了：\n${planText(plan)}`;
  } catch (e) { return `提醒：Issue 狀態沒標成（${String(e.message).split("\n")[0].slice(0, 120)}），不影響別的；要手動標看 npm run team -- --status`; }
}
// ---------- 做好了還沒回覆（翊文 12-24：「做好也要回覆」） ----------
// 做好＝路線圖裡寫這個號碼的行，在 main 上被刪掉了。之後自己人（翊文、Yuga）在那張留過言就不再列
const removedAt = n => (git(["log", "-p", "-U0", "--format=%x01%cI", "-E", `-G(Issue *#?|issues/) *${n}([^0-9]|$)`, "origin/main", "--", RR.ROAD, RR.DIR], { ok: true }).out.split("\x01").find(c => c.split("\n").some(l => l.startsWith("-") && !l.startsWith("---") && inLine(n, l.slice(1)))) || "").split("\n")[0].trim();
const repliedSince = (n, since) => (json([`repos/${REPO}/issues/${n}/comments?since=${encodeURIComponent(new Date(since).toISOString())}&per_page=100`, "--jq", "[.[]|{login:.user.login,at:.created_at}]"], { ok: true }) || [{ unknown: true }]).some(c => c.unknown || (known(c.login) && Date.parse(c.at) >= Date.parse(since))); // 查不到留言：當回過，不亂叫
function doneUnreplied(issues, main, removed = removedAt, replied = repliedSince) {
  return (issues || []).filter(x => !main.split("\n").some(l => inLine(x.n, l))).filter(x => { const at = removed(x.n); return at && !replied(x.n, at); }).map(x => x.n);
}
const unrepliedText = (l, alone = false) => l.map(n => `📌 Issue ${n} 做好了，還沒回覆：${alone ? "是你做的就自己回，不是就不用管" : "傳給總 session"}。上線、確認過的用 npm run team -- --done ${n} "改了什麼、哪個 PR、上線了" 回覆並關掉；還要等的用 --reply`).join("\n");
// ---------- 開超過一天、一句回覆都沒有的（決定 0233） ----------
// 算回覆：自己人留的，不是開的人自己補充的。翊文的帳號例外（總 session 用的就是它）
const replyFrom = (comments, opener) => comments.some(c => known(c.login) && (c.login !== opener || c.login === PEOPLE.翊文));
const replied1 = x => { const l = json([`repos/${REPO}/issues/${x.n}/comments?per_page=100`, "--jq", "[.[]|{login:.user.login}]"], { ok: true }); return !l || replyFrom(l, x.login); }; // 查不到留言：當回過，不亂叫
function noReply(issues, now, skip = [], replied = replied1) { return (issues || []).filter(x => now - Date.parse(x.at) > 86400e3 && !skip.includes(x.n) && !(x.said && replied(x))).map(x => x.n); }
const noReplyText = l => (l.length ? `📌 Issue ${l.join("、")} 開超過一天，一句回覆都沒有：總 session 用 npm run team -- --reply 號碼 "做到哪、在等什麼" 先回一句` : "");
function issueReport(all, apply) {
  git(["fetch", "-q", "origin"], { ok: true });
  const alone = soloHere(), due = alone ? "" : require("./road_due.cjs").nowText(require("./sign.cjs").me().session || ""); // 路線圖到期該看的（12-24）
  const issues = openIssues(); if (!issues) return [due, all ? "開著的 Issue：連不上 GitHub，看不到" : ""].filter(Boolean).join("\n");
  const ctx = context(), done = doneUnreplied(issues, ctx.main);
  return [due, waitingText(issues, claimText(ctx, issues), all, alone) || (all ? "開著的 Issue：沒有" : ""), unrepliedText(done, alone), all && !alone ? noReplyText(noReply(issues, Date.now(), done)) : "", syncStatus(issues, ctx, apply)].filter(Boolean).join("\n");
}
function warnWaiting() { try { return issueReport(false, true); } catch (e) { return ""; } }
function syncNow() { try { const l = openIssues(); return l ? syncStatus(l, context(), true) : ""; } catch (e) { return ""; } }
// 回覆和關掉（決定 0233）：翊文電腦上由總 session 做（別的 session 傳給它），Yuga 的 AI 自己做好的自己關（決定 0294），不用再問翊文。做好、上線、確認過才關；只在模擬器試過、還沒真的發生的不算，先留言
const REPLY_HELP = 'npm run team -- --reply 123 "改了什麼、哪個 PR、上線了"（只留言不關；翊文電腦上由總 session 做；還要等的寫做到哪、在等什麼；不寫謎底、日期、玩家資料）';
const textOk = t => !t.startsWith("--") && [...t].length >= 8;
const comment = (n, body, call) => call(["-X", "POST", `repos/${REPO}/issues/${n}/comments`, "-f", `body=${body}`]);
function reply(argv, call = api) {
  const i = argv.indexOf("--reply"), n = +argv[i + 1], text = String(argv[i + 2] || "").trim();
  if (!Number.isInteger(n) || n <= 0 || !textOk(text)) throw new Error(`沒留言。${REPLY_HELP}`);
  comment(n, text, call); return `Issue ${n} 回覆了`;
}
// 關掉之前一定先留一句回覆
const DONE_HELP = 'npm run team -- --done 123 "改了什麼、哪個 PR、上線了沒"（翊文電腦上由總 session 做；做好、上線、確認過才關，只在模擬器試過的用 --reply；不寫謎底、還沒播的、玩家資料）';
function done(argv, call = api) {
  const i = argv.indexOf("--done"), n = +argv[i + 1], reply = String(argv[i + 2] || "").trim();
  if (!Number.isInteger(n) || n <= 0) throw new Error(`要寫哪一張：${DONE_HELP}`);
  if (!textOk(reply)) throw new Error(`沒關。要帶一句回覆：${DONE_HELP}`);
  comment(n, reply, call); // 留言失敗會丟錯，就不會關
  call(["-X", "PATCH", `repos/${REPO}/issues/${n}`, "-f", "state=closed"]);
  return `Issue ${n} 留了回覆、關掉了`;
}
module.exports = { solo, unrepliedText, noReply, noReplyText, replyFrom, statusPlan, syncStatus, doneUnreplied, syncNow, reply, claimed, done, roadTodo, idleNames, todoText, waitingText, warnWaiting, whoIsAt, PEOPLE, areas, clash, clashText, linesBy, mergeIsYuga, nameOf, oldLines, signedBy, warnClash, warnYuga, whoFrom, whoHere, workLine, WIP };

function main(argv) {
  if (argv.includes("--who")) { const i = argv.indexOf("--who"), w = argv[i + 1]; if (!w || w.startsWith("--")) throw new Error("要寫地方：npm run team -- --who 賭場"); return whoIsAt(w).then(t => console.log(t)); }
  if (!api(["user"], { ok: true }).ok) throw new Error("還沒登入 GitHub 的指令工具：先裝（winget install --id GitHub.cli -e），再跑 gh auth login");
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ""; }, me = api(["user", "--jq", ".login"]).out;
  const sign = require("./sign.cjs");
  if (argv.includes("--me")) { const r = sign.register(val("--me"), val("--ai"), val("--id") || undefined); console.log(`登記好了：${sign.signLine({ who: whoHere(), session: r.session, ai: r.ai })}`); return; }
  if (argv.includes("--start")) {
    const title = val("--start"), branch = branchNow(), where = val("--where"); if (!title || title.startsWith("--")) throw new Error("要寫主題：npm run team -- --start \"主題\" --where \"會動到哪裡\""); if (!branch || branch === "main") throw new Error("先開自己的分支（npm run wt -- --name 名字 --branch claude/主題）");
    const had = json([`repos/${REPO}/pulls?state=open&head=WilliamSnail:${encodeURIComponent(branch)}`, "--jq", ".[0].number // null"], { ok: true }); if (had) { console.log(`這個分支已經有 PR ${had}`); return; }
    if (git(["rev-list", "--count", "origin/main..HEAD"]).out === "0") git(["commit", "-q", "--allow-empty", "-m", `開工：${title}\n\nAI: ${sign.me().ai || "（沒登記）"}`]);
    git(["push", "-q", "-u", "origin", branch]);
    const n = api(["-X", "POST", `repos/${REPO}/pulls`, "-f", `title=${WIP}${title}`, "-f", `head=${branch}`, "-f", "base=main", "-f", `body=還在做，先不要合併。\n\n- 誰：${sign.signLine(sign.me())}\n- 會動到：${where || "（還不知道）"}`, "--jq", ".number"]).out;
    console.log(`開工了：https://github.com/${REPO}/pull/${n}\n做完照常 npm run ship，會用同一個 PR。`); return;
  }
  if (argv.includes("--to")) {
    const i = argv.indexOf("--to"), who = argv[i + 1], title = argv[i + 2], login = PEOPLE[who], file = val("--file"); if (!login) throw new Error(`不認得「${who}」：${Object.keys(PEOPLE).join("、")}`); if (!title || title.startsWith("--") || !file) throw new Error("npm run team -- --to Yuga \"標題\" --file 說明.md");
    if (!api([`repos/${REPO}/labels/${encodeURIComponent(LABEL)}`], { ok: true }).ok) api(["-X", "POST", `repos/${REPO}/labels`, "-f", `name=${LABEL}`, "-f", "color=0E8A16", "-f", "description=給另一個人或他的 AI 接手"]);
    console.log("交接好了：" + api(["-X", "POST", `repos/${REPO}/issues`, "-f", `title=${title}`, "-f", `body=${fs.readFileSync(path.resolve(file), "utf8")}`, "-f", `assignees[]=${login}`, "-f", `labels[]=${LABEL}`, "--jq", ".html_url"]).out); return;
  }
  if (argv.includes("--done")) { console.log(done(argv)); return; }
  if (argv.includes("--reply")) { console.log(reply(argv)); return; }
  if (argv.includes("--status")) { git(["fetch", "-q", "origin"], { ok: true }); const l = openIssues(); if (!l) throw new Error("連不上 GitHub"); console.log(syncStatus(l, context(), argv.includes("--do")) || "Issue 狀態都不用改"); return; }
  git(["fetch", "-q", "origin"], { ok: true });
  const work = openWork(), hit = clash(myFiles(), work, branchNow());
  { const s = sign.me(); if (!sure) console.log("⚠ 認不出你是誰，日誌會寫成翊文。不是翊文的話，寫日誌時在 spec 加 author，並跟翊文說一聲。"); console.log(`你是 ${[s.who, s.session, s.ai].filter(Boolean).join("・")}（${me}）${s.session && s.ai ? "" : "\n  還沒登記名字或模型：npm run team -- --me \"負責什麼\" --ai \"模型（工具）\""}`); } console.log(issueReport(true, true));
  if (soloHere()) console.log("你這邊自己做到合併：不用找總 session，要問就寫在 PR 或 Issue。同一版整套只測一次。docs/操作/一起開發.md");
  { const y = warnYuga(); if (y) console.log(y); }
  if (/總 session/.test(sign.me().session || "")) { const t = require("../check/doc_fresh.cjs").remind(new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)); if (t) console.log(t); }
  { let t = ""; try { const D = require("./road_due.cjs"); t = RR.summary(RR.read(), f => D.due([f], new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10)).length); } catch (e) { /* 讀不到不擋 */ } if (t) console.log(t); }
  console.log(work.length ? "正在做的：\n" + work.map(p => "  " + workLine(p, Date.now())).join("\n") : "正在做的：沒有開著的 PR"); { const N = require("./nearby.cjs"); N.mark(); const l = N.scanNow(), w = N.warn(myFiles(), ROOT, l); console.log(N.listText(l)); console.log([hit.length ? clashText(hit) : "", w].filter(Boolean).join("\n") || "你這個分支沒有跟別人改到同一個檔。");
    if (!soloHere()) try { const t = todoText(roadTodo(RR.read()), l, sign.names()); if (t) console.log(t); } catch (e) { /* 路線圖讀不到不擋 */ } }
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.log("✗ " + e.message); process.exit(1); } }
