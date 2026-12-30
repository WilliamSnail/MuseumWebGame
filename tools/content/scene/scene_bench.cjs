// 地下重造：很多場一起試走（多核心），比較改數字前後、帶道具和帽子差多少
//   node tools/content/scene/scene_bench.cjs 設定.json [每格幾場，預設 60]
// 設定是陣列，一組一個物件，每組印一張表：
//   name 組名；jobs [[怪物, hard, 收藏階段 early|mid|late, 過法 push|find|talk|mix, 真人幾個, 旅客幾位]]
//     後兩格有寫就是一起下去（party_play.cjs）；怪物寫 demo 是跑 B1 示範場景、floor2～floor5 是那一層的示範場景、場景編號（例 r-3a）是場景庫裡的那一場（寫在它自己的底圖上）
//   scene 改示範場景再跑（比較用，不寫回檔案）：{ "floor2": { rounds: 10, put: { boss: { hard: 1 }, plate: { at: [2, 2] } } } }
//   daily: true 每場用不同壹天的擺法（scDaily；玩家看到的就是這樣，12-22 起），不寫就用場景自己寫的位置
//   off 拿掉哪幾種擺設再跑，例 ["tall","oval","wide"]（量空畫框的作用：第壹組拿掉、第二組不寫）；寫 "machine" 就是把大機關拿掉（要跟 daily: true 壹起用）
//   num 蓋掉 NUM.cellarBoard 的值；foes 蓋掉 BD_FOES 的值；bag 帶的道具，例 ["cocoa","bucket"]；noise 玩家多會算，0 是很會算的，不寫是 24（普通玩家）
//   每組最後一行是合計，後面括號是跟第一組比（帶和不帶道具差多少，看這行就好）
//   mod 指定三隻隊員的帽子、姿勢（沒指定的拿掉，才比得出差別）：{ hat: "巫師帽", at: 0 }、{ pose: "thumb", at: [1, 2] }、{ at: -1 } 全部不戴；look 三隻都換成這樣，例 { 顏色: "粉" }（只幫某種佩佩的帽子要這樣才量得到）；fx 蓋掉那頂帽子的數字，例 { hat: "明年壹定帽", at: 0, fx: { ready: 5 } }
// 場景用 skeleton() 排在 B1 三間常設房上。程式玩的、不是真人：只拿來比較
const fs = require("fs"), { Worker, isMainThread, parentPort } = require("worker_threads");
const MAPS = ["b1-shelf", "b1-aisle", "b1-pipes"], KEYS = ["win", "rounds", "san", "down", "items", "away"];

