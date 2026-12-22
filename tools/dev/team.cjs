// 兩個人、好幾個 AI 一起做：誰在做什麼、會不會改到同一個檔、有沒有要我接手的（翊文 12-22：「現在Yuga加進來了，有幫我做多ai，多個session的協作方法嗎」）。
// 只看 GitHub，所以哪台電腦、哪種 AI 都一樣。怎麼合作：docs/操作/一起開發.md
//   npm run team                                  要我接手的、開著的工作（PR）、跟我這個分支改到同一個檔的
//   npm run team -- --start "主題" --where "會動到哪裡"   開工：把分支推上去、開一個草稿 PR，別人馬上看得到。做完照常 npm run ship，會用同一個 PR
//   npm run team -- --to Yuga "標題" --file 說明.md       交接：開一張 Issue 指派給他（標籤「交接」）
//   npm run team -- --done 123                     交接做完，關掉那張
// repo 是公開的：Issue、PR 都不寫謎底、還沒播的句子、玩家資料、金鑰。謎底寫在帳本，Issue 只寫「看帳本哪一格」。
const fs = require("fs"), path = require("path"), { spawnSync } = require("./child.cjs"), { gh } = require("../release/gh_lib.cjs");
const ROOT = path.join(__dirname, "..", ".."), REPO = "WilliamSnail/MuseumWebGame", LABEL = "交接", OLD_DAYS = 3;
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
function workLine(p, now) { const d = Math.floor((now - Date.parse(p.at)) / 86400000), a = areas(p.files); return `${p.who}｜PR ${p.n}｜${p.title}｜${p.draft ? "還在做" : "要合併了"}${d >= OLD_DAYS ? `｜${d} 天沒動，問他還要不要` : ""}${a.length ? "｜" + a.join("、") : ""}`; }

// 這台電腦是誰在用：看 gh 登入的帳號（不連網路）。對不到就當翊文（雲端的每日排程也是）。維護日誌的作者讀這裡
const whoFrom = login => (Object.keys(PEOPLE).includes(nameOf(login)) ? nameOf(login) : "翊文");
function whoHere() { try { return whoFrom(run(gh(), ["config", "get", "user", "-h", "github.com"], { ok: true }).out); } catch (e) { return "翊文"; } }
const run = (cmd, args, o = {}) => { const r = spawnSync(cmd, args, Object.assign({ cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 26 }, o)); if (r.status !== 0 && !o.ok) throw new Error(`${cmd} ${args.slice(0, 3).join(" ")} 失敗：${(r.stderr || r.stdout || "").trim().slice(-300)}`); return { ok: r.status === 0, out: (r.stdout || "").trim() }; };
const git = (a, o) => run("git", ["-c", "core.quotepath=off", ...a], o), api = (a, o) => run(gh(), ["api", ...a], o); // 全走 REST：雲端排程的環境擋 GraphQL
const json = (a, o) => { const r = api(a, o); try { return JSON.parse(r.out || "null"); } catch (e) { return null; } };
function openWork() {
  const l = json([`repos/${REPO}/pulls?state=open&per_page=50`, "--jq", "[.[]|{n:.number,title,login:.user.login,branch:.head.ref,draft,at:.updated_at}]"], { ok: true }) || [];
  return l.map(p => Object.assign(p, { who: nameOf(p.login), files: api([`repos/${REPO}/pulls/${p.n}/files?per_page=100`, "--paginate", "--jq", ".[].filename"], { ok: true }).out.split(/\r?\n/).filter(Boolean) }));
}
function myFiles() { const a = git(["diff", "--name-only", "origin/main...HEAD"], { ok: true }).out, b = git(["status", "--porcelain"], { ok: true }).out; return [...new Set(a.split(/\r?\n/).concat(b.split(/\r?\n/).map(l => l.slice(3).split(" -> ").pop().split("\"").join("").trim())).filter(Boolean))]; }
const branchNow = () => git(["branch", "--show-current"]).out;
// npm run ship 會叫：跟別人撞檔就印出來，不擋；連不上就算了
function warnClash(files = myFiles()) { try { return clashText(clash(files, openWork(), branchNow())); } catch (e) { return ""; } }
module.exports = { PEOPLE, areas, clash, clashText, nameOf, warnClash, whoFrom, whoHere, workLine };

