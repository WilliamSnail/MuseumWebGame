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
function score(G, s, plan, me) {
  if (s.over === "win") return 1e4; if (s.over) return -1e4; if (s.settled) return 5e3;
  let v = 0; const foes = G.bdFoes(s), boss = foes.find(f => !f.minion && !f.extra) || foes[0], us = G.bdUs(s), dg = new Map(); G.bdDanger(s).forEach(d => { const k = d.x + "," + d.y; const o = dg.get(k) || [0, 0]; o[0] += d.n == null ? 1.5 : d.n; o[1] += d.san || 0; dg.set(k, o); });
  foes.forEach(f => { v -= f.hp * (f.minion ? 1.2 : 2.6) + 2; });
  for (const u of us) { if (u.down) { v -= 24; continue; } v += u.hp * 5; const d = dg.get(u.x + "," + u.y); if (d) { const n = u.guard ? 0 : Math.min(d[0], u.hp); v -= n * 6 + (n >= u.hp ? 16 : 0) + d[1] * 2; } if (s.mode === "turn" && u.color !== "dark" && !G.bdLit(s, u.x, u.y)) v -= 1.6; if (boss) v -= G.bdDist(u, boss) * (u.kind === "you" ? (plan === "talk" ? 2.2 : 0.2) : 0.5); }
  G.bdDanger(s).forEach(d => { const o = G.bdAt(s, d.x, d.y); if (o && o.side === "foe" && o.id !== d.by) v += 3 * (d.n || 1); });
  if (plan === "find" || plan === "mix") { const w = s.ways.find(x => x.kind === "find" && !x.shut), t = w && G.bdThing(s, w.need); if (t && !t.gone && boss) { const h = t.held && G.bdGet(s, t.held); v += h ? (h.down ? -20 : 34 - G.bdDist(h, boss) * 4) : -Math.min(...us.filter(u => !u.down).map(u => G.bdDist(u, t)).concat([9])) * 3; } }
  if ((plan === "talk" || plan === "mix") && boss && s.ways.some(w => w.kind === "talk" && !w.shut)) v += (boss.known ? 14 : 0) + (boss.heard || 0) * 40;
  if (s.players[0].crib && (plan === "talk" || plan === "mix") && boss && G.bdDist(s.units[0], boss) <= G.NUM.cellarBoard.talkRange) v += 8;
  return v + s.players[0].san * 0.8;
}
function step(G, s, plan, noise, rnd) {
  const b0 = score(G, s, plan), jitter = () => (noise ? (rnd() - 0.5) * noise : 0); let best = null;
  const keep = (c, seq, bonus = 0) => { const v = score(G, c, plan) + bonus + jitter(); if (!best || v > best.v) best = { v, seq }; };
  for (const u of G.bdUs(s)) {
    if (u.down) continue; const foes = G.bdFoes(s), pos = [null].concat(s.mode === "turn" && u.moved ? [] : G.bdReach(s, u));
    for (const p of pos) {
      let c = s; const seq = []; if (p) { c = G.bdCopy(s); const a = { k: "walk", x: p.x, y: p.y }; if (!G.bdAct(c, "me", u.id, a).ok) continue; seq.push([u.id, a]); keep(c, seq); }
      const cu = G.bdGet(c, u.id); if (!cu || c.over) continue; const touch = foes.some(f => G.bdDist(cu, f) === 1); // 走到牠旁邊才試近的動作，遠的動作只在原地和牠旁邊試（不然太慢）
      for (const k of G.bdSlots(cu).flatMap(x => (x === "hold" ? ["use", "give"] : x === "aid" ? ["help", "use", "give"] : x === "see" || x === "trait" ? [] : [x]))) {
        if (p && !touch && !(k === "talk" && foes.some(f => G.bdDist(cu, f) === 2))) continue; if ((k === "talk" || k === "look") && (plan === "push" || plan === "find")) continue; if (k === "use" && (plan === "push" || plan === "talk")) continue; if (k === "give" && plan !== "find" && plan !== "mix") continue;
        const tos = k === "use" || k === "rally" ? [undefined] : c.units.filter(v => !v.gone && (["give", "help", "cheer", "cap"].includes(k) ? v.side === "us" : v.side === "foe")).map(v => v.id);
        for (const to of tos) {
          const a = { k, to };
          if (k === "talk") { const f = G.bdGet(c, to), w = c.ways.find(x => x.kind === "talk"), ch = w ? G.bdTalkChance(c, "me", f, w.skill) / 100 : 0, t = G.bdCopy(c); if (!w || !G.bdAct(t, "me", u.id, a).ok) continue; const bad = G.bdCopy(c); G.bdSan(bad, "me", 2, [], ""); const good = (f.heard || 0) + 1 >= 2 ? 400 : 44; const v = ch * good + (1 - ch) * (-14 - (f.bad || 0) * 16) + score(G, c, plan) + jitter(); if (!best || v > best.v) best = { v, seq: seq.concat([[u.id, a]]) }; continue; }
          const d = G.bdCopy(c); if (!G.bdAct(d, "me", u.id, a).ok) continue; keep(d, seq.concat([[u.id, a]]), k === "cheer" ? 7 : k === "rally" ? 5 : 0);
        }
      }
    }
  }
  const me = s.units[0], bag = s.players[0].bag; // 道具（決定 0208）：只有你能用。水桶只丟在怪物腳下，小夜燈只放在暗處的隊友腳下
  if (bag.length && !me.down && !(s.mode === "turn" && me.acted)) for (const p of [null].concat(s.mode === "turn" && me.moved ? [] : G.bdReach(s, me))) {
    let c = s; const seq = []; if (p) { c = G.bdCopy(s); const a = { k: "walk", x: p.x, y: p.y }; if (!G.bdAct(c, "me", me.id, a).ok) continue; seq.push([me.id, a]); } if (c.over) continue;
    for (const item of bag) {
      const at = item === "bucket" ? G.bdFoes(c).map(f => ({ x: f.x, y: f.y })) : item === "nightlight" ? G.bdUs(c).filter(v => !G.bdLit(c, v.x, v.y)).map(v => ({ x: v.x, y: v.y })) : item === "crib" ? [{}] : G.bdUs(c).map(v => ({ to: v.id }));
      for (const x of at) { const a = Object.assign({ k: "item", item }, x), d = G.bdCopy(c); if (G.bdAct(d, "me", me.id, a).ok) keep(d, seq.concat([[me.id, a]])); }
    }
  }
  if (!best || best.v <= b0 + 0.01 + noise / 4) return false;
  for (const [id, a] of best.seq) { const r = G.bdAct(s, "me", id, a); if (r.ok) s.used = Object.assign(s.used || {}, { [a.k]: ((s.used || {})[a.k] || 0) + 1 }); }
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
function trial(G, sc, plan, stage, runs, noise, bag) {
  const t = { win: 0, rounds: 0, san: 0, down: 0, acts: {}, how: {} };
  for (let i = 0; i < runs; i++) { const s = play(G, sc, plan, stage, i, noise ? 24 : 0, bag), w = s.over === "win"; t.win += w; t.rounds += s.round; t.san += s.players[0].san0 - s.players[0].san; t.down += G.bdUs(s).filter(u => u.down).length; const h = w ? s.how : s.over; t.how[h] = (t.how[h] || 0) + 1; for (const k in s.used || {}) if (k !== "walk") t.acts[k] = (t.acts[k] || 0) + s.used[k]; }
  ["win", "rounds", "san", "down"].forEach(k => { t[k] /= runs; }); return t;
}
module.exports = { DEMO, crewOf, play, trial, PLANS, clearCrew: () => crewCache.clear() }; // clearCrew：改了 NUM.cellarBoard 之後要清掉
if (require.main === module) {
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, file = a[0] && !a[0].startsWith("--") ? a[0] : null, G = load(), runs = +val("--runs", 40), st = val("--stage", "all"), nz = val("--noise", "both"), plans = val("--plan", "") ? [val("--plan")] : PLANS;
  let sc = file ? JSON.parse(require("fs").readFileSync(file, "utf8")) : DEMO; sc = sc.scene || sc; const bad = G.scCheck(sc); if (bad.length) { console.error("格式有問題：\n  " + bad.join("\n  ")); process.exit(1); }
  console.log(`${sc.title}：每格 ${runs} 場（程式玩的，不是真人）`);
  for (const stage of st === "all" ? Object.keys(STAGES) : [st]) for (const noise of nz === "both" ? [1, 0] : [+nz]) for (const plan of plans) { const t = trial(G, sc, plan, stage, runs, noise, val("--bag", "") ? val("--bag").split(",") : []), n = Object.values(t.acts).reduce((x, y) => x + y, 0); console.log(`${STAGES[stage]}　${noise ? "普通玩家" : "很會算的"}　${NAMES[plan]}：過 ${Math.round(t.win * 100)}%　${t.rounds.toFixed(1)} 回合　理智 −${t.san.toFixed(1)}　蹲下 ${t.down.toFixed(1)}　｜${Object.entries(t.acts).sort((x, y) => y[1] - x[1]).map(([k, v]) => k + Math.round(100 * v / n) + "%").join(" ")}　｜${JSON.stringify(t.how)}`); }
}
