// 把這個分支上線，一個指令走完（翊文 11-09：「有各種需要腳本加速，讓AI不用太多一步步做的地方都可以寫來重複利用」）
//   本機測試 → commit → 併 origin/main（tools/release/merge_main.cjs，會自動解公告、索引的衝突） → 推上去 → 開 PR → 等 CI → 合併 → 等部署
// 任何一步失敗就停在那裡，印出原因；再跑一次會從還沒做的地方接著走（commit、PR 做過就不重做）。
// 會真的合併到 main、部署到正式站（AI 可以合併，決定 0024）：只在該上線的分支跑。
//
//   npm run ship -- --title "PR 標題" --body "PR 內容" [--message "commit 訊息"] [--skip-local] [--no-merge]
//   --body-file 檔案   內容太長時放檔案
//   --no-merge        只開 PR、等 CI，不合併
//   --skip-local      不跑本機的 npm test 和 vite build（CI 還是會跑）
//   --full            強制照舊全跑本機的 npm test 和 build。沒給的話：這個分支改到的檔案全部是「內容」（content/、docs/維護日誌/（公告在 content/notices/）、
//                     .claude/，加上從 content 打包出來的 shared/npc/roster.js、shared/world/map_data.js）時，本機改跑 npm run day:check（要過才繼續），
//                     不跑 npm test 和 vite build（11-16 每日排程優化：內容 PR 每次省 2～5 分鐘；CI 和部署照跑，安全網還在）。
//                     只要有任何程式檔（web/、shared/ 其他檔、functions/、tools/、test/、package.json…）就照舊全跑
//   沒給 --body：拿這個分支新加的維護日誌的「為什麼要改」「改了什麼」當 PR 說明（11-14：常常忘了給說明被擋）
//   --say "文字"／--say-file 檔案   **不再馬上發**（11-15，翊文：「Discord更新太洗板了」）：玩家看得到的改動只要加館方公告（npm run notice），
//                                   每天 18:17 伺服器會把最近的公告和傍晚行情合成一則發出去（functions/stock/evening_post.js）。給了 --say 只印提醒，不發。
//   --say-now "文字"                大更新要馬上發才用（tools/content/discord/say.cjs）：例如新廳開放、全館活動開跑、壞掉修好要通知大家
//   --say-now-file 檔案             同上，文字放檔案。**多行壹定用這個**：Windows 上 npm run 經過 cmd.exe，參數裡的換行後面會被切掉（11-17 Discord 只發出標題）
//   --after-deploy "指令"           部署成功後再跑壹條指令（每日排程用：--after-deploy "gh workflow run discord-scheduled.yml --ref main"）
//   --brief           只印結果、失敗原因、提醒那幾行：背景跑、只想看結論時用，不用再接 grep（11-22）
//   --doc 檔.json     先用這個 spec 寫維護日誌（npm run doc:new）再上線；一個指令做完「寫日誌＋上線」（11-22）。檔案不存在就停，免得沒日誌被 CI 擋
//   --no-notice       不是玩家看得到的改動，不用提醒公告（改了 web／shared／functions 卻沒加 content/notices/ 的公告檔會印警告，不擋）
// 署名自動帶（tools/dev/sign.cjs）：模型看這次新加的日誌，沒有就看登記的；環境變數 SHIP_AI 最優先。可以跑很久，放背景跑。
const fs = require("fs"), path = require("path");
const { spawnSync } = require("../dev/child.cjs");
const { mergeMain: mergeFromMain } = require("./merge_main.cjs");

const ROOT = path.join(__dirname, "..", "..");
const REPO = "WilliamSnail/MuseumWebGame";
const FOOTER = "🤖 Generated with [Claude Code](https://claude.com/claude-code)";

