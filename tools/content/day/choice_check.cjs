// 選過的事，後面讀得到（byChoice）的檢查（12-22；格式 content/README.md「照自己選過的換字」；遊戲這邊在 shared/story/choice.js）
// 玩家自己打的短字 {petName}（shared/story/pet_name.js）也在這裡查：開始那天的 petName 欄（petDay）、記號不能早於那天、不能放在大家一起看的地方
// week_check.cjs 用：choiceShape 查寫法，choiceRuns 把內容攤成每個版本（字數、禁用字、壹、必寫句那些檢查每個版本都跑一遍）
"use strict";
const OPT = o => Object.keys(o).filter(k => k !== "from"), PER_DAY = 2;
// 這幾個地方不能換字（寫原因）
const NOT_HERE = { board: "公佈欄會被轉發，大家要看到一樣的", voteBoard: "公佈欄會被轉發，大家要看到一樣的", title: "標題要一樣，別的地方會提到", casino: "賭場是大家一起看的", market: "財經是大家一起看的", policy: "政策是大家一起投的", real: "Discord 會發", summary: "Discord 會發", usTalk: "Discord 會發", says: "Discord 會發", cellarScene: "地下的場景不會照選擇換字" };
// 只有這些地方印出來的時候會換字（畫面走 pickText／ptNode）。別的地方（按鈕、任務、標題、線索從哪來）直接印預設句，寫了也沒用，所以擋。畫面多接壹處，這裡才多壹處
const CAN = /^(recap|answer|anomaly\.text\.\d+|weekly\.\d+\.words|books\.\d+\.pages\.\d+|show\.intro|show\.works\.\d+\.lines\.\d+|(adds\.\d+|anomaly\.room)\.(intro|lines\.\d+|choices\.\d+\.(success|fail)\.text)|understand\.\d+\.(text|successAside|failAside|hint|keep\.text|choice\.ask|choice\.(yes|no)\.after)|scene\.beats\.\d+\.(text|ask\.\d+\.(again|after))|petName\.after\.\d+)(\.text|\.byChoice\..+)?$/;
const CAN_SAY = "這裡的字不會照人換。能寫的地方：前情、書的一頁、特展的說明和畫的句子、房間的字和選完的結果、看懂的句子、幕的句子";
const whyNot = at => { const part = at.split(".").find(k => NOT_HERE[k]); return part ? NOT_HERE[part] : CAN.test(at) ? "" : CAN_SAY; };
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v), list = v => (Array.isArray(v) ? v : []);
// 能指的來源：看懂的（有 choice）→ yes／no；幕（有 record 的問題）→ 按鈕上的字。回傳 { id: { date, keys } }
function sources(files) {
  const out = {};
  for (const f of Object.keys(files).sort()) { const d = files[f]; if (!isObj(d) || typeof d.date !== "string") continue;
    list(d.understand).forEach(u => { if (isObj(u) && typeof u.id === "string") out[u.id] = isObj(u.choice) ? { date: d.date, keys: ["yes", "no"] } : { date: d.date, keys: null, why: "這件看懂的事沒有 choice，沒得選" }; });
    const s = d.scene; if (isObj(s) && typeof s.id === "string") { const b = list(s.beats).find(x => isObj(x) && x.ask && x.record === true); out[s.id] = b ? { date: d.date, keys: list(b.ask).map(o => o && o.label).filter(Boolean) } : { date: d.date, keys: null, why: "那一幕的問題沒有寫 record，按了哪個不會記，事後也補不回來" }; } }
  return out;
}
// 開始那天的 petName 欄：按鈕和小字。text 是 week_check 查畫面字的函式
const PET_KEYS = { btn: 8, note: 20, ok: 8, back: 8 };
function petDay(d, where, E, text, spare, seen) {
  const p = d.petName, w = where + ".petName"; if (p === undefined) return; if (seen.petName) E(w, `${seen.petName} 已經寫過，整個遊戲只能有一天開始`); else seen.petName = where; if (spare) return E(w, "備用週不能寫（不知道會在哪一天用到）"); if (!isObj(p)) return E(w, "要是 { btn, note, ok, back, after }");
  Object.keys(p).filter(k => !PET_KEYS[k] && k !== "after").forEach(k => E(w, `不認得「${k}」（只能 btn、note、ok、back、after）`)); Object.keys(PET_KEYS).forEach(k => text(w + "." + k, p[k], PET_KEYS[k]));
  if (!Array.isArray(p.after) || !p.after.length || p.after.length > 3) E(w + ".after", "打完以後才看得到的句子，要 1～3 句"); else p.after.forEach((s, i) => text(`${w}.after[${i}]`, s, 60));
}
// 一份檔裡哪些地方有記號：[{ at, text }]
const marks = (v, G, at = "", out = []) => { if (typeof v === "string") { if (v.includes(G.PET_MARK)) out.push({ at, text: v }); } else if (v && typeof v === "object") for (const k of Object.keys(v)) marks(v[k], G, at ? at + "." + k : k, out); return out; };
function petShape(files, G) {
  const errors = [], names = Object.keys(files).sort(), opens = names.filter(f => isObj(files[f]) && isObj(files[f].petName)), from = opens.length ? files[opens[0]].date : ""; let has = false;
  for (const f of names) for (const m of marks(files[f], G)) { has = true; const when = files[f].date || files[f].start, bad = /(^|\/)week\.json$/.test(f) ? "週的設定大家看到的要一樣" : whyNot(m.at), E = s => errors.push(`${f} ${m.at}：${s}`);
    if (bad) { E(`這裡不能寫 ${G.PET_MARK}（${bad}）`); continue; } if (typeof when !== "string") E(`備用的內容不能寫 ${G.PET_MARK}（不知道會在哪一天用到）`); else if (!from) E(`還沒有哪一天寫 petName 欄，玩家沒地方打字，不能用 ${G.PET_MARK}`); else if (when < from) E(`${G.PET_MARK} 要到 ${from} 才能用（那天才開始打字）`); }
  return { has, errors, from };
}
function choiceShape(files, G) {
  const pet = petShape(files, G), errors = pet.errors, src = sources(files), seen = {}, plain = new Set(), bare = new Set(); let has = pet.has; if (pet.from) src[G.PET_FROM] = { date: pet.from, keys: [G.PET_NAMED], same: true };
  const strings = v => { if (typeof v === "string") { plain.add(G.petFill(v)); if (!v.includes(G.PET_MARK)) bare.add(v); } else if (v && typeof v === "object" && !G.isChoiceText(v)) Object.values(v).forEach(strings); };
  for (const f of Object.keys(files).sort()) {
    const spots = G.choiceSpots(files[f]); if (!spots.length) continue; has = true; const date = files[f].date;
    if (spots.length > PER_DAY) errors.push(`${f}：照選過的換字有 ${spots.length} 處，一天最多 ${PER_DAY} 處`);
    for (const s of spots) { const where = `${f} ${s.at}`, E = m => errors.push(`${where}：${m}`), bad = whyNot(s.at); if (bad) E(`這裡不能照選過的換字（${bad}）`);
      if (!s.text.trim()) E("預設句（text）要寫：沒選過的人看到的，要跟其他版一樣完整"); const flat = G.petFill(s.text); if (seen[flat] && JSON.stringify(seen[flat]) !== JSON.stringify(s.byChoice)) E("別的地方有一模一樣的預設句，換的字卻不同：改一個字"); seen[flat] = s.byChoice;
      const from = s.byChoice.from, x = typeof from === "string" ? src[from] : null; if (!x) { E(`from「${from}」找不到（要是看懂的 u-…、幕的 s-…，或 petName）`); continue; } if (!x.keys) { E(`from「${from}」：${x.why}`); continue; }
      if (typeof date === "string" && !(x.date < date || (x.same && x.date === date))) E(`from「${from}」是 ${x.date} 的，要比這天（${date}）早`);
      const miss = x.keys.filter(k => typeof s.byChoice[k] !== "string" || !s.byChoice[k].trim()), more = OPT(s.byChoice).filter(k => !x.keys.includes(k)); if (miss.length) E(`少了「${miss.join("、")}」的句子`); if (more.length) E(`「${more.join("、")}」不是那次的選項（要跟按鈕上的字一模一樣：${x.keys.join("、")}）`); }
  }
  if (has) { Object.keys(files).forEach(f => strings(files[f])); Object.keys(seen).filter(t => plain.has(t)).forEach(t => errors.push(`「${t.slice(0, 14)}…」別的地方也有一模一樣的句子，那裡也會被換掉：改一個字`));
    for (const f of Object.keys(files).sort()) marks(files[f], G).filter(m => bare.has(G.petFill(m.text))).forEach(m => errors.push(`${f} ${m.at}：換成「${G.PET_NONE}」以後，跟別的地方一句沒有記號的一模一樣，那句也會被換掉：改一個字`)); }
  return { has, errors };
}
// 每個版本一份檔（第一份是預設）
function choiceRuns(files, G) {
  const all = Object.fromEntries(Object.entries(files).map(([f, d]) => [f, G.choiceVersions(d)])), n = Math.max(1, ...Object.values(all).map(v => v.length));
  return Array.from({ length: n }, (_, i) => Object.fromEntries(Object.entries(all).map(([f, v]) => [f, v[Math.min(i, v.length - 1)]])));
}
module.exports = { petDay, petShape, choiceShape, choiceRuns, sources, NOT_HERE, PER_DAY };
