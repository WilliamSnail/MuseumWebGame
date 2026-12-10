// 入口文件要寫「最後確認」日期（11-29，翊文：新人跟在做的人都能 navigate 嗎；研究：過期的文件比沒有更糟）
//   沒寫日期：npm test 擋。
//   超過 STALE_DAYS 天沒確認：只印提醒（不擋，不然日子到了 CI 會自己紅）；每月新人演練時順手更新。
// 寫法：文件開頭 12 行內一行「最後確認：YYYY-MM-DD（誰、確認了什麼）」或「最後更新：YYYY-MM-DD…」。
// 用法：node tools/check/doc_fresh.cjs
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..");
const STALE_DAYS = 60;
// 入口文件：新人和正在做的人第一個會打開的。新加的入口文件加進來
const ENTRY = [
  "README.md", "AGENTS.md", "docs/README.md", "docs/現況.md", "docs/未來更新.md",
  "docs/規則/架構.md", "docs/規則/界線.md", "docs/規劃/README.md", "docs/規劃/劇情/README.md",
  "docs/操作/加一個新展品.md", "docs/操作/新人演練.md", "content/README.md", "content/schedule/README.md", "content/schedule/steps.md", "content/schedule/rules.md", "tools/README.md",
];
const DATE_RE = /最後(?:確認|更新)：\s*(\d{4}-\d{2}-\d{2})/;
function dateOf(text) { const m = String(text).split("\n").slice(0, 12).join("\n").match(DATE_RE); return m ? m[1] : null; }
function daysBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 86400000); }
function check(today, read = f => fs.readFileSync(path.join(ROOT, f), "utf8"), list = ENTRY) {
  const errors = [], stale = [];
  for (const f of list) {
    let t; try { t = read(f); } catch (e) { errors.push(`${f}：找不到這個入口文件（改名了就改 tools/check/doc_fresh.cjs 的 ENTRY）`); continue; }
    const d = dateOf(t);
    if (!d) { errors.push(`${f}：開頭 12 行內要有「最後確認：YYYY-MM-DD（誰、確認了什麼）」`); continue; }
    const n = daysBetween(d, today);
    if (n > STALE_DAYS) stale.push(`${f}：最後確認是 ${d}，已經 ${n} 天（照 docs/操作/新人演練.md 看一遍再更新日期）`);
  }
  return { errors, stale };
}
module.exports = { ENTRY, STALE_DAYS, dateOf, check };
if (require.main === module) {
  const { todayStr } = require(path.join(ROOT, "test", "load_shared.cjs")).load();
  const { errors, stale } = check(todayStr());
  stale.forEach(x => console.log("提醒 " + x));
  errors.forEach(x => console.log("✗ " + x));
  console.log(errors.length ? `入口文件的日期：${errors.length} 處沒過` : `入口文件的日期：都有（${stale.length} 份超過 ${STALE_DAYS} 天）`);
  process.exit(errors.length ? 1 : 0);
}
