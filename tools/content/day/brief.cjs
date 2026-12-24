// 今天寫這張（決定 0203；翊文 12-20：「從排程的角度看時，會不會覺得混亂不知怎麼撰寫」「缺什麼」）
// 以前寫一天要讀約 4.5 萬字，真正用得到的約 3 千字，還缺「今天為什麼會發生」「誰是誰」（12-20 請一位讀者假裝排程實際讀過）。
// 12-22 拿四天的這張給三個沒看過劇情的人試（清楚 6、精簡 5）：同一件事講三遍、週日不知道接哪、「前情」不知道放哪，改掉了。改這張以後再找人盲測一次。
// 這張只印今天用得到的：昨天留的 carry、這週的故事、今天的劇本、今天一定要有的。沒印在這裡的就是今天不用管。
//   npm run day:brief [-- --date 2026-12-22]
// 故事那兩格由寫劇本的人填在帳本 extend.weeks.<週>.script：
//   story：{ plain: 這週到底在講什麼（白話三四句，連謎底都寫）, who: [{ name, means }], hide: [還不能寫破的事＋哪天才說] }
//   dN.because：今天為什麼會發生（接昨天的哪件事）
const fs = require("fs"), path = require("path");
const { outsideOf } = require("../story/event_check.cjs");
const { writeDay, cellarOf, mapJobOf, dayLines } = require("./day_lib.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");
const { carryPart, SELF_CHECK, ticRowsFor } = require("./carry.cjs");
const { TICS } = require("./tic_check.cjs");
const STORY_FROM = "2026-W52"; // 這週起劇本要有 story 和每天的 because（day:check --strict 擋）
const asList = x => Array.isArray(x) ? x : [];
const isObj = x => !!x && typeof x === "object" && !Array.isArray(x);
const str = x => typeof x === "string" && x.trim().length > 0;

// 劇本有沒有講清楚這週的故事（純函式）
function storyErrors(week, script) {
  if (!(week >= STORY_FROM) || !isObj(script)) return [];
  const E = [], w = `帳本 extend.weeks.${week}.script`, s = script.story;
  if (!isObj(s) || !str(s.plain)) E.push(`${w}.story.plain 要寫：這週到底在講什麼（白話三四句，連謎底都寫，只給寫的人看）`);
  else if (!asList(s.who).length || asList(s.who).some(x => !x || !str(x.name) || !str(x.means))) E.push(`${w}.story.who 要寫：這週出場的是誰（name＝畫面上的叫法，means＝他其實是誰）`);
  const gaps = [1, 2, 3, 4, 5, 6, 7].filter(n => !str((script["d" + n] || {}).because));
  if (gaps.length) E.push(`${w} 缺 ${gaps.map(n => "d" + n).join("、")} 的 because：今天為什麼會發生（接昨天的哪件事）。寫不出來就是劇本沒講清楚`);
  return E;
}

// 會擋的數字和要跟著登記的東西（12-20 試寫 W52 d1：寫的人沒有這幾行，只能一直跑檢查試錯）
function limitLines(G) {
  const N = G.NUM.story, T = G.STORY_TASKS, pts = Object.keys(T).filter(k => T[k].pts && T[k].when !== "weekly").map(k => `${k} ${T[k].pts}`).join("、");
  return [
    "  寫的時候就照這些數字（會擋）：",
    `    任務：6 個種類不重複，積分合起來 140～175，拿滿 ${N.pts.dayCap} 分最慢 ${N.dailyMinutes} 分鐘內；同一種一週最多 2 次。積分：${pts}`,
    `    獎勵：任務、書、房間、特展全部加起來，靈感最多 ${N.dayBudget.insp}、心情最多 ${N.dayBudget.mood}；每個任務都要有 reward`,
    `    同一招（必寫句不算）：${TICS.map(t => `${t.name}最多 ${t.max} 次`).join("、")}`,
    "    新的 clue id：加進 content/story/registry.json 裡它講的那樣東西的 clues（沒有那樣東西就加一列；寫在帳本 mysteries 不算），不然算「沒有主」",
    "    房間：格式在 day:new 的骨架，必寫句已經放好，改「待寫」就好。一間最多 3 句，必寫句超過 3 句就分成兩間；id 用英文，week.json 的 spot 任務填這個 id",
    "    這週新的劇情線：week.json 的 lines 和帳本的 lines 都要有同一個 id",
  ];
}

