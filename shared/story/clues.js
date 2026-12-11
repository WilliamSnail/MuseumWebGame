// ================================================================
//  線索 → 你看懂了（每週劇情的神秘線；規則給網頁和伺服器共用，不碰 DOM）
//  內容怎麼寫：content/README.md「線索和看懂」；排程怎麼用：content/schedule/README.md 一之四
//    dN.json 裡，書、房間（adds）、今日特展的畫（show.works）可以加 "clue": "c-xxx"
//    dN.json 的 "understand": [{ id: "u-xxx", need: ["c-a", …], from, text, hint }]
//  存檔：P.clues = { 線索 id: 拿到的日期 }；看懂了的寫進 P.understood（跟《看懂的事》同壹本）
//  拿到線索：悄悄記，沒有任何提示。集齊壹組：回傳 understood 事件（畫面跳「你看懂了」）。不扣理智、不發作
//  線索從哪裡算「拿到」：書讀完、房間找到、今日特展的畫看過（都是 P.story 已經有的紀錄，所以舊資料也補得上）
//  舊週拿不到的（沒找到的房間、沒看的畫）不卡：need 只算「已經拿到」或「還拿得到」的
//  劇情遺物（11-28，翊文「要所有接下來的劇情都要往上」）：understand 可以寫 keep: { name, text, on }，讀懂那壹刻擲理智失敗（on 不寫或 "fail"）或壹定（on: "always"）就放進 P.keeps[讀懂 id] ＝ { day, name, text }。只是拿在身上看的，不影響數值
// ================================================================
import { NUM } from "../core/config.js";
import { addDays, applySan, isFree, sanCheck } from "../core/logic_base.js";
import { isoMonday, isoWeek, weekDayNo } from "./core.js";
import { storyState } from "./state.js";

const clObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const clList = v => Array.isArray(v) ? v : [];
const clStr = v => typeof v === "string" ? v : "";
export const KEEP_ON = ["fail", "always"];
const clKeep = k => (clObj(k) && clStr(k.name) && clStr(k.text) ? { name: k.name, text: k.text, on: KEEP_ON.includes(k.on) ? k.on : "fail" } : null);
export const CLUE_ID_RE = /^c-[a-z0-9]+(-[a-z0-9]+)*$/;
export const UNDERSTAND_LAYERS = ["物", "人", "規矩", "你"]; // 《看懂的事》的分類（11-22）：固定的條目在 systems_text.js、每日檔的 understand 都要寫 layer
export const UNDERSTAND_ID_RE = /^u-[a-z0-9]+(-[a-z0-9]+)*$/;

