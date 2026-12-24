// 四個大機關的房間（樣圖用，只有開發版）：#crate:b3-hang、:b4-stacks、:b1-lost、:b2-turn 開真的地下畫面，再把機關和擺設放上去。
//   後面加 1 ＝用過以後的樣子（#crate:b3-hang:1）。規則還沒做，按了不會動；地圖照 docs/規劃/玩法/地下大機關.md。
import { Group } from "three";
import { SCENE_MAPS } from "../../../../shared/cellar/scene_maps.js";
import { SCENE_POOL } from "../../../../shared/cellar/scene_pool.js";
import * as M from "../../rooms/cellar/board_machine.js";

const flatHigh = Array(8).fill("0000000"), base = { high: flatHigh, start: [3, 7], starts: [[3, 7], [0, 7], [6, 7]], entry: [[2, 7], [4, 7], [3, 6]], goal: [3, 0], fixed: true };
const ROOMS = {
  "b3-hang": { floor: 3, name: "掛畫間", say: "牆上的都拿下來了，只剩天花板那壹幅。", map: [".......", ".#.=.#.", "...=...", "#.....#", "#.....#", ".#...#.", ".......", "......."], lamps: [[1, 2], [6, 6]], decor: [["tall", 1, 1], ["oval", 5, 1], ["wide", 1, 5], ["tall", 5, 5]], foes: [["f3a", 2, 0], ["f3b", 1, 2], ["f3b", 5, 2]], puts: [[0, 0], [6, 0], [0, 6]] },
  "b4-stacks": { floor: 4, name: "排架間", say: "書架排得很近，有幾座已經歪了。", map: [".......", "...~...", ".......", ".......", "...~...", ".......", ".......", "......."], lamps: [[0, 4], [6, 1]], decor: [["cabinet", 1, 0], ["archive", 5, 0]], foes: [["f4a", 3, 1], ["f4b", 2, 1], ["f4b", 5, 2]], puts: [[0, 0], [6, 0], [0, 5]] },
  "b1-lost": { floor: 1, name: "失物間", say: "推車停在路中間，沒有人來推。", map: [".......", ".#...#.", ".......", ".......", ".......", "...#...", ".......", "......."], lamps: [[3, 4], [6, 5]], decor: [["hatstand", 1, 1], ["umbrella", 5, 1], ["lostbox", 3, 5]], foes: [["f1a", 3, 2], ["f1b", 2, 1], ["f1b", 4, 0]], puts: [[0, 0], [6, 0], [0, 6]] },
  "b2-turn": { floor: 2, name: "轉台間", say: "地上有壹圈磨出來的痕跡。", map: [".......", ".......", "....#..", "..%....", ".......", ".#...%.", ".......", "......."], lamps: [[3, 2], [6, 6]], decor: [], foes: [["f2a", 3, 1], ["f2b", 1, 2], ["f2b", 5, 4]], puts: [[1, 0], [5, 0], [0, 4]] },
};
export const isMachineRoom = id => !!ROOMS[id];
export async function openMachineRoom(id, used, go) {
  const r = ROOMS[id]; SCENE_MAPS[id] = Object.assign({ id }, base, r, { foes: r.foes.map(f => f.slice(1)) });
  const names = ["大的那隻", "小的那隻", "另壹隻"]; SCENE_POOL[id] = { id, floor: r.floor, title: r.name, base: id, open: r.say, end: "", put: r.foes.map(([foe, x, y], i) => ({ id: i ? "side" + i : "boss", foe, hard: i ? 1 : 2, at: [x, y], name: names[i], extra: i > 0 })).concat(r.puts.map((at, i) => ({ id: "t" + i, look: ["壹把鑰匙", "舊標籤", "卷起來的紙"][i], text: "", at, art: ["key", "tag", "scroll"][i] }))), ways: [{ kind: "push", to: "boss", do: "把牠推回去", ok: "牠不動了。" }] };
  go(); let b = null; for (let i = 0; i < 500; i++) { b = window.__board; if (b && !b.busy && b.s.id === id) break; await new Promise(q => setTimeout(q, 200)); } if (!b) return;
  const v = b.view, root = new Group(), wx = x => x - 3, wz = y => y - 3.5, put = (g, x, y, h = 0, dz = 0) => { g.position.x += wx(x); g.position.y += h; g.position.z += wz(y) + dz; root.add(g); return g; }, LOW = 0.42, back = -0.43, on = used ? 1 : 0; v.scene.add(root);
  if (id === "b3-hang") { put(M.makeLever(), 0, 3, LOW).userData.m.set(on); put(M.makeLever(), 6, 4, LOW).userData.m.set(on); put(M.makeHang(), 3.5, 3.5).userData.m.set(on); put(M.makeRail(1.5), 4.6, 0, 0, -0.3); }
  if (id === "b4-stacks") { [[1, 3], [4, 3], [3, 5]].forEach(([x, y], i) => { const s = put(M.makeShelf(5 + i * 3), x, y); if (used && y === 3) s.userData.m.set(1); }); if (used) [[3, 3], [6, 3]].forEach(([x, y], i) => put(M.makeBooks(i + 2), x, y)); put(M.makeLadder(), 2.2, 0, 0, back); }
  if (id === "b1-lost") { put(M.makeCart(2), used ? 6 : 1, used ? 4 : 4); put(M.makeCart(0), 5, 3); put(M.makeCubby(2.7), 3, 0, 0, -0.36); }
  if (id === "b2-turn") { put(M.makeLever(), 4, 2, LOW).userData.m.set(on); put(M.makeLever(), 1, 5, LOW).userData.m.set(on); put(M.makeDeck(), 2.5, 3.5).userData.m.set(on * 0.5); put(M.makeCurtain(1.7), 0.85, 0, 0, -0.44); put(M.makeCurtain(1.7), 5.15, 0, 0, -0.44); put(M.makeCase(), 2.35, 0, 0, -0.28); put(M.makeCase(), 3.75, 0, 0, -0.28); }
  b.st.kick(); window.__machine = { root, used };
}