// 明天的原因；週日的明天是下週 d1（12-22 盲測：三個沒看過劇情的都說「指令沒說明天接到哪」）
function tomorrowLine(ledger, G, date, n, script) {
  if (n < 7) return (script["d" + (n + 1)] || {}).because || "（劇本沒寫）";
  const w = G.isoWeek(G.addDays(date, 1)), next = ((ledger.extend && ledger.extend.weeks && ledger.extend.weeks[w]) || {}).script;
  return next && next.d1 && str(next.d1.because) ? `下週一　${next.d1.because}` : "下週的劇本還沒寫。今天只收這週的，不要自己開頭";
}
// 兩週一段的前一週玩家看到什麼（這一週的上面已經印了）
function weekSeen(ledger, G, date) {
  const w = G.isoWeek(G.addDays(date, -7)).slice(5), r = asList(((((ledger.main || {}).core || {}).arc || {}).weeks)).find(a => a && String(a.week).startsWith(w));
  return r ? `。上週玩家看到的：${r.看得到}` : "";
}
// 季節線那一章要寫什麼（盲測：只印章名，沒有人知道要寫什麼）
function chapterTell(ledger, week, title) {
  const ch = asList(ledger.seasonal && ledger.seasonal.lines).flatMap(l => asList(l && l.chapters)).find(c => c && c.week === week && c.title === title);
  return ch && asList(ch.tell).length ? `。一本書寫這幾件：${ch.tell.join("；")}` : "";
}
// 「你補的」一件事一行：劇本用「　【標題】」分段
const freeLines = s => String(s).split(/　(?=【)/).map(t => t.trim()).filter(Boolean);

// 前幾天的原因只留事情，括號裡「劇本沒寫、不要編」那種交代那天已經用過了
const noAside = s => String(s || "").replace(/（[^（）]*(不要|沒寫|沒有定)[^（）]*）/g, () => "");