function parseArgs(argv) {
  const out = { flags: new Set() };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) throw new Error(`看不懂「${a}」`);
    const k = a.slice(2);
    if (["skip-local", "no-merge", "no-notice", "full", "brief"].includes(k)) { out.flags.add(k); continue; }
    if (!["title", "body", "body-file", "message", "say", "say-file", "say-now", "say-now-file", "after-deploy", "doc"].includes(k)) throw new Error(`沒有 --${k} 這個選項`);
    if (argv[i + 1] === undefined) throw new Error(`--${k} 後面要有內容`);
    out[k] = argv[++i];
  }
  return out;
}
// 署名（tools/dev/sign.cjs）：ai 是「模型（工具）」，session 是登記過的名字
const { fullAi, me: signMe, signLine } = require("../dev/sign.cjs");
const commitText = (msg, ai = "", session = "") => `${String(msg).trim()}\n\nCo-Authored-By: Claude Code <noreply@anthropic.com>${session ? `\nsession: ${session}` : ""}\nAI: ${fullAi(ai) || "（沒寫）"}\n`;
// 這次新加的日誌寫的是哪個模型：日誌是做事的 AI 自己寫的，最準（12-22：以前固定寫 Opus 5.5，模型早就換了）
const aiOfLogs = files => files.filter(f => /^docs\/維護日誌\/\d{4}\/.+\.md$/.test(f)).map(f => { try { return (/^AI: (.+)$/m.exec(fs.readFileSync(path.join(ROOT, f), "utf8")) || [])[1]; } catch (e) { return ""; } }).filter(Boolean).pop() || "";
const prBody = (body, sign = "") => { let b = String(body || "").trim(); if (sign && !/^(- )?誰：/m.test(b)) b = b.includes(FOOTER) ? b.split(FOOTER).join(`誰：${sign}\n\n${FOOTER}`) : `${b}\n\n誰：${sign}`; return b.includes(FOOTER) ? b + "\n" : `${b}\n\n${FOOTER}\n`; };
// main 不能直接動
const branchOk = b => !!b && b !== "main" && b !== "master";
const titleOk = t => [...String(t || "").trim()].length >= 4; // 擋掉 --title x 這種占位的
// PR 剛開，GitHub 可能還沒登記 CI：這時 gh pr checks 會失敗，但不是真的失敗，要等
// CI 的結果（純函式，測試用）：none 還沒有、wait 還在跑、ok 全過、fail 有沒過的
const CI_OK = ["success", "skipped", "neutral"];
const staleHead = (sha, want) => !!want && String(sha || "").trim() !== want; // GitHub 上的 commit 還不是這次推的
const checksState = runs => !runs || !runs.length ? "none" : runs.some(r => r.status !== "completed") ? "wait" : runs.every(r => CI_OK.includes(r.conclusion)) ? "ok" : "fail";
// 跟 main 衝突的 PR，GitHub 不會開始跑測試：馬上說，不要等滿 3 分鐘（12-23）。mergeable_state 剛推上去時是 unknown，要等它算完
const noCiWhy = state => (state === "dirty" ? "跟 main 衝突，GitHub 不會跑測試：git merge origin/main，解掉衝突、commit，再跑一次 ship" : null);
const noChecksYet = text => /no checks reported/i.test(String(text || ""));

const { gh, waitDeploy } = require("./gh_lib.cjs"); // 11-15 合併成共用的
// 失敗的時候印什麼：測試從第壹個 ✗ 開始（不然會被後面過的項目蓋掉），其他的印最後 25 行
function failText(out) {
  const lines = out.trim().split("\n"), i = lines.findIndex(l => l.startsWith("✗"));
  return (i >= 0 ? lines.slice(i, i + 25) : lines.slice(-25)).join("\n");
}
function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: ROOT, encoding: "utf8", shell: opts.shell || false, input: opts.input, maxBuffer: 1 << 26 });
  if (r.error) throw r.error;
  if (r.status !== 0 && !opts.ok) throw new Error(`${path.basename(cmd)} ${args.slice(0, 3).join(" ")} 失敗：\n${failText(r.stdout + r.stderr)}`);
  return Object.assign(r, { out: (r.stdout || "").trim() });
}
const briefLine = t => /^\s*(✓|✗|📌|⚠|提醒)/u.test(t) || /失敗|FAIL|錯誤/.test(t); // --brief 要印的行（純函式，測試用）。提醒也要印：12-24 才發現沒加公告、別人也在改、路線圖沒動的提醒全被濾掉
const git = (args, opts) => run("git", ["-c", "core.quotepath=false", ...args], opts);
const LAST = { step: null }; // 最後做到哪壹步（失敗報告用）
const say = t => { LAST.step = t; console.log(`\n▶ ${t}`); };
const sleep = ms => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

const mergeMain = (ai, session) => mergeFromMain(commitText("併 main（自動解衝突）", ai, session));

