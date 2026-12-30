// 把 content/cellar/maps/*.json 打包成 shared/cellar/scene_maps.js（網頁和伺服器共用的地下常設房，決定 0207）。
// 內容改了就跑 node tools/content/pack/cellar_pack.cjs；上線（copy_shared.cjs、regen.cjs）也會順手跑，npm test 檢查有沒有跟上、每間走不走得通（test/tools/cellar_pack.test.cjs）。
const fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "..", "..", ".."), KEYS = ["floor", "name", "say", "fixed", "map", "cut", "machine", "high", "lamps", "decor", "start", "starts", "foes", "puts", "entry", "goal"];
function maps(dir = path.join(ROOT, "content", "cellar", "maps")) {
  const out = {};
  for (const f of fs.readdirSync(dir).sort()) { if (!f.endsWith(".json")) continue; const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (o.id + ".json" !== f) throw new Error(`${f} 的 id 要跟檔名一樣`); out[o.id] = Object.fromEntries(KEYS.filter(k => o[k] !== undefined).map(k => [k, o[k]])); }
  return out;
}
const HEAD = "// tools/content/pack/cellar_pack.cjs 產生的，不要改（改 content/cellar/maps/*.json，再跑 node tools/content/pack/cellar_pack.cjs）。\n// 地下收藏庫的常設房：map 用字畫（. 地　~ 水　# 柱子　= 打過蠟　% 白布），欄位說明在 content/cellar/README.md。\n";
const source = m => HEAD + "export const SCENE_MAPS = " + JSON.stringify(m) + ";\n";
// 常設場景（content/cellar/scenes/*.json，壹場一檔）：寫在哪張底圖上，輪到那張的那壹週就開這場（shared/cellar/scene.js 的 scBases）
function scenes(dir = path.join(ROOT, "content", "cellar", "scenes")) {
  const out = {}; if (!fs.existsSync(dir)) return out;
  for (const f of fs.readdirSync(dir).sort()) { if (!f.endsWith(".json")) continue; const o = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")); if (o.id + ".json" !== f) throw new Error(`${f} 的 id 要跟檔名一樣`); out[o.id] = o; } return out;
}
// 場景檔會打包進網頁，玩家看得到：開始輪流的日子還有超過 7 天的，先放帳本 extend.scenesLater（12-24）
const EARLY = 7, tooEarly = (list, today) => list.filter(s => s.since && Date.parse(s.since) - Date.parse(today) > EARLY * 86400000).map(s => `${s.id} 離開始輪流還有超過 ${EARLY} 天，現在放玩家就看得到：先放帳本 extend.scenesLater（npm run scene -- later）`);
const poolSource = m => "// tools/content/pack/cellar_pack.cjs 產生的，不要改（改 content/cellar/scenes/*.json，再跑 node tools/content/pack/cellar_pack.cjs）。\nexport const SCENE_POOL = " + JSON.stringify(m) + ";\n";
const put = (f, s) => { if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) fs.writeFileSync(f, s); return f; };
const talkSource = () => "// tools/content/pack/cellar_pack.cjs 產生的，不要改（改 content/cellar/rest_talk.json，再跑 node tools/content/pack/cellar_pack.cjs）。\nexport const REST_TALK = " + JSON.stringify(JSON.parse(fs.readFileSync(path.join(ROOT, "content", "cellar", "rest_talk.json"), "utf8"))) + ";\n";
function write() { put(path.join(ROOT, "shared", "cellar", "rest_talk.js"), talkSource()); put(path.join(ROOT, "shared", "cellar", "scene_pool.js"), poolSource(scenes())); const f = path.join(ROOT, "shared", "cellar", "scene_maps.js"), s = source(maps()); if (!fs.existsSync(f) || fs.readFileSync(f, "utf8") !== s) fs.writeFileSync(f, s); return f; }
module.exports = { maps, scenes, source, poolSource, talkSource, tooEarly, write };
if (require.main === module) console.log("寫好了", write());
