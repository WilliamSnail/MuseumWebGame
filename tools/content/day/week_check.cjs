// 每週劇情的內容檢查：node tools/content/day/week_check.cjs（npm test 會跑；排程開 PR 之前也跑）
// 檢查 content/weeks/（週包、備用週、備用的一天）、content/story/帳本.json、content/schedule/settings.json。
// 規則照 docs/規劃/劇情/每週劇情.md 第五、六、十二節；格式見 content/README.md。
// 有錯（errors）就失敗；警告（warnings，例如到期還沒收的伏筆）只印出來，排程要寫進 PR。
// 別的檔可以 require 這支，用 checkContent({ files, ledger, settings, today }) 檢查記憶體裡的內容（test/story/week_check.test.cjs）。
const fs = require("fs"), path = require("path");
const { writeDay, fixedLines } = require("./day_lib.cjs");
const { load } = require("../../../test/load_shared.cjs");
const { eventSlotOk } = require("../discord/announce.cjs");
const { checkExtend } = require("./extend_check.cjs");
const cellarDay = require("../scene/scene_day.cjs"); // 地下的場景、去地下找東西的任務
const G = load();

const ROOT = path.join(__dirname, "..", "..", "..");
const WEEKS = path.join(ROOT, "content", "weeks");
const { choiceRuns, choiceShape, petDay } = require("./choice_check.cjs");
const { voteShape, voteMerge } = require("./vote_check.cjs"); // 照投票結果分版的內容
const LEDGER = path.join(ROOT, "content", "story", "帳本.json");
const SETTINGS = path.join(ROOT, "content", "schedule", "settings.json");

// 字數（畫面上看得到的字；書頁不算換行）
const LIMITS = { foeName: 12, foeText: 40, foeCard: 80, weeklyWords: 40, weekTitle: 16, summaryLine: 60, lineName: 16, anomalyTitle: 24, anomalyText: 60, board: 44, recap: 60,
  bookTitle: 16, spine: 6, page: 120, bookHint: 40, showTitle: 14, showIntro: 60, workTitle: 14, workLine: 50,
  roomTitle: 14, roomHint: 26, roomIntro: 50, roomLine: 50, choiceLabel: 16, resultText: 50, svgText: 40, real: 50, realMax: 3,
  understandText: 80, understandFrom: 24, understandHint: 40, understandPerDay: 2, understandNeedMax: 6, // 線索和看懂（shared/story/clues.js）
  yugaSays: 40, yugaDone: 40 }; // Yuga Bot 交代的任務（每日任務的 giver、says、done）
