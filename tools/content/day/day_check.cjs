// 每天排程寫完內容、開 PR 之前跑：npm run day:check（翊文 2026-11-14：「稍微檢查一下每日排程要做的是，能不能優化，讓他方便做完事情，需要腳本也可以」）
// 把所有「內容」的檢查壹次跑完，最後印壹張過／沒過的清單；任何壹項沒過，結束碼 1。警告不擋，但要貼進 PR。
//   1. 每週劇情和帳本（tools/content/day/week_check.cjs：週包、每天的檔、帳本、揭露節奏 revealBeats、NPC、不破梗、禁用字）
//   2. 館內 NPC（tools/check/npc_check.cjs：預算、不露臉、季節節奏）
//   3. NPC 名單打包（shared/npc/roster.js 有沒有跟 content/npc 壹致；不壹致就跑 node tools/content/pack/npc_pack.cjs）
//   4. 維護日誌的格式（tools/check/log_check.cjs；有沒有寫日誌）
//   5. 預約公告對得上工作流程（tools/content/discord/announce.cjs --check）；趣味節日清單（test/story/funday.test.cjs：排程新增節日後要過）
//   6. 今天的檔缺什麼（tools/content/day/day_plan.cjs：clue、market、特展的新畫、結局書；只提醒，不擋）
// 完整的 npm test（整個遊戲的測試）由 npm run ship 跑，這裡不重複。
//   npm run day:check                     用現在的台灣日期
//   npm run day:check -- --date 2026-11-17   指定日期
//   npm run day:check -- --strict         排程用（11-16）：說明裡「一定要」的今天的項目，缺了就擋（不只警告）。只看「今天」（照 day_plan 的判斷），舊的週不追溯
//                                         （也可以 npm run day:check:strict）。擋的是：今天的檔、clue、svg、平日的 market、hooks／ties／memes／touched 今天那行、
//                                         揭露日放對 clue 而且帳本改 revealed、週日的結局書／主線章節書／answer、回聲週週日的 units.written、週一帳本的必填欄位、骨架（dN.json 和週一的 week.json）的「待寫」沒改掉
//   --allow-no-market／--allow-no-meme   今天真的沒有合適的世界股市新聞、政治梗：加這個放行，並在 PR 說明寫原因
//   --fix                               名單、館外地圖的打包沒跟上時，直接幫你打包（要 git add；ship 會 add -A）
const fs = require("fs"), path = require("path");
const { spawnSync } = require("../../dev/child.cjs");
const { ticIssues } = require("./tic_check.cjs");
const { CARRY_FROM, carryOf, carryErrors, prevDay } = require("./carry.cjs");
const { storyErrors } = require("./brief.cjs");
const { econArcOf, writeDay, cellarWeekOf, cellarOf, mapJobOf, dayLines, fixedLines, asList, isObj, collectClues, isMainBook, hasDayLine, hasPlaceholder, CONTENT_PLACEHOLDER } = require("./day_lib.cjs");
const STOCK = require("../scene/stock_lib.cjs");
const { FROM: SEE_FROM, boardSeeErrors } = require("./board_see.cjs");
const ROOT = path.join(__dirname, "..", "..", "..");

// 一項檢查的結果整理：結束碼、警告行、錯誤行（純函式，測試用）
function summarize(name, code, stdout, stderr) {
  const lines = (String(stdout || "") + "\n" + String(stderr || "")).split("\n").map(x => x.trim()).filter(Boolean);
  const warnings = lines.filter(x => x.startsWith("警告 ")).map(x => x.slice(3));
  const errors = code === 0 ? [] : lines.filter(x => !x.startsWith("警告 ") && !/個問題$/.test(x));
  const note = lines.filter(x => !x.startsWith("警告 ")).slice(-1)[0] || "";
  return { name, ok: code === 0, warnings, errors, note: code === 0 ? note : "" };
}
// 名單打包有沒有跟上：回傳 { ok, message }
function packFresh(root = ROOT) {
  const pack = require("../pack/npc_pack.cjs"), f = path.join(root, "shared", "npc", "roster.js");
  if (!fs.existsSync(f)) return { ok: false, message: "shared/npc/roster.js 不見了：跑 node tools/content/pack/npc_pack.cjs" };
  const now = pack.source(pack.roster(path.join(root, "content", "npc")));
  return fs.readFileSync(f, "utf8") === now ? { ok: true, message: "名單跟 content/npc 壹致" } : { ok: false, message: "shared/npc/roster.js 沒跟上 content/npc：跑 node tools/content/pack/npc_pack.cjs，再 git add" };
}
// 館外地圖（content/map/館外.json）有沒有打包進 shared/world/map_data.js（以前只有 npm test 才抓得到，ship 的本機測試約 2 分鐘後才發現）
function mapFresh(root = ROOT) {
  const pack = require("../pack/map_pack.cjs"), f = path.join(root, "shared", "world", "map_data.js"), src = path.join(root, "content", "map", "館外.json");
  if (!fs.existsSync(src)) return { ok: true, message: "沒有館外地圖資料" };
  if (!fs.existsSync(f)) return { ok: false, message: "shared/world/map_data.js 不見了：跑 node tools/content/pack/map_pack.cjs" };
  return fs.readFileSync(f, "utf8") === pack.source(pack.spots(src)) ? { ok: true, message: "館外地圖跟 content/map/館外.json 壹致" } : { ok: false, message: "shared/world/map_data.js 沒跟上 content/map/館外.json：跑 node tools/content/pack/map_pack.cjs，再 git add" };
}

