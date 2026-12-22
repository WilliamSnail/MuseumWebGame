// ================================================================
//  地下重造（決定 0207）：收藏裡的佩佩變成小地圖上的隊員。長相的每壹樣都有用，力氣壓成 1～4。純函式，不改 P。
//  心情＝主要的本事；帽子＝壹趟用幾次的招；姿勢＝壹直有的小特點；顏色＝不怕什麼；稀有度＝力氣。
//  限定帽子（LIMITED_FX，決定 0085）的數字照舊讀，不另外寫壹份：
//    team（全隊強度 +）、fight 的 wizard／cheer → 招式「全隊鼓勁」；block、cap → 「擋壹下」；reroll、crown → 檢定沒過自動重擲；skill → 檢定 +；
//    sanCut、rest、firstSan、minPower 意思不變；home（館內的能力）跟地下無關，照舊
// ================================================================
import { COLOR_POWER, LIMITED_FX, NUM } from "../core/config.js";

export const CREW_POWER = { 失敗作: 1, 普通: 1, 稀有: 2, 超稀有: 3, 傳說級稀有: 4, 不可名狀: 4 };
export const CREW_MOOD = { 生氣: "heavy", 傷心: "calm", 虔誠: "calm", 開心: "cheer", 微醺: "sway", "俄國8+9": "steady" };
export const CREW_POSE = { 坐著: "sit", 躺平: "rest", 比讚: "thumb", 斯拉夫蹲: "squat", 倒立: "climb" };
export const CREW_COLOR = { 紅: "warm", 綠: "swim", 黃: "glow", 黑: "dark" };
export const CREW_HAT = { 棒球帽: { cap: 1 }, 皇冠: { reroll: 1 }, 觸手帽: { tentacle: 1 }, 巫師帽: { rally: 1, rallyN: 2 }, 毛帽: { rest: 1 }, 紳士帽: { skill: 10 } };