// 禁用字（新聞的界線：docs/規劃/劇情/每週劇情.md 第三節、docs/規則/界線.md）。有就擋。英文字母一律擋（品牌、Pepe），B1 這種樓層和 1D3 這種骰子例外
// 選舉、投票、兩岸、戰爭、宗教這類一般的字可以寫（翊文 11-09：館內的展品投票選館長；「可以拿掉」；決定 0037）；擋的是真實的職位、政黨、組織、人名
const BANNED = [
  "總統", "立委", "議員", "政府", "國民黨", "民進黨", "民眾黨", "親民黨", "時代力量", "台灣基進", "共產黨", "藍營", "綠營",
  "賴清德", "蔡英文", "馬英九", "柯文哲", "韓國瑜", "侯友宜", "盧秀燕", "鄭麗文", "朱立倫", "蔣萬安", "黃國昌", "蕭美琴", "卓榮泰", "習近平", "川普", "拜登", "普丁",
  "中共", "解放軍", // 真實組織的名字，跟政黨同一條規矩
  "死亡", "死掉", "死者", "喪生", "罹難", "遇難", "傷亡", "屍體", "地震", "海嘯", "土石流", "火災", "爆炸", "車禍", "空難", "墜機",
  "殺人", "謀殺", "自殺", "槍", "炸彈", "恐攻", "綁架", "毒品", "詐騙", "搶劫",
  "病毒", "疫情", "疫苗", "癌症", "醫院", "處方", "療效",
  "佩佩蛙", "納粹", "卍", "希特勒",
  "賓士", "全家", "萊爾富", "星巴克", "麥當勞", "肯德基", "鼎泰豐", "臉書", "任天堂", "迪士尼", "寶可夢", "台積電", "可口可樂", "蘋果手機",
];
// 世界股市新聞（market）多擋的：真實的公司、人名、指數、機構（對照 functions/stock/tw.js、stock_us.js 的真實代號；名字只在這裡擋，不進遊戲），
// 預測和買賣建議（只能寫已經發生的事）。遊戲裡的名字（銀蘋果工坊等）先拿掉再比，免得「蘋果」誤擋。數字和百分比壹律不准寫（不能像真實價格）
const MARKET_BANNED = ["輝達", "超微", "聯發科", "鴻海", "台達電", "中華電", "台積", "蘋果公司", "特斯拉", "微軟", "谷歌", "亞馬遜", "英特爾", "那斯達克", "納斯達克", "道瓊", "標普", "費半", "費城半導體", "加權指數", "台灣加權", "華爾街", "聯準會", "央行", "證交所", "證券交易所", "馬斯克", "黃仁勳", "蘇姿丰", "庫克", "蓋茲", "巴菲特", "目標價", "預測", "預期", "預計", "將會", "明天會", "明日", "看漲", "看跌", "買進", "賣出", "建議", "推薦", "穩賺", "必漲", "必跌", "利多", "利空"];
// 世界市場 12-19 起的寫法（content/schedule/rules.md 一之十）：標題先寫哪個市場，櫃台的人壹天最多講壹句。以前的日子不管。
const MARKET_V2 = "2026-12-19", MARKET_PLACES = ["海外：", "島上："], MARKET_COUNTER = "櫃台";
function marketV2Errors(list, date) {
  if (!date || date < MARKET_V2 || !Array.isArray(list)) return [];
  const e = [];
  list.forEach((x, i) => { if (x && typeof x.title === "string" && !MARKET_PLACES.some(p => x.title.startsWith(p))) e.push(`第 ${i + 1} 則的標題要用「${MARKET_PLACES.join("」或「")}」開頭（讀者分不清是哪個市場）`); });
  const n = list.filter(x => x && typeof x.line === "string" && x.line.includes(MARKET_COUNTER)).length;
  if (n > 1) e.push(`櫃台的人壹天最多講壹句（現在 ${n} 則都有），放在最適合的那則`);
  return e;
}
const MOODS = [null, "開心", "傷心", "生氣"];
const POWER = { 1: [11, 13], 2: [15, 16], 3: [17, 19], 4: [19, 21], 5: [20, 23] }; // 跟 test/content/check_systems.cjs 的 RANGES 一樣
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
// 拚經濟的政策卡（dN.json 的 policy，決定 0200；content/schedule/rules.md 一之十之三）：檢查一張，回錯誤字串陣列。world:card 和 week_check 共用。
// 卡面不評論真實政策成敗：除了 BANNED（政黨、真人、災難）和 MARKET_BANNED（真公司、預測），再擋指控、官司、貪腐、成敗的字。
const POLICY_BANNED = ["貪汙", "貪污", "弊案", "收賄", "賄賂", "官司", "起訴", "判決", "羈押", "醜聞", "失敗", "成功", "失靈", "爛尾", "浪費", "黑箱", "圖利", "抗議", "罷免", "選舉", "公投"];
function checkPolicyCard(x, G) {
  const e = [];
  if (!isObj(x)) return ["要是 { title, line, fx, market }"];
  Object.keys(x).filter(k => !["title", "line", "fx", "market"].includes(k)).forEach(k => e.push(`不認得的欄位「${k}」`));
  for (const [k, max] of [["title", 14], ["line", 40]]) { const t = x[k]; if (typeof t !== "string" || !t.trim() || [...t.trim()].length > max) e.push(`${k} 要是 1～${max} 字`); }
  if (x.fx !== undefined && !G.ECON_CARD_FX.includes(x.fx)) e.push(`fx 要是 ${G.ECON_CARD_FX.join("、")} 其中一個（或不寫）`);
  if (x.market !== undefined && !G.WORLD_MARKETS.some(m => m.id === x.market)) e.push(`market 要是 ${G.WORLD_MARKETS.map(m => m.id).join("、")} 其中一個（或不寫）`);
  [x.title, x.line].forEach(t => {
    if (typeof t !== "string") return;
    const hit = BANNED.concat(MARKET_BANNED, POLICY_BANNED).find(b => t.includes(b));
    if (hit) e.push(`有不能寫的字「${hit}」（真名、政黨、預測、指控、成敗；決定 0048、0200）`);
    if (/[0-9０-９%％]/.test(t)) e.push("不要寫數字和百分比");
    if (/[A-Za-z]/.test(t)) e.push("畫面不寫英文字母");
    if (/[@<>`*_~|\\]|:\/\//.test(t)) e.push("不要有連結、@、markdown 符號");
    if (t.includes("一")) e.push("畫面的字用「壹」，不用「一」");
  });
  if (!e.length && !G.casEconCardOk(x)) e.push("遊戲讀不進來（casEconCardOk 不過）");
  return e;
}
const isInt = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const len = s => [...String(s).replace(/\n/g, "")].length;
const RECAP_FROM = "2026-11-30"; // 這天起每天要有 recap（本週頁的「前情」）
// 劇本的必寫句要放得進今天的檔：超過那個地方的字數上限，排程原樣放就過不了檢查（11-29：W49 d1 公佈欄兩句 84 字，上限 44）
// 公佈欄、前情是整個欄位壹串字，同壹天的句子加起來算；其他地方壹句壹行
const SCRIPT_LIMITS = { 公佈欄: { max: LIMITS.board, sum: true }, 公佈欄或書: { max: LIMITS.page }, 前情: { max: LIMITS.recap, sum: true }, 房間: { max: LIMITS.roomLine }, 今日特展: { max: LIMITS.workLine }, 書: { max: LIMITS.page }, 任務: { max: LIMITS.weeklyWords }, 讀懂: { max: LIMITS.understandText } };
const SCRIPT_LIMIT_FROM = "2026-W49";
function scriptLengthIssues(ledger) {
  const out = [], weeks = (ledger && ledger.extend && ledger.extend.weeks) || {};
  Object.keys(weeks).filter(k => k >= SCRIPT_LIMIT_FROM && weeks[k] && weeks[k].script).forEach(k => {
    for (let n = 1; n <= 7; n++) {
      const sc = weeks[k].script["d" + n], must = fixedLines(sc);
      if (!sc) continue;
      const at = `extend.weeks.${k}.script.d${n}`;
      if (!(Array.isArray(sc.must) ? sc.must : []).some(m => m && m.where === "前情")) out.push(`${at} 要有壹句「前情」（每天開頭一句，只放畫面）`);
      Object.keys(SCRIPT_LIMITS).forEach(w => {
        const L = SCRIPT_LIMITS[w], xs = must.filter(m => m.where === w);
        const list = L.sum ? (xs.length ? [xs.map(m => m.text).join("")] : []) : xs.map(m => m.text);
        list.forEach(t => { if (len(t) > L.max) out.push(`${at} 的「${w}」必寫句太長，放不進今天的檔（${len(t)} 字，最多 ${L.max}）：${t.slice(0, 20)}…`); });
      });
      must.filter(m => m.text.includes("一")).forEach(m => out.push(`${at} 的必寫句是畫面上的字，用「壹」：${m.text.slice(0, 20)}…`));
    }
  });
  return out;
}
const asList = v => Array.isArray(v) ? v : v ? [v] : [];

// 讀 content/weeks/ 下面所有的 .json：{ "2026-W46/week.json": 內容 }。讀不出來的放進 bad
function readWeeks(dir = WEEKS) {
  const files = {}, bad = [];
  if (!fs.existsSync(dir)) return { files, bad };
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).forEach(e => {
    const p = path.join(d, e.name);
    if (e.isDirectory()) return walk(p);
    if (!e.name.endsWith(".json")) return;
    const rel = path.relative(dir, p).split(path.sep).join("/");
    try { files[rel] = JSON.parse(fs.readFileSync(p, "utf8")); } catch (err) { bad.push(`${rel}：JSON 讀不出來（${err.message}）`); }
  });
  walk(dir);
  return { files, bad };
}
const readJSON = f => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { return { __bad: e.message }; } };

// files：readWeeks 的結果；ledger：帳本；settings：排程設定；today：台灣的今天（不給就照現在）
// 內容有照投票結果分版的（tools/content/day/vote_check.cjs）：分版本身查壹次，其他檢查三個結果各跑壹遍
function checkContent(args = {}) {
  const picks = choiceShape(args.files || {}, G); // 照自己選過的換字（choice_check.cjs）：寫法查壹次，其他檢查每個版本各跑壹遍
  if (picks.has) { const rs = choiceRuns(args.files, G).map(files => checkContent(Object.assign({}, args, { files }))), all = k => [...new Set(rs.flatMap(r => r[k]))]; return { errors: picks.errors.concat(all("errors")), warnings: all("warnings"), lib: G.storyLibrary(args.files) }; }
  const shape = voteShape(args.files || {}, G);
  if (!shape.has) return checkOnce(args);
  const runs = G.NUM.story.vote.options.map(vote => ({ vote, result: checkOnce(args, vote) }));
  return { errors: shape.errors.concat(voteMerge(runs, "errors")), warnings: voteMerge(runs, "warnings"), lib: G.storyLibrary(args.files) };
}
function checkOnce({ files = {}, bad = [], ledger = null, settings = null, today = null, map = null, ctx = {}, due = false } = {}, vote) {
  const errors = bad.slice(), warnings = [];
  const E = (where, msg) => errors.push(`${where}：${msg}`), W = (where, msg) => warnings.push(`${where}：${msg}`);
  today = today || process.env.WEEK_CHECK_TODAY || writeDay();
  const N = G.NUM.story;

  // ---------- 畫面上的字 ----------
  const text = (where, s, max, o = {}) => {
    if (typeof s !== "string" || !s.trim()) { if (!o.optional) E(where, "要有字"); return; }
    if (max && len(s) > max) E(where, `太長了（${len(s)} 字，最多 ${max}）`);
    if (s.includes("一")) E(where, "畫面上的字用「壹」，不要用「一」（決定 0001）");
    const hit = BANNED.find(w => s.includes(w));
    if (hit) E(where, `有禁用字「${hit}」（docs/規劃/劇情/每週劇情.md 第三節）`);
    if (/[A-Za-z]/.test(s.replace(/B\d/g, "").replace(/\d+D\d+/g, ""))) E(where, "不要有英文字母（品牌、別人的作品名；樓層寫 B1 可以）");
    [...s.matchAll(/\[\[(.+?)\|(.+?)\]\]/g)].forEach(m => { if (!G.BOOK_ACTION_IDS.includes(m[2])) E(where, `書裡可以點的字，動作「${m[2]}」不存在（只能用 ${G.BOOK_ACTION_IDS.join("、")}）`); });
    const braces = s.replace(/\{(圖鑑格數|組合總數)\}/g, "");
    if (/[{}]/.test(braces)) E(where, "大括號只能寫 {圖鑑格數}（牆上的）、{組合總數}（相乘的）、{petName}（大小寫要一樣）");
  };
  // 幕（12-18，shared/story/scenes.js；格式 content/README.md「幕」）：那天起照順序演，演完記在自己存檔
  const sceneSeen = {};
  const sceneOk = (where, s, date, ctx) => {
    if (!isObj(s)) { E(where, "scene 要是 { id, title, until, beats, plate?, duty? }"); return; }
    Object.keys(s).forEach(k => { if (!["id", "title", "until", "beats", "plate", "duty"].includes(k)) E(where, `不認得「${k}」（只能 id、title、until、beats、plate、duty）`); });
    if (typeof s.id !== "string" || !G.SCENE_ID_RE.test(s.id)) E(where, `id「${s.id}」寫法不對（s- 開頭，小寫英文、數字、-）`);
    else if (sceneSeen[s.id]) E(where, `id「${s.id}」已經用在 ${sceneSeen[s.id]}`);
    else { sceneSeen[s.id] = where; if (ctx.scenes) ctx.scenes.add(s.id); }
    text(where + ".title", s.title, 12);
    if (typeof s.until !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s.until) || (date && (s.until < date || s.until > G.addDays(date, 14)))) E(where + ".until", "until 要是日期，在這天到 14 天後之間（過了就不自己跳，收在圖書館）");
    if (s.plate !== undefined && !G.SCENE_PLATES.includes(s.plate)) E(where + ".plate", `plate 只能是 ${G.SCENE_PLATES.join("、")}`);
    if (s.duty !== undefined && s.duty !== true) E(where + ".duty", "duty 只能寫 true");
    if (!Array.isArray(s.beats) || !s.beats.length || s.beats.length > 60) { E(where + ".beats", "beats 要 1～60 個"); return; }
    let rec = 0;
    s.beats.forEach((b, i) => {
      const bw = `${where}.beats[${i}]`;
      if (!isObj(b)) { E(bw, "要是 { text } 或 { ask }"); return; }
      if (b.ask !== undefined) {
        Object.keys(b).forEach(k => { if (!["ask", "record"].includes(k)) E(bw, `不認得「${k}」（問題只能 ask、record）`); });
        if (!Array.isArray(b.ask) || b.ask.length < 2 || b.ask.length > 3) { E(bw + ".ask", "ask 要 2～3 個選項"); return; }
        b.ask.forEach((o, j) => {
          const ow = `${bw}.ask[${j}]`;
          if (!isObj(o)) { E(ow, "要是 { label, again?, max?, after? }"); return; }
          text(ow + ".label", o.label, 8);
          if (o.again !== undefined) { text(ow + ".again", o.again, 60); if (j === b.ask.length - 1) E(ow, "最後壹個選項不能寫 again（按了要能往下走）"); }
          if (o.after !== undefined) text(ow + ".after", o.after, 60);
          Object.keys(o).forEach(k => { if (!["label", "again", "max", "after"].includes(k)) E(ow, `不認得「${k}」（選項只能 label、again、max、after）`); });
          if (o.max !== undefined && (o.again === undefined || !Number.isInteger(o.max) || o.max < 2 || o.max > 5)) E(ow + ".max", "max 要配 again，是 2～5 的整數（按到第幾次等於按最後壹個）");
        });
        if (b.record !== undefined && b.record !== true) E(bw + ".record", "record 只能寫 true");
        if (b.record) rec++;
        return;
      }
      Object.keys(b).forEach(k => { if (!["text", "show"].includes(k)) E(bw, `不認得「${k}」（壹句只能 text、show）`); });
      text(bw + ".text", typeof b.text === "string" ? b.text.split("{name}").join("名") : b.text, 120); // {name}：畫面換成館友名
      if (b.show !== undefined && !G.SCENE_SHOWS.includes(b.show)) E(bw + ".show", `show 只能是 ${G.SCENE_SHOWS.join("、")}`);
    });
    if (rec > 1) E(where + ".beats", "record 的問題壹幕最多壹個");
  };
  const lines = (where, arr, lo, hi, max) => {
    if (!Array.isArray(arr) || arr.length < lo || arr.length > hi) { E(where, `要 ${lo}～${hi} 行`); return; }
    arr.forEach((s, i) => text(`${where}[${i}]`, s, max));
  };
  const rewardOk = (where, r, o = {}) => {
    if (r == null) { if (!o.optional) E(where, "要有獎勵"); return; }
    if (!isObj(r)) { E(where, "獎勵要寫成 { insp, mood, items }"); return; }
    Object.keys(r).forEach(k => { if (!["insp", "mood", "items"].concat(o.room ? ["skill"] : []).includes(k)) E(where, k === "skill" ? "技能成長只能放在房間的獎勵（adds、anomaly.room）" : `獎勵不認得「${k}」（週章由遊戲自己給，不要寫）`); });
    if ("skill" in r && !G.SKILLS.includes(r.skill)) E(where, `沒有「${r.skill}」這個技能（${G.SKILLS.join("、")}）`);
    if ("insp" in r && !isInt(r.insp, 1, 10)) E(where, "insp 要是 1～10 的整數");
    if ("mood" in r && !isInt(r.mood, 1, 10)) E(where, "mood 要是 1～10 的整數");
    if ("items" in r) {
      if (!Array.isArray(r.items) || r.items.length > 2) E(where, "items 最多 2 樣");
      else r.items.forEach(id => { if (!G.STORY_ITEMS[id]) E(where, `沒有「${id}」這種東西（shared/story/core.js 的 STORY_ITEMS）`); });
    }
    if (!o.optional && !r.insp && !r.mood && !(r.items && r.items.length) && !r.skill) E(where, "獎勵是空的");
  };
  const budget = (where, got, cap) => ["insp", "mood", "items", "skills"].forEach(k => { if (got[k] > cap[k]) E(where, `獎勵超過預算：${k} ${got[k]}（最多 ${cap[k]}，NUM.story）`); });

  // ---------- 一間房間（地下收藏庫的格式） ----------
  const roomOk = (where, r, ctx) => {
    if (!isObj(r)) { E(where, "房間要是物件"); return; }
    if (!/^[A-Za-z0-9_-]+$/.test(r.id || "")) E(where, "id 只能用英文、數字、-、_");
    if (!isInt(r.floor, 1, 5)) { E(where, "floor 要是 1～5"); return; }
    text(where + ".title", r.title, LIMITS.roomTitle);
    text(where + ".hint", r.hint, LIMITS.roomHint);
    if (typeof r.hint === "string" && !/^去 /.test(r.hint)) E(where + ".hint", "下一步只說去哪裡、做什麼，寫成「去 B1 …」");
    if (typeof r.hint === "string" && !r.hint.includes(`B${r.floor}`)) E(where + ".hint", `要寫是哪一層（B${r.floor}）`);
    text(where + ".intro", r.intro, LIMITS.roomIntro, { optional: true });
    lines(where + ".lines", r.lines, 1, 3, LIMITS.roomLine);
    if (!MOODS.includes(r.mood === undefined ? null : r.mood)) E(where, "mood 只能是 開心／傷心／生氣／null");
    if (r.color != null && !G.storyOptOk("顏色", r.color)) E(where, `color「${r.color}」不是手作坊的顏色`);
    if (r.line != null && !ctx.lineIds.has(r.line)) E(where, `line「${r.line}」不在這週的 lines 裡`);
    if (!Array.isArray(r.choices) || r.choices.length < 2 || r.choices.length > 3) E(where, "choices 要 2～3 個");
    else r.choices.forEach((c, i) => {
      const cw = `${where}.choices[${i}]`, ck = (c && c.check) || {};
      text(cw + ".label", c && c.label, LIMITS.choiceLabel);
      if (ck.type === "power") { const [lo, hi] = POWER[r.floor]; if (!isInt(ck.target, lo, hi)) E(cw, `B${r.floor} 的強度門檻要在 ${lo}～${hi}`); }
      else if (ck.type === "skill") { if (!G.SKILLS.includes(ck.skill)) E(cw, `沒有「${ck.skill}」這個技能`); if (!isInt(ck.mod, -20, 20)) E(cw, "mod 要是 -20～20"); }
      else if (ck.type === "san") { const m = G.sanMax(ck.spec); if (!m.ok) E(cw, `理智檢定「${ck.spec}」寫法不對（例如 0/1D4）`); else if (m.fail > 8) E(cw, "理智檢定失敗最多扣 8 點"); }
      else if (ck.type !== "none") E(cw, "check.type 只能是 power／skill／san／none");
      const out = (k, o) => {
        if (!isObj(o)) { if (k === "success" || ck.type !== "none") E(`${cw}.${k}`, "要有結果"); return; }
        text(`${cw}.${k}.text`, o.text, LIMITS.resultText);
        if ("insp" in o && !isInt(o.insp, 1, 5)) E(`${cw}.${k}`, "insp 要是 1～5");
        if ("myth" in o && o.myth !== 1) E(`${cw}.${k}`, "myth 最多 1");
        if ("san" in o && !/^\+?\d*D\d+$|^\+?\d+$/.test(String(o.san))) E(`${cw}.${k}`, `san「${o.san}」寫法不對（例如 1D3、+1D2）`);
        if ("san" in o && !String(o.san).startsWith("+") && G.sanMax(`0/${o.san}`).fail > 4) E(`${cw}.${k}`, "房間的結果最多扣 4 點理智");
        if ("injure" in o && o.injure !== true) E(`${cw}.${k}`, "injure 只能寫 true");
      };
      out("success", c && c.success);
      if (ck.type !== "none") out("fail", c && c.fail);
    });
    rewardOk(where + ".reward", r.reward, { room: true });
    // 技能成長要真的挑戰過：有 none 的選項就不用挑戰，直接算過（決定 0032）
    if (isObj(r.reward) && r.reward.skill && asList(r.choices).some(c => c && c.check && c.check.type === "none")) E(where + ".reward", "獎勵有技能成長的房間，不能有 check.type none 的選項（不挑戰也算過）");
  };

  // ---------- 一幅畫（今日特展） ----------
  const workOk = (where, w) => {
    if (!isObj(w)) { E(where, "要是物件"); return; }
    if (w.svg != null) { // 排程自己畫的新畫（決定 0031 補充）：只准畫圖的標籤和屬性，畫面也會再淨化一次
      if (w.art != null) E(where, "art 和 svg 只能寫一個");
      const r = G.sanitizeSvg(w.svg, "c-");
      r.errors.forEach(m => E(where + ".svg", m));
      r.texts.forEach(t => text(where + ".svg 裡的字", t, LIMITS.svgText));
    } else if (!G.SHOW_ART.includes(w.art)) E(where, `art 只能是 ${G.SHOW_ART.join("、")}，或用 svg 自己畫（不畫 Pepe 的樣子）`);
    if (w.rarity !== undefined && !isInt(w.rarity, 0, G.NUM.art.tiers.length - 1)) E(where, "rarity 要是 0～3（0 尋常、1 少見、2 珍藏、3 孤品）");
    if (w.failed !== undefined && (w.failed !== true || w.art !== "frog")) E(where, "failed 只能寫 true，而且只能配 art: \"frog\"（掛壹隻失敗作）");
    if (w.art === "frog") {
      if (!isObj(w.pick)) E(where, "frog 要有 pick（手作坊的選項）");
      else Object.entries(w.pick).forEach(([c, v]) => { if (!G.storyOptOk(c, v)) E(where, `pick 的「${c}：${v}」不是手作坊的選項`); });
    } else if ("variant" in w && !isInt(w.variant, 0, 3)) E(where, "variant 要是 0～3");
    if (!Array.isArray(w.fx) && w.fx !== undefined) E(where, "fx 要是陣列");
    (w.fx || []).forEach(f => { if (!G.SHOW_FX.includes(f)) E(where, `fx「${f}」不存在（${G.SHOW_FX.join("、")}）`); });
    if ((w.fx || []).length > 2) E(where, "fx 最多 2 個");
    if (w.frame != null && !G.SHOW_FRAMES.includes(w.frame)) E(where, `frame 只能是 ${G.SHOW_FRAMES.join("、")}`);
    text(where + ".title", w.title, LIMITS.workTitle);
    lines(where + ".lines", w.lines, 1, 3, LIMITS.workLine);
    if (w.san != null) {
      const m = G.sanMax(w.san);
      if (!m.ok) E(where, `san「${w.san}」寫法不對（例如 0/1D4）`);
      else { if (m.success !== 0) E(where, "今日特展的畫，理智檢定成功要不扣（寫成 0/…），「看完今日特展」才不會一定掉理智"); if (m.fail > N.showSanMax) E(where, `理智檢定失敗最多扣 ${N.showSanMax} 點`); }
    }
  };

  // ---------- 賭場的每週收藏（決定 0042）：week.json 的 casino、dN.json 的 casino ----------
  const casItemOk = (where, it, ids) => {
    G.casWkItemProblems(it).filter(p => !/^(name|desc) /.test(p)).forEach(p => E(where, p));
    if (!isObj(it)) return;
    Object.keys(it).forEach(k => { if (!["id", "name", "desc", "when"].includes(k)) E(where, `不認得「${k}」（收藏品只有 id、name、desc、when；獎勵由遊戲自己發）`); });
    text(where + ".name", it.name, G.NUM.casino.titleMax);
    text(where + ".desc", it.desc, G.NUM.casino.week.descMax);
    if (typeof it.id === "string") { if (ids.has(it.id)) E(where, `id「${it.id}」這週用過了（收藏品的 id 一週裡不能重複）`); ids.add(it.id); }
  };
  const casinoWeekOk = (where, c, ids, lineIds, fallback) => {
    const NC = G.NUM.casino.week;
    if (!isObj(c)) { E(where, "要寫成 { title, intro, items, reward }"); return; }
    Object.keys(c).forEach(k => { if (!["title", "intro", "items", "reward", "line"].includes(k)) E(where, `不認得「${k}」`); });
    if (c.line !== undefined && !lineIds.has(c.line)) E(where + ".line", `「${c.line}」不在這週的 lines 裡（賭場收藏是這週的一條劇情線，要先在 lines 宣告，帳本也要有）`);
    if (c.line === undefined && !fallback) W(where, "沒有 line：賭場收藏要算進這週的劇情線（week.json 的 lines 加一條，casino.line 指過去，帳本也記）");
    text(where + ".title", c.title, NC.titleMax);
    text(where + ".intro", c.intro, NC.introMax);
    if (!Array.isArray(c.items) || c.items.length < NC.itemsMin || c.items.length > NC.itemsMax) E(where + ".items", `要 ${NC.itemsMin}～${NC.itemsMax} 件`);
    else c.items.forEach((it, i) => casItemOk(`${where}.items[${i}]`, it, ids));
    const r = c.reward, rw = where + ".reward";
    if (!isObj(r)) { E(rw, "要寫成 { title, souvenir: { name, desc }, story: { title, pages } }"); return; }
    Object.keys(r).forEach(k => { if (!["title", "souvenir", "story"].includes(k)) E(rw, `不認得「${k}」（集滿的獎勵只有稱號、紀念品、小故事；週章由遊戲給，不給靈感）`); });
    text(rw + ".title", r.title, G.NUM.casino.titleMax);
    if (!isObj(r.souvenir)) E(rw + ".souvenir", "要寫成 { name, desc }");
    else { text(rw + ".souvenir.name", r.souvenir.name, G.NUM.casino.titleMax); text(rw + ".souvenir.desc", r.souvenir.desc, NC.souvenirDescMax); }
    if (!isObj(r.story)) E(rw + ".story", "要寫成 { title, pages }（集滿後讀的一小段，接這週的劇情）");
    else {
      text(rw + ".story.title", r.story.title, LIMITS.bookTitle);
      if (!Array.isArray(r.story.pages) || r.story.pages.length < 1 || r.story.pages.length > NC.storyPagesMax) E(rw + ".story.pages", `要 1～${NC.storyPagesMax} 頁`);
      else r.story.pages.forEach((p, i) => text(`${rw}.story.pages[${i}]`, p, NC.pageMax));
    }
  };
  const casinoDayOk = (where, c, ctx, o) => {
    const NC = G.NUM.casino.week;
    if (o.spare) { E(where, "備用的一天不放賭場的收藏（不影響賭場的每週進度）"); return; }
    if (!isObj(c)) { E(where, "要寫成 { item, note }"); return; }
    if (!ctx.hasCasino) E(where, "這週的 week.json 沒有 casino，每天加的收藏品和話不會用到");
    Object.keys(c).forEach(k => { if (!["item", "note"].includes(k)) E(where, `不認得「${k}」（只有 item、note）`); });
    if (c.item === undefined && c.note === undefined) E(where, "item 或 note 至少寫一個");
    if (c.note !== undefined) text(where + ".note", c.note, NC.noteMax);
    if (c.item !== undefined) casItemOk(where + ".item", c.item, ctx.casIds);
  };

  // ---------- 任務 ----------
  const taskOk =(where, t, ctx, when) => {
    if (!isObj(t)) { E(where, "要是物件"); return 0; }
    const K = G.STORY_TASKS[t.kind];
    if (!K) { E(where, `沒有「${t.kind}」這種任務（只能用 ${Object.keys(G.STORY_TASKS).join("、")}；新的種類要寫程式）`); return 0; }
    if (K.when !== "both" && K.when !== when) E(where, `「${t.kind}」不能當${when === "daily" ? "每日" : "每週"}任務`);
    const nMax = when === "daily" ? 2 : 14;
    if ("n" in t && !isInt(t.n, 1, nMax)) E(where, `n 要是 1～${nMax}`);
    const n = t.n || 1;
    if (t.kind === "make") {
      if (t.need != null) {
        if (!isObj(t.need)) E(where, "need 要寫成 { 顏色: \"綠\" }");
        else Object.entries(t.need).forEach(([c, v]) => {
          const o = G.optOf(c, v);
          if (c === "稀有度") E(where, "不要指定稀有度（要靠運氣）");
          else if (!o) E(where, `need 的「${c}：${v}」不是手作坊的選項`);
          else if (when === "daily" && !o.start) E(where, `每日任務只能指定一開始就有的選項，「${v}」不是（大家今天都要做得到）`);
          else if (c === "帽子" && !o.start) E(where, `任務指定的帽子只能是「沒有」或「棒球帽」，「${v}」要用素材造，不一定做得完`);
          else if (o.forbidden || o.mutant || o.gift || o.key) E(where, `「${v}」是特別的選項，不能當任務`);
        });
      }
    }
    if (t.kind === "view") {
      const ex = G.exhibitById(t.exhibit);
      if (!ex) E(where, `沒有「${t.exhibit}」這件展品`);
      else if (when === "daily" && ex.san) E(where, "每日任務不放一定要掉理智的事：只能挑不用理智檢定的畫");
    }
    if (t.kind === "show" && !ctx.day.show) E(where, "這天沒有今日特展");
    if (t.kind === "read" && !ctx.books.has(t.book)) E(where, `book「${t.book}」不是這週${when === "daily" ? "到這天為止" : ""}的書`);
    if (t.kind === "spot" && !ctx.rooms.has(t.room)) E(where, `room「${t.room}」不是這週${when === "daily" ? "到這天為止" : ""}的房間`);
    if (t.kind === "cellar" && !isInt(t.floor, 1, when === "daily" ? 2 : 5)) E(where, `floor 要是 1～${when === "daily" ? 2 : 5}`);
    if (t.kind === "map") { const day = ctx.day && ctx.day.date; if (!t.says) E(where, "「map」要寫 giver、says：提示就是這個任務"); if (typeof t.at !== "string" || (day ? !G.mapChangedOn(t.at, day) : !G.MAP_SPOTS.some(s => s.id === t.at))) E(where, `at「${t.at}」這天在館外地圖上沒有變（只能指那天換句子的點；帳本大事表有 spot 的那幾件）`); }
    if (t.kind === "fetch") cellarDay.fetchTask(G, t, ctx.day || {}, ctx.wk).bad.forEach(m => E(where, m));
    rewardOk(where + ".reward", t.reward);
    return K.min * (["make", "deliver", "fuse", "pillow", "hug"].includes(t.kind) ? n : t.kind === "cellar" ? (t.floor || 1) : 1);
  };

  // ---------- 一本書 ----------
  const bookOk = (where, b, ctx, n) => {
    if (!isObj(b)) { E(where, "要是物件"); return; }
    if (!ctx.lineIds.has(b.line)) E(where, `line「${b.line}」不在 lines 裡（每本書都要掛在存在的劇情線上）`);
    text(where + ".title", b.title, LIMITS.bookTitle);
    text(where + ".spine", b.spine, LIMITS.spine);
    if (!Array.isArray(b.pages) || b.pages.length < 2 || b.pages.length > 6) E(where, "pages 要 2～6 頁");
    else b.pages.forEach((p, i) => text(`${where}.pages[${i}]`, p, LIMITS.page));
    text(where + ".hint", b.hint, LIMITS.bookHint, { optional: true });
    if (b.big !== undefined && (b.big !== true || !(ctx.mainLine && ctx.mainLine.has(b.line)))) E(where, "big 只能寫 true，而且只放在主線（kind main）的書上（大揭曉那本，打開時會轟壹聲）");
    if (b.ending) { if (n !== 7 || ctx.spare) E(where, "ending 只能放在週日（d7）"); return; }
    const u = b.unlock || { type: "now" };
    if (u.type === "find") { if (!ctx.rooms.has(u.room)) E(where, `unlock.room「${u.room}」不是這週到這天為止的房間`); }
    else if (u.type === "task") { if (!ctx.tasks.has(u.task)) E(where, `unlock.task「${u.task}」不是這週到這天為止的任務`); }
    else if (u.type === "scene") { if (!ctx.scenes || !ctx.scenes.has(u.scene)) E(where, `unlock.scene「${u.scene}」不是這週到這天為止的幕`); }
    else if (u.type !== "now") E(where, "unlock.type 只能是 now／find／task／scene（結局寫 ending: true）");
  };

  // ---------- 一天 ----------
  // ctx：這週到前一天為止的東西（lineIds、books、rooms、tasks、ids）
  const dayOk = (where, d, n, ctx, o = {}) => {
    if (!isObj(d)) { E(where, "要是物件"); return; }
    if (!o.spare && d.day !== n) E(where, `day 要是 ${n}（跟檔名一樣）`);
    if (o.date && d.date !== o.date) E(where, `date 要是 ${o.date}（週一 ${o.start} 往後 ${n - 1} 天）`);
    if (o.date && d.date > G.addDays(today, 1)) E(where, `${d.date} 還沒到（今天 ${today}）：還沒到的天不先寫，不然會被先看到（第六節）`);
    if (d.holiday != null && typeof d.holiday !== "string") E(where, "holiday 要是節日的名字或 null");
    text(where + ".board", d.board, LIMITS.board);
    if (d.boardImg !== undefined && !G.BOARD_IMAGES[d.boardImg]) E(where, `boardImg 只能寫：${Object.keys(G.BOARD_IMAGES).join("、")}`);
    if (!o.spare && ((o.date && o.date >= RECAP_FROM) || d.recap !== undefined)) text(where + ".recap", d.recap, LIMITS.recap); petDay(d, where, E, text, o.spare || !o.date, sceneSeen); // 每天開頭的前情（翊文 11-29）；玩家自己打的短字從這天開始
    const ids = (kind, id) => { if (typeof id !== "string" || !id) { E(where, `${kind} 要有 id`); return; } if (ctx.ids.has(id)) E(where, `id「${id}」這週用過了（書、任務、畫、房間的 id 一週裡不能重複）`); ctx.ids.add(id); };
    asList(d.adds).forEach((r, i) => { ids("房間", r && r.id); roomOk(`${where}.adds[${i}]`, r, ctx); if (r && r.id) ctx.rooms.add(r.id); });
    if (asList(d.adds).length > 2) E(where, "一天最多加 2 個房間");
    { const c = cellarDay.dayScene(G, d, (/\d{4}-W\d{2}\/d[1-7]/.exec(where) || [""])[0]); c.bad.forEach(m => E(where, m)); c.warn.forEach(m => W(where, m)); if (asList(d.daily).filter(t => t && t.kind === "fetch").length > 1) E(where, "去地下找東西的任務一天最多一個"); }
    if (o.spare && asList(d.adds).length) E(where, "備用的一天不加房間（不影響主線）");
    // 主線章節書（kind main 的線，排程說明第二節第 3 點：週日「再多放壹本」）不算在每天 1～2 本裡，壹天最多壹本（11-16：W46 序章那本就是被這條擋掉沒放）
    const mainN = asList(d.books).filter(b => b && ctx.mainLine && ctx.mainLine.has(b.line)).length, otherN = asList(d.books).length - mainN;
    if (!Array.isArray(d.books) || otherN < 1 || otherN > 2) E(where, "books 要 1～2 本（主線章節書另外算）");
    if (mainN > 1) E(where, "主線章節書壹天最多壹本");
    const PT = G.NUM.story.pts, ptsMode = !!(o.date && o.date >= PT.from); // 新制（決定 0146）：從 PT.from 起每天 6 個每日任務、有積分
    if (!Array.isArray(d.daily) || d.daily.length !== (ptsMode ? 6 : 3)) E(where, `daily 要剛好 ${ptsMode ? 6 : 3} 個`);
    if (d.scene !== undefined) { if (o.spare) E(where, "備用的一天不放幕"); else sceneOk(where + ".scene", d.scene, o.date, ctx); } // 先登記幕，書的 unlock scene 才找得到
    const books = asList(d.books), daily = asList(d.daily);
    books.forEach(b => { ids("書", b && b.id); if (b && b.id) ctx.books.add(b.id); });
    daily.forEach(t => { ids("任務", t && t.id); if (t && t.id) ctx.tasks.add(t.id); });
    let minutes = 0;
    daily.forEach((t, i) => { minutes += taskOk(`${where}.daily[${i}]`, t, Object.assign({ day: d }, ctx), "daily"); });
    if (!ptsMode && minutes > N.dailyMinutes) E(where, `3 個每日任務大約要 ${minutes} 分鐘，太多了（最多 ${N.dailyMinutes}）`);
    if (ptsMode) { // 新制：6 個任務的積分加起來 140～175（有得挑）；拿滿 dayCap 最慢的路徑 ≤ dailyMinutes；有籌碼的最多 2 個；同壹種不重複；同壹種壹週最多 2 次（書、特展不算）；展品不連兩天
      const ks = daily.filter(isObj).map(t => ({ k: t.kind, pts: +t.pts > 0 ? +t.pts : (G.STORY_TASKS[t.kind] || {}).pts || 0, min: (G.STORY_TASKS[t.kind] || {}).min || 0 }));
      const total = ks.reduce((a, x) => a + x.pts, 0);
      if (total < 140 || total > 175) E(where, `6 個任務的積分加起來 ${total}，要在 140～175（太少沒得挑，太多等於全做）`);
      let p = 0, mm = 0; ks.slice().sort((a, b) => b.min / b.pts - a.min / a.pts).forEach(x => { if (p < PT.dayCap) { p += x.pts; mm += x.min; } });
      if (mm > N.dailyMinutes) E(where, `拿滿 ${PT.dayCap} 分最慢的路徑大約要 ${mm} 分鐘，太多了（最多 ${N.dailyMinutes}）`);
      if (new Set(ks.map(x => x.k)).size !== ks.length) E(where, "壹天的 6 個任務種類不能重複");
      if (daily.filter(t => isObj(t) && (G.STORY_TASKS[t.kind] || {}).chip).length > PT.taskChipDay) E(where, `有籌碼的任務（賭場、銀行、餐車、參觀、送佩佩）壹天最多 ${PT.taskChipDay} 個`);
      ctx.kindWeek = ctx.kindWeek || {};
      ks.forEach(x => { if (x.k === "read" || x.k === "show") return; ctx.kindWeek[x.k] = (ctx.kindWeek[x.k] || 0) + 1; if (ctx.kindWeek[x.k] === 3) E(where, `「${x.k}」這週已經出過 2 次，壹種任務壹週最多 2 次`); });
      const ex = daily.filter(t => isObj(t) && t.kind === "view").map(t => t.exhibit);
      if (ctx.prevView && ex.some(e => ctx.prevView.includes(e))) E(where, "同壹件展品不能連兩天出現在「看畫」任務");
      ctx.prevView = ex;
    }
    // Yuga Bot 交代的任務：giver 只能是 yuga、says 必填、done 選填；壹天最多壹個；備用的壹天不能有。字 R 是荷官叫玩家的方式，其他英文字母照樣擋
    // 交代人（決定 0145）：id 要在帳本 taskGivers.list；R 只有 yuga 可以用；says／done 不能寫贏輸、賺賠、催玩、叫人掏錢
    const GIVERS = {}; ((ledger && ledger.taskGivers && ledger.taskGivers.list) || []).forEach(g => { if (g && g.id) GIVERS[g.id] = g; });
    if (!Object.keys(GIVERS).length) Object.keys(G.TASK_GIVERS || {}).forEach(id => { GIVERS[id] = { id }; }); // 沒帳本（測試）就用程式裡的名單
    const NOPE = ["贏", "輸", "賺", "賠", "掏錢", "趕快", "快點", "最後機會", "別錯過", "再來", "多玩", "加碼", "下注", "梭哈"];
    const yuga = (s, max, w, giver) => { text(w, typeof s === "string" && giver === "yuga" ? s.replace(/R/g, "阿") : s, max); if (typeof s === "string") { const hit = NOPE.find(x => s.includes(x)); if (hit) E(w, `交代不能寫「${hit}」（不寫贏輸賺賠、不催、不叫人掏錢，排程說明 一之四之四）`); } };
    daily.forEach((t, i) => {
      if (!isObj(t)) return;
      const w = `${where}.daily[${i}]`;
      if (t.giver === undefined) { if (t.says !== undefined || t.done !== undefined) E(w, "有 says／done 就要寫 giver"); return; }
      if (!GIVERS[t.giver]) E(w + ".giver", `giver「${t.giver}」不在帳本 taskGivers.list（有 ${Object.keys(GIVERS).join("、") || "沒有"}）`);
      else if (GIVERS[t.giver].from && o.date && o.date < GIVERS[t.giver].from) E(w + ".giver", `${t.giver} ${GIVERS[t.giver].from} 起才能交任務`);
      if (o.spare || !o.date) E(w + ".giver", "備用週、備用的壹天不能有交代人（不知道那天劇情走到哪）");
      yuga(t.says, LIMITS.yugaSays, w + ".says", t.giver);
      if (t.done !== undefined) yuga(t.done, LIMITS.yugaDone, w + ".done", t.giver);
    });
    { const by = {}; daily.forEach(t => { if (isObj(t) && t.giver !== undefined) by[t.giver] = (by[t.giver] || 0) + 1; }); Object.entries(by).forEach(([g, n]) => { if (n > 2) E(where, `同壹位交代人（${g}）壹天最多 2 個任務`); }); }
    // 每日任務至少壹條直接碰這週的故事（排程說明 一之七；11-10 以前寫的不追）
    if (o.date && o.date > "2026-11-10" && !daily.some(t => isObj(t) && (t.kind === "read" || t.kind === "spot" || t.giver !== undefined)))
      W(where + ".daily", "3 個每日任務都沒有直接碰這週的故事：至少壹條用 read（今天的書）、spot（這週的房間），或讓 Yuga Bot 交代（排程說明 一之七）");
    books.forEach((b, i) => bookOk(`${where}.books[${i}]`, b, Object.assign({ spare: !!o.spare }, ctx), n));
    if (!o.spare && !books.some(b => b && ctx.weekLine.has(b.line))) E(where, "每天至少一本書接這週的線（line 是這週 kind week 或 floor 的線）");
    if (d.casino !== undefined) casinoDayOk(where + ".casino", d.casino, ctx, o);
    if (d.cellar !== undefined) { // 地下今天多壹隻怪物（決定 0067，content/README.md「地下的今日怪物」；用 npm run level:new 產生）
      const c = d.cellar, w = where + ".cellar";
      if (o.spare || !o.date) E(w, "備用週、備用的壹天不能放今天的怪物（不知道那天劇情走到哪）");
      G.fightDailyCheck(c, [...ctx.lineIds]).forEach(m => E(w, m));
      if (isObj(c) && isObj(c.foe)) {
        ids("怪物", c.foe.id);
        const who = s => (typeof s === "string" ? s.split("{x}").join("某人") : s);
        text(w + ".foe.name", c.foe.name, LIMITS.foeName);
        text(w + ".foe.intro", c.foe.intro, LIMITS.foeText);
        if (c.foe.phase2 !== undefined) text(w + ".foe.phase2", c.foe.phase2, LIMITS.foeText);
        asList(c.foe.moves).concat(asList(c.foe.moves2)).forEach((m, i) => { if (isObj(m)) text(`${w}.foe 第 ${i + 1} 招`, who(m.text), LIMITS.foeText); });
        asList(c.card).forEach((s, i) => text(`${w}.card[${i}]`, s, LIMITS.foeCard));
      }
    }
    if (d.weeklyWords !== undefined) { // 每週任務的旁白（決定 0048）
      if (o.spare) E(where, "備用的壹天不能寫 weeklyWords（不知道那週有哪些任務）");
      else if (!Array.isArray(d.weeklyWords) || d.weeklyWords.length > 2) E(where + ".weeklyWords", "要是陣列，壹天最多 2 句");
      else d.weeklyWords.forEach((x, i) => {
        const w = `${where}.weeklyWords[${i}]`;
        if (!isObj(x) || !(ctx.weeklyIds || new Set()).has(x.task)) { E(w, "task 要是這週的每週任務 id"); return; }
        text(w + ".words", x.words, LIMITS.weeklyWords);
      });
    }
    if (d.real !== undefined) { // 今天的現實世界（只給 Discord 的 /pepe-今日活動，不進遊戲；content/schedule/README.md 一之六）
      if (o.spare) E(where + ".real", "備用的一天不能寫 real（那不是真的某一天）");
      else if (!Array.isArray(d.real) || d.real.length > LIMITS.realMax) E(where + ".real", `要是陣列，最多 ${LIMITS.realMax} 則`);
      else {
        d.real.forEach((s, i) => text(`${where}.real[${i}]`, s, LIMITS.real));
        if (new Set(d.real).size !== d.real.length) E(where + ".real", "有重複的");
        d.real.forEach((s, i) => { if (typeof s === "string" && /[@<>`*_~|\\]|:\/\//.test(s)) E(`${where}.real[${i}]`, "不要有連結、@、markdown 符號"); });
      }
    }
    if (d.usTalk !== undefined) { // 美股晨間行情的評語（11-27，翊文：「排程每天也會找新聞，可以配合這個做評語」）：Discord 發，跟今日館訊同時；20～140 字
      if (o.spare) E(where + ".usTalk", "備用的一天不能寫 usTalk（那不是真的某一天）");
      else if (typeof d.usTalk !== "string" || [...d.usTalk].length < 20) E(where + ".usTalk", "要是 20 字以上的字串（沒有就整個不要寫，會用預設的評語）");
      else text(where + ".usTalk", d.usTalk, 140);
    }
    if (d.market !== undefined) { // 世界股市新聞（財報頁；content/schedule/README.md 一之十）。可以不寫
      const W = G.WORLD_NEWS, mk = where + ".market";
      if (o.spare) E(mk, "備用的一天不能寫 market（那不是真的某一天）");
      else if (!Array.isArray(d.market) || d.market.length < W.min || d.market.length > W.max) E(mk, `要是陣列，${W.min}～${W.max} 則（沒有合適的就整個不要寫）`);
      else {
        const stocks = G.OUT_STOCKS, ids = stocks.map(x => x.id), names = stocks.map(x => x.name).concat(G.IN_STOCKS.map(x => x.name));
        const seen = new Set();
        d.market.forEach((x, i) => {
          const w = `${mk}[${i}]`;
          if (!isObj(x)) { E(w, "要是物件 { title, line, tone, ref }"); return; }
          Object.keys(x).filter(k => !["title", "line", "tone", "ref"].includes(k)).forEach(k => E(w, `不認得的欄位「${k}」`));
          text(w + ".title", x.title, W.title); text(w + ".line", x.line, W.line);
          if (!W.tones.includes(x.tone)) E(w + ".tone", `要是 ${W.tones.join("、")} 其中壹個`);
          if (x.ref !== undefined) {
            const r = Array.isArray(x.ref) ? x.ref : [x.ref];
            if (r.length > 3) E(w + ".ref", "最多 3 個");
            r.forEach(id => { if (!ids.includes(id)) E(w + ".ref", `「${id}」不是遊戲裡的館外股票 id（${ids.join("、")}）`); });
          }
          [x.title, x.line].forEach(t => {
            if (typeof t !== "string") return;
            const bare = names.reduce((a, n) => a.split(n).join(""), t);
            const hit = MARKET_BANNED.find(b => bare.includes(b));
            if (hit) E(w, `有不能寫的字「${hit}」（真實名字、預測、買賣建議；content/schedule/README.md 一之十）`);
            if (/[0-9０-９%％]/.test(t)) E(w, "不要寫數字和百分比（不能像真實的價格）");
            if (/[@<>`*_~|\\]|:\/\//.test(t)) E(w, "不要有連結、@、markdown 符號");
          });
          const key = x.title + "|" + x.line;
          if (seen.has(key)) E(w, "跟前面的重複"); seen.add(key);
        });
        marketV2Errors(d.market, d.date).forEach(m => E(mk, m));
      }
    }
    if (d.policy !== undefined) { // 拚經濟的政策卡（決定 0200；content/schedule/rules.md 一之十之三）。可以不寫，寫就剛好 3 張
      const pk = where + ".policy", n = G.NUM.casino.econCard.tiers.length;
      if (o.spare) E(pk, "備用的一天不能寫 policy（那不是真的某一天）");
      else if (!Array.isArray(d.policy) || d.policy.length !== n) E(pk, `要是陣列，剛好 ${n} 張（照順序是穩、中、險；寫不滿就整個不要寫，遊戲用常備卡）`);
      else {
        d.policy.forEach((x, i) => checkPolicyCard(x, G).forEach(m => E(`${pk}[${i}]`, m)));
        const t = d.policy.map(x => x && x.title), l = d.policy.map(x => x && x.line);
        if (new Set(t).size < n || new Set(l).size < n) E(pk, "同一天的卡不重複");
      }
    }
    rewardOk(where + ".dailyBonus", d.dailyBonus);
    if (!isObj(d.show)) E(where, "要有今日特展（show）");
    else {
      text(where + ".show.title", d.show.title, LIMITS.showTitle);
      text(where + ".show.intro", d.show.intro, LIMITS.showIntro);
      if (!Array.isArray(d.show.works) || d.show.works.length < 3 || d.show.works.length > 5) E(where + ".show", "works 要 3～5 幅");
      else d.show.works.forEach((w, i) => { ids("畫", w && w.id); workOk(`${where}.show.works[${i}]`, w); });
      // 每天至少畫一兩幅全新的（翊文 11-09：「新的畫廊的話好像只是原本的畫改一點點」）。2026-11-09 那天已經上線，不算
      if (o.date && o.date > "2026-11-09" && Array.isArray(d.show.works) && !d.show.works.some(w => w && w.svg != null)) W(where + ".show", "今天的特展沒有新畫：每天至少用 svg 畫 1–2 幅全新的");
    }
    budget(where, G.dayRewardTotal(d), N.dayBudget);
    if (o.date === undefined && !o.spare && d.date !== undefined) E(where, "備用週的天不寫 date（日期由遊戲照這週算）");
  };

  // ---------- 一週（正式週或備用週） ----------
  const allLines = {}; // 週包裡用到的劇情線：id → { name, kind, where }
  const weekOk = (name, pack, o) => {
    const where = o.fallback ? `備用/${name}` : name;
    const wk = pack.week || {};
    if (!o.fallback) {
      if (!G.isoMonday(name)) { E(where, "週的資料夾名字要像 2026-W47"); return; }
      if (wk.week !== name) E(where + "/week.json", `week 要寫 "${name}"`);
      if (wk.start !== G.isoMonday(name)) E(where + "/week.json", `start 要是這週的週一 ${G.isoMonday(name)}`);
    } else if (wk.week || wk.start) E(where + "/week.json", "備用週不寫 week、start（哪一週用到就是哪一週）");
    text(where + "/week.json.title", wk.title, LIMITS.weekTitle);
    lines(where + "/week.json.summary", wk.summary, 2, 5, LIMITS.summaryLine);
    if (wk.answer !== undefined) text(where + "/week.json.answer", wk.answer, 120); // 這週的結論（週日寫，疑點簿在這週過完後才顯示；只寫到這週的層次，不寫謎底）
    if (wk.question !== undefined) text(where + "/week.json.question", wk.question, 40); // 本週疑點：玩家在「本週」和疑點簿看得到（排程說明 一之七）
    if (wk.econArc !== undefined) { // 拚經濟的劇情接口：上週好／普通／爛各一行，拚經濟頁照結果顯示（賭場規劃 四之七）
      const at = where + "/week.json.econArc", a = wk.econArc;
      if (o.fallback) E(at, "備用週不寫 econArc（畫面只看正式週）");
      else if (!isObj(a) || Object.keys(a).sort().join() !== "down,flat,up") E(at, "要剛好有 up、flat、down 三個");
      else for (const k of ["up", "flat", "down"]) { text(at + "." + k, a[k], 60); if (/[{}]/.test(String(a[k]))) E(at + "." + k, "不能寫大括號（這裡不會換字）"); }
    }
    const lineIds = new Set(), weekLine = new Set(), mainLine = new Set();
    if (!Array.isArray(wk.lines) || !wk.lines.length) E(where + "/week.json", "lines 至少要有一條（這週的劇情線）");
    asList(wk.lines).forEach((l, i) => {
      const lw = `${where}/week.json.lines[${i}]`;
      if (!l || !/^[A-Za-z0-9_-]+$/.test(l.id || "")) { E(lw, "id 只能用英文、數字、-、_"); return; }
      if (!G.LINE_KINDS[l.kind]) E(lw, `kind 只能是 ${Object.keys(G.LINE_KINDS).join("、")}`);
      if (o.fallback && (l.kind === "main" || l.kind === "holiday" || l.kind === "season")) E(lw, "備用週不放主線、季節、節日的線（備用週可能在任何一週用到）");
      text(lw + ".name", l.name, LIMITS.lineName);
      lineIds.add(l.id); if (l.kind === "week" || l.kind === "floor") weekLine.add(l.id); if (l.kind === "main") mainLine.add(l.id);
      const prev = allLines[l.id];
      if (prev && !G.CROSS_WEEK_KINDS.includes(l.kind)) E(lw, `劇情線 id「${l.id}」在 ${prev.where} 用過了（只有主線、季節線可以跨週用同一個 id）`);
      if (prev && G.CROSS_WEEK_KINDS.includes(l.kind) && prev.name !== l.name) E(lw, `${G.LINE_KINDS[l.kind]}線「${l.id}」的名字跟 ${prev.where} 不一樣`);
      allLines[l.id] = { name: l.name, kind: l.kind, where, week: o.fallback ? null : name, fallback: o.fallback ? name : null };
    });
    if (!weekLine.size) E(where + "/week.json", "lines 裡要有一條 kind 是 week 的（這週的線）");
    cellarDay.weekCellar(G, wk, [1, 2, 3, 4, 5, 6, 7].map(n => pack.days[n] || {})).bad.forEach(m => E(where + "/week.json", m));
    const ctx = { wk, lineIds, weekLine, mainLine, books: new Set(), rooms: new Set(), tasks: new Set(), ids: new Set(), scenes: new Set() };
    if (wk.anomaly != null) {
      text(where + "/week.json.anomaly.title", wk.anomaly.title, LIMITS.anomalyTitle);
      lines(where + "/week.json.anomaly.text", wk.anomaly.text, 1, 3, LIMITS.anomalyText);
      if (wk.anomaly.room) { ctx.ids.add(wk.anomaly.room.id); roomOk(where + "/week.json.anomaly.room", wk.anomaly.room, ctx); ctx.rooms.add(wk.anomaly.room.id); }
    }
    // 每週任務會用到這週後面幾天才出現的書、房間：先收集全部
    const later = { books: new Set(ctx.books), rooms: new Set(ctx.rooms) };
    Object.values(pack.days).forEach(d => { asList(d && d.books).forEach(b => b && later.books.add(b.id)); asList(d && d.adds).forEach(r => r && later.rooms.add(r.id)); });
    if (!Array.isArray(wk.weekly) || wk.weekly.length !== 5) E(where + "/week.json", "weekly 要剛好 5 個");
    ctx.weeklyIds = new Set(asList(wk.weekly).map(t => t && t.id).filter(Boolean));
    asList(wk.weekly).forEach((t, i) => { if (t && t.words !== undefined) text(`${where}/week.json.weekly[${i}].words`, t.words, LIMITS.weeklyWords); });
    asList(wk.weekly).forEach((t, i) => { if (t && t.id) { if (ctx.ids.has(t.id)) E(where, `id「${t.id}」重複`); ctx.ids.add(t.id); ctx.tasks.add(t.id); } taskOk(`${where}/week.json.weekly[${i}]`, t, Object.assign({}, ctx, later, { day: {} }), "weekly"); });
    rewardOk(where + "/week.json.weeklyBonus", wk.weeklyBonus);
    budget(where + "/week.json", G.weekTaskTotal(wk), N.weekTaskBudget);
    // 這週兌換所上架的限定頭飾（決定 0032）：只能挑已經畫好的（config.js 的 LIMITED_ITEMS 裡 shop: true 的）。可以不寫（照週號輪流）
    if (wk.shop !== undefined) {
      const sw = where + "/week.json.shop", all = G.shopLimitedIds();
      if (!Array.isArray(wk.shop) || !wk.shop.length) E(sw, "要寫成 id 的陣列，例如 [\"hat-rain\"]（不指定就不要寫這一欄）");
      else {
        if (wk.shop.length > G.NUM.shop.limitedMax) E(sw, `最多指定 ${G.NUM.shop.limitedMax} 件`);
        if (new Set(wk.shop).size !== wk.shop.length) E(sw, "有重複的 id");
        wk.shop.forEach(id => { if (!all.includes(id)) E(sw, `「${id}」不是兌換所賣的限定頭飾（只能從 ${all.join("、")} 挑；新的要畫，寫提案）`); });
      }
    }
    // 限時活動（決定 0041）：日期在這週內、時間對、kind 認得、id 不重複、同一天不重疊、文字照畫面上的字檢查。可以不寫
    if (wk.events !== undefined) {
      const ew = where + "/week.json.events", NE = G.NUM.events;
      if (o.fallback) E(ew, "備用週不寫 events（沒有日期，可能在任何一週用到）");
      else if (!Array.isArray(wk.events)) E(ew, "要寫成陣列");
      else {
        if (wk.events.length > NE.perWeek) E(ew, `一週最多 ${NE.perWeek} 場（NUM.events.perWeek），這週寫了 ${wk.events.length} 場`);
        const seen = new Set();
        wk.events.forEach((ev, i) => {
          const w = `${ew}[${i}]`;
          G.eventProblems(ev, G.isoMonday(name)).forEach(p => E(w, p));
          if (!ev || typeof ev !== "object") return;
          if (!eventSlotOk(ev.date, ev.from)) W(w, `${ev.from} 開始的話 Discord 不會發開跑公告：平日要 20:00，週末 14:00 或 20:00（工作流程只在這些時間檢查）`);
          if (seen.has(ev.id)) E(w, `id「${ev.id}」重複`);
          seen.add(ev.id);
          text(w + ".title", ev.title, 0);
          text(w + ".words", ev.words, 0);
          wk.events.slice(0, i).forEach(b => {
            if (b && b.date === ev.date && G.eventMinutes(b.from) < G.eventMinutes(ev.to) && G.eventMinutes(ev.from) < G.eventMinutes(b.to)) E(w, `跟 ${b.id} 的時間重疊了`);
          });
        });
      }
    }
    // 館內股的 NPC 劇情日（規劃 2.8k、docs/規劃/NPC/館內NPC規劃.md）：每週最多一家店一天，那天 NPC 多去（數字在 NUM.casino.stockIn，內容不能自己寫大小）。可以不寫
    if (wk.npc !== undefined) {
      const nw = where + "/week.json.npc";
      if (o.fallback) E(nw, "備用週不寫 npc（沒有日期）");
      else if (!isObj(wk.npc) || Array.isArray(wk.npc)) E(nw, "要寫成 { store, date, name }");
      else {
        Object.keys(wk.npc).forEach(k => { if (!["store", "date", "name"].includes(k)) E(nw, `不認得「${k}」：只能寫 store、date、name；加成的大小是 NUM.casino.stockIn.npcBoostMin～npcBoostMax，內容不能自己寫`); });
        if (!G.IN_STORES.includes(wk.npc.store)) E(nw, `store 要是 ${G.IN_STORES.join("、")} 其中一個（food 餐車、bj 牌桌、job 委託櫃台、cellar 地下收藏庫、craft 手作坊）`);
        const mon = G.isoMonday(name);
        if (typeof wk.npc.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(wk.npc.date) || wk.npc.date < mon || wk.npc.date > G.addDays(mon, 6)) E(nw, "date 要是這週內的日期（YYYY-MM-DD）");
        text(nw + ".name", wk.npc.name, 24);
        if (G.NUM.casino.stockIn.npcBoostMax > 0.33) E(nw, "NUM.casino.stockIn.npcBoostMax 不能超過 0.33（再大，預先進場就賺得到，規劃 2.8k）");
      }
    }
    // 劇情經濟事件（翊文 11-14，shared/world/econ_events.js）：econ [{ kind, date, level, name }]。排程只選種類、日期、等級，數字全在 NUM.casino.econEvent；動錢的每週最多 perWeek 個、同種壹週壹個
    if (wk.econ !== undefined) {
      const ew = where + "/week.json.econ", mon = o.fallback ? null : G.isoMonday(name), EV = G.NUM.casino.econEvent;
      if (o.fallback) E(ew, "備用週不寫 econ（沒有日期）");
      else if (!Array.isArray(wk.econ) || wk.econ.length > 4) E(ew, "要寫成最多 4 個的陣列 [{ kind, date, level, name }]");
      else {
        const kinds = new Set();
        wk.econ.forEach((e, i) => {
          const w2 = `${ew}[${i}]`;
          if (!isObj(e)) return E(w2, "要寫成 { kind, date, level, name }");
          Object.keys(e).forEach(k => { if (!["kind", "date", "level", "name"].includes(k)) E(w2, `不認得「${k}」：只能寫 kind、date、level、name；數字（比例、天數）在 NUM.casino.econEvent，內容不能自己寫`); });
          if (!G.ECON_KINDS.includes(e.kind)) E(w2, `kind 要是 ${G.ECON_KINDS.join("、")} 其中壹個`);
          if (typeof e.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || e.date < mon || e.date > G.addDays(mon, 6)) E(w2, "date 要是這週內的日期");
          const lvMax = e.kind === "artFreeze" ? EV.freezeMax : e.kind === "bondWindow" ? EV.windowMax : e.kind === "audit" ? 1 : 3;
          if (!Number.isInteger(e.level) || e.level < 1 || e.level > lvMax) E(w2, `${e.kind} 的 level 要是 1～${lvMax} 的整數`);
          text(w2 + ".name", e.name, 24);
          if (kinds.has(e.kind)) E(w2, "同種的事件壹週只能壹個"); kinds.add(e.kind);
        });
        if (wk.econ.filter(e => isObj(e) && G.ECON_MONEY.includes(e.kind)).length > EV.perWeek) E(ew, `會動錢或價格的事件壹週最多 ${EV.perWeek} 個`);
      }
    }
    // 預告的活動（規劃 2.8k，翊文 11-14）：每週最多 2 個，{ store, date, name }；日報提前幾天預告，當天 NUM.casino.stockIn.festP 的機率辦成（結果和人數大小不是內容決定的）。可以不寫
    if (wk.fest !== undefined) {
      const fw = where + "/week.json.fest", mon = o.fallback ? null : G.isoMonday(name);
      if (o.fallback) E(fw, "備用週不寫 fest（沒有日期）");
      else if (!Array.isArray(wk.fest) || wk.fest.length > 2) E(fw, "要寫成最多 2 個的陣列 [{ store, date, name }]");
      else {
        const seen = new Set();
        wk.fest.forEach((f, i) => {
          const w2 = `${fw}[${i}]`;
          if (!isObj(f)) return E(w2, "要寫成 { store, date, name }");
          Object.keys(f).forEach(k => { if (!["store", "date", "name"].includes(k)) E(w2, `不認得「${k}」：只能寫 store、date、name；機率和人數是 NUM.casino.stockIn 的 festP、festMin～festMax，內容不能自己寫`); });
          if (!G.IN_STORES.includes(f.store)) E(w2, `store 要是 ${G.IN_STORES.join("、")} 其中一個`);
          if (typeof f.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(f.date) || f.date < mon || f.date > G.addDays(mon, 6)) E(w2, "date 要是這週內的日期");
          text(w2 + ".name", f.name, 24);
          const key = f.store + "|" + f.date; if (seen.has(key)) E(w2, "同一家店同一天不能有兩個活動"); seen.add(key);
          if (wk.npc && wk.npc.store === f.store && wk.npc.date === f.date) E(w2, "跟劇情日（npc）同一家店同一天，兩個加成會疊在一起");
        });
        if (G.NUM.casino.stockIn.festP * (G.NUM.casino.stockIn.festMin + G.NUM.casino.stockIn.festMax) / 2 * G.NUM.casino.stockIn.k * 100 >= 2 * G.NUM.casino.stock.feePct + G.NUM.casino.stock.holdPct) E(fw, "festP × b 太大：預先進場的期望報酬超過來回成本（規劃 2.8k）");
      }
    }
    // 世界事件（決定 0092，劇情決定的欄位）：sanEvents［某位 NPC 那天的理智 ±］、unrest［某集團那天的集體不安 ±］、moodEvent［那天展廳氣氛 ±］。都可以不寫；只放數字和 id，劇情的理由寫在帳本，這裡不寫
    for (const [key, who, max, cap] of [["sanEvents", "npc", G.NUM.casino.worldDoc.events.sanMax, 6], ["unrest", "unit", G.NUM.casino.worldDoc.events.unrestMax, 4], ["moodEvent", null, G.NUM.casino.worldDoc.events.moodMax, 3]]) {
      if (wk[key] === undefined) continue;
      const fw = where + "/week.json." + key, mon = o.fallback ? null : G.isoMonday(name);
      if (o.fallback) { E(fw, "備用週不寫 " + key + "（沒有日期）"); continue; }
      if (!Array.isArray(wk[key]) || wk[key].length > cap) { E(fw, "要寫成最多 " + cap + " 個的陣列"); continue; }
      const seen = new Set(), ids = who === "npc" ? new Set(G.NPC_ROSTER.map(x => x.id)) : new Set(G.WORLD_UNITS.filter(u => u.parent == null && u.kind !== "story").map(u => u.id));
      wk[key].forEach((e, i) => {
        const w2 = `${fw}[${i}]`;
        if (!isObj(e)) return E(w2, "要寫成物件");
        Object.keys(e).forEach(k => { if (!["date", "n", ...(who ? [who] : [])].includes(k)) E(w2, `不認得「${k}」：只能寫 date、${who ? who + "、" : ""}n（理由寫在帳本，不寫在這裡）`); });
        if (typeof e.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(e.date) || e.date < mon || e.date > G.addDays(mon, 6)) E(w2, "date 要是這週內的日期");
        if (!Number.isInteger(e.n) || e.n === 0 || Math.abs(e.n) > max) E(w2, `n 要是 −${max}～${max} 的整數（不是 0）`);
        if (who && !ids.has(e[who])) E(w2, `${who} 要是${who === "npc" ? "旅客或委託人的 id（劇情角色 t- 不放）" : "頂層集團的 id（文化部不放）"}：${e[who]}`);
        const k2 = (who ? e[who] : "") + "|" + e.date; if (seen.has(k2)) E(w2, "同一個對象同一天只能有一筆"); seen.add(k2);
      });
    }
    // 賭場的每週收藏（決定 0042）：3～5 件、條件認得、字數、畫面用「壹」、禁用字、集滿的獎勵。可以不寫（舊的週照常）；每天的 casino 在 dayOk
    ctx.casIds = new Set();
    ctx.hasCasino = wk.casino !== undefined;
    if (wk.casino !== undefined) casinoWeekOk(where + "/week.json.casino", wk.casino, ctx.casIds, lineIds, !!o.fallback);
    // 一週裡獎勵寫技能成長的房間不能太多（決定 0032）
    const skillRooms = [wk.anomaly && wk.anomaly.room].concat(...Object.values(pack.days).map(d => asList(d && d.adds))).filter(r => r && isObj(r.reward) && r.reward.skill).length;
    if (skillRooms > G.NUM.shop.weekSkillRooms) E(where, `這週有 ${skillRooms} 間房間給技能成長，最多 ${G.NUM.shop.weekSkillRooms} 間（NUM.shop.weekSkillRooms）`);
    const need = wk.ending && wk.ending.need && wk.ending.need.read;
    if (!isInt(need, 1, 14)) E(where + "/week.json", "ending.need.read 要寫讀幾本才打開結局（1～14）");
    const dayFiles = Object.keys(pack.days).map(Number).sort((a, b) => a - b);
    dayFiles.forEach(n => dayOk(`${where}/d${n}.json`, pack.days[n], n, ctx, o.fallback ? {} : { date: G.addDays(wk.start || G.isoMonday(name), n - 1), start: G.isoMonday(name) }));
    if (o.fallback && dayFiles.length !== 7) E(where, "備用週要 7 天都寫好（d1–d7）");
    for (let n = 1; n < (dayFiles[dayFiles.length - 1] || 0); n++) if (!pack.days[n] && !o.fallback) W(where, `少了 d${n}.json：那天遊戲用了備用的一天`);
    if (pack.days[7]) {
      const end = asList(pack.days[7].books).some(b => b && b.ending);
      if (!end && !wk.continues) E(`${where}/d7.json`, "週日要有一本 ending: true 的書收尾（或在 week.json 寫 continues 延到下週）");
    }
    if (dayFiles.length === 7 && isInt(need, 1, 14)) {
      const seasonIds = new Set(asList(wk.lines).filter(l => l && l.kind === "season").map(l => l.id)); // 季節線的書不算：沒讀也不會卡住這週的結局
      const all = [].concat(...dayFiles.map(n => asList(pack.days[n].books))).filter(b => b && !b.ending && !seasonIds.has(b.line));
      const roomFloor = id => { const r = [wk.anomaly && wk.anomaly.room].concat(...dayFiles.map(n => asList(pack.days[n].adds))).find(x => x && x.id === id); return r ? r.floor : 9; };
      const easy = all.filter(b => { const u = b.unlock || {}; return !u.type || u.type === "now" || u.type === "task" || (u.type === "find" && roomFloor(u.room) === 1); }).length;
      if (need > easy) E(where, `結局要讀 ${need} 本，可是不用走到 B2 以下就讀得到的只有 ${easy} 本（新玩家打不開結局）`);
    }
    return { where, wk, dayFiles };
  };

  Object.keys(files).forEach(rel => { const p = rel.split("/"); if (!(p.length === 2 && /^\d{4}-W\d{2}$/.test(p[0])) && !(p.length === 3 && p[0] === "備用")) E(`content/weeks/${rel}`, "放錯地方了（正式週 2026-W47/、備用週 備用/名字/、備用的一天 備用/一天/）"); });
  const lib = G.storyLibrary(files, vote);
  lib.skipped.forEach(s => E(`content/weeks/${s}`, "看不懂這個檔（週要有 week.json，一天叫 d1.json～d7.json）"));
  const done = [];
  Object.keys(lib.fallback).sort().forEach(n => { if (n === "一天") return; done.push(weekOk(n, lib.fallback[n], { fallback: true })); });
  Object.keys(lib.weeks).sort().forEach(n => done.push(weekOk(n, lib.weeks[n], {})));
  if (!Object.keys(lib.fallback).length) E("content/weeks/備用", "至少要有壹個備用週（排程失敗時用）");
  Object.keys(lib.spare).sort().forEach(n => {
    const d = lib.spare[n], where = `備用/一天/${n}.json`;
    const lineIds = new Set(asList(d.lines).map(l => l && l.id));
    asList(d.lines).forEach((l, i) => {
      if (!l || l.kind !== "side") E(`${where}.lines[${i}]`, "備用的一天只放 kind side 的線（不影響主線）");
      else { text(`${where}.lines[${i}].name`, l.name, LIMITS.lineName); const prev = allLines[l.id]; if (prev && prev.name !== l.name) E(where, `劇情線「${l.id}」的名字跟 ${prev.where} 不一樣`); allLines[l.id] = { name: l.name, kind: l.kind, where, spare: true }; }
    });
    if (!lineIds.size) E(where, "lines 要有一條 kind side 的線");
    dayOk(where, d, 0, { lineIds, weekLine: lineIds, books: new Set(), rooms: new Set(), tasks: new Set(), ids: new Set() }, { spare: true });
    if (asList(d.books).some(b => b && b.unlock && b.unlock.type && b.unlock.type !== "now")) E(where, "備用的一天的書都是當天就能讀（unlock now）");
  });
  if (Object.keys(lib.spare).length < 2) E("content/weeks/備用/一天", "至少要有 2 個備用的一天");

  rarityErrors(files).forEach(x => E(x.where, x.msg));

  // ---------- 線索和看懂（shared/story/clues.js；格式 content/README.md「線索和看懂」） ----------
  // clue 只能放在書、房間（adds）、今日特展的畫（show.works）；放在別的地方遊戲不會算，所以擋。need 的線索要在同一天或更早已經存在
  {
    const where = (label, n) => `${label}/d${n}.json`, sources = {}, defIds = {};
    const order = [];
    Object.keys(lib.weeks).sort().forEach(label => { for (let n = 1; n <= 7; n++) if (lib.weeks[label].days[n]) order.push([label, n]); });
    const at = (label, n) => order.findIndex(x => x[0] === label && x[1] === n);
    order.forEach(([label, n]) => {
      const d = lib.weeks[label].days[n], w = where(label, n);
      const add = (id, spot) => {
        if (typeof id !== "string" || !G.CLUE_ID_RE.test(id)) { E(spot, `clue「${id}」寫法不對（c- 開頭，小寫英文、數字、-，例如 c-small-hand-note）`); return; }
        if (sources[id]) E(spot, `clue「${id}」已經用在 ${sources[id].spot}（一條線索只放一個地方；同一個謎要分幾個地方，就用幾個不同的 id）`);
        else sources[id] = { spot, at: at(label, n) };
      };
      asList(d.books).forEach((b, i) => { if (isObj(b) && b.clue !== undefined) add(b.clue, `${w}.books[${i}]`); });
      asList(d.adds).forEach((r, i) => { if (isObj(r) && r.clue !== undefined) add(r.clue, `${w}.adds[${i}]`); });
      asList(d.show && d.show.works).forEach((x, i) => { if (isObj(x) && x.clue !== undefined) add(x.clue, `${w}.show.works[${i}]`); });
      asList(d.daily).forEach((t, i) => { if (isObj(t) && t.clue !== undefined) E(`${w}.daily[${i}]`, "每日任務的 clue 遊戲還不會算（只有書、房間、今日特展的畫），先不要寫"); });
      if (isObj(d.casino) && (d.casino.clue !== undefined || (isObj(d.casino.item) && d.casino.item.clue !== undefined))) E(`${w}.casino`, "賭場的 clue 遊戲還不會算（只有書、房間、今日特展的畫），先不要寫");
    });
    order.forEach(([label, n]) => {
      const d = lib.weeks[label].days[n], w = where(label, n);
      if (d.understand === undefined) return;
      if (!Array.isArray(d.understand) || d.understand.length > LIMITS.understandPerDay) { E(w + ".understand", `要是陣列，壹天最多 ${LIMITS.understandPerDay} 件`); return; }
      d.understand.forEach((u, i) => {
        const uw = `${w}.understand[${i}]`;
        if (!isObj(u)) { E(uw, "要是物件"); return; }
        if (typeof u.id !== "string" || !G.UNDERSTAND_ID_RE.test(u.id)) E(uw, `id「${u.id}」寫法不對（u- 開頭，小寫英文、數字、-）`);
        else if (defIds[u.id]) E(uw, `id「${u.id}」已經用在 ${defIds[u.id]}`);
        else defIds[u.id] = uw;
        if (G.UNDERSTAND_TEXT.some(x => x.id === u.id)) E(uw, `id「${u.id}」跟《看懂的事》固定的條目撞名`);
        text(uw + ".text", u.text, LIMITS.understandText);
        if (typeof u.text === "string" && u.text.startsWith("你看懂了")) E(uw + ".text", "不用寫「你看懂了：」，畫面會自己加");
        text(uw + ".from", u.from, LIMITS.understandFrom);
        if (!G.UNDERSTAND_LAYERS.includes(u.layer)) E(uw + ".layer", `layer 要寫，而且是 ${G.UNDERSTAND_LAYERS.join("、")} 之壹（11-22：《看懂的事》分類）`);
        ["who", "where"].forEach(k => { if (u[k] !== undefined && (typeof u[k] !== "string" || !u[k].trim() || u[k].length > 20)) E(uw + "." + k, `${k} 要是 1～20 字（可以不寫）`); });
        { const sp = understandSanProblem(u, G); if (sp) E(uw + ".san", sp); }
        if (u.keep !== undefined) { const k = u.keep; if (!isObj(k)) E(uw + ".keep", "要是 { name, text, on }"); else { text(uw + ".keep.name", k.name, 12); text(uw + ".keep.text", k.text, 60); if (k.on !== undefined && !G.KEEP_ON.includes(k.on)) E(uw + ".keep.on", `on 要是 ${G.KEEP_ON.join("、")}（不寫＝fail）`); if ((k.on || "fail") === "fail" && !u.san) E(uw + ".keep", "on 是 fail（擲理智失敗才拿）就要寫 san"); } } // 劇情遺物（11-28）
        if (u.choice !== undefined) { const c = u.choice; if (!isObj(c) || !isObj(c.yes) || !isObj(c.no)) E(uw + ".choice", "要是 { ask, yes: { label, after }, no: { label, after } }"); else { text(uw + ".choice.ask", c.ask, 40); for (const s of ["yes", "no"]) { text(`${uw}.choice.${s}.label`, c[s].label, 6); text(`${uw}.choice.${s}.after`, c[s].after, 60); } } } // 收尾的選擇（12-11）
        text(uw + ".hint", u.hint, LIMITS.understandHint); // 必填：拿到壹部分線索時給的提示（不破梗）
        if (!Array.isArray(u.need) || !u.need.length || u.need.length > LIMITS.understandNeedMax) { E(uw + ".need", `要是線索 id 的陣列，1～${LIMITS.understandNeedMax} 條`); return; }
        if (new Set(u.need).size !== u.need.length) E(uw + ".need", "有重複的線索");
        u.need.forEach(c => {
          const s = sources[c];
          if (!s) E(uw + ".need", `線索「${c}」找不到（要先在書、房間或今日特展的畫寫 clue）`);
          else if (s.at > at(label, n)) E(uw + ".need", `線索「${c}」要到 ${s.spot} 才出現，還沒到（need 只能放同壹天或更早的線索）`);
        });
      });
    });
    Object.keys(lib.fallback).forEach(name => Object.entries(lib.fallback[name].days).forEach(([n, d]) => {
      if (JSON.stringify(d).includes("\"clue\"") || (isObj(d) && d.understand !== undefined)) E(`備用/${name}/d${n}.json`, "備用週不能寫 clue、understand（沒有日期，可能在任何一週用到）");
    }));
    Object.entries(lib.spare).forEach(([name, d]) => { if (JSON.stringify(d).includes("\"clue\"") || (isObj(d) && d.understand !== undefined)) E(`備用/一天/${name}.json`, "備用的一天不能寫 clue、understand"); });
  }

  // ---------- 劇情帳本 ----------
  const nowWeek = G.isoWeek(today);
  if (!ledger || ledger.__bad) E("content/story/帳本.json", ledger ? `JSON 讀不出來（${ledger.__bad}）` : "找不到");
  else {
    const L = ledger, lw = "content/story/帳本.json";
    if (!isObj(L.main) || !Array.isArray(L.main.seasons)) E(lw, "main.seasons 要是陣列（主線的大綱，一季一筆）");
    if (!isObj(L.main) || typeof L.main.theme !== "string" || !L.main.theme.trim()) E(lw, "main.theme 要寫主線的主旨（所有劇情線共同的主軸，決定 0037）");
    if (!Array.isArray(L.lines)) E(lw, "lines 要是陣列（每一條劇情線）");
    if (!Array.isArray(L.foreshadow)) E(lw, "foreshadow 要是陣列（伏筆清單）");
    ["characters", "places", "items", "news"].forEach(k => { if (!Array.isArray(L[k])) E(lw, `${k} 要是陣列`); });
    if (!isObj(L.weeks)) E(lw, "weeks 要是物件（每週用了什麼、主線推到哪）");
    const byId = {};
    asList(L.lines).forEach((l, i) => {
      if (!l || !l.id) { E(`${lw}.lines[${i}]`, "要有 id"); return; }
      if (byId[l.id]) E(`${lw}.lines[${i}]`, `id「${l.id}」重複`);
      byId[l.id] = l;
      if (!G.LINE_KINDS[l.kind]) E(`${lw}.lines[${i}]`, `kind「${l.kind}」不對`);
    });
    Object.entries(allLines).forEach(([id, x]) => {
      const l = byId[id];
      if (!l) { E(x.where, `劇情線「${id}」不在帳本裡（content/story/帳本.json 的 lines）`); return; }
      if (l.name !== x.name) E(x.where, `劇情線「${id}」的名字跟帳本不一樣（帳本寫「${l.name}」）`);
      if (l.kind !== x.kind) E(x.where, `劇情線「${id}」的種類跟帳本不一樣（帳本寫 ${l.kind}）`);
      if (x.week && !G.CROSS_WEEK_KINDS.includes(l.kind) && l.start !== x.week) E(x.where, `劇情線「${id}」帳本的 start 要寫 ${x.week}`);
    });
    done.filter(d => !d.where.startsWith("備用")).forEach(d => {
      const rec = isObj(L.weeks) ? L.weeks[d.where] : null;
      if (!rec || typeof rec.main !== "string" || !rec.main.trim()) E(d.where, "帳本的 weeks 裡要寫這週主線推到哪（main）：每週至少把主線往前推一步（第十二節）");
      if (!rec || !asList(rec.ties).length) W(d.where, "帳本的 weeks 裡沒有 ties：這週的線、每天的書碰到主軸的哪一點（決定 0037）");
      const old = d.where >= "2026-W47" && d.where < "2026-W52"; // W52 起 world、sideRefs 不用每天填（決定 0203：carry 取代）
      if (old && (!rec || !asList(rec.world).length)) W(d.where, "帳本的 weeks 裡沒有 world：這週世界觀多露出了什麼（決定 0048）");
      if (d.where >= "2026-W47" && isObj(L.main) && L.main.subthemes != null && (!rec || !isObj(rec.subthemes))) W(d.where, "帳本的 weeks 裡沒有 subthemes：這週主打哪條子主旨、陪襯哪條（排程說明 一之四之二）");
      if (old && (!rec || !asList(rec.sideRefs).length)) W(d.where, "帳本的 weeks 裡沒有 sideRefs：哪些支線提到了主線新露出來的東西（決定 0048）");
      if (d.wk && d.wk.casino !== undefined && (!rec || !asList(rec.casino).length)) W(d.where, "帳本的 weeks 裡沒有 casino：這週賭場的收藏接劇情的哪一條線、碰到主軸的哪一點（決定 0042）");
      // 故事要串成壹條線（排程說明 一之七）：本週疑點、能追的梗、每天留的鉤子
      if (d.where >= "2026-W46") {
        if (!rec || typeof rec.question !== "string" || !rec.question.trim()) W(d.where, "帳本的 weeks 裡沒有 question：這週在追的那壹個具體問句（排程說明 一之七）");
        if (!rec || !asList(rec.motifs).length) W(d.where, "帳本的 weeks 裡沒有 motifs：這週反覆出現、能追的梗（排程說明 一之七）");
        if (!rec || !asList(rec.hooks).length) W(d.where, "帳本的 weeks 裡沒有 hooks：每天的書結尾留了什麼、哪天接（排程說明 一之七）");
      }
    });
    asList(L.foreshadow).forEach((f, i) => {
      if (!f || !f.id || !f.what || !f.planted || typeof f.closed !== "boolean") { E(`${lw}.foreshadow[${i}]`, "要有 id、what、planted、due、closed"); return; }
      if (!f.closed && /^\d{4}-W\d{2}$/.test(f.due || "") && f.due < nowWeek) W(`${lw}.foreshadow「${f.id}」`, `預計 ${f.due} 收，到期了還沒收（${f.what}）`);
    });
    // 謎底和線索圖（mysteries）：closeBy 過了還沒收要警告（答案不進這個檢查，也不印出來）
    asList(L.mysteries && L.mysteries.list).forEach((m, i) => {
      if (!isObj(m) || !m.id) { E(`${lw}.mysteries.list[${i}]`, "要有 id"); return; }
      if (m.status !== "closed" && /^\d{4}-W\d{2}$/.test(m.closeBy || "") && m.closeBy < nowWeek) W(`${lw}.mysteries「${m.id}」`, `預計 ${m.closeBy} 收，到期了還沒收（status 還是 ${m.status}）`);
    });
    // 揭露節奏（決定 0078）：沒有 revealBeats 的舊帳本照常。格式錯、揭露太像謎底、露臉、地方太少都擋
    if (L.revealBeats != null) checkRevealBeats(L, G, E, W, `${lw}.revealBeats`, nowWeek, due, W);
    // 延伸世界（翊文 11-22）：六週表、人物線、旁證審查；沒有 extend 的舊帳本照常
    checkExtend(L, E, W, lw);
    scriptLengthIssues(L).forEach(msg => E(lw, msg)); // 劇本的必寫句放得進今天的檔、每天有前情（11-29）
    // 子主旨和世界的層（docs/規劃/劇情/世界觀主旨.md）：沒有 main.subthemes 的舊帳本照常
    checkSubthemes(L, E, W, lw);
    // 兩週壹段、地圖計畫、館外地圖資料（翊文 11-16）
    checkUnits(L, E, W, lw, ctx);
    { const wks = Object.keys(files).map(k => /^(\d{4}-W\d{2})\//.exec(k)).filter(Boolean).map(m => m[1]).sort(), lastWk = wks[wks.length - 1]; const days = Object.keys(files).map(k => /^(\d{4}-W\d{2})\/d([1-7])\.json$/.exec(k)).filter(Boolean).map(m => G.addDays(G.isoMonday(m[1]), +m[2] - 1)).sort(); // 寫到哪一天了
      checkMapFile(map, L, E, W, lastWk ? G.addDays(G.isoMonday(lastWk), 6) : null, Object.assign({ lastDay: days[days.length - 1] || null }, ctx)); }
    // 季節線（決定 0037）：沒有 seasonal 的舊帳本照常
    if (L.seasonal != null) {
      const sl = isObj(L.seasonal) ? L.seasonal.lines : null;
      if (!Array.isArray(sl)) E(lw, "seasonal.lines 要是陣列（一季一條線）");
      asList(sl).forEach((s, i) => {
        const sw = `${lw}.seasonal.lines[${i}]`;
        if (!s || !s.id || !s.name) { E(sw, "要有 id、name"); return; }
        if (!G.YEAR_SEASONS.some(y => y[0] === s.season)) E(sw, "season 只能是 冬、春、夏、秋");
        if (!Array.isArray(s.chapters)) { E(sw, "chapters 要是陣列（每章 week、title、tell、ties）"); return; }
        const inLines = byId[s.id];
        if (inLines && (inLines.name !== s.name || inLines.kind !== "season")) E(sw, `線「${s.id}」要跟帳本的 lines 一樣（名字、kind season）`);
        s.chapters.forEach((c, j) => {
          const cw = `${sw}.chapters[${j}]`, mon = c && G.isoMonday(c.week);
          if (!mon || !c.title || !Array.isArray(c.tell) || !c.tell.length) { E(cw, "要有 week（例如 2026-W46）、title、tell"); return; }
          const sun = G.addDays(mon, 6);
          if (G.yearSeason(mon) !== s.season && G.yearSeason(sun) !== s.season) W(cw, `${c.week} 不在${s.season}天（${G.yearSeason(mon)}）：換季那週要開新的線`);
          if (!asList(c.ties).length) W(cw, `第 ${j + 1} 章「${c.title}」沒有 ties：季節線是副劇情，每章要寫碰到主線的哪一點（決定 0037）`);
          const pack = lib.weeks[c.week];
          const has = !!pack && Object.values(pack.days).some(d => asList(d && d.books).some(b => b && b.line === s.id));
          if (!has && (today >= sun || (pack && pack.days[7]))) W(cw, `${c.week} 有季節線的章「${c.title}」，到週日還沒放書（這週某一天放一本掛在 ${s.id} 上的書）`);
          if (has && !c.written) W(cw, `${c.week} 已經放了季節線的書，帳本的 written 還沒標`);
        });
      });
    }
    const seen = {};
    Object.entries(L.weeks || {}).forEach(([w, r]) => asList(r && r.news).forEach(n => { if (seen[n]) W(lw, `新聞元素「${n}」在 ${seen[n]}、${w} 都用了（避免一直重複）`); seen[n] = w; }));
  }

  // ---------- 排程設定 ----------
  if (!settings || settings.__bad) E("content/schedule/settings.json", settings ? `JSON 讀不出來（${settings.__bad}）` : "找不到");
  else {
    if (typeof settings.pause !== "boolean") E("content/schedule/settings.json", "pause 要是 true 或 false");
    if (!Array.isArray(settings.pauseWeeks) || settings.pauseWeeks.some(w => !G.isoMonday(w))) E("content/schedule/settings.json", "pauseWeeks 要是週的名字的陣列（例如 [\"2026-W47\"]）");
  }
  return { errors, warnings, lib };
}

// 帳本的 revealBeats（docs/規劃/舊的/劇情揭露節奏.md）：每兩週壹次小揭露。只檢查格式和不破梗，不看遊戲裡有沒有放（那是排程的事）
const BEAT_WHERE = ["書", "房間", "今日特展", "每週任務旁白", "公佈欄", "賭場收藏", "賭場台詞", "NPC 日報", "季節線", "拍賣預展", "限時活動"];
const BEAT_CLUE_WHERE = ["書", "房間", "今日特展"]; // 遊戲只記這三種的 clue
const BEAT_FACE = ["長相", "臉", "眼睛", "模樣", "樣子", "走進來", "現身", "露面"]; // 劇情角色不露臉
const BEAT_FIRST = "2026-W47"; // 第壹個揭露週；之後每隔壹週
// 每日檔 understand 的理智檢定（11-22）：san 寫「0/失敗的擲法」（成功不扣），失敗最多 NUM.story.understandSanMax；有 san 就要有括號的成功、失敗旁白；沒 san 就不能有旁白。回傳問題的文字或 null
function understandSanProblem(u, G) {
  const paren = t => typeof t === "string" && /^\(.+\)$/.test(t.trim()) && t.length <= 40;
  if (u.san === undefined) return u.successAside !== undefined || u.failAside !== undefined ? "有旁白但沒有 san" : u.sanFloor !== undefined ? "有 sanFloor 但沒有 san" : null;
  if (u.sanFloor !== undefined && !(Number.isInteger(u.sanFloor) && u.sanFloor >= 1 && u.sanFloor <= 3)) return "sanFloor（最多扣到剩幾點）要是 1～3 的整數";
  const parts = String(u.san).split("/").map(x => x.trim()), fail = parts[1] || "", mx = /^([0-9]+)D([0-9]+)$/.exec(fail);
  if (parts.length !== 2 || parts[0] !== "0" || !(mx || /^[0-9]+$/.test(fail))) return "san 要寫「0/失敗的擲法」（成功不扣），例：0/1D4";
  const max = mx ? +mx[1] * +mx[2] : +fail, lim = G.NUM.story.understandSanMax;
  if (max > lim) return `失敗最多扣 ${lim} 點（現在最多 ${max}）`;
  if (!paren(u.successAside) || !paren(u.failAside)) return "successAside、failAside 要有，寫成 (…)，40 字內";
  return null;
}
// due：到期沒記算錯（day:check）；不然只是警告（D）。
function checkRevealBeats(L, G, E, W, lw, nowWeek, due, D = W) {
  const R = L.revealBeats;
  if (!isObj(R) || !Array.isArray(R.list)) { E(lw, "revealBeats 要是 { list: [...] }"); return; }
  const mys = asList(L.mysteries && L.mysteries.list), MARKS = /[\s，。、；：！？「」『』（）()\[\]【】《》…—,.;:!?"'·]/g;
  const grams = new Set();
  mys.forEach(m => [m.truth, m.understood].forEach(t => { if (typeof t !== "string") return; const x = t.replace(MARKS, ""); for (let i = 0; i + 6 <= x.length; i++) grams.add(x.slice(i, i + 6)); }));
  const firstMon = G.isoMonday(BEAT_FIRST), seen = new Set(), seenX = new Set(), ids = new Set();
  let prev = "";
  R.list.forEach((b, i) => {
    const w = `${lw}.list[${i}]`;
    if (!isObj(b)) { E(w, "要是物件"); return; }
    if (!/^b\d{2}$/.test(b.id || "")) E(w, "id 要是 b01、b02 這種"); else if (ids.has(b.id)) E(w, `id「${b.id}」重複`); else ids.add(b.id);
    const mon = G.isoMonday(b.week);
    if (!mon) E(w, "week 要是週的名字（例如 2026-W47）");
    else {
      const k = Math.round((Date.parse(mon) - Date.parse(firstMon)) / 604800000);
      // extra：翊文指定提前揭的線（11-14 館外世界 m-world、11-19 撥款信 m-capital），不受「每隔壹週」限制；同壹週同壹個謎最多壹筆加開（翊文 11-19：不同的謎可以同週各加開壹筆），可以跟正常的壹筆同週
      if (b.extra !== undefined && b.extra !== true) E(w, "extra 只能是 true");
      const live = b.status !== "skipped"; // 跳過的（沒放的）不佔揭露週、不算加開、不管收線週（11-28 提前兩週，決定 0166）
      if (live && (k < 0 || (!b.extra && k % 2))) E(w, `${b.week} 不是揭露週（${BEAT_FIRST} 起每隔壹週；加開的要寫 extra: true）`);
      if (live && b.extra) { const xk = b.week + "|" + b.mystery; if (seenX.has(xk)) E(w, `${b.week} 已經有壹筆 ${b.mystery} 的加開了（同壹週同壹個謎最多壹筆加開）`); seenX.add(xk); }
      else if (live) { if (seen.has(b.week)) E(w, `${b.week} 已經有壹筆了（壹週最多壹個揭露；要加開寫 extra: true）`); seen.add(b.week); }
      if (prev && b.week < prev) E(w, "要照週的順序排");
      prev = b.week;
    }
    const m = mys.find(x => x.id === b.mystery);
    if (!m) E(w, `mystery「${b.mystery}」不在 mysteries 裡`);
    else if (mon && /^\d{4}-W\d{2}$/.test(m.closeBy || "") && b.status !== "skipped" && (b.extra ? b.week > m.closeBy : b.week >= m.closeBy)) E(w, `${b.week} 不早於 ${m.id} 的收線週 ${m.closeBy}：收線那週是大揭曉，不是小揭露（加開 extra 的可以放在收線週）`);
    const d = typeof b.detail === "string" ? b.detail.trim() : "";
    if (d.length < 8 || d.length > 120) E(w, "detail 要寫壹句具體看得到的細節（8～120 字）");
    else {
      const x = d.replace(MARKS, ""); for (let a = 0; a + 6 <= x.length; a++) if (grams.has(x.slice(a, a + 6))) { E(w, `破梗：detail 的「${x.slice(a, a + 6)}」跟 mysteries 的謎底字句壹樣（揭露只寫看到的，不寫為什麼）`); break; }
      const fc = BEAT_FACE.find(t => d.includes(t)); if (fc) E(w, `detail 不能寫「${fc}」：劇情角色不露臉，只留痕跡`);
    }
    if (!Array.isArray(b.buildsOn) || !b.buildsOn.length) E(w, "buildsOn 要寫接在哪些線索上（clue id 或舊的那壹筆 b 號）");
    const ch = asList(b.channels);
    if (!Array.isArray(b.channels) || ch.some(c => !isObj(c))) E(w, "channels 要是 [{ where, clue?, npc? }]");
    else {
      const wh = ch.map(c => c.where);
      wh.forEach(x => { if (!BEAT_WHERE.includes(x)) E(w, `channels 的 where「${x}」不認得（${BEAT_WHERE.join("、")}）`); });
      if (new Set(wh).size < 3) E(w, "channels 至少要三種不同的地方");
      ch.forEach(c => { if (c.clue && !BEAT_CLUE_WHERE.includes(c.where)) E(w, `「${c.where}」不能放 clue（只有 ${BEAT_CLUE_WHERE.join("、")}）`); });
      if (!ch.some(c => c.clue)) E(w, "channels 至少壹個要能放 clue（書、房間、今日特展）");
    }
    if (!["planned", "revealed", "skipped"].includes(b.status)) E(w, "status 要是 planned、revealed、skipped");
    else if (b.status === "revealed") {
      const ok = mon && /^\d{4}-\d{2}-\d{2}$/.test(b.revealedOn || "") && b.revealedOn >= mon && b.revealedOn <= G.addDays(mon, 6);
      if (!ok) E(w, "revealed 的 revealedOn 要是那壹週裡的日期");
      if (!asList(b.clues).length) E(w, "revealed 的 clues 要填實際放進遊戲的 clue id");
    } else if (b.status === "planned" && b.revealedOn) E(w, "planned 的 revealedOn 要是空的");
    if (b.concrete && (typeof b.safe !== "string" || !b.safe.trim())) E(w, "concrete 的揭露要在 safe 寫為什麼還是不破梗");
    if (b.status === "planned" && /^\d{4}-W\d{2}$/.test(b.week || "") && b.week < nowWeek) (due ? E : D)(w, `${b.week} 已經過了，還是 planned：放了就改 revealed，沒放就改 skipped`);
  });
}

// 帳本的 main.subthemes、world.layers、weeks.<週>.subthemes（docs/規劃/劇情/世界觀主旨.md，翊文 11-14）：只檢查格式和對得上，不看寫得好不好
const SUB_ID = /^st-[a-z]+$/, DAYS = ["d1", "d2", "d3", "d4", "d5", "d6", "d7"];
function checkSubthemes(L, E, W, lw) {
  const S = isObj(L.main) ? L.main.subthemes : null;
  const mysIds = new Set(asList(L.mysteries && L.mysteries.list).map(m => m && m.id));
  const arcIds = new Set(asList(L.sideArcs && L.sideArcs.list).map(a => a && a.id));
  const fsIds = new Set(asList(L.foreshadow).map(f => f && f.id));
  const ids = new Set();
  if (S != null) {
    const sw = `${lw}.main.subthemes`;
    if (!isObj(S) || !Array.isArray(S.list) || !S.list.length) E(sw, "要是 { list: [...] }，至少壹條");
    else S.list.forEach((s, i) => {
      const w = `${sw}.list[${i}]`;
      if (!isObj(s)) { E(w, "要是物件"); return; }
      if (!SUB_ID.test(s.id || "")) E(w, "id 要是 st-xxx（小寫英文）"); else if (ids.has(s.id)) E(w, `id「${s.id}」重複`); else ids.add(s.id);
      ["name", "question", "dilemma", "guard"].forEach(k => { if (typeof s[k] !== "string" || !s[k].trim()) E(w, `${k} 要有字`); });
      if (!Array.isArray(s.deeper) || s.deeper.length < 2 || s.deeper.length > 3 || s.deeper.some(x => typeof x !== "string" || !x.trim())) E(w, "deeper 要是 2～3 個問句");
      if (!Array.isArray(s.places) || !s.places.length) E(w, "places 要列出館裡看得到的地方");
      if (!isObj(s.sides) || Object.keys(s.sides).length < 2) E(w, "sides 要寫兩邊以上各由誰代表");
      const se = isObj(s.seasons) ? s.seasons : {};
      ["main", "side"].forEach(k => { if (!Array.isArray(se[k]) || se[k].some(n => !Number.isInteger(n) || n < 1 || n > 4)) E(w, `seasons.${k} 要是 1～4 的整數陣列`); });
      if (Array.isArray(se.main) && Array.isArray(se.side) && se.main.length + se.side.length === 0) E(w, "seasons 不能全空");
      const ti = isObj(s.ties) ? s.ties : {};
      if (!asList(ti.mysteries).length) E(w, "ties.mysteries 至少要連壹個謎");
      asList(ti.mysteries).forEach(m => { if (!mysIds.has(m)) E(w, `ties.mysteries「${m}」不在 mysteries 裡`); });
      asList(ti.sideArcs).forEach(a => { if (!arcIds.has(a)) E(w, `ties.sideArcs「${a}」不在 sideArcs 裡`); });
      asList(ti.foreshadow).forEach(f => { if (!fsIds.has(f)) E(w, `ties.foreshadow「${f}」不在 foreshadow 裡`); });
      if (s.earliest != null && !/^\d{4}-W\d{2}$/.test(s.earliest)) E(w, "earliest 要是週的名字");
    });
  }
  const WL = L.world;
  if (WL != null) {
    const ww = `${lw}.world`;
    if (!isObj(WL) || !Array.isArray(WL.layers) || !WL.layers.length) E(ww, "要是 { layers: [...] }");
    else { const lid = new Set(); WL.layers.forEach((y, i) => {
      const w = `${ww}.layers[${i}]`;
      if (!isObj(y)) { E(w, "要是物件"); return; }
      if (!/^L\d$/.test(y.id || "")) E(w, "id 要是 L0、L1 這種"); else if (lid.has(y.id)) E(w, `id「${y.id}」重複`); else lid.add(y.id);
      ["name", "what", "seen"].forEach(k => { if (typeof y[k] !== "string" || !y[k].trim()) E(w, `${k} 要有字`); });
      if (!isObj(y.reveal) || ["1", "2", "3", "4"].some(k => typeof y.reveal[k] !== "string" || !y.reveal[k].trim())) E(w, "reveal 要寫第 1～4 季各露什麼");
    }); }
  }
  // 每週的 subthemes：main 要是已定義的子主旨，side 最多 1 條且不等於 main，touched 的天是 d1～d7
  const weeks = isObj(L.weeks) ? L.weeks : {}, order = Object.keys(weeks).filter(k => /^\d{4}-W\d{2}$/.test(k)).sort();
  let prevMain = null, prevWeek = null;
  order.forEach(k => {
    const r = weeks[k], x = isObj(r) ? r.subthemes : null;
    if (x == null) { prevMain = null; return; }
    const w = `${lw}.weeks.${k}.subthemes`;
    if (!isObj(x)) { E(w, "要是 { main, side, touched, note }"); return; }
    if (S != null && !ids.has(x.main)) E(w, `main「${x.main}」不在 main.subthemes 裡`);
    if (!Array.isArray(x.side) || x.side.length > 1) E(w, "side 要是陣列，最多 1 條");
    else x.side.forEach(s => { if (S != null && !ids.has(s)) E(w, `side「${s}」不在 main.subthemes 裡`); if (s === x.main) E(w, "side 不能跟 main 同壹條"); });
    if (x.touched != null) { if (!isObj(x.touched)) E(w, "touched 要是 { d1: [id], ... }"); else Object.entries(x.touched).forEach(([d, a]) => { if (!DAYS.includes(d)) E(w, `touched 的「${d}」要是 d1～d7`); else if (!Array.isArray(a) || a.some(s => S != null && !ids.has(s))) E(w, `touched.${d} 要是子主旨 id 的陣列`); }); }
    if (prevMain && prevWeek && x.main === prevMain && prevWeek === prevIsoWeek(k)) W(w, `連續兩週主打同壹條（${x.main}）：規則是不連續兩週同壹條 main（排程說明 一之四之二）`);
    prevMain = x.main; prevWeek = k;
  });
}
function prevIsoWeek(k) { try { return G.isoWeek(G.addDays(G.isoMonday(k), -7)); } catch (e) { return null; } }

// ---------- 兩週壹段（翊文 11-16）：帳本 main.units、world.mapPlan、weeks.<週>.unit，和館外地圖資料 content/map/館外.json ----------
// 沒有 main.units 的舊帳本照常。只檢查格式和對得上，不看寫得好不好。規則在 content/schedule/README.md 一之四之三。
const ISO_WEEK = /^\d{4}-W\d{2}$/, ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
function diskIds(sub) { try { return new Set(fs.readdirSync(path.join(ROOT, ...sub)).filter(f => f.endsWith(".json")).map(f => f.replace(/\.json$/, ""))); } catch (e) { return null; } }
function checkUnits(L, E, W, lw, ctx = {}) {
  const M = isObj(L.main) ? L.main : {};
  if (M.units == null) return;
  const uw = `${lw}.main.units`;
  if (!Array.isArray(M.units) || !M.units.length) { E(uw, "要是陣列（兩週壹段）"); return; }
  const npcIds = ctx.npcIds || diskIds(["content", "npc"]), groupIds = ctx.groupIds || diskIds(["content", "world", "units"]);
  const beats = new Map(asList(L.revealBeats && L.revealBeats.list).map(b => [b && b.id, b]));
  const mys = new Map(asList(L.mysteries && L.mysteries.list).map(m => [m && m.id, m]));
  const layerIds = new Set(asList(L.world && L.world.layers).map(y => y && y.id));
  const subIds = new Set(asList(M.subthemes && M.subthemes.list).map(s => s && s.id));
  const plan = isObj(L.world) && isObj(L.world.mapPlan) ? asList(L.world.mapPlan.list) : [];
  const planIds = new Set(plan.map(p => p && p.id));
  const unitOfWeek = {}, ids = new Set();
  let prevEnd = null;
  M.units.forEach((u, i) => {
    const w = `${uw}[${i}]`;
    if (!isObj(u)) { E(w, "要是物件"); return; }
    if (u.no !== i + 1 || u.id !== "u" + (i + 1)) E(w, `no 要照順序（${i + 1}），id 要是 u${i + 1}`);
    if (ids.has(u.id)) E(w, `id「${u.id}」重複`); ids.add(u.id);
    if (typeof u.title !== "string" || !u.title.trim()) E(w, "title 要有字");
    else if (u.title.includes("一")) E(w, "畫面上會看到的標題用「壹」不用「一」（決定 0001）");
    if (!Number.isInteger(u.season) || u.season < 1 || u.season > 4) E(w, "season 要是 1～4");
    const wk = u.weeks;
    if (!Array.isArray(wk) || wk.length !== 2 || !wk.every(x => ISO_WEEK.test(x || "") && G.isoMonday(x))) { E(w, "weeks 要剛好 2 個週（2026-W47 這種）"); return; }
    if (G.isoWeek(G.addDays(G.isoMonday(wk[0]), 7)) !== wk[1]) E(w, `weeks 要是連續的兩週（${wk[0]} 的下壹週是 ${G.isoWeek(G.addDays(G.isoMonday(wk[0]), 7))}）`);
    if (i === 0 && wk[0] !== "2026-W47") E(w, "第 1 段要從 2026-W47 開始");
    if (prevEnd && G.isoWeek(G.addDays(G.isoMonday(prevEnd), 7)) !== wk[0]) E(w, `要接在上壹段（${prevEnd}）後面，不能空週或重疊`);
    prevEnd = wk[1]; wk.forEach(x => { unitOfWeek[x] = u; });
    if (u.beatWeek !== wk[0] || u.echoWeek !== wk[1]) E(w, "beatWeek 要是第 1 週、echoWeek 要是第 2 週");
    if (typeof u.range === "string" && ISO_DATE.test(u.range.slice(0, 10)) && u.range.slice(0, 10) !== G.isoMonday(wk[0])) E(w, `range 要從 ${G.isoMonday(wk[0])} 開始`);
    if (!Array.isArray(u.depth) || !u.depth.length || u.depth.some(n => !Number.isInteger(n) || n < 1 || n > 7)) E(w, "depth 要是 main.depths 第幾個問題（1～7）的陣列");
    if (!Array.isArray(u.tell) || u.tell.length < 1 || u.tell.some(t => typeof t !== "string" || !t.trim())) E(w, "tell 要是 1 句以上的文字陣列");
    ["progress", "news"].forEach(k => { if (typeof u[k] !== "string" || !u[k].trim()) E(w, `${k} 要有字`); });
    asList(u.beats).forEach(id => {
      const b = beats.get(id);
      if (!b) E(w, `beats「${id}」不在 revealBeats 裡`);
      else if (!wk.includes(b.week)) E(w, `beats「${id}」是 ${b.week} 的揭露，不在這壹段（${wk.join("、")}）`);
      else if (b.week !== wk[0] && !b.extra) W(w, `beats「${id}」不在第 1 週（只有加開 extra 的可以在第 2 週）`);
    });
    asList(u.closes).forEach(id => {
      const m = mys.get(id);
      if (!m) E(w, `closes「${id}」不在 mysteries 裡`); else if (!wk.includes(m.closeBy)) E(w, `closes「${id}」的 closeBy 是 ${m.closeBy}，不在這壹段`);
    });
    if (isObj(u.subthemes)) Object.entries(u.subthemes).forEach(([k, s]) => {
      if (!wk.includes(k)) E(w, `subthemes 的週「${k}」不在這壹段`);
      else if (!isObj(s) || !subIds.has(s.main) || !Array.isArray(s.side) || s.side.length > 1 || s.side.some(x => !subIds.has(x) || x === s.main)) E(`${w}.subthemes.${k}`, "要是 { main, side: [最多 1 條] }，id 在 main.subthemes，side 不等於 main");
      const rec = L.weeks && L.weeks[k], rs = rec && rec.subthemes;
      if (isObj(rs) && isObj(s) && (rs.main !== s.main)) W(`${w}.subthemes.${k}`, `跟 weeks.${k}.subthemes.main（${rs.main}）不壹樣`);
    }); else E(w, "subthemes 要是 { 週: { main, side } }");
    asList(u.layers).forEach(y => { if (!layerIds.has(y)) E(w, `layers「${y}」不在 world.layers 裡`); });
    if (!isObj(u.groups) || !Array.isArray(u.groups.main) || !Array.isArray(u.groups.minor)) E(w, "groups 要是 { main: [], minor: [] }");
    else [...u.groups.main, ...u.groups.minor].forEach(g => { if (groupIds && !groupIds.has(g)) E(w, `groups「${g}」不在 content/world/units/ 裡`); });
    asList(u.town).forEach(n => { if (npcIds && !npcIds.has(n)) E(w, `town「${n}」不在 content/npc/ 裡`); });
    asList(u.map).forEach(m => { if (!planIds.has(m)) E(w, `map「${m}」不在 world.mapPlan 裡`); });
    if (u.culture != null && (typeof u.culture !== "string" || !u.culture.trim())) E(w, "culture 要是文字或 null");
  });
  asList(M.seasons).forEach((s, i) => asList(s && s.units).forEach(id => { if (!ids.has(id)) E(`${lw}.main.seasons[${i}]`, `units「${id}」不在 main.units 裡`); }));
  const seen = new Set();
  plan.forEach((p, i) => {
    const w = `${lw}.world.mapPlan.list[${i}]`;
    if (!isObj(p)) { E(w, "要是物件"); return; }
    if (!/^m-[a-z0-9-]+$/.test(p.id || "")) E(w, "id 要是 m-xxx"); else if (seen.has(p.id)) E(w, `id「${p.id}」重複`); seen.add(p.id);
    if (typeof p.name !== "string" || !p.name.trim()) E(w, "name 要有字");
    if (!["L0", "L1", "L2", "L3", "L4"].includes(p.layer) || !layerIds.has(p.layer)) E(w, "layer 要是 world.layers 裡的 L0～L4");
    const u = M.units[(p.unit | 0) - 1];
    if (!u) E(w, `unit「${p.unit}」不在 main.units 裡`);
    else if (typeof p.date !== "string" || !ISO_DATE.test(p.date) || !u.weeks.includes(G.isoWeek(p.date))) E(w, `date 要是這壹段（${u.weeks.join("、")}）裡的日期`);
    ["x", "y"].forEach(k => { if (typeof p[k] !== "number" || p[k] < 0 || p[k] > 100) E(w, `${k} 要是 0～100（百分比）`); });
    asList(p.npc).forEach(n => { if (npcIds && !npcIds.has(n)) E(w, `npc「${n}」不在 content/npc/ 裡`); });
  });
  Object.entries(isObj(L.weeks) ? L.weeks : {}).forEach(([k, rec]) => {
    if (!ISO_WEEK.test(k) || !isObj(rec)) return;
    const u = unitOfWeek[k];
    if (rec.unit !== undefined) {
      if (!u) E(`${lw}.weeks.${k}`, "unit 寫了，但這週不在任何壹段裡");
      else if (rec.unit !== u.id) E(`${lw}.weeks.${k}`, `unit 要是 ${u.id}`);
      else if (rec.unitRole !== (k === u.weeks[0] ? "beat" : "echo")) E(`${lw}.weeks.${k}`, `unitRole 要是 ${k === u.weeks[0] ? "beat" : "echo"}`);
    } else if (u && k >= "2026-W47") W(`${lw}.weeks.${k}`, `沒有 unit：這週是第 ${u.no} 段的第 ${k === u.weeks[0] ? 1 : 2} 週，要寫 unit: "${u.id}"、unitRole（beat 或 echo）`);
  });
  const first = M.units[0] && M.units[0].weeks[0], last = prevEnd;
  beats.forEach((b, id) => { if (b && first && last && b.week >= first && b.week <= last && b.status !== "skipped" && !M.units.some(u => asList(u.beats).includes(id))) W(uw, `揭露「${id}」（${b.week}）沒有被任何壹段收進 beats`); });
}

// 館外地圖資料 content/map/館外.json（網頁讀的；只增不減，揭露當天才寫進去）。latest：現有週包裡最晚的那壹週的週日
function checkMapFile(map, L, E, W, latest, ctx = {}) {
  const w0 = "content/map/館外.json";
  if (map == null) return;
  if (map.__bad) { E(w0, `JSON 讀不出來（${map.__bad}）`); return; }
  if (!isObj(map) || map.version !== 1 || !Array.isArray(map.spots)) { E(w0, "要是 { version: 1, spots: [] }"); return; }
  const npcIds = ctx.npcIds || diskIds(["content", "npc"]);
  const plan = new Map(asList(L && L.world && L.world.mapPlan && L.world.mapPlan.list).map(p => [p && p.id, p]));
  const beats = new Set(asList(L && L.revealBeats && L.revealBeats.list).map(b => b && b.id));
  const MARKS = /[\s，。、；：！？「」『』（）()\[\]【】《》…—,.;:!?"'·]/g;
  const grams = new Set();
  asList(L && L.mysteries && L.mysteries.list).flatMap(m => [m.truth, m.understood]).filter(s => typeof s === "string").forEach(t => { t = t.replace(MARKS, ""); for (let i = 0; i + 6 <= t.length; i++) grams.add(t.slice(i, i + 6)); });
  const seen = new Set();
  map.spots.forEach((s, i) => {
    const w = `${w0}.spots[${i}]`;
    if (!isObj(s)) { E(w, "要是物件"); return; }
    Object.keys(s).forEach(k => { if (!["id", "name", "layer", "from", "x", "y", "icon", "line", "npc", "need", "source", "more", "short", "place", "read"].includes(k)) E(w, `不認得「${k}」（只能 id、name、layer、from、x、y、icon、line、npc、need、source、more、short、place、read）`); });
    if (!/^m-[a-z0-9-]+$/.test(s.id || "")) E(w, "id 要是 m-xxx"); else if (seen.has(s.id)) E(w, `id「${s.id}」重複`); seen.add(s.id);
    if (plan.size && !plan.has(s.id)) W(w, `「${s.id}」不在帳本 world.mapPlan（先在計畫裡加）`);
    if (typeof s.name !== "string" || !s.name.trim() || len(s.name) > 12) E(w, "name 要是 1～12 字");
    if (!["L1", "L2", "L3", "L4"].includes(s.layer)) E(w, "layer 要是 L1～L4");
    if (typeof s.from !== "string" || !ISO_DATE.test(s.from) || G.addDays(s.from, 0) !== s.from) E(w, "from 要是日期（揭露那天）");
    else if (latest && s.from > latest) E(w, `from ${s.from} 比現有最晚的週包（到 ${latest}）還晚：後面的不能先寫（網頁會把它打包出去）`);
    else { const p = plan.get(s.id); if (p && s.from < p.date) W(w, `from 比計畫的日期（${p.date}）早`); }
    ["x", "y"].forEach(k => { if (typeof s[k] !== "number" || s[k] < 0 || s[k] > 100) E(w, `${k} 要是 0～100`); });
    if (typeof s.icon !== "string" || !/^[a-z][a-z0-9-]*$/.test(s.icon)) E(w, "icon 要是英文小寫（美術圖示的名字）");
    if (s.more !== undefined && !Array.isArray(s.more)) E(w, "more 要是陣列：[{ from, line, source }]");
    asList(s.more).forEach(m => { if (!isObj(m) || typeof m.from !== "string" || !ISO_DATE.test(m.from) || !(m.from > s.from) || (latest && m.from > latest)) E(w, "more 的 from 要是比這個點晚、而且已經寫到的日期（後面的不能先寫）"); });
    [s].concat(asList(s.more).filter(isObj)).forEach(said => {
      const s = { line: said.line, name: map.spots[i].name };
      if (typeof s.line !== "string" || !s.line.trim() || len(s.line) > 36) { E(w, "line 要是 1～36 字的壹句話"); return; }
      if (s.line.includes("一") || String(s.name).includes("一")) E(w, "畫面上的字用「壹」，不要用「一」（決定 0001）");
      const hit = BANNED.find(x => (s.line + s.name).includes(x)); if (hit) E(w, `有禁用字「${hit}」`);
      if (/[A-Za-z]/.test((s.line + s.name).replace(/B\d/g, ""))) E(w, "不要有英文字母");
      const t = s.line.replace(MARKS, ""); for (let i = 0; i + 6 <= t.length; i++) if (grams.has(t.slice(i, i + 6))) { E(w, `破梗：「${t.slice(i, i + 6)}」跟帳本謎底字句壹樣`); break; }
    });
    asList(s.npc).forEach(n => { if (npcIds && !npcIds.has(n)) E(w, `npc「${n}」不在 content/npc/ 裡`); });
    if (s.need !== undefined && (typeof s.need !== "string" || !/^c-[a-z0-9]+(-[a-z0-9]+)*$/.test(s.need))) E(w, "need 要是線索 id（c-xxx）：拿到那條線索才亮字；不寫就是日期到了全亮");
    if (typeof s.source !== "string" || !s.source.trim()) E(w, "source 要寫這個點是哪個揭露（例如 2026-W47/b24）或哪壹週的哪件事");
    else { const m = /\/(b\d+)$/.exec(s.source); if (m && !beats.has(m[1])) E(w, `source「${s.source}」的 ${m[1]} 不在 revealBeats 裡`); }
  });
  mapOverdue(L, map.spots, ctx.lastDay).forEach(p => E(w0, `地圖落後：「${p.id} ${p.name}」排在 ${p.date}，已經寫到 ${ctx.lastDay} 還沒放（照帳本 world.mapPlan 補上這個點）`));
}

// 地圖落後（12-11：計畫排了 11-30 的點沒人放，沒有檢查會叫）：計畫日期到了、館外.json 還沒有的點
function mapOverdue(L, spots, day) {
  const have = new Set(asList(spots).map(s => s && s.id));
  return day ? asList(L && L.world && L.world.mapPlan && L.world.mapPlan.list).filter(p => p && p.date && p.date <= day && !have.has(p.id)) : [];
}

// ---------- 稀有的特展畫（Issue 1722）：珍藏、孤品只能手寫 rarity，出太多就不稀奇，館方拍賣的價錢也跟著亂 ----------
const RARE_GAP = { 2: 14, 3: 60 }; // 同一級的兩幅至少隔幾天
const HELD_FOR_UNIQUE = 60;        // 孤品底價 1,500 萬：全館持有上限（NUM.art.heldPct）太低的話，出一幅就讓一般的畫暫停賣
function showWorks(files) {
  const out = [];
  Object.keys(files).sort().forEach(rel => {
    const d = files[rel];
    if (!/\/(d[1-7]|[^/]+)\.json$/.test(rel) || rel.endsWith("/week.json") || !isObj(d)) return;
    asList(d.show && d.show.works).forEach(w => { if (isObj(w)) out.push({ rel, week: rel.split("/")[0], date: d.date, w }); });
  });
  return out;
}
function rarityErrors(files, heldPct = G.NUM.art.heldPct) {
  const E = [], seen = { 2: [], 3: [] }, name = t => G.NUM.art.tiers[t].name;
  showWorks(files).forEach(x => {
    const t = x.w.rarity;
    if (t !== 2 && t !== 3) return;
    const where = `content/weeks/${x.rel} 的畫「${x.w.id}」`;
    if (x.week === "備用" || typeof x.date !== "string") { E.push({ where, msg: `備用的內容不能放${name(t)}（不上藝術市場）` }); return; }
    if (x.w.vote !== undefined) E.push({ where, msg: `照投票分版的畫不上藝術市場，不能標${name(t)}` });
    if (t === 3 && heldPct < HELD_FOR_UNIQUE) E.push({ where, msg: `出孤品以前，NUM.art.heldPct 要先調到 ${HELD_FOR_UNIQUE}（現在 ${heldPct}）` });
    seen[t].push({ where, date: x.date });
  });
  [2, 3].forEach(t => {
    const a = seen[t].sort((p, q) => (p.date < q.date ? -1 : p.date > q.date ? 1 : 0));
    for (let i = 1; i < a.length; i++) if (G.addDays(a[i - 1].date, RARE_GAP[t]) > a[i].date) E.push({ where: a[i].where, msg: `${RARE_GAP[t]} 天內${name(t)}最多 1 幅（上一幅是 ${a[i - 1].date}）` });
  });
  return E;
}
// 展過的畫不能改稀有度（改了，沒收藏的人買價和拍賣底價會跳）。before、after 都是 readWeeks().files；today 以前（含）的天算展過
function shownRarityErrors(before, after, today) {
  const now = new Map(showWorks(after).map(x => [x.week + "/" + x.w.id, x]));
  return showWorks(before).filter(x => x.week !== "備用" && typeof x.date === "string" && x.date <= today).flatMap(x => {
    const y = now.get(x.week + "/" + x.w.id), a = G.casArtTier(x.w), b = y ? G.casArtTier(y.w) : a;
    return a === b ? [] : [`content/weeks/${y.rel} 的畫「${x.w.id}」：${x.date} 已經展過，稀有度不能從 ${G.NUM.art.tiers[a].name} 改成 ${G.NUM.art.tiers[b].name}（看 rarity、frame、san、clue）`];
  });
}
// 跟 origin/main 分岔的那一版比。沒有 git（下載壓縮檔）或沒有 origin/main 就回空的
function weeksAtBase() {
  const { execFileSync } = require("../../dev/child.cjs");
  const git = (...a) => String(execFileSync("git", ["-c", "core.quotepath=false", ...a], { cwd: ROOT, encoding: "utf8", maxBuffer: 1 << 28, stdio: ["ignore", "pipe", "ignore"] }));
  try {
    const from = git("merge-base", "origin/main", "HEAD").trim(), files = {};
    git("diff", "--no-renames", "--name-only", from, "--", "content/weeks").split("\n").filter(p => p.endsWith(".json")).forEach(p => {
      try { files[p.slice("content/weeks/".length)] = JSON.parse(git("show", `${from}:${p}`)); } catch (e) { /* 原本沒有這個檔 */ }
    });
    return files;
  } catch (e) { return {}; }
}

// 畫面的程式不能 import 帳本（不打包進網頁，第六節）
function checkBundle() {
  const errs = [], dir = path.join(ROOT, "web", "src");
  fs.readdirSync(dir).filter(f => f.endsWith(".js")).forEach(f => {
    const s = fs.readFileSync(path.join(dir, f), "utf8");
    if (/content\/story|content\/schedule|帳本\.json|排程設定\.json/.test(s.replace(/\/\/.*$/gm, ""))) errs.push(`web/src/${f}：不能讀 content/story/ 或排程設定（帳本不打包進網頁）`);
    const globs = [...s.matchAll(/import\.meta\.glob\(\s*["'`]([^"'`]+)["'`]/g)].map(m => m[1]);
    globs.forEach(g => { if (!/content\/weeks\//.test(g)) errs.push(`web/src/${f}：import.meta.glob 只能讀 content/weeks/（${g}）`); });
  });
  return errs;
}

function main() {
  const { files, bad } = readWeeks();
  const MAPF = path.join(ROOT, "content", "map", "館外.json");
  const r = checkContent({ files, bad, ledger: fs.existsSync(LEDGER) ? readJSON(LEDGER) : null, settings: fs.existsSync(SETTINGS) ? readJSON(SETTINGS) : null, map: fs.existsSync(MAPF) ? readJSON(MAPF) : null, due: process.argv.includes("--due") });
  r.errors.push(...checkBundle());
  r.errors.push(...shownRarityErrors(weeksAtBase(), files, require("./day_lib.cjs").writeDay()));
  { const N = require("../../check/npc_check.cjs"), nr = N.readNpc(); const nc = N.checkNpc({ npcs: nr.npcs, bad: nr.bad, banned: BANNED, ledger: fs.existsSync(LEDGER) ? readJSON(LEDGER) : null }); r.errors.push(...nc.errors); r.warnings.push(...nc.warnings); } // 館內 NPC（content/npc/，11-14）
  r.warnings.forEach(w => console.log("警告 " + w));
  if (r.errors.length) { console.error(r.errors.join("\n")); console.error(`${r.errors.length} 個問題`); process.exit(1); }
  const n = Object.keys(r.lib.weeks).length, f = Object.keys(r.lib.fallback).length, s = Object.keys(r.lib.spare).length;
  console.log(`每週劇情：正式週 ${n} 週、備用週 ${f} 週、備用的一天 ${s} 天，都過了${r.warnings.length ? `（${r.warnings.length} 個警告）` : ""}`);
}
if (require.main === module) main();
module.exports = { rarityErrors, shownRarityErrors, LIMITS, marketV2Errors, MARKET_V2, MARKET_PLACES, checkPolicyCard, POLICY_BANNED, scriptLengthIssues, SCRIPT_LIMITS, RECAP_FROM, MARKET_BANNED, checkUnits, checkMapFile, mapOverdue, checkRevealBeats, checkContent, checkBundle, readWeeks, readJSON, LIMITS, BANNED, LEDGER, SETTINGS, WEEKS };
