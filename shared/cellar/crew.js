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
// 給說明用：這隻在地下會什麼（白話，壹樣壹行）。手作坊、選隊員都讀這裡，說明才不會跟規則對不上
export function crewLines(it) {
  const u = crewUnit(it), h = u.hat, out = [`力氣 ${u.pw}`];
  const G = { heavy: "生氣：推多 1，撞得動大的", calm: "會安撫：讓牠下壹招變輕", cheer: "會鼓舞：讓隊友再做壹件事", sway: "微醺：多走壹格", steady: "站得很穩：每回合第壹下少痛 1" }[u.gift]; if (G) out.push(G);
  const Z = { sit: "坐著：這回合沒走路，少痛 1", rest: `躺平：過了這場，理智回 ${NUM.cellarBoard.restSan}`, thumb: "比讚：旁邊的隊友推多 1", squat: "斯拉夫蹲：壹趟壹次，撐住不倒", climb: "倒立：高兩階也爬得上去" }[u.pose]; if (Z) out.push(Z);
  const C = { warm: "紅：站在燈旁邊，推多 1", swim: "綠：走水裡不會慢", glow: "黃：自己會亮壹點", dark: "黑：在暗處不掉理智", sturdy: "體力多 1" }[u.color]; if (C) out.push(C);
  if (u.unseen) out.push("失敗作：牠們不會先注意到牠");
  if (h.cap) out.push(`擋壹下：壹趟 ${h.cap} 次`); if (h.rally) out.push(`全隊鼓勁：這回合大家推多 ${h.rallyN}，壹趟 ${h.rally} 次`);
  if (h.tentacle) out.push(`大力推：兩倍，壹趟 ${h.tentacle} 次${h.tentacleSan ? "，要付理智" : ""}`); if (h.reroll) out.push(`檢定沒過重擲：壹趟 ${h.reroll} 次`);
  if (h.skill) out.push(`檢定 +${h.skill}`); if (h.sanCut) out.push(`掉理智時少掉 ${h.sanCut}`); if (h.rest) out.push(`過了這場，理智回 ${h.rest}`); if (h.squat) out.push("壹趟壹次，撐住不倒"); if (h.light) out.push("自己會亮壹點"); if (h.pinkN) out.push(`粉紅的隊友推多 ${h.pinkN}`);
  if (it.perfect) out.push("完美：體力多 1");
  return out;
}
