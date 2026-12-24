// ================================================================
//  地下的大機關（規劃 docs/規劃/玩法/地下大機關.md）：在地圖的哪幾格、左右對調、放得對不對。純函式，只算位置；拉了會怎樣寫在 board.js
//    底圖的欄位 machine：{ kind: "hang", at: [欄, 排] 影子 2×2 的左上角, levers: [[欄, 排], …] 拉桿掛在哪幾根柱子上 }
//    場上的 s.machine：上面那些，再加 used 用過幾次、armed 拉了還沒掉、down 掉下來了
//    machNew(底圖的)      開場的樣子
//    machCells(m)         會影響到哪幾格；machIn(m, x, y) 這壹格在不在裡面
//    machBy(m, u)         站在這裡，拉得到哪幾支
//    machFull(m)          不能放擺設、燈、東西的格子（會動到的，加上拉桿那幾根柱子）
//    machFlip(m, W)       左右對調：2×2 的左上角是 W-2-x，單格才是 W-1-x
//    machErrors(圖)       放得對不對：[{ t 壹句話, at 哪壹格 }]，沒問題是空的。底圖（map_check.mjs）和場景（scCheck）都用這壹份
//  位置壹律讀這個欄位，不要寫死座標：底圖還會再調。
// ================================================================
export const MACH_TIMES = { hang: 1 }; // 認得的機關，壹場拉得動幾次
const same = (a, b) => a[0] === b[0] && a[1] === b[1], pair = p => Array.isArray(p) && p.length === 2 && p.every(Number.isInteger);
export const machNew = o => ({ kind: o.kind, at: o.at.slice(), levers: o.levers.map(p => p.slice()), used: 0, armed: false, down: false });
export const machCells = ({ at: [x, y] }) => [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]];
export const machIn = (m, x, y) => x >= m.at[0] && x <= m.at[0] + 1 && y >= m.at[1] && y <= m.at[1] + 1;
export const machBy = (m, u) => m.levers.filter(p => Math.abs(p[0] - u.x) + Math.abs(p[1] - u.y) === 1);
export const machFull = m => machCells(m).concat(m.levers);
export const machFlip = (m, W) => Object.assign({}, m, { at: [W - 2 - m.at[0], m.at[1]], levers: m.levers.map(p => [W - 1 - p[0], p[1]]) });
export function machErrors(b) {
  const m = b.machine, bad = [], no = (t, at) => bad.push(at ? { t, at: at.slice() } : { t }), tile = (x, y) => (b.map[y] || "")[x] || "#", cut = (b.cut || []).map(String);
  if (!m) return bad; if (!MACH_TIMES[m.kind]) return [{ t: `machine 沒有「${m.kind}」這種（認得：${Object.keys(MACH_TIMES).join("、")}）` }];
  if (!pair(m.at) || !Array.isArray(m.levers) || !m.levers.length || !m.levers.every(pair)) return [{ t: "machine 要寫 at: [欄, 排]、levers: [[欄, 排], …]" }];
  const cells = machCells(m), high = p => +(((b.high || [])[p[1]] || "")[p[0]] || 0);
  cells.forEach(p => { if (tile(...p) !== ".") no(`機關的影子 ${p} 要在普通的地板上`, p); else if (high(p) !== high(m.at)) no(`機關的影子 ${p} 高低要壹樣`, p); });
  m.levers.forEach(p => { if (tile(...p) !== "#" || cut.includes(String(p))) no(`拉桿 ${p} 要掛在柱子上`, p); else if (![[1, 0], [-1, 0], [0, 1], [0, -1]].some(d => tile(p[0] + d[0], p[1] + d[1]) !== "#")) no(`拉桿 ${p} 旁邊沒有地方站`, p); });
  const on = (list, l, t) => (list || []).forEach(p => { if (l.some(c => same(c, p))) no(t(p), p); });
  on(b.foes, cells, p => `機關的影子蓋到牠開場的位置 ${p}`); on([b.start, b.goal].filter(Boolean).concat(b.starts || [], b.entry || [], b.puts || []), cells, p => `機關的影子蓋到樓梯口、東西的位置 ${p}`);
  on((b.lamps || []).concat((b.decor || []).map(d => [d[1], d[2]])), machFull(m), p => `燈、擺設放在機關的格子上 ${p}`);
  return bad;
}