// 壹頂帽子的能力：{ cap 擋幾次, rally 鼓勁幾次, rallyN 每次多幾點, tentacle 大力推幾次, tentacleSan 要不要扣理智, reroll, skill, sanCut, rest, firstSan, squat, minPower, light }
export function crewHat(hat) {
  const o = { cap: 0, rally: 0, rallyN: 0, tentacle: 0, tentacleSan: true, reroll: 0, skill: 0, sanCut: 0, rest: 0, firstSan: 0, squat: 0, minPower: 0, light: 0, pinkN: 0 };
  Object.assign(o, CREW_HAT[hat] || {});
  const f = LIMITED_FX[hat]; if (!f) return o;
  const m = f.fight || {}, uses = m.uses || 1;
  o.skill = Math.max(o.skill, f.skill || 0); o.sanCut = f.sanCut || 0; o.rest = Math.max(o.rest, f.rest || 0); o.firstSan = f.firstSan || 0; o.minPower = f.minPower ? f.minPower + 1 : 0;
  o.cap = Math.max(o.cap, f.block || 0, m.move === "cap" ? uses : 0); o.reroll = Math.max(f.reroll || 0, m.move === "crown" ? uses : 0);
  const team = Math.ceil(Math.max(0, f.team || 0, (f.rainbow || 0) / 2) / 2), n = Math.max(team, m.move === "wizard" || m.move === "cheer" ? m.n || 1 : 0);
  if (n) { o.rally = m.move === "wizard" || m.move === "cheer" ? uses : 1; o.rallyN = Math.min(NUM.cellarBoard.rallyMax, n); }
  if (m.move === "tentacle") { o.tentacle = uses; o.tentacleSan = !m.noSan; }
  if (m.move === "squat") o.squat = 1;
  if (m.move === "beanie") o.rest = Math.max(o.rest, m.n || 1);
  if (f.teamIfColor) o.pinkN = f.teamIfColor[1];
  if (hat === "礦工帽") o.light = 1;
  return o;
}
const crewColor = c => CREW_COLOR[c] || (COLOR_POWER[c] || c === "虹彩" || c === "夜市金" ? "sturdy" : null);
// 壹隻佩佩 → 隊員的資料（還沒放上地圖）。it ＝ { key, pick, perfect }
export function crewUnit(it) {
  const p = it.pick || {}, B = NUM.cellarBoard, hat = crewHat(p.帽子), color = crewColor(p.顏色);
  const pw = Math.min(B.powerMax, Math.max(hat.minPower, CREW_POWER[p.稀有度] || 1));
  const hp = B.hp + (it.perfect ? B.fx.perfect : 0) + (color === "sturdy" ? B.fx.sturdy : 0);
  return { key: it.key, kind: "pepe", look: p, pw, hp, hpMax: hp, mv: B.walk + (CREW_MOOD[p.心情] === "sway" ? B.fx.sway : 0), mood: p.心情, gift: CREW_MOOD[p.心情] || null, pose: CREW_POSE[p.姿勢] || null, color, pink: p.顏色 === "粉",
    unseen: p.稀有度 === "失敗作", light: (color === "glow" ? 1 : 0) + hat.light, hat, left: { cap: hat.cap, rally: hat.rally, tentacle: hat.tentacle, reroll: hat.reroll, squat: hat.squat + (p.姿勢 === "斯拉夫蹲" ? 1 : 0) } };
}
// 參觀者自己的本事（力氣大、沒力氣、搬運手套）：加在帶的隊員裡力氣最大的那隻；最少 1、最多 powerMax（已經滿的就換下壹隻）
export function crewBoost(crew, n) {
  const max = NUM.cellarBoard.powerMax, can = crew.filter(u => (n > 0 ? u.pw < max : u.pw > 1)); if (!n || !can.length) return crew;
  const top = can.reduce((a, u) => (u.pw > a.pw ? u : a)); top.pw = Math.max(1, Math.min(max, top.pw + n)); return crew;
}
// 角色：選隊員的時候先看這個（心情決定）。icon 是動作圖示的名字
export const CREW_ROLE = { heavy: { name: "推手", icon: "push" }, calm: { name: "安撫", icon: "calm" }, cheer: { name: "鼓舞", icon: "cheer" }, sway: { name: "腳快", icon: "walk" }, steady: { name: "站穩", icon: "cap" }, none: { name: "幫手", icon: "push" } };
// 叫牠什麼：選隊員和場上用同壹個叫法（「生氣的紅佩佩」→「紅」；自己取過名字的用名字）
export const crewCall = (title, nm) => nm || String(title || "").split("佩佩").join("").split("的").pop();
export const crewRole = u => CREW_ROLE[u.gift] || CREW_ROLE.none;
// 每個選項在地下會什麼：說明只寫這壹份（翊文 12-22：「這些在手作彷也會更新嗎，本來就是自動連動的才對吧?」）。
//   選隊員、手作坊（systems.js 的 cellarPartFx）、抽屜都讀這裡；數字讀 NUM.cellarBoard.fx 和 crewHat，跟規則算的同壹份，不要在畫面另外寫。
//   回傳 [{ from 哪壹類, name 名字, say 會什麼（短，壹行放得下）, word 小圖下面寫的詞, n 壹趟幾次（0 ＝壹直有） }]
export function crewPartFx(cat, name) {
  const X = NUM.cellarBoard.fx, out = [], add = (nm, say, word, n = 0) => out.push({ from: cat, name: nm, say, word: word || nm, n });
  if (cat === "心情") { const g = CREW_MOOD[name], say = { heavy: `推多 ${X.heavy}，撞得動大的`, calm: "牠下壹招變輕", cheer: "隊友再做壹件事", sway: `每回合多走 ${X.sway} 格`, steady: `第壹下少痛 ${X.steady}` }[g]; if (g) add(CREW_ROLE[g].name, say); }
  if (cat === "姿勢") { const l = { sit: [`沒走路少痛 ${X.sit}`, "坐著少痛"], rest: [`過場後理智回 ${NUM.cellarBoard.restSan}`, "回理智"], thumb: [`旁邊推多${X.thumb}少痛${X.thumbGuard}`, "幫旁邊推"], squat: ["撐住不倒", "撐得住", 1], climb: [`爬${X.climb}階，下推加倍`, "爬得高"] }[CREW_POSE[name]]; if (l) add(name, ...l); }
  if (cat === "顏色") { const c = crewColor(name), l = { warm: [`燈邊推多 ${X.warm}`, "燈邊推多"], swim: ["走水不會慢", "走水不慢"], glow: ["自己會發亮", "會發亮"], dark: ["暗處不掉理智", "不怕暗"] }[c]; if (l) add(name, ...l); if (c === "sturdy") add("很壯", `體力多 ${X.sturdy}`); }
  if (cat === "稀有度") { add("力氣", String(CREW_POWER[name] || 1), `力氣 ${CREW_POWER[name] || 1}`); if (name === "失敗作") add("失敗作", "不會先被盯上", "不被注意"); }
  if (cat === "帽子") {
    const h = crewHat(name); if (h.cap) add("擋壹下", "替隊友擋掉", "", h.cap); if (h.rally) add("全隊鼓勁", `兩回合推多 ${h.rallyN}`, "", h.rally); if (h.tentacle) add("大力推", h.tentacleSan ? "推兩倍撞退，扣理智" : "推兩倍，撞退", "", h.tentacle); if (h.reroll) add("重擲", "檢定沒過再擲", "", h.reroll);
    if (h.skill) add("會說話", `檢定 +${h.skill}`); if (h.sanCut) add("沉得住氣", `理智少掉 ${h.sanCut}`); if (h.rest) add("歇口氣", `過場後理智回 ${h.rest}`, "回理智"); if (h.squat) add("撐住", "撐住不倒", "撐得住", h.squat); if (h.light) add("頭燈", "自己會發亮", "會發亮"); if (h.pinkN) add("粉紅隊長", `粉紅的推多 ${h.pinkN}`); if (h.minPower) add("有底", `力氣至少 ${h.minPower}`);
  }
  return out;
}
// 這隻會的，壹樣壹列。力氣另外畫成格子，不寫在這裡
export function crewTraits(it) {
  const p = it.pick || {}, out = ["心情", "姿勢", "顏色", "稀有度", "帽子"].flatMap(c => crewPartFx(c, p[c])).filter(t => t.name !== "力氣");
  if (it.perfect) out.push({ from: "完美", name: "完美", say: `體力多 ${NUM.cellarBoard.fx.perfect}`, word: "體力 +" + NUM.cellarBoard.fx.perfect, n: 0 }); return out;
}
// 小圖下面寫的兩個詞：帽子的招先寫，再來是顏色、姿勢（角色另外有圖示，不重複寫）
const CREW_WORD_ORDER = ["帽子", "顏色", "姿勢", "稀有度", "完美"];
export function crewWords(it, n = 2) { const l = crewTraits(it); return [...new Set(CREW_WORD_ORDER.flatMap(c => l.filter(t => t.from === c).map(t => t.word)))].slice(0, n); }
// 換上去差在哪：a 換成 b，力氣差多少、多了什麼、少了什麼
export function crewDiff(a, b) { const w = it => (it ? [...new Set([crewRole(crewUnit(it)).name].concat(crewWords(it, 9)).map(t => (t === "會發亮" ? "不怕暗" : t)))] : []), x = w(a), y = w(b); return { power: crewUnit(b).pw - (a ? crewUnit(a).pw : 0), plus: y.filter(v => !x.includes(v)), minus: x.filter(v => !y.includes(v)) }; }
export const crewLines = it => [`力氣 ${crewUnit(it).pw}`].concat(crewTraits(it).map(t => `${t.name}：${t.say}${t.n ? `，壹趟 ${t.n} 次` : ""}`));
// 這幾隻合起來：力氣加總、有沒有撞得動大的、會安撫、會鼓舞、招有幾個；缺的列在 miss
export function crewCover(us) {
  const B = NUM.cellarBoard, tricks = us.reduce((n, u) => n + Object.values(u.left).reduce((a, v) => a + v, 0), 0), o = { power: us.reduce((n, u) => n + u.pw, 0), big: us.some(u => u.gift === "heavy" || u.pw >= B.bumpBig), calm: us.some(u => u.gift === "calm"), cheer: us.some(u => u.gift === "cheer"), tricks };
  o.miss = [["big", "撞得動大的"], ["calm", "會安撫的"], ["cheer", "會鼓舞的"]].filter(([k]) => !o[k]).map(x => x[1]); return o;
}
// 這壹場適合帶誰：needs 是 scene.js 的 scNeeds；回傳壹句原因，不特別適合就是空字串
export function crewFit(u, needs) { const has = k => needs.some(n => n.k === k); return has("water") && u.color === "swim" ? "走水裡不會慢" : has("dark") && (u.color === "dark" || u.light > 0) ? "不怕暗" : has("high") && u.pose === "climb" ? "爬得上高處" : has("mark") && u.gift === "calm" ? "塗得掉牠記的" : ""; }
// 選隊員的篩選（翊文 12-22：「如何Filter等等的也有想到嗎」；參考收藏抽屜 web/src/core/ui_strip.js 改的）：照「會什麼」分，不用記哪頂帽子有什麼招。
//   同壹組選好幾個＝其中壹個就算；不同組要都符合。x ＝ { u 隊員, fit 適合這場的原因, last 上次帶過 }
export const CREW_TAGS = [
  { id: "fit", group: "這壹場", name: "★ 適合這場", on: x => !!x.fit }, { id: "last", group: "這壹場", name: "上次帶過", on: x => !!x.last },
  { id: "rally", group: "帽子的招", name: "全隊鼓勁", on: x => x.u.left.rally > 0 }, { id: "cap", group: "帽子的招", name: "擋壹下", on: x => x.u.left.cap > 0 }, { id: "big", group: "帽子的招", name: "大力推", on: x => x.u.left.tentacle > 0 }, { id: "reroll", group: "帽子的招", name: "重擲", on: x => x.u.left.reroll > 0 }, { id: "skill", group: "帽子的招", name: "檢定加成", on: x => x.u.hat.skill > 0 },
  { id: "dark", group: "本事", name: "不怕暗", on: x => x.u.color === "dark" || x.u.light > 0 }, { id: "swim", group: "本事", name: "走水不慢", on: x => x.u.color === "swim" }, { id: "climb", group: "本事", name: "爬得高", on: x => x.u.pose === "climb" }, { id: "squat", group: "本事", name: "撐得住", on: x => x.u.left.squat > 0 }, { id: "thumb", group: "本事", name: "幫旁邊推", on: x => x.u.pose === "thumb" },
  { id: "p4", group: "力氣", name: "力氣 4", on: x => x.u.pw === 4 }, { id: "p3", group: "力氣", name: "力氣 3", on: x => x.u.pw === 3 }, { id: "p2", group: "力氣", name: "力氣 2", on: x => x.u.pw === 2 }, { id: "p1", group: "力氣", name: "力氣 1", on: x => x.u.pw === 1 },
];
export const crewMatch = (x, picks) => { const by = {}; CREW_TAGS.filter(t => picks.includes(t.id)).forEach(t => (by[t.group] = by[t.group] || []).push(t)); return Object.values(by).every(l => l.some(t => t.on(x))); };
// 每個選項現在還有幾隻（照其他組已經選的算）：0 隻的不給按，才不會選完才發現什麼都沒有
export const crewCounts = (list, picks) => Object.fromEntries(CREW_TAGS.map(t => { const rest = picks.filter(p => CREW_TAGS.find(q => q.id === p).group !== t.group); return [t.id, list.filter(x => t.on(x) && crewMatch(x, rest)).length]; }));
