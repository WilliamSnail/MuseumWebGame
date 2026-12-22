// 選過的事，後面讀得到（byChoice）的檢查（12-22；格式 content/README.md「照自己選過的換字」；遊戲這邊在 shared/story/choice.js）
// week_check.cjs 用：choiceShape 查寫法，choiceRuns 把內容攤成每個版本（字數、禁用字、壹、必寫句那些檢查每個版本都跑一遍）
"use strict";
const OPT = o => Object.keys(o).filter(k => k !== "from"), PER_DAY = 2;
// 這幾個地方不能換字（寫原因）
const NOT_HERE = { board: "公佈欄會被轉發，大家要看到一樣的", voteBoard: "公佈欄會被轉發，大家要看到一樣的", title: "標題要一樣，別的地方會提到", casino: "賭場是大家一起看的", market: "財經是大家一起看的", policy: "政策是大家一起投的", real: "Discord 會發", cellarScene: "地下的場景不會照選擇換字" };
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v), list = v => (Array.isArray(v) ? v : []);
// 能指的來源：看懂的（有 choice）→ yes／no；幕（有 record 的問題）→ 按鈕上的字。回傳 { id: { date, keys } }
function sources(files) {
  const out = {};
  for (const f of Object.keys(files).sort()) { const d = files[f]; if (!isObj(d) || typeof d.date !== "string") continue;
    list(d.understand).forEach(u => { if (isObj(u) && typeof u.id === "string") out[u.id] = isObj(u.choice) ? { date: d.date, keys: ["yes", "no"] } : { date: d.date, keys: null, why: "這件看懂的事沒有 choice，沒得選" }; });
    const s = d.scene; if (isObj(s) && typeof s.id === "string") { const b = list(s.beats).find(x => isObj(x) && x.ask && x.record === true); out[s.id] = b ? { date: d.date, keys: list(b.ask).map(o => o && o.label).filter(Boolean) } : { date: d.date, keys: null, why: "那一幕的問題沒有寫 record，按了哪個不會記，事後也補不回來" }; } }
  return out;
}
function choiceShape(files, G) {
  const errors = [], src = sources(files), seen = {}, plain = new Set(); let has = false;
  const strings = v => { if (typeof v === "string") plain.add(v); else if (v && typeof v === "object" && !G.isChoiceText(v)) Object.values(v).forEach(strings); };
  for (const f of Object.keys(files).sort()) {
    const spots = G.choiceSpots(files[f]); if (!spots.length) continue; has = true; const date = files[f].date;
    if (spots.length > PER_DAY) errors.push(`${f}：照選過的換字有 ${spots.length} 處，一天最多 ${PER_DAY} 處`);
    for (const s of spots) { const where = `${f} ${s.at}`, E = m => errors.push(`${where}：${m}`), part = s.at.split(".").find(k => NOT_HERE[k]); if (part) E(`這裡不能照選過的換字（${NOT_HERE[part]}）`);
      if (!s.text.trim()) E("預設句（text）要寫：沒選過的人看到的，要跟其他版一樣完整"); if (seen[s.text] && JSON.stringify(seen[s.text]) !== JSON.stringify(s.byChoice)) E("別的地方有一模一樣的預設句，換的字卻不同：改一個字"); seen[s.text] = s.byChoice;
      const from = s.byChoice.from, x = typeof from === "string" ? src[from] : null; if (!x) { E(`from「${from}」找不到（要是看懂的 u-… 或幕的 s-…）`); continue; } if (!x.keys) { E(`from「${from}」：${x.why}`); continue; }
      if (typeof date === "string" && !(x.date < date)) E(`from「${from}」是 ${x.date} 的，要比這天（${date}）早`);
      const miss = x.keys.filter(k => typeof s.byChoice[k] !== "string" || !s.byChoice[k].trim()), more = OPT(s.byChoice).filter(k => !x.keys.includes(k)); if (miss.length) E(`少了「${miss.join("、")}」的句子`); if (more.length) E(`「${more.join("、")}」不是那次的選項（要跟按鈕上的字一模一樣：${x.keys.join("、")}）`); }
  }
  if (has) { Object.keys(files).forEach(f => strings(files[f])); Object.keys(seen).filter(t => plain.has(t)).forEach(t => errors.push(`「${t.slice(0, 14)}…」別的地方也有一模一樣的句子，那裡也會被換掉：改一個字`)); }
  return { has, errors };
}
// 每個版本一份檔（第一份是預設）
function choiceRuns(files, G) {
  const all = Object.fromEntries(Object.entries(files).map(([f, d]) => [f, G.choiceVersions(d)])), n = Math.max(1, ...Object.values(all).map(v => v.length));
  return Array.from({ length: n }, (_, i) => Object.fromEntries(Object.entries(all).map(([f, v]) => [f, v[Math.min(i, v.length - 1)]])));
}
module.exports = { choiceShape, choiceRuns, sources, NOT_HERE, PER_DAY };
