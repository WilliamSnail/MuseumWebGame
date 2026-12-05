// 最近上線：從維護日誌產生 docs/維護日誌/最近上線.md（翊文 11-29：現況要自己跟上進度，選「提醒＋自動最近上線」）
// 每天的排程上線前跑一次（排程說明第二節表格第 8 步），所以每天都是新的；只有排程寫這份，不會跟別的 PR 撞。
// 用法：npm run recent            重寫
//       npm run recent -- --days 14  看更久（預設 7 天）
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const DIR = path.join(ROOT, "docs", "維護日誌"), OUT = path.join(DIR, "最近上線.md");
function readLogs(dir = DIR) {
  const out = [];
  for (const y of fs.readdirSync(dir).filter(x => /^\d{4}$/.test(x))) {
    for (const f of fs.readdirSync(path.join(dir, y)).filter(x => x.endsWith(".md"))) {
      const t = fs.readFileSync(path.join(dir, y, f), "utf8");
      const field = k => ((t.match(new RegExp("^" + k + ":\\s*(.+)$", "m")) || [])[1] || "").trim();
      const m = f.match(/^(\d{2})-(\d{2})_([^_]+)_(.+)\.md$/);
      if (!m) continue;
      out.push({ file: `${y}/${f}`, date: field("日期").slice(0, 10) || `${y}-${m[1]}-${m[2]}`, who: m[3], topic: m[4], type: field("類型"), status: field("狀態") });
    }
  }
  return out.sort((a, b) => (b.date + b.file).localeCompare(a.date + a.file));
}
function render(logs, today, days) {
  const from = new Date(Date.parse(today) - days * 86400000).toISOString().slice(0, 10);
  const recent = logs.filter(l => l.date >= from && l.date <= today);
  const byDay = new Map();
  recent.forEach(l => { if (!byDay.has(l.date)) byDay.set(l.date, []); byDay.get(l.date).push(l); });
  const out = ["# 最近上線（自動產生）", "", `> 由 \`npm run recent\` 從維護日誌產生，每天排程上線前跑。**不要手改**。最後產生：${today}（最近 ${days} 天，${recent.length} 篇）。`,
    "> 現在的樣子看 `docs/現況.md`，還沒做完的看 `docs/未來更新.md`；這份只列「最近改了什麼」。", ""];
  // 只列玩家感覺得到、或改了做法的：文件類不列；每天排程的劇情（週劇情、每日劇情）合成一行。日誌的「狀態」常常合併後沒改，不顯示
  const daily = l => /^(週劇情|每日劇情)/.test(l.topic);
  for (const [d, ls] of byDay) {
    const shown = ls.filter(l => l.type !== "文件" && !daily(l)), story = ls.filter(daily), docs = ls.filter(l => l.type === "文件" && !daily(l));
    out.push(`## ${d}`, "");
    if (story.length) out.push(`- 劇情｜每天排程寫的今天（${story.map(l => l.topic.replace(/^(週劇情|每日劇情)\s*/, "")).join("、")}）`);
    shown.forEach(l => out.push(`- ${l.type || "？"}｜${l.topic}（${l.who}）→ \`docs/維護日誌/${l.file}\``));
    if (docs.length) out.push(`- 文件 ${docs.length} 篇（${docs.slice(0, 3).map(l => l.topic).join("、")}${docs.length > 3 ? "…" : ""}）`);
    out.push("");
  }
  return out.join("\n");
}
module.exports = { readLogs, render };
if (require.main === module) {
  const i = process.argv.indexOf("--days"), days = i > 0 ? +process.argv[i + 1] : 7;
  const { todayStr } = require(path.join(ROOT, "test", "load_shared.cjs")).load();
  fs.writeFileSync(OUT, render(readLogs(), todayStr(), days));
  console.log("寫好 docs/維護日誌/最近上線.md");
}
