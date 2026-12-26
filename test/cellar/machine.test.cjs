// 地下的大機關（shared/cellar/machine.js、board.js 的 machine；規劃 docs/規劃/玩法/地下大機關.md）
const assert = require("assert");
const G = require("../load_shared.cjs").load();
const B = G.NUM.cellarBoard, N = B.machine, JS = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const flat = () => Array.from({ length: B.h }, () => ".".repeat(B.w)), put = (map, x, y, ch) => { map[y] = map[y].slice(0, x) + ch + map[y].slice(x + 1); return map; };
// 綠色、沒戴帽子的：橘的會自己擋掉第壹下，量不準
const pepe = (id, owner) => Object.assign(G.crewUnit({ key: id, pick: { 稀有度: "稀有", 心情: "俄國8+9", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" } }), { id, owner });
// 影子在 (2,3) 起 2×2，拉桿在 (5,1)、(1,5) 的柱子上。佩佩站 (4,1)，拉得到前面那支；牠站在影子裡 (2,3)
const map = () => put(put(flat(), 5, 1, "#"), 1, 5, "#"), hang = () => ({ kind: "hang", at: [2, 3], levers: [[1, 5], [5, 1]] }), L = [5, 1];
function mk(o = {}, at = {}) {
  const s = G.bdNew(Object.assign({ map: map(), machine: hang(), lamps: [[6, 6]], start: [3, 7], things: [], foes: [{ id: "f", foe: "f3a", hard: 3, x: 2, y: 3 }], ways: [{ kind: "push", ok: true, no: true }], players: [{ id: "me", san: 50, skills: {} }], crew: [pepe("p1", "me")], seed: 5 }, o));
  const u = G.bdGet(s, "p1"); u.x = 4; u.y = 1; for (const id in at) { const v = G.bdGet(s, id); [v.x, v.y] = at[id]; } s.mode = "turn"; s.round = 2; s.planned = 1; return s;
}
const act = (s, id, a, who = "me") => G.bdAct(s, who, id, a), pull = (s, id = "p1", at = L, who = "me") => { const r = act(s, id, { k: "machine", x: at[0], y: at[1] }, who); assert.ok(r.ok, r.why); return r.ev; }, why = (s, id = "p1", at = L) => act(s, id, { k: "machine", x: at[0], y: at[1] }).why;
const stare = f => { f.intent = { k: "stare", cells: [[0, 1]], n: 0, san: 1 }; }, slot = (s, id = "p1", focus = null) => G.bdOptions(s, "me", id, focus)[2], evs = (ev, t) => ev.filter(e => e.t === t);
const IN = [[2, 3], [3, 3], [2, 4], [3, 4]];

T("位置：2×2 是四格；左右對調，左上角是 5-x、拉桿是 6-x，對調兩次回到原本", () => {
  const m = hang(), f = G.machFlip(m, 7); assert.deepStrictEqual(JS(G.machCells(m)), IN); assert.deepStrictEqual(JS([f.at, f.levers]), [[3, 3], [[5, 5], [1, 1]]]); assert.deepStrictEqual(JS(G.machFlip(f, 7)), m);
  assert.deepStrictEqual(JS(G.machCells(f)).map(String).sort(), IN.map(([x, y]) => String([6 - x, y])).sort(), "對調以後的四格，就是原本四格的鏡子"); for (let y = 0; y < 8; y++) for (let x = 0; x < 7; x++) assert.strictEqual(G.machIn(m, x, y), IN.some(c => c[0] === x && c[1] === y));
});
T("放得對不對：影子蓋到牠、東西、樓梯口、燈，拉桿不在柱子上、旁邊沒地方站，都擋得住", () => {
  const b = more => Object.assign({ map: map(), high: flat().map(r => r.replace(/\./g, "0")), machine: hang(), lamps: [[4, 3]], decor: [], start: [3, 7], starts: [[3, 7]], entry: [[2, 7]], goal: [2, 0], foes: [[2, 0]], puts: [[0, 0]] }, more), says = more => G.machErrors(b(more)).map(e => e.t).join("｜");
  assert.strictEqual(says({}), ""); assert.strictEqual(says({ machine: null }), ""); assert.match(says({ foes: [[2, 0], [3, 4]] }), /牠開場的位置 3,4/); assert.match(says({ puts: [[2, 4]] }), /東西的位置 2,4/); assert.match(says({ start: [3, 3] }), /樓梯口/); assert.match(says({ goal: [2, 3] }), /2,3/); assert.match(says({ lamps: [[3, 3]] }), /燈、擺設/); assert.match(says({ decor: [["oval", 5, 1]] }), /燈、擺設/);
  assert.match(says({ machine: Object.assign(hang(), { levers: [[4, 1]] }) }), /掛在柱子上/); assert.match(says({ cut: [[5, 1]] }), /掛在柱子上/); assert.match(says({ map: put(map(), 3, 4, "=") }), /普通的地板/); assert.match(says({ machine: Object.assign(hang(), { at: [6, 3] }) }), /普通的地板/); const h = b({}).high; h[4] = "0001000"; assert.match(says({ high: h }), /高低/);
  let shut = map(); [[4, 1], [6, 1], [5, 0], [5, 2]].forEach(([x, y]) => { shut = put(shut, x, y, "#"); }); assert.match(says({ map: shut }), /沒有地方站/); assert.match(says({ machine: { kind: "nope" } }), /沒有「nope」/); assert.match(says({ machine: { kind: "hang", at: [2, 3] } }), /要寫 at/);
});
T("什麼時候能拉：站旁邊、第 2 回合起、還沒做事的，整場壹次；不能拉的什麼都沒變", () => {
  const W = G.BD_TEXT.why, keep = (s, w, ...a) => { const was = JSON.stringify(s); assert.strictEqual(why(s, ...a), w); assert.strictEqual(JSON.stringify(s), was); };
  const s1 = mk(); s1.round = N.from - 1; keep(s1, W.nextRound); keep(mk({}, { p1: [3, 1] }), W.near); keep(mk(), W.none, "p1", [3, 3]); const used = mk(); G.bdGet(used, "p1").acted = true; keep(used, W.used);
  const walk = mk(); walk.mode = "walk"; walk.round = 0; keep(walk, W.later); assert.strictEqual(walk.mode, "walk", "開打前去碰，不會驚動牠"); assert.strictEqual(act(mk({ machine: null }), "p1", { k: "machine", x: 5, y: 1 }).why, W.none, "沒有機關的地方");
  const s = mk({}, { you: [0, 5] }); const ev = pull(s); assert.deepStrictEqual(JS(ev), [{ t: "machine", k: "pull", by: "p1", at: [5, 1] }]); assert.ok(G.bdGet(s, "p1").acted && !G.bdGet(s, "p1").bumped); assert.strictEqual(s.machine.used, 1); assert.ok(s.machine.armed && !s.machine.down); keep(s, W.pulled, "you", [1, 5]);
});
T("先撞牠、再去拉：同壹隻可以；拉完還可以撞", () => { const s = mk({}, { f: [4, 2], p1: [4, 1] }); assert.ok(act(s, "p1", { k: "shove", to: "f" }).ok); pull(s); const q = mk({}, { f: [4, 2] }); pull(q); assert.ok(act(q, "p1", { k: "shove", to: "f" }).ok); });
T("牠們動手以前掉下來：裡面的牠不安變少、那招沒了、不碰白布那壹次；下回合不走路，但是照樣亮招", () => {
  const s = mk({}, { you: [2, 6] }), f = G.bdGet(s, "f"), hp = f.hp, san = s.players[0].san; f.intent = { k: "line", cells: [[0, 1], [0, 2], [0, 3]], n: 1, san: 0 }; f.mark = { to: "you", at: 9, san: 1 }; pull(s); assert.strictEqual(f.hp, hp, "拉的時候還沒掉"); assert.ok(f.intent);
  const r = G.bdEnd(s, "me"), at = k => r.ev.findIndex(k); assert.strictEqual(at(e => e.t === "machine" && e.k === "drop"), 0, "最先演"); assert.deepStrictEqual(JS(r.ev[1]), { t: "hurt", id: "f", n: N.hang, why: "machine" }); assert.strictEqual(f.hp, hp - N.hang); assert.ok(!evs(r.ev, "hit").length, "那壹招沒有出來"); assert.ok(!f.draped); assert.strictEqual(G.bdGet(s, "you").hp, B.youHp); assert.strictEqual(f.mark, null);
  assert.ok(!r.ev.some(e => e.t === "move" && e.id === "f"), "下回合走不動"); assert.deepStrictEqual([f.x, f.y], [2, 3]); assert.ok(!s.machine.armed && s.machine.down); assert.ok(s.players[0].san <= san); const r2 = G.bdEnd(s, "me"); assert.ok(!evs(r2.ev, "machine").length, "只掉壹次"); assert.strictEqual(s.round, 4);
});
T("被壓到的下回合真的走不動：換四十種骰子，沒拉的時候會走過來，壓到的壹步都沒走", () => {
  const moved = hit => { let n = 0; for (let seed = 1; seed <= 40; seed++) { const s = mk({ seed }, { you: [6, 6], p1: [4, 1] }); if (hit) pull(s); else G.bdGet(s, "p1").gone = true; if (hit) G.bdGet(s, "p1").gone = true; const r = G.bdEnd(s, "me"); n += r.ev.some(e => e.t === "move" && e.id === "f") ? 1 : 0; } return n; }; assert.ok(moved(false) > 20, "沒拉的時候要會走"); assert.strictEqual(moved(true), 0);
});
T("掛得越久掉下來越重：每過一回合多 hangUp，到頂就不加；先看到的跟真的掉的一樣", () => {
  let last = 0; for (let r = N.from; r <= N.from + 7; r++) { const s = mk({ foes: [{ id: "f", foe: "f3g", hard: 3, x: 3, y: 4 }], rounds: 12 }), f = G.bdGet(s, "f"); s.round = r; const n = G.bdMachHit(s), hp = f.hp; assert.strictEqual(n, Math.min(N.hangMax, N.hang + (r - N.from) * N.hangUp)); assert.ok(n >= last); last = n; stare(f); pull(s); G.bdEnd(s, "me"); assert.strictEqual(hp - f.hp, n, "第 " + r + " 回合"); }
  assert.strictEqual(last, N.hangMax); assert.ok(G.bdMachTip("machine", 7)[1].includes("−7") && G.bdMachTip("machine")[1].includes("最多 " + N.hangMax));
});
T("影子的說明不寫死數字：每過一回合重多少，讀 hangUp", () => { const l = G.bdMachTip("armed", 6)[1] + G.bdMachTip("machine", 6)[1]; assert.ok(l.includes("重 " + N.hangUp) && !/[{}]/.test(l), l); });
T("撞不撞得進影子：旁邊能站、撞了會滑進去才算；不動到真的那場", () => {
  const s = mk({}, { p1: [6, 6], f: [1, 3] }), was = JSON.stringify(s); assert.ok(G.bdShoveIn(s, "me", "f"), "從左邊往右撞"); assert.strictEqual(JSON.stringify(s), was);
  const t = mk({}, { p1: [6, 6], f: [2, 0] }); assert.ok(!G.bdShoveIn(t, "me", "f"), "在最上面那排，只能橫著走");
});
T("大隻的壹樣；站在外面的不受影響；推到剛好安靜，就不會再被旁邊的打", () => {
  const s = mk({ foes: [{ id: "f", foe: "f3g", hard: 1, x: 3, y: 4 }, { id: "g", foe: "f3b", hard: 1, x: 4, y: 4 }] }), f = G.bdGet(s, "f"), g = G.bdGet(s, "g"), a = f.hp, b = g.hp; assert.ok(f.big); stare(f); pull(s); G.bdEnd(s, "me"); assert.strictEqual(f.hp, a - N.hang); assert.strictEqual(g.hp, b);
  const q = mk({ foes: [{ id: "f", foe: "f3a", hard: 1, x: 2, y: 3 }, { id: "g", foe: "f3b", hard: 1, x: 6, y: 5, extra: true }] }, { you: [6, 4] }); G.bdGet(q, "f").hp = N.hang; G.bdGet(q, "g").intent = { k: "pounce", cells: [[0, -1]], n: 1, san: 0 }; pull(q); const r = G.bdEnd(q, "me"); assert.ok(evs(r.ev, "calm").length); assert.strictEqual(q.over, "win"); assert.strictEqual(G.bdGet(q, "you").hp, B.youHp);
});
T("我們站在裡面也會疼；有人擋著的不會；先寫在紅線裡", () => {
  const s = mk({ crew: [pepe("p1", "me"), pepe("p2", "me")] }, { you: [3, 3], p2: [2, 4], f: [6, 7] }), y = G.bdGet(s, "you"), p = G.bdGet(s, "p2"); G.bdGet(s, "f").intent = null; assert.ok(!G.bdDanger(s).length); pull(s); p.guard = true;
  const d = G.bdDanger(s); assert.deepStrictEqual(JS(d.map(q => [q.x, q.y])), IN); assert.ok(d.every(q => q.machine && q.n === N.us && q.by === null && q.san === 0)); const hp = y.hp, php = p.hp; const r = G.bdEnd(s, "me"); assert.strictEqual(y.hp, hp - N.us); assert.strictEqual(p.hp, php); assert.ok(evs(r.ev, "block").length); assert.ok(!G.bdDanger(s).some(q => q.machine), "掉完就沒有了");
});
T("拉了以後，影子裡的牠紅線先不見（那招出不來）；把牠撞出去，紅線就回來", () => {
  const s = mk({}, { you: [2, 2] }), f = G.bdGet(s, "f"); f.x = 3; stare(f); assert.ok(G.bdDanger(s).some(d => d.by === "f")); pull(s); assert.ok(!G.bdDanger(s).some(d => d.by === "f")); const u = G.bdGet(s, "p1"); u.x = 2; u.y = 3; assert.ok(act(s, "p1", { k: "shove", to: "f" }).ok); assert.strictEqual(f.x, 4); assert.ok(G.bdDanger(s).some(d => d.by === "f")); const hp = f.hp; G.bdEnd(s, "me"); assert.strictEqual(f.hp, hp, "出去了就壓不到");
});
T("掉完以後：四格躲得住、不擋路；從外面撞進去招就沒了，在裡面換壹格不算", () => {
  const s = mk({ foes: [{ id: "f", foe: "f3b", hard: 1, x: 6, y: 7 }] }); G.bdGet(s, "f").intent = null; pull(s); G.bdEnd(s, "me"); const f = G.bdGet(s, "f"), u = G.bdGet(s, "p1"), bump = (from, at) => { [u.x, u.y] = from; [f.x, f.y] = at; u.bumped = false; stare(f); const r = act(s, "p1", { k: "shove", to: "f" }); assert.ok(r.ok, r.why); return r.ev; };
  IN.forEach(([x, y]) => { assert.strictEqual(G.bdCover(s, x, y), "frame"); assert.ok(!G.bdBlocked(s, x, y)); }); f.hp = f.hpMax = 9;
  assert.ok(!evs(bump([1, 3], [2, 3]), "frame").length, "裡面 → 裡面"); assert.ok(f.intent && !f.draped); assert.ok(evs(bump([0, 3], [1, 3]), "frame").length, "外面 → 裡面"); assert.ok(!f.intent && f.draped); assert.strictEqual(slot(s).frame, undefined); [u.x, u.y] = [0, 3]; [f.x, f.y] = [1, 3]; u.bumped = false; assert.strictEqual(slot(s).frame, "used");
});
T("「撞開」那壹格：旁邊只有拉桿就換成拉，寫會壓到幾個；旁邊也有牠，沒點先給牠，點了拉桿就給拉桿", () => {
  const s = mk({}, { you: [3, 3] }), o = slot(s); assert.deepStrictEqual(JS([o.k, o.ok, o.x, o.y, o.hits, o.ours, o.many]), ["machine", true, 5, 1, 1, 1, false]); assert.ok(!s.machine.armed, "只是看，沒有真的拉");
  const t = mk({}, { f: [4, 2] }), a = slot(t); assert.deepStrictEqual([a.k, a.ok, a.to, a.many], ["shove", true, "f", true]); const b = slot(t, "p1", G.bdLeverId(L)); assert.deepStrictEqual([b.k, b.ok, b.many], ["machine", true, true]); assert.strictEqual(slot(t, "p1", "f").k, "shove");
  t.round = 1; assert.strictEqual(slot(t).k, "shove"); assert.ok(!slot(t).many); const c = mk(); c.round = 1; assert.deepStrictEqual([slot(c).k, slot(c).ok, slot(c).why], ["machine", false, G.BD_TEXT.why.nextRound]); pull(s); assert.strictEqual(slot(s).k, "shove", "拉完了就變回撞開"); assert.strictEqual(slot(mk({}, { p1: [0, 0] })).k, "shove");
  const big = mk({ foes: [{ id: "f", foe: "f3g", hard: 1, x: 4, y: 2 }] }); big.round = 1; G.bdGet(big, "p1").pw = 1; assert.strictEqual(slot(big).why, G.BD_TEXT.why.heavy, "都不能用的時候，旁邊的牠先講");
});
T("撞開的預告：撞進影子、撞出影子；拉過、框掉了就不說", () => {
  const at = (f, u, o = {}) => { const s = mk({}, { f, p1: u }); Object.assign(s.machine, o); const x = slot(s, "p1", "f"); assert.strictEqual(x.k, "shove"); assert.ok(x.ok, x.why); return x.shade; };
  assert.strictEqual(at([1, 3], [0, 3]), "in"); assert.strictEqual(at([3, 3], [2, 3]), "out"); assert.strictEqual(at([2, 3], [1, 3]), "", "裡面換一格"); assert.strictEqual(at([1, 2], [0, 2]), "", "從旁邊過去");
  assert.strictEqual(at([3, 3], [2, 3], { used: 1, armed: true }), "out"); assert.strictEqual(at([1, 3], [0, 3], { used: 1, armed: true }), "in"); assert.strictEqual(at([1, 3], [0, 3], { used: 1, down: true }), "", "框已經在地上");
  const early = mk({}, { f: [1, 3], p1: [0, 3] }); early.round = 1; assert.strictEqual(slot(early, "p1", "f").shade, "", "第 1 回合還拉不動，先不說");
});
T("「拉」寫得出好壞：會讓招沒了、會壓到自己人", () => {
  const s = mk(); stare(G.bdGet(s, "f")); assert.deepStrictEqual([slot(s).stops, slot(s).ours], [true, 0]); G.bdGet(s, "f").intent = null; assert.strictEqual(slot(s).stops, false); assert.strictEqual(slot(s).done, false); G.bdGet(s, "f").hp = N.hang; assert.strictEqual(slot(s).done, true, "拉下去牠就安靜"); assert.strictEqual(slot(mk({}, { you: [3, 3] })).ours, 1);
});
T("畫面上的字：數字填好、不說是誰弄的，教的那兩句手機壹行放得下", () => {
  for (const k of ["lever", "machine", "armed"]) { const l = G.bdMachTip(k); assert.strictEqual(l.length, 2); assert.ok(!/[{}]|undefined/.test(l.join()), l.join()); } assert.ok(G.bdMachTip("machine")[1].includes("−" + N.hang)); assert.ok(G.bdMachTip("lever", N.hang, true)[1].includes(`第 ${N.from} 回合`)); ["machine", "armed"].forEach(k => assert.ok([...G.bdTip(k)].length <= 22, k)); Object.values(G.BD_TEXT.machine).forEach(t => assert.ok([...t].length <= 22, t));
});
T("說明卡不長回來：最多三行，一行（標籤加字）最多 20 個字，地板那句最多 22 個字", () => {
  const cards = [G.BD_TEXT.what.frame.split("\n")];
  for (const k of ["lever", "shelf", "machine", "armed", "fall"]) for (const early of [false, true]) cards.push(G.bdMachTip(k, G.NUM.cellarBoard.machine.hangMax, early)[1].split("\n"));
  for (const c of cards) { assert.ok(c.length <= 3, c.join()); for (const l of c) { const [icon, label, text] = l.split("｜"); assert.ok(icon && label && text && [...label + text].length <= 20 && !/[{}]/.test(l), l); } }
  for (const k of ["water", "wax", "cloth", "frame", "high", "dark", "hit", "stare"]) assert.ok([...G.BD_TEXT.tile[k].replace(/\{\w\}/g, "9")].length <= 22, k + G.BD_TEXT.tile[k]);
});
T("試算不會動到真的那壹場；整場存成 JSON 再打開，結果壹樣", () => {
  const s = mk(), was = JSON.stringify(s), c = G.bdCopy(s); pull(c); G.bdEnd(c, "me"); assert.strictEqual(JSON.stringify(s), was); G.bdOptions(s, "me", "p1"); assert.strictEqual(JSON.stringify(s), was); pull(s); const back = JS(s); G.bdEnd(s, "me"); G.bdEnd(back, "me"); assert.deepStrictEqual(JS(back), JS(s)); assert.ok(!("machine" in G.bdNew({ map: flat(), start: [3, 7], players: [{ id: "me", san: 50, skills: {} }], crew: [] })), "沒有機關的地方不多這壹欄");
});
T("拉了還沒掉，牠就安靜了：框不會再掉", () => { const s = mk({ goalAt: "g", things: [{ id: "g", x: 0, y: 0, name: "卡" }], crew: [pepe("p1", "me"), pepe("p2", "me")] }, { f: [4, 2], p2: [3, 2] }); pull(s); G.bdGet(s, "f").hp = 1; assert.ok(act(s, "p2", { k: "push", to: "f" }).ok); assert.ok(s.settled); s.machine.used = 0; assert.strictEqual(slot(s).k, "shove", "安靜了就不換成拉"); assert.ok(!s.machine.armed && !s.machine.down && !G.bdDanger(s).length); });
T("壹起下去：伺服器收得到拉的動作，倒數完才掉；拉了不能復原", () => {
  const sc = Object.values(G.SCENE_POOL).find(x => G.SCENE_MAPS[x.base] && (G.SCENE_MAPS[x.base].machine || {}).kind === "hang"), who = id => ({ id, name: id, san: 50, skills: {}, crew: [pepe("k" + id, id)] }), run = G.bpOpen(sc, { id: "r", members: [who("a"), who("b")], npcs: [], seed: 3 }), s = run.s, ev = []; G.bdAlarm(s, ev); s.round = 2; const [x, y] = s.machine.levers[0], u = s.units.find(v => v.owner === "a" && v.kind === "you"); [u.x, u.y] = [x, y + 1];
  const r = G.bpStep(run, "a", "act", { id: u.id, a: { k: "machine", x, y } }); assert.ok(r.ok, r.why); assert.ok(run.s.machine.armed); assert.strictEqual(run.undo, null); assert.ok(G.bpStep(run, "a", "end", {}, 1).ok); assert.ok(!run.s.machine.down); assert.ok(G.bpStep(run, "b", "end", {}, 2).ok); assert.ok(run.s.machine.down); assert.ok(run.log[run.log.length - 1].ev.some(e => e.t === "machine" && e.k === "drop"));
});
// ---------- 書架 ----------
// 規則用的小場地：書架在 (2,3)、(4,3)、(3,5)；佩佩站 (1,3) 往右推第壹座。真的排架間在最後壹項
const W = G.BD_TEXT.why, SH = [[2, 3], [4, 3], [3, 5]], smap = (more = m => m) => more(SH.reduce((m, [x, y]) => put(m, x, y, "#"), flat())), shelf = (o = {}, at = {}) => mk(Object.assign({ map: smap(), machine: { kind: "shelf", at: SH } }, o), Object.assign({ p1: [1, 3], f: [0, 0] }, at)), A = SH[0], hurts = ev => evs(ev, "hurt").map(e => [e.id, e.n]);
T("書架：往你的反方向倒；碰到還站著的那座，那座接著往同壹邊倒；倒過的格子都墊高壹階", () => {
  const s = shelf(), ev = pull(s, "p1", A); assert.deepStrictEqual(JS(ev[0]), { t: "machine", k: "tip", by: "p1", dir: [1, 0], list: [{ at: [2, 3], cells: [[3, 3]] }, { at: [4, 3], cells: [[5, 3], [6, 3]] }] });
  assert.strictEqual(s.high[3], "0001011"); assert.strictEqual(s.map[3], "..#.#..", "書架自己那格還是擋路的"); assert.ok(s.machine.fell[0] && s.machine.fell[1] && !s.machine.fell[2]); assert.ok(G.bdGet(s, "p1").acted, "用掉這回合的動作");
  const b = shelf({}, { p1: [3, 3] }); pull(b, "p1", A); assert.deepStrictEqual(JS(b.machine.fell), [{ dir: [-1, 0], cells: [[1, 3], [0, 3]] }, null, null], "從另外壹邊推，就往另外壹邊倒");
});
T("書架最多倒三格；碰到牆、柱子、更高的地方、倒過的書架就停", () => {
  const cells = (o, at, p) => { const s = shelf(o, at); return JS(pull(s, "p1", p)[0].list.flatMap(f => f.cells)); }, up = [3, 6];
  assert.deepStrictEqual(cells({ map: smap(m => put(m, 3, 3, "#")) }, { p1: up }, SH[2]), [[3, 4]], "柱子"); assert.deepStrictEqual(cells({}, { p1: up }, SH[2]), [[3, 4], [3, 3], [3, 2]], "三格"); const h = flat().map(r => r.replace(/\./g, "0")); h[3] = "0001000"; assert.deepStrictEqual(cells({ high: h }, { p1: up }, SH[2]), [[3, 4]], "更高的地方");
  const s = shelf({}, { p1: up }); pull(s, "p1", SH[2]); s.units.find(u => u.id === "p1").acted = false; const u = G.bdGet(s, "p1"); [u.x, u.y] = [1, 3]; assert.strictEqual(why(s, "p1", A), W.notip, "旁邊那格已經被書墊高，倒不過去"); assert.ok(!u.acted);
});
T("直接壓到牠，招還在；連著倒的那座更重，那壹招也沒了，下回合照常；大隻的壹樣；壓到我們扣 1；被壓到的站到書上，再把牠撞下來會摔到", () => {
  const s = shelf({}, { f: [5, 3], you: [3, 3] }), f = G.bdGet(s, "f"); stare(f); const hp = f.hp, ev = pull(s, "p1", A); assert.deepStrictEqual(JS(hurts(ev)), [["you", N.us], ["f", N.shelf + N.row]]); assert.strictEqual(f.hp, hp - N.shelf - N.row); assert.ok(!f.intent && !f.rooted, "連著倒的，招沒了，走得動"); assert.strictEqual(s.high[3], "0001011"); G.bdGet(s, "p1").acted = false; const p = G.bdGet(s, "p1"); [p.x, p.y] = [5, 2]; assert.ok(evs(act(s, "p1", { k: "shove", to: "f" }).ev, "fall").some(e => e.id === "f"), "從書上撞下來");
  const near = shelf({}, { f: [3, 3] }), nf = G.bdGet(near, "f"); stare(nf); pull(near, "p1", A); assert.ok(nf.intent, "直接壓到的，招還在"); assert.strictEqual(nf.hp, nf.hpMax - N.shelf);
  const big = shelf({ foes: [{ id: "f", foe: Object.keys(G.BD_FOES).find(k => G.BD_FOES[k].big), hard: 3, x: 0, y: 0 }] }, { f: [3, 3] }), b0 = G.bdGet(big, "f").hp; pull(big, "p1", A); assert.strictEqual(G.bdGet(big, "f").hp, b0 - N.shelf);
  const last = shelf({}, { f: [3, 3] }); G.bdGet(last, "f").hp = N.shelf; pull(last, "p1", A); assert.strictEqual(last.over, "win", "壓到安靜，這場就過了");
});
T("書倒在水、打蠟、白布上：變成普通的地板再高壹階，站在那裡的也壹樣", () => {
  for (const ch of ["~", "=", "%"]) { const s = shelf({ map: smap(m => put(put(m, 3, 3, ch), 5, 3, ch)) }, { f: [5, 3] }); pull(s, "p1", A); assert.strictEqual(s.map[3], "..#.#.."); assert.strictEqual(s.high[3], "0001011"); }
});
T("什麼時候能推：站旁邊、第 2 回合起、還沒做事的；每座壹次；牠安靜了就不用推", () => {
  const c = f => { const s = shelf(); f(s); const before = JSON.stringify(s), w = why(s, "p1", A); assert.strictEqual(JSON.stringify(s), before); return w; };
  assert.strictEqual(c(s => { s.round = 1; }), W.nextRound); assert.strictEqual(c(s => { s.mode = "walk"; }), W.later); assert.strictEqual(c(s => { G.bdGet(s, "p1").acted = true; }), W.used); assert.strictEqual(c(s => { G.bdGet(s, "p1").x = 0; }), W.near); assert.strictEqual(c(s => { s.settled = true; }), W.later);
  const s = shelf(); pull(s, "p1", A); G.bdGet(s, "p1").acted = false; assert.strictEqual(why(s, "p1", A), W.toppled); assert.strictEqual(slot(s).k, "shove", "倒過的不再換成推倒");
});
T("看結果不會動到真的場；鈕：壓得到牠幾隻、扣幾點、會不會壓到自己人；兩座都在旁邊先給壓得到牠的", () => {
  const s = shelf({}, { f: [5, 3], you: [3, 3] }), was = JSON.stringify(s), o = slot(s); assert.strictEqual(JSON.stringify(s), was, "試算把真的地板墊高了"); assert.deepStrictEqual(JS([o.k, o.ok, o.shelf, o.x, o.y, o.hits, o.dmg, o.ours, o.stops, o.row, o.many]), ["machine", true, true, 2, 3, 1, N.shelf + N.row, 1, false, 2, false]); assert.deepStrictEqual(JS(o.cells), [[3, 3, 0], [5, 3, 1], [6, 3, 1]]); assert.deepStrictEqual(JS([o.dir, o.foe, o.mates]), [[1, 0], "f", 0]);
  G.bdGet(s, "you").owner = "b"; assert.strictEqual(slot(s).mates, 1, "壓到隊友的"); stare(G.bdGet(s, "f")); assert.ok(slot(s).stops); const direct = shelf({}, { f: [3, 3] }); stare(G.bdGet(direct, "f")); assert.ok(!slot(direct).stops); const by = shelf({}, { f: [1, 2] }), sh = slot(by); assert.deepStrictEqual(JS([sh.k, sh.many, sh.alt.k, sh.alt.x, sh.alt.y]), ["shove", true, "machine", 2, 3], "旁邊也有牠：鈕是撞開，帶著推倒會怎樣"); assert.strictEqual(slot(by, "p1", G.bdLeverId(A)).k, "machine"); G.bdGet(by, "p1").bumped = true; const after = slot(by); assert.deepStrictEqual(JS([after.k, after.ok, after.alt.k]), ["shove", false, "machine"], "剛撞完不自己換成推倒，免得連按兩下就倒了"); assert.ok(slot(by, "p1", G.bdLeverId(A)).ok, "點了書架才換");
  const mid = shelf({}, { p1: [3, 3], f: [0, 0], you: [1, 3] }), md = slot(mid); assert.strictEqual(md.ours, 0, "兩座都沒壓到牠：先給不會壓到自己人的");
  const two = shelf({}, { p1: [3, 3], f: [6, 3] }), t = slot(two); assert.deepStrictEqual(JS([t.x, t.y, t.hits, t.many]), [4, 3, 1, true]); const pick = slot(two, "p1", G.bdLeverId(A)); assert.deepStrictEqual(JS([pick.x, pick.y, pick.hits]), [2, 3, 0], "點了哪座就是哪座");
});
T("先看得到哪裡連得起來：每壹邊會倒到哪幾格；撞開會把牠撞進連著倒的那格，鈕會寫；只壓到小的，寫得出來", () => {
  const s = shelf(), w = G.bdShelfWays(s, 0); assert.deepStrictEqual(JS(w.find(v => v.dir[0] === 1).cells), [[3, 3, 0], [5, 3, 1], [6, 3, 1]]); assert.strictEqual(w.length, 4); assert.deepStrictEqual([...G.bdRows(s)].sort(), ["0,3", "1,3", "5,3", "6,3"]);
  const t = shelf({}, { p1: [5, 1], f: [5, 2], you: [1, 3] }), o = slot(t), no = f => { const c = shelf({}, { p1: [5, 1], f: [5, 2], you: [1, 3] }); f(c); return slot(c).shade; }; assert.strictEqual(no(c => { c.units.filter(u => u.side === "us" && u.id !== "p1").forEach(u => { u.acted = true; }); G.bdGet(c, "p1").moved = true; }), "", "沒有人推得到就不寫"); assert.strictEqual(no(c => { c.round = 1; }), "", "第壹回合還不能推"); assert.deepStrictEqual(JS([o.k, o.ok, o.shade]), ["shove", true, "in"]); act(t, "p1", { k: "shove", to: "f" }); assert.deepStrictEqual(JS([G.bdGet(t, "f").x, G.bdGet(t, "f").y]), [5, 3]); assert.strictEqual(slot(shelf({}, { p1: [0, 4], f: [1, 4] })).shade, "", "沒撞進去的不寫");
  assert.strictEqual(slot(shelf({}, { f: [5, 3] })).cuts, false, "連著倒的壓到牠：就是要這樣用"); assert.deepStrictEqual(JS([slot(s).row, slot(s).hits, slot(s).cuts]), [2, 0, true], "兩座壹起倒卻壓不到：先講"); const bn = slot(shelf({}, { f: [3, 3] })); assert.deepStrictEqual(JS([bn.row, bn.hits, bn.heavy, bn.cuts]), [2, 1, false, true], "兩座壹起倒，只壓到輕的：先講"); const sm = shelf({}, { f: [6, 0] }); sm.units.push(Object.assign(JS(G.bdGet(sm, "f")), { id: "m1", minion: true, x: 5, y: 3, hp: 20 })); const so = slot(sm); assert.deepStrictEqual(JS([so.row, so.foe, so.small, so.cuts, so.now]), [2, "m1", true, true, null], "只壓到小的，也算白白用掉"); const end = shelf({}, { f: [3, 3] }); end.round = end.max; assert.strictEqual(slot(end).cuts, false, "最後壹回合不講"); const u = shelf({}, { p1: [2, 2], f: [2, 5] }); assert.deepStrictEqual(JS([slot(u).k, slot(u).row, slot(u).hits, slot(u).cuts]), ["machine", 1, 1, true], "往前單獨推，橫的就連不起來"); assert.strictEqual(slot(shelf({}, { p1: [3, 6], f: [3, 3] })).cuts, true, "書堆倒在兩座中間，也擋掉了"); assert.strictEqual(slot(shelf({}, { p1: [3, 4], f: [3, 6] })).cuts, false, "本來就沒跟別座連、也沒擋到的");
  pull(s, "p1", A); assert.strictEqual(G.bdRows(s).size, 0, "倒過就連不起來了"); assert.deepStrictEqual(JS(G.bdShelfWays(s, 0)), []); const q = shelf(); q.settled = true; assert.strictEqual(G.bdRows(q).size, 0);
  const z = shelf({}, { f: [5, 3] }), f = G.bdGet(z, "f"); z.units.push(Object.assign(structuredClone(f), { id: "m", minion: true, x: 6 })); assert.deepStrictEqual(JS([slot(z).foe, slot(z).small, slot(z).hits]), ["f", false, 2], "壹起壓到：說主要的"); f.x = 0; f.y = 0; assert.deepStrictEqual(JS([slot(z).foe, slot(z).small]), ["m", true]);
});
T("先倒的那座壓住牠：這回合大家推牠都多幾點，下回合就沒有；連著倒的沒有", () => {
  const two = { crew: [pepe("p1", "me"), pepe("p2", "me")] }, s = shelf(two, { p1: [2, 2], p2: [1, 5], f: [2, 5] }), f = G.bdGet(s, "f"), one = () => G.bdOptions(s, "me", "p2").find(o => o.k === "push").dmg; stare(f); f.hp = 30; const low = one(); pull(s, "p1", A);
  assert.ok(f.pinned); assert.strictEqual(one(), low + N.pin); assert.deepStrictEqual(JS(G.bdLasting(f)), ["pinned"]); G.bdEnd(s, "me"); assert.ok(!f.pinned, "只有這回合"); const t = shelf({}, { f: [5, 3] }); pull(t, "p1", A); assert.ok(!G.bdGet(t, "f").pinned);
});
T("腳印：自己站得到就是自己的，只有隊友站得到要說是隊友", () => {
  const at = pal => { const s = shelf({ players: [{ id: "me", san: 50, skills: {} }, { id: "pal", san: 50, skills: {} }], crew: [pepe("p1", "me"), pepe("p2", "pal")] }, { p1: [3, 3], p2: pal, f: [5, 3] }); s.units.forEach(u => { if (u.side === "us") u.moved = true; }); return slot(s, "p1", G.bdLeverId(s.machine.at[1])).now; };
  assert.strictEqual(at([0, 6]), null, "沒有人站得到"); assert.strictEqual(at([1, 3]).mate, true); const own = shelf({}, { p1: [3, 3], f: [5, 3] }); assert.strictEqual((slot(own, "p1", G.bdLeverId(own.machine.at[1])).now || {}).mate, false);
});
T("壓住了牠：按過結束的隊友，還有佩佩能推就算還沒結束；都推過了、或沒壓住的不動", () => {
  const play = (at, f, ac) => { const s = shelf({ players: [{ id: "me", san: 50, skills: {} }, { id: "pal", san: 50, skills: {} }], crew: [pepe("p1", "me"), pepe("p2", "pal")] }, { p1: at, p2: [0, 6], f }); G.bdGet(s, "p2").acted = !!ac; const o = s.players.find(p => p.id === "pal"); o.done = true; pull(s, "p1", A); return o.done; };
  assert.strictEqual(play([2, 2], [2, 5]), false); assert.strictEqual(play([2, 2], [2, 5], true), true); assert.strictEqual(play([2, 2], [6, 0]), true, "沒壓到"); assert.strictEqual(play([1, 3], [5, 3]), true, "連著倒的沒有壓住");
});
T("書架每天站哪幾格會換：每壹種都放得對；沒寫 more 的照舊", () => {
  const m = G.SCENE_MAPS["b4-stacks"], all = G.machLays(m), holes = l => l.map.join("").split("#").length; assert.ok(all.length >= 3); assert.deepStrictEqual(JS(G.machErrors(m)), []);
  all.forEach(l => { l.machine.at.forEach(([x, y]) => assert.strictEqual(l.map[y][x], "#")); assert.strictEqual(holes(l), holes(m), "舊的位置要變回地板"); assert.ok(!l.machine.more); });
  assert.ok(G.machErrors({ ...m, machine: { ...m.machine, more: [[[3, 1], [4, 3], [2, 5]]] } }).some(e => e.t.startsWith("第 2 種站法")), "站到牠開場的位置"); const h = Object.values(G.SCENE_MAPS).find(b => b.machine && b.machine.kind === "hang"); assert.strictEqual(G.machLays(h)[0].machine, h.machine);
});
T("站在同一格可以選往對面、左、右，不能往自己；沒帶方向照舊往對面（決定 0266）", () => {
  const mkD = () => shelf({}, { p1: [1, 3], f: [0, 0] }), s = mkD(), o = slot(s); assert.deepStrictEqual(JS(o.ways.map(w => String(w.dir)).sort()), ["-1,0", "0,-1", "0,1", "1,0"].filter(d => d !== "-1,0").sort());
  for (const way of [0, 1, 2, 3]) { const c = mkD(), r = G.bdAct(c, "me", "p1", { k: "machine", x: 2, y: 3, way }); const d = [[1, 0], [-1, 0], [0, 1], [0, -1]][way]; assert.strictEqual(r.ok, d[0] !== -1, "方向 " + way); if (r.ok) assert.deepStrictEqual(JS(r.ev.find(e => e.k === "tip").dir), d); }
  for (const way of ["1", "length", 4, -1, null]) { const c = mkD(), r = G.bdAct(c, "me", "p1", { k: "machine", x: 2, y: 3, way }); assert.strictEqual(r.ok, false, String(way)); assert.ok(!c.machine.fell[0], "不能倒下去"); }
  const old = mkD(), r = G.bdAct(old, "me", "p1", { k: "machine", x: 2, y: 3 }); assert.deepStrictEqual(JS(r.ev.find(e => e.k === "tip").dir), [1, 0]);
});
T("先倒的那座壓住牠：招還在招還在、下回合走不動；連著倒的反過來。鈕寫得出來。隊友的不會被壓到蹲下", () => {
  const s = shelf({}, { p1: [2, 2], f: [2, 5] }), f = G.bdGet(s, "f"); stare(f); const x = slot(s); assert.deepStrictEqual(JS([x.dmg, x.root, x.stops, x.now, x.heavy]), [N.shelf, true, false, null, false]); pull(s, "p1", A); assert.ok(f.intent && f.rooted); assert.deepStrictEqual(JS([f.x, f.y]), [2, 5]); G.bdEnd(s, "me"); assert.deepStrictEqual(JS([f.x, f.y]), [2, 5], "出完招還在原地"); assert.ok(!f.rooted);
  const t = shelf({}, { f: [5, 3] }); stare(G.bdGet(t, "f")); assert.deepStrictEqual(JS([slot(t).root, slot(t).stops, slot(t).heavy]), [false, true, true]); const o = shelf({}, { f: [5, 3] }), g = G.bdGet(o, "f"); g.intent = null; g.mark = null; assert.deepStrictEqual(JS([slot(o).heavy, slot(o).stops, slot(o).root]), [true, false, false], "本來就沒亮招的，也不會寫走不動"); const w = shelf({}, { p1: [3, 3], f: [5, 3], you: [1, 3] }); assert.deepStrictEqual(JS([slot(w, "p1", G.bdLeverId([4, 3])).cuts, slot(w, "p1", G.bdLeverId([4, 3])).now.at]), [true, A], "有人站得到另壹邊，現在就連得起來：說得出是哪壹座"); w.round = w.max; assert.ok(!slot(w, "p1", G.bdLeverId([4, 3])).cuts, "最後壹回合不叫人留著"); w.round = N.from; w.players.push(Object.assign({}, w.players[0], { id: "pal", done: true })); G.bdGet(w, "you").owner = "pal"; G.bdGet(w, "p1").moved = true; /* 自己走不動了：同一格選得了方向以後，走得動的話還繞得到 */ assert.strictEqual(slot(w, "p1", G.bdLeverId([4, 3])).now, null, "按了結束的人不會再推");
  const d = shelf({}, { you: [3, 3] }); assert.deepStrictEqual(JS(slot(d).drop), []); G.bdGet(d, "you").hp = 1; assert.deepStrictEqual(JS(slot(d).ways.find(w => w.dir[0] === 1).drop), ["you"], "會壓到蹲下的，寫得出是誰"); assert.strictEqual(slot(d).ours, 0, "鈕先給不會壓到自己人的那一邊");
  const q = shelf({}, { you: [3, 3] }), y = G.bdGet(q, "you"); y.owner = "pal"; y.hp = 1; assert.strictEqual(slot(q).ours, 0); pull(q, "p1", A); assert.strictEqual(y.hp, 1); assert.ok(!y.down); const r = shelf({}, { you: [3, 3] }), z = G.bdGet(r, "you"); z.owner = "pal"; const rw = slot(r).ways.find(w => w.dir[0] === 1); assert.deepStrictEqual(JS([rw.ours, rw.mates]), [1, 1]);
});
T("書架放得對不對：左右對調、不能放東西的格子、會倒到牠開場的位置擋得住", () => {
  const m = { kind: "shelf", at: SH }, b = more => Object.assign({ map: smap(), high: flat().map(r => r.replace(/\./g, "0")), machine: m, lamps: [], decor: [], foes: [[3, 1]], puts: [[1, 2]], goal: [3, 1] }, more), says = more => G.machErrors(b(more)).map(e => e.t).join("｜"); assert.strictEqual(says({}), ""); assert.deepStrictEqual(JS(G.machFlip(m, 7).at), [[4, 3], [2, 3], [3, 5]]);
  assert.match(says({ foes: [[3, 2]] }), /書架會倒到牠開場的位置 3,2/); assert.match(says({ puts: [[0, 3]] }), /東西的位置 0,3/); assert.match(says({ lamps: [[6, 3]] }), /燈、擺設/); assert.match(says({ decor: [["oval", 2, 3]] }), /燈、擺設/); assert.match(says({ map: flat() }), /要寫成柱子/); assert.match(says({ machine: { kind: "shelf", at: [[2, 3], [2, 3]] } }), /不能重複/);
  const full = JS(G.machFull(m, b({}))).map(String); assert.strictEqual(new Set(full).size, full.length); for (const c of ["2,3", "0,3", "3,3", "6,3", "3,2", "3,7"]) assert.ok(full.includes(c), c); assert.ok(!full.includes("3,1") && !full.includes("1,2"));
});
T("真的排架間：三座都連得起來，直的橫的都有（中間那座兩條線共用，推了壹條另壹條就沒了，才有得選）", () => {
  const M = G.SCENE_MAPS["b4-stacks"], B = (x, y) => (M.map[y] || "")[x] === undefined || M.map[y][x] === "#", ways = []; M.machine.at.forEach((p, i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(d => { const from = [p[0] - d[0], p[1] - d[1]], t = B(...from) ? [] : G.machTip(G.machNew(M.machine), i, d, B, () => 0); if (t.length > 1 && t[1].cells.length) ways.push([String(p), d[0] ? "橫" : "直"]); }));
  assert.strictEqual(new Set(ways.map(w => w[0])).size, 3, JSON.stringify(ways)); assert.deepStrictEqual([...new Set(ways.map(w => w[1]))].sort(), ["橫", "直"].sort());
});
T("排架間：開場以後隨便推哪壹座，斷線接回來的樣子跟真的壹樣（狀態都在 s 裡）", () => {
  const s = shelf(); pull(s, "p1", A); const back = JSON.parse(JSON.stringify(s)); assert.deepStrictEqual(JS(G.bdCopy(back)), back); const c = G.bdCopy(s), u = G.bdGet(c, "p1"); u.acted = false; [u.x, u.y] = [3, 6]; pull(c, "p1", SH[2]); assert.ok(!s.machine.fell[2]); assert.strictEqual(s.high[4], "0000000");
});
T("隊友按過結束、站在影子裡：別人壹拉，他就算還沒結束，走得開；不在影子裡的不動", () => {
  const sc = Object.values(G.SCENE_POOL).find(x => G.SCENE_MAPS[x.base] && (G.SCENE_MAPS[x.base].machine || {}).kind === "hang"), who = id => ({ id, name: id, san: 50, skills: {}, crew: [pepe("k" + id, id)] });
  for (const inside of [true, false]) {
    const run = G.bpOpen(sc, { id: "r", members: [who("a"), who("b")], npcs: [], seed: 3 }), s = run.s; G.bdAlarm(s, []); s.round = 2; const [x, y] = s.machine.levers[0], you = id => run.s.units.find(v => v.owner === id && v.kind === "you"), a = you("a"), b = you("b"), done = id => run.s.players.find(p => p.id === id).done; [a.x, a.y] = [x, y + 1]; [b.x, b.y] = inside ? s.machine.at : [6, 6]; const hp = b.hp;
    assert.ok(G.bpStep(run, "b", "end", {}, 1).ok); assert.ok(run.due); assert.ok(G.bpStep(run, "a", "act", { id: a.id, a: { k: "machine", x, y } }, 2).ok); assert.strictEqual(done("b"), !inside); assert.strictEqual(done("a"), false); assert.strictEqual(!!run.due, !inside, "沒有人按著就不倒數");
    assert.ok(G.bpStep(run, "a", "end", {}, 3).ok); assert.strictEqual(!!run.s.machine.down, !inside, "他還沒按，框就還沒掉"); if (!inside) continue;
    const to = G.bdReach(run.s, you("b")).find(p => !G.machIn(run.s.machine, p.x, p.y)); assert.ok(G.bpStep(run, "b", "act", { id: you("b").id, a: { k: "walk", x: to.x, y: to.y } }, 4).ok); assert.ok(G.bpStep(run, "b", "end", {}, 5).ok); assert.ok(run.s.machine.down); assert.ok(!run.log[run.log.length - 1].ev.some(e => e.t === "hurt" && e.id === you("b").id && e.why === "machine")); assert.ok(you("b").hp <= hp);
  }
});
T("別人拉了拉桿：影子裡的隊友走過了也可以再走壹次，只有這壹次；自己的、不在影子裡的不給；兩邊算出來的壹樣", () => {
  const mk2 = () => { const s = mk({ players: [{ id: "me", san: 50, skills: {} }, { id: "you2", san: 50, skills: {} }], crew: [pepe("p1", "me"), pepe("p3", "me"), pepe("p2", "you2"), pepe("p4", "you2")], ways: [{ kind: "push", ok: true, no: true }] }, { p3: [2, 4], p2: [3, 3], p4: [6, 6] }); ["p2", "p3", "p4"].forEach(id => { G.bdGet(s, id).moved = true; }); s.players.forEach(p => { p.done = p.id === "you2"; }); return s; };
  const s = mk2(), t = JSON.parse(JSON.stringify(s)); pull(s); pull(t); assert.deepStrictEqual(JS(s), JS(t), "同壹步，兩邊壹樣"); const at = id => G.bdGet(s, id);
  assert.strictEqual(at("p2").moved, false, "這回合剛走進去的：走得出來"); assert.strictEqual(at("p2").went, true, "走過就是走過，坐著的不會多擋"); assert.strictEqual(at("p4").moved, true, "不在影子裡的不給"); assert.strictEqual(at("p3").moved, true, "自己的不給"); assert.strictEqual(s.players[1].done, false);
  const out = () => G.bdReach(s, at("p2")).find(p => !G.machIn(s.machine, p.x, p.y)), a = out(); assert.ok(act(s, "p2", { k: "walk", x: a.x, y: a.y }, "you2").ok); assert.strictEqual(act(s, "p2", { k: "walk", x: 3, y: 3 }, "you2").ok, false, "只多這壹次");
  G.bdGet(s, "p1").acted = false; assert.strictEqual(act(s, "p1", { k: "machine", x: L[0], y: L[1] }).ok, false); assert.strictEqual(at("p2").moved, true, "拉不了第二次，也不會再給");
  const o = mk2(); G.bdGet(o, "p2").moved = false; const n = G.bdMv(o, G.bdGet(o, "p2")); pull(o); assert.deepStrictEqual([G.bdGet(o, "p2").moved, !!G.bdGet(o, "p2").went, G.bdMv(o, G.bdGet(o, "p2"))], [false, false, n], "上壹回合就站在裡面、還沒走的：照舊壹次，步數不變");
});
T("拉桿的說明：寫現在壓多重、每回合多多少，數字讀設定", () => {
  const N = G.NUM.cellarBoard.machine, l = G.bdMachTip("lever", 6)[1]; for (const w of ["−6", "體力 −" + N.us]) assert.ok(l.includes(w), l);
  const early = G.bdMachTip("lever", 6, true)[1]; assert.ok(early.includes("第 " + N.from + " 回合") && !l.includes("回合起"), early);
});
T("每壹間機關房：兩個月每天的擺法都過檢查，影子沒有蓋到牠；左右對調的日子，機關也跟著對調", () => {
  const list = Object.values(G.SCENE_POOL).filter(x => G.SCENE_MAPS[x.base] && G.SCENE_MAPS[x.base].machine); assert.ok(list.length);
  for (const sc of list) { const seen = new Set(), m = G.SCENE_MAPS[sc.base]; assert.ok(m.fixed, sc.base + " 要寫 fixed，不然每週開哪間會大亂"); for (let i = 0; i < 60; i++) { const day = G.addDays("2026-12-23", i), x = G.scWithChest(G.scDaily(sc, day), day); assert.notStrictEqual(G.scDaily(sc, day), sc, "退回原來的擺法 " + day); assert.deepStrictEqual(JS(G.scCheck(x)), []); seen.add(x.machine.at.join()); const full = G.machFull(x.machine, x).map(String); x.put.forEach(p => assert.ok(!full.includes(String(p.at)), p.id + " 在機關的格子上 " + day)); (x.machine.levers || x.machine.at).forEach(([a, b]) => assert.strictEqual(x.map[b][a], x.machine.kind === "cart" ? "." : "#")); } assert.strictEqual(seen.size, 2 * G.machLays(m).length, "每種站法，都有對調、有沒對調"); }
});
T("機關房不會自己排到：不進每週的輪替，也不拿來裝以前的三選壹房間", () => {
  const machs = Object.keys(G.SCENE_MAPS).filter(k => G.SCENE_MAPS[k].machine); for (let i = 0; i < 30; i++) for (const f of [1, 2, 3, 4, 5]) { assert.ok(!machs.includes(G.scWeekBase(f, G.addDays("2026-12-21", i * 7)))); assert.ok(!machs.includes(G.scRoomScene({ id: "x" + i, title: "房間", floor: f }).base)); }
  const pool = Object.fromEntries(Object.entries(G.SCENE_POOL).filter(([, x]) => !(G.SCENE_MAPS[x.base] || {}).machine)), boss = G.CELLAR_FOES.find(f => f.boss && f.floor === 3) || G.CELLAR_FOES.find(f => f.boss), hang = JS(Object.values(G.SCENE_POOL).find(x => !pool[x.id] && x.floor === 3)); hang.put.find(p => p.foe).foe = boss.id; assert.ok(G.scGuard(hang)); const more = Object.assign({}, pool, { [hang.id]: hang });
  for (let i = 0; i < 16; i++) { const mon = G.addDays("2026-12-21", i * 7), go = p => JS(G.scGates(mon, G.scBases(mon, null, p, G.SCENE_FLOORS), p, G.SCENE_FLOORS, mon)); assert.deepStrictEqual(go(more), go(pool), "守門那格不會挑到機關房 " + mon); }
});
T("程式試走會用機關；旅客不去拉", () => {
  const go = helper => { const s = mk({}, { you: [6, 6] }); s.round = N.from + 3; /* 掛久了才重：剛能拉的時候只扣 2，試走會先推 */ stare(G.bdGet(s, "f")); return G.aiStep(s, { who: "me", plan: "push", helper }); }, used = q => !!q && q.some(x => x[1].k === "machine"); assert.ok(used(go(false))); assert.ok(!used(go(true)));
});
// 推車：一台在 (2,4)。佩佩站它右邊 (3,4) 往左推
const cart = (at = [[2, 4]]) => ({ kind: "cart", at }), C = [2, 4];
const mkC = (at = {}, o = {}) => { const s = mk(Object.assign({ map: flat(), machine: cart(o.at), foes: [{ id: "f", foe: "f3a", hard: 3, x: 6, y: 0 }] }, o.more), Object.assign({ p1: [3, 4] }, at)); return s; };
const now = s => JS(s.machine.now);

T("推車：往推的反方向滑到底，不停死角；車那格走不過去、也可以再推", () => {
  const s = mkC(); assert.ok(G.bdBlocked(s, ...C)); const ev = pull(s, "p1", C); assert.deepStrictEqual(now(s), [[0, 4]]); assert.deepStrictEqual(JS(evs(ev, "machine")[0].to), [0, 4]); assert.ok(G.bdGet(s, "p1").acted && G.machLeft(s.machine));
  const c = mkC({ p1: [2, 3] }); pull(c, "p1", C); assert.deepStrictEqual(now(c), [[2, 6]], "(2,7) 是樓梯口，停前一格"); const d = mkC({ p1: [1, 7], you: [0, 0] }, { at: [[2, 7]] }); pull(d, "p1", [2, 7]); assert.deepStrictEqual(now(d), [[5, 7]], "(6,7) 是死角，停前一格");
});
T("推車：第 1 回合不能推；隔著推、推不動的邊都不行", () => {
  const s = mkC(); s.round = N.from - 1; assert.strictEqual(why(s, "p1", C), G.BD_TEXT.why.nextRound);
  assert.strictEqual(why(mkC({ p1: [5, 4] }), "p1", C), G.BD_TEXT.why.near);
  assert.strictEqual(why(mkC({ p1: [1, 4] }, { at: [[0, 4]] }), "p1", [0, 4]), G.BD_TEXT.why.noroll);
});
T("推車撞到牠：扣 1、推一格，車停在牠本來那格前面；大隻的只扣不動", () => {
  for (const big of [false, true]) { const s = mkC({ f: [1, 4] }); const z = G.bdGet(s, "f"); z.big = big; const hp = z.hp; pull(s, "p1", C); assert.strictEqual(z.hp, hp - N.cart); assert.deepStrictEqual([z.x, z.y], big ? [1, 4] : [0, 4]); assert.deepStrictEqual(now(s), [C], "牠就在隔壁，車沒動"); }
  const s = mkC({ f: [0, 4] }); pull(s, "p1", C); assert.deepStrictEqual(now(s), [[1, 4]]);
});
T("推車撞到牠：那一招沒了，每隻一場一次", () => {
  const s = mkC({ f: [1, 4] }), z = G.bdGet(s, "f"); stare(z); assert.ok(slot(s).stops); const ev = pull(s, "p1", C); assert.ok(!z.intent && evs(ev, "jam").length === 1);
  stare(z); const u = G.bdGet(s, "p1"); [u.x, u.y] = [1, 4]; [z.x, z.y] = [0, 4]; z.x = 0; s.machine.now = [[2, 4]]; [u.x, u.y] = [3, 4]; [z.x, z.y] = [1, 4]; u.moved = u.acted = false; pull(s, "p1", C); assert.ok(z.intent, "第二次不取消");
});
T("推車回家：一段一段直直走、不穿牆；原位被另一台佔著的，那台走了再回補", () => {
  const at = [[2, 4], [4, 3]], run = now => { const s = mkC({ f: [3, 0], p1: [3, 1] }, { at }); s.machine.now = JS(now); G.bdGet(s, "f").hp = 1; const ev = G.bdAct(s, "me", "p1", { k: "push", to: "f" }).ev; return { s, ev: evs(ev, "roll") }; };
  for (const now of [[[6, 6], [2, 4]], [[0, 7], [6, 0]], [[1, 2], [5, 5]]]) {
    const { s, ev } = run(now); assert.deepStrictEqual(JS(s.machine.now), at, JSON.stringify(now));
    for (const e of ev) { assert.strictEqual(Math.abs(e.dir[0]) + Math.abs(e.dir[1]), 1, "只走直的"); const n = Math.abs(e.to[0] - e.from[0]) + Math.abs(e.to[1] - e.from[1]); for (let k = 1; k <= n; k++) assert.notStrictEqual(s.map[e.from[1] + e.dir[1] * k][e.from[0] + e.dir[0] * k], "#", "穿牆"); }
  }
});
T("推車：地上的東西和燈擋住就停在前面，不蓋過去", () => {
  const s = mkC({}, { more: { things: [{ id: "a", x: 0, y: 4 }] } }); pull(s, "p1", C); assert.deepStrictEqual(now(s), [[1, 4]]);
  const l = mkC({}, { more: { lamps: [[0, 4]] } }); pull(l, "p1", C); assert.deepStrictEqual(now(l), [[1, 4]]);
});
T("推車：不停在會把路封住的地方", () => {
  const m = flat(); [[0, 3], [0, 5], [1, 5]].forEach(([x, y]) => put(m, x, y, "#")); // (0,4) 只能從 (1,4) 進去
  const s = mkC({ p1: [1, 3] }, { at: [[1, 2]], more: { map: m } }); s.map = m; G.bdGet(s, "p1").x = 1; G.bdGet(s, "p1").y = 1; pull(s, "p1", [1, 2]); assert.deepStrictEqual(now(s), [[1, 3]], "停在 (1,4) 會把 (0,4) 封住，停前一格");
});
T("推車：牠安靜了，車回原位；原位有人就停最近的空格", () => {
  for (const block of [false, true]) { const s = mkC(); pull(s, "p1", C); const you = G.bdGet(s, "you"); [you.x, you.y] = block ? C : [6, 6]; const q = G.bdGet(s, "p1"); [q.x, q.y] = [5, 1]; const z = G.bdGet(s, "f"); [z.x, z.y] = [5, 0]; z.hp = 1; q.moved = q.acted = q.bumped = false; const r = act(s, "p1", { k: "push", to: "f" }); assert.ok(r.ok, r.why); const p = s.machine.now[0]; if (block) assert.strictEqual(Math.abs(p[0] - C[0]) + Math.abs(p[1] - C[1]), 1, String(p)); else assert.deepStrictEqual(JS(p), C); }
});
T("推車：撞開那顆鈕寫會撞到幾隻、自己人幾隻，停哪格", () => {
  const s = mkC({ f: [0, 4] }); const o = slot(s); assert.ok(o.cart && o.ok); assert.deepStrictEqual(JS(o.stop), [1, 4]); assert.strictEqual(o.hits, 1); assert.strictEqual(o.dmg, N.cart); assert.deepStrictEqual(now(s), [C], "試算不能動到真的");
});

// ---------- 轉台 ----------
const deck = () => ({ kind: "deck", at: [2, 3], levers: [[1, 5], [5, 1]] }), DL = [5, 1];
const mkD = (at = {}) => mk({ map: put(map(), 2, 3, "%"), machine: deck() }, Object.assign({ p1: [5, 2] }, at));
T("轉台：順時針轉壹格，人和牠壹起換，最多兩次", () => {
  const s = mkD({ f: [3, 3] }), f = G.bdGet(s, "f"); s.lamps = [[2, 4]]; const ev = pull(s, "p1", DL);
  assert.deepStrictEqual([f.x, f.y], [3, 4]); assert.deepStrictEqual(JS(s.lamps), [[2, 3]], "提燈跟著換格"); assert.strictEqual(s.machine.used, 1);
  const turn = ev.find(e => e.k === "turn"); assert.ok(!turn.last && turn.who.some(w => w.id === "f") && turn.who.some(w => w.lamp === 0));
});
T("轉台：轉進白布的牠那壹招沒了；招記的是方向，不跟著轉", () => {
  const s = mkD({ f: [2, 4] }), f = G.bdGet(s, "f"); f.intent = { k: "line", cells: [[1, 0]], n: 1, san: 0 }; const ev = pull(s, "p1", DL);
  assert.deepStrictEqual([f.x, f.y], [2, 3]); assert.strictEqual(f.intent, null); assert.ok(ev.some(e => e.t === "drape"));
  const t = mkD({ f: [2, 3] }), g = G.bdGet(t, "f"); g.intent = { k: "line", cells: [[1, 0]], n: 1, san: 0 }; pull(t, "p1", DL); assert.deepStrictEqual(JS(g.intent.cells), [[1, 0]]);
});
T("轉台的預告：只算不改；轉完會多挨打的自己人列出來", () => {
  const s = mkD({ f: [2, 3], you: [3, 4] }), f = G.bdGet(s, "f"); f.intent = { k: "line", cells: [[1, 0]], n: 1, san: 0 }; const was = JSON.stringify(s), L = G.bdTurnLook(s);
  assert.strictEqual(JSON.stringify(s), was); assert.ok(L.moves.some(m => m.id === "f" && m.to.join() === "3,3")); assert.deepStrictEqual(JS(L.red).map(d => [d.x, d.y].join()), ["4,3"]);
  L.hit.forEach(id => { const m = L.moves.find(o => o.id === id), u = G.bdGet(s, id), [x, y] = m ? m.to : [u.x, u.y]; assert.ok(L.red.some(d => d.x === x && d.y === y && d.by !== id)); }); L.hurt.forEach(id => assert.ok(L.hit.includes(id))); L.safe.forEach(id => assert.ok(!L.hit.includes(id)));
  const o = mkD({ f: [2, 3], you: [4, 3] }); G.bdGet(o, "f").intent = { k: "line", cells: [[1, 0]], n: 1, san: 0 }; assert.deepStrictEqual(JS(G.bdTurnLook(o).hit), ["you"]); // 站在台子旁邊、轉完會被打到的也要有
});

T("轉台：被轉到的牠轉暈了，這回合推牠多 1；少壹隻挨打也算好處", () => {
  const s = mkD({ f: [3, 3] }), f = G.bdGet(s, "f"); f.intent = null; pull(s, "p1", DL); assert.ok(f.dizzy && G.bdLasting(f).includes("dizzy"));
  const q = mkD({ f: [3, 3] }); G.bdGet(q, "f").intent = null; assert.ok(G.bdTurnLook(q).dizzy);
});

console.log(`大機關：${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
