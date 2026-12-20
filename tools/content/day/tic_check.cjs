// 同一招一天不要用太多次（翊文 12-18：「不能看起來是流水帳」；三位讀者讀 2026-W51 前四天，「溫的」「腳跟」「看完了？」都數到十幾次）
// repeat_check 查整句重複，這支查「同一種寫法」：溫的、蹲、看完了？、括號裡的你……
// 帳本劇本的必寫句、讀懂（照抄的）、財報新聞、Discord 用的 real 不算。
// 用法：node tools/content/day/tic_check.cjs [--week 2026-W52]   印每天的次數；day:check --strict 只擋今天
const fs = require("fs"), path = require("path");
const { fixedLines } = require("./day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const FROM = "2026-W52";
// max：一天最多幾次（W47～W49 平常的日子都在這以下；W50、W51 讀者嫌多的日子會超過）
const TICS = [
  { name: "溫的、熱的", re: /溫的|溫溫|還溫|還熱|是熱的/g, max: 2, hint: "換成看得到的變化：少了什麼、換了位置、誰動過" },
  { name: "腳跟、蹲", re: /腳跟|蹲/g, max: 5, hint: "一天留最有力的一處，其他用別的動作" },
  { name: "「看完了？」開頭", re: /[看讀做簽聽摸找畫喝數走問][完過好到]了？/g, max: 2, hint: "交代人直接說他自己的事，不要每個都先問一句" },
  { name: "括號裡「你…」收尾", re: /[(（]你/g, max: 3, hint: "只留今天最重的那一句" },
  { name: "秤重", re: /秤/g, max: 2, hint: "是一個角色的習慣，不是每個人的" },
  { name: "沒有人…", re: /沒有人|沒人/g, max: 3, hint: "改成有人做了什麼" },
  { name: "八下", re: /八下/g, max: 2, hint: "敲聲一天一次就夠" },
];
const SKIP = ["market", "real", "understand"];
const textOf = v => {
  if (typeof v === "string") return v.includes("<") ? "" : v + "\n"; // svg、html 不看
  if (v && typeof v === "object") return Object.values(v).map(textOf).join("");
  return "";
};
const countIn = (text, re) => (String(text).match(re) || []).length;
// day：dN.json；must：帳本劇本今天的必寫句。回傳每一招 [{ name, n, max, hint }]（必寫句裡的扣掉）
function ticCounts(day, must = []) {
  const body = textOf(Object.fromEntries(Object.entries(day || {}).filter(([k]) => !SKIP.includes(k))));
  const fixed = (must || []).filter(m => m && m.text && !["讀懂", "市場"].includes(m.where)).map(m => m.text).join("\n");
  return TICS.map(t => ({ name: t.name, n: Math.max(0, countIn(body, t.re) - countIn(fixed, t.re)), max: t.max, hint: t.hint }));
}
function ticIssues(week, day, must) {
  if (!(week >= FROM)) return [];
  return ticCounts(day, must).filter(t => t.n > t.max).map(t => `同一招用太多次：${t.name} ${t.n} 次（一天最多 ${t.max}，劇本必寫句不算）。${t.hint}`);
}
module.exports = { FROM, TICS, ticCounts, ticIssues };
if (require.main === module) {
  const a = process.argv.slice(2), i = a.indexOf("--week"), dir = path.join(ROOT, "content", "weeks");
  const week = i >= 0 ? a[i + 1] : fs.readdirSync(dir).filter(x => /^\d{4}-W\d{2}$/.test(x)).sort().pop();
  const led = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "帳本.json"), "utf8"));
  const script = ((led.extend && led.extend.weeks && led.extend.weeks[week]) || {}).script || {};
  for (let d = 1; d <= 7; d++) {
    const f = path.join(dir, week, `d${d}.json`);
    if (!fs.existsSync(f)) continue;
    const rows = ticCounts(JSON.parse(fs.readFileSync(f, "utf8")), fixedLines(script["d" + d]));
    console.log(`${week} d${d}　${rows.map(t => `${t.name} ${t.n}${t.n > t.max ? `（超過 ${t.max}）` : ""}`).join("｜")}`);
  }
}
