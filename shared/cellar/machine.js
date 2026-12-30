// ================================================================
//  地下的大機關（規劃 docs/規劃/玩法/地下大機關.md）：在地圖的哪幾格、左右對調、放得對不對。純函式，只算位置；拉了會怎樣寫在 board.js
//    底圖的欄位 machine：吊桿 { kind: "hang", at: [欄, 排] 影子 2×2 的左上角, levers: [[欄, 排], …] 拉桿掛在哪幾根柱子上 }
//                        轉台 { kind: "deck", at, levers } 寫法跟吊桿壹樣；at 是木台 2×2 的左上角，那四格可以鋪布
//                        書架 { kind: "shelf", at: [[欄, 排], …] 每座站在哪格（地圖那格寫 #）, more: 另外幾種站法 [[[欄, 排], …], …]，每天抽壹種 }
//    場上的 s.machine：上面那些，再加 used 用過幾次；吊桿 armed 拉了還沒掉、down 掉下來了；書架 fell[i] ＝ null 還站著，或 { dir 往哪邊, cells 倒在哪幾格（都墊高壹階）}
//    machNew(底圖的)      開場的樣子
//    machCells(m)         吊桿的影子是哪幾格；machIn(m, x, y) 這壹格在不在影子裡（書架沒有影子）
//    machLeft(m)          還有沒有得用
//    machBy(m, u)         站在這裡，拉得到哪幾支、推得到哪幾座還站著的
//    machTip(m, i, 方向, 擋住了嗎, 多高)  第 i 座往那邊倒：[{ i, at, cells }]，碰到還站著的，那座也接著倒
//    machGround(s)        沒有書架、書也還沒倒的地板（畫面蓋地板用：書架和書自己有東西畫，地板不能再墊高、再畫柱子）
//    machFull(m, 圖)      不能放擺設、燈、東西的格子（會動到的，加上拉桿、書架自己站的）；圖要給 { map, high }
//    machFlip(m, W)       左右對調：2×2 的左上角是 W-2-x，單格才是 W-1-x
//    machLays(底圖)       每壹種站法的 { map, machine }，第 0 種是底圖畫的（scDayMix 每天抽）
//    machErrors(圖)       放得對不對：[{ t 壹句話, at 哪壹格 }]，沒問題是空的。底圖（map_check.mjs）和場景（scCheck）都用這壹份
//  位置壹律讀這個欄位，不要寫死座標：底圖還會再調。
// ================================================================
import { NUM } from "../core/config.js";