// 把 lib 裡「今天以前」的天整理成：sources（哪裡有線索）、defs（哪些看懂）。壞資料略過，不丟錯
let clCache = { lib: null, today: null, cat: null };
export function clueCatalog(lib, today) {
  if (clCache.lib === lib && clCache.today === today && clCache.cat) return clCache.cat;
  const cat = { sources: [], defs: [], weeks: {} };
  const weeks = lib && clObj(lib.weeks) ? lib.weeks : {};
  if (typeof today === "string") Object.keys(weeks).sort().forEach(label => {
    const monday = isoMonday(label), pack = weeks[label];
    if (!monday || !pack || !clObj(pack.days) || label < NUM.story.startWeek) return;
    // answer：這週的結論（11-16 翊文：「疑點簿每周完成後怎麼沒有個總結說所以到底怎麼了?」）。週日結局書寫完時排程寫進 week.json，**這週過完才給**（casebookView 判斷）
    if (monday <= today) cat.weeks[label] = { title: clStr(clObj(pack.week) && pack.week.title), question: clStr(clObj(pack.week) && pack.week.question), answer: clStr(clObj(pack.week) && pack.week.answer) };
    for (let n = 1; n <= 7; n++) {
      const d = pack.days[n], date = addDays(monday, n - 1);
      if (!clObj(d) || date > today) continue;
      const p = `${label}/`, at = { week: label, day: n, date };
      clList(d.books).forEach(b => { if (clObj(b) && clStr(b.clue) && clStr(b.id)) cat.sources.push(Object.assign({ clue: b.clue, kind: "book", sid: p + b.id, title: clStr(b.title) }, at)); });
      clList(d.adds).forEach(r => { if (clObj(r) && clStr(r.clue) && clStr(r.id)) cat.sources.push(Object.assign({ clue: r.clue, kind: "room", sid: "s:" + p + r.id, title: clStr(r.title) }, at)); });
      clList(d.show && d.show.works).forEach(w => { if (clObj(w) && clStr(w.clue) && clStr(w.id)) cat.sources.push(Object.assign({ clue: w.clue, kind: "work", sid: p + w.id, title: clStr(w.title) }, at)); });
      clList(d.understand).forEach(u => {
        if (!clObj(u) || !clStr(u.id) || !clStr(u.text) || !clList(u.need).length) return;
        cat.defs.push(Object.assign({ choice: clChoice(u.choice), id: u.id, need: clList(u.need).filter(c => clStr(c)), from: clStr(u.from), text: u.text, hint: clStr(u.hint), layer: clStr(u.layer), who: clStr(u.who), where: clStr(u.where), san: clStr(u.san), successAside: clStr(u.successAside), failAside: clStr(u.failAside), keep: clKeep(u.keep) }, at));
      });
    }
  });
  clCache = { lib, today, cat };
  return cat;
}

// 收尾的選擇（12-11，卷二「登記／不登記」）：understand 寫 choice: { ask, yes: { label, after }, no: { label, after } }。讀懂以後選一次，只記在自己存檔
function clChoice(c) {
  const side = s => (clObj(s) && clStr(s.label) && clStr(s.after) ? { label: s.label, after: s.after } : null);
  const yes = clObj(c) && side(c.yes), no = clObj(c) && side(c.no);
  return yes && no && clStr(c.ask) ? { ask: c.ask, yes, no } : null;
}
// 記下選擇：要先看懂那件事，選了不能改。回傳有沒有記
export function chooseUnderstood(P, id, pick, today) {
  if (!P || typeof P !== "object" || (pick !== "yes" && pick !== "no") || !clObj(P.understood) || !P.understood[id]) return false;
  if (!clObj(P.choices)) P.choices = {};
  if (P.choices[id]) return false;
  P.choices[id] = { pick, day: today };
  return true;
}

const clHeld = (P, id) => clObj(P.clues) && !!P.clues[id];
// 這個來源現在還拿不拿得到：書永遠讀得到（舊週的書補讀）；房間只有這週找得到；畫是當天的，或這週前幾天的（畫廊特展下面，決定 0060）
function clReachable(src, today) {
  if (src.kind === "book") return true;
  if (src.week !== isoWeek(today)) return false;
  if (src.kind === "room") return true;
  return src.date === today || src.day < weekDayNo(today);
}
function clGot(S, src) {
  if (src.kind === "book") return !!(S.books[src.sid] && S.books[src.sid].read);
  if (src.kind === "room") return !!S.spots[src.sid];
  return !!S.works[src.sid];
}
// 還拿得到的線索 id（集合）
function clReachSet(cat, today) {
  const set = new Set();
  cat.sources.forEach(s => { if (clReachable(s, today)) set.add(s.clue); });
  return set;
}

// 把 P.story 裡讀過、找到、看過的記進 P.clues（不重複、舊的日期不改）。回傳這次新拿到的線索 id
export function gatherClues(P, lib, today) {
  if (!clObj(P.clues)) P.clues = {};
  const S = storyState(P), got = [];
  clueCatalog(lib, today).sources.forEach(s => {
    if (!P.clues[s.clue] && clGot(S, s)) { P.clues[s.clue] = today; got.push(s.clue); }
  });
  return got;
}

