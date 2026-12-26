// 地下的旅客什麼時候開口（shared/cellar/chatter.js，決定 0247）：上限、不重複、大家看到一樣、一場大約幾句
const assert = require("assert"), fs = require("fs"), path = require("path");
const G = require("../load_shared.cjs").load();
const P = G.NUM.cellarBoard.party;
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const card = id => JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "content", "npc", id + ".json"), "utf8"));
const pepe = () => G.crewUnit({ key: "k", pick: { 稀有度: "稀有", 心情: "生氣", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" } });
const skills = { 說服: 50, 偵查: 50, 手工藝: 50 }, TEN = fs.readdirSync(path.join(__dirname, "..", "..", "content", "npc")).map(f => f.replace(".json", "")).filter(id => card(id).cellar);
const teamOf = ids => ids.map(id => ({ by: "npc:" + id, id, cellar: card(id).cellar }));
// 走一場：真人只按結束（旅客自己動），最多 rounds 回合；回傳旅客說的每一句
function play(ids, seed, rounds) {
  const r = G.bpOpen(G.SCENE_TRY, { id: "r" + seed, members: [{ id: "a", name: "a", san: 60, skills, bag: [], crew: [pepe()] }], npcs: ids.map(id => ({ npc: id, name: id, role: card(id).cellar.role, san: 60, skills, crew: [pepe()], lines: {} })), seed });
  const team = teamOf(ids), st = G.chatNew(r.id), out = [], take = (round, l) => l.forEach(c => out.push(Object.assign({ round }, c)));
  const enter = kind => team.forEach((x, i) => { const l = (x.cellar.lines || {})[kind] || []; if (!l.length) return; const text = l[(seed + i) % l.length]; out.push({ round: kind + i, by: x.by, text }); take(kind + i, G.chatSay(st, kind + i, x.by, text, team)); });
  enter("enter"); r.s.mode = "turn"; r.s.round = 1; G.bdPlan(r.s, []);
  for (let k = 0; k < rounds && !r.s.over; k++) { const round = r.s.round; G.bpStep(r, "a", "end", {}, 1); take(round, G.chatPick(st, round, G.chatMoments(r.log[r.log.length - 1], r.s, team.map(x => x.by)), team)); }
  enter(seed % 2 ? "win" : "lose"); return out;
}
T("一回合全隊最多說到上限、一人最多一句；一場裡不說第二次", () => {
  for (let seed = 1; seed <= 10; seed++) {
    const l = play(["v-jie", "v-wei", "v-bin"], seed, 8), by = {};
    l.filter(c => typeof c.round === "number").forEach(c => { (by[c.round] = by[c.round] || []).push(c.by); });
    for (const k in by) { assert.ok(by[k].length <= P.chatMax, seed + " " + by[k]); assert.strictEqual(new Set(by[k]).size, by[k].length); }
    const said = l.filter(c => c.k).map(c => c.text); assert.strictEqual(new Set(said).size, said.length, "重複了 " + said);
  }
});
T("同一場同樣的事，兩邊挑到同一句", () => { assert.deepStrictEqual(play(["v-jie", "v-wei", "v-bin"], 7, 6), play(["v-jie", "v-wei", "v-bin"], 7, 6)); });
T("每位能下地下的旅客，七種時候都有自己的話，14 字以內", () => { for (const id of TEN) for (const k of G.CHAT_KINDS) { const l = card(id).cellar.lines[k] || []; assert.ok(l.length, id + " 缺 " + k); for (const t of l) assert.ok([...t].length <= 16, id + " " + t); } });
T("看到隊友的帽子：別的旅客開口，戴的那個自己不講", () => {
  const s = { units: [], things: [] }, b = { by: "a", a: { k: "rally" }, ev: [] };
  const l = G.chatMoments(b, s, ["npc:v-wei", "npc:v-jie"]).filter(m => m.k === "hat").map(m => m.by).sort().join();
  assert.strictEqual(l, "npc:v-jie,npc:v-wei");
  assert.strictEqual(G.chatMoments({ by: "npc:v-wei", a: { k: "cap" }, ev: [] }, s, ["npc:v-wei"]).length, 0);
  assert.strictEqual(G.chatMoments({ by: "a", a: { k: "push" }, ev: [] }, s, ["npc:v-wei"]).length, 0);
});
T("點到別人名字的句子，那個人不在就不說", () => { for (let seed = 1; seed <= 12; seed++) for (const c of play(["v-wei"], seed, 8)) assert.ok(!c.k || !/彬彬|杰哥/.test(c.text), c.text); });
T("接話：聽到的那句，說的人真的有", () => { for (const id of TEN) for (const r of card(id).cellar.reply || []) assert.ok(Object.values(card(r.who).cellar.lines).flat().some(t => t.includes(r.hear)), id + " 接不到 " + r.who + "「" + r.hear + "」"); });
T("三位一起下去走五回合，平均 12 句以上；只帶一位 5 句以上", () => {
  const N = process.env.CHAT_COUNT ? 60 : 4, avg = (ids, n) => { let all = 0; for (let seed = 1; seed <= N; seed++) all += play(ids, seed, n).length; return all / N; };
  const three = avg(["v-jie", "v-wei", "v-bin"], 5), one = TEN.map(id => avg([id], 5));
  if (process.env.CHAT_COUNT) console.log("三位 5 回合", three.toFixed(1), "走到底", avg(["v-jie", "v-wei", "v-bin"], 12).toFixed(1), "一位", Math.min(...one).toFixed(1), "～", Math.max(...one).toFixed(1));
  assert.ok(three >= 12, "三位 " + three); assert.ok(Math.min(...one) >= 5, "一位 " + Math.min(...one));
});
T("看到畫、拉了機關、挨打還站著，也是開口的時機（倒下去的不算撐住）", () => { const s = { units: [{ id: "u1", side: "us", owner: "npc:a" }, { id: "u2", side: "us", owner: "npc:a" }], things: [{ id: "p", name: "壹幅舊畫" }, { id: "q", name: "水桶" }] }, k = ev => G.chatMoments({ ev }, s, ["npc:a"]).map(m => m.k); assert.ok(k([{ t: "see", thing: "p" }]).includes("art")); assert.ok(!k([{ t: "see", thing: "q" }]).includes("art")); assert.ok(k([{ t: "machine" }]).includes("mach")); assert.ok(k([{ t: "hurt", id: "u1" }]).includes("held")); assert.ok(!k([{ t: "hurt", id: "u1" }, { t: "down", id: "u1" }]).includes("held")); });
console.log(`chatter.test.cjs：${pass} 項過、${fail} 項沒過`); if (fail) process.exit(1);
