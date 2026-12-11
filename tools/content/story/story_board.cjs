// 線的總表：一條線一行，看得到玩家最後一次看到哪一句、下一次在哪、什麼時候收。
//   npm run story:board                 全部列出來
//   npm run story:board -- --strict     收線週各處對不上就 exit 1（npm test 用）
// 清單用 content/story/registry.json；收線週以 mysteries.closeBy 為準。不產生要進 git 的檔。
"use strict";
const fs = require("fs"), path = require("path");
const { load } = require("./player_text.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const QUIET_WEEKS = 3; // 在用的線超過這麼多週沒出現就提醒
// ISO 週換成連續的號碼（有 53 週的年也不會跟隔年第一週撞在一起）
const weekNo = w => { const m = /^(\d{4})-W(\d{2})$/.exec(w || ""); if (!m) return null; const jan4 = Date.UTC(+m[1], 0, 4), mon = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * 864e5; return Math.round((mon + (+m[2] - 1) * 6048e5) / 6048e5); };

function board({ rows, registry, today, nowWeek }) {
  const lines = [], warnings = [];
  for (const s of registry.list) {
    if (s.status === "dropped") continue;
    const words = (s.ext && s.ext.length ? s.ext : s.words) || [];
    const hit = rows.filter(r => words.some(w => r.text.includes(w)));
    const seen = hit.filter(r => r.live && weekNo(r.week) !== null);
    const last = seen.sort((a, b) => (a.week + a.day).localeCompare(b.week + b.day)).pop() || null;
    const next = hit.find(r => !r.live) || null;
    const quiet = last ? weekNo(nowWeek) - weekNo(last.week) : null;
    lines.push({ id: s.id, name: s.name, status: s.status, payoff: s.payoff, last, next, quiet });
    if (s.status !== "paid" && quiet !== null && quiet > QUIET_WEEKS) warnings.push(`${s.id}：${quiet} 週沒出現了（最後一次 ${last.week} d${last.day}）`);
    if (s.status === "live" && !last) warnings.push(`${s.id}：標成在用，但玩家還沒看過`);
  }
  return { lines, warnings };
}
// 謎（帳本 mysteries）：沒收的都列，過了收線週要看得出來
function mysteryLines(ledger, nowWeek) {
  const lines = ((ledger.mysteries || {}).list || []).filter(m => m.status !== "closed").map(m => ({ id: m.id, q: m.q, closeBy: m.closeBy, late: m.closeBy < nowWeek }));
  return { lines, warnings: lines.filter(m => m.late).map(m => `${m.id}：收線週 ${m.closeBy} 過了，還沒標收`) };
}
// 支線（帳本 sideArcs）：沒停掉的，要在這週或之後排得到一步
function arcLines(ledger, nowWeek) {
  const lines = [], warnings = [];
  for (const a of ((ledger.sideArcs || {}).list || [])) {
    if (a.stop) continue;
    const next = Object.keys(a.plan || {}).sort().find(w => w >= nowWeek) || null;
    lines.push({ id: a.id, name: a.name, next, what: next ? a.plan[next] : "" });
    if (!next) warnings.push(`${a.id}：支線沒有排下一步（排進 sideArcs 的 plan，或寫 stop 和原因）`);
  }
  return { lines, warnings };
}
// 同一個謎，各處寫的收線週要一樣
function closeIssues(ledger) {
  const errors = [], closeBy = new Map((ledger.mysteries.list || []).map(m => [m.id, m.closeBy]));
  ((ledger.extend.collect || {}).rows || []).forEach(r => {
    if (r.kind !== "謎" || !closeBy.has(r.under)) return;
    if (r.week !== closeBy.get(r.under)) errors.push(`${r.under}：mysteries.closeBy 是 ${closeBy.get(r.under)}，extend.collect 寫 ${r.week}（以 closeBy 為準，把另一處改掉）`);
  });
  return errors;
}

function checkAll(o = {}) {
  const t = load(o);
  const registry = o.registry || JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "registry.json"), "utf8"));
  const r = board({ rows: t.rows, registry, today: t.today, nowWeek: t.G.isoWeek(t.today) });
  const a = arcLines(t.ledger, t.G.isoWeek(t.today));
  const m = mysteryLines(t.ledger, t.G.isoWeek(t.today));
  return { ...r, arcs: a.lines, mysteries: m.lines, warnings: r.warnings.concat(a.warnings, m.warnings), errors: closeIssues(t.ledger) };
}

module.exports = { board, arcLines, mysteryLines, closeIssues, checkAll, QUIET_WEEKS };

if (require.main === module) {
  const r = checkAll();
  const cut = s => (s.length > 36 ? s.slice(0, 36) + "…" : s);
  const at = x => (x ? `${x.week} ${x.day ? "d" + x.day : ""} ${x.where}「${cut(x.text)}」` : "—");
  if (!process.argv.includes("--strict")) {
    r.lines.sort((a, b) => (b.quiet === null ? 99 : b.quiet) - (a.quiet === null ? 99 : a.quiet))
      .forEach(l => console.log(`${l.name}（${l.id}）${l.status}　收：${l.payoff || "—"}\n  最後看到：${at(l.last)}${l.quiet ? `（${l.quiet} 週前）` : ""}\n  下一次：${l.next ? at(l.next) + "［未上線］" : "劇本裡沒有"}`));
    r.mysteries.sort((a, b) => a.closeBy.localeCompare(b.closeBy)).forEach(m => console.log(`謎 ${m.id}「${m.q}」收：${m.closeBy}${m.late ? "（過期沒標收）" : ""}`));
    r.arcs.forEach(a => console.log(`支線 ${a.name}（${a.id}）下一步：${a.next ? a.next + "　" + a.what : "沒排"}`));
    console.log("");
  }
  r.warnings.forEach(x => console.log("警告 " + x));
  r.errors.forEach(x => console.log("✗ " + x));
  console.log(r.errors.length ? `線的總表：${r.errors.length} 處沒過` : `線的總表：${r.lines.length} 條線，收線週沒有打架，${r.warnings.length} 個提醒`);
  if (process.argv.includes("--strict")) process.exit(r.errors.length ? 1 : 0);
}
