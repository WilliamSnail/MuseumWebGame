// 館外地圖（圖書館「地圖」頁籤，11-16）：打包跟上 content/map/館外.json、兩階亮度（日期到＝輪廓、拿到線索＝亮字）、晚進來補讀、四片透明片、新點只標壹次。
const fs = require("fs"), path = require("path");
const { load } = require("../load_shared.cjs");
const pack = require("../../tools/content/pack/map_pack.cjs");
const G = load();
let fails = 0;
const ok = (c, m) => { if (!c) { fails++; console.log("  ✗", m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}（得到 ${JSON.stringify(a)}，要 ${JSON.stringify(b)}）`);

// 1. 網頁的資料跟 content/map/館外.json 一致（沒跟上就跑 node tools/content/pack/map_pack.cjs）
const f = path.join(__dirname, "..", "..", "shared", "world", "map_data.js");
ok(fs.readFileSync(f, "utf8") === pack.source(pack.spots()), "shared/world/map_data.js 沒跟上 content/map/館外.json（跑 node tools/content/pack/map_pack.cjs）");
ok(Array.isArray(G.MAP_SPOTS) && G.MAP_SPOTS.every(s => !("source" in s)), "網頁資料不含 source");

const S = [
  { id: "m-a", name: "巷口", layer: "L1", from: "2026-11-16", x: 30, y: 78, icon: "lamp", line: "路燈下有人在數街。", npc: ["c-umbrella"], need: "c-x" },
  { id: "m-b", name: "橋頭", layer: "L1", from: "2026-11-16", x: 40, y: 58, icon: "bridge", line: "一塊牌。" },
  { id: "m-c", name: "往來", layer: "L3", from: "2026-11-23", x: 50, y: 36, icon: "blank", line: "空心章。" },
  { id: "m-d", name: "壹頁", layer: "L4", from: "2026-11-30", x: 50, y: 3, icon: "blank", line: "分冊號。" },
];
const ids = l => l.map(s => s.id);
// 2. 日期：沒到的不出現
eq(ids(G.mapSpots("2026-11-15", {}, S)), [], "11-15 還沒有點");
eq(ids(G.mapSpots("2026-11-16", {}, S)), ["m-a", "m-b"], "11-16 兩個點");
eq(ids(G.mapSpots("2026-11-30", {}, S)), ["m-a", "m-b", "m-c", "m-d"], "11-30 四個點");
// 3. 兩階亮度：沒線索只有輪廓；沒寫 need 就全亮；拿到線索才亮字
let v = G.mapSpots("2026-11-16", { clues: {} }, S);
eq(v.map(s => s.lit), [false, true], "沒拿到線索：m-a 只有輪廓，m-b（沒寫 need）全亮");
v = G.mapSpots("2026-11-16", { clues: { "c-x": "2026-11-17" } }, S);
eq(v.map(s => s.lit), [true, true], "拿到線索：m-a 亮字");
// 4. 補讀：晚進來的玩家，日期都到、線索補讀到就全亮（不看哪天打開過）
eq(G.mapSpots("2027-01-01", { clues: { "c-x": "2026-12-30" } }, S).every(s => s.lit), true, "晚進來補讀：全亮");
// 5. 壞的存檔不會壞掉
eq(G.mapSpots("2026-11-16", null, S).map(s => s.lit), [false, true], "P 是 null");
eq(G.mapSpots("2026-11-16", { clues: [] }, S).map(s => s.lit), [false, true], "clues 是陣列");
eq(G.mapSpots("2026-11-16", {}, [null, { id: "x" }, { id: "y", from: 5 }]).length, 0, "壞的點略過");
// 5c. 每日任務「去地圖上找哪裡變了」：只能指那天有變的；點對了就完成，沒有線索的點也跟著看得清
{
  const M = [{ id: "m-a", from: "2026-11-16", line: "甲", need: "c-x", more: [{ from: "2027-01-13", line: "乙" }] }, { id: "m-b", from: "2027-01-13", line: "新的點" }];
  eq(["2026-11-16", "2027-01-12", "2027-01-13"].map(d => G.mapChangedOn("m-a", d, M)), [true, false, true], "那天有沒有變");
  eq([G.mapChangedOn("m-b", "2027-01-13", M), G.mapChangedOn("m-zz", "2027-01-13", M)], [true, false], "新出現的點也算變；沒有這個點不算");
  const t = { id: "t1", kind: "map", at: "m-a", date: "2027-01-13", day: 3 }, W = { days: [], rooms: [] }, P = { clues: {} };
  eq([G.taskTarget(t, W), G.taskCount(P, W, t)], [1, 0], "還沒找");
  ok(!/巷|橋|m-a/.test(G.taskText(t, W)), "任務的標題不說是哪裡");
  eq(G.taskGo(t, W), { room: "origin", params: { tab: "map" } }, "前往：圖書館的地圖");
  eq(G.mapSpots("2027-01-13", P, M)[0].lit, false, "還沒找到：沒有線索的看不清");
  G.fetchMark(P, [G.mapMarkKey("m-a", "2027-01-13")], "2027-01-14");
  eq(G.taskCount(P, W, t), 1, "隔天才找到也算");
  eq(G.taskCount(P, W, Object.assign({}, t, { date: "2027-01-20" })), 0, "同一個點下次再變，要重新找");
  eq(G.mapSpots("2027-01-14", P, M)[0].lit, true, "找到過就看得清");
  G.pruneStory(G.storyState(P), "2027-04-30"); eq(G.mapSpots("2027-04-30", P, M)[0].lit, true, "過很久還是看得清");
}
// 5b. 點會換句子：日期到了才換，舊的留著
{
  const M = [{ id: "m-m", from: "2027-01-04", line: "甲", more: [{ from: "2027-01-13", line: "乙" }, { from: "2027-02-01", line: "丙" }] }];
  const at = d => { const s = G.mapSpots(d, {}, M)[0]; return [s.line, s.changed, s.old.map(o => o.line), "more" in s]; };
  eq(at("2027-01-05"), ["甲", "2027-01-04", [], false], "還沒換");
  eq(at("2027-01-13"), ["乙", "2027-01-13", ["甲"], false], "換了壹次");
  eq(at("2027-03-01"), ["丙", "2027-02-01", ["乙", "甲"], false], "換了兩次，新的在前");
}
// 5c. 帳本排好的句子自己放上地圖：寫到那天才放、沒有的點照計畫建、不重複放
{
  const L = { world: { mapPlan: { list: [{ id: "m-n", name: "新", layer: "L1", date: "2027-01-04", x: 1, y: 2, npc: [] }] } }, main: { core: { events: [
    { id: "o1", week: "2027-W01", day: "d1", spot: "m-n", line: "甲" }, { id: "o2", week: "2027-W02", day: "d3", spot: "m-n", line: "乙" }, { id: "o3", week: "2027-W03", day: "d1", spot: "m-n", line: "丙" }] } } };
  const map = { version: 1, spots: [] }, till = w => x => x <= w;
  eq(pack.syncSpots(map, L, till("2027-W02")).length, 2, "放了兩句");
  eq([map.spots[0].line, map.spots[0].from, map.spots[0].more.map(m => m.from + m.line)], ["甲", "2027-01-04", ["2027-01-13乙"]], "新點和換句子");
  eq(pack.syncSpots(map, L, till("2027-W02")).length, 0, "不重複放");
}
// 5d. 位置只改計畫壹處、出處、畫到第幾步
{
  const L = { world: { mapPlan: { list: [{ id: "m-a", date: "2026-11-16", x: 9, y: 8, icon: "lamp", short: "巷" }], bend: [{ week: "2027-W01", day: "d1", to: 0.1 }, { week: "2027-W09", day: "d1", to: 0.4 }] } } };
  const map = { version: 1, spots: [{ id: "m-a", from: "2026-11-18", x: 1, y: 1, icon: "pin", line: "甲", need: "c-x" }] };
  pack.syncSpots(map, L, w => w <= "2027-W02", id => ({ kind: "book", id, title: "書" }));
  eq([map.spots[0].x, map.spots[0].icon, map.spots[0].short, map.spots[0].read[0].title, map.bend], [9, "lamp", "巷", "書", [{ from: "2027-01-04", to: 0.1 }]], "照計畫抄、出處、步數");
  const B = [{ from: "2027-01-04", to: 0.1 }, { from: "2027-03-01", to: 0.4 }];
  eq([G.mapBend("2027-01-01", B), G.mapBend("2027-01-05", B), G.mapBend("2027-04-01", B)], [0, 0.1, 0.4], "畫到第幾步");
}
// 6. 頁籤數字、透明片
eq(G.mapCounts("2026-11-16", { clues: {} }, S), [2, 1], "頁籤：2 個點、1 個還沒亮字");
eq(G.mapLayersOn(G.mapSpots("2026-11-16", {}, S)), ["L1"], "第壹段只有 L1");
eq(G.mapLayersOn(G.mapSpots("2026-11-30", {}, S)), ["L1", "L3", "L4"], "疊的順序 L1、L3、L2、L4（沒有 L2 就略過）");
// 7. 圖書館的「新」：沒有資料就沒有新點；有資料每個點標壹次
{
  const P = G.newProfile("challenge"); G.ensureDay(P, "2026-11-08");
  {
    const before = Object.keys((P.fresh && P.fresh.origin) || {}).filter(k => k.startsWith("map:")).length;
    G.scanFresh(P, "lobby"); G.scanFresh(P, "lobby");
    const after = Object.keys((P.fresh && P.fresh.origin) || {}).filter(k => k.startsWith("map:"));
    ok(after.length >= before && after.length === G.mapSpots(G.todayStr(), P).length, "scanFresh：每個看得到的點標壹次");
  }
}
eq([{ id: "m-a", from: "2027-01-04", changed: "2027-01-04" }, { id: "m-a", from: "2027-01-04", changed: "2027-01-13" }].map(G.FRESH_KEY.map), ["map:m-a", "map:m-a:2027-01-13"], "換了新句子，再標壹次新的");
// 8. 底圖：檔案在、跟點的位置對得上；點不疊在一起
{
  const list = pack.spots(), T = pack.towns(list), dir = path.join(__dirname, "..", "..", "web", "public", "map");
  T.forEach(t => ok(fs.existsSync(path.join(dir, t.file)) && fs.readFileSync(path.join(dir, t.file), "utf8").includes(t.stamp), `底圖 ${t.file} 沒跟上（跑 node tools/content/pack/map_pack.cjs）`));
  eq(fs.readdirSync(dir).filter(x => /^town-/.test(x)).sort(), T.map(t => t.file).sort(), "只留最近兩步的底圖");
  eq(pack.towns(list, [{ from: "a", to: 0.05 }, { from: "b", to: 0.1 }]).map(t => t.file), ["town-5.svg", "town-10.svg"], "最近兩步");
  const L = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "story", "帳本.json"), "utf8")).world.mapPlan.list.filter(p => p.place !== "clip");
  L.forEach((a, i) => L.slice(i + 1).forEach(b => ok(Math.abs(a.x - b.x) >= 14 || Math.abs(a.y - b.y) >= 13, `地圖的點疊到了：${a.id}、${b.id}（手機上按不到）`)));
}
if (fails) { console.log(`地圖：${fails} 項失敗`); process.exit(1); }
console.log("館外地圖：打包、兩階亮度、補讀、透明片、新點都對");
