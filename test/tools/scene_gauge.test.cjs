// 機關房量法工具：每種過法都有數字、認得出底圖帶的機關
const assert = require("assert"), path = require("path"), fs = require("fs");
const { load } = require("../load_shared.cjs"), { gauge, machineOf } = require("../../tools/content/scene/scene_gauge.cjs");
const G = load(), sc = JSON.parse(fs.readFileSync(path.join(__dirname, "../../content/cellar/scenes/r-4j.json"), "utf8"));
const rows = gauge(G, sc, "mid", 10);
assert.deepStrictEqual(rows.map(r => r.kind).sort(), [...new Set(sc.ways.map(w => w.kind))].sort());
for (const r of rows) assert.ok(r.win >= 0 && r.win <= 1 && r.rounds > 0 && r.machine >= 0 && r.hits >= r.chain && r.r1 <= r.r2 && r.r2 <= r.win + 1e-9, JSON.stringify(r));
assert.ok(rows.some(r => r.hits > 0), "排架間的書架壓得到牠，要量得到");
assert.ok(machineOf(G, sc), "底圖帶的機關要認得");
console.log("機關房量法：4 項都過");
