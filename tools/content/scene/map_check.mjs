// 地下常設房（content/cellar/maps/*.json）的檢查和存檔格式。只有這一份：npm test（cellar_pack.test、board_turn.test）、開發版畫地圖的頁 #sceneedit、存檔端點（map_edit.cjs）都用它。
//   mapErrors(圖)            格式、走得到、離樓梯口夠遠、擺設放對地方。回傳 [{ t 一句話, at 哪一格 }]，沒問題是空的
//   tapCheck(圖)             點得到：八個角度各點一次。{ bad 問題, hid 幾格次整格被擋住, all 一共幾格次, worst 最多的角度幾格 }
//   sceneErrors(圖, 場景們)   用這張底圖的場景，換成這張圖以後還過不過
//   mapText(圖)              存成檔案的字（地圖一排一行，其他的寫在同一行）
import { OrthographicCamera, Vector3 } from "three";
import { NUM } from "../../../shared/core/config.js";
import { bdBlocked, bdNew, bdReach } from "../../../shared/cellar/board.js";
import { SCENE_ART, scCheck } from "../../../shared/cellar/scene.js";
import { machErrors } from "../../../shared/cellar/machine.js";
import { cellAt, DIP, lens, LV, makeTurn, order } from "../../../web/src/rooms/cellar/board_turn.js";

const POINTS = { lamps: "燈", starts: "樓梯口", foes: "放怪物的格子", puts: "放東西的格子", entry: "樓梯口旁邊的格子" }, AWAY = 3;
export const ANGLES = [0, 45, 90, 135, 180, 225, 270, 315];
const pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger), inside = (x, y) => x >= 0 && y >= 0 && x < NUM.cellarBoard.w && y < NUM.cellarBoard.h;

