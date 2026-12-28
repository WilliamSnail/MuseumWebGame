// 每日檔、週包裡的地下（決定 0207 第三步）：week_check 叫這支，一個地方管。
//   dayScene(G, d, day)     d.cellarScene、d.cellarRoom 的問題（格式、待寫、必寫句漏抄）；day 像 "2026-W53/d1"
//   fetchTask(G, t, d, wk)  任務「去地下找東西」指得對不對：走得到、不用打贏、不在暗處，大家今天都做得到（翊文 12-22）
//   weekCellar(G, wk, days) week.json 的 cellarWeek、整週：同一天只變一樣、跟書對得上
// 回傳 { bad: 要擋的, warn: 只提醒的 }
const S = require("./scene.cjs");
const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);

function dayScene(G, d, day = "") {
  const bad = [], warn = [];
  for (const key of ["cellarScene", "cellarRoom"]) { // cellarRoom：劇情場景那天另外放的機關房（決定 0296），不用抄必寫句
    const sc = d[key]; if (sc === undefined) continue; if (!isObj(sc)) { bad.push(`${key} 要是一個物件（npm run scene -- new 產生骨架）`); continue; }
    const left = S.todos(sc); if (left.length) bad.push(`${key} 還有 ${left.length} 處沒填：${left.slice(0, 5).join("、")}`); else G.scCheck(sc).forEach(m => bad.push(`${key}：` + m));
    if (key === "cellarScene" && /^\d{4}-W\d{2}\/d[1-7]$/.test(day)) S.mustMissing(sc, day).forEach(x => (d.adds || []).some(r => JSON.stringify(r).includes(x)) || bad.push(`cellarScene 少了今天的必寫句（要照抄）：${x}`));
    [].concat(sc, sc.put || [], sc.ways || []).filter(x => isObj(x) && x.clue !== undefined).forEach(x => bad.push(`${key} 的「${x.look || x.id || x.title || ""}」寫了 clue，遊戲不會記：clue 只能放書、房間、今日特展的畫`));
  }
  return { bad, warn };
}
function fetchTask(G, t, d, wk) {
  const bad = [], sc = d.cellarScene, w = wk && wk.cellarWeek && wk.cellarWeek.thing;
  if (t.at === "thing") { if (!w) bad.push("at 寫 thing，可是 week.json 沒有 cellarWeek.thing"); return { bad, warn: [] }; }
  const x = isObj(sc) && (sc.put || []).find(p => p.id === t.at); if (!x) return { bad: [`at「${t.at}」不在今天的 cellarScene 裡（寫 put 的 id，或寫 thing 指這週那樣東西）`], warn: [] };
  if (x.foe) bad.push(`「${t.at}」是怪物：任務只能叫人去找東西，不能叫人去打贏`); if (x.low) bad.push(`「${t.at}」理智低才看得到：大家今天都要做得到`); if (!x.look) bad.push(`「${t.at}」要寫 look（任務上會寫「去地下找…」）`);
  if (Array.isArray(x.at) && !G.scCheck(sc).length) { const s = G.scOpen(sc, { players: [], crew: [], seed: 1 }); if (!G.bdLit(Object.assign({}, s, { units: [] }), x.at[0], x.at[1])) bad.push(`「${x.look}」放在暗處：移到燈照得到的地方`); }
  return { bad, warn: [] };
}
function weekCellar(G, wk, days) {
  const bad = G.scWeekCheck(wk).concat(G.scWeekClash(wk, days)), warn = []; if (!days.some(d => d && d.cellarScene) && !(wk && wk.cellarWeek)) return { bad, warn };
  const k = G.scWeekLinks(days.filter(Boolean)); k.wrong.forEach(x => bad.push(`cellarScene 的 from「${x}」不是這週的書`)); if (k.n < k.need) warn.push(`地下跟書對得上 ${k.n} 次，建議至少 ${k.need} 次`);
  return { bad, warn };
}
module.exports = { dayScene, fetchTask, weekCellar };
