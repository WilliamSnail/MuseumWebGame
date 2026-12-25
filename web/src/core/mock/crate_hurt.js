// #crate:hurt：地下打到壹半，滿的、受傷的、剩壹點的、蹲著的各壹隻（只有開發版）。#crate:hurt:team 是四個人壹起下去的樣子，按了不會真的送出去
import { bpOpen } from "../../../../shared/cellar/board_party.js";
import { crewUnit } from "../../../../shared/cellar/crew.js";
import { SCENE_TRY } from "../../../../shared/cellar/scene_try.js";
import { UI } from "../ui_dom.js";

const pepe = (mood, color, rare = "稀有") => crewUnit({ key: `m-${mood}-${color}`, pick: { 稀有度: rare, 心情: mood, 顏色: color, 帽子: "沒有", 姿勢: "站著" } });
const human = (id, name, crew) => ({ id, name, san: 60, skills: { 說服: 50, 偵查: 50, 手工藝: 50 }, bag: ["cocoa"], crew });
// :pals 是和傑哥、阿偉、彬彬一起下去（看他們進門說話冒在哪）
const PALS = [["v-jie", "傑哥", "lead"], ["v-wei", "阿偉", "carry"], ["v-bin", "彬彬", "carry"]], HELLO = ["這走廊不錯，我家廁所也這樣。", "先走右邊，遊戲都是這樣。", "我先認輸，不要過來。"];
function team(pals) {
  const run = bpOpen(SCENE_TRY, { id: "mock", members: [human("me", "你", [pepe("生氣", "紅")])].concat(pals ? [] : [human("u-fu", "阿福", [pepe("開心", "綠")])]), npcs: pals ? PALS.map(([npc, name, role], i) => ({ npc, name, role, san: 60, skills: { 說服: 35 }, crew: [pepe("難過", "藍")], lines: { enter: HELLO[i] } })) : [{ npc: "n-a", name: "梁安", role: "carry", san: 40, skills: { 說服: 35 }, crew: [pepe("難過", "藍")] }, { npc: "n-b", name: "小夜", role: "carry", san: 70, skills: { 說服: 35 }, crew: [pepe("放空", "黑")] }], seed: 5 });
  const who = run.s.players.map((p, i) => ({ id: p.id, name: p.name, me: p.id === "me", npc: !!p.npc, tint: ["#ffd257", "#7cc4ff", "#c79bff", "#8fe3a0"][i] }));
  return { mock: true, me: "me", run: Object.assign({ n: 0, log: [] }, run), on: () => () => {}, send: async () => null, people: () => who, off: () => [], gone: () => false, lead: false, leave: () => {} };
}
export async function openHurt(how, go) {
  UI.crateNet = how === "team" || how === "pals" ? team(how === "pals") : null; go(); let b = null; for (let i = 0; i < 400; i++) { b = window.__board; if (b && !b.busy) break; await new Promise(q => setTimeout(q, 200)); } UI.crateNet = null; if (!b || how === "pals") return;
  const s = structuredClone(b.s), us = s.units.filter(u => u.side === "us"), f = s.units.find(u => u.side === "foe" && !u.minion), free = (x, y) => s.map[y] && s.map[y][x] && s.map[y][x] !== "#" && !us.some(u => u.x === x && u.y === y);
  const near = [[0, 1], [1, 0], [-1, 0], [0, 2], [1, 1], [-1, 1], [2, 0], [-2, 0], [1, 2], [-1, 2]].map(([x, y]) => [f.x + x, f.y + y]); us.slice(1).forEach(u => { const c = near.find(q => free(...q)); if (c) [u.x, u.y] = c; });
  Object.assign(s, { mode: "turn", round: 3 }); f.intent = { k: "line", cells: [[0, 1]], n: 1, san: 0 }; f.hp = Math.ceil(f.hpMax * 0.6);
  const at = [3, 1, 0, null]; us.forEach((u, i) => { const n = at[i % 4]; if (n == null) return; u.hp = Math.min(n, u.hpMax); if (!u.hp) u.down = true; }); s.players[0].san = how === "team" ? 8 : 42;
  const x = document.querySelector(".crate-say-x"); if (x) x.click(); b.s = s; b.pick(us[0].id);
}
