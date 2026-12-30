// 把 content/map/館外.json 打包成 shared/world/map_data.js（圖書館「地圖」頁籤讀的點，11-16；規格 docs/規劃/劇情/主線拓展規劃稿.md 第伍節）。
// 網頁不能直接讀 content/，所以轉成壹個進 repo 的 js 檔。內容由排程在「揭露當天」寫進 content/map/館外.json（只增不減；後面的不能先寫）。
// 帳本大事表的館外事件（main.core.events 有 spot 和 line 的）寫到那天，這支會自己把那句加進去（sync；點還沒有就照 world.mapPlan 建），不用手寫 JSON。day:new 和 day:check --fix 也會跑。
// 底圖也在這裡畫（map_draw.cjs → web/public/map/town-<步>.svg）：只留最近兩步（資料會早一天寫好，今天的還要在）。
// 改了就跑 node tools/content/pack/map_pack.cjs；npm test 會檢查有沒有跟上（test/web/map.test.cjs）。copy_shared.cjs 也會順手跑。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const { drawTown, stampOf } = require("./map_draw.cjs");
const KEEP = ["id", "name", "layer", "from", "x", "y", "icon", "line", "need", "more", "short", "place", "read"]; // source 是給審的人看的，不進遊戲
function spots(file = path.join(ROOT, "content", "map", "館外.json")) {
  if (!fs.existsSync(file)) return [];
  let o; try { o = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error("地圖：讀不出來", e.message); return []; }
  const list = o && Array.isArray(o.spots) ? o.spots : [];
  return list.filter(s => s && typeof s.id === "string").map(s => { const r = {}; KEEP.forEach(k => { if (s[k] !== undefined) r[k] = s[k]; }); if (Array.isArray(r.more)) r.more = r.more.map(m => Object.assign({ from: m.from, line: m.line }, m.read ? { read: m.read } : {})); return r; }).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1));
}
// 旅客平常在哪裡（content/map/旅客.json，12-25）：地圖的名單只從這裡來
const PEOPLE = path.join(ROOT, "content", "map", "旅客.json");
function people(file = PEOPLE) {
  const o = JSON.parse(fs.readFileSync(file, "utf8"));
  return { list: o.people, hide: Object.keys(o.skip || {}).filter(k => o.skip[k].hide) };
}
const HEAD = "// tools/content/pack/map_pack.cjs 產生的，不要改（改 content/map/館外.json，再跑 node tools/content/pack/map_pack.cjs）。\n// 館外地圖的點（揭露當天才寫進去）：規則在 shared/world/map.js，畫面在 web/src/rooms/ui_map.js。\n";
const bends = (file = path.join(ROOT, "content", "map", "館外.json")) => { try { return JSON.parse(fs.readFileSync(file, "utf8")).bend || []; } catch (e) { return []; } };
// 底圖：[{ to, file, stamp }]，最近兩步
const towns = (list, bend = bends()) => [0].concat(bend.map(b => b.to)).slice(-2).map(to => ({ to, file: `town-${Math.round(to * 100)}.svg`, stamp: stampOf(list, to) }));
const source = (list, bend = bends(), who = people()) => HEAD + "export const MAP_SPOTS = " + JSON.stringify(list).replace(/\},\{/g, "},\n{") + ";\nexport const MAP_BEND = " + JSON.stringify(bend) + ";\nexport const MAP_TOWN = " + JSON.stringify(Object.fromEntries(towns(list, bend).map(t => [String(t.to), `/map/${t.file}?v=${t.stamp}`]))) + ";\nexport const MAP_PEOPLE = " + JSON.stringify(who.list).replace(/\},\{"id"/g, "},\n{\"id\"") + ";\nexport const MAP_HIDE = " + JSON.stringify(who.hide) + ";\n";
function write() {
  const f = path.join(ROOT, "shared", "world", "map_data.js"), list = spots(), s = source(list), dir = path.join(ROOT, "web", "public", "map"), T = towns(list);
  T.forEach(t => { const p = path.join(dir, t.file); if (!fs.existsSync(p) || !fs.readFileSync(p, "utf8").includes(`<!-- ${t.stamp} -->`)) fs.writeFileSync(p, drawTown(list, t.to)); });
  fs.readdirSync(dir).filter(x => /^town-\d+\.svg$/.test(x) && !T.some(t => t.file === x)).forEach(x => fs.unlinkSync(path.join(dir, x)));
  if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) fs.writeFileSync(f, s);
  return f;
}
// 帳本排好的館外句子 → 館外.json。isWritten(week, day)：那天的檔有了沒（後面的不能先寫）。回傳加了哪幾句
// findRead(線索 id)：那條線索在哪本書、哪個房間、哪幅特展讀到的（地圖上「在哪裡讀到的」）
function syncSpots(map, ledger, isWritten, findRead = () => null) {
  const { dateOf } = require("../story/event_check.cjs"), { whenOf } = require("../story/map_plan.cjs"), L = ledger || {}, added = [];
  const plan = (L.world && L.world.mapPlan && L.world.mapPlan.list) || [], events = (L.main && L.main.core && L.main.core.events) || [];
  events.filter(e => e && e.spot && e.line && isWritten(e.week, e.day || "d1")).forEach(e => {
    const from = dateOf(e), source = `${e.week}/${e.id}`, s = map.spots.find(x => x.id === e.spot), p = plan.find(x => x.id === e.spot);
    if (!s && !p) return;
    const read = e.where === "市場" ? [{ kind: "market", title: e.title, date: from }] : [{ kind: "book", title: e.title, date: from }];
    if (!s) map.spots.push({ id: p.id, name: p.name, layer: p.layer === "L0" ? "L1" : p.layer, from, x: p.x, y: p.y, icon: p.icon || "pin", line: e.line, source, read });
    else if (s.source === source || (s.more || []).some(m => m.source === source)) return;
    else s.more = (s.more || []).concat({ from, line: e.line, source, read }).sort((a, b) => (a.from < b.from ? -1 : 1));
    added.push(`${from} ${e.spot}：${e.line}`);
  });
  // 普通的地方（計畫裡自己有 line，不是館外事件帶出來的）：寫到那天就放
  plan.filter(p => p.line && p.date && !map.spots.some(x => x.id === p.id)).forEach(p => {
    const w = whenOf(p.date); if (!isWritten(w.week, w.day)) return;
    map.spots.push({ id: p.id, name: p.name, layer: p.layer, from: p.date, x: p.x, y: p.y, icon: p.icon || "pin", line: p.line, source: `${w.week}/${p.id}` }); added.push(`${p.date} ${p.id}：${p.line}`);
  });
  // 位置、圖示、短名字照計畫（只改帳本一處）；畫到第幾步寫到那天才抄
  map.spots.forEach(s => {
    const p = plan.find(x => x.id === s.id), before = JSON.stringify(s);
    if (p) ["x", "y", "icon", "short", "place"].forEach(k => { if (p[k] !== undefined) s[k] = p[k]; });
    if (s.need && !s.read) { const r = findRead(s.need); if (r) s.read = [r]; }
    if (JSON.stringify(s) !== before) added.push(`${s.id}：位置、圖示或出處`);
  });
  const bend = ((L.world && L.world.mapPlan && L.world.mapPlan.bend) || []).filter(b => isWritten(b.week, b.day)).map(b => ({ from: dateOf(b), to: b.to }));
  if (JSON.stringify(bend) !== JSON.stringify(map.bend || [])) { map.bend = bend; added.push("地圖的畫法往前一步"); }
  return added;
}
// 帳本排好日期的旅客句子（world.mapPlan.people）→ 旅客.json。回傳加了哪幾句
function syncPeople(who, ledger, isWritten) {
  const { dateOf } = require("../story/event_check.cjs"), rows = (ledger && ledger.world && ledger.world.mapPlan && ledger.world.mapPlan.people) || [], added = [];
  rows.filter(r => isWritten(r.week, r.day)).forEach(r => {
    const p = who.people.find(x => x.id === r.id), from = dateOf(r); if (!p || (p.next || []).some(n => n.from === from)) return;
    p.next = (p.next || []).concat({ from, line: r.line }); added.push(`${from} ${r.id}：${r.line}`);
  });
  return added;
}
// 線索 id → 讀到它的地方
function readOf(root) {
  const found = new Map(), dir = path.join(root, "content", "weeks"), KIND = { books: "book", rooms: "room", adds: "room", show: "show" };
  const walk = (o, kind, date) => { if (!o || typeof o !== "object") return; const c = typeof o.clue === "string" ? o.clue : o.clue && o.clue.id; if (c && kind && o.title && !found.has(c)) found.set(c, { kind, id: o.id, title: o.title, date }); Object.values(o).forEach(v => walk(v, kind, date)); };
  fs.readdirSync(dir).filter(w => /^\d{4}-W\d{2}$/.test(w)).sort().forEach(w => fs.readdirSync(path.join(dir, w)).filter(f => /^d[1-7]\.json$/.test(f)).sort().forEach(f => { const d = JSON.parse(fs.readFileSync(path.join(dir, w, f), "utf8")); Object.keys(KIND).forEach(k => walk(d[k], KIND[k], d.date)); }));
  return id => found.get(id) || null;
}
function sync(root = ROOT) {
  const f = path.join(root, "content", "map", "館外.json"), read = x => JSON.parse(fs.readFileSync(x, "utf8")), map = read(f);
  const L = read(path.join(root, "content", "story", "帳本.json")), done = (w, d) => fs.existsSync(path.join(root, "content", "weeks", w, d + ".json")), pf = path.join(root, "content", "map", "旅客.json");
  const added = syncSpots(map, L, done, readOf(root));
  if (added.length) fs.writeFileSync(f, JSON.stringify(map, null, 2) + "\n");
  if (!fs.existsSync(pf)) return added;
  const who = read(pf), more = syncPeople(who, L, done);
  if (more.length) fs.writeFileSync(pf, JSON.stringify(who, null, 2) + "\n");
  return added.concat(more);
}
module.exports = { spots, people, bends, towns, source, write, syncSpots, syncPeople, readOf, sync };
if (require.main === module) { sync().forEach(x => console.log("地圖換了：" + x)); console.log("寫好了", write()); }
