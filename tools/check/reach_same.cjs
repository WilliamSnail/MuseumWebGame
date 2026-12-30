// 點擊檢查（ui_reach.cjs）哪幾種樣子重複：一種樣子量到的按鈕，別的樣子是不是也都量得到（12-24：一台平均 20.8 分鐘、上限 21，要再加樣子得先刪）。
// 只列出來，不刪。按鈕一樣不代表排版一樣：字變長、多一塊會擠壞的樣子要留，看過再決定。
//   node tools/check/reach_same.cjs 資料夾 [--sizes p360,d1366]     資料夾裡放全部跑一次的 json（在 GitHub 上按「瀏覽器檢查」跑完，下載回來的）
//   node tools/check/reach_same.cjs 資料夾 --heavy     分台用的倍數（cloud_check.cjs 的 HEAVY）跟這次量的差多少，差兩成以上就改表
// 印出來：花了幾分鐘（16 種大小加起來）、量到幾樣、只有它量得到的有幾樣、跟哪一種最像、有沒有舊的問題只在這裡出現
const fs = require("fs"), path = require("path"), KINDS = ["hit", "float", "cut", "part", "lost", "nest", "hid", "clash"];
const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(d, e.name)) : /^\d+\.json$/.test(e.name) ? [path.join(d, e.name)] : []));
// rows：[{ id, size, ms, keys, hit… }] → 每種樣子一行，最多餘的排前面
function same(rows, sizes) {
  const m = {}; for (const r of rows) { const o = m[r.id] = m[r.id] || { id: r.id, ms: 0, keys: new Set(), bad: new Set() }; o.ms += (r.ms || 0) / 3; /* 一台開三個瀏覽器 */ if (!sizes || sizes.includes(r.size)) (r.keys || []).forEach(k => o.keys.add(k)); for (const k of KINDS) (r[k] || []).forEach(x => o.bad.add(k + "｜" + (typeof x === "string" ? x : JSON.stringify(x)))); }
  const l = Object.values(m), seen = {}, sick = {}; for (const o of l) { o.keys.forEach(k => { seen[k] = (seen[k] || 0) + 1; }); o.bad.forEach(k => { sick[k] = (sick[k] || 0) + 1; }); }
  return l.map(o => { const only = [...o.keys].filter(k => seen[k] === 1), like = l.filter(x => x !== o).map(x => ({ id: x.id, n: [...o.keys].filter(k => x.keys.has(k)).length })).sort((a, b) => b.n - a.n)[0] || { id: "", n: 0 };
    return { id: o.id, min: o.ms / 60000, n: o.keys.size, only, like: like.id, pct: o.keys.size ? like.n / o.keys.size : 0, bad: [...o.bad].filter(k => sick[k] === 1) }; }).sort((a, b) => a.only.length - b.only.length || b.pct - a.pct || b.min - a.min);
}
function main(a) {
  const i = a.indexOf("--sizes"), dir = a.find((x, k) => !x.startsWith("--") && k !== i + 1 || (i < 0 && k === 0)); if (!dir) { console.log("要給資料夾"); return 1; }
  const rows = files(dir).flatMap(f => JSON.parse(fs.readFileSync(f, "utf8"))); if (!rows.some(r => r.keys)) { console.log("這份 json 沒有寫量到哪些東西（keys）：用新的 ui_reach.cjs 再跑一次"); return 1; }
  if (a.includes("--heavy")) { for (const o of heavies(rows)) console.log(`${o.name}｜表上 ${o.table}｜量到 ${o.real.toFixed(1)}｜${o.n} 種，每種 ${o.min.toFixed(2)} 分鐘${Math.abs(o.real / o.table - 1) > OFF ? "｜差兩成以上，改表" : ""}`); return 0; }
  for (const r of same(rows, i >= 0 ? a[i + 1].split(",") : null)) console.log(`${r.id}｜${r.min.toFixed(1)} 分鐘｜量到 ${r.n}｜只有這裡 ${r.only.length}${r.only.length ? "（" + r.only.slice(0, 4).join("、") + "）" : ""}｜最像 ${r.like} ${Math.round(r.pct * 100)}%${r.bad.length ? `｜只有這裡抓到 ${r.bad.length} 件` : ""}`);
  return 0;
}
// 每一組：表上幾倍、這次量到幾倍。平常的畫面＝1 倍
function heavies(rows) {
  const { HEAVY } = require("./cloud_check.cjs"), g = HEAVY.map(([re, x]) => ({ name: String(re), x, l: [] })).concat({ name: "平常", x: 1, l: [] }), m = {}, seen = new Set();
  for (const r of rows) { const k = r.id + "|" + r.size; if (seen.has(k)) continue; seen.add(k); m[r.id] = (m[r.id] || 0) + (r.ms || 0) / 180000; }
  for (const [id, min] of Object.entries(m)) { const i = HEAVY.findIndex(([re]) => re.test(id)); g[i < 0 ? HEAVY.length : i].l.push(min); }
  const avg = l => l.reduce((a, b) => a + b, 0) / l.length, base = avg(g[HEAVY.length].l); return g.filter(o => o.l.length).map(o => ({ name: o.name, table: o.x, real: avg(o.l) / base, n: o.l.length, min: avg(o.l) }));
}
// 表過時了沒：全部量完自己對一次（cloud_check.cjs 的 sum）。差兩成以上、那一組至少三種才算；只提醒，不擋（GitHub 的機器有快有慢）
const OFF = 0.2, stale = rows => heavies(rows).filter(o => o.n >= 3 && Math.abs(o.real / o.table - 1) > OFF).map(o => `⚠ 分台的倍數過時了：${o.name} 表上 ${o.table} 倍，這次量到 ${o.real.toFixed(1)} 倍（${o.n} 種）。${o.real < o.table ? "其實還有空位，先改表再說滿了" : "那幾台會超過時間"}：改 cloud_check.cjs 的 HEAVY`);
module.exports = { same, heavies, stale };
if (require.main === module) process.exit(main(process.argv.slice(2)));
