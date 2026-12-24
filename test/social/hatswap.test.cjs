// 替收藏裡的佩佩換帽子、圖鑑記做過哪幾格（shared/social/hatswap.js、logic_base.js 的 madeKeys，決定 0231）：node test/social/hatswap.test.cjs（npm test 也會跑）
// 帽子總數不會憑空變多、換帽子圖鑑不變：hatcraft.test.cjs 最後面隨便走 1,500 步也有測。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const J = x => JSON.parse(JSON.stringify(x));
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const world = open => { const G = load(); G.NUM.hats.open = open; G.setNowClock(() => Date.parse("2026-12-24T04:00:00Z")); return G; };
const ON = world(true), OFF = world(false), DAY = "2026-12-24", CAP = ON.capItems()[0].opt;
const K = (o = {}) => ON.pepeKey(Object.assign({ 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: "沒有", 姿勢: "站著" }, o));
const BARE = K(), CROWN = K({ 帽子: "皇冠" }), WIZ = K({ 帽子: "巫師帽" });
const fresh = (G = ON) => { const P = G.newProfile("challenge"); P.insp = 999; P.sanity = 90; G.ensureDay(P, DAY); return P; };
const P0x = P => !!P.pepes[BARE].x;
const put = (P, key, o = {}) => { P.pepes[key] = Object.assign({ n: 1, perfect: false, s: ++P.serial, d: "2026-12-01" }, o); return P; };
const no = (r, word) => { assert.strictEqual(r.ok, false); assert.ok(r.reason.includes(word), r.reason); };
// 什麼都沒動：失敗的時候整份存檔要跟原本壹樣
const same = (P, fn) => { ON.hatsInHand(P, "皇冠"); const a = J(P); const r = fn(); assert.deepStrictEqual(J(P), a, "失敗卻動到存檔"); return r; };

