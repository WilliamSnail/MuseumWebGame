// 把 content/map/館外.json 打包成 shared/world/map_data.js（圖書館「地圖」頁籤讀的點，11-16；規格 docs/規劃/劇情/主線拓展規劃稿.md 第伍節）。
// 網頁不能直接讀 content/，所以轉成壹個進 repo 的 js 檔。內容由排程在「揭露當天」寫進 content/map/館外.json（只增不減；後面的不能先寫）。
// 帳本大事表的館外事件（main.core.events 有 spot 和 line 的）寫到那天，這支會自己把那句加進去（sync；點還沒有就照 world.mapPlan 建），不用手寫 JSON。day:new 和 day:check --fix 也會跑。
// 改了就跑 node tools/content/pack/map_pack.cjs；npm test 會檢查有沒有跟上（test/web/map.test.cjs）。copy_shared.cjs 也會順手跑。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", "..");
const KEEP = ["id", "name", "layer", "from", "x", "y", "icon", "line", "npc", "need", "more"]; // source 是給審的人看的，不進遊戲
function spots(file = path.join(ROOT, "content", "map", "館外.json")) {
  if (!fs.existsSync(file)) return [];
  let o; try { o = JSON.parse(fs.readFileSync(file, "utf8")); } catch (e) { console.error("地圖：讀不出來", e.message); return []; }
  const list = o && Array.isArray(o.spots) ? o.spots : [];
  return list.filter(s => s && typeof s.id === "string").map(s => { const r = {}; KEEP.forEach(k => { if (s[k] !== undefined) r[k] = s[k]; }); if (Array.isArray(r.more)) r.more = r.more.map(m => ({ from: m.from, line: m.line })); return r; }).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : a.id < b.id ? -1 : 1));
}
const HEAD = "// tools/content/pack/map_pack.cjs 產生的，不要改（改 content/map/館外.json，再跑 node tools/content/pack/map_pack.cjs）。\n// 館外地圖的點（揭露當天才寫進去）：規則在 shared/world/map.js，畫面在 web/src/rooms/ui_map.js。\n";
const source = list => HEAD + "export const MAP_SPOTS = " + JSON.stringify(list).replace(/\},\{/g, "},\n{") + ";\n";
function write() { const f = path.join(ROOT, "shared", "world", "map_data.js"), s = source(spots()); if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) fs.writeFileSync(f, s); return f; }
// 帳本排好的館外句子 → 館外.json。isWritten(week, day)：那天的檔有了沒（後面的不能先寫）。回傳加了哪幾句
function syncSpots(map, ledger, isWritten) {
  const { dateOf } = require("../story/event_check.cjs"), L = ledger || {}, added = [];
  const plan = (L.world && L.world.mapPlan && L.world.mapPlan.list) || [], events = (L.main && L.main.core && L.main.core.events) || [];
  events.filter(e => e && e.spot && e.line && isWritten(e.week, e.day || "d1")).forEach(e => {
    const from = dateOf(e), source = `${e.week}/${e.id}`, s = map.spots.find(x => x.id === e.spot), p = plan.find(x => x.id === e.spot);
    if (!s && !p) return;
    if (!s) map.spots.push({ id: p.id, name: p.name, layer: p.layer === "L0" ? "L1" : p.layer, from, x: p.x, y: p.y, icon: p.icon || "pin", line: e.line, npc: p.npc || [], source });
    else if (s.source === source || (s.more || []).some(m => m.source === source)) return;
    else s.more = (s.more || []).concat({ from, line: e.line, source }).sort((a, b) => (a.from < b.from ? -1 : 1));
    added.push(`${from} ${e.spot}：${e.line}`);
  });
  return added;
}
function sync(root = ROOT) {
  const f = path.join(root, "content", "map", "館外.json"), read = x => JSON.parse(fs.readFileSync(x, "utf8")), map = read(f);
  const added = syncSpots(map, read(path.join(root, "content", "story", "帳本.json")), (w, d) => fs.existsSync(path.join(root, "content", "weeks", w, d + ".json")));
  if (added.length) fs.writeFileSync(f, JSON.stringify(map, null, 2) + "\n");
  return added;
}
module.exports = { spots, source, write, syncSpots, sync };
if (require.main === module) { sync().forEach(x => console.log("地圖換了：" + x)); console.log("寫好了", write()); }