// 撿到線索時那句很淡的話（翊文 11-10：「撿到線索時給一句很淡的話……不說是哪個謎」）。照線索 id 固定挑壹句，同壹條每次都壹樣
export const CLUE_WHISPERS = {
  book: ["這壹頁的字，你好像在哪裡看過。", "書合上了，有壹行還留在腦子裡。", "讀完了。你又回頭看了壹次那個數字。"],
  room: ["這個房間裡，有壹樣東西擺得太整齊了。", "走出來以後，你還記得牆角的那壹樣。"],
  work: ["這幅畫的角落，你多看了壹眼。", "畫裡有個地方，跟你記得的不太壹樣。"],
};
export function clueWhisper(kind, id) {
  const list = CLUE_WHISPERS[kind] || CLUE_WHISPERS.book;
  let n = 0;
  for (const ch of String(id)) n = (n * 31 + ch.codePointAt(0)) % 9973;
  return list[n % list.length];
}
// 記線索，回傳這次新撿到的：[{ clue, kind, title, text }]（text ＝那句很淡的話）。網頁在 clueSync 前面叫，有才提示
export function clueNew(P, lib, today) {
  if (!P || typeof P !== "object" || isFree(P) || typeof today !== "string") return [];
  try {
    const got = gatherClues(P, lib, today);
    if (!got.length) return [];
    const S = storyState(P), src = clueCatalog(lib, today).sources;
    return got.map(id => { const s = src.find(x => x.clue === id && clGot(S, x)) || { kind: "book", title: "" }; return { clue: id, kind: s.kind, title: s.title || "", text: clueWhisper(s.kind, id) }; });
  } catch (e) { return []; }
}
// 疑點簿要畫的（翊文 11-10：「只列開著的疑問和你已經撿到的線索出處……不解釋」）
//   weeks：[{ week, title, question, answer（這週的結論，過完的週才有）, now（是不是這週）, got: [{ sid, kind, title, day, date }], left（這週還拿得到、還沒撿的有幾個地方） }]，新的週在前
//   這週有疑點就列（就算還沒撿到）；以前的週要撿到過才列。near 跟《看懂的事》同壹份（還差幾條、提示）
export function casebookView(P, lib, today) {
  const out = { weeks: [], near: [] };
  if (!P || typeof P !== "object" || isFree(P) || typeof today !== "string") return out;
  try {
    const cat = clueCatalog(lib, today), S = storyState(P), cur = isoWeek(today), by = {};
    const weekOf = label => by[label] || (by[label] = Object.assign({ week: label, title: "", question: "" }, cat.weeks[label], { now: label === cur, got: [], left: 0 }, label === cur ? { answer: "" } : {})); // 這週的結論：這週還沒過完不給
    if (cat.weeks[cur] && cat.weeks[cur].question) weekOf(cur);
    const leftSeen = new Set(); // 這週還拿得到、還沒撿的（這週沒列出來就不算）
    cat.sources.forEach(s => {
      if (clHeld(P, s.clue)) {
        if (!clGot(S, s)) return; // 同壹條線索有好幾個出處：只列真的讀過、看過的
        const w = weekOf(s.week);
        if (!w.got.some(g => g.sid === s.sid)) w.got.push({ sid: s.sid, kind: s.kind, title: s.title, day: s.day, date: P.clues[s.clue] });
      } else if (s.week === cur && clReachable(s, today)) leftSeen.add(s.clue);
    });
    if (by[cur]) by[cur].left = leftSeen.size;
    out.weeks = Object.values(by).sort((a, b) => (a.week < b.week ? 1 : -1));
    out.near = understandView(P, lib, today).near;
  } catch (e) { /* 壞資料：畫空的 */ }
  return out;
}