// 只動「內容」嗎（純函式，測試用）：每個檔案都在內容路徑裡才算；空的清單不算（沒東西就照舊全跑）。
// 內容路徑：content/、docs/維護日誌/（公告在 content/notices/）、.claude/（交接檔，不進遊戲），以及 content 打包出來的 shared/npc/roster.js、shared/world/map_data.js
const { isContentFile, contentOnly } = require("./changed_files.cjs"); // 11-16 第二批：抽到共用的檔，CI 也用同壹個判斷
// 本機要跑什麼：{ mode: "skip" | "content" | "quick" | "full", line }（line 是要印的壹行說明）
// 平常是 quick（12-22）：整套測試和打包 GitHub 的 CI 每個 PR 都會跑，沒過就合併不了，大約 2 分鐘；本機再跑一次是重複的，好幾個 session 同時上線時要 15 分鐘以上，還把整台電腦卡住
//   本機只跑 QUICK（幾秒的規矩檢查）和這次改到的測試檔，錯了早點知道。要在本機全跑：--full
const QUICK = ["check/code_rules", "check/check_imports", "check/comment_swallow", "check/repo_rules", "check/index_cover", "check/test_list", "check/flow_docs"];
const quickTests = files => files.filter(f => /^test\/.+\.test\.cjs$/.test(f) && fs.existsSync(path.join(ROOT, f))).slice(0, 12);
function localPlan(files, flags) {
  const has = x => flags && flags.has && flags.has(x);
  if (has("skip-local")) return { mode: "skip", line: "（--skip-local：不跑本機的 npm test 和 build，CI 還是會跑）" };
  if (!has("full") && contentOnly(files)) return { mode: "content", line: `這次只改內容（${files.length} 個檔，全在 content/、docs/維護日誌/、公告、.claude/）：跳過本機的 npm test 和 build，改跑 npm run day:check；CI 和部署照跑。要全跑加 --full` };
  if (!has("full")) return { mode: "quick", line: "（本機只跑快檢查和改到的測試；整套測試和打包交給 GitHub 的 CI，沒過不會合併。要在本機全跑加 --full）" };
  return { mode: "full", line: "（--full：本機全跑 npm test 和 build）" };
}
// 還沒 commit 的時候，這個分支相對 origin/main 改到哪些檔（已 commit、沒 commit、新檔都算）
function pendingFiles() {
  const base = git(["merge-base", "origin/main", "HEAD"], { ok: true }).out || "origin/main";
  const a = git(["diff", "--name-only", base], { ok: true }).out, b = git(["ls-files", "--others", "--exclude-standard"], { ok: true }).out;
  return [...new Set([...a.split("\n"), ...b.split("\n")].map(x => x.trim()).filter(Boolean))];
}