// ---------- 延伸世界：今天排到的四問、收線，dN.json 真的放了沒（11-22，Yuga 排程檢視第 1 項） ----------
// 帳本 extend.weeks.<週> 的 dread／cost／pepe／horror 各寫了「哪壹天（day: "d3"）、放在哪（where）」，cost 還可以寫 san。
// 今天剛好是那壹天，今天的檔就要真的有對應的東西（房間 adds、今日特展 show.works、公佈欄 board、每週任務旁白 daily／weeklyWords、書 books、賭場 casino），cost 的 san 要在今天的檔裡找得到；
// closes 的謎在這週週日（d7）收，那天要有 clue。where 裡寫「dN …」開頭的段落是別天的，不算今天；不認得的地方（例如 NPC 日報）略過。
const WHERE_KEYS = [["房間", d => asList(d.adds).length > 0], ["今日特展", d => isObj(d.show) && asList(d.show.works).length > 0], ["公佈欄", d => typeof d.board === "string" && d.board.trim().length > 0],
  ["任務旁白", d => asList(d.daily).some(t => t && t.says) || asList(d.weeklyWords).length > 0], ["書", d => asList(d.books).length > 0], ["賭場", d => isObj(d.casino) && Object.keys(d.casino).length > 0]];
const hasSanSpec = (o, spec) => Array.isArray(o) ? o.some(x => hasSanSpec(x, spec)) : isObj(o) ? Object.keys(o).some(k => (k === "san" && typeof o[k] === "string" && o[k].split(" ").join("") === String(spec).split(" ").join("")) || hasSanSpec(o[k], spec)) : false;
const Q_NAME = { dread: "恐懼", cost: "代價", pepe: "佩佩", horror: "嚇人的展品" };
function extendIssues({ p, day, ledger }) {
  const E = [], X = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[p.week];
  if (!X || !isObj(day)) return E;
  const n = "d" + p.weekday, f = p.dayFile;
  for (const k of ["dread", "cost", "pepe", "horror"]) {
    const it = X[k];
    if (!isObj(it) || it.day !== n) continue;
    String(it.where || "").split(/[；＋;+]/).map(x => x.trim()).filter(x => x && !/^d[1-7]/.test(x)).forEach(seg => {
      const hit = WHERE_KEYS.find(([key]) => seg.includes(key) || (key === "任務旁白" && seg.includes("每週任務")) || (key === "賭場" && seg.includes("賭場收藏")));
      if (hit && !hit[1](day)) E.push(`${f}：帳本 extend.weeks.${p.week}.${k}（${Q_NAME[k]}）排在今天，放在「${seg}」，但今天的檔沒有${hit[0]}的內容`);
    });
    if (k === "cost" && it.san && !hasSanSpec(day, it.san)) E.push(`${f}：帳本 extend.weeks.${p.week}.cost 要在今天配理智檢定 san「${it.san}」，今天的檔裡找不到`);
  }
  if (p.weekday === 7 && asList(X.closes).length && !collectClues(day).length) E.push(`${f}：這週要收線（closes：${asList(X.closes).join("、")}），今天（週日）的檔卻沒有任何 clue`);
  // 收線的讀懂 id 固定是「u-」加謎的 id（11-23）：館友證靠 u-m-count 多畫壹格空白（shared/social/pass.js 的 PASS_BLANK_AFTER）。週日看這週 d1～d7 合起來，每個要收的謎都要有那條 understand
  if (p.weekday === 7) {
    const ids = new Set(asList(day.understand).map(u => u && u.id)), dir = path.dirname(path.join(ROOT, String(f || "")));
    for (let i = 1; i < 7; i++) { try { asList(JSON.parse(fs.readFileSync(path.join(dir, `d${i}.json`), "utf8")).understand).forEach(u => u && ids.add(u.id)); } catch (e) { /* 那天沒有檔 */ } }
    const own = X.cost && X.cost.understand && X.cost.understand.id; // 同一個謎以前看懂過一次，第二次在 id 後面加 -2（12-24）
    asList(X.closes).forEach(mid => { if (!ids.has("u-" + mid) && !(String(own).startsWith(`u-${mid}-`) && ids.has(own))) E.push(`${f}：這週收 ${mid}，這週的 understand 要有壹條 id 是「u-${mid}」（收線的讀懂 id 固定這樣寫；館友證靠它）`); });
  }
  // 收線的讀懂：帳本寫了最多扣到剩幾點、拿到什麼，那天的檔要一樣（12-24：單子沒印，差點漏掉）
  const cu = X.cost && X.cost.day === "d" + p.weekday && X.cost.understand, got = cu && asList(day.understand).find(u => u && u.id === cu.id);
  if (got && cu.sanFloor !== undefined && got.sanFloor !== cu.sanFloor) E.push(`${f}：讀懂 ${cu.id} 要寫 sanFloor: ${cu.sanFloor}（最多扣到剩幾點，照帳本 extend.weeks.${p.week}.cost.understand）`);
  if (got && cu.keep && cu.keep.on && JSON.stringify(got.keep) !== JSON.stringify(cu.keep)) E.push(`${f}：讀懂 ${cu.id} 的 keep 要照帳本抄：${JSON.stringify(cu.keep)}`);
  return E;
}

