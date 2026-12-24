// 散客在展廳說的話（shared/npc/crowd_lines.js；12-25，決定 0079 補充）
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load();
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("  ✗", name, "→", e.message); } };
const KINDS = G.CROWD_KINDS.map(k => k.label), BANDS = ["low", "mid", "high"], THEMES = Object.keys(G.VISITOR_COMMENTS.themes);
const nOf = label => G.CROWD_KINDS.find(k => k.label === label).n[0];
const hallP = () => { const P = G.newProfile("challenge"); const r = G.finishMake(P, { 稀有度: "稀有", 心情: "傷心", 顏色: "綠", 帽子: "棒球帽", 姿勢: "坐著" }, { natural: 20 }); G.placeInHall(P, 0, { kind: "pepe", key: r.key }); return P; };
const V = G.VISITOR_COMMENTS, OLD = [V.low, V.mid, V.high, V.perfect, V.eldritch, ...THEMES.map(k => V.themes[k])];
// 壹種散客壹直來、壹直從同壹份挑，跟真的壹樣只看最近 12 則
const say = (label, pool, band, n, seed) => { const rng = G.mulberry32(seed), log = []; for (let i = 0; i < n; i++) log.unshift(G.crowdLine(label, nOf(label), pool, band, log.slice(0, 12).map(x => x.text), rng)); return log; };
const norep = (log, m) => { for (let i = 0; i + 12 <= log.length; i++) assert.strictEqual(new Set(log.slice(i, i + 12)).size, 12, `${m}：第 ${i} 則起有重複`); };

T("七種散客都有自己的話：平常的至少 8 句，評分低中高各至少 3 句，句子不共用", () => {
  assert.strictEqual(Object.keys(G.CROWD_LINES).sort().join(), Array.from(KINDS).sort().join());
  const all = [];
  for (const k of KINDS) { const L = G.CROWD_LINES[k]; assert.ok(L.any.length >= 8, k); for (const b of BANDS) assert.ok(L[b].length >= 3, k + b); all.push(...L.any, ...L.low, ...L.mid, ...L.high); }
  assert.strictEqual(new Set(all).size, all.length, "有兩句壹樣");
  for (const t of all) assert.ok(!/一|(?<!其)他|她|籌碼|萬/.test(t), "用「壹」、不寫他她、不提價錢：" + t);
});
T("原本的 66 句，每壹句登入的人都看得到：至少有壹種散客會說，名字和話都照原本的", () => {
  const all = OLD.flatMap(p => Array.from(p)); assert.strictEqual(all.length, 66);
  for (const p of OLD) for (const c of p) {
    const ks = KINDS.filter(k => G.crowdHas(k, c.who)); assert.ok(ks.length, "沒有人會說：" + c.who);
    assert.ok(say(ks[0], p, "mid", 300, 3).some(x => x.text === c.text && x.who === c.who), c.who + "：" + c.text);
  }
});
T("身分對得上：帶小孩的家庭是媽媽和小朋友，長輩們是老夫婦和帽商；對不上的不會說", () => {
  for (const [k, yes, no] of [["帶小孩的家庭", ["帶小孩的媽媽", "幼稚園小朋友"], ["老夫婦", "路過的學生"]], ["退休的長輩們", ["老夫婦", "退休的帽商"], ["小學生", "壹對情侶"]], ["三位學生", ["路過的學生"], ["老夫婦", "牙醫"]]]) {
    for (const w of yes) assert.ok(G.crowdHas(k, w), k + w); for (const w of no) assert.ok(!G.crowdHas(k, w), k + w);
  }
  for (const k of KINDS) for (const b of BANDS) { const log = say(k, V[b], b, 200, 7), old = log.filter(x => x.who !== k || V[b].some(c => c.text === x.text)); assert.ok(old.length >= 10, /* 只有壹句對得上的，隔 12 則才能再說，200 次最多 16 次 */ `${k} ${b} 原本的話只出現 ${old.length} 次`); for (const x of old) assert.ok(G.crowdHas(k, x.who)); }
});
T("每種散客、每種展廳：壹句 30 字以內，連續 12 則不重複（壹直來同壹種人也壹樣）；評分高的不會說評分低的話", () => {
  let seed = 1;
  for (const k of KINDS) for (const band of BANDS) for (const p of [V[band], V.perfect, V.eldritch, ...THEMES.map(x => V.themes[x])]) {
    const log = say(k, p, band, 60, seed++).map(x => x.text); norep(log, `${k}/${band}`);
    for (const t of log) { assert.ok(t && [...t].length <= 30, t); for (const b of BANDS) if (b !== band) assert.ok(!G.CROWD_LINES[k][b].includes(t), `${band} 說了 ${b} 的話：${t}`); }
  }
});
T("同一個展廳來 200 組：至少 40 種不同的話，連續 12 則不重複，原本的人有回來，安靜地逛完的不到壹成", () => {
  const P = hallP(), rng = G.mulberry32(5), log = [];
  for (let i = 0; i < 200; i++) { const k = G.CROWD_KINDS[Math.floor(rng() * KINDS.length)], v = G.visitorArrive(P, rng, { kind: "crowd", label: k.label, n: k.n[0] }); log.push(v.text); assert.strictEqual(v.group, k.label); assert.ok(v.who === k.label || G.crowdHas(k.label, v.who)); assert.strictEqual(P.visitorLog[0].text, v.text); }
  assert.ok(new Set(log).size >= 40, `只有 ${new Set(log).size} 種`); norep(log, "200 組");
  assert.ok(log.filter(t => t.includes("安靜地逛")).length < 20);
  assert.ok(P.visitorLog.length <= 12);
  const old = new Set(OLD.flatMap(p => Array.from(p)).map(c => c.text)), n = log.filter(t => old.has(t)).length; assert.ok(n >= 60, `200 組只有 ${n} 句是原本的`);
});
T("不認得的散客、舊存檔壞掉的留言：照樣有話說", () => {
  const P = hallP(); P.visitorLog = [null, {}, { who: "x" }];
  const v = G.visitorArrive(P, undefined, { kind: "crowd", label: "沒看過的人", n: 2 }); assert.ok(v.text);
});
console.log(`散客說的話：${pass} 過，${fail} 沒過`);
process.exit(fail ? 1 : 0);
