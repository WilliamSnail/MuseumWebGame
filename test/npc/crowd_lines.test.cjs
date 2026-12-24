// 散客在展廳說的話（shared/npc/crowd_lines.js；12-25，決定 0079 補充）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("  ✗", name, "→", e.message); } };
const KINDS = G.CROWD_KINDS.map(k => k.label), BANDS = ["low", "mid", "high"], THEMES = Object.keys(G.VISITOR_COMMENTS.themes);
const nOf = label => G.CROWD_KINDS.find(k => k.label === label).n[0];
const hallP = () => { const P = G.newProfile("challenge"); const r = G.finishMake(P, { 稀有度: "稀有", 心情: "傷心", 顏色: "綠", 帽子: "棒球帽", 姿勢: "坐著" }, { natural: 20 }); G.placeInHall(P, 0, { kind: "pepe", key: r.key }); return P; };
// 壹種散客在壹種展廳說 n 句，跟真的壹樣只看最近 12 則
const say = (label, hall, n, seed) => { const rng = G.mulberry32(seed), log = []; for (let i = 0; i < n; i++) log.unshift(G.crowdLine(label, nOf(label), hall, log.slice(0, 12), rng)); return log; };
const norep = (log, m) => { for (let i = 0; i + 12 <= log.length; i++) assert.strictEqual(new Set(log.slice(i, i + 12)).size, 12, `${m}：第 ${i} 則起有重複`); };

T("七種散客都有自己的話：平常的至少 8 句，評分低中高各至少 3 句，句子不共用", () => {
  assert.strictEqual(Object.keys(G.CROWD_LINES).sort().join(), Array.from(KINDS).sort().join());
  const all = [];
  for (const k of KINDS) { const L = G.CROWD_LINES[k]; assert.ok(L.any.length >= 8, k); for (const b of BANDS) assert.ok(L[b].length >= 3, k + b); all.push(...L.any, ...L.low, ...L.mid, ...L.high); }
  assert.strictEqual(new Set(all).size, all.length, "有兩句壹樣");
  for (const t of all) assert.ok(!/一|(?<!其)他|她|籌碼|萬/.test(t), "用「壹」、不寫他她、不提價錢：" + t);
});
T("每種散客、每種展廳：壹句 30 字以內，連續 12 則不重複（壹直來同壹種人也壹樣）", () => {
  let seed = 1;
  for (const k of KINDS) for (const band of BANDS) for (const theme of [null, ...THEMES]) {
    const log = say(k, { band, theme, perfect: seed % 2 === 0, eldritch: seed % 3 === 0 }, 60, seed++);
    norep(log, `${k}/${band}/${theme}`);
    for (const t of log) assert.ok(t && [...t].length <= 30, `${[...t].length} 字：${t}`);
  }
});
T("說得到你的展廳：評分、主題、完美、不可名狀都會影響；評分高的展廳不會說評分低的話", () => {
  const V = G.VISITOR_COMMENTS, hit = (log, list) => log.some(t => list.some(c => t.includes(c.text)));
  for (const k of KINDS) {
    for (const theme of THEMES) assert.ok(hit(say(k, { band: "mid", theme }, 200, 7), V.themes[theme]), `${k} 沒有說到主題 ${theme}`);
    const hi = say(k, { band: "high", perfect: true, eldritch: true }, 300, 11);
    assert.ok(hit(hi, V.perfect) && hit(hi, V.eldritch) && hit(hi, V.high), k);
    assert.ok(!hit(hi, V.low) && !hit(hi, V.mid) && !hi.some(t => G.CROWD_LINES[k].low.includes(t)), k + " 評分高卻說了評分低的話");
    const lo = say(k, { band: "low" }, 200, 13); assert.ok(!hit(lo, V.perfect) && !hit(lo, V.eldritch), k + " 沒有完美的卻說了");
  }
});
T("同一個展廳來 200 組：至少 40 種不同的話，連續 12 則不重複，安靜地逛完的不到壹成", () => {
  const P = hallP(), rng = G.mulberry32(5), log = [];
  for (let i = 0; i < 200; i++) { const k = G.CROWD_KINDS[Math.floor(rng() * KINDS.length)], v = G.visitorArrive(P, rng, { kind: "crowd", label: k.label, n: k.n[0] }); log.push(v.text); assert.strictEqual(v.who, k.label); assert.strictEqual(P.visitorLog[0].text, v.text); }
  assert.ok(new Set(log).size >= 40, `只有 ${new Set(log).size} 種`); norep(log, "200 組");
  assert.ok(log.filter(t => t.includes("安靜地逛")).length < 20);
  assert.ok(P.visitorLog.length <= 12);
});
T("不認得的散客、舊存檔壞掉的留言：照樣有話說", () => {
  const P = hallP(); P.visitorLog = [null, {}, { who: "x" }];
  const v = G.visitorArrive(P, undefined, { kind: "crowd", label: "沒看過的人", n: 2 }); assert.ok(v.text);
});
console.log(`散客說的話：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