function main(argv) {
  if (!api(["user"], { ok: true }).ok) throw new Error("還沒登入 GitHub 的指令工具：先裝（winget install --id GitHub.cli -e），再跑 gh auth login");
  const val = k => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : ""; }, me = api(["user", "--jq", ".login"]).out;
  if (argv.includes("--start")) {
    const title = val("--start"), branch = branchNow(), where = val("--where"); if (!title || title.startsWith("--")) throw new Error("要寫主題：npm run team -- --start \"主題\" --where \"會動到哪裡\""); if (!branch || branch === "main") throw new Error("先開自己的分支（npm run wt -- --name 名字 --branch claude/主題）");
    const had = json([`repos/${REPO}/pulls?state=open&head=WilliamSnail:${encodeURIComponent(branch)}`, "--jq", ".[0].number // null"], { ok: true }); if (had) { console.log(`這個分支已經有 PR ${had}`); return; }
    if (git(["rev-list", "--count", "origin/main..HEAD"]).out === "0") git(["commit", "-q", "--allow-empty", "-m", `開工：${title}\n\nAI: ${process.env.SHIP_AI || "Claude Opus 5.6（Claude Code）"}`]);
    git(["push", "-q", "-u", "origin", branch]);
    const n = api(["-X", "POST", `repos/${REPO}/pulls`, "-f", `title=${title}`, "-f", `head=${branch}`, "-f", "base=main", "-F", "draft=true", "-f", `body=還在做，先不要合併。\n\n- 誰：${nameOf(me)}\n- 會動到：${where || "（還不知道）"}`, "--jq", ".number"]).out;
    console.log(`開工了：https://github.com/${REPO}/pull/${n}\n做完照常 npm run ship，會用同一個 PR。`); return;
  }
  if (argv.includes("--to")) {
    const i = argv.indexOf("--to"), who = argv[i + 1], title = argv[i + 2], login = PEOPLE[who], file = val("--file"); if (!login) throw new Error(`不認得「${who}」：${Object.keys(PEOPLE).join("、")}`); if (!title || title.startsWith("--") || !file) throw new Error("npm run team -- --to Yuga \"標題\" --file 說明.md");
    if (!api([`repos/${REPO}/labels/${encodeURIComponent(LABEL)}`], { ok: true }).ok) api(["-X", "POST", `repos/${REPO}/labels`, "-f", `name=${LABEL}`, "-f", "color=0E8A16", "-f", "description=給另一個人或他的 AI 接手"]);
    console.log("交接好了：" + api(["-X", "POST", `repos/${REPO}/issues`, "-f", `title=${title}`, "-f", `body=${fs.readFileSync(path.resolve(file), "utf8")}`, "-f", `assignees[]=${login}`, "-f", `labels[]=${LABEL}`, "--jq", ".html_url"]).out); return;
  }
  if (argv.includes("--done")) { const n = +val("--done"); if (!n) throw new Error("要寫哪一張：npm run team -- --done 123"); api(["-X", "PATCH", `repos/${REPO}/issues/${n}`, "-f", "state=closed"]); console.log(`Issue ${n} 關掉了`); return; }
  git(["fetch", "-q", "origin"], { ok: true });
  const mine = json([`repos/${REPO}/issues?state=open&labels=${encodeURIComponent(LABEL)}&assignee=${me}&per_page=30`, "--jq", "[.[]|{n:.number,title,login:.user.login}]"], { ok: true }) || [], work = openWork(), hit = clash(myFiles(), work, branchNow());
  console.log(`你是 ${nameOf(me)}（${me}）`); console.log(mine.length ? "要你接手的：\n" + mine.map(x => `  Issue ${x.n}｜${x.title}｜${nameOf(x.login)} 給的`).join("\n") : "要你接手的：沒有");
  console.log(work.length ? "正在做的：\n" + work.map(p => "  " + workLine(p, Date.now())).join("\n") : "正在做的：沒有開著的 PR"); console.log(hit.length ? clashText(hit) : "你這個分支沒有跟別人改到同一個檔。");
}
if (require.main === module) { try { main(process.argv.slice(2)); } catch (e) { console.log("✗ " + e.message); process.exit(1); } }