T("還沒打開不能換；收藏裡沒有的、失敗作不能換", () => {
  const P = put(fresh(OFF), CROWN); no(OFF.swapHat(P, CROWN, "沒有"), "還不能"); assert.strictEqual(OFF.swapList(P, CROWN).ok, false);
  const Q = fresh(); Q.failed[K({ 稀有度: "失敗作" })] = 1; no(ON.swapHat(Q, K({ 稀有度: "失敗作" }), "沒有"), "沒有這隻"); no(ON.swapHat(Q, BARE, "沒有"), "沒有這隻");
});
T("只有壹隻：名字、稱號、完美、記號、日期都跟著走；帽子回手上，剩幾 % 不變、不收東西", () => {
  const P = put(fresh(), CROWN, { nm: "小綠", nmSeq: 3, title: "義氣佩佩", perfect: true, tk: { no: 7, day: "2026-11-18", n: 1, stamp: true } }), e = J(P.pepes[CROWN]); ON.hatsOnHead(P, CROWN); P.hats.list.push({ id: ++P.hats.seq, hat: "皇冠", d: 35, on: CROWN }); const a = ON.hatAdd(P, "巫師帽", 80);
  const r = ON.swapHat(P, CROWN, "巫師帽"); assert.deepStrictEqual(J(r), { ok: true, from: CROWN, key: WIZ, whole: true, joined: false, name: "小綠" }); assert.ok(!P.pepes[CROWN]); assert.deepStrictEqual(J(P.pepes[WIZ]), Object.assign(e, { x: 1 }));
  assert.deepStrictEqual(J(ON.hatsInHand(P, "皇冠").map(x => x.d)), [35]); assert.strictEqual(ON.hatOf(P, WIZ).d, 80); assert.strictEqual(ON.hatOf(P, WIZ).id, a.id); assert.strictEqual(ON.hatCount(P, "巫師帽").hand, 0);
  assert.ok(ON.swapHat(P, WIZ, "沒有").ok); assert.strictEqual(ON.hatOf(P, BARE), null); assert.ok(ON.swapHat(P, BARE, "棒球帽").ok); assert.strictEqual(P.insp, 999); assert.strictEqual(ON.hatCount(P, "皇冠").hand + ON.hatCount(P, "巫師帽").hand, 2);
  no(same(P, () => ON.swapHat(P, K({ 帽子: "棒球帽" }), "棒球帽")), "已經戴著"); no(same(P, () => ON.swapHat(P, K({ 帽子: "棒球帽" }), "毛帽")), "手上沒有");
});
T("以前做的佩佩：拿得下來，從 NUM.hats.old 算；同壹種帽子也能換壹頂", () => {
  const P = put(fresh(), CROWN, { n: 2 }); assert.ok(ON.swapHat(P, CROWN, "沒有").ok); assert.deepStrictEqual(J(ON.hatsInHand(P, "皇冠").map(x => x.d)), [ON.NUM.hats.old]); assert.strictEqual(ON.hatsOnHead(P, CROWN).length, 1);
  const x = ON.hatsInHand(P, "皇冠")[0]; P.hats.list.find(y => y.id === x.id).d = 10; const r = ON.swapHat(P, CROWN, "皇冠"); assert.deepStrictEqual(J([r.ok, r.key, r.whole]), [true, CROWN, false]); assert.strictEqual(ON.hatOf(P, CROWN).d, 10); assert.strictEqual(ON.hatsInHand(P, "皇冠")[0].d, ON.NUM.hats.old); assert.strictEqual(P.pepes[CROWN].n, 1); assert.ok(!P.pepes[CROWN].x && !P.made[CROWN]);
});
T("有好幾隻：換的是沒有名字的那隻；拿下來的是最完整的，也可以指定", () => {
  const P = put(fresh(), CROWN, { n: 3, nm: "小綠", nmSeq: 1, perfect: true, title: "甲" }); ON.hatsInHand(P, "皇冠"); [20, 90, 60].forEach(d => P.hats.list.push({ id: ++P.hats.seq, hat: "皇冠", d, on: CROWN }));
  assert.strictEqual(ON.swapList(P, CROWN).stack, true); const r = ON.swapHat(P, CROWN, "沒有"); assert.strictEqual(r.whole, false); assert.deepStrictEqual(J(P.pepes[CROWN]), { n: 2, perfect: true, s: 1, d: "2026-12-01", nm: "小綠", nmSeq: 1, title: "甲" });
  assert.deepStrictEqual(J(P.pepes[BARE]), { n: 1, perfect: false, s: 2, d: DAY, x: 1 }); assert.strictEqual(ON.hatsInHand(P, "皇冠")[0].d, 90);
  const low = ON.hatsOnHead(P, CROWN)[1]; assert.ok(ON.swapHat(P, CROWN, "沒有", { off: low.id }).ok); assert.deepStrictEqual(J(ON.hatsInHand(P, "皇冠").map(x => x.d)), [20, 90]); assert.strictEqual(P.pepes[BARE].n, 2); assert.strictEqual(P.pepes[BARE].nm, undefined);
  no(same(P, () => ON.swapHat(P, CROWN, "沒有", { off: 999 })), "沒有這頂");
});
T("疊進已經有的壹隻：只有壹邊有名字就留；兩邊都有要先挑，沒挑不換；記號留比較早的", () => {
  let P = put(put(fresh(), CROWN, { nm: "小綠", nmSeq: 5, perfect: true, tk: { no: 7, day: "2026-11-20", n: 1, stamp: true } }), BARE, { title: "乙", tk: { no: 9, day: "2026-11-18", n: 1, stamp: false } });
  const r = ON.swapHat(P, CROWN, "沒有"); assert.ok(r.ok && r.joined && r.whole); const t = P.pepes[BARE]; assert.deepStrictEqual(J([t.n, t.nm, t.nmSeq, t.title, t.perfect, t.tk.no, t.tk.stamp, t.s]), [2, "小綠", 5, "乙", true, 9, true, 2]);
  const two = () => put(put(fresh(), CROWN, { nm: "小綠", nmSeq: 5, title: "甲" }), BARE, { nm: "阿呆", nmSeq: 2 });
  P = two(); const ask = same(P, () => ON.swapHat(P, CROWN, "沒有")); no(ask, "名字"); assert.deepStrictEqual(J(ask.names), ["小綠", "阿呆"]); assert.deepStrictEqual(J(ON.swapList(P, CROWN).hats.find(x => x.hat === "沒有").names), ["小綠", "阿呆"]); no(same(P, () => ON.swapHat(P, CROWN, "沒有", { keep: "別的" })), "名字");
  assert.strictEqual(ON.swapHat(P, CROWN, "沒有", { keep: "阿呆" }).name, "阿呆"); assert.deepStrictEqual(J([P.pepes[BARE].nm, P.pepes[BARE].nmSeq, P.pepes[BARE].title]), ["阿呆", 2, "甲"], "稱號只有壹邊有：不會不見");
  P = two(); assert.ok(ON.swapHat(P, CROWN, "沒有", { keep: "小綠" }).ok); assert.deepStrictEqual(J([P.pepes[BARE].nm, P.pepes[BARE].nmSeq, P.pepes[BARE].title, P.pepes[BARE].n]), ["小綠", 5, "甲", 2]);
  P = put(put(fresh(), CROWN, { nm: "小綠", title: "甲" }), BARE, { nm: "小綠", title: "乙" }); assert.deepStrictEqual(J(ON.swapHat(P, CROWN, "沒有").names), ["甲", "乙"], "只有稱號不壹樣：挑稱號"); assert.ok(ON.swapHat(P, CROWN, "沒有", { keep: "乙" }).ok); assert.deepStrictEqual([P.pepes[BARE].nm, P.pepes[BARE].title], ["小綠", "乙"]);
  P = put(put(fresh(), CROWN, { nm: "小綠", nmSeq: 1, title: "甲" }), BARE, { nm: "阿呆", nmSeq: 2, title: "乙" }); assert.ok(ON.swapHat(P, CROWN, "沒有", { keep: "小綠（甲）" }).ok); assert.deepStrictEqual([P.pepes[BARE].nm, P.pepes[BARE].nmSeq, P.pepes[BARE].title], ["小綠", 1, "甲"]);
  P = put(put(fresh(), CROWN, { nm: "小綠", n: 2 }), BARE, { nm: "阿呆" }); assert.ok(ON.swapHat(P, CROWN, "沒有").ok, "有好幾隻：換的是沒名字的那隻，不用挑"); assert.deepStrictEqual([P.pepes[CROWN].nm, P.pepes[BARE].nm], ["小綠", "阿呆"]);
});
T("受傷的、正在地下的不能換；換成的樣子那壹筆受傷、在地下也不能", () => {
  const P = put(put(fresh(), CROWN), BARE); P.injured = { [CROWN]: "2026-12-26" }; no(same(P, () => ON.swapHat(P, CROWN, "沒有")), "受傷"); P.injured = { [BARE]: "2026-12-26" }; no(same(P, () => ON.swapHat(P, CROWN, "沒有")), "養傷"); assert.ok(ON.swapList(P, CROWN).hats.find(x => x.hat === "沒有").why); assert.strictEqual(ON.swapList(P, CROWN).hats.find(x => x.hat === "棒球帽").why, "");
  P.injured = {}; no(same(P, () => ON.swapHat(P, CROWN, "沒有", { busy: [CROWN] })), "地下"); no(same(P, () => ON.swapHat(P, CROWN, "沒有", { busy: [BARE] })), "地下"); P.cellar.run = { floor: 1, team: [CROWN] }; no(same(P, () => ON.swapHat(P, CROWN, "沒有")), "地下"); P.cellar.run = null; assert.ok(ON.swapHat(P, CROWN, "沒有").ok);
});
T("展台、每週特展、頭像、選來印的跟著改；印好的抱枕不改；還有剩的就都不動", () => {
  const at = key => ({ kind: "pepe", key }), pil = "標準|棉布|剛剛好|p:" + CROWN, set = (P, o = {}) => { P.hall = [at(CROWN), null, at(WIZ), null, null, null]; P.avatar = CROWN; P.plPrint = "p:" + CROWN; P.pillows = { [pil]: 1 }; ON.weeklyState(P); P.weekly.slots = [at(CROWN), null, null, null, null, null]; P.weekly.best = 42; Object.assign(P.weekly, o); return P; };
  let P = set(put(put(fresh(), CROWN), WIZ), { theme: "noLegend" }); assert.ok(ON.swapHat(P, CROWN, "沒有").ok); assert.deepStrictEqual(J([P.hall[0].key, P.hall[2].key, P.avatar, P.plPrint, P.weekly.slots[0].key, P.weekly.best]), [BARE, WIZ, BARE, "p:" + BARE, BARE, 42]); assert.deepStrictEqual(J(P.pillows), { [pil]: 1 });
  P = set(put(put(fresh(), CROWN), WIZ), { theme: "noLegend" }); ON.hatAdd(P, "巫師帽"); assert.ok(ON.swapHat(P, CROWN, "巫師帽").joined); assert.deepStrictEqual(J([P.hall[0], P.hall[2].key]), [null, WIZ], "同壹種不能擺兩次：舊的那格清空");
  P = set(put(put(fresh(), CROWN, { n: 2 }), WIZ), { theme: "noLegend" }); assert.ok(ON.swapHat(P, CROWN, "沒有").ok); assert.deepStrictEqual(J([P.hall[0].key, P.avatar, P.plPrint, P.weekly.slots[0].key]), [CROWN, CROWN, "p:" + CROWN, CROWN]);
  P = put(fresh(), BARE); ON.hatAdd(P, "皇冠"); ON.weeklyState(P); Object.assign(P.weekly, { theme: "noHat", slots: [at(BARE), null, null, null, null, null], best: 30 }); assert.ok(ON.swapHat(P, BARE, "皇冠").ok); assert.deepStrictEqual(J([P.weekly.slots[0], P.weekly.best]), [null, 30], "這週不能戴帽子：換上去就下架");
});
T("圖鑑：做過的那格換掉以後照樣亮；換來的不算新的壹格，徽章、整排、種類數也不算；真的做出來才算", () => {
  const P = put(fresh(), CROWN), made = p => ON.finishMake(P, Object.assign(ON.fromKey(BARE), p), { natural: 50 }); assert.strictEqual(ON.codexCount(P), 1);
  assert.ok(ON.swapHat(P, CROWN, "沒有").ok); assert.deepStrictEqual(J([ON.codexCount(P), ON.madeKeys(P), P.made]), [1, [CROWN], { [CROWN]: 1 }]); assert.ok(ON.madeHas(P, CROWN) && !ON.madeHas(P, BARE)); assert.strictEqual(ON.passView(P, { today: DAY }).pepe.kinds, 1);
  const Q = ON.fixProfile(J(P), "challenge"); assert.deepStrictEqual(J([ON.codexCount(Q), ON.madeKeys(Q)]), [1, [CROWN]], "重讀不變");
  ON.baseOpts("帽子").filter(h => ON.isUsedHat(h)).forEach(h => ON.hatAdd(P, h)); let k = BARE; const kinds = ON.baseOpts("帽子").filter(h => h !== "沒有"); kinds.forEach(h => { k = ON.swapHat(P, k, h).key; }); assert.strictEqual(ON.badgeEarned(P, "hats"), false, "每種帽子戴壹次拿不到徽章"); assert.strictEqual(ON.codexCount(P), 1);
  assert.ok(ON.swapHat(P, k, "皇冠").ok); assert.ok(!P.pepes[CROWN].x && !P.made[CROWN], "換回做過的樣子：就是原本那格"); assert.strictEqual(ON.codexCount(P), 1);
  assert.ok(ON.swapHat(P, CROWN, "沒有").ok); const r = made({}); assert.strictEqual(r.key, BARE); assert.strictEqual(r.isNew, true, "第壹次真的做出來"); assert.ok(!P.pepes[BARE].x); assert.strictEqual(P.pepes[BARE].n, 2); assert.strictEqual(ON.codexCount(P), 2); assert.strictEqual(made({}).isNew, false);
  const c = made({ 帽子: "皇冠" }); assert.strictEqual(c.key, CROWN); assert.strictEqual(c.isNew, false, "以前做過"); assert.ok(!P.made[CROWN]); assert.strictEqual(ON.codexCount(P), 2);
});
T("送出換來的樣子：收到的人也不算做過，送回來也不算；做過的照舊", () => {
  const A = put(fresh(), CROWN), B = fresh(); assert.ok(ON.swapHat(A, CROWN, "沒有").ok); const g = ON.takeGift(A, { kind: "pepe", key: BARE }).gift; assert.strictEqual(g.x, true); assert.ok(ON.putGift(B, J(g), DAY).ok); assert.strictEqual(ON.codexCount(B), 0); assert.strictEqual(ON.badgeEarned(B, "first"), false);
  const back = ON.takeGift(B, { kind: "pepe", key: BARE }).gift; ON.putGift(A, J(back), DAY); assert.strictEqual(ON.codexCount(A), 1); put(A, WIZ); const w = ON.takeGift(A, { kind: "pepe", key: WIZ }).gift; assert.ok(!("x" in w)); ON.putGift(B, J(w), DAY); assert.strictEqual(ON.codexCount(B), 1); assert.strictEqual(ON.codexCount(A), 2, "最後壹隻送走，那格繼續亮（翊文 12-24）");
  put(B, BARE, { x: 1 }); ON.putGift(B, { kind: "pepe", key: BARE }, DAY); assert.ok(!P0x(B)); assert.strictEqual(ON.codexCount(B), 2); ON.putGift(B, { kind: "pepe", key: BARE, x: true }, DAY); assert.ok(!P0x(B), "做過的不會被換來的蓋掉");
});
T("畫面的清單：手上每壹頂壹格，最完整的先；現在戴的免費帽子不列；自由模式解開的都能換、不記帳", () => {
  const P = put(fresh(), CROWN); [30, 100].forEach(d => ON.hatAdd(P, "巫師帽", d)); ON.hatAdd(P, CAP, 60); P.hats.list.find(x => x.hat === CAP).last = 1; const L = ON.swapList(P, CROWN); assert.deepStrictEqual(J([L.ok, L.now, L.stack]), [true, "皇冠", false]);
  assert.deepStrictEqual(J(L.hats.map(x => [x.hat, x.d, x.last, x.free])), [["沒有", 100, false, true], ["棒球帽", 100, false, true], ["巫師帽", 100, false, false], [CAP, 60, true, false], ["巫師帽", 30, false, false]]); assert.ok(L.hats.every(x => x.to && !x.why && !x.names)); assert.strictEqual(L.hats[2].to, WIZ);
  assert.ok(ON.swapHat(P, CROWN, "巫師帽", { id: L.hats[4].id }).ok); assert.strictEqual(ON.hatOf(P, WIZ).d, 30, "挑哪壹頂就戴哪壹頂"); assert.ok(!ON.swapList(P, BARE).ok);
  const F = ON.newProfile("free"); put(F, BARE); const f = ON.swapList(F, BARE); assert.ok(f.hats.length > 20 && f.hats.every(x => x.free)); assert.ok(ON.swapHat(F, BARE, "皇冠").ok); assert.deepStrictEqual(J([F.hats.list, F.limited.stock]), [[], {}]);
});
T("沒換過帽子的存檔：做過的就是收藏裡的，數字跟以前壹樣", () => {
  const P = fresh(OFF); for (let i = 0; i < 40; i++) OFF.finishMake(P, OFF.codexPick(i * 31), { natural: 50 }); assert.deepStrictEqual(J(OFF.madeKeys(P)), Object.keys(P.pepes)); assert.deepStrictEqual(J(P.made), {}); assert.ok(Object.values(P.pepes).every(e => !("x" in e)));
  const old = J(P); delete old.made; const Q = OFF.fixProfile(old, "challenge"); assert.strictEqual(OFF.codexCount(Q), OFF.codexCount(P)); assert.deepStrictEqual(J(OFF.fixProfile(Object.assign(J(P), { made: [1] }), "challenge").made), {}, "壞掉的格式當成空的");
});