// 示範場景改幾個地方再跑
function tweak(base, t) {
  const sc = JSON.parse(JSON.stringify(base)); if (!t) return sc; if (t.rounds) sc.rounds = t.rounds;
  for (const [id, v] of Object.entries(t.put || {})) { const p = sc.put.find(x => x.id === id); if (!p && !v.foe) throw new Error(sc.id + " 沒有 " + id); if (p) Object.assign(p, v); else sc.put.push(Object.assign({ id }, v)); }
  return sc;
}
function worker() {
  const { load } = require("../../../test/load_shared.cjs"), P = require("./scene_play.cjs"), S = require("./scene.cjs"), G = load();
  const N0 = JSON.stringify(G.NUM.cellarBoard), F0 = JSON.stringify(G.BD_FOES);
  // 直接改 crewOf 存起來的那一份，play() 拿到的就是改過的
  const dress = (stage, i, mod) => {
    const c = P.crewOf(G, stage, i);
    c.crew.forEach((u, k) => { const n = G.crewUnit({ key: u.key, pick: Object.assign({}, u.look, mod.look, { 姿勢: "站著", 帽子: mod.hat && k === mod.at ? mod.hat : "沒有" }) }); ["hat", "left", "mv", "pw", "light"].concat(mod.look ? ["color", "pink", "mood", "gift", "hp", "hpMax"] : []).forEach(x => { u[x] = n[x]; }); if (mod.fx && k === mod.at) u.hat = n.hat = Object.assign({}, n.hat, mod.fx); if (!mod.look && n.hat.hp) { u.hpMax += n.hat.hp; u.hp = u.hpMax; } u.pose = mod.pose && [].concat(mod.at).includes(k) ? mod.pose : null; });
  };
  parentPort.on("message", j => {
    Object.assign(G.NUM.cellarBoard, JSON.parse(N0), j.num || {});
    const F = JSON.parse(F0); for (const k in G.BD_FOES) Object.assign(G.BD_FOES[k], F[k], (j.foes || {})[k] || {});
    P.clearCrew(); if (j.mod) dress(j.stage, j.i, j.mod);
    let floor = j.foe === "demo" ? 1 : /^floor\d$/.test(j.foe) ? +j.foe[5] : 0, pool = G.SCENE_POOL[j.foe], sc = pool ? tweak(pool, (j.scene || {})[j.foe]) : floor ? tweak(G.SCENE_FLOORS[floor], (j.scene || {})[j.foe]) : S.skeleton(G, { floor: 1, foe: j.foe, hard: j.hard, base: MAPS[j.i % MAPS.length] }); if (!floor && !pool) sc.floor = +j.foe[1]; if (pool && j.daily) sc = G.scDaily(sc, G.addDays("2026-12-23", j.i)); const maps = floor ? Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].floor === floor) : []; if (floor && j.daily) sc = G.scDaily(sc, G.addDays("2026-12-23", j.i), maps[j.i % maps.length]); if (j.off) sc = Object.assign({}, sc, { decor: G.scBase(sc).decor.filter(d => !j.off.includes(d[0])) }, j.off.includes("machine") ? { machine: null } : {});
    if (j.humans) { const r = require("./party_play.cjs").play(G, sc, j.humans, j.npcs || 0, { stage: j.stage, plan: j.plan, noise: 24 }, j.i); parentPort.postMessage({ id: j.id, win: r.win ? 1 : 0, rounds: r.rounds, san: r.san, down: r.down, items: 0, away: r.how === "away" ? 1 : 0 }); return; }
    const s = P.play(G, sc, j.plan, j.stage, j.i, j.noise == null ? 24 : j.noise, j.bag || []);
    parentPort.postMessage({ id: j.id, win: s.over === "win" ? 1 : 0, rounds: s.round, san: s.players[0].san0 - s.players[0].san, down: G.bdUs(s).filter(u => u.down).length, items: s.players[0].used.length, away: s.over === "away" ? 1 : 0 });
  });
}
function main() {
  // 低優先、最多 4 個 worker、跟別的大量計算排隊（tools/dev/heavy.cjs；超過 10 分鐘的先跟 Super Intendent 說）
  const heavy = require("../../dev/heavy.cjs"); heavy.low();
  const [file, per] = process.argv.slice(2); if (!file) { console.error("用法：node tools/content/scene/scene_bench.cjs 設定.json [每格幾場]"); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(file, "utf8")), runs = +per || 60, jobs = [];
  cfg.forEach(c => { if (c.mod && c.jobs.some(j => j[4])) throw new Error(c.name + "：mod（帽子、姿勢）只有單人試走會戴上，jobs 不要寫真人幾個"); }); // 12-23：以前默默沒戴，每頂看起來都壹樣
  cfg.forEach((c, ci) => c.jobs.forEach(([foe, hard, stage, plan, humans, npcs], ji) => { for (let i = 0; i < runs; i++) jobs.push({ id: jobs.length, key: ci + "|" + ji, num: c.num, foes: c.foes, mod: c.mod, bag: c.bag, noise: c.noise, scene: c.scene, daily: c.daily, off: c.off, foe, hard, stage, plan, humans, npcs, i }); }));
  heavy.waitTurn("模擬"); const n = Math.min(4, heavy.jobs(), jobs.length), acc = {}, t0 = Date.now(); let next = 0, done = 0;
  const sum = ci => { const l = cfg[ci].jobs.map((x, ji) => acc[ci + "|" + ji]), n = l.reduce((x, a) => x + a.n, 0); return Object.fromEntries(KEYS.map(k => [k, l.reduce((x, a) => x + a[k], 0) / n])); }, diff = (a, b) => (b ? `${a >= b ? "＋" : "−"}${Math.abs(100 * a / b - 100).toFixed(0)}%` : "—");
  const report = () => {
    cfg.forEach((c, ci) => {
      console.log("== " + c.name); const rows = {};
      c.jobs.forEach(([foe, hard, stage, plan, humans, npcs], ji) => { const a = acc[ci + "|" + ji], k = `${foe}h${hard} ${stage}`; (rows[k] || (rows[k] = [])).push(`${humans ? `${humans}+${npcs || 0}` : plan} ${Math.round(100 * a.win / a.n)}% ${(a.rounds / a.n).toFixed(1)}回 理智-${(a.san / a.n).toFixed(1)} 倒${(a.down / a.n).toFixed(1)}` + (c.bag ? ` 道具${(a.items / a.n).toFixed(1)}` : "") + (humans ? ` 拖太久${Math.round(100 * a.away / a.n)}` : "")); });
      for (const k in rows) console.log(k.padEnd(11), rows[k].join(" | "));
      const t = sum(ci), z = sum(0); console.log(`合計        過 ${(100 * t.win).toFixed(1)}%　${t.rounds.toFixed(2)} 回合　理智 −${t.san.toFixed(2)}　蹲下 ${t.down.toFixed(2)}` + (c.bag ? `　用了 ${t.items.toFixed(2)}` : "") + (ci ? `（跟第一組比：過 ${(100 * (t.win - z.win)).toFixed(1)}、回合 ${diff(t.rounds, z.rounds)}、理智 ${diff(t.san, z.san)}）` : ""));
    });
    console.log(`（${jobs.length} 場 ${((Date.now() - t0) / 1000).toFixed(0)} 秒）`);
  };
  for (let w = 0; w < n; w++) {
    const wk = new Worker(__filename), feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else wk.terminate(); };
    wk.on("message", m => { const key = jobs[m.id].key, a = acc[key] || (acc[key] = { n: 0, win: 0, rounds: 0, san: 0, down: 0, items: 0, away: 0 }); a.n++; KEYS.forEach(k => { a[k] += m[k]; }); if (++done === jobs.length) report(); feed(); });
    feed();
  }
}
if (isMainThread) main(); else worker();