// ctx：day_plan 的 gatherFor；p：planDay；回傳整張字
function briefText({ ledger, G, date, p, ticRows = [], reads = {}, due = "" }) {
  const n = p.weekday, d = "d" + n, L = [], B = s => L.push(s);
  const x = (ledger.extend && ledger.extend.weeks && ledger.extend.weeks[p.week]) || null, script = x && x.script, sc = script && script[d], outs = outsideOf(ledger, p.week, d);
  B(`【今天寫這張】${date}（${p.week} ${d}）`);
  B("照這張寫就好。沒印在這裡的，今天不用管；怎麼做某一樣東西，再查 content/schedule/rules.md。");
  if (p.paused) { B("★ 暫停中：什麼都不寫。"); return L.join("\n"); }
  B(""); B("■ 一、這週的故事（只給你看，不要寫破）");
  const s = script && script.story;
  if (isObj(s)) {
    B("  " + s.plain);
    if (asList(s.who).length) { B("  誰是誰："); s.who.forEach(w => B(`    ${w.name}＝${w.means}`)); }
    if ([1, 2, 3, 4, 5, 6, 7].some(k => str((script["d" + k] || {}).because))) {
      B("  到今天為止（★是今天；這是原因，給你看的，不是都能寫出來）：");
      for (let k = 1; k <= n; k++) B(`    ${k === n ? "★" : "　"}d${k} ${k === n ? (script[d] || {}).because || "（沒寫）" : noAside((script["d" + k] || {}).because) || "（沒寫）"}`);
      B(`  明天會接到（先不要寫，今天的字不要跟它打架）：${tomorrowLine(ledger, G, date, n, script)}`);
    }
    if (asList(s.hide).length) { B("  還不能寫破："); s.hide.forEach(h => B(`    ・${h}`)); }
  } else B(`  ★劇本沒有 story${x && x.question ? `。這週的問題：${x.question}` : ""}`);
  B(""); B("■ 二、昨天留給今天的"); B(carryPart({ ledger, G, date, ticRows, reads }));
  B(""); B("■ 三、今天的事");
  if (sc) {
    if (!str(sc.because)) B("  ★劇本沒寫今天為什麼會發生（because）");
    B("  動筆前先定一句：今天之後什麼回不去了（誰答應了、什麼被收走、什麼少了）。寫成玩家看得到的畫面，放進書或房間，存 carry 時寫進 one");
    B(`  場景：${sc.scene}`);
    B("  必寫句（原樣放，不改寫；旁邊可以補半句交代。放哪：前情＝recap，幕＝scene，今日特展＝show，公佈欄＝board，讀懂＝understand）：");
    asList(sc.must).forEach(m => B(`    ${m.where}：${m.text}${m.see ? `　see（抄進 understand）：${m.see}` : ""}`));
    asList(sc.add).forEach(m => B(`    ${m.where}：${m.text}　（定稿後補的，也要原樣放：${m.why}）`));
    const rooms = asList(sc.must).concat(asList(sc.add)).filter(m => m && m.where === "房間").length;
    if (rooms > 3) B(`    （房間有 ${rooms} 句，分成 ${Math.ceil(rooms / 3)} 間，day:new 的骨架已經分好）`);
    asList(sc.san).forEach(m => B(`    理智（${m.where}）：${m.spec}　${m.why || ""}`));
    { const c = cellarOf(ledger, p.week, n); B(c ? `  地下：今天的場景〈${c.scene.title}〉已經寫好、審過，day:new 會放進 cellarScene${c.task ? "，也放好壹個去地下找東西的任務" : ""}。不要改字；adds 的房間照舊寫，不要再講同一件事` : "  地下：今天沒有寫好的場景，不寫 cellarScene；adds 的房間照舊寫"); }
    if (mapJobOf(ledger, p.week, n)) B("  地圖：今天館外有壹個地方變了，day:new 會放好「去地圖上找哪裡變了」的任務。不要改字；市場那則照放，別的地方不要再寫出是哪裡");
    if (sc.free) freeLines(sc.free).forEach((t, i) => B(i ? `    ${t}` : `  你補的：${t}`));
    outs.forEach(e => {
      B(e.where === "市場" ? `  館外今天（算在 market 3 則裡；原樣放，不解釋，書和任務不用再講）：title「${e.title}」，tone 用 flat，line：` : `  館外今天（放在${e.where}${e.title || ""}；原樣放，不解釋）：`);
      B("    " + (e.see || e.what));
      if (e.understood) B(`    這則後面放讀懂：${e.understood}`);
      if (e.line) B("    （地圖會自己換句子，不用寫）");
    });
    if (n === 3 && x.relic) B(`  館藏日：${x.relic}`);
    if (script.choice && asList(sc.must).some(m => m && m.where === "讀懂")) B(`  收尾的選擇（原樣放進 understand 的 choice）：${JSON.stringify(script.choice)}`);
  } else B("  ★今天沒有劇本：不要自己寫，照 steps.md 第五節。");
  if (x) {
    const u = n === 7 && asList(x.closes).length && x.cost && x.cost.understand;
    ["dread", "cost", "pepe", "horror"].forEach(k => { const f = x[k]; if (f && f.day === d && !(k === "cost" && u)) B(`  今天要做到（必寫句裡已經有就不用另外寫；沒有才放在${f.where}）：${f.what}${f.san && !String(f.what).includes(f.san) ? `　理智 ${f.san}` : ""}`); });
    if (n === 7 && asList(x.closes).length) B(`  今天收線：${x.closes.join("、")}${u ? `。understand 這樣填（原樣抄；沒列的欄位照 content/README.md 自己補）：${JSON.stringify(Object.assign({}, u, { note: undefined, more: undefined }))}` : `（understand 的 id 是 u-加謎的 id；旁白、san 看帳本 extend.weeks.${p.week}.cost）`}`);
  }
  const plan = ((ledger.weeks || {})[p.week] || {}).plan, planned = dayLines(plan, n);
  // 季節線的書：週一排在之後的天，今天就不提；沒排或過了還沒放，今天放
  const later = [1, 2, 3, 4, 5, 6, 7].filter(k => k > n && dayLines(plan, k).some(t => t.includes("季節線")));
  if (planned.length) planned.filter(t => !/^照劇本[。]?$/.test(t)).forEach(t => B(`  週一排給今天的：${t}`));
  else if (n > 1 && !sc) B("  ★週一沒有寫今天要放什麼（weeks.<週>.plan 的「d" + n + "：」）：跑 npm run day:plan 看「支線」「線索」還有哪條沒放");
  if (n === 7 && p.unit && p.unit.which === 2) B(`  這壹段的進展（第 ${p.unit.no} 段「${p.unit.title}」到今天結束）：主線章節書最後多壹頁「這壹段」，3～5 行排好兩週看到的事、結尾壹個問句；跑 npm run ledger -- written 填 main.units 的 written${weekSeen(ledger, G, date)}`);
  const beats = [p.isBeatDay && p.beat && p.beat.beat].concat(asList(p.beat && p.beat.extras)).filter(b => b && (b.day === undefined || b.day === d));
  beats.forEach(b => B(`  揭露 ${b.id}：${b.detail}（放在${asList(b.channels).map(c => c.where + (c.clue ? "，要 clue" : "")).join("、")}）`));
  // 有館外的事那天，季節線的書往後一天（一天一件事；週日以前一定放得完）
  asList(p.chapters).filter(c => !c.written && !(n > 1 && (later.length || (outs.length && n < 6)))).forEach(c => B(`  季節線「${c.title}」這週還沒放書${n === 7 ? "：★今天一定要放" : n === 1 ? "：今天決定這週哪天放（d7 以前），寫進 weeks.<週>.plan 那天的「dN：」（要有「季節線」三個字）" : "：★今天放（週一排在今天，或排的那天沒放到）"}${chapterTell(ledger, p.week, c.title)}`));
  B(""); B("■ 四、今天一定要有的（day:check --strict 會擋）");
  const g = p.dayGaps || {}, mark = ok => ok ? "✓" : "☐";
  B(`  ${mark(g.books)} 1～2 本書，至少一本講今天的事（2～6 頁，一頁 120 字內）　${mark(false)} 6 個每日任務（每個有交代的人）`);
  B(`  ${mark(g.svg)} 今日特展 3～5 幅，至少 1 幅新的 svg　${mark(g.clue)} 至少一條 clue　☐ 佩佩的東西至少一樣`);
  B(`  ${p.market && p.market.weekend ? "（週末不用 market）" : `${mark(g.market)} market 3 則`}　☐ 一個梗`);
  limitLines(G).forEach(B);
  if (n === 7) B('  ☐ "ending": true 的結局書　☐ 主線章節書　☐ week.json 的 answer');
  const days = [p.holiday && (typeof p.holiday === "string" ? p.holiday : p.holiday.name)].concat(asList(p.funDays).map(f => f && f.name || f), asList(p.calendar).map(c => c.name)).filter(Boolean);
  B(`  搭得上才寫：${days.length ? "今天的日子（" + days.join("、") + "）、" : ""}時事。其他沒列的欄位今天不用寫`);
  if (due) { B(""); B(due); }
  B(""); SELF_CHECK.forEach(B);
  return L.join("\n");
}

