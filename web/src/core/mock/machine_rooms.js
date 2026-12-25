// 大機關的房間（只有開發版）。openHang：掛畫間（#crate:hang）、openShelf：排架間（#crate:shelf），真的規則；openMachineRoom：還沒做規則的兩間，樣圖用
//   #crate:b1-lost、:b2-turn 開真的地下畫面，再把機關和擺設放上去。後面加 1 ＝用過以後的樣子（#crate:b1-lost:1）。按了不會動；地圖照 docs/規劃/玩法/地下大機關.md。
import { Group } from "three";
import { bdAct, bdAt, bdDanger, bdMachHit, bdTile } from "../../../../shared/cellar/board.js";
import { SCENE_MAPS } from "../../../../shared/cellar/scene_maps.js";
import { SCENE_POOL } from "../../../../shared/cellar/scene_pool.js";
import * as M from "../../rooms/cellar/board_machine.js";
import { makeDeckLook } from "../../rooms/cellar/deck_look.js";

// 外形是演算法排、延伸劇情世界挑的：失物間 L、轉台間八角。空白是挖掉的格子（cut）
const flatHigh = Array(8).fill("0000000"), base = { high: flatHigh, start: [3, 7], entry: [[2, 7], [4, 7], [3, 6]], fixed: true };
const shape = rows => ({ map: rows.map(r => r.replace(/ /g, "#")), cut: rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === " " ? [[x, y]] : []))) });
const ROOMS = {
  "b1-lost": { floor: 1, name: "失物間", say: "地上有兩條磨亮的線，停在牆前面。", ...shape(["....   ", ".#..   ", "....   ", ".......", ".......", "...#...", ".......", "......."]), lamps: [[3,2],[6,5]], starts: [[3,7],[0,7],[6,7]], goal: [2,1], decor: [["hatstand", 1, 1]], foes: [["f1a", 2, 1, "沒有人搬進來的那箱"], ["f1a", 0, 3, "跟著推車跑的紙箱"]], puts: [[0, 0, "空白的入庫牌", "tag"], [6, 3, "搬運單", "memo"]] },
  "b2-turn": { floor: 2, name: "轉台間", say: "木台底下有齒輪的聲音，很慢。", ...shape(["  ...  ", " ..... ", ".....#.", "..%....", ".......", ".#...%.", " ..... ", "  ...  "]), lamps: [[4,1],[3,6]], starts: [[3,7]], goal: [3,1], decor: [], foes: [["f2a", 3, 1, "影子沒跟上的那尊"], ["f2b", 5, 4, "壹直換方向的牌子"]], puts: [[0, 3, "壹塊木楔", "plank"], [6, 3, "轉台的紀錄", "memo"]] },
};
export const isMachineRoom = id => !!ROOMS[id];
export async function openMachineRoom(id, used, go) {
  const r = ROOMS[id]; SCENE_MAPS[id] = Object.assign({ id }, base, r, { foes: r.foes.map(f => f.slice(1, 3)), puts: r.puts.map(p => p.slice(0, 2)) });
  SCENE_POOL[id] = { id, floor: r.floor, title: r.name, base: id, open: r.say, end: "", put: r.foes.map(([foe, x, y, name], i) => ({ id: i ? "side" + i : "boss", foe, hard: i ? 1 : 2, at: [x, y], name, extra: i > 0 })).concat(r.puts.map(([x, y, look, art], i) => ({ id: "t" + i, look, text: "", at: [x, y], art }))), ways: [{ kind: "push", to: "boss", do: "把牠推回去", ok: "牠不動了。" }] };
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.id === id) break; await new Promise(q => setTimeout(q, 200)); } if (!b) return;
  const v = b.view, root = new Group(), back = new Group(), wx = x => x - 3, wz = y => y - 3.5, put = (g, x, y, h = 0, dz = 0, to = root) => { g.position.x += wx(x); g.position.y += h; g.position.z += wz(y) + dz; to.add(g); return g; }, LOW = 0.42, on = used ? 1 : 0; v.world.add(root); v.tall.add(back); // root 跟著地圖轉；back 靠在後牆上，牆變矮就跟著矮
  const thin = (g, x, y, d) => { g.scale.z = d / 0.84; return put(g, x, y, 0, -0.5 + d / 5, back); }; // 貼牆的擺設壓扁，不凸到格子裡
  if (id === "b1-lost") { put(M.makeCart(), 2, used ? 2 : 4); put(M.makeCart(), used ? 1 : 4, 3); put(M.makeCoil(), 3, 5, LOW); thin(M.makeCubby(2.5), 2.1, 0, 0.32); put(M.makeTrack(3.9), 2, 1.5).rotation.y = Math.PI / 2; put(M.makeTrack(3.9), 1.5, 3).rotation.y = Math.PI; put(M.makePegs(2.3), 5, 3, 0, -0.47, back); }
  if (id === "b2-turn") { put(M.makeLever(), 5, 2, LOW).userData.m.set(on); put(M.makeLever(), 1, 5, LOW).userData.m.set(on); put(M.makeDeck(), 2.5, 3.5).userData.m.set(on); [[1, 1], [5, 1]].forEach(([x, y]) => put(M.makeCurtain(0.84), x, y, 0, -0.44, back)); put(M.makeCurtain(0.84), 2, 0, 0, -0.44, back); thin(M.makeCase(), 4, 0, 0.42); }
  b.st.kick(); window.__machine = { root, used }; return b;
}
// 轉台間轉之前的預告（樣圖）：how 第壹個字 a 畫在地上、b 先淡淡演壹次；後面有 4 ＝木台上四格都站滿。人是擺的，轉完誰會被打到是照規則的 bdDanger 算的
export async function openTurn(how, go) {
  const b = await openMachineRoom("b2-turn", false, go); if (!b) return; const s = structuredClone(b.s), at = [2, 3], ghost = how[0] === "b", full = how.includes("4"), [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q] = s.units.filter(u => u.kind === "pepe"), put = (u, x, z) => { if (u) [u.x, u.y] = [x, z]; };
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, 3, 3); put(p, 5, 3); put(side, 5, 4); put(y, 2, 4); put(q, ...(full ? [3, 4] : [1, 4])); if (full) { const r = s.units.find(u => u.kind === "pepe" && u !== p && u !== q); put(r, 2, 3); }
  f.known = side.known = true; f.intent = { k: "line", cells: [[1, 0], [2, 0]], n: 1, san: 0 }; side.intent = null; b.s = s; b.pick(p.id);
  const [ax, ay] = at, ring = [[ax, ay], [ax + 1, ay], [ax + 1, ay + 1], [ax, ay + 1]], c = structuredClone(s), moves = ring.flatMap((from, i) => { const u = bdAt(s, ...from); return u ? [{ id: u.id, side: u.side, from, to: ring[(i + 1) % 4] }] : []; });
  moves.forEach(m => { const u = c.units.find(v => v.id === m.id); put(u, ...m.to); if (u.side === "foe" && bdTile(c, ...m.to) === "%") u.intent = null; });
  const after = bdDanger(c); b.view.sync({ lead: y.id, sel: p.id, reach: false, preview: ghost ? { danger: after } : null, state: {} }); /* 預告的時候，走得到的圈先收起來 */ const look = makeDeckLook({ view: b.view }); look.show({ at, moves, after: after.map(d => [d.x, d.y]), still: navigator.webdriver }, ghost ? "ghost" : "floor");
  const own = after.some(d => { const u = bdAt(c, d.x, d.y); return u && u.side === "foe"; }), hurt = after.some(d => { const u = bdAt(c, d.x, d.y); return u && u.side === "us"; }), hint = document.querySelector(".crate-hint"); if (hint) { hint.textContent = own ? "轉了，牠會打到自己人" : hurt ? "轉了，牠還是打得到你們" : "轉了，牠打不到你們"; hint.classList.add("teach"); }
  // 頭上的牌子：看懂了的收掉；會被自己人打到的那隻寫出來；乙是轉完以後的樣子，原本會疼的改寫沒事
  const say = document.querySelector(".crate-say"); if (say) say.hidden = true; const box = document.querySelector(".crate-labels"), side0 = side.x + "," + side.y, fix = () => box.querySelectorAll(".knew, .warn").forEach(e => {
    if (e.classList.contains("knew")) { if (own && e.dataset.at === side0) { if (e.textContent !== "轉了會被打到") e.textContent = "轉了會被打到"; } else e.style.display = "none"; }
    else if (ghost && !hurt && e.dataset.at === p.x + "," + p.y && e.textContent !== "沒事") { e.textContent = "沒事"; e.style.background = "#a6e36e"; e.style.color = "#14230a"; }
  });
  if (box) { fix(); new MutationObserver(fix).observe(box, { childList: true }); } b.st.kick(); window.__turn = { moves, after, look };
}
// 掛畫間：把場上擺成要看的那壹刻，再讓畫面照著擺。位置都照 s.machine 找，底圖搬了也對
export async function openHang(how, go) {
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), m = s.machine, [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q] = s.units.filter(u => u.kind === "pepe"), free = (x, z) => s.map[z] && s.map[z][x] && s.map[z][x] !== "#" && !s.units.some(u => u.x === x && u.y === z);
  const front = m.levers.slice().sort((a, c) => c[1] - a[1])[0], by = [[0, 1], [-1, 0], [1, 0], [0, -1]].map(([dx, dz]) => [front[0] + dx, front[1] + dz]), put = (u, c) => { if (u && c) [u.x, u.y] = c; }, next = () => by.find(c => free(...c));
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, [m.at[0], m.at[1]]); f.intent = { k: "line", cells: [[0, 1], [0, 2], [0, 3]], n: 1, san: 0 }; put(p, next()); if (how === "both") put(side, [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dz]) => [p.x + dx, p.y + dz]).find(c => free(...c))); if (how === "us") put(y, [m.at[0] + 1, m.at[1] + 1]);
  if (how === "armed" || how === "down") { m.used = 1; p.acted = true; } if (how === "armed") m.armed = true;
  if (how === "down") { m.down = true; s.front = (s.front || []).concat([[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, z]) => [m.at[0] + x, m.at[1] + z])); f.intent = null; f.rooted = true; f.hp = Math.max(1, f.hp - bdMachHit(s)); }
  b.s = s; b.pick(["armed", "down", "far"].includes(how) ? (q || y).id : p.id); // far：選的那隻沒站在拉桿旁邊，影子只有淡淡的金線
}
// 排架間：佩佩站在第壹座書架左邊，牠在後面那座會倒到的地方。how：us 你站在會倒到的格子、two 站在兩座中間（換得了哪壹座）、both 旁邊也有牠、fallen 倒完了、water 往水那邊倒完、pin 單獨推了壹座，壓住牠，換旁邊那隻推。站法固定用底圖畫的那種（真的玩每天換，machine.more），day 才照今天的
export async function openShelf(how, go) {
  if (how !== "day") Object.values(SCENE_MAPS).forEach(m => { if (m.machine) delete m.machine.more; });
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.machine) break; await new Promise(q => setTimeout(q, 200)); } if (!b || !b.s.machine) return;
  const s = structuredClone(b.s), m = s.machine, [f, side] = s.units.filter(u => u.side === "foe"), y = s.units.find(u => u.kind === "you"), [p, q] = s.units.filter(u => u.kind === "pepe"), put = (u, x, z) => { if (u) [u.x, u.y] = [x, z]; };
  const back = m.at.filter(c => m.at.some(d => d[1] === c[1] && d[0] !== c[0])).sort((a, c) => a[0] - c[0]), [A, B] = back, low = m.at.find(c => !back.includes(c)); // 並排的兩座、前面那座
  Object.assign(s, { mode: "turn", round: 3, planned: 1 }); put(f, B[0] + 1, B[1]); f.intent = { k: "line", cells: [[0, 1], [0, 2], [-1, 1]], n: 1, san: 0 };
  if (how === "two" || how === "pin") { put(p, A[0] + 1, A[1]); if (how === "pin") put(q, B[0] + 1, B[1] - 1); } else put(p, A[0] - 1, A[1]); if (how === "us") put(y, A[0] + 1, A[1]); if (how === "both") put(side, A[0] - 1, A[1] - 1);
  let pick = p; if (how === "pin") { const r = bdAct(s, p.owner, p.id, { k: "machine", x: B[0], y: B[1] }); if (!r.ok) console.warn(r.why); pick = q; } if (how === "fallen" || how === "water") { const at = how === "water" ? [low[0] - 1, low[1]] : null, r = how === "water" ? (put(p, ...at), bdAct(s, p.owner, p.id, { k: "machine", x: low[0], y: low[1] })) : bdAct(s, p.owner, p.id, { k: "machine", x: A[0], y: A[1] }); if (!r.ok) console.warn(r.why); pick = q || y; }
  b.s = s; b.pick(pick.id);
}