// ---------- 「做幾隻」的任務只算真的做出來的（規劃第五節；12-24 審查找到：任務數的是收藏裡的長相） ----------
const BALL = K({ 帽子: "棒球帽" }), week = daily => ({ label: "2026-W52", past: false, fallback: false, end: "2026-12-27", dayNo: 4, days: [{ n: 4, date: DAY, daily }], weekly: [], rooms: [], books: [] });
const task = (id, need, n = 1) => ({ id, kind: "make", need, n, daily: true, date: DAY, day: 4, reward: { insp: 2, items: [] } });
const at = (P, W, i = 0) => { const t = W.days[0].daily[i]; ON.syncStory(P, W, DAY); return [ON.taskCount(P, W, t), !!ON.storyState(P).tasks[t.id].done]; };
const make = (P, k) => { if (P.pepes[k]) P.pepes[k].n++; else put(P, k); };
T("任務「做戴棒球帽的」：換帽子換來的不算；真的做壹隻才算", () => {
  const P = put(fresh(), BARE, { n: 2 }), W = week([task("a", { 帽子: "棒球帽" })]); assert.deepStrictEqual(at(P, W), [0, false]);
  assert.ok(ON.swapHat(P, BARE, "棒球帽").ok); assert.deepStrictEqual(at(P, W), [0, false], "換來的算進去了"); assert.ok(!P.hats.sw, "對過就清掉");
  make(P, BALL); assert.deepStrictEqual(at(P, W), [1, true]);
});
T("任務做到壹半，把做好的那隻換掉帽子，進度不倒退；換回來也不多算", () => {
  const P = put(fresh(), CROWN), W = week([task("a", { 帽子: "棒球帽" }, 2), task("b", { 顏色: "綠" }, 5), task("c", null, 5)]); at(P, W);
  make(P, BALL); assert.deepStrictEqual(at(P, W), [1, false]);
  assert.ok(ON.swapHat(P, BALL, "沒有").ok); assert.deepStrictEqual(at(P, W), [1, false], "倒退了"); assert.ok(ON.swapHat(P, BARE, "棒球帽").ok); assert.deepStrictEqual(at(P, W), [1, false]);
  assert.deepStrictEqual([at(P, W, 1), at(P, W, 2)], [[1, false], [1, false]], "跟帽子沒關係的任務不變"); make(P, BALL); assert.deepStrictEqual(at(P, W), [2, true]);
});
T("換完還沒對任務就關掉：存檔記著，讀回來照樣不算；新出現的任務從現在算；壞掉的記錄丟掉", () => {
  const P = put(fresh(), BARE), W = week([task("a", { 帽子: "棒球帽" })]); at(P, W); assert.ok(ON.swapHat(P, BARE, "棒球帽").ok);
  const Q = ON.fixProfile(J(P), "challenge"); assert.deepStrictEqual(J(Q.hats.sw), [[BARE, BALL]]); const W2 = week([task("a", { 帽子: "棒球帽" }), task("n", { 帽子: "棒球帽" })]);
  assert.deepStrictEqual(at(Q, W2), [0, false]); assert.deepStrictEqual(at(Q, W2, 1), [0, false]); make(Q, BALL); assert.deepStrictEqual(at(Q, W2), [1, true]);
  const bad = J(P); bad.hats.sw = [1, null, ["a"], [BARE, 3], ["", BALL]]; assert.ok(!("sw" in ON.fixProfile(bad, "challenge").hats));
});
console.log(`${pass} passed, ${fail} failed（換帽子、圖鑑記做過哪幾格）`);
process.exit(fail ? 1 : 0);
