// 地下重造（決定 0207）：程式自己試走壹個場景，看太難還是太簡單、是不是只有壹種過法過得了
//   node tools/content/scene/scene_play.cjs [場景.json] [--runs 40] [--stage early|mid|late|all] [--noise 0|1] [--bag cocoa,sewing,umbrella]   沒給檔案就跑內建的示範場景
// 三種玩家：只用推（push）、去找牠缺的（find）、靠說話（talk），再加什麼都用（mix）。noise 1 ＝「普通玩家」：算分加亂數，常常不挑最好的
// 這是程式，不是真人：只拿來比較（改前改後、三種過法差多少），不當成真人的過關率
// 給檢查用：judge(場景) 回傳問題的清單（scene:check 之後接）
const { load } = require("../../../test/load_shared.cjs");
const { buildProfile } = require("../../../test/sim/cellar/sim_cellar.cjs");

const PLANS = ["push", "find", "talk", "mix"], NAMES = { push: "只硬推", find: "找牠缺的", talk: "靠說話", mix: "什麼都用" }, STAGES = { early: "剛起步", mid: "中期", late: "後期" };
const DEMO = JSON.parse(JSON.stringify(load().SCENE_TRY)); // 示範場景跟試玩同壹份：shared/cellar/scene_try.js
const crewCache = new Map();
// 照收藏的階段挑三隻：力氣大的先，盡量三種本事都有（玩家自己挑大概也是這樣）
function crewOf(G, stage, n) {
  const k = stage + (n % 40); if (crewCache.has(k)) return crewCache.get(k);
  const P = buildProfile(G.mulberry32(1000 + (n % 40) * 7919 + ["early", "mid", "late"].indexOf(stage) * 104729), stage), all = Object.keys(P.pepes).map(key => G.crewUnit({ key, pick: G.fromKey(key), perfect: !!P.pepes[key].perfect })).sort((a, b) => b.pw - a.pw || b.hp - a.hp), pick = [];
  for (const g of ["heavy", "calm", "cheer"]) { const u = all.find(x => x.gift === g && !pick.includes(x)); if (u) pick.push(u); } for (const u of all) if (pick.length < 3 && !pick.includes(u)) pick.push(u);
  const o = { crew: pick.slice(0, 3).map(u => Object.assign(u, { owner: "me" })), skills: Object.fromEntries(G.SKILLS.map(s => [s, G.skillOf(P, s)])) }; crewCache.set(k, o); return o;
}
function step(G, s, plan, noise, rnd) {
  const seq = G.aiStep(s, { who: "me", plan, noise, rnd }); if (!seq) return false;
  for (const [id, a] of seq) { const r = G.bdAct(s, "me", id, a); if (r.ok) s.used = Object.assign(s.used || {}, { [a.k]: ((s.used || {})[a.k] || 0) + 1 }); }
  return true;
}
function play(G, sc, plan, stage, n, noise, bag = []) {
  const c = crewOf(G, stage, n), s = G.scOpen(sc, { players: [{ id: "me", name: "你", san: 50, skills: c.skills, bag }], crew: c.crew, seed: 77 + n * 131 }), rnd = G.mulberry32(n * 17 + 3);
  for (let g = 0; g < 400 && !s.over; g++) {
    if (s.settled || (!G.bdFoes(s).length && s.goalAt)) { const t = G.bdThing(s, s.goalAt), u = s.units[0]; const p = G.bdReach(s, u).concat([u]).find(q => Math.abs(q.x - t.x) + Math.abs(q.y - t.y) <= 1); if (p && p !== u) G.bdAct(s, "me", u.id, { k: "walk", x: p.x, y: p.y }); if (!G.bdAct(s, "me", u.id, { k: "see", to: s.goalAt }).ok) break; continue; }
    let k = 0; while (k++ < 14 && !s.over && !s.settled && step(G, s, plan, noise, rnd)); if (s.over || s.settled) continue;
    if (s.mode === "walk") { const ev = []; G.bdAlarm(s, ev); continue; } G.bdEnd(s, "me");
  }
  return s;
}
function trial(G, sc, plan, stage, runs, noise, bag, from = 0) {
  const t = { win: 0, rounds: 0, san: 0, down: 0, acts: {}, how: {} };
  for (let i = from; i < from + runs; i++) { const s = play(G, sc, plan, stage, i, noise ? 24 : 0, bag), w = s.over === "win"; t.win += w; t.rounds += s.round; t.san += s.players[0].san0 - s.players[0].san; t.down += G.bdUs(s).filter(u => u.down).length; const h = w ? s.how : s.over; t.how[h] = (t.how[h] || 0) + 1; for (const k in s.used || {}) if (k !== "walk") t.acts[k] = (t.acts[k] || 0) + s.used[k]; }
  ["win", "rounds", "san", "down"].forEach(k => { t[k] /= runs; }); return t;
}
module.exports = { DEMO, crewOf, play, trial, PLANS, clearCrew: () => crewCache.clear() }; // clearCrew：改了 NUM.cellarBoard 之後要清掉
if (require.main === module) {
  require("../../dev/heavy.cjs").waitTurn("模擬");
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, file = a[0] && !a[0].startsWith("--") ? a[0] : null, G = load(), runs = +val("--runs", 40), st = val("--stage", "all"), nz = val("--noise", "both"), plans = val("--plan", "") ? [val("--plan")] : PLANS;
  let sc = file ? JSON.parse(require("fs").readFileSync(file, "utf8")) : DEMO; sc = sc.scene || sc; const bad = G.scCheck(sc); if (bad.length) { console.error("格式有問題：\n  " + bad.join("\n  ")); process.exit(1); }
  console.log(`${sc.title}：每格 ${runs} 場（程式玩的，不是真人）`);
  for (const stage of st === "all" ? Object.keys(STAGES) : [st]) for (const noise of nz === "both" ? [1, 0] : [+nz]) for (const plan of plans) { const t = trial(G, sc, plan, stage, runs, noise, val("--bag", "") ? val("--bag").split(",") : [], +val("--from", 0)), n = Object.values(t.acts).reduce((x, y) => x + y, 0); console.log(`${STAGES[stage]}　${noise ? "普通玩家" : "很會算的"}　${NAMES[plan]}：過 ${Math.round(t.win * 100)}%　${t.rounds.toFixed(1)} 回合　理智 −${t.san.toFixed(1)}　蹲下 ${t.down.toFixed(1)}　｜${Object.entries(t.acts).sort((x, y) => y[1] - x[1]).map(([k, v]) => k + Math.round(100 * v / n) + "%").join(" ")}　｜${JSON.stringify(t.how)}`); }
}
