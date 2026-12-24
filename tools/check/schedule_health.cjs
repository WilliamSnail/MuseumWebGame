// 每日排程有沒有跑起來（11-22，Yuga 排程檢視第 5 項）：每天早上（排程 03:37 開跑，06:00 起才看）看幾次，今天的 dN.json 還沒在 main 上、也沒有開著的 PR 帶它，就寫進 GitHub issue「自動流程失敗通報」（跟 actions_health 同一則）。
// 12-24 以前只排 07:17 一次：GitHub 的定時晚了七、八個小時，都下午兩三點才跑，12-23 那次整個跳過。現在早上每 15 分鐘排一次，「預約公告」跑完也順便跑一次；同一天只通報一次。
// 排程完全沒跑起來（雲端沒醒、PR 沒開）以前沒有人會知道。暫停中（content/schedule/settings.json 的 pause、pauseWeeks）不檢查。
//   node tools/check/schedule_health.cjs            本機看用（要有 gh 才看得到開著的 PR；沒有 gh 就只看 main 上有沒有）
//   node tools/check/schedule_health.cjs --issue    缺了就開 issue 或在開著的那則下面留言（.github/workflows/schedule-health.yml 用）
//   node tools/check/schedule_health.cjs --date 2026-11-23   指定日期（測試）
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");

const FROM = "06:00"; // 台灣時間，這之前還在寫（週一要排整週，比較久）
// 台灣現在幾點幾分。05:00 換日，00:00～04:59 算前壹天的深夜，不看
const tooEarly = (now = Date.now()) => { const hm = new Date(now + 8 * 3600e3).toISOString().slice(11, 16); return hm < FROM; };
// 純函式（測試用）：{ date, week, weekday, paused, onMain（dN.json 在 main 上嗎）, openPrFiles（開著的 PR 動到的檔名們）, weekJsonOnMain（週一才看）}
// 回傳 { ok, skip, reason }
function scheduleCheck({ date, week, weekday, paused, onMain, openPrFiles = [], weekJsonOnMain = true }) {
  const file = `content/weeks/${week}/d${weekday}.json`;
  if (paused) return { ok: true, skip: true, reason: `排程暫停中，不檢查（${date}）` };
  if (weekday === 1 && !weekJsonOnMain && !openPrFiles.includes(`content/weeks/${week}/week.json`)) return { ok: false, reason: `${date} 是週一，${week} 的 week.json 還沒在 main 上、也沒有開著的 PR（排程沒寫成？）` };
  if (onMain) return { ok: true, reason: `${file} 已經在 main 上` };
  if (openPrFiles.includes(file)) return { ok: true, reason: `${file} 在開著的 PR 裡（還沒合併）` };
  return { ok: false, reason: `今天（${date}）的 ${file} 還沒在 main 上，也沒有開著的 PR 帶它：每日排程可能沒跑起來（雲端 03:37 排程、claude.ai 的排程設定）` };
}
function gather(date, G) {
  const { spawnSync } = require("../dev/child.cjs");
  const week = G.isoWeek(date), weekday = G.dow ? G.dow(date) : ((new Date(date + "T00:00:00Z").getUTCDay() + 6) % 7) + 1;
  let settings = null; try { settings = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "schedule", "settings.json"), "utf8")); } catch (e) { /* 沒有設定檔＝沒暫停 */ }
  const paused = !!(settings && (settings.pause === true || (Array.isArray(settings.pauseWeeks) && settings.pauseWeeks.includes(week))));
  let openPrFiles = [];
  const r = spawnSync("gh", ["pr", "list", "--state", "open", "--limit", "50", "--json", "number,files"], { encoding: "utf8" });
  if (r.status === 0) { try { openPrFiles = JSON.parse(r.stdout).flatMap(pr => (pr.files || []).map(f => f.path)); } catch (e) { /* 讀不到就當沒有 */ } }
  return { date, week, weekday, paused, onMain: fs.existsSync(path.join(ROOT, "content", "weeks", week, `d${weekday}.json`)), openPrFiles, weekJsonOnMain: fs.existsSync(path.join(ROOT, "content", "weeks", week, "week.json")) };
}
module.exports = { scheduleCheck, gather, tooEarly };
if (require.main === module) {
  const { load } = require("../../test/load_shared.cjs"), G = load(), a = process.argv.slice(2), i = a.indexOf("--date");
  const date = i >= 0 ? a[i + 1] : G.taipeiDay(Date.now()); // 台灣日期（05:00 換日）：07:17 跑的時候 UTC 還是前一天，不能用 UTC 的日期
  if (a.includes("--issue") && tooEarly()) { console.log(`（${FROM} 以前還在寫，先不看）`); process.exit(0); }
  const r = scheduleCheck(gather(date, G));
  console.log((r.ok ? "✓ " : "✗ ") + r.reason);
  if (!r.ok && a.includes("--issue")) {
    const { report, SELF_CLOSE } = require("./actions_health.cjs");
    report(`每日排程檢查 ${date}（tools/check/schedule_health.cjs）：\n\n- ${r.reason}\n\n（${SELF_CLOSE}）`, `每日排程檢查 ${date}`);
  }
  process.exit(r.ok || a.includes("--issue") ? 0 : 1); // --issue：已經通報了，工作流程不用再變紅
}