// ---------- 規劃寫好的劇本（11-24，翊文：「你做真正的規劃……排程每天只做細節補足，並結合時事」，決定 0156） ----------
// 帳本 extend.weeks.<週>.script.dN：{ scene, must: [{ where, text }], san: [{ where, spec }], add: [{ where, text, why }], free }。今天有劇本，must、add 的句子要原樣出現在今天的檔對應的地方（空白、換行不算），san 的擲法也要在那個地方找得到。
const readSrc = week => { try { return fs.readFileSync(path.join(ROOT, "content", "weeks", week, "靈感來源.md"), "utf8"); } catch (e) { return ""; } };
const SCRIPT_PART = { 房間: d => d.adds, 今日特展: d => d.show, 書: d => d.books, 公佈欄: d => d.board, 前情: d => d.recap, 任務: d => [d.daily, d.weeklyWords], 賭場: d => d.casino, 讀懂: d => d.understand, 市場: d => d.market, 幕: d => d.scene, 公佈欄或書: d => [d.board, d.books] };
const strOf = o => Array.isArray(o) ? o.map(strOf).join("|") : isObj(o) ? Object.keys(o).map(k => strOf(o[k])).join("|") : o == null ? "" : String(o);
const squash = s => String(s).split("{petName}").join("你的那隻").split(/\s+/).join(""); // 劇本寫「你的那隻」、每日檔寫記號，算同一句（shared/story/pet_name.js）
// 收尾的選擇逐欄位比（12-11 審查第 9 條：JSON.stringify 欄位順序不同就誤擋）
const CHOICE_KEYS = ["ask", "yes.label", "yes.after", "no.label", "no.after"];
const pick = (o, k) => k.split(".").reduce((v, x) => (v && typeof v === "object" ? v[x] : undefined), o);
const sameChoice = (a, b) => isObj(a) && isObj(b) && CHOICE_KEYS.every(k => pick(a, k) === pick(b, k));
// 幕的問題句（12-18，翊文定 1/3 夢裡［點頭］［搖頭］）：劇本寫成「［甲］［乙］」，每日檔要是 ask，選項照括號裡的字，不是壹句字
const BTN_LINE = /^(［[^［］]+］){2,3}$/;
const btnLabels = t => (String(t).trim().match(/［[^［］]+］/g) || []).map(x => x.slice(1, -1));
const hasAsk = (scene, labels) => isObj(scene) && asList(scene.beats).some(b => isObj(b) && Array.isArray(b.ask) && b.ask.length === labels.length && labels.every((l, i) => isObj(b.ask[i]) && b.ask[i].label === l));
function scriptIssues({ p, day, ledger }) {
  const E = [], X = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[p.week], sc = X && isObj(X.script) && X.script["d" + p.weekday];
  if (!isObj(sc) || !isObj(day)) return E;
  const f = p.dayFile, part = w => SCRIPT_PART[w] ? squash(strOf(SCRIPT_PART[w](day))) : null;
  fixedLines(sc).forEach(m => {
    if (!m.text) return;
    if (m.where === "幕" && BTN_LINE.test(String(m.text).trim())) {
      const labels = btnLabels(m.text);
      if (!hasAsk(day.scene, labels)) E.push(`${f}：劇本 script.d${p.weekday} 幕裡的「${m.text}」是問題：scene.beats 要有壹個 ask，選項照順序是 ${labels.join("、")}（格式看 content/README.md「幕」；要不要 record 看劇本 free）`);
      return;
    }
    const hay = part(m.where);
    if (hay === null) E.push(`${f}：劇本 script.d${p.weekday} 的地方「${m.where}」不認得（只能是 ${Object.keys(SCRIPT_PART).join("、")}）`);
    else if (!hay.includes(squash(m.text))) E.push(`${f}：劇本 script.d${p.weekday} 要在「${m.where}」原樣放這句：${m.text}`);
  });
  asList(sc.san).forEach(x => { const hay = x && part(x.where); if (hay !== null && hay !== undefined && !hay.includes(squash(x.spec))) E.push(`${f}：劇本 script.d${p.weekday} 要在「${x.where}」配理智檢定 ${x.spec}（${x.why || ""}）`); });
  // 收尾的選擇（12-11）：劇本有 choice，讀懂那天的檔要原樣放（排程只照抄 must 的話，按鈕會漏掉）
  const choice = X.script.choice;
  if (choice && asList(sc.must).some(m => m && m.where === "讀懂") && !asList(day.understand).some(u => u && sameChoice(u.choice, choice))) E.push(`${f}：劇本 script.choice 要原樣放進今天某壹條 understand 的 choice：${JSON.stringify(choice)}`);
  return E;
}
// 時事：週二到週日，靈感來源.md 要有「## dN」那段，裡面至少壹個新聞網址；真的搜不到寫「搜不到：搜了什麼」，搜到但今天沒用寫「沒用：原因」。放不放進劇情是選填（12-20，翊文：「搭得上才寫進劇情」，決定 0204）
function newsIssues({ p, srcText }) {
  if (!p || p.weekday === 1) return [];
  const txt = String(srcText || ""), at = txt.search(new RegExp("^##\\s*d" + p.weekday + "(?![0-9])", "m"));
  if (at < 0) return [`content/weeks/${p.week}/靈感來源.md 沒有「## d${p.weekday}」那段：寫今天用了哪些新聞（附網址）`];
  const rest = txt.slice(at + 3), next = rest.search(/^##\s/m), sec = next < 0 ? rest : rest.slice(0, next);
  const E = [];
  if (!/https?:\/\//.test(sec) && !/(搜不到|沒用)：\S/.test(sec)) E.push(`content/weeks/${p.week}/靈感來源.md 的「## d${p.weekday}」要有新聞網址（昨天到清晨為止的；真的搜不到寫「搜不到：搜了什麼」，沒用寫「沒用：原因」）`);
  return E;
}

// ---------- --strict：今天「一定要」的項目（純函式，測試用） ----------
// 輸入：p（day_plan 的 planDay 結果）、day（今天的 dN.json，沒有給 null）、wk（這週的 week.json）、ledger（整份帳本）、opts（allowNoMarket、allowNoMeme）。回傳錯誤字串陣列，空的就是過。
// 決定 0192：W52 起每天至少一樣佩佩的東西
function pepeMissing(week, day, weekday) { return week >= "2026-W52" && require("../story/flavor.cjs").dayFlavor({ day, weekday }).warnings.some(w => w.startsWith("今天整天沒有佩佩")); }
// 2027 起的週沒有 extend：週三館藏照信仰線的標題
function lineRelic(ledger, week) { const x = require("../story/flavor.cjs").lineAt(ledger, week); return x ? `館藏日 d3：〈${x.title}〉` : undefined; }
// W52 起每週都要有劇情 session 先寫好、試讀過的劇本（12-11 審查第 1 條：原本「沒劇本就不用試讀」，W53 會整個繞過三輪試讀）
const SCRIPT_FROM = "2026-W52";
function scriptMissing(week, ledger) {
  if (!(week >= SCRIPT_FROM)) return [];
  const X = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[week];
  if (!isObj(X) || !isObj(X.script)) return [`帳本 extend.weeks.${week}.script 還沒有：W52 起排程不自己寫劇本、也不能跳過試讀。停在這裡，照 content/schedule/steps.md 第五節回報，請延伸劇情世界先寫好劇本、三輪試讀`];
  // d1～d7 每天都要有必寫句（劇情審查 12-11：只寫 d1 的劇本也會過，缺的那幾天排程等於自己寫、沒人讀過）
  const gaps = [1, 2, 3, 4, 5, 6, 7].filter(n => !asList(isObj(X.script["d" + n]) && X.script["d" + n].must).some(m => m && m.text));
  const out = gaps.length ? [`帳本 extend.weeks.${week}.script 缺 ${gaps.map(n => "d" + n).join("、")} 的必寫句（must）：每天都要有，劇本寫滿七天再試讀`] : [];
  return out.concat(require("../story/read_check.cjs").scriptReadErrors(X.script, week).map(e => `帳本 extend.weeks.${week}.script 試讀還沒過：${e}`));
}
function strictIssues({ p, day, wk, ledger, opts = {}, src }) {
  const E = [];
  if (!p || p.paused) return E;
  const n = p.weekday, f = p.dayFile, rec = ledger && ledger.weeks && ledger.weeks[p.week] || null, g = p.dayGaps;
  if (p.isMonday && !p.weekJsonExists) E.push(`${p.week} 的 week.json 還沒寫（週一要排這壹週）`);
  E.push(...scriptMissing(p.week, ledger));
  E.push(...storyErrors(p.week, ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[p.week] && ledger.extend.weeks[p.week].script)); // 這週在講什麼、每天為什麼會發生（決定 0203）
  if (!isObj(day) || !g) { E.push(`${f} 還沒寫`); return E; }
  if (isObj(wk) && hasPlaceholder(Object.assign({}, wk, { answer: undefined }))) E.push(`${p.week}/week.json 還有「${CONTENT_PLACEHOLDER}」（day:new 的週骨架留的記號）：全部換成真的內容`);
  if (hasPlaceholder(day)) E.push(`${f} 還有「${CONTENT_PLACEHOLDER}」（day:new 的骨架留的記號）：全部換成真的內容`);
  if (pepeMissing(p.week, day, n)) E.push(`${f}：今天整天沒有佩佩的東西（決定 0192，W52 起每天至少壹樣：佩佩、蹲、帽子、瓜子、躺平…）`);
  if (p.date >= SEE_FROM) E.push(...boardSeeErrors(p.date, day, wk, require("../../../test/load_shared.cjs").load()).map(x => `${f}：${x}`)); // 公佈欄說的，遊戲裡要看得到
  if (day.cellar !== undefined) E.push(`${f}：不要寫 cellar（舊的今日怪物），新的地下遇不到（排程說明 一之八）`);
  if (p.date >= "2026-11-21") [["read", "讀今天的書"], ["show", "看今日特展"]].forEach(([k, what]) => asList(day.daily).some(x => x && x.kind === k) || E.push(`${f}：每日任務少了固定的「${what}」（kind ${k}，決定 0146；view 是常設展，不一樣）`));
  asList(day.daily).filter(x => x && x.kind === "cellar" && (+x.floor || 1) > 1).forEach(x => E.push(`${f}：每日任務「走到 B${x.floor}」改成 floor 1：層數 12-22 大家重新開始，很多人還走不到（B2 以下放每週）`));
  { const ea = econArcOf(ledger, p.week); if (ea && isObj(wk) && JSON.stringify(wk.econArc) !== JSON.stringify(ea)) E.push(`${p.week}/week.json 的 econArc 要跟帳本 extend.weeks.${p.week}.econArc 一樣`); }
  { const cw = cellarWeekOf(ledger, p.week); if (cw && isObj(wk) && JSON.stringify(wk.cellarWeek) !== JSON.stringify(cw)) E.push(`${p.week}/week.json 的 cellarWeek 要跟帳本 extend.weeks.${p.week}.cellar.week 一樣`); }
  { const c = cellarOf(ledger, p.week, n); // 地下的場景審過才進帳本：要原樣放，沒寫的日子排程不自己寫
    if (c && JSON.stringify(day.cellarScene) !== JSON.stringify(c.scene)) E.push(`${f}：cellarScene 要跟帳本 extend.weeks.${p.week}.cellar.d${n}.scene 一樣（day:new 會放好，不要改字）`);
    if (c && isObj(c.task) && !asList(day.daily).some(x => x && x.kind === "fetch" && x.at === c.task.at)) E.push(`${f}：少了去地下找東西的任務（帳本 cellar.d${n}.task）`); }
  if (/^st-/.test((day.cellarScene || {}).id || "") || day.cellarRoom) E.push(...STOCK.dayErrors(Object.assign({ date: p.date }, day), STOCK.loadStock(), STOCK.loadDays(), wk).map(x => `${f}：${x}`)); // 庫存的機關房：試走過、沒改過、沒跟最近的重複（決定 0248）
  { const t = mapJobOf(ledger, p.week, n); // 館外變了的日子：帳本寫了提示，就要有「去地圖上找哪裡變了」
    if (t && !asList(day.daily).some(x => x && x.kind === "map" && x.at === t.at && x.says === t.says)) E.push(`${f}：少了去地圖上找哪裡變了的任務，或提示被改過（帳本 main.core.events 那件的 task；day:new 會放好）`); }
  if (!g.clue) E.push(`${f}：今天沒有任何 clue（每天至少壹條，放在書、房間或今日特展）`);
  if (!g.svg) E.push(`${f}：今日特展沒有用 svg 畫的新圖（每天至少 1 幅）`);
  if (!g.market && !p.market.weekend && !opts.allowNoMarket) E.push(`${f}：平日要有 market（世界股市新聞 3 則）；真的沒有合適的，加 --allow-no-market 並在 PR 說明寫原因`);
  // 帳本今天那幾行（dN：開頭）
  if (!rec) E.push(`帳本 weeks.${p.week} 還沒有`);
  else {
    const carry = p.date >= CARRY_FROM; // 12-21 起只查一張 carry，不再分開查 hooks、ties、touched（決定 0203）
    if (carry) carryErrors(carryOf(ledger, p.week, n)).forEach(e => E.push(`帳本 weeks.${p.week}.carry.d${n}（明天看這裡）：${e}（npm run day:carry -- save）`));
    if (!carry && !hasDayLine(rec.hooks, n)) E.push(`帳本 weeks.${p.week}.hooks 沒有「d${n}：」開頭的那壹行（今天留了什麼鉤子、哪天接）`);
    if (!carry && !hasDayLine(rec.ties, n)) E.push(`帳本 weeks.${p.week}.ties 沒有「d${n}：」開頭的那壹行（今天碰到主軸的哪壹點）`);
    if (!hasDayLine(rec.memes, n) && !opts.allowNoMeme) E.push(`帳本 weeks.${p.week}.memes 沒有「d${n}：」開頭的那壹行（今天的政治梗）；搜不到的話加 --allow-no-meme 並在 PR 說明寫原因`);
    const touched = rec.subthemes && rec.subthemes.touched && rec.subthemes.touched[`d${n}`];
    if (!carry && !asList(touched).length) E.push(`帳本 weeks.${p.week}.subthemes.touched.d${n} 是空的（今天碰了哪條子主旨；ledger -- day --touched st-xx）`);
    if (p.isMonday) p.ledgerMissing.forEach(k => E.push(`帳本 weeks.${p.week}.${k} 週一要寫`));
    if (p.isMonday && carry) { const no = [2, 3, 4, 5, 6, 7].filter(k => !dayLines(rec.plan, k).length); if (no.length) E.push(`帳本 weeks.${p.week}.plan 沒有「${no.map(k => `d${k}：`).join("」「")}」開頭的行：週一把支線、線索、季節線、地下加房間分到各天，那天的 day:brief 會印（一天一行，不能寫「d2～d4：」；沒有要加的寫「照劇本」）`); }
    if (p.isMonday && p.unit) { if (rec.unit !== p.unit.id) E.push(`帳本 weeks.${p.week}.unit 要是 ${p.unit.id}`); if (!rec.unitRole) E.push(`帳本 weeks.${p.week}.unitRole 要寫（第 1 週 beat、第 2 週 echo）`); }
  }
  // 揭露日：放了對的 clue、帳本改 revealed
  if (p.isBeatDay && p.beat.beat) {
    const b = p.beat.beat, need = Math.max(1, asList(b.channels).filter(c => c && c.clue).length), have = collectClues(day).length;
    if (have < need) E.push(`${f}：今天是揭露日（${b.id}），帳本的 channels 有 ${need} 個地方要放 clue，今天的檔只有 ${have} 個 clue id`);
    const lb = asList(ledger && ledger.revealBeats && ledger.revealBeats.list).find(x => x && x.id === b.id);
    if (lb && !(lb.status === "revealed" && lb.revealedOn === p.date && asList(lb.clues).length)) E.push(`帳本 revealBeats「${b.id}」還沒改成 revealed（revealedOn 要是 ${p.date}、clues 要填）：跑 npm run ledger -- reveal ${b.id}`);
  }
  E.push(...extendIssues({ p, day, ledger })); // 延伸世界：今天排到的四問、收線
  E.push(...scriptIssues({ p, day, ledger })); // 規劃寫好的劇本
  { const X = ledger && ledger.extend && ledger.extend.weeks && ledger.extend.weeks[p.week], must = X && X.script && fixedLines(X.script[`d${n}`]); E.push(...ticIssues(p.week, day, must).map(e => `${f}：${e}`)); } // 同一招太多次（12-18）
  if (src !== undefined) E.push(...newsIssues({ p, srcText: src })); // 時事（src＝這週的靈感來源.md；沒傳就不查，測試用）
  // market 的白話版（排程說明 一之十）：原本只有 world:news 指令查，手寫 json 就繞過了
  if (src !== undefined && asList(day.market).length && p.date >= require("./week_check.cjs").MARKET_V2 && !require("../world/world_news.cjs").plainText(src, n)) E.push(`content/weeks/${p.week}/靈感來源.md 的「## d${n}」要有白話版：一則一行「- 白話（market 第 N 則）：…」`);
  // 週日：結局書、主線章節書、疑點簿 answer
  if (n === 7) {
    const books = asList(day.books);
    if (!books.some(b => b && b.ending) && !(wk && wk.continues)) E.push(`${f}：週日要有 "ending": true 的結局書（或在 week.json 寫 continues）`);
    if (!books.some(b => isMainBook(b, wk))) E.push(`${f}：週日要再放壹本主線章節書（line 用 main-sN；week.json 的 lines 要有那條 kind main 的線）`);
    if (!wk || typeof wk.answer !== "string" || !wk.answer.trim()) E.push(`${p.week}/week.json 週日要寫 answer（這週疑點簿的答案）`);
    if (p.unit && p.unit.which === 2) {
      const u = asList(ledger && ledger.main && ledger.main.units).find(x => x && x.id === p.unit.id);
      if (u && !u.written) E.push(`帳本 main.units「${u.id}」的 written 還沒填（回聲週週日要做這壹段的進展；ledger -- written）`);
    }
  }
  return E;
}

const run = (name, args) => { const r = spawnSync(process.execPath, args, { cwd: ROOT, encoding: "utf8" }); return summarize(name, r.status === null ? 1 : r.status, r.stdout, r.stderr); };

function formatReport(results) {
  const L = [], bad = results.filter(r => !r.ok), warn = results.reduce((n, r) => n + r.warnings.length, 0);
  results.forEach(r => L.push(`${r.ok ? "✓" : "✗"} ${r.name}${r.note ? "：" + r.note : ""}${r.warnings.length ? `（${r.warnings.length} 個警告）` : ""}`));
  const W = results.flatMap(r => r.warnings.map(w => `  警告 ${w}`));
  if (W.length) { L.push(""); L.push("警告（不擋，貼進 PR）："); L.push(...W.slice(0, 30)); if (W.length > 30) L.push(`  …還有 ${W.length - 30} 個`); }
  const E = results.flatMap(r => r.errors.map(e => `  ${r.name}：${e}`));
  if (E.length) { L.push(""); L.push("沒過的原因："); L.push(...E.slice(0, 30)); if (E.length > 30) L.push(`  …還有 ${E.length - 30} 個`); }
  L.push("");
  L.push(bad.length ? `✗ ${bad.length} 項沒過：照上面改到過，再跑壹次。` : `✓ 全部通過${warn ? `（${warn} 個警告要貼進 PR）` : ""}。接著寫日誌（npm run doc:new）、npm run ship。`);
  return L.join("\n");
}

function main() {
  const a = process.argv.slice(2), i = a.indexOf("--date"), results = [], strict = a.includes("--strict"), fix = a.includes("--fix");
  if (fix) { // 打包沒跟上就直接打（要放在檢查前面）
    if (!packFresh().ok) require("../pack/npc_pack.cjs").write();
    { const M = require("../pack/map_pack.cjs"); if (M.sync().length || !mapFresh().ok) M.write(); }
  }
  results.push(run("每週劇情、帳本、揭露節奏", ["tools/content/day/week_check.cjs", "--due"]));
  results.push(run("館內 NPC", ["tools/check/npc_check.cjs"]));
  const pf = packFresh(); results.push({ name: "NPC 名單打包", ok: pf.ok, warnings: [], errors: pf.ok ? [] : [pf.message], note: pf.ok ? pf.message : "" });
  { const mf = mapFresh(); results.push({ name: "館外地圖打包", ok: mf.ok, warnings: [], errors: mf.ok ? [] : [mf.message], note: mf.ok ? mf.message : "" }); }
  results.push(run("故事設定追蹤表（content/story/registry.json）", ["tools/content/day/registry_check.cjs", "--due"]));
  results.push(run("追梗：線索有主、收線要有看懂、看懂拿得到（npm run story:threads）", ["tools/content/story/thread_check.cjs", "--strict", "--due"]));
  results.push(run("線的總表：斷線、太久沒出現、過期沒收（npm run story:board，提醒）", ["tools/content/story/story_board.cjs", "--warn"]));
  results.push(run("禁書、看懂、劇本的試讀和出處（read_check）", ["tools/content/story/read_check.cjs"]));
  results.push(run("同一句話一週不超過三天（repeat_check）", ["tools/content/day/repeat_check.cjs"]));
  results.push(run("世界設定和劇本格式（canon_check）", ["tools/content/world/canon_check.cjs"]));
  results.push(run("維護日誌", ["tools/check/log_check.cjs"]));
  results.push(run("預約公告和工作流程", ["tools/content/discord/announce.cjs", "--check"]));
  results.push(run("趣味節日清單（今日冷知識）", ["test/story/funday.test.cjs"]));
  try { // 今天的檔缺什麼：只提醒
    const { planDay, gatherFor } = require("./day_plan.cjs"), { load } = require("../../../test/load_shared.cjs"), G = load();
    const date = i >= 0 ? a[i + 1] : writeDay(), p = planDay(gatherFor(date, G)), g = p.dayGaps, W = [];
    if (!p.paused && g) {
      if (!g.clue) W.push(`${p.dayFile}：今天還沒有任何 clue（每天至少壹條，書、房間、今日特展）`);
      if (!g.market && !p.market.weekend) W.push(`${p.dayFile}：沒有 market（世界股市新聞 3 則；沒有合適的可以不寫，要在 PR 說明）`);
      if (!g.svg) W.push(`${p.dayFile}：今日特展沒有用 svg 畫的新圖（每天至少 1～2 幅）`);
      if (g.ending === false) W.push(`${p.dayFile}：週日要有 "ending": true 的結局書`);
      if (p.beat.kind === "揭露週" && p.isBeatDay && !g.clue) W.push("今天是揭露日，但沒有 clue：揭露要放進書、房間或今日特展");
    }
    if (!p.paused && date > CARRY_FROM) { const y = prevDay(G, date); if (!carryOf(gatherFor(date, G).ledger, y.week, y.n)) W.push(`昨天（${y.week} d${y.n}）沒有 carry：今天開工少了「昨天留的」，看昨天的 dN.json 補回來`); }
    if (!p.paused && !p.isMonday && !p.weekJsonExists) W.push(`${p.week} 沒有 week.json：週一沒寫成？先補週包或走備用週`);
    if (!p.paused && !g && !p.dayExists) W.push(`${p.dayFile} 還沒寫（這項檢查只在今天的檔存在時才看內容）`);
    results.push({ name: "今天的檔（提醒）", ok: true, warnings: W, errors: [], note: W.length ? "" : "每天該有的都有" });
  } catch (e) { results.push({ name: "今天的檔（提醒）", ok: true, warnings: [`讀不到今天的計畫：${e.message}`], errors: [], note: "" }); }
  try { // 原味（決定 0192）：今天有沒有佩佩的東西、週三館藏日、週日看整週。只提醒，警告會進 day:pr 的 PR 說明
    const { planDay, gatherFor } = require("./day_plan.cjs"), { load } = require("../../../test/load_shared.cjs"), { dayFlavor, flavorRow } = require("../story/flavor.cjs"), G = load();
    const date = i >= 0 ? a[i + 1] : writeDay(), ctx = gatherFor(date, G), p = planDay(ctx), pack = ctx.weeks[p.week] || {};
    const X = ctx.ledger && ctx.ledger.extend && ctx.ledger.extend.weeks && ctx.ledger.extend.weeks[p.week];
    const f = dayFlavor({ day: pack.days && pack.days[p.weekday] || null, weekDays: pack.days || {}, weekday: p.weekday, relic: (X && X.relic) || lineRelic(ctx.ledger, p.week) });
    results.push({ name: "原味（決定 0192，提醒）", ok: true, warnings: p.paused ? [] : f.warnings, errors: [], note: p.paused ? "暫停中" : flavorRow("今天", f.today) + "；" + flavorRow("這週到今天", f.week) });
  } catch (e) { results.push({ name: "原味（提醒）", ok: true, warnings: [`讀不到今天的檔：${e.message}`], errors: [], note: "" }); }
  if (strict) results.push(run("排程只動今天（舊的天、別週、定稿的劇本不能改）", ["tools/check/routine_guard.cjs"]));
  if (strict) { // 今天「一定要」的項目：缺了就擋
    try {
      const { planDay, gatherFor } = require("./day_plan.cjs"), { load } = require("../../../test/load_shared.cjs"), G = load();
      const date = i >= 0 ? a[i + 1] : writeDay(), ctx = gatherFor(date, G), p = planDay(ctx), pack = ctx.weeks[p.week];
      const E = strictIssues({ p, day: pack && pack.days && pack.days[p.weekday] || null, wk: pack && pack.week || null, ledger: ctx.ledger, opts: { allowNoMarket: a.includes("--allow-no-market"), allowNoMeme: a.includes("--allow-no-meme") }, src: readSrc(p.week) });
      results.push({ name: `今天（${date}）一定要有的（--strict）`, ok: !E.length, warnings: [], errors: E, note: p.paused ? "暫停中，不檢查" : E.length ? "" : "每天該有的都有" });
    } catch (e) { results.push({ name: "今天一定要有的（--strict）", ok: false, warnings: [], errors: [`讀不到今天的計畫：${e.message}`], note: "" }); }
  }
  console.log(formatReport(results));
  process.exitCode = results.some(r => !r.ok) ? 1 : 0;
}
if (require.main === module) main();
module.exports = { pepeMissing, scriptMissing, sameChoice, SCRIPT_FROM, summarize, packFresh, mapFresh, strictIssues, extendIssues, scriptIssues, newsIssues, readSrc, hasSanSpec, formatReport };