export function mapErrors(m) {
  const { w: W, h: H } = NUM.cellarBoard, bad = [], no = (t, at) => bad.push(at ? { t, at: at.slice() } : { t }), rows = (a, re) => Array.isArray(a) && a.length === H && a.every(r => typeof r === "string" && r.length === W && re.test(r));
  if (!(m.floor >= 1 && m.floor <= 5) || !m.name) no("floor、name 要寫");
  if (!rows(m.map, /^[.~#=%]+$/)) no(`map 要 ${H} 排、每排 ${W} 個字，只用 . ~ # = %`);
  if (!rows(m.high, /^[0-2]+$/)) no(`high 要 ${H} 排、每排 ${W} 個 0～2`);
  for (const [k, name] of Object.entries(POINTS)) if (!Array.isArray(m[k]) || m[k].some(p => !pair(p) || !inside(...p))) no(`${k}（${name}）要是 [[欄, 排], …]，而且在地圖裡`);
  for (const k of ["start", "goal"]) if (!pair(m[k]) || !inside(...m[k])) no(`${k} 要是 [欄, 排]，而且在地圖裡`);
  if (m.cut && (!Array.isArray(m.cut) || m.cut.some(p => !pair(p) || !inside(...p)))) no("cut（挖掉的格子）要是 [[欄, 排], …]，而且在地圖裡");
  if (bad.length) return bad; // 形狀不對，後面的量不了
  if (!m.starts.length) no("starts（樓梯口）至少一格");
  if (m.foes.length < 3 || m.puts.length < 3) no("foes、puts 至少各三個");
  if (m.entry.length < 3) no("entry（樓梯口旁邊）至少三格：帽架這類東西放那裡，每週輪到哪間都在");
  const lost = new Map(); // 走不到的格子 → 從哪幾個樓梯口
  for (const start of m.starts.concat(m.starts.some(p => p.join() === m.start.join()) ? [] : [m.start])) {
    const s = bdNew({ map: m.map, high: m.high, lamps: m.lamps, start, players: [{ id: "x", san: 9, skills: {} }], crew: [] });
    if (bdBlocked(s, ...start)) { no(`樓梯口 ${start} 站不上去`, start); continue; }
    const ok = new Set(bdReach(s, s.units[0]).map(p => p.x + "," + p.y).concat([start.join()]));
    for (const p of m.foes.concat(m.puts, [m.goal], m.lamps, m.entry)) if (!ok.has(p.join())) lost.set(p.join(), new Set(lost.get(p.join())).add(start.join()));
    for (const p of m.foes) if (Math.abs(p[0] - start[0]) + Math.abs(p[1] - start[1]) < AWAY) no(`怪物 ${p} 離樓梯口 ${start} 太近，至少 ${AWAY} 格`, p);
  }
  for (const [p, from] of lost) no(`走不到 ${p}（從樓梯口 ${[...from].join("、")}）`, p.split(",").map(Number));
  const cut = new Set((m.cut || []).map(p => p.join())); for (const p of m.cut || []) if (m.map[p[1]][p[0]] !== "#") no(`挖掉的格子 ${p} 在 map 裡要寫 #`, p);
  for (const d of m.decor || []) {
    const [k, x, y] = d; if (cut.has(x + "," + y)) no(`擺設「${k}」放在挖掉的格子上`, [x, y]); if (!SCENE_ART[k]) no(`擺設沒有「${k}」這張圖`); if (!inside(x, y)) no(`擺設「${k}」在地圖外面`); else if (m.map[y][x] !== "#" && y !== 0) no(`擺設「${k}」擺在走道中間：只能放在柱子上或最裡面那排`, [x, y]);
  }
  return bad.concat(machErrors(m));
}

// 跟遊戲用同一個鏡頭、同一支找格子的程式，量的是畫面上的位置。deg：轉了幾度；size：畫面多大
export function roomOf(map, high, deg, [w, h] = [1297, 850]) {
  const H = map.length, W = map[0].length, t = makeTurn(); t.set(deg * Math.PI / 180);
  const L = lens(t.a, W, H, w < 760), a = w / h, k = Math.max(L.need, L.tall * a) / 2, cam = new OrthographicCamera(-k, k, k / a, -k / a, 0.1, 100);
  cam.position.set(L.from[0], L.from[1], L.z + L.from[2]); cam.lookAt(0, 0, L.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  const top = (x, y) => (map[y][x] === "~" ? -DIP : high ? +high[y][x] * LV : 0), put = (x, hh, z) => { const v = new Vector3(x, hh, z).project(cam); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; };
  const spot = (x, y, hh) => { const [p, q] = t.go(x - (W - 1) / 2, y - (H - 1) / 2); return put(p, hh, q); }, at = (x, y) => spot(x, y, top(x, y)), o = put(0, 0, 0), step = (x, z) => { const [p, q] = t.go(x, z); return put(p, 0, q).map((v, i) => v - o[i]); }, skip = (x, y) => map[y][x] === "#";
  const seen = new Map(), at1 = (x, y) => { const k1 = y * W + x; if (!seen.has(k1)) seen.set(k1, at(x, y)); return seen.get(k1); }, look = { list: order(W, H, t.go), at: at1, ex: step(1, 0), ez: step(0, 1), skip };
  return { W, H, w, h, t, top, at, spot, skip, find: (px, py) => cellAt(px, py, look) };
}
// 點格子中間就是那一格；點到別格的，一定是前面比較高的擋住了。沒轉的時候每一格都要點得到（轉了以後整格被擋住的，轉回來就點得到，只數不擋）
export function tapCheck(m, angles = ANGLES) {
  const bad = []; let hid = 0, all = 0, worst = 0;
  for (const deg of angles) {
    const r = roomOf(m.map, m.high, deg); let n = 0;
    for (let y = 0; y < r.H; y++) for (let x = 0; x < r.W; x++) {
      if (r.skip(x, y)) continue; all++; const c = r.find(...r.at(x, y)), no = t => bad.push({ t: `${deg} 度：${x},${y} ${t}`, at: [x, y] });
      if (!c) { no("點不到"); continue; } if (c.x === x && c.y === y) continue;
      if (!(r.top(c.x, c.y) > r.top(x, y) && r.t.go(c.x - x, c.y - y)[1] > 0)) { no(`點了變成 ${c.x},${c.y}`); continue; }
      const side = [-0.45, -0.3, -0.15, 0, 0.15, 0.3, 0.45], peek = side.some(a => side.some(b => { const q = r.find(...r.spot(x + a, y + b, r.top(x, y))); return q && q.x === x && q.y === y; }));
      if (!peek) { hid++; n++; if (!deg) no("沒轉的時候整格被前面的高台擋住，點不到"); }
    }
    worst = Math.max(worst, n);
  }
  return { bad, hid, all, worst };
}

// 用這張底圖的場景（自己畫了地圖的不算）：位置寫死在場景裡，底圖改了就可能走不到
export function sceneErrors(m, scenes) {
  return scenes.filter(sc => sc.base === m.id && !sc.map).flatMap(sc => scCheck(Object.assign({ cut: m.cut, machine: m.machine, high: m.high, lamps: m.lamps, decor: m.decor || [], start: m.start }, sc, { map: m.map, base: undefined })).map(t => ({ t: `場景 ${sc.id}〈${sc.title}〉：${t}` })));
}

const LINES = [["id", "floor", "name", "say", "what"], ["map"], ["cut"], ["machine"], ["high"], ["lamps", "decor", "start", "starts"], ["foes", "puts", "entry", "goal", "fixed"]], MUST = ["id", "floor", "name", "map", "high", "lamps", "start", "starts", "foes", "puts", "entry", "goal"];
export function mapText(m) {
  const odd = Object.keys(m).filter(k => !LINES.flat().includes(k)), gone = MUST.filter(k => m[k] === undefined); if (odd.length || gone.length) throw new Error(odd.length ? `不認得的欄位：${odd.join("、")}` : `少了 ${gone.join("、")}`);
  const one = k => `"${k}": ${Array.isArray(m[k]) && typeof m[k][0] === "string" ? `[\n${m[k].map(r => "    " + JSON.stringify(r)).join(",\n")}\n  ]` : JSON.stringify(m[k])}`;
  return "{\n" + LINES.map(l => l.filter(k => m[k] !== undefined).map(one).join(", ")).filter(Boolean).map(l => "  " + l).join(",\n") + "\n}\n";
}