export const MACH_TIMES = { hang: 1, deck: 2, shelf: 1, cart: Infinity }; // 認得的機關，壹場用得了幾次（書架是每座，推車不限）
const same = (a, b) => a[0] === b[0] && a[1] === b[1], pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger);
export const machNew = o => (o.kind === "cart" ? { kind: o.kind, at: o.at.map(p => p.slice()), now: o.at.map(p => p.slice()), used: 0 } : o.kind === "shelf" ? { kind: o.kind, at: o.at.map(p => p.slice()), used: 0, fell: o.at.map(() => null) } : { kind: o.kind, at: o.at.slice(), levers: o.levers.map(p => p.slice()), used: 0, armed: false, down: false });
export const machCells = ({ at: [x, y] }) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
export const machIn = (m, x, y) => m.kind === "hang" && x >= m.at[0] && x <= m.at[0] + 1 && y >= m.at[1] && y <= m.at[1] + 1;
export const machOn = (m, x, y) => !!m && !!m.now && m.now.some(p => p[0] === x && p[1] === y); // 推車現在停在這格嗎
export const machLeft = m => (m.kind === "shelf" ? m.fell.some(f => !f) : m.used < MACH_TIMES[m.kind]);
export const machBy = (m, u) => (m.kind === "cart" ? m.now : m.kind === "shelf" ? m.at.filter((p, i) => !m.fell[i]) : m.levers).filter(p => Math.abs(p[0] - u.x) + Math.abs(p[1] - u.y) === 1);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// 碰到牆、柱子、倒過的書架、更高的地方就停。同壹座只倒壹次，所以壹定會結束
export function machTip(m, i, [dx, dy], stop, high) {
  const list = [], gone = j => !!(m.fell && m.fell[j]) || list.some(f => f.i === j);
  for (let k = i; k >= 0;) {
    const [x, y] = m.at[k], cells = []; let next = -1; list.push({ i: k, at: [x, y], cells });
    for (let n = 1; n <= NUM.cellarBoard.machine.reach; n++) { const c = [x + dx * n, y + dy * n], j = m.at.findIndex(p => same(p, c)); if (j >= 0 && !gone(j)) { next = j; break; } if (stop(...c) || high(...c) > high(x, y)) break; cells.push(c); }
    k = next;
  }
  return list;
}
// 第 i 台推車往 [dx, dy] 滑：一路滑到下一格過不去（env.block 牆、柱子、高低、別台車；env.item 地上的東西）或有人（env.unit）為止。
// 停的那格不可以是死角、樓梯口、會把路封住的地方（env.stop），不行就往回退一格。回 { to, hit 撞到的那個（退過格就沒撞到）, moved }
export function machRoll(m, i, [dx, dy], env) {
  let [x, y] = m.now[i], hit = null; const path = [];
  for (;;) { const c = [x + dx, y + dy]; if (env.block(c[0], c[1], x, y) || env.item(...c)) break; const u = env.unit(...c); if (u) { hit = u; break; } path.push(c); [x, y] = c; }
  const n = path.length; while (path.length && !env.stop(...path[path.length - 1])) path.pop();
  return { to: (path.length ? path[path.length - 1] : m.now[i]).slice(), hit: path.length === n ? hit : null, moved: !!path.length };
}
export function machGround(s) {
  const m = s.machine; if (!m || m.kind !== "shelf") return s; const map = s.map.slice(), high = s.high.slice(), put = (rows, [x, y], ch) => { rows[y] = rows[y].slice(0, x) + ch + rows[y].slice(x + 1); };
  m.at.forEach(p => put(map, p, ".")); m.fell.forEach(f => f && f.cells.forEach(p => put(high, p, +high[p[1]][p[0]] - 1))); return { ...s, map, high };
}
// 底圖上，書架往四邊倒會動到的每壹格（算的時候當作都還站著）
const tips = (m, b) => { const tile = (x, y) => (b.map[y] || "")[x] || "#", high = (x, y) => +(((b.high || [])[y] || "")[x] || 0), stand = { at: m.at }; return m.at.map((p, i) => DIRS.filter(d => DIRS.some(n => !(n[0] === d[0] && n[1] === d[1]) && tile(p[0] + n[0], p[1] + n[1]) !== "#")).map(d => machTip(stand, i, d, (x, y) => tile(x, y) === "#", high)).filter(l => l[0].cells.length)); };
const uniq = l => [...new Map(l.map(c => [String(c), c])).values()];
export const machFull = (m, b) => (m.kind === "cart" ? m.at.slice() : m.kind === "shelf" ? uniq(m.at.concat(tips(m, b).flat(2).flatMap(f => f.cells))) : machCells(m).concat(m.levers));
// 推車推得到的每壹條直線（從停的地方一直推下去，停在哪就從哪再推）。放在這上面的東西會改掉車停的地方：寶箱要避開
export function machLanes(m, b) {
  if (m.kind !== "cart") return [];
  const tile = (x, y) => (b.map[y] || "")[x] || "#", high = (x, y) => +(((b.high || [])[y] || "")[x] || 0), seen = new Set(m.at.map(String)), queue = m.at.slice(), out = [];
  for (let i = 0; i < queue.length; i++) for (const [dx, dy] of DIRS) {
    let [x, y] = queue[i], end = null;
    while (tile(x + dx, y + dy) !== "#" && high(x + dx, y + dy) === high(x, y)) { x += dx; y += dy; out.push([x, y]); end = [x, y]; }
    if (end && !seen.has(String(end))) { seen.add(String(end)); queue.push(end); }
  }
  return uniq(out);
}
export const machFlip = (m, W) => Object.assign({}, m, m.kind === "shelf" || m.kind === "cart" ? { at: m.at.map(p => [W - 1 - p[0], p[1]]) } : { at: [W - 2 - m.at[0], m.at[1]], levers: m.levers.map(p => [W - 1 - p[0], p[1]]) });
const paint = (map, l, ch) => l.reduce((m, [x, y]) => m.map((r, i) => (i === y ? r.slice(0, x) + ch + r.slice(x + 1) : r)), map);
export const machLays = b => (b.machine.more ? [b.machine.at].concat(b.machine.more).map(at => ({ map: paint(paint(b.map, b.machine.at, "."), at, "#"), machine: { kind: b.machine.kind, at } })) : [{ map: b.map, machine: b.machine }]);
export function machErrors(b) {
  const m = b.machine, bad = [], no = (t, at) => bad.push(at ? { t, at: at.slice() } : { t }), tile = (x, y) => (b.map[y] || "")[x] || "#", cut = (b.cut || []).map(String);
  if (!m) return bad; if (!MACH_TIMES[m.kind]) return [{ t: `machine 沒有「${m.kind}」這種（認得：${Object.keys(MACH_TIMES).join("、")}）` }];
  const on = (list, l, t) => (list || []).forEach(p => { if (l.some(c => same(c, p))) no(t(p), p); }), props = (b.lamps || []).concat((b.decor || []).map(d => [d[1], d[2]]));
  if (m.kind === "shelf") {
    if (!Array.isArray(m.at) || !m.at.length || !m.at.every(pair) || uniq(m.at).length !== m.at.length) return [{ t: "machine 的書架要寫 at: [[欄, 排], …]，不能重複" }];
    const l = tips(m, b), cells = uniq(l.flat(2).flatMap(f => f.cells)); m.at.forEach((p, i) => { if (tile(...p) !== "#" || cut.includes(String(p))) no(`書架 ${p} 那格要寫成柱子 #`, p); else if (!l[i].length) no(`書架 ${p} 哪壹邊都推不倒`, p); });
    on(b.foes, cells, p => `書架會倒到牠開場的位置 ${p}`); on((b.puts || []).concat(b.goal ? [b.goal] : []), cells, p => `書架會倒到東西的位置 ${p}`); on(props, m.at.concat(cells), p => `燈、擺設放在書架會倒到的格子 ${p}`); on((b.foes || []).concat(b.puts || [], b.goal ? [b.goal] : [], b.start ? [b.start] : [], b.starts || [], b.entry || []), m.at, p => `書架站在要用的格子上 ${p}`);
    if (m.more) machLays(b).slice(1).forEach((o, i) => machErrors(Object.assign({}, b, o)).forEach(e => no(`第 ${i + 2} 種站法：${e.t}`, e.at))); return bad;
  }
  if (m.kind === "cart") {
    if (!Array.isArray(m.at) || !m.at.length || !m.at.every(pair) || uniq(m.at).length !== m.at.length) return [{ t: "machine 的推車要寫 at: [[欄, 排], …]，不能重複" }];
    m.at.forEach(p => { if (tile(...p) !== "." || cut.includes(String(p))) no(`推車 ${p} 要停在普通的地板上`, p); });
    on((b.foes || []).concat(b.puts || [], b.goal ? [b.goal] : [], b.start ? [b.start] : [], b.starts || [], b.entry || [], props), m.at, p => `推車停在要用的格子上 ${p}`); return bad;
  }
  if (!pair(m.at) || !Array.isArray(m.levers) || !m.levers.length || !m.levers.every(pair)) return [{ t: "machine 要寫 at: [欄, 排]、levers: [[欄, 排], …]" }];
  const cells = machCells(m), high = p => +(((b.high || [])[p[1]] || "")[p[0]] || 0);
  cells.forEach(p => { if (tile(...p) !== "." && !(m.kind === "deck" && tile(...p) === "%")) no(`機關的影子 ${p} 要在普通的地板上`, p); else if (high(p) !== high(m.at)) no(`機關的影子 ${p} 高低要壹樣`, p); });
  m.levers.forEach(p => { if (tile(...p) !== "#" || cut.includes(String(p))) no(`拉桿 ${p} 要掛在柱子上`, p); else if (!DIRS.some(d => tile(p[0] + d[0], p[1] + d[1]) !== "#")) no(`拉桿 ${p} 旁邊沒有地方站`, p); });
  on(b.foes, cells, p => `機關的影子蓋到牠開場的位置 ${p}`); on([b.start, b.goal].filter(Boolean).concat(b.starts || [], b.entry || [], b.puts || []), cells, p => `機關的影子蓋到樓梯口、東西的位置 ${p}`);
  on(props, machFull(m), p => `燈、擺設放在機關的格子上 ${p}`);
  return bad;
}