// 維護日誌的兩段拿來當 PR 說明（純函式，測試用）
function bodyFromLog(md) {
  const parts = ("\n" + String(md || "")).split("\n## ");
  const sec = name => { const p = parts.find(x => x.startsWith(name)); return p ? p.slice(name.length).trim() : ""; };
  const why = sec("為什麼要改"), what = sec("改了什麼");
  return why || what ? [why, what].filter(Boolean).join("\n\n") : "";
}
// 改了玩家看得到的地方卻沒加公告（純函式，測試用）：回傳要印的警告，沒事回空字串
function noticeWarning(files) {
  const f = files.filter(Boolean);
  if (f.some(x => x.startsWith("content/notices/"))) return "";
  const seen = f.filter(x => /^(web\/|functions\/|shared\/)/.test(x) && !/\.test\.|^shared\/npc\/roster\.js$/.test(x));
  return seen.length ? `⚠ 改了 ${seen.slice(0, 3).join("、")}${seen.length > 3 ? ` 等 ${seen.length} 個檔` : ""}，但沒有加館方公告（npm run notice -- …）。不是玩家看得到的就加 --no-notice。` : "";
}
// 改了「換日才算」的資料（日報、財報、h.econ、GDP）：上線當天看不到，要到隔天 05:00 換日後才有（11-20，財報各行業景氣說明那次，公告寫得像當天就有）
function rolloverWarning(files) {
  const hit = files.filter(Boolean).filter(x => /^functions\/casino\/core\.js$|^shared\/casino\/(report|gdp|econ)\.js$|^shared\/(world|stat_view)[\w/]*\.js$/.test(x));
  return hit.length ? `⚠ 改了 ${hit.slice(0, 3).join("、")}：日報、財報、h.econ 這類資料是換日（05:00）才算、整天不重算，上線當天看不到。公告要寫「明天換日後看得到」，不要寫成現在就有。` : "";
}
// 改了遊戲（shared、web、functions），docs/現況.md 卻超過 7 天沒動：提醒看一眼（11-29，翊文：現況要跟上進度；不擋）
function statusReminder(files, lastMs, nowMs) {
  if (!files.some(f => /^(shared|web\/src|functions)\//.test(f)) || files.includes("docs/現況.md") || !lastMs) return "";
  const days = Math.floor((nowMs - lastMs) / 86400000);
  return days > 7 ? `提醒：docs/現況.md 已經 ${days} 天沒更新。這次的改動有沒有改到〈現況〉那幾行或「接手先看」？沒有就不用改（最近上線每天排程會自動寫）。` : "";
}
const changedFiles = () => git(["diff", "--name-only", "origin/main...HEAD"], { ok: true }).out.split("\n").map(s => s.trim()).filter(Boolean);

function main() {
  const o = parseArgs(process.argv.slice(2)), who = signMe(), session = who.session; let ai = fullAi(process.env.SHIP_AI) || aiOfLogs(pendingFiles()) || who.ai;
  if (!titleOk(o.title)) throw new Error("--title 要寫真的標題：它會變成 commit 訊息和 PR 標題，推上去就改不回來");
  let body = o["body-file"] ? fs.readFileSync(o["body-file"], "utf8") : o.body;
  if (o.say || o["say-file"]) console.log("（--say 不再馬上發 Discord：每天 18:17 會把最近的館方公告跟傍晚行情合成一則發；這次有加公告就會列進去。大更新要馬上發用 --say-now）");
  if (o["say-now"] && o["say-now-file"]) throw new Error("--say-now 和 --say-now-file 只能擇壹");
  const sayText = o["say-now-file"] ? fs.readFileSync(o["say-now-file"], "utf8") : o["say-now"];
  if (o["say-now"] && process.platform === "win32" && process.env.npm_lifecycle_event) console.log("（提醒：用 npm run 在 Windows 上傳 --say-now，文字裡的換行後面會被切掉；多行請改 --say-now-file 檔案）");
  if (sayText) require("../content/discord/say.cjs").checkText(sayText); // 先檢查，免得上線完才發現發不出去
  if (o.flags.has("brief")) { const raw = console.log; console.log = (...a) => { if (briefLine(a.join(" "))) raw(...a); }; }
  const branch = git(["branch", "--show-current"]).out;
  if (!branchOk(branch)) throw new Error(`現在在「${branch}」，先開分支`);

  if (o.doc) { // 先寫日誌（spec 要存在；doc:new 會自己算時間、版本、索引）
    if (!fs.existsSync(o.doc)) throw new Error(`--doc 的檔案不存在：${o.doc}`);
    const d = spawnSync(process.execPath, [path.join(ROOT, "tools", "content", "new_doc.cjs"), o.doc], { cwd: ROOT, encoding: "utf8" });
    if (d.status !== 0) throw new Error("寫日誌失敗：" + failText((d.stdout || "") + (d.stderr || "")));
    console.log("✓ 日誌：" + (d.stdout || "").trim().split("\n").slice(-1)[0]);
  }
  // 搬家前留下的舊檔（不在 git 裡的舊位置）先清掉，免得 git add -A 把它們帶進 commit、或讓測試和資料夾規矩誤紅（11-20，tools/dev/clean_stale.cjs）
  const stale = require("../dev/clean_stale.cjs").clean();
  if (stale.length) console.log(`清掉搬家前留下的舊檔：${stale.join("、")}`);
  // 日誌標題先自動修，格式不對就在跑測試前停（11-22 翊文：「寫的維護日誌有三個段落標題沒照範本……讓他比較少發生」，tools/check/log_fix.cjs）
  { const lf = require("../check/log_fix.cjs").fixChanged(); if (lf.fixed.length) console.log("日誌標題自動改好（npm run log:fix）：\n" + lf.fixed.join("\n")); if (lf.errs.length) throw new Error("維護日誌格式不對，先改好再上線（還沒跑測試）：\n" + lf.errs.join("\n")); }
  // 自動索引和文件的「一」先弄好，免得測試才擋（11-29：檔案表、決定索引、code_rules 第 11 條）
  { require("../content/regen.cjs").regen(); const fixed = require("../dev/doc_yi_fix.cjs").fixChanged(); if (fixed.length) console.log("新加的文件行，引號外的「壹」改成「一」：" + fixed.join("、")); }
  const lp = localPlan(pendingFiles(), o.flags);
  if (lp.line) console.log(lp.line);
  if (lp.mode === "full") {
    say("本機測試");
    require("../dev/heavy.cjs").low(); // 整套測試、打包會用掉整台電腦：低優先，有人要用就先讓。快檢查不設：別人的瀏覽器一忙就被擠掉，12-23 量到壹支卡兩分多鐘
    run("npm", ["test"], { shell: true });
    run("npx", ["vite", "build"], { shell: true });
  } else if (lp.mode === "quick") {
    say("本機快檢查");
    run(process.execPath, [path.join(ROOT, "tools", "dev", "par.cjs"), ...QUICK.map(q => `tools/${q}.cjs`), ...quickTests(pendingFiles())]); // 互不相干，同時跑
  } else if (lp.mode === "content") {
    say("內容檢查（npm run day:check）");
    run("npm", ["run", "day:check"], { shell: true });
  }
  // 只有 package-lock.json 變了、package.json 沒變：多半是 npm install 改的（11-15 每日排程），還原，不要包進 PR。裝套件請用 npm ci
  { const st = git(["status", "--porcelain"]).out.split(/\r?\n/).map(l => l.slice(3).trim()); if (st.includes("package-lock.json") && !st.includes("package.json")) { git(["checkout", "--", "package-lock.json"]); console.log("（package-lock.json 只因 npm install 變了，還原；裝套件用 npm ci）"); } }
  if (git(["status", "--porcelain"]).out) {
    say("commit");
    git(["add", "-A"]);
    git(["commit", "-q", "-F", "-"], { input: commitText(o.message || o.title, ai = fullAi(process.env.SHIP_AI) || aiOfLogs(pendingFiles()) || ai, session) });
  }
  say("併 origin/main");
  mergeMain(ai, session);
  // 另開壹個程式去產：併進來的可能就是產索引的程式，這裡載入的還是舊的（12-22：索引多列了壹張圖，CI 紅了壹次）
  { const m = require("../content/decision_renumber.cjs").run(); if (m.length) console.log("決定的號碼跟 main 撞了，換成：" + m.map(x => x.to).join("、")); }
  { run(process.execPath, [path.join(__dirname, "..", "content", "regen.cjs")]); if (git(["status", "--porcelain"]).out) { git(["add", "-A"]); git(["commit", "-q", "-F", "-"], { input: commitText("併 main 後重產自動索引", ai, session) }); console.log("併 main 後重產了自動索引"); } }
  // CI 只看「跟 main 差在哪」的那兩條，推上去以前先查：幾秒就知道，不用等 GitHub 跑一輪（12-22）
  if (lp.mode !== "skip") { say("跟 main 比的檢查"); ["flow_docs", "log_check", "log_proof"].forEach(q => run(process.execPath, [path.join(ROOT, "tools", "check", q + ".cjs"), "--base", "origin/main"])); }
  const files = changedFiles();
  if (!body) {
    const log = files.find(f => /^docs\/維護日誌\/\d{4}\/.+\.md$/.test(f));
    body = log ? bodyFromLog(fs.readFileSync(path.join(ROOT, log), "utf8")) : "";
    if (!body) throw new Error("要有 --body 或 --body-file（這個分支也沒有新的維護日誌可以拿來當說明）");
    console.log(`PR 說明用維護日誌：${log}`);
  }
  const nw = o.flags.has("no-notice") ? "" : noticeWarning(files);
  if (nw) console.log(nw);
  const rw = rolloverWarning(files);
  if (rw) console.log(rw);
  const sr = statusReminder(files, +(git(["log", "-1", "--format=%ct", "origin/main", "--", "docs/現況.md"], { ok: true }).out.trim() || 0) * 1000, Date.now());
  if (sr) console.log(sr);
  { const w = require("../dev/team.cjs").warnClash(files); if (w) console.log(w + "\n  （先跟他說一句再合併；docs/操作/一起開發.md）"); const y = require("../dev/team.cjs").warnYuga(); if (y) console.log(y); } // 兩個人一起改：只提醒，不擋（12-22）
  say("推上去");
  git(["push", "-q", "-u", "origin", branch]);

  say("開 PR");
  // PR、CI、合併都走 REST（gh api）：雲端排程的環境擋 GraphQL，gh pr create／checks／merge 會失敗（11-15 每日排程）。gh run（部署）本來就是 REST
  const api = (args, opts) => run(gh(), ["api", ...args], opts);
  const owner = REPO.split("/")[0];
  let n = api([`repos/${REPO}/pulls?state=open&head=${encodeURIComponent(owner + ":" + branch)}`, "--jq", ".[0].number // empty"], { ok: true }).out;
  if (!n) {
    n = api(["-X", "POST", `repos/${REPO}/pulls`, "-f", `title=${o.title}`, "-f", `head=${branch}`, "-f", "base=main", "-f", `body=${prBody(body, signLine({ who: who.who, session, ai }))}`, "--jq", ".number"]).out;
    console.log(`https://github.com/${REPO}/pull/${n}`);
    sleep(15000);
  } else { // 開工時先開的（npm run team -- --start，標題寫［還在做］）：換成這次的標題和說明
    console.log(`已經有 PR ${n}`); const old = JSON.parse(api([`repos/${REPO}/pulls/${n}`, "--jq", "{draft,title}"], { ok: true }).out || "{}");
    if (old.draft || String(old.title).startsWith(require("../dev/team.cjs").WIP)) api(["-X", "PATCH", `repos/${REPO}/pulls/${n}`, "-f", `title=${o.title}`, "-f", `body=${prBody(body, signLine({ who: who.who, session, ai }))}`]);
    // 別的工具開的草稿：草稿不能合併，轉正式要 GraphQL，雲端會擋 → 轉不動就關掉、用同一個分支重開一個
    if (old.draft && run(gh(), ["pr", "ready", String(n), "--repo", REPO], { ok: true }).status !== 0) { const was = n; api(["-X", "PATCH", `repos/${REPO}/pulls/${n}`, "-f", "state=closed"]); n = api(["-X", "POST", `repos/${REPO}/pulls`, "-f", `title=${o.title}`, "-f", `head=${branch}`, "-f", "base=main", "-f", `body=${prBody(body, signLine({ who: who.who, session, ai }))}`, "--jq", ".number"]).out; console.log(`PR ${was} 是草稿、這裡轉不動，換成 PR ${n}`); sleep(15000); }
  }

  { const t = require("../dev/team.cjs").syncNow(); if (t) console.log(t); } // PR 開了：Issue 狀態對一次（12-24）

  // 等 CI：看 PR 最新那個 commit 的 check runs，全部跑完才算；有壹個不是 success／skipped／neutral 就是沒過
  const waitCi = () => {
    say(`等 PR ${n} 的 CI`);
    let netErr = 0, stale = 0; const want = git(["rev-parse", "HEAD"]).out.trim(); // 剛推上去的幾秒，GitHub 回的還是舊的 commit：要等到是這次推的才看結果（12-22：拿上壹輪的「沒過」判斷；反過來會沒測新的就合併）
    for (let i = 0; i < 120; i++) { // 最多 20 分鐘
      const shaR = api([`repos/${REPO}/pulls/${n}`, "--jq", ".head.sha"], { ok: true });
      if (shaR.status !== 0 || !shaR.out) { if (++netErr >= 6) throw new Error(`查 PR ${n} 的最新 commit 連續失敗 ${netErr} 次：${(shaR.stderr || "").trim().slice(-200)}`); sleep(10000); continue; } // 網路短暫錯誤：等壹下再查
      netErr = 0;
      const sha = shaR.out; if (staleHead(sha, want)) { if (++stale > 18) throw new Error(`PR ${n} 的最新 commit（${sha.slice(0, 8)}）不是這裡推的（${want.slice(0, 8)}）：有別人也推了這個分支？先 git pull 再跑壹次`); sleep(10000); continue; }
      const runs = JSON.parse(api([`repos/${REPO}/commits/${sha}/check-runs?per_page=100`, "--jq", "[.check_runs[]|{name,status,conclusion}]"], { ok: true }).out || "[]");
      const st = checksState(runs);
      if (st === "ok") { console.log(`CI 過了（${runs.length} 項）`); return; }
      if (st === "fail") throw new Error(`PR ${n} 的 CI 沒過：${runs.filter(r => !CI_OK.includes(r.conclusion)).map(r => r.name + " " + r.conclusion).join("、")}（gh run list --branch ${branch}）`);
      if (st === "none" && i >= 1 && i < 18) { const why = noCiWhy(api([`repos/${REPO}/pulls/${n}`, "--jq", ".mergeable_state"], { ok: true }).out); if (why) throw new Error(`PR ${n} ${why}`); }
      if (st === "none" && i === 18) throw new Error(`PR ${n} 等了 3 分鐘還是沒有 CI`);
      sleep(10000);
    }
    throw new Error(`PR ${n} 的 CI 20 分鐘還沒跑完`);
  };
  // 等 CI 的時候 main 常常又動了（好幾個 session 同時上線），合併會因為衝突失敗：
  //   這時再併壹次 main（自動解公告、日誌總表）、推上去、重等 CI，最多 4 次（11-14：美術統籌壹輪撞了四次都要手動解）
  let sha = "";
  for (let tryN = 1; ; tryN++) {
    waitCi();
    if (o.flags.has("no-merge")) { console.log("\nCI 過了，沒有合併（--no-merge）。"); return; }
    say("合併");
    const m = api(["-X", "PUT", `repos/${REPO}/pulls/${n}/merge`, "-f", "merge_method=merge", "-f", `sha=${git(["rev-parse", "HEAD"]).out.trim()}`, "--jq", ".sha"], { ok: true });
    if (m.status === 0 && m.out) { sha = m.out; break; }
    if (tryN >= 4) throw new Error(`PR ${n} 合併失敗 ${tryN} 次：${(m.stdout + m.stderr).trim().slice(-300)}`);
    say(`合併失敗（main 動了），再併壹次 main 重來（第 ${tryN + 1} 次）`);
    mergeMain(ai, session);
    git(["push", "-q", "origin", branch]);
    sleep(15000);
  }

  say("等部署");
  let id = "";
  for (let i = 0; i < 12 && !id; i++) {
    sleep(5000);
    id = run(gh(), ["run", "list", "--repo", REPO, "--workflow=deploy.yml", "--commit", sha, "--limit", "1", "--json", "databaseId", "--jq", ".[0].databaseId"], { ok: true }).out;
  }
  if (!id) throw new Error(`合併了（${sha.slice(0, 7)}），但找不到這次的部署`);
  // 11-16：不用 gh run watch（會中途斷掉，PR 其實已合併、部署成功卻被判失敗；PR 600、620、627）。改成 REST 輪詢 run 的 status／conclusion，網路短暫錯誤會重試
  // 12-24：別人緊接著合併，這次就被後一次取消；內容跟著後一次上線，改等那次（waitDeploy）
  const dep = waitDeploy(sha, id, { onMove: (r, next) => console.log(`這次部署被後一次取消（${r.url}），改等包含它的 ${next.sha.slice(0, 7)}`) });
  if (dep.timedOut) throw new Error(`PR ${n} 已合併（${sha.slice(0, 7)}），但部署 20 分鐘還沒跑完（狀態 ${dep.status}）：${dep.url}`);
  if (!dep.ok) throw new Error(`PR ${n} 已合併（${sha.slice(0, 7)}），但部署沒成功（${dep.conclusion}${dep.error ? "，查不到後一次：" + dep.error : ""}）：${dep.url}`);
  console.log(`\n✓ PR ${n} 合併、部署成功（${sha.slice(0, 7)}${dep.moved ? "，跟著 " + dep.sha.slice(0, 7) + " 一起上線" : ""}）：https://github.com/${REPO}/pull/${n}`);
  { const w = require("../dev/team.cjs").warnWaiting(); if (w) console.log(w); } // 有沒有 Issue 在等（翊文 12-23：「我們流程自己會查github issue嗎」）
  let after = true;
  if (sayText) {
    say("發 Discord");
    try { const r = require("../content/discord/say.cjs").sayDiscord(sayText); console.log(r.ok ? "✓ Discord 發好了" : `✗ Discord 沒發成功：${r.url}`); after = after && r.ok; }
    catch (e) { console.log(`✗ Discord 沒發成功：${e.message}`); after = false; }
  }
  if (o["after-deploy"]) {
    say(`部署後：${o["after-deploy"]}`);
    const r = spawnSync(o["after-deploy"], { cwd: ROOT, encoding: "utf8", shell: true });
    console.log(((r.stdout || "") + (r.stderr || "")).trim().slice(-500));
    if (r.status !== 0) { console.log("✗ 部署後的指令失敗了（PR 已經上線）"); after = false; }
  }
  backToMain();
  cleanWorktrees();
  if (!after) { nw && console.log(nw); throw new Error("PR 上線了，但部署後要做的事有壹件沒成功（看上面）"); }
  if (nw) console.log(`\n${nw}`);
}

// 上線成功後在背景清掉用完的工作副本（11-20 架構整理：堆到 108 個）。不等它、失敗也不管，規則在 tools/dev/wt_clean.cjs
function cleanWorktrees() {
  try { require("../dev/child.cjs").spawn(process.execPath, [path.join(__dirname, "..", "dev", "wt_clean.cjs"), "--do", "--quiet"], { cwd: process.cwd(), detached: true, stdio: "ignore" }).unref(); } catch (e) { /* 不影響上線 */ }
}

// 在 worktree 裡上線完：把主資料夾（E:\MuseumWebGame 這種）也拉到最新（翊文 11-20：「上線後自動更新主資料夾」；
// 之前主資料夾停在 11-13 的舊分支，落後 main 1,497 個 commit 都沒人發現）。
//   - 主資料夾有沒存的改動：不動，只提醒（那是別人正在做的事）。
//   - 在 main：pull --ff-only。
//   - 在別的分支、那個分支已經併進 main：切回 main 再 pull。還沒併進 main 的分支不動。
// 失敗只提醒，不算上線失敗。
function syncMainFolder(dir) {
  const g = args => git(["-C", dir, ...args], { ok: true });
  if (g(["status", "--porcelain", "--untracked-files=no"]).out) { console.log(`（主資料夾 ${dir} 有沒存的改動，沒有幫它更新）`); return; }
  const br = g(["branch", "--show-current"]).out;
  if (br !== "main") {
    if (!br || g(["merge-base", "--is-ancestor", "HEAD", "origin/main"]).status !== 0) { console.log(`（主資料夾在分支 ${br || "（沒有分支）"}，還沒併進 main，沒有幫它切）`); return; }
    if (g(["checkout", "main"]).status !== 0) { console.log("（主資料夾切不回 main：等壹下自己跑 git checkout main、git pull）"); return; }
  }
  for (let i = 0; i < 3; i++) { if (g(["pull", "--ff-only"]).status === 0) { console.log(`主資料夾 ${dir} 也拉到最新了。`); return; } sleep(2000); }
  console.log("（主資料夾沒能拉到最新：等壹下自己跑 git pull）");
}

// 上線完回到 main、拉最新（11-10：每次都要手動做，OneDrive 還常鎖住 index，切到一半會留下壹堆「改過的檔」）。
// 鎖住就等 2 秒重試；真的回不去只提醒，不算失敗（PR 已經上線了）。
function backToMain() {
  // worktree 裡不切：main 被主資料夾佔著，切了壹定失敗（11-14 每次都印「沒能回到 main」）
  const gd = git(["rev-parse", "--git-dir"], { ok: true }).out, cd = git(["rev-parse", "--git-common-dir"], { ok: true }).out;
  if (gd && cd && path.resolve(ROOT, gd) !== path.resolve(ROOT, cd)) {
    console.log("（在 worktree 裡：不切回 main。這個 worktree 下次上線時會被 tools/dev/wt_clean.cjs 收掉）");
    syncMainFolder(path.resolve(ROOT, cd, ".."));
    return;
  }
  for (let i = 0; i < 6; i++) {
    const a = git(["checkout", "main"], { ok: true });
    const b = a.status === 0 ? git(["pull", "--ff-only"], { ok: true }) : a;
    if (b.status === 0) { console.log("回到 main，拉到最新了。"); return; }
    sleep(2000);
  }
  console.log("（沒能回到 main：等壹下自己跑 git checkout main、git pull）");
}

// 失敗報告（11-22，Yuga 排程檢視第 5 項）：ship 停下來的時候，印壹段可以直接貼進 GitHub issue 的文字（排程沒人看著，失敗了要有人知道）。純函式，測試用
function failReport({ message, step, branch, title, when = new Date() }) {
  const t = when.toISOString().replace("T", () => " ").slice(0, 16) + "（UTC）";
  return ["---- 可以直接貼進 issue 的失敗報告 ----", `ship 失敗：${String(title || "（沒給標題）")}`, `- 時間：${t}`, `- 分支：${branch || "（不知道）"}`, `- 停在：${step || "（還沒開始）"}`, "- 原因：", "```", String(message || "").trim().split("\n").slice(0, 30).join("\n"), "```", "（再跑壹次 ship 會從沒做完的地方接著走；commit、PR 做過不會重做）", "----"].join("\n");
}
if (require.main === module) {
  try { main(); } catch (e) {
    console.error("\n✗ " + e.message);
    try { const a = process.argv.slice(2), i = a.indexOf("--title"); console.error("\n" + failReport({ message: e.message, step: LAST.step, branch: git(["branch", "--show-current"], { ok: true }).out, title: i >= 0 ? a[i + 1] : "" })); } catch (e2) { /* 報告印不出來也不要蓋掉原本的錯誤 */ }
    process.exit(1);
  }
}
module.exports = { statusReminder, failReport, briefLine, isContentFile, contentOnly, localPlan, quickTests, parseArgs, commitText, aiOfLogs, prBody, branchOk, noChecksYet, checksState, noCiWhy, staleHead, titleOk, bodyFromLog, noticeWarning, rolloverWarning };
