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
// 壹隻佩佩 → 隊員的資料（還沒放上地圖）。it ＝ { key, pick, perfect }
export function crewUnit(it) {
  const p = it.pick || {}, B = NUM.cellarBoard, hat = crewHat(p.帽子), color = CREW_COLOR[p.顏色] || (COLOR_POWER[p.顏色] || p.顏色 === "虹彩" || p.顏色 === "夜市金" ? "sturdy" : null);
  const pw = Math.min(B.powerMax, Math.max(hat.minPower, CREW_POWER[p.稀有度] || 1));
  const hp = B.hp + (it.perfect ? 1 : 0) + (color === "sturdy" ? 1 : 0);
  return { key: it.key, kind: "pepe", look: p, pw, hp, hpMax: hp, mv: B.walk + (CREW_MOOD[p.心情] === "sway" ? 1 : 0), mood: p.心情, gift: CREW_MOOD[p.心情] || null, pose: CREW_POSE[p.姿勢] || null, color, pink: p.顏色 === "粉",
    unseen: p.稀有度 === "失敗作", light: (color === "glow" ? 1 : 0) + hat.light, hat, left: { cap: hat.cap, rally: hat.rally, tentacle: hat.tentacle, reroll: hat.reroll, squat: hat.squat + (p.姿勢 === "斯拉夫蹲" ? 1 : 0) } };
}
// 角色：選隊員的時候先看這個（心情決定）。icon 是動作圖示的名字
export const CREW_ROLE = { heavy: { name: "推手", icon: "push", say: "推多 1，大的也撞得動" }, calm: { name: "安撫", icon: "calm", say: "讓牠下壹招變輕" }, cheer: { name: "鼓舞", icon: "cheer", say: "讓隊友再做壹件事" }, sway: { name: "腳快", icon: "walk", say: "每回合多走壹格" }, steady: { name: "站穩", icon: "cap", say: "每回合第壹下少痛 1" }, none: { name: "幫手", icon: "push", say: "什麼都做壹點" } };
// 叫牠什麼：選隊員和場上用同壹個叫法（「生氣的紅佩佩」→「紅」；自己取過名字的用名字）
export const crewCall = (title, nm) => nm || String(title || "").split("佩佩").join("").split("的").pop();
export const crewRole = u => CREW_ROLE[u.gift] || CREW_ROLE.none;
// 這隻會的，壹樣壹塊：[{ name, say }]。手作坊、選隊員都讀這裡，說明才不會跟規則對不上（換隊員那頁排成小塊，不要接成壹長串：翊文 12-22「選腳色的介面也要重新完整規畫壹次」）
export function crewTraits(it) {
  const u = crewUnit(it), h = u.hat, out = [], add = (name, say) => out.push({ name, say }), r = crewRole(u); if (u.gift) add(r.name, r.say);
  const Z = { sit: ["坐著", "沒走路的回合少痛 1"], rest: ["躺平", "休息多回理智"], thumb: ["比讚", "旁邊的隊友推多 1"], squat: ["斯拉夫蹲", "壹趟壹次，撐住不倒"], climb: ["倒立", "高兩階也爬得上"] }[u.pose]; if (Z) add(...Z);
  const C = { warm: ["紅", "燈旁邊推多 1"], swim: ["綠", "走水裡不會慢"], glow: ["黃", "自己會亮壹點"], dark: ["黑", "在暗處不掉理智"], sturdy: ["很壯", "體力多 1"] }[u.color]; if (C) add(...C);
  if (u.unseen) add("失敗作", "牠們不會先注意到牠"); if (h.cap) add("擋壹下", `壹趟 ${h.cap} 次`); if (h.rally) add("全隊鼓勁", `大家推多 ${h.rallyN}，壹趟 ${h.rally} 次`);
  if (h.tentacle) add("大力推", `兩倍，壹趟 ${h.tentacle} 次${h.tentacleSan ? "，要付理智" : ""}`); if (h.reroll) add("重擲", `檢定沒過再擲，壹趟 ${h.reroll} 次`);
  if (h.skill) add("會說話", `檢定 +${h.skill}`); if (h.sanCut) add("沉得住氣", `掉理智時少掉 ${h.sanCut}`); if (h.rest) add("會休息", "休息多回理智"); if (h.squat) add("撐住", "壹趟壹次，撐住不倒"); if (h.light) add("頭燈", "自己會亮壹點"); if (h.pinkN) add("粉紅隊長", `粉紅的隊友推多 ${h.pinkN}`);
  if (it.perfect) add("完美", "體力多 1");
  return out;
}
// 小圖下面寫的兩個詞：帽子的招先寫，再來是顏色、姿勢（角色另外有圖示，不重複寫）
const CREW_WORD_LAST = ["坐著", "躺平", "比讚", "斯拉夫蹲", "倒立", "完美", "失敗作"], CREW_WORD = { 紅: "燈邊推多", 綠: "走水不慢", 黃: "會發亮", 黑: "不怕暗", 坐著: "坐著少痛", 躺平: "會休息", 比讚: "幫旁邊推", 斯拉夫蹲: "撐得住", 倒立: "爬得高", 完美: "體力 +1", 失敗作: "不被注意" };
export function crewWords(it, n = 2) { const role = crewRole(crewUnit(it)).name, l = crewTraits(it).map(t => t.name).filter(x => x !== role), hat = l.filter(x => !CREW_WORD[x]), color = l.filter(x => CREW_WORD[x] && !CREW_WORD_LAST.includes(x)), last = l.filter(x => CREW_WORD_LAST.includes(x)); return [...new Set(hat.concat(color, last).map(x => CREW_WORD[x] || x))].slice(0, n); }
// 換上去差在哪：a 換成 b，力氣差多少、多了什麼、少了什麼
export function crewDiff(a, b) { const w = it => (it ? [...new Set([crewRole(crewUnit(it)).name].concat(crewWords(it, 9)).map(t => (t === "會發亮" || t === "頭燈" ? "不怕暗" : t)))] : []), x = w(a), y = w(b); return { power: crewUnit(b).pw - (a ? crewUnit(a).pw : 0), plus: y.filter(v => !x.includes(v)), minus: x.filter(v => !y.includes(v)) }; }
export const crewLines = it => [`力氣 ${crewUnit(it).pw}`].concat(crewTraits(it).map(t => `${t.name}：${t.say}`));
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
