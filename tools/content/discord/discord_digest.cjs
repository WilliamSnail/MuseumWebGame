// 印出今天的館訊（今天發布的館方公告標題），給 .github/workflows/discord-digest.yml 手動補發、dry 看內容用。
// 現在每天的館訊是 18:17 跟傍晚行情合成一則，由伺服器發（functions/stock/evening_post.js，11-28 起）；這支和 20:00 的彙整都不再定時發。
// 歷史：11-15 翊文「Discord更新太洗板了」→ 每天一則、晚上 8 點（20:00）；11-27 翊文「這兩個整合一起 就18:17發一次」。
//   公告照 NOTICE_AREAS 分段列標題（公告內容在 content/notices/，打包成 shared/game/notices.js 的 NOTICES）。今天沒有公告就印空的。
//   node tools/content/discord/discord_digest.cjs [--date 2026-11-15]   印出要發的文字（沒有就印空的）；workflow 拿去給 tools/content/discord/discord_post.cjs --say 發
// 大更新要馬上發：ship --say-now "……"（或 npm run say）。
const path = require("path"), { pathToFileURL } = require("url");
const imp = f => import(pathToFileURL(path.join(__dirname, "..", "..", "..", "shared", f)).href);

// list：今天的公告；回傳要發的文字（沒有就 ""）。純函式，測試用
async function main() {
  require("../notice/notices_build.cjs").write(); // shared/game/notices_data.js 不進 git，先產生
  const { NOTICES, NOTICE_AREAS, noticeArea } = await imp("game/notices.js");
  const { taipeiDay } = await imp("core/logic.js");
  const { dcDigestText } = await imp("discord/out.js"); // 組字在 shared/discord/out.js（伺服器排程也用同壹份）
  const a = process.argv.slice(2), i = a.indexOf("--date"), day = i >= 0 ? a[i + 1] : taipeiDay(Date.now());
  process.stdout.write(dcDigestText(NOTICES, day, noticeArea, NOTICE_AREAS));
}
if (require.main === module) main().catch(e => { console.error("✗ " + e.message); process.exit(1); });
