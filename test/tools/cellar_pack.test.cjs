// 地下常設房（content/cellar/maps → shared/cellar/scene_maps.js，決定 0207）：有沒有跟上、每間走不走得通
const assert = require("assert"), fs = require("fs"), path = require("path");
const { maps, poolSource, scenes, source, talkSource, tooEarly } = require("../../tools/content/pack/cellar_pack.cjs");
const { tmpDir } = require("../tmp_dir.cjs");
const G = require("../load_shared.cjs").load(), ROOT = path.join(__dirname, "..", "..");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
T("打包有跟上", () => assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "cellar", "scene_maps.js"), "utf8").replace(/\r/g, ""), source(maps()), "跑 node tools/content/pack/cellar_pack.cjs"));
T("燈下聊天：打包有跟上", () => assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "cellar", "rest_talk.js"), "utf8").replace(/\r/g, ""), talkSource(), "跑 node tools/content/pack/cellar_pack.cjs"));
T("常設場景：打包有跟上、每場都過檢查、寫在哪張底圖上", () => { assert.strictEqual(fs.readFileSync(path.join(__dirname, "..", "..", "shared", "cellar", "scene_pool.js"), "utf8").replace(/\r/g, ""), poolSource(scenes()), "跑 node tools/content/pack/cellar_pack.cjs"); for (const sc of Object.values(scenes())) { assert.deepStrictEqual(JSON.parse(JSON.stringify(G.scCheck(sc))), [], sc.id); assert.ok(G.SCENE_MAPS[sc.base] && G.SCENE_MAPS[sc.base].floor === sc.floor, sc.id + " 的 base 要是那層的底圖"); } });
T("常設場景：還要超過 7 天才輪到的，不放進場景檔", () => {
  assert.deepStrictEqual(tooEarly(Object.values(scenes()), G.todayStr()), []);
  assert.strictEqual(tooEarly([{ id: "r-a", since: "2030-01-15" }, { id: "r-b", since: "2030-01-08" }, { id: "r-c" }], "2030-01-01").length, 1, "14 天要擋；剛好 7 天、沒寫 since 的不擋");
  const { list, put } = require("../../tools/content/scene/scene_later.cjs"), led = { extend: { scenesLater: { list: [{ id: "r-a", since: "2030-01-15" }, { id: "r-b", since: "2030-01-08" }] } } };
  assert.deepStrictEqual(list(led, "2030-01-01").map(x => x.ready), [true, false], "早的排前面，7 天內才算到了");
  const saved = {}; assert.deepStrictEqual(put(led, "2030-01-01", (id, sc) => { saved[id] = sc; }), ["r-b"]); assert.ok(saved["r-b"] && !saved["r-a"]); assert.deepStrictEqual(led.extend.scenesLater.list.map(s => s.id), ["r-a"], "搬走的從帳本拿掉，還沒到的留著");
});
// 每間的檢查寫在 map_check.mjs：這裡、開發版畫地圖的頁、存檔都用同一份
const clone = x => JSON.parse(JSON.stringify(x)), set = (rows, x, y, c) => rows.map((r, i) => (i === y ? r.slice(0, x) + c + r.slice(x + 1) : r));
(async () => {
  const C = await import("../../tools/content/scene/map_check.mjs"), E = require("../../tools/content/scene/map_edit.cjs"), raw = E.maps(ROOT), says = m => C.mapErrors(m).map(e => e.t).join("｜"), base = raw.find(m => m.id === "b1-shelf"), broken = f => { const m = clone(base); f(m); return m; };
  for (const m of raw) T(m.id, () => { assert.deepStrictEqual(C.mapErrors(m), []); assert.deepStrictEqual(C.sceneErrors(m, E.scenes(ROOT)), []); assert.strictEqual(C.mapText(m), fs.readFileSync(path.join(ROOT, "content", "cellar", "maps", m.id + ".json"), "utf8").replace(/\r/g, ""), "排版跟畫地圖的頁存出來的不一樣（用 #sceneedit 存一次，或照別的檔排）"); });
  T("壞的地圖擋得住：走不到、太近、站不上去、擺在走道、字元和大小不對、少了東西", () => {
    assert.match(says(broken(m => { m.map = m.map.map((r, y) => (y === 4 ? "#######" : r)); })), /走不到/); assert.match(says(broken(m => { m.foes[0] = [3, 5]; })), /太近/); assert.match(says(broken(m => { m.map = set(m.map, 3, 7, "#"); })), /站不上去/);
    assert.match(says(broken(m => { m.high = m.high.map(r => r.replace(/./g, "0")); m.high = set(m.high, 0, 0, "2"); })), /走不到 0,0/, "壹次只能爬一階"); assert.match(says(broken(m => { m.decor = [["lostbox", 3, 5]]; })), /走道中間/); assert.match(says(broken(m => { m.decor = [["nope", 0, 0]]; })), /沒有「nope」/);
    assert.match(says(broken(m => { m.map = set(m.map, 0, 0, "x"); })), /只用/); assert.match(says(broken(m => { m.high.pop(); })), /high 要/); assert.match(says(broken(m => { m.puts.pop(); })), /至少各三個/); assert.match(says(broken(m => { m.lamps = [[9, 0]]; })), /在地圖裡/); assert.match(says(broken(m => { m.starts = []; })), /至少一格/);
  });
  T("點不到的格子擋得住：兩階的高台疊了兩排，正後面那排整格看不到", () => { const wall = (...ys) => C.tapCheck(broken(x => { x.map = x.map.map(() => "......."); x.high = x.high.map((r, y) => String(ys.includes(y) ? 2 : 0).repeat(7)); })).bad; assert.deepStrictEqual(wall(4), []); const l = wall(4, 5); assert.ok(l.length >= 6 && l.every(e => e.at[1] === 3 && /點不到/.test(e.t)), JSON.stringify(l)); });
  T("底圖改了，寫在上面的場景走不到就擋", () => { const sc = E.scenes(ROOT).find(x => x.base === "b1-shelf" && !x.map), at = sc.put[0].at, m = broken(x => { x.map = set(x.map, at[0], at[1], "#"); }); assert.match(C.sceneErrors(m, [sc]).map(e => e.t).join(), new RegExp(sc.id)); });
  // 存檔：在暫存資料夾做，不碰真的檔
  const tmp = tmpDir("sceneedit-"), dir = path.join(tmp, "content", "cellar", "maps"), at = id => path.join(dir, id + ".json"); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(at("b1-shelf"), C.mapText(base)); let packed = 0; const o = { root: tmp, write: () => { packed++; } }, why = r => r.bad.map(e => e.t).join();
  const next = broken(m => { m.lamps = [[5, 5]]; }), save = b => E.save(b, o), R = { bad: await save({ map: broken(m => { m.foes[0] = [3, 5]; }), from: base }), stale: await save({ map: next, from: next }), name: await save({ map: Object.assign(clone(base), { id: "../../x" }), from: base }), floor: await save({ map: Object.assign(clone(base), { id: "b2-shelf" }), add: true }), odd: await save({ map: Object.assign(clone(base), { extra: 1 }), from: base }), dup: await save({ map: next, add: true }), none: await save({ map: Object.assign(clone(base), { id: "b1-new" }) }) }, still = fs.readFileSync(at("b1-shelf"), "utf8"), packed0 = packed;
  const good = await save({ map: next, from: base }), add = await save({ map: Object.assign(clone(base), { id: "b1-new" }), add: true });
  T("存檔：沒過檢查、別人改過、名字不對、有不認得的欄位，都不寫", () => { assert.match(why(R.bad), /太近/); assert.match(why(R.stale), /別的地方改過/); assert.match(why(R.name), /名字要像/); assert.match(why(R.floor), /floor/); assert.match(why(R.odd), /不認得/); assert.match(why(R.dup), /已經有/); assert.match(why(R.none), /沒有「b1-new」/); assert.strictEqual(still, C.mapText(base)); assert.strictEqual(packed0, 0); });
  T("存檔：過了就寫，讀回來一樣，也打包", () => { assert.ok(good.ok && add.ok); assert.deepStrictEqual(JSON.parse(fs.readFileSync(at("b1-shelf"), "utf8")), next); assert.ok(fs.existsSync(at("b1-new"))); assert.strictEqual(packed, 2); });
  T("只收這台電腦自己開的頁面", () => { const q = (ip, origin) => E.mine({ socket: { remoteAddress: ip }, headers: { host: "localhost:5173", origin } }); assert.ok(q("::1", "http://localhost:5173") && q("127.0.0.1")); assert.ok(!q("::1", "https://example.com") && !q("192.168.1.9", "http://localhost:5173")); });
  console.log(`地下常設房：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