function main() {
  const { load } = require("../../../test/load_shared.cjs"), G = load(), { gatherFor, planDay } = require("./day_plan.cjs"), a = process.argv.slice(2), i = a.indexOf("--date");
  const date = i >= 0 ? a[i + 1] : writeDay();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || "")) throw new Error("--date 要寫成 2026-12-22");
  const ctx = gatherFor(date, G), p = planDay(ctx);
  let reads = {}, due = "";
  try { reads = JSON.parse(fs.readFileSync(path.join(ROOT, "content", "story", "day_reads.json"), "utf8")); } catch (e) { /* 還沒有試讀紀錄 */ }
  // 到期清單只印今天真的要動手的；快到期的、伏筆、設定回收週一看 day:plan（寫劇本的人處理）
  try { const D = require("./due.cjs"); due = D.format(D.gather(date, G).filter(r => r.late && !/伏筆|設定回收/.test(r.kind))); } catch (e) { due = "到期清單跑不出來：" + e.message; }
  console.log(briefText({ ledger: ctx.ledger, G, date, p, reads, due, ticRows: p.weekday > 1 ? ticRowsFor(ctx.ledger, p.week, p.weekday - 1) : [] }));
}
if (require.main === module) { try { main(); } catch (e) { console.error(e.message); process.exit(1); } }
module.exports = { STORY_FROM, storyErrors, briefText, limitLines };