// 每次 updateStatus 叫（網頁的 storyTick）：記線索、看有沒有集齊。回傳 understood 事件（沒有就是空陣列）
// 事件：{ type: "understood", id, from, text, hint, insp, n }。n ＝這幾週看懂了幾件
export function clueSync(P, lib, today) {
  if (!P || typeof P !== "object" || isFree(P) || typeof today !== "string") return [];
  try {
    gatherClues(P, lib, today);
    if (!clObj(P.understood)) P.understood = {};
    const cat = clueCatalog(lib, today), reach = clReachSet(cat, today), out = [];
    cat.defs.forEach(def => {
      if (P.understood[def.id]) return;
      if (!def.need.some(c => clHeld(P, c)) || !def.need.every(c => clHeld(P, c) || !reach.has(c))) return;
      P.understood[def.id] = today;
      if (clObj(P.visit)) { if (!clObj(P.visit.understood)) P.visit.understood = {}; P.visit.understood[def.id] = true; }
      const insp = Math.max(0, +NUM.story.understandInsp || 0);
      P.insp = (+P.insp || 0) + insp;
      // 讀懂那一刻的理智檢定（11-22，跟 UNDERSTAND_TEXT 的 san 同壹套）：每日檔的 understand 有 san 才擲，只在第壹次讀懂；成功不扣，失敗最多 NUM.story.understandSanMax
      let san = null;
      if (def.san) {
        const sc = sanCheck(P, def.san, "understand:" + def.id), loss = sc.success ? 0 : Math.min(sc.loss, NUM.story.understandSanMax), ev = applySan(P, loss, "understand:" + def.id);
        san = { success: sc.success, loss: ev.loss, aside: (sc.success ? def.successAside : def.failAside) || "", zero: ev.zero, roll: sc.roll.total };
      }
      let keep = null; // 劇情遺物：失敗才拿（或 on: always 壹定拿）；同壹件不重複放
      if (def.keep && (def.keep.on === "always" || (san && !san.success))) { if (!clObj(P.keeps)) P.keeps = {}; if (!P.keeps[def.id]) P.keeps[def.id] = { day: today, name: def.keep.name, text: def.keep.text }; keep = { name: def.keep.name, text: def.keep.text }; }
      out.push({ type: "understood", id: def.id, from: def.from, text: def.text, hint: def.hint, insp, n: cat.defs.filter(x => P.understood[x.id]).length, san, keep, choice: def.choice });
    });
    return out;
  } catch (e) { return []; }
}

// 《看懂的事》要畫的：done ＝已經看懂的（照日期排）、near ＝拿到壹部分、還差幾條（不給 text）。壹條都沒拿到的不列（不破梗）
export function understandView(P, lib, today) {
  const out = { done: [], near: [], keeps: [] };
  if (!P || typeof P !== "object" || typeof today !== "string") return out;
  try {
    if (clObj(P.keeps)) out.keeps = Object.keys(P.keeps).map(id => Object.assign({ id }, P.keeps[id])).filter(k => clStr(k.name) && clStr(k.text)).sort((a, b) => (clStr(a.day) < clStr(b.day) ? -1 : 1)); // 口袋裡的（劇情遺物）
    const cat = clueCatalog(lib, today), reach = clReachSet(cat, today);
    cat.defs.forEach(def => {
      if (clObj(P.understood) && P.understood[def.id]) { out.done.push({ id: def.id, from: def.from, text: def.text, date: P.understood[def.id], layer: def.layer, who: def.who, where: def.where, choice: def.choice, picked: clObj(P.choices) && P.choices[def.id] ? P.choices[def.id].pick : null }); return; }
      const have = def.need.filter(c => clHeld(P, c)).length, left = def.need.filter(c => !clHeld(P, c) && reach.has(c)).length;
      if (have > 0 && left > 0) out.near.push({ id: def.id, left, hint: def.hint });
    });
  } catch (e) { /* 壞資料：畫空的 */ }
  return out;
}
