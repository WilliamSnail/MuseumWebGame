// 開發版畫地圖的頁（#sceneedit，web/src/core/scene_edit.js）讀檔、存檔的地方。vite.config.js 掛上，只有 npm run dev 有；正式打包沒有伺服器，也就沒有這個。
//   GET  /__sceneedit         { maps: 全部的地圖（原始檔，含 what）, scenes: 用得到的場景 }
//   POST /__sceneedit         { map, from: 讀進來時的樣子, add: 新的一張 } → 檢查沒過、別人改過就不寫；過了照原本的排版寫檔，再打包 shared/cellar/scene_maps.js
// 檢查用 map_check.mjs，跟 npm test 同一份。只收這台電腦自己開的頁面（別的網站、區網上的別台都不收）
const fs = require("fs"), path = require("path"), pack = require("../pack/cellar_pack.cjs");
const ROOT = path.join(__dirname, "..", "..", ".."), AT = "/__sceneedit", ID = /^b([1-5])-[a-z]+$/, LOCAL = ["127.0.0.1", "::1", "::ffff:127.0.0.1"];
const load = f => JSON.parse(fs.readFileSync(f, "utf8")), same = (a, b) => JSON.stringify(a) === JSON.stringify(b), dirOf = root => path.join(root, "content", "cellar", "maps");
const maps = root => fs.readdirSync(dirOf(root)).filter(f => f.endsWith(".json")).sort().map(f => load(path.join(dirOf(root), f)));
// 常設場景，加上每天的 dN.json 寫的 cellarScene
function scenes(root) {
  const weeks = path.join(root, "content", "weeks"), out = Object.values(pack.scenes(path.join(root, "content", "cellar", "scenes"))); if (!fs.existsSync(weeks)) return out;
  for (const w of fs.readdirSync(weeks)) { const d = path.join(weeks, w); if (!fs.statSync(d).isDirectory()) continue; for (const f of fs.readdirSync(d)) if (/^d[1-7]\.json$/.test(f)) { const j = load(path.join(d, f)); for (const s of [j.cellarScene, j.cellarRoom]) if (s) out.push(s); } }
  return out;
}
async function save({ map, from, add } = {}, { root = ROOT, write = pack.write } = {}) {
  const C = await import("./map_check.mjs"), id = map && map.id, no = (...t) => ({ ok: false, bad: t.map(x => (typeof x === "string" ? { t: x } : x)) });
  if (!ID.test(id || "")) return no("名字要像 b1-shelf：b、第幾層、短線、英文小寫"); if (+ID.exec(id)[1] !== map.floor) return no(`${id} 是 B${ID.exec(id)[1]} 的名字，floor 卻寫 ${map.floor}`);
  const file = path.join(dirOf(root), id + ".json"), has = fs.existsSync(file);
  if (add && has) return no(`已經有「${id}」，換一個名字`); if (!add && !has) return no(`沒有「${id}」這張，要存成新的一張`); if (!add && !same(load(file), from)) return no("這張圖在別的地方改過了。先重新讀檔，不然會把別人改的蓋掉");
  let text; try { text = C.mapText(map); } catch (e) { return no(e.message); }
  const bad = C.mapErrors(map); if (!bad.length) bad.push(...C.tapCheck(map).bad, ...C.sceneErrors(map, scenes(root))); if (bad.length) return no(...bad);
  fs.writeFileSync(file, text); write(); return { ok: true, file: `content/cellar/maps/${id}.json` };
}
const body = req => new Promise((ok, no) => { let s = ""; req.setEncoding("utf8"); req.on("data", d => { s += d; if (s.length > 1e5) { no(new Error("太大")); req.destroy(); } }); req.on("end", () => ok(s)); req.on("error", no); });
const mine = req => LOCAL.includes(req.socket.remoteAddress) && (!req.headers.origin || req.headers.origin.replace(/^https?:\/\//, "") === req.headers.host);
function mapEditPlugin(root = ROOT) {
  return { name: "scene-edit", apply: "serve", configureServer(server) {
    server.middlewares.use(async (req, res, next) => {
      if (String(req.url).split("?")[0] !== AT) return next();
      const say = (code, o) => { res.statusCode = code; res.setHeader("Content-Type", "application/json; charset=utf-8"); res.end(JSON.stringify(o)); };
      try {
        if (!mine(req)) return say(403, { ok: false, bad: [{ t: "只收這台電腦自己開的頁面" }] });
        if (req.method === "GET") return say(200, { maps: maps(root), scenes: scenes(root) });
        if (req.method !== "POST" || !/^application\/json/.test(req.headers["content-type"] || "")) return say(405, { ok: false, bad: [{ t: "只收 JSON" }] });
        const r = await save(JSON.parse(await body(req)), { root }); say(r.ok ? 200 : 422, r);
      } catch (e) { say(500, { ok: false, bad: [{ t: "存檔壞了：" + e.message }] }); }
    });
  } };
}
module.exports = { mapEditPlugin, maps, save, scenes, mine };
