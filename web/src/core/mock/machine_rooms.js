// 大機關的房間（只有開發版）。openHang：掛畫間（#crate:hang）、openShelf：排架間（#crate:shelf）、openCart：失物間（#crate:cart）、openDeck：轉台間（#crate:deck），都是真的規則
import { bdAct, bdMachHit } from "../../../../shared/cellar/board.js";
import { SCENE_MAPS } from "../../../../shared/cellar/scene_maps.js";

// 轉台間：拉桿旁邊站壹隻、木台上站牠。how：look 指著「拉」看預告、full 木台四格站滿、own 轉了打到牠的同伴、ride 轉了打到台上的佩佩
export async function openDeck(how, go) {
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), [ax, ay] = s.machine.at, [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q, r] = s.units.filter(u => u.kind === "pepe"), full = how.includes("full"), put = (u, x, z) => { if (u) [u.x, u.y] = [x, z]; };
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, ax + 1, ay); put(p, ...[[0, 1], [-1, 0], [0, -1], [1, 0]].map(([dx, dy]) => [s.machine.levers[0][0] + dx, s.machine.levers[0][1] + dy]).find(([x, z]) => s.map[z][x] !== "#")); put(side, ax + 2, ay + 3); /* 不貼著紅：鈕才會是「拉」 */ put(y, ax, ay + 1); put(q, ...(full ? [ax + 1, ay + 1] : [ax - 1, ay + 1])); if (full) put(r, ax, ay);
  f.intent = { k: "line", cells: [[1, 0], [2, 0]], n: 1, san: 0 }; if (side) side.intent = null; const left = /own|ride/.test(how); if (left) put(q, s.machine.levers[1][0], s.machine.levers[1][1] - 1); /* 牠會貼著紅，換左邊那隻去拉 */ if (how.includes("own")) { put(side, ax + 2, ay + 1); f.known = true; } if (how.includes("ride")) { put(f, ax + 2, ay + 1); f.intent.cells = [[-1, 0]]; put(r, ax + 1, ay); } b.s = s; b.pick((left ? q : p).id);
  if (how.includes("look")) { const e = document.querySelector(".crate-act.k-machine"); if (e) e.dispatchEvent(new PointerEvent("pointerenter", { pointerType: "mouse" })); }
}
// 失物間：佩佩站在左邊那台車的右邊。how：hit 牠在車滑過去的路上、us 你在路上
export async function openCart(how, go) {
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), m = s.machine, [f] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p] = s.units.filter(u => u.kind === "pepe"), [cx, cy] = m.now.slice().sort((a, c) => a[0] - c[0])[0], right = cx + 1 < s.map[0].length / 2 + 1, d = right ? 1 : -1;
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); [p.x, p.y] = [cx + d, cy]; if (how === "hit") [f.x, f.y] = [cx - 2 * d, cy]; if (how === "us") [y.x, y.y] = [cx - 2 * d, cy];
  b.s = s; b.pick(p.id);
}
// 掛畫間：把場上擺成要看的那壹刻，再讓畫面照著擺。位置都照 s.machine 找，底圖搬了也對
export async function openHang(how, go) {
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), m = s.machine, [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q] = s.units.filter(u => u.kind === "pepe"), free = (x, z) => s.map[z] && s.map[z][x] && s.map[z][x] !== "#" && !s.units.some(u => u.x === x && u.y === z);
  const front = m.levers.slice().sort((a, c) => c[1] - a[1])[0], by = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dz]) => [front[0] + dx, front[1] + dz]), put = (u, c) => { if (u && c) [u.x, u.y] = c; }, next = () => by.find(c => free(...c));
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); if (how !== "empty") put(f, [m.at[0], m.at[1]]); else s.units.filter(u => u.side === "foe").forEach(u => { u.intent = null; }); if (how !== "empty") f.intent = { k: "line", cells: [[0, 1], [0, 2], [0, 3]], n: 1, san: 0 }; put(p, next()); if (how === "both") put(side, [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [p.x + dx, p.y + dz]).find(c => free(...c))); if (how === "us" || how === "out") put(y, [m.at[0] + 1, m.at[1] + 1]);
  if (how === "armed" || how === "down" || how === "out") { m.used = 1; p.acted = true; } if (how === "armed" || how === "out") m.armed = true; if (how === "out") y.went = true; // out：隊友拉的，你這回合走進去了，可以再走壹次
  if (how === "down") { m.down = true; s.front = (s.front || []).concat([[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, z]) => [m.at[0] + x, m.at[1] + z])); f.intent = null; f.rooted = true; f.hp = Math.max(1, f.hp - bdMachHit(s)); }
  // empty：站在拉桿旁邊，影子裡沒有牠
  b.s = s; b.pick(how === "out" ? y.id : ["armed", "down", "far"].includes(how) ? (q || y).id : p.id); // far：選的那隻沒站在拉桿旁邊，影子只有淡淡的金線
}
// 排架間：佩佩站在第壹座書架左邊，牠在後面那座會倒到的地方。how：us 你站在會倒到的格子、two 站在兩座中間（換得了哪壹座）、both 旁邊也有牠、fallen 倒完了、water 往水那邊倒完、pin 單獨推了壹座，壓住牠，換旁邊那隻推。站法固定用底圖畫的那種（真的玩每天換，machine.more），day 才照今天的
export async function openShelf(how, go) {
  if (how !== "day") Object.values(SCENE_MAPS).forEach(m => { if (m.machine) delete m.machine.more; });
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), m = s.machine, [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q] = s.units.filter(u => u.kind === "pepe"), put = (u, x, z) => { if (u) [u.x, u.y] = [x, z]; };
  const back = m.at.filter(c => m.at.some(d => d[1] === c[1] && d[0] !== c[0])).sort((a, c) => a[0] - c[0]), [A, B] = back, low = m.at.find(c => !back.includes(c)); // 並排的兩座、前面那座
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, B[0] + 1, B[1]); f.intent = { k: "line", cells: [[0, 1], [0, 2], [-1, 1]], n: 1, san: 0 };
  if (how === "two" || how === "pin") { put(p, A[0] + 1, A[1]); if (how === "pin") put(q, B[0] + 1, B[1] - 1); } else put(p, A[0] - 1, A[1]); if (how === "us" || how === "waysus") put(y, A[0] + 1, A[1]); if (how === "both") put(side, A[0] - 1, A[1] - 1);
  let pick = p; if (how === "pin") { const r = bdAct(s, p.owner, p.id, { k: "machine", x: B[0], y: B[1] }); if (!r.ok) console.warn(r.why); pick = q; } if (how === "fallen" || how === "water") { const at = how === "water" ? [low[0] - 1, low[1]] : null, r = how === "water" ? (put(p, ...at), bdAct(s, p.owner, p.id, { k: "machine", x: low[0], y: low[1] })) : bdAct(s, p.owner, p.id, { k: "machine", x: A[0], y: A[1] }); if (!r.ok) console.warn(r.why); pick = q || y; }
  b.s = s; b.pick(pick.id);
  if (how === "ways" || how === "waysus") { await new Promise(q => setTimeout(q, 300)); const k = document.querySelector(".crate-act.k-machine"); if (k) k.click(); }
}
