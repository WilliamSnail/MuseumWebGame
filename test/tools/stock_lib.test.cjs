// 機關房的庫存（tools/content/scene/stock_lib.cjs）：node test/tools/stock_lib.test.cjs（npm test 也會跑）
const assert = require("assert"), fs = require("fs"), path = require("path");
const { tmpDir } = require("../tmp_dir.cjs");
const K = require("../../tools/content/scene/stock_lib.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const grid = k => Array.from({ length: 8 }, (_, y) => [...Array(7)].map((_, x) => ((x * 3 + y * 5 + k) % 7 < 2 ? "#" : ".")).join(""));
const item = (n, over = {}) => {
  const id = "st-000" + n, scene = Object.assign({ id, map: grid(n), machine: { kind: "shelf", at: [[1, 1]] }, put: [{ id: "boss", foe: "f" + n }] }, over.scene);
  return Object.assign({ id, file: id, kind: "shelf", shape: "s" + n, words: "w" + n, scene, tried: K.stamp(scene), read: { score: 8, of: K.stamp(scene) } }, over, { scene });
};
const day = (date, x) => ({ date, scene: x.scene });

T("指紋跟欄位順序無關，改一個字就不一樣", () => {
  assert.strictEqual(K.stamp({ a: 1, b: [{ c: 2, d: 3 }] }), K.stamp({ b: [{ d: 3, c: 2 }], a: 1 }));
  assert.notStrictEqual(K.stamp({ a: 1 }), K.stamp({ a: 2 }));
});
T("壞的不拿：沒試走、試走後改過、機關還沒上線、id 對不上", () => {
  assert.strictEqual(K.broken(item(1)), "");
  assert.ok(K.broken(item(1, { tried: "" })).includes("沒試走"));
  const x = item(1); x.scene.map = grid(3); assert.ok(K.broken(x).includes("改過"));
  assert.ok(K.broken(item(1, { kind: "hang" })).includes("還沒上線"));
  assert.ok(K.broken(item(1, { file: "st-0009" })).includes("檔名"));
});
T("沒審過的不拿：沒記號、分數不到 7、審完又改過", () => {
  for (const read of [undefined, { score: 6, of: item(1).tried }, { score: 9, of: "000000000000" }]) {
    const x = item(1, { read }); assert.ok(K.unread(x).includes("還沒審過"));
    assert.strictEqual(K.pick("2027-03-10", [x], []), null);
    assert.ok(K.dayErrors({ date: "2027-03-10", cellarScene: x.scene }, [x], []).join().includes("還沒審過"));
  }
});
T("整批抽審：6 張平均 7、沒有低於 6 才放行沒記號的", () => {
  const stock = [1, 2, 3, 4, 5, 6, 7].map(n => item(n, { read: undefined }));
  const gate = scores => ({ samples: scores.map((score, i) => ({ id: stock[i].id, score, of: stock[i].tried })) });
  assert.ok(K.gateOpen(gate([7, 7, 7, 8, 6, 7]), stock));
  assert.ok(!K.gateOpen(gate([9, 9, 9, 9, 9, 5]), stock), "有一張低於 6");
  assert.ok(!K.gateOpen(gate([7, 7, 6, 7, 6, 7]), stock), "平均不到 7");
  assert.ok(!K.gateOpen(gate([8, 8, 8, 8, 8]), stock), "不到 6 張");
  assert.ok(!K.gateOpen({ samples: gate([8, 8, 8, 8, 8, 8]).samples.map(x => ({ ...x, id: stock[0].id })) }, stock), "同一張不能算六次");
  assert.ok(!K.gateOpen(gate([8, 8, 8, 8, 8, 8]), stock.slice(1)), "抽到的已經不在");
});
T("用過的不再拿；同一天重跑拿到同一間", () => {
  const stock = [1, 2, 3].map(n => item(n)), days = [day("2027-01-02", stock[0])];
  for (let d = 10; d < 20; d++) assert.notStrictEqual(K.pick(`2027-03-${d}`, stock, days).id, "st-0001");
  assert.strictEqual(K.pick("2027-03-10", stock, days), K.pick("2027-03-10", stock, days));
  assert.strictEqual(K.unused(stock, days, "2027-01-02").length, 3, "那一天自己用的不算用掉");
  assert.strictEqual(K.pick("2027-03-10", [], days), null);
});
T("跟最近 14 天太像的不拿，隔得夠久可以", () => {
  const a = item(1), twin = item(2, { shape: "s1", scene: { put: [{ id: "boss", foe: "f1" }] } }), near = item(3, { scene: { map: a.scene.map } }), stock = [a, twin, near], days = [day("2027-03-01", a)];
  assert.ok(K.dupe(twin, "2027-03-05", days, stock).includes("外形"));
  assert.ok(K.dupe(near, "2027-03-05", days, stock).includes("只差 0 格"));
  assert.strictEqual(K.pick("2027-03-05", stock, days), null);
  assert.ok(K.pick("2027-03-20", stock, days));
  assert.ok(K.dupe(item(4, { words: "w1" }), "2027-03-05", days, stock.concat(item(4, { words: "w1" }))).includes("同一組字"));
  const mirror = item(5, { scene: { map: a.scene.map.map(r => [...r].reverse().join("")) } }); assert.ok(K.dupe(mirror, "2027-03-05", days, stock).includes("只差 0 格"), "左右翻過來的算同一張");
  assert.ok(K.broken(item(1, { words: "" })).includes("words"));
});
T("劇情場景那天另外放的機關房（決定 0296）：不同層、不同的牠、名字不重複；固定房是機關房就不放", () => {
  const boss = (f, name) => ({ put: [{ id: "boss", foe: f, name }] }), story = { id: "s-x", floor: 1, title: "甲", ...boss("f1a", "白布") };
  const same = item(1, { scene: { floor: 1, title: "乙", ...boss("f2a", "銅牌") } }), foe = item(2, { scene: { floor: 2, title: "丙", ...boss("f1a", "銅牌") } }), title = item(3, { scene: { floor: 2, title: "甲", ...boss("f2a", "銅牌") } }), ok = item(4, { scene: { floor: 2, title: "丁", ...boss("f2b", "銅牌") } });
  assert.ok(K.clash(same.scene, story).includes("同一層")); assert.ok(K.clash(foe.scene, story).includes("牠")); assert.ok(K.clash(title.scene, story).includes("重複")); assert.strictEqual(K.clash(ok.scene, story), "");
  for (let d = 10; d < 20; d++) assert.strictEqual(K.pick(`2027-03-${d}`, [same, foe, title, ok], [], story).id, "st-0004");
  assert.strictEqual(K.pick("2027-03-10", [same], [], story), null);
  const pin = { cellarWeek: { rooms: { 2: "b2-shelves" } } }, plain = { cellarWeek: { rooms: { 1: "b1-aisle" } } };
  const maps = require("../load_shared.cjs").load().SCENE_MAPS, machine = Object.keys(maps).find(k => maps[k].machine);
  assert.strictEqual(K.pinned({ cellarWeek: { rooms: { [maps[machine].floor]: machine } } }), true); assert.strictEqual(K.pinned(plain), false); assert.strictEqual(K.pinned(null), false);
  const day = { date: "2027-03-10", cellarScene: story, cellarRoom: ok.scene };
  assert.deepStrictEqual(K.dayErrors(day, [ok], [], plain), []);
  assert.ok(K.dayErrors(Object.assign({}, day, { cellarRoom: same.scene }), [same], [], null).join().includes("同一層"));
  assert.ok(K.dayErrors({ date: day.date, cellarRoom: ok.scene }, [ok], [], null).join().includes("只在有劇情場景"));
  assert.ok(K.dayErrors(day, [ok], [{ date: "2027-01-01", scene: ok.scene }], null).join().includes("用過"));
});
T("day:check：改過、用過、庫存沒有都擋；劇情場景不管", () => {
  const stock = [item(1), item(2)], ok = { date: "2027-03-05", cellarScene: JSON.parse(JSON.stringify(stock[0].scene)) };
  assert.deepStrictEqual(K.dayErrors(ok, stock, []), []);
  assert.deepStrictEqual(K.dayErrors({ date: "2027-03-05", cellarScene: { id: "r-1a" } }, stock, []), []);
  const changed = JSON.parse(JSON.stringify(ok)); changed.cellarScene.open = "改了"; assert.ok(K.dayErrors(changed, stock, []).join().includes("一模一樣"));
  assert.ok(K.dayErrors(ok, stock, [day("2027-01-01", stock[0])]).join().includes("別天用過"));
  assert.ok(K.dayErrors(ok, [stock[1]], []).join().includes("沒有"));
});
T("從資料夾讀庫存和已經寫好的日子；資料夾沒有就是空的", () => {
  const root = tmpDir("stock-");
  assert.deepStrictEqual([K.loadStock(root), K.loadDays(root)], [[], []]);
  const put = (rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };
  const x = item(1); put("content/cellar/stock/st-0001.json", { id: x.id, kind: x.kind, shape: x.shape, words: x.words, scene: x.scene, tried: x.tried });
  put("content/weeks/2027-W09/d1.json", { date: "2027-03-01", cellarScene: x.scene });
  assert.strictEqual(K.broken(K.loadStock(root)[0]), "");
  assert.strictEqual(K.loadDays(root)[0].date, "2027-03-01");
});
T("抽審過了，從資料夾讀出來的就放行；檔案自己寫 open 不算", () => {
  const root = tmpDir("stockgate-"), put = (rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v)); };
  const all = [1, 2, 3, 4, 5, 6].map(n => item(n, { read: undefined }));
  for (const x of all) put(`content/cellar/stock/${x.id}.json`, { id: x.id, kind: x.kind, shape: x.shape, words: x.words, scene: x.scene, tried: x.tried, open: true });
  assert.ok(K.unread(K.loadStock(root)[0]).includes("還沒審過"));
  put("content/cellar/stock_gate.json", { samples: all.map(x => ({ id: x.id, score: 8, of: x.tried })) });
  assert.strictEqual(K.unread(K.loadStock(root)[0]), "");
});
T("現在 repo 裡的庫存每一間都能用", () => assert.deepStrictEqual(K.loadStock().map(x => [x.id, K.broken(x)]).filter(x => x[1]), []));
T("庫存的場景和每一組字，格式都過", () => {
  const G = require("../load_shared.cjs").load(), { sceneOf } = require("../../tools/content/scene/scene_stock.cjs"), all = K.loadStock();
  const words = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "cellar", "stock_words.json"), "utf8"));
  assert.strictEqual(new Set(words.map(w => w.id)).size, words.length, "字組代號重複");
  for (const x of all) assert.strictEqual(G.scCheck(x.scene).join(), "", x.id);
  for (const x of all) assert.ok(x.shape !== "rect" && x.scene.cut.length, x.id + " 不能是長方形");
  const m = all[0] && all[0].scene; if (!m) return;
  for (const w of words) { const sc = sceneOf(w, m.id); sc.put.forEach((p, i) => { p.at = m.put[i].at; }); assert.strictEqual(G.scCheck(Object.assign(sc, { map: m.map, cut: m.cut, high: m.high, lamps: m.lamps, start: m.start, decor: [], machine: m.machine })).join(), "", w.id); }
});
console.log(`stock_lib: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
