// 每日排程的幾支腳本共用的小函式（11-16 每日排程優化：day_check --strict、day_new、day_pr、ledger reveal／written／day 以前各寫各的）
// 全部是純函式（不讀檔、不連網），test/tools/sched_tools.test.cjs 用假資料測。
//   asList、isObj          小工具
//   collectClues(day)      今天的檔放了哪些 clue：[{ id, where（書／房間／今日特展／其他）, title }]（同壹個 id 只算壹次）
//   isMainBook(book, wk)   這本書是不是主線章節書（line 是 main-sN，或 week.json 的 lines 裡那條 kind 是 main）
//   hasDayLine(list, n)    帳本的 hooks、ties、memes 這種清單，有沒有「dN：」開頭的那壹行
//   hasPlaceholder(day)    今天的檔還有沒有「待寫」（day:new 的骨架留的記號，沒改掉不能上線）
//   CONTENT_PLACEHOLDER    上面那個記號
const asList = v => Array.isArray(v) ? v : v ? [v] : [];
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const CONTENT_PLACEHOLDER = "待寫";

// 沿著 books／show.works／adds（房間）找 clue；其他地方（casino、real…）有 "clue" 也算，歸在「其他」
function collectClues(day) {
  const out = [], seen = new Set();
  const add = (id, where, title) => { if (typeof id === "string" && id && !seen.has(id)) { seen.add(id); out.push({ id, where, title: title || "" }); } };
  const deep = (o, where, title) => {
    if (Array.isArray(o)) { o.forEach(x => deep(x, where, title)); return; }
    if (!isObj(o)) return;
    const t = typeof o.title === "string" ? o.title : title;
    if (typeof o.clue === "string") add(o.clue, where, t);
    Object.keys(o).forEach(k => { if (k !== "clue") deep(o[k], where, t); });
  };
  if (!isObj(day)) return out;
  Object.keys(day).forEach(k => {
    const where = k === "books" ? "書" : k === "show" ? "今日特展" : k === "adds" ? "房間" : "其他";
    deep(day[k], where, "");
  });
  return out;
}

const MAIN_LINE = /^main-s\d+$/;
function isMainBook(book, wk) {
  if (!isObj(book) || !book.line) return false;
  if (MAIN_LINE.test(book.line)) return true;
  return asList(wk && wk.lines).some(l => isObj(l) && l.id === book.line && l.kind === "main");
}

const hasDayLine = (list, n) => asList(list).some(x => typeof x === "string" && new RegExp(`^d${n}\\s*[：:]`).test(x.trim()));
const hasPlaceholder = day => JSON.stringify(day || {}).includes(CONTENT_PLACEHOLDER);

// 劇本某一天要原樣放的句子：must（試讀過、定稿）加 add（定稿後才補的，決定 0206）。要看「哪些句子會原樣出現」的工具都用這支，不要自己讀 must
const fixedLines = sc => asList(isObj(sc) && sc.must).concat(asList(isObj(sc) && sc.add)).filter(m => isObj(m) && typeof m.text === "string");
// 週一排給第 n 天的事：weeks.<週>.plan 裡「dN：」開頭的那幾行，day:brief 那天會印（決定 0206）
const dayLines = (list, n) => asList(list).flatMap(x => String(x).split("\n")).filter(x => hasDayLine([x], n)).map(x => x.trim().replace(/^d\d\s*[：:]\s*/, () => "")).filter(Boolean);
// 劇本那天的說明（free）裡，選項的結果和照選擇換的字：題本要印出來，不然讀者以為選了沒有差（12-22）
const choiceNote = sc => {
  const t = isObj(sc) && typeof sc.free === "string" ? sc.free : "", at = t.search(/幕：「［|照選擇換字/);
  return at < 0 ? "" : t.slice(at).replace(/任務、[^。「」]*照常。$/, () => "");
};
// 帳本寫好、審過的地下場景（extend.weeks.<週>.cellar.dN：{ scene, task }；沒寫給 null）。放在 script 外面：地下是另外審的，改它不用把整週劇本重讀
const cellarOf = (ledger, week, n) => { const x = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[week], c = x && x.cellar && x.cellar["d" + n]; return isObj(c) && isObj(c.scene) ? c : null; };
// 地下場景自帶的地圖（map、high 是一列一列的格子）不是玩家看到的字：追蹤表和原味收字以前先拿掉（不然 "0000000" 被當成劇情數字、一列算一句）
const noGrid = sc => (isObj(sc) ? Object.fromEntries(Object.entries(sc).filter(([k]) => k !== "map" && k !== "high")) : sc);
// 這週地下的主場、慢慢變的那樣東西：帳本 cellar.week，週一原樣放進 week.json 的 cellarWeek
const cellarWeekOf = (ledger, week) => { const x = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[week], w = x && x.cellar && x.cellar.week; return isObj(w) ? w : null; };
// 排程要寫哪一天：看台灣的日曆日期，不看遊戲的 05:00 換日（翊文 12-23：「能讓排程在5點前做好」）。
// 03:37 跑，寫的是 05:00 就要打開的那一天；05:00 以後跟遊戲的今天一樣。只給寫內容的工具用，遊戲和伺服器照舊用 taipeiDay
const writeDay = (now = Date.now()) => new Date(now + 8 * 3600000).toISOString().slice(0, 10);
// 這天館外變了、要帶人去地圖上找的（大事表 main.core.events 有 spot 又寫了 task 的）→ 每日任務。一天最多一個（同一種任務一天只能一個）
const mapJobOf = (ledger, week, n) => { const e = asList(ledger && ledger.main && ledger.main.core && ledger.main.core.events).find(x => isObj(x) && x.spot && isObj(x.task) && x.week === week && (x.day || "d1") === "d" + n); return e ? Object.assign({ kind: "map", at: e.spot, reward: { mood: 1 } }, JSON.parse(JSON.stringify(e.task))) : null; };
// 拚經濟頁的三行：帳本 extend.weeks.<週>.econArc（審過的），週一原樣放進 week.json 的 econArc
const econArcOf = (ledger, week) => { const x = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[week]; return x && isObj(x.econArc) ? x.econArc : null; };
module.exports = { noGrid, econArcOf, mapJobOf, writeDay, cellarWeekOf, cellarOf, dayLines, fixedLines, choiceNote, asList, isObj, collectClues, isMainBook, hasDayLine, hasPlaceholder, CONTENT_PLACEHOLDER };
