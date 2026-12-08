// 每日排程看「自動流程失敗通報」、查原因、回報（翊文 12-06：「加，看到失敗通報就查原因回報」）。
// 那則 issue 由 tools/check/actions_health.cjs（和 schedule_health.cjs）開或留言；這支只讀它、只留言，不關、不改。
// 雲端排程擋 GraphQL，所以只用 gh api（REST）和 gh run view。
//   npm run fail:check                         最近 36 小時有沒有新的失敗：印每一條和那次執行的錯誤紀錄最後幾行；排程查過的會說「已經查過」
//   npm run fail:check -- --reply 檔案.md      把查到的原因留言在那則 issue（開頭自動加「【排程查過】」，下次就知道查過了）
// 留言不要貼 token、不要 @ 人名、不要寫玩家名字、uid、email。
const fs = require("fs");
const { ghRun, REPO } = require("../release/gh_lib.cjs");
const TITLE = "自動流程失敗通報", MARK = "【排程查過】", HOURS = 36;

// 純函式：issue 本文和留言裡，最近 HOURS 小時新加的失敗（不算排程自己的留言）；排程在那之後留過言就算查過了
// issue：{ number, body, created_at }；comments：[{ body, created_at }]（舊的在前）
function newFailures(issue, comments, now = Date.now()) {
  const posts = [{ body: issue.body || "", at: Date.parse(issue.created_at) }].concat((comments || []).map(c => ({ body: c.body || "", at: Date.parse(c.created_at) })));
  const recent = posts.filter(p => !p.body.startsWith(MARK) && now - p.at <= HOURS * 3600e3);
  const lastFail = recent.reduce((m, p) => Math.max(m, p.at), 0);
  const checked = !!lastFail && posts.some(p => p.body.startsWith(MARK) && p.at >= lastFail);
  const runs = [...new Set(recent.flatMap(p => [...p.body.matchAll(/actions\/runs\/(\d+)/g)].map(m => m[1])))];
  return { lines: recent.flatMap(p => p.body.split("\n").filter(l => l.trim())), runs, checked };
}
// 紀錄最後 n 行；「Post job cleanup」之後是 git 收尾的雜訊，先切掉（純函式）
const tail = (s, n) => { const L = String(s || "").trim().split("\n"), i = L.findIndex(l => /Post job cleanup/.test(l)); return (i >= 0 ? L.slice(0, i) : L).slice(-n).join("\n"); };

function findIssue() {
  const list = JSON.parse(ghRun(["api", `repos/${REPO}/issues?state=open&per_page=100`]).out || "[]");
  return list.find(i => i.title === TITLE && !i.pull_request) || null;
}

function check() {
  const issue = findIssue();
  if (!issue) { console.log(`沒有開著的「${TITLE}」：跳過`); return; }
  const comments = JSON.parse(ghRun(["api", "--paginate", `repos/${REPO}/issues/${issue.number}/comments?per_page=100`, "--jq", "[.[] | {body, created_at}]"]).out.replace(/\]\s*\[/g, ",") || "[]");
  const r = newFailures(issue, comments);
  if (!r.lines.length) { console.log(`#${issue.number}：最近 ${HOURS} 小時沒有新的失敗：跳過`); return; }
  if (r.checked) { console.log(`#${issue.number}：最近的失敗排程已經查過、留過言了：跳過`); return; }
  console.log(`#${issue.number}（${issue.html_url}）最近 ${HOURS} 小時的失敗：`);
  r.lines.forEach(l => console.log("  " + l));
  for (const id of r.runs) {
    const v = ghRun(["run", "view", id, "--repo", REPO, "--log-failed"], { ok: true });
    console.log(`\n==== 執行 ${id} 失敗那一步的紀錄（最後 60 行）====`);
    console.log(tail(v.stdout || v.stderr, 60) || "（讀不到紀錄）");
  }
  console.log(`\n查完把原因寫成檔，再跑：npm run fail:check -- --reply 檔案.md`);
}

function reply(file) {
  const issue = findIssue();
  if (!issue) throw new Error(`沒有開著的「${TITLE}」`);
  const body = fs.readFileSync(file, "utf8").trim();
  if (!body) throw new Error("留言是空的");
  ghRun(["api", "-X", "POST", `repos/${REPO}/issues/${issue.number}/comments`, "-f", `body=${MARK}${body.startsWith(MARK) ? body.slice(MARK.length) : body}\n`]);
  console.log(`✓ 留言了：${issue.html_url}`);
}

if (require.main === module) {
  try {
    const a = process.argv.slice(2);
    if (a[0] === "--reply") { if (!a[1]) throw new Error("--reply 後面要有檔案"); reply(a[1]); }
    else if (a.length) throw new Error("用法：npm run fail:check，或 npm run fail:check -- --reply 檔案.md");
    else check();
  } catch (e) { console.error("✗ " + e.message); process.exit(1); }
}
module.exports = { newFailures, tail, MARK, TITLE };
