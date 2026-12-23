// 地下重造：程式試走「幾個人壹起下去」（shared/cellar/board_party.js），看人多會不會太簡單、旅客有沒有用
//   node tools/content/scene/party_play.cjs [場景.json] [--runs 30] [--stage mid] [--noise 1] [--plan mix] [--set party.hp=0.5,party.npcLeave=30] [--hat 神山帽] [--combo 2+0,3+0]
// 每壹列：真人幾個＋旅客幾位。真人用 board_ai.js 的腦袋（跟單人試走同壹份），旅客照正式的規則自己動。--set 暫時改 NUM.cellarBoard 的數字（不寫回檔案），拿來比較
// --hat：真人第一個人的第一隻戴這頂，其他真人都不戴；比的時候另外跑一次 --hat 沒有。--combo：只跑這幾列（真人＋旅客）
// 這是程式，不是真人：只看改前改後、人多人少差多少
const { load } = require("../../../test/load_shared.cjs");
const { DEMO, crewOf } = require("./scene_play.cjs");
const COMBOS = [[1, 0], [1, 1], [1, 2], [1, 3], [2, 0], [2, 1], [3, 0], [4, 0]], ROLES = ["carry", "lead", "calm"];

// 換帽子：拿副本改，crewOf 存起來的那份不動
const dress = (G, crew, hat) => crew.map((u, k) => { const n = G.crewUnit({ key: u.key, pick: Object.assign({}, u.look, { 姿勢: "站著", 帽子: k === 0 && hat ? hat : "沒有" }) }), c = Object.assign({}, u, { hat: n.hat, left: n.left, mv: n.mv, pw: n.pw, light: n.light, pose: null }); if (n.hat.hp) c.hp = c.hpMax = u.hpMax + n.hat.hp; return c; });
function open(G, sc, humans, npcs, stage, n, hat) {
  const skills = v => Object.fromEntries(G.SKILLS.map(s => [s, v])), one = (id, k) => { const c = crewOf(G, stage, n * 7 + k * 3); return { id, name: id, san: 50, skills: c.skills, bag: [], crew: hat ? dress(G, c.crew, k === 0 ? hat : null) : c.crew }; };
  return G.bpOpen(sc, { id: "sim", seed: 77 + n * 131, members: Array.from({ length: humans }, (_, i) => one("h" + i, i)), npcs: Array.from({ length: npcs }, (_, i) => ({ npc: "n" + i, name: "旅客", role: ROLES[(n + i) % 3], san: 70, skills: skills(35), crew: [G.crewUnit({ key: "n", pick: { 稀有度: "稀有", 心情: "俄國8+9", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" } })] })) });
}
function play(G, sc, humans, npcs, o, n) {
  const run = open(G, sc, humans, npcs, o.stage, n, o.hat), rnd = G.mulberry32(n * 17 + 3), s = () => run.s, ids = run.s.players.filter(p => !p.npc).map(p => p.id), did = {}; let npcDid = 0;
  for (let g = 0; g < 60 && !s().over; g++) {
    if (s().settled) { const t = G.bdThing(s(), s().goalAt), you = s().units.find(u => u.kind === "you" && u.owner === ids[0]), p = t && G.bdReach(s(), you).concat([you]).find(q => G.bdDist(q, t) <= 1); if (!p) break; if (p !== you) G.bpStep(run, ids[0], "act", { id: you.id, a: { k: "walk", x: p.x, y: p.y } }); if (!G.bpStep(run, ids[0], "act", { id: you.id, a: { k: "see", to: t.id } }).ok) break; continue; }
    for (const id of ids) for (let k = 0; k < 14 && !s().over && !s().settled; k++) { const seq = G.aiStep(s(), { who: id, plan: o.plan, noise: o.noise, rnd }); if (!seq) break; let any = false; for (const [u, a] of seq) if (G.bpStep(run, id, "act", { id: u, a }).ok) { any = true; did[a.k] = (did[a.k] || 0) + 1; } if (!any) break; }
    if (s().over || s().settled) continue; if (s().mode === "walk") { G.bdAlarm(s(), []); continue; }
    for (const id of ids) { G.bpStep(run, id, "end", {}, g); if (s().over) break; } npcDid += (run.log[run.log.length - 1].npc || []).length;
  }
  return { win: s().over === "win", rounds: s().round, down: s().units.filter(u => u.side === "us" && u.down).length, san: s().players.filter(p => !p.npc).reduce((a, p) => a + p.san0 - p.san, 0) / ids.length, npcDid, how: s().over === "win" ? s().how : s().over };
}
function table(G, sc, o) {
  return (o.combos || COMBOS).map(([h, n]) => { const l = Array.from({ length: o.runs }, (_, i) => play(G, sc, h, n, o, i)), avg = k => l.reduce((a, x) => a + (+x[k]), 0) / l.length, how = {}; l.forEach(x => { how[x.how] = (how[x.how] || 0) + 1; }); return { humans: h, npcs: n, win: Math.round(avg("win") * 100), rounds: +avg("rounds").toFixed(1), down: +avg("down").toFixed(1), san: +avg("san").toFixed(1), npcDid: +avg("npcDid").toFixed(1), how }; });
}
// --set party.hp=0.5,wet=3 → 改到載入的那份 NUM.cellarBoard
function setNum(G, text) { (text || "").split(",").filter(Boolean).forEach(kv => { const [k, v] = kv.split("="), path = k.split("."), last = path.pop(), box = path.reduce((o, p) => o[p], G.NUM.cellarBoard); if (!(last in box)) throw new Error("NUM.cellarBoard 沒有 " + k); box[last] = Number(v); }); }
module.exports = { play, table, setNum, COMBOS };
if (require.main === module) {
  require("../../dev/heavy.cjs").waitTurn("模擬");
  const a = process.argv.slice(2), val = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; }, file = a[0] && !a[0].startsWith("--") ? a[0] : null, G = load(); setNum(G, val("--set", ""));
  let sc = file ? JSON.parse(require("fs").readFileSync(file, "utf8")) : DEMO; sc = sc.scene || sc; const o = { runs: +val("--runs", 30), stage: val("--stage", "mid"), noise: +val("--noise", 1) ? 24 : 0, plan: val("--plan", "mix"), hat: val("--hat", null), combos: val("--combo", "").split(",").filter(Boolean).map(x => x.split("+").map(Number)) }; if (!o.combos.length) o.combos = null;
  if (o.hat && o.hat !== "沒有" && !(G.CREW_HAT || {})[o.hat]) throw new Error("沒有這頂帽子：" + o.hat);
  console.log(`${sc.title}：每列 ${o.runs} 場，${o.stage}，${o.noise ? "普通玩家" : "很會算的"}，${o.plan}${o.hat ? "，帽子：" + o.hat : ""}（程式玩的，不是真人）`);
  for (const t of table(G, sc, o)) console.log(`真人 ${t.humans}${t.npcs ? `＋旅客 ${t.npcs}` : "　　　"}　過 ${String(t.win).padStart(3)}%　${t.rounds} 回合　蹲下 ${t.down}　每人理智 −${t.san}${t.npcs ? `　旅客動了 ${t.npcDid} 次` : ""}　${JSON.stringify(t.how)}`);
}
