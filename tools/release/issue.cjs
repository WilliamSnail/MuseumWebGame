// 開 GitHub Issue（11-16 每日排程優化）：排程失敗時要「開 Issue 告訴翊文」，但雲端環境擋 GraphQL，gh issue create 跑不起來。
// 這個走 REST（POST /repos/{owner}/{repo}/issues，用 tools/release/gh_lib.cjs 的 gh api），雲端也能開。
//   npm run issue -- "標題" "內文"
//   npm run issue -- "標題" --body-file 檔案.md      內文太長時放檔案
//   npm run issue -- "標題" "內文" --label 排程      加標籤（沒有這個標籤 GitHub 會自動建；可以不加）
// 內文不用寫連結和 @人名（@ 會通知對方）；寫哪一天、哪一步、錯誤訊息最後幾行。印出 Issue 的網址。
// Issue 是公開的：標題或內文抄到帳本裡還沒上線那天的必寫句就不開（Issue 2273 的內文寫到了隔天的句子）。帳本讀不到照開，只提醒
const fs = require("fs"), path = require("path");
const { ghRun, REPO } = require("./gh_lib.cjs");

const ROOT = path.join(__dirname, "..", "..");
const SPOIL_RUN = 8; // 連續這麼多個字一樣就算抄到（標點、空白不算）
const SPOIL_MIN = 6; // 比這個短的必寫句不比
const bare = s => String(s).replace(/[^\p{L}\p{N}]/gu, "");

// 把指令列整理成 { title, body, labels }（純函式，測試用）。打錯就丟錯，不會默默開出壞的 Issue
function parseArgs(argv) {
  const pos = [], o = { labels: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--body-file" || a === "--label") {
      if (argv[i + 1] === undefined) throw new Error(`${a} 後面要有內容`);
      if (a === "--label") o.labels.push(argv[++i]); else o.bodyFile = argv[++i];
    } else if (a.startsWith("--")) throw new Error(`沒有 ${a} 這個選項`);
    else pos.push(a);
  }
  o.title = String(pos[0] || "").trim();
  o.body = o.bodyFile ? fs.readFileSync(o.bodyFile, "utf8") : pos[1] !== undefined ? String(pos[1]) : "";
  if ([...o.title].length < 4) throw new Error('標題要寫清楚（至少 4 個字）：npm run issue -- "標題" "內文"');
  if (!o.body.trim()) throw new Error("內文不能空：寫哪一天、哪一步、為什麼（或 --body-file 檔案）");
  return { title: o.title, body: o.body.trim() + "\n", labels: o.labels };
}
// gh api 的參數（純函式，測試用）：-f 是字串欄位，內文含換行、引號都安全
function apiArgs(issue, repo = REPO) {
  return ["api", "-X", "POST", `repos/${repo}/issues`, "-f", `title=${issue.title}`, "-f", `body=${issue.body}`, ...issue.labels.flatMap(l => ["-f", `labels[]=${l}`]), "--jq", ".html_url"];
}
// 抄到還沒上線的必寫句就回傳那幾天 ["2026-W52 d7"]；沒有回傳 []。讀不到會丟錯
// 已經上線的檔和以前的必寫句裡出現過的字不算（叫法、重複的前情不是劇透）
function spoiledDays(issue, { root = ROOT, now = Date.now() } = {}) {
  const G = require("../../test/load_shared.cjs").load();
  const { fixedLines } = require("../content/day/day_lib.cjs");
  const today = G.taipeiDay(now), weeks = JSON.parse(fs.readFileSync(path.join(root, "content", "story", "帳本.json"), "utf8")).extend.weeks;
  const seen = [], later = [];
  for (const [week, w] of Object.entries(weeks)) {
    const monday = G.isoMonday(week);
    for (let n = 1; monday && n <= 7; n++) {
      const texts = fixedLines(w && w.script && w.script["d" + n]).map(m => bare(m.text));
      if (G.addDays(monday, n - 1) <= today) {
        seen.push(...texts);
        const file = path.join(root, "content", "weeks", week, "d" + n + ".json");
        if (fs.existsSync(file)) seen.push(bare(fs.readFileSync(file, "utf8")));
      } else later.push({ day: week + " d" + n, texts });
    }
  }
  const text = bare(issue.title) + "\n" + bare(issue.body), old = seen.join("\n");
  const runs = line => { const c = [...line], size = Math.min(SPOIL_RUN, c.length); return c.length < SPOIL_MIN ? [] : c.slice(0, c.length - size + 1).map((_, i) => c.slice(i, i + size).join("")); };
  return later.filter(d => d.texts.some(line => runs(line).some(r => text.includes(r) && !old.includes(r)))).map(d => d.day);
}
// 開以前擋一次。只有「真的抄到」才丟錯；檢查自己壞掉（帳本讀不到、格式變了）照開，出事通報不能卡在這裡
function guard(issue, opts, warn = console.warn) {
  let days;
  try { days = spoiledDays(issue, opts); } catch (e) { warn("⚠ 沒辦法查有沒有抄到還沒上線的必寫句（" + e.message + "），照開。自己看一下內文"); return; }
  if (days.length) throw new Error(`Issue 是公開的，標題或內文抄到還沒上線的必寫句（${days.join("、")}）。不要貼原句，改寫成「${days[0]} 的必寫句」這種說法，再開一次`);
}
function create(issue) { guard(issue); return ghRun(apiArgs(issue)).out; }

if (require.main === module) {
  try { console.log("✓ 開好了：" + create(parseArgs(process.argv.slice(2)))); } catch (e) { console.error("✗ " + e.message); process.exit(1); }
}
module.exports = { parseArgs, apiArgs, create, spoiledDays, guard };
