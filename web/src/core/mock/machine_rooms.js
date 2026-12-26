// 大機關的房間（只有開發版）。openHang：掛畫間（#crate:hang）、openShelf：排架間（#crate:shelf）、openCart：失物間（#crate:cart），真的規則；openMachineRoom：還沒做規則的那一間，樣圖用
//   #crate:b2-turn 開真的地下畫面，再把機關和擺設放上去。後面加 1 ＝用過以後的樣子（#crate:b2-turn:1）。按了不會動；地圖照 docs/規劃/玩法/地下大機關.md。
import { Group } from "three";
import { bdAct, bdMachHit } from "../../../../shared/cellar/board.js";
import { SCENE_MAPS } from "../../../../shared/cellar/scene_maps.js";
import { SCENE_POOL } from "../../../../shared/cellar/scene_pool.js";
import * as M from "../../rooms/cellar/board_machine.js";

// 外形是演算法排、延伸劇情世界挑的：轉台間八角。空白是挖掉的格子（cut）
const flatHigh = Array(8).fill("0000000"), base = { high: flatHigh, start: [3, 7], entry: [[2, 7], [4, 7], [3, 6]], fixed: true };
const shape = rows => ({ map: rows.map(r => r.replace(/ /g, "#")), cut: rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === " " ? [[x, y]] : []))) });
const ROOMS = {
  "b2-turn": { floor: 2, name: "轉台間", say: "木台底下有齒輪的聲音，很慢。", ...shape(["  ...  ", " ..... ", ".....#.", "..%....", ".......", ".#...%.", " ..... ", "  ...  "]), lamps: [[4,1],[3,6]], starts: [[3,7]], goal: [3,1], decor: [], foes: [["f2a", 3, 1, "影子沒跟上的那尊"], ["f2b", 5, 4, "壹直換方向的牌子"]], puts: [[0, 3, "壹塊木楔", "plank"], [6, 3, "轉台的紀錄", "memo"]] },
};
export const isMachineRoom = id => !!ROOMS[id];
export async function openMachineRoom(id, used, go) {
  const r = ROOMS[id]; SCENE_MAPS[id] = Object.assign({ id }, base, r, { foes: r.foes.map(f => f.slice(1, 3)), puts: r.puts.map(p => p.slice(0, 2)) });
  SCENE_POOL[id] = { id, floor: r.floor, title: r.name, base: id, open: r.say, end: "", put: r.foes.map(([foe, x, y, name], i) => ({ id: i ? "side" + i : "boss", foe, hard: i ? 1 : 2, at: [x, y], name, extra: i > 0 })).concat(r.puts.map(([x, y, look, art], i) => ({ id: "t" + i, look, text: "", at: [x, y], art }))), ways: [{ kind: "push", to: "boss", do: "把牠推回去", ok: "牠不動了。" }] };
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.id === id) break; await new Promise(q => setTimeout(q, 200)); } if (!b) return;
  const v = b.view, root = new Group(), back = new Group(), wx = x => x - 3, wz = y => y - 3.5, put = (g, x, y, h = 0, dz = 0, to = root) => { g.position.x += wx(x); g.position.y += h; g.position.z += wz(y) + dz; to.add(g); return g; }, LOW = 0.42, on = used ? 1 : 0; v.world.add(root); v.tall.add(back); // root 跟著地圖轉；back 靠在後牆上，牆變矮就跟著矮
  const thin = (g, x, y, d) => { g.scale.z = d / 0.84; return put(g, x, y, 0, -0.5 + d / 5, back); }; // 貼牆的擺設壓扁，不凸到格子裡
  if (id === "b2-turn") { put(M.makeLever(), 5, 2, LOW).userData.m.set(on); put(M.makeLever(), 1, 5, LOW).userData.m.set(on); put(M.makeDeck(), 2.5, 3.5).userData.m.set(on); [[1, 1], [5, 1]].forEach(([x, y]) => put(M.makeCurtain(0.84), x, y, 0, -0.44, back)); put(M.makeCurtain(0.84), 2, 0, 0, -0.44, back); thin(M.makeCase(), 4, 0, 0.42); }
  b.st.kick(); window.__machine = { root, used };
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
