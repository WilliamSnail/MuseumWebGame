// 佩佩賽跑全館那一場（決定 0265，shared/casino/race_room.js、race_npc.js）：node test/casino/race_room.test.cjs（npm test 也會跑）
// 換場、凍結、押的時間過了才有結果、結算只一次、帳守恆、重送只算一次、扣抱枕、旅客來押和走掉、限額先留起來。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
const G = load({ __realMoney: true }), NUM = G.NUM, C = NUM.casino.race;
let pass = 0, fail = 0;
const tests = [];
const T = (name, fn) => tests.push([name, fn]);
const plain = x => JSON.parse(JSON.stringify(x));
const DAY = "2026-12-28", BASE = Date.parse(DAY + "T12:03:00+08:00"), RACE0 = Math.floor(BASE / 1000);
// 場次照場上狀態走（決定 0306）：world() 先在 BASE 開第 0 場；之後每一場接在上一場後面，號碼＝開場的秒數，長度看上一場公開的「下一場」
const lenOf = L => G.casRaceLen(G.casRaceSecs(L)), secsOf = n => G.casRaceSecs(G.casRaceTrack(n ? raceOf(n - 1) + 1 : RACE0).L);
const starts = new Map([[0, BASE]]), startOf = n => { if (!starts.has(n)) starts.set(n, startOf(n - 1) + G.casRaceLen(secsOf(n - 1))); return starts.get(n); }, raceOf = n => Math.floor(startOf(n) / 1000);
// sec 照「看馬 20 秒」的格子寫：0～20 看馬、20～40 押、40～75 跑；看馬真正多出來的秒數 at() 加在押和以後。75 以上＝結算步開始後 sec−75 秒（90＝下一場開始）
const MORE = C.stepSec.cheer - 20, at = (n, sec) => startOf(n) + (sec < 20 ? sec : sec < 75 ? sec + MORE : 40 + MORE + secsOf(n).run + sec - 75) * 1000;
const lcg = seed => () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const NPCS = ["v-jie", "v-wei", "v-bin", "v-weima"].map(id => require("../../content/npc/" + id + ".json"));
function world(o = {}) {
  const house = G.casHouseFix(null, DAY).house; house.bankroll = 1e9;
  const wallets = {};
  for (const uid of ["a", "b", "c"]) { wallets[uid] = G.casWalletFix(null, DAY); wallets[uid].chips = 100000; }
  const ctx = { wallets, house, day: DAY, secret: "test", npcList: o.npcs || [], counters: null, rnd: lcg(o.seed || 7), save: o.save || null, saveDirty: false };
  const state = G.casRaceRoomNew();
  G.casRaceRoomAdvance(state, ctx, BASE); delete state.ran;
  return { state, ctx, go: (uid, d, now) => G.casRaceRoomStep(state, ctx, uid, uid, d, now) };
}
const make = world;
const money = w => Object.values(w.ctx.wallets).reduce((a, x) => a + x.chips, 0) + w.ctx.house.bankroll + w.ctx.house.world + G.casRaceInplay(w.state);

T("一場走完：加油、押、結算，錢守恆；下一場是公開過的那一場", () => {
  const w = make(), before = money(w);
  assert.ok(w.go("a", { act: "cheer", race: RACE0, p: 2 }, at(0, 1)).ok);
  assert.ok(w.go("b", { act: "cheer", race: RACE0, p: 2 }, at(0, 2)).ok);
  const next = plain(w.state.next);
  let v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 3));
  assert.strictEqual(v.step, "cheer"); assert.strictEqual(v.odds, null); assert.strictEqual(v.run, null); assert.strictEqual(v.up, null); assert.strictEqual(v.cheered[2], 4);
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.state.frozen); assert.strictEqual(w.state.run, null, "押的時間還沒過，還沒有結果"); assert.strictEqual(w.state.up, 2);
  assert.strictEqual(w.go("a", { act: "cheer", race: w.state.race, p: 1 }, at(0, 22)).ok, false, "凍結以後不能改");
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 5000 }, at(0, 23)).ok);
  assert.ok(w.go("b", { act: "bet", race: w.state.race, k: "first", p: w.state.odds.first.findIndex(m => m > 0), amt: 3000 }, at(0, 24)).ok);
  assert.strictEqual(w.ctx.wallets.a.chips, 95000); assert.strictEqual(money(w), before);
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 25));
  assert.strictEqual(v.run, null); assert.ok(v.who.every(x => x.bets.length === 0 && x.net === null));
  w.go("c", { act: "tick" }, at(0, 41));
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 41));
  assert.ok(v.run && v.run.order === null && v.run.close === null, "還沒跑完，不給名次"); assert.strictEqual(v.run.beats.length, C.segBeats, "只有第一段"); assert.strictEqual(v.run.next, Math.round(at(0, 43 - C.lockSec + C.segBeats * C.beatMs / 1000))); assert.strictEqual(v.run.start, at(0, 43)); assert.strictEqual(w.ctx.wallets.a.chips, 95000, "第 3 步還不進錢包");
  assert.ok(v.pepe.every(x => x.last.length === 0));
  w.go("c", { act: "tick" }, at(0, 76));
  assert.strictEqual(money(w), before); assert.strictEqual(G.casRaceInplay(w.state), 0);
  const chips = w.ctx.wallets.a.chips;
  w.go("c", { act: "tick" }, at(0, 80)); assert.strictEqual(w.ctx.wallets.a.chips, chips, "只結一次");
  v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 80));
  assert.strictEqual(v.who.find(x => x.uid === "a").net, chips - 100000);
  assert.strictEqual(w.ctx.wallets.a.raceFan.n[2], 1); assert.ok(v.pepe.every(x => x.last.length === 1));
  w.go("c", { act: "tick" }, at(1, 1));
  assert.deepStrictEqual(plain(w.state.cond), { ...next, race: raceOf(1) }); assert.strictEqual(w.state.bets.length, 0);
});
T("押完沒人在看：下一個人碰到先結掉舊的；注先從莊家今天的額度留起來", () => {
  const w = make({ seed: 3 }), before = money(w);
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 10000 }, at(0, 22)).ok);
  assert.ok(w.ctx.house.hold.n > 0 && w.ctx.house.hold.day === DAY); assert.strictEqual(G.casRaceInplay(w.state), 10000);
  w.go("b", { act: "look" }, at(5, 1));
  assert.strictEqual(G.casRaceInplay(w.state), 0); assert.strictEqual(w.ctx.house.hold, null); assert.strictEqual(money(w), before);
});
T("每週榜單的賽馬淨賺：跟派彩減本金一樣；一場只加一次", () => {
  const w = make(); w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 5000 }, at(0, 22)).ok);
  assert.strictEqual(w.ctx.wallets.a.st.raceNet, 0, "還沒結算不記");
  w.go("a", { act: "tick" }, at(0, 41)); w.go("a", { act: "tick" }, at(0, 76)); w.go("a", { act: "tick" }, at(0, 80));
  assert.ok(w.state.settled);
  assert.strictEqual(w.ctx.wallets.a.st.raceNet, w.ctx.wallets.a.chips - 100000);
  assert.strictEqual(w.ctx.wallets.b.st.raceNet, 0, "沒押的不動");
});
T("時間和場次不對的不收；重送只算一次", () => {
  const w = make(); w.go("a", { act: "look" }, at(0, 1));
  assert.strictEqual(w.go("a", { act: "bet", race: w.state.race, k: "two", p: 0, amt: 1000 }, at(0, 2)).ok, false);
  assert.strictEqual(w.go("a", { act: "cheer", race: w.state.race - 1, p: 0 }, at(0, 3)).ok, false);
  w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.two.findIndex(m => m > 0), d = { act: "bet", race: w.state.race, k: "two", p, amt: 1000, nonce: "n1" };
  assert.ok(w.go("a", d, at(0, 22)).ok); assert.ok(w.go("a", d, at(0, 23)).ok);
  assert.strictEqual(w.state.bets.length, 1); assert.strictEqual(w.ctx.wallets.a.chips, 99000);
  assert.strictEqual(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 1000 }, at(0, 41)).ok, false, "過了時間不收，不管有沒有人叫 tick");
});
T("抱枕：扣一個放上跑道；沒有的、擺在展台上唯一的那個不能丟；丟不成不扣；重送不扣兩次", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null), P = { pillows: { [key]: 2 }, hall: [], weekly: { slots: [] } };
  const w = make({ save: P }), d = { act: "throw", race: RACE0, k: "pillow", p: 1, key, nonce: "x" };
  assert.ok(w.go("a", d, at(0, 1)).ok); assert.ok(w.go("a", d, at(0, 2)).ok);
  assert.strictEqual(P.pillows[key], 1); assert.strictEqual(w.ctx.saveDirty, true); assert.strictEqual(w.state.things.length, 1);
  assert.strictEqual(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 1, key }, at(0, 3)).ok, false); assert.strictEqual(P.pillows[key], 1);
  P.hall = [{ kind: "pillow", key }];
  assert.strictEqual(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 2, key }, at(0, 4)).ok, false);
  P.hall = [];
  assert.ok(w.go("b", { act: "throw", race: w.state.race, k: "pillow", p: 2, key }, at(0, 5)).ok); assert.ok(!(key in P.pillows), "剩 0 個就拿掉");
  assert.ok(w.go("b", { act: "throw", race: w.state.race, k: "banana", p: 2 }, at(0, 6)).ok);
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.state.things.every(t => t.at >= C.itemMin));
});
T("旅客：有人看才自己來、幫忙加油、押自己的錢、賠回去；沒人看就走；最多六位", () => {
  let came = 0, bets = 0;
  for (let n = 0; n < 40; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
    const before = money(w);
    for (const s of [1, 5, 21, 25, 41, 66]) w.go("a", { act: "tick" }, at(0, s));
    assert.strictEqual(Object.keys(w.state.votes).length, 4);
    assert.ok(w.state.things.filter(t => t.npc && t.beat == null && t.d === 1).length <= C.npcPillows);
    const live = w.state.things.filter(t => t.npc && t.beat != null);
    assert.ok(live.length <= 1 && live.every(t => !w.state.bets.some(b => b.uid === t.by)), "跑的時候最多一位旅客丟，押了的不丟");
    came++; bets += w.state.bets.filter(b => b.npc).length;
    assert.ok(new Set(w.state.bets.map(b => b.uid)).size === w.state.bets.length, "一位一場押一次");
    assert.strictEqual(money(w), before, "守恆");
    w.go("a", { act: "leave" }, at(0, 80)); G.casRaceRoomAdvance(w.state, w.ctx, at(3, 1));
    assert.strictEqual(Object.keys(w.state.npcs).length, 0, "沒人看就走");
    assert.ok(!Object.values((w.ctx.house.npcCas || {}).at || {}).some(x => x.pid === "race"));
  }
  assert.ok(bets >= came * 2, "大多有押：" + bets);
});
T("邀旅客：npcWho 列得出、npcInvite 答應了就站到跑道邊", () => {
  const w = make({ npcs: NPCS, seed: 2 }), now = at(0, 1);
  w.go("a", { act: "look" }, now);
  const list = w.go("a", { act: "npcWho" }, now).list;
  assert.ok(Array.isArray(list));
  for (const x of list) { const r = w.go("a", { act: "npcInvite", id: x.id }, now); assert.ok(r.ok, r.reason); assert.ok(r.invite.line.length > 0); if (r.invite.accepted) assert.ok(w.state.npcs[x.id]); }
  assert.strictEqual(w.go("a", { act: "npcInvite", id: "nobody" }, now).ok, false);
});
T("自己的那一份：最多能押、丟過什麼、抱枕清單", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null), P = { pillows: { [key]: 1 } };
  const w = make({ save: P });
  w.go("a", { act: "throw", race: RACE0, k: "banana", p: 0 }, at(0, 1));
  let m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, P, at(0, 2));
  assert.deepStrictEqual(plain(m.threw), { pillow: false, banana: true }); assert.strictEqual(m.pillows.length, 1); assert.ok(m.pillows[0].name); assert.strictEqual(m.max.first[0], 0);
  w.go("a", { act: "tick" }, at(0, 21));
  m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 22));
  assert.ok(m.max.two.some(x => x > 0)); assert.ok(!("pillows" in m));
});

T("早上五點前押的、過後才結：賠多少算開場那天；旅客放在莊家的注不算進可賠的", () => {
  const five = Date.parse("2026-12-29T05:00:00+08:00"), w = make({ seed: 3 });
  let n = 0; while (startOf(n + 1) <= five) n++;
  n--;
  w.go("a", { act: "look" }, at(n, 1)); w.go("a", { act: "tick" }, at(n, 21));
  const p = w.state.odds.two.findIndex(m => m > 0);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 10000 }, at(n, 22)).ok);
  w.ctx.day = "2026-12-29"; w.go("a", { act: "look" }, at(n + 3, 1));
  assert.strictEqual(w.state.lost.day, DAY);
  w.ctx.house.bankroll = 1500000; const open = G.casRaceRoomCap(w.state, w.ctx.house, "2026-12-29").hall;
  w.state.settled = false; w.state.bets = [{ uid: "npc:v-jie", npc: true, k: "two", p: 0, amt: 30000, m: 2 }];
  assert.ok(G.casRaceRoomCap(w.state, w.ctx.house, "2026-12-29").hall < open);
});

T("旅客說話：不超過全部、開跑前、跑的時候的上限；不重複、14 字內；跑的時候的話照拍子排；接得到話；通用台詞也放得下", () => {
  const S = C.say, kinds = {}; let replies = 0, last = 0;
  for (let n = 0; n < 200; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(n, 0));
    for (const s of [1, 21, 25]) w.go("a", { act: "tick" }, at(n, s));
    assert.strictEqual(G.casRaceRoomView(w.state, w.ctx.house, DAY, at(n, 25)).say.filter(y => y.at !== null).length, 0, "押的時間還沒過，沒有跑的時候的話");
    for (const s of [41, 76]) w.go("a", { act: "tick" }, at(n, s));
    const say = w.state.say;
    last = 0;
    assert.ok(say.length <= S.cap, "全部 " + say.length);
    assert.ok(say.filter(y => y.part === "run").length <= S.run && say.filter(y => y.part === "pre").length <= S.pre);
    assert.strictEqual(new Set(say.map(y => y.text)).size, say.length, "同一句一場一次");
    for (const y of say) { assert.ok([...y.text].length <= 14, y.text); assert.ok(y.n > last, "n 只會變大"); last = y.n; kinds[y.part] = (kinds[y.part] || 0) + 1; }
    const run = say.filter(y => y.part === "run"); assert.deepStrictEqual(plain(run.map(y => y.at)), plain(run.map(y => y.at).sort((a, b) => a - b)));
    const calm = run.filter(y => !["close", ...G.RACE_SAY_LIVE].includes(y.kind)); // 畫面 3 秒一句：兩句至少隔 4 拍，才不會講到過去的事
    assert.ok(calm.every((y, i) => !i || y.at - calm[i - 1].at >= 4), "跑的時候兩句太近 " + calm.map(y => y.at));
    if (NPCS.some(x => (x.casino.reply || []).some(r => say.some((y, i) => y.text === r.hear && say[i + 1] && r.say.includes(say[i + 1].text))))) replies++;
  }
  assert.ok(kinds.pre > 100 && kinds.run > 200 && kinds.post > 100, JSON.stringify(kinds));
  assert.ok(replies > 0, "一次都沒接到話");
  for (const [style, group] of Object.entries(G.RACE_LINES)) for (const k of G.RACE_SAY_KINDS) { assert.ok(group[k] && group[k].length >= 2, style + " " + k); group[k].forEach(x => assert.ok([...x].length <= 14, x)); assert.ok(S.p[k] > 0, k); }
});
T("杰哥「我家有好康的」：馬上講出是什麼普通東西；不帶房間、過夜、教你那些；阿偉不回「不要啦」；一場最多壹次", () => {
  const jie = NPCS[0].casino, brag = [...Object.values(jie.race).flat(), ...Object.values(jie.lines).flat()].filter(x => x.includes("我家有好康"));
  assert.ok(brag.length >= 4, "句子太少 " + brag.length);
  for (const x of brag) {
    assert.ok(/^我家有好康的！.*(麵包|電風扇|錄影帶|電視)/.test(x), "好康的是什麼要馬上講：" + x);
    for (const n of NPCS) for (const r of n.casino.reply || []) if (r.who === "v-jie" && x.includes(r.hear)) for (const s of r.say) assert.ok(!/房|過夜|睡|酒|教你|轉大人|只有你|秘密|網咖|不要啦/.test(x + s), x + " → " + s);
  }
  for (let n = 0; n < 200; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(n, 0));
    for (const s of [1, 21, 25, 41, 76]) w.go("a", { act: "tick" }, at(n, s));
    assert.ok(w.state.say.filter(y => y.text.includes("好康")).length <= 1, "一場兩次好康");
  }
});
T("旅客的話照場況挑；不帶條件的句子不講場況", () => {
  const all = [...Object.values(G.RACE_LINES), ...NPCS.map(n => (n.casino && n.casino.race) || {})];
  for (const group of all) for (const [k, list] of Object.entries(group)) {
    const tag = k.split("@")[1]; if (tag !== undefined) { assert.ok(G.RACE_SAY_TAG.test(tag), k); continue; }
    for (const x of list) assert.ok(!/打蠟|地板亮|想睡\S*[那喔了。]|睜不開|跑道好長|彬彬/.test(x), k + " 要加條件：" + x);
  }
  const state = { cond: { L: C.see.longL, wax: true, form: [2, 0, 1, 1, 1] }, npcs: { "v-wei": {}, "v-bin": {} }, bets: [], votes: { "npc:v-wei": { p: 0 } } };
  assert.deepStrictEqual(plain(G.casRaceSayTags(state, "v-wei")), ["wax", "long", "sleepy", "mine-sleepy", "with:v-bin"]);
  state.cond = { L: C.see.shortL, wax: false, form: [1, 1, 1, 1, 1] }; state.npcs = { "v-wei": {} };
  assert.deepStrictEqual(plain(G.casRaceSayTags(state, "v-wei")), ["dry", "short"]);
});
T("換版那一場（一輪 80 秒、沒有賽道、舊賠率收的注）：整場退回不抽，看得到上一場，今天賠多少不歸零", () => {
  const w = make({ seed: 3 }), before = money(w), num = Math.floor(at(0, 0) / 80000);
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  const OLD = [6.7, 3.6, 3.6, 5.8, 5.6]; // 換版前的算法：36 格、打蠟、狀態普通，壓第一的賠率
  // 照換版前的樣子：沒有 rules、tt、start、sec，cond 只有 L、wax、form，號碼是 時間÷80 秒
  for (const k of ["rules", "tt", "start", "sec"]) delete w.state[k];
  Object.assign(w.state, { race: num, cond: { L: 36, wax: true, form: [1, 1, 1, 1, 1] }, next: { L: 28, wax: false, form: [1, 1, 1, 1, 1] }, frozen: true, settled: false, run: null, lost: { day: DAY, n: 777 } });
  w.ctx.wallets.a.chips -= 10000; w.state.bets = [{ uid: "a", name: "甲", npc: false, k: "first", p: 0, amt: 10000, m: OLD[0] }]; w.ctx.house.hold = { day: DAY, n: 57000 };
  w.ctx.wallets.a.raceLast = { race: num - 1, net: 500 };
  w.go("b", { act: "look" }, at(1, 1));
  assert.strictEqual(money(w), before, "退回，一分不多"); assert.ok(Object.values(w.ctx.wallets).every(x => !x.st.raceNet), "退回的注不算輸贏"); assert.strictEqual(w.ctx.house.hold, null); assert.deepStrictEqual(w.state.lost, { day: DAY, n: 777 });
  assert.strictEqual(w.state.rules, G.CAS_RACE_RULES); assert.ok(w.state.cond.track !== undefined && w.state.next.track !== undefined, "新的場有賽道");
  assert.strictEqual((G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(1, 1)).lastNet || {}).back, true, "看得到退注那句");
});
T("改秒數以後（時間表重排、號碼對不起來）：照常結掉、換場，不卡住", () => {
  const was = C.runBase;
  try {
    for (const add of [7, -7]) {
      C.runBase = was;
      const w = make({ seed: 4 }), before = money(w), noon = { start: BASE };
      w.go("a", { act: "look" }, noon.start + 1000); w.go("a", { act: "tick" }, noon.start + (C.stepSec.cheer + 1) * 1000);
      const p = w.state.odds.two.findIndex(m => m > 0);
      assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 10000 }, noon.start + (C.stepSec.cheer + 2) * 1000).ok);
      const old = w.state.race;
      C.runBase = was + add;
      const now = noon.start + (C.stepSec.cheer + 4) * 1000, r = w.go("b", { act: "look" }, now);
      assert.ok(r.ok !== false); assert.strictEqual(w.state.race, Math.max(old + 1, Math.floor(now / 1000)), "號碼只會變大"); assert.strictEqual(w.state.start, now, "從現在開");
      assert.strictEqual(w.state.tt, G.casRaceTableVer()); assert.strictEqual(G.casRaceInplay(w.state), 0, "舊場結掉了");
      assert.ok(Math.abs(money(w) - before) < 1e-6, "錢守恆 " + (money(w) - before));
      assert.strictEqual(G.casRaceBehind(w.state, now), false);
    }
  } finally { C.runBase = was; }
});

T("場次只往前；押的時間過了不收", () => {
  const w = make(); w.go("a", { act: "look" }, at(1, 1)); w.go("a", { act: "tick" }, at(1, 41));
  const race = w.state.race, frozen = plain([w.state.cond, w.state.run, w.state.things, w.state.bets]), p = w.state.odds.two.findIndex(m => m > 0);
  for (const when of [at(0, 25), at(1, 1), at(1, 25), at(1, 42)]) for (const d of [{ act: "bet", race, k: "two", p, amt: 1000 }, { act: "cheer", race, p: 1 }, { act: "throw", race, k: "banana", p: 1 }].filter(d => !(d.act === "throw" && when === at(1, 42)))) assert.strictEqual(w.go("a", d, when).ok, false, d.act + " " + when);
  assert.strictEqual(w.state.race, race); assert.deepStrictEqual(plain([w.state.cond, w.state.run, w.state.things, w.state.bets]), frozen);
  w.state.run = null; w.state.settled = true; assert.strictEqual(w.go("a", { act: "bet", race, k: "two", p, amt: 1000 }, at(1, 25)).ok, false, "結算過的不收");
});
T("沒有變化就不寫：同一步裡再 tick 一次，狀態、莊家、錢包一個字都不變", () => {
  const w = make({ npcs: NPCS, seed: 4 });
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
  for (const s of [1, 21, 41, 76]) {
    w.go("a", { act: "tick" }, at(0, s));
    const before = JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]);
    w.go("a", { act: "tick" }, at(0, s + 2));
    assert.strictEqual(JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]), before, "第 " + s + " 秒");
  }
});
T("丟抱枕只認抱枕的 key；最後一位館友離開旅客就走；回來看得到上一場的輸贏", () => {
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null);
  assert.ok(G.casRacePillowKey(key)); assert.ok(G.casRacePillowKey(G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, "p:" + G.CATS.map(c => G.allOpts(c)[0]).join("|"))));
  for (const bad of ["x", "<b>|絨毛|軟綿綿|", key + "p:<img>", key + "zz", "a".repeat(500), "", null]) assert.ok(!G.casRacePillowKey(bad), String(bad).slice(0, 30));
  const w = make({ npcs: NPCS, save: { pillows: { "<b>壞東西</b>": 3 } } });
  assert.strictEqual(w.go("a", { act: "throw", race: RACE0, k: "pillow", p: 0, key: "<b>壞東西</b>" }, at(0, 1)).ok, false); assert.strictEqual(w.state.things.length, 0);
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 1));
  w.go("a", { act: "leave" }, at(0, 2)); assert.strictEqual(Object.keys(w.state.npcs).length, 0);
  w.go("b", { act: "tick" }, at(1, 0)); w.go("b", { act: "tick" }, at(1, 21));
  const p = w.state.odds.two.findIndex(m => m > 0); assert.ok(w.go("b", { act: "bet", race: w.state.race, k: "two", p, amt: 1000 }, at(1, 22)).ok);
  w.go("a", { act: "look" }, at(3, 1));
  const m = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "b", w.ctx.wallets.b, null, at(3, 2));
  assert.strictEqual(m.lastNet.net, w.ctx.wallets.b.chips - 100000); assert.strictEqual(m.net, null);
});
T("三個館友加四位旅客隨機玩很多場：錢守恆（含桌上的），莊家留起來的跨天就失效", () => {
  const w = make({ npcs: NPCS, seed: 11 }), rnd = lcg(99), pick = n => Math.floor(rnd() * n), before = money(w);
  let bets = 0;
  for (let n = 0; n < 150; n++) for (const s of [1, 8, 22, 30, 39, 43, 77]) {
    w.go("a", { act: "tick" }, at(n, s));
    const uid = ["a", "b", "c"][pick(3)], race = w.state.race, p = pick(5);
    const d = [{ act: "tick" }, { act: "cheer", race, p }, { act: "throw", race, k: "banana", p }, { act: "bet", race, k: rnd() < 0.5 ? "two" : "first", p, amt: 100 + pick(3000) }, { act: "leave" }, { act: "npcInvite", id: NPCS[pick(4)].id }][pick(6)];
    if (rnd() < 0.85) { const r = w.go(uid, d, at(n, s)); if (d.act === "bet" && r.ok) bets++; }
    assert.strictEqual(money(w), before, "第 " + n + " 場第 " + s + " 秒 " + d.act);
  }
  assert.ok(bets > 50, "押太少：" + bets);
  const h = w.ctx.house, left = G.casPayLeft(Object.assign({}, h, { hold: null }), DAY);
  h.hold = { day: DAY, n: 12345 };
  assert.strictEqual(G.casPayLeft(h, DAY), Math.max(0, left - 12345), "別的遊戲少掉留起來的");
  assert.strictEqual(G.casPayLeft(h, "2027-01-05"), G.casPayLeft(Object.assign({}, h, { hold: null }), "2027-01-05"), "隔天失效");
});

T("舊時間算出來的畫面不推：押的最後一刻、這一場的最後一刻，晚到都蓋不掉新的", () => {
  for (const [late, fresh] of [[39.99, 40.01], [89.99, 90.01]]) {
    const w = make({ seed: 5 });
    w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
    if (late > 40) w.go("a", { act: "tick" }, at(0, 76));
    w.go("a", { act: "tick" }, at(0, fresh));
    w.state.rev = 7;
    const now = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, fresh)), cur = { r: 7, j: JSON.stringify(now) };
    for (const d of [{ act: "look" }, { act: "bet", race: RACE0, k: "two", p: 0, amt: 1000 }]) {
      const before = JSON.stringify(w.state), r = w.go("a", d, at(0, late));
      assert.strictEqual(r.ok, d.act === "look"); assert.strictEqual(JSON.stringify(w.state), before);
      assert.ok(G.casRaceBehind(w.state, at(0, late)), "晚到的算落後");
      assert.ok(G.casRacePubSkip(cur, G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, late))), "公開那份不能被蓋回去");
    }
    assert.ok(!G.casRaceBehind(w.state, at(0, fresh)));
    assert.ok(G.casRacePubSkip(cur, now), "一樣的不重寫"); assert.ok(!G.casRacePubSkip({ r: 6, j: cur.j }, now), "上次沒推成功的補推"); assert.ok(!G.casRacePubSkip(null, now));
  }
});
T("被別桌請走的旅客不在賽跑這邊再押", () => {
  const w = make({ npcs: NPCS, seed: 6 });
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
  w.go("a", { act: "tick" }, at(0, 1));
  w.ctx.house.npcCas.at["v-jie"].pid = "other";
  w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(!w.state.bets.some(b => b.uid === "npc:v-jie")); assert.ok(w.state.bets.some(b => b.uid === "npc:v-wei"));
});

T("旅客說的話也算有變：同一步再 tick 不多不少，往下走只往後加，不重說", () => {
  let lines = 0;
  for (let n = 0; n < 30; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
    let prev = JSON.stringify([]);
    for (const s of [1, 21, 41, 76]) {
      const before = JSON.stringify(w.state), had = w.state.say.length;
      w.go("a", { act: "tick" }, at(0, s));
      if (w.state.say.length !== had) assert.notStrictEqual(JSON.stringify(w.state), before, "有新話要寫得進去");
      const now = JSON.stringify(w.state.say);
      w.go("a", { act: "tick" }, at(0, s + 2));
      assert.strictEqual(JSON.stringify(w.state.say), now);
      assert.ok(now.startsWith(prev.slice(0, -1)), "說過的不能不見");
      assert.strictEqual(new Set(w.state.say.map(y => y.text)).size, w.state.say.length);
      prev = now;
    }
    lines += w.state.say.length;
  }
  assert.ok(lines > 60, "說太少：" + lines);
});

T("喊加油：只有跑的那步、只能挑寫好的句子、一場三次隔五秒；錢、賠率、旅客說的話都一樣", () => {
  const runGame = yell => {
    G.setRng(lcg(11)); // 旅客押多少用全域亂數：兩邊用同一串才比得了
    const w = make({ npcs: NPCS, seed: 5 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
    w.go("a", { act: "tick" }, at(0, 21));
    const p = w.state.odds.two.findIndex(m => m > 0);
    assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p, amt: 5000 }, at(0, 22)).ok);
    assert.strictEqual(w.go("a", { act: "yell", race: w.state.race, p, i: 0 }, at(0, 23)).ok, false, "押的時候不能喊");
    const got = [];
    for (const s of [41, 43, 47, 53, 59, 66]) {
      if (yell) got.push(...["a", "b"].map(uid => w.go(uid, { act: "yell", race: w.state.race, p, i: 1 }, at(0, s)).ok));
      else w.go("b", { act: "tick" }, at(0, s));
    }
    w.go("c", { act: "tick" }, at(0, 70));
    return { w, p, got };
  };
  const A = runGame(false), B = runGame(true); G.setRng(null); const npcSay = w => plain(w.state.say.filter(y => y.part !== "yell").map(y => [y.uid, y.text, y.at]));
  assert.strictEqual(B.w.ctx.wallets.a.chips, A.w.ctx.wallets.a.chips); assert.strictEqual(money(B.w), money(A.w));
  assert.deepStrictEqual(plain([B.w.state.odds, B.w.state.run.order, B.w.state.bets]), plain([A.w.state.odds, A.w.state.run.order, A.w.state.bets]));
  assert.strictEqual(JSON.stringify(npcSay(B.w)), JSON.stringify(npcSay(A.w)), "旅客說的話不少");
  assert.strictEqual(B.got.filter(Boolean).length, 2 * NUM.casino.race.yell.perRace, "押的和沒押的都能喊，一人三次");
  const yells = B.w.state.say.filter(y => y.part === "yell");
  assert.strictEqual(yells.length, 6); assert.ok(yells.every(y => y.text === "快快快！"));
  assert.strictEqual(G.casRaceRoomView(B.w.state, B.w.ctx.house, DAY, at(0, 71)).say.filter(y => y.yell).length, 6);
  const w = make();
  w.go("a", { act: "tick" }, at(0, 41));
  const race = w.state.race;
  delete w.state.yells; // 舊的狀態沒有這欄
  const yell = (d, s) => w.go("a", Object.assign({ act: "yell", race, p: 2, i: 0 }, d), at(0, s));
  assert.strictEqual(yell({ i: 6 }, 44).ok, false); assert.strictEqual(yell({ i: "0" }, 44).ok, false); assert.strictEqual(yell({ p: 5 }, 44).ok, false); assert.strictEqual(yell({ race: race - 1 }, 44).ok, false);
  assert.ok(yell({}, 44).ok); assert.ok(w.state.say[w.state.say.length - 1].text.startsWith("綠佩佩"));
  assert.strictEqual(yell({}, 48).ok, false, "隔不到五秒"); assert.ok(yell({}, 49).ok);
  assert.deepStrictEqual(plain(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 49)).yell), { left: 1, next: at(0, 54), can: [], done: [], by: {} });
  w.go("a", { act: "tick" }, at(1, 1)); assert.strictEqual(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(1, 1)).yell.left, 3, "下一場重算");
});
// 衝一下（決定 0271）：a 押第壹名，跑的時候誰喊、喊哪隻
function surgeGame(yells, { rate = 1, seed = 7 } = {}) {
  const S = NUM.casino.race.yell.surge, was = S.rate; S.rate = rate;
  try {
    const w = make({ seed });
    w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
    const p = w.state.odds.first.findIndex(m => m >= 2), race = w.state.race;
    assert.ok(w.go("a", { act: "bet", race, k: "first", p, amt: 1000 }, at(0, 22)).ok);
    w.go("a", { act: "tick" }, at(0, 40.1));
    const hidden = JSON.stringify([G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 40.2)), G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 40.2))]);
    yells.forEach(([uid, horse], i) => assert.ok(w.go(uid, { act: "yell", race, p: (p + horse) % 5, i: 0 }, at(0, 40.3 + i * 0.01)).ok));
    for (let s = 41; s <= 74; s += 1) w.go("c", { act: "tick" }, at(0, s));
    const view = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, 74.5));
    return { w, p, hidden, view };
  } finally { S.rate = was; }
}
T("衝一下：押了那隻的人喊過才衝、多喊多人喊也只衝壹次、沒押的喊沒用；抽到的拍子事先不給畫面看", () => {
  const one = surgeGame([["a", 0]]), run = one.w.state.run;
  assert.strictEqual(run.surge.length, 1); assert.strictEqual(run.surge[0].p, one.p);
  assert.ok(!one.hidden.includes('"surge":[{'), "衝之前看不到"); assert.ok(!/"surge":\[(null|[0-9])/.test(one.hidden));
  assert.deepStrictEqual(plain(one.view.run.surge), plain(run.surge));
  // 走幾格的紀錄加起來就是真的位置（畫面照它走）
  run.pos.forEach((x, p) => assert.strictEqual(run.beats.reduce((a, row) => a + row[p], one.w.state.up === p ? NUM.casino.race.cheerPlus : 0), x));
  assert.strictEqual(surgeGame([["b", 0], ["c", 0]]).w.state.run.surge, undefined, "沒押的喊沒用");
  assert.strictEqual(surgeGame([["a", 1]]).w.state.run.surge, undefined, "押的人喊別隻沒用");
  assert.strictEqual(surgeGame([]).w.state.run.surge, undefined, "沒喊不衝");
  const off = surgeGame([["a", 0]], { rate: 0 });
  assert.strictEqual(off.w.state.run.surge, undefined);
  assert.deepStrictEqual(plain(off.w.state.odds), plain(one.w.state.odds), "不改賠率");
  const end = G.casRaceAboutSec(one.w.state.cond.L) * 1000 / NUM.casino.race.beatMs * NUM.casino.race.yell.surge.upTo;
  assert.ok(run.surge[0].beat >= NUM.casino.race.yell.surge.from && run.surge[0].beat < end);
  assert.deepStrictEqual(plain(run.surge[0].by), ["a"], "誰喊出來的");
  one.w.go("a", { act: "tick" }, at(1, 1)); assert.strictEqual(one.w.state.surge, null, "下一場清掉");
});
T("衝一下：鈕知道自己喊過了、別人先喊了", () => {
  const w = make({ seed: 7 });
  w.go("a", { act: "look" }, at(0, 1)); w.go("b", { act: "look" }, at(0, 2)); w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.first.findIndex(m => m >= 2), race = w.state.race;
  for (const u of ["a", "b"]) assert.ok(w.go(u, { act: "bet", race, k: "first", p, amt: 1000 }, at(0, 22)).ok);
  w.go("a", { act: "tick" }, at(0, 40.1));
  assert.ok(w.go("a", { act: "yell", race, p, i: 0 }, at(0, 40.3)).ok);
  const mine = u => plain(G.casRaceRoomMine(w.state, w.ctx.house, DAY, u, w.ctx.wallets[u], null, at(0, 40.5)).yell);
  assert.deepStrictEqual([mine("a").can, mine("a").done, mine("a").by], [[], [p], {}]);
  assert.deepStrictEqual([mine("b").done, Object.keys(mine("b").by)], [[], [String(p)]]);
  assert.ok(mine("b").by[p], "寫得出名字");
});
T("衝一下的機率：抽中與否開跑時就定了，每場每隻一次；最短的賽道也有得衝", () => {
  const S = NUM.casino.race.yell.surge, rnd = G.mulberry32(3), n = 20000; let hit = 0;
  for (let i = 0; i < n; i++) { const d = G.casRaceSurgeDraw([1, 1, 1], rnd); assert.ok(d[0] === null && d[2] === null); if (d[1] !== null) { hit++; assert.ok(d[1] >= 0 && d[1] < 1); } }
  assert.ok(Math.abs(hit / n - S.rate) < 0.01, "中 " + hit / n);
  for (const L of [NUM.casino.race.Lmin, 80, NUM.casino.race.Lmax]) assert.ok(G.casRaceSurgeFrom(L, 0) === S.from && G.casRaceSurgeFrom(L, G.casRaceSurgeEnd(L) - S.span) !== null && G.casRaceSurgeFrom(L, G.casRaceSurgeEnd(L) - S.span + 1) === null, "賽道 " + L);
});
T("衝一下：晚一點喊也有機會，衝在還沒送出去的拍子；太晚只是喊，鈕知道", () => {
  const S = NUM.casino.race.yell.surge, was = S.rate; S.rate = 1;
  try {
    const go = when => {
      const w = make({ seed: 7 });
      w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
      const p = w.state.odds.first.findIndex(m => m >= 2), race = w.state.race;
      w.go("a", { act: "bet", race, k: "first", p, amt: 1000 }, at(0, 22));
      for (let s = 40; s <= when; s++) w.go("c", { act: "tick" }, at(0, s + 0.1));
      const drawn = w.state.run.beats.length, can = G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, when + 0.2)).yell.can;
      assert.ok(w.go("a", { act: "yell", race, p, i: 0 }, at(0, when + 0.3)).ok);
      for (let s = when + 1; s <= 85; s++) w.go("c", { act: "tick" }, at(0, s));
      return { w, p, drawn, can };
    };
    const mid = go(44);
    assert.deepStrictEqual(plain(mid.can), [mid.p]);
    assert.ok(mid.w.state.run.surge[0].beat >= mid.drawn, "不改已經送出去的拍子");
    const late = go(64);
    assert.deepStrictEqual(plain(late.can), [], "來不及了");
    assert.strictEqual(late.w.state.run.surge, undefined);
  } finally { S.rate = was; }
});
T("帶 nonce 的動作丟例外就再做一次，拿到同一個結果；沒帶、本來就該丟的不重做", async () => {
  const w = world(), d = { act: "cheer", race: RACE0, p: 2, nonce: "n1" };
  let n = 0;
  const out = await G.casRaceTwice(async () => { const r = w.go("a", d, at(0, 1)); if (!n++) throw new Error("寫完才丟"); return r; }, "n1", () => false);
  assert.ok(out.ok && out.again && n === 2);
  for (const [nonce, fatal] of [["", false], ["n1", true]]) { let k = 0; await assert.rejects(G.casRaceTwice(async () => { k++; throw new Error("x"); }, nonce, () => fatal)); assert.strictEqual(k, 1); }
  const src = require("fs").readFileSync(require("path").join(__dirname, "..", "..", "functions", "casino", "race.js"), "utf8");
  assert.ok(/publish\(out\)\.catch\(quiet\)/.test(src) && /why: "casino" \}\)\.catch\(quiet\)/.test(src), "做完以後推畫面、寄通知失敗不能讓它變成錯誤");
});

// ---------- 跑的時候丟東西（決定 0268） ----------
// 跑到 sec 秒以前的場子：a 押一注，b、c 沒押
function running(seed = 7, amt = 5000, o = {}) {
  const w = make({ seed, ...o });
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  const p = w.state.odds.first.findIndex(m => m >= 2);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "first", p, amt }, at(0, 22)).ok);
  w.race = w.state.race; w.p = p; w.other = (p + 1) % 5;
  return w;
}
// 照現在的狀態算這一注中的機率
const hitP = w => G.casRaceProbsAt({ ...w.state.cond, up: w.state.up, things: w.state.things }, w.state.run, w.state.things.filter(t => t.beat === w.state.run.beats.length)).first[w.p];

T("跑的時候：分段抽，沒抽到的給畫面的資料裡沒有；晚抽跟準時抽一樣", () => {
  const A = running(), B = running();
  for (let s = 40; s < 65; s += 1) A.go("b", { act: "tick" }, at(0, s));
  B.go("b", { act: "tick" }, at(0, 76)); A.go("b", { act: "tick" }, at(0, 76));
  assert.deepStrictEqual(plain(A.state.run.beats), plain(B.state.run.beats)); assert.deepStrictEqual(plain(A.state.run.order), plain(B.state.run.order));
  const w = running(), seg = C.segBeats * C.beatMs / 1000;
  for (let k = 0; k < 4; k++) {
    const lock = 43 - C.lockSec + k * seg; // 43＝第一拍開播的秒數
    w.go("b", { act: "tick" }, at(0, lock + 0.05));
    const v = G.casRaceRoomView(w.state, w.ctx.house, DAY, at(0, lock + 0.05));
    if (w.state.run.order) break;
    assert.strictEqual(v.run.beats.length, (k + 1) * C.segBeats); assert.strictEqual(v.run.order, null); assert.strictEqual(v.run.next, Math.round(at(0, lock + seg)));
  }
});
T("說沒事的 tick 真的什麼都不改；有段到期、換步、太久沒叫的要照舊進交易", () => {
  let idle = 0, busy = 0;
  for (let seed = 1; seed <= 5; seed++) {
    const w = running(seed);
    for (let s = 22; s < 80; s += 0.7) {
      const t = at(0, s), yes = G.casRaceIdle(w.state, "a", w.state.who.a.name, t), before = JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]);
      assert.ok(w.go("a", { act: "tick" }, t).ok);
      if (yes) { idle++; assert.strictEqual(JSON.stringify([w.state, w.ctx.house, w.ctx.wallets]), before, "seed " + seed + " s " + s); } else busy++;
    }
  }
  assert.ok(idle > 50 && busy > 10, idle + " / " + busy);
  const w = running(); w.go("a", { act: "tick" }, at(0, 43));
  const name = w.state.who.a.name, next = 43 - C.lockSec + C.segBeats * C.beatMs / 1000;
  assert.strictEqual(G.casRaceIdle(w.state, "a", name, at(0, 43.1)), true);
  assert.strictEqual(G.casRaceIdle(w.state, "a", name, at(0, next)), false, "下一段到期");
  assert.strictEqual(G.casRaceIdle(w.state, "b", name, at(0, 43.1)), false, "還沒記過的人");
  w.state.who.a.seen = at(0, 13);
  assert.strictEqual(G.casRaceIdle(w.state, "a", name, at(0, 43.1)), false, "太久沒叫");
});
T("看馬、押兩步：剛有人補過就不用進交易；過了幾秒、或這壹步還沒開好要進", () => {
  const w = make({ seed: 3 });
  w.go("a", { act: "look" }, at(0, 3));
  const name = w.state.who.a.name, idle = s => G.casRaceIdle(w.state, "a", name, at(0, s));
  assert.deepStrictEqual([idle(3.5), idle(6.5), idle(20.1)], [true, false, false]);
  w.go("a", { act: "tick" }, at(0, 20.1));
  assert.deepStrictEqual([idle(21), idle(23.5), idle(40.1)], [true, false, false]);
});
// 8 個人同時催：每個人可能在不同的伺服器上，只共用一張號碼牌。交易同時兩個就當作「撞到」
async function herd({ n = 8, idleAfter = true, failFirst = false, slow = 0, waitMs = 5000, must = false, brokenLock = false }) {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let card = null, active = 0, max = 0, txns = 0, done = false;
  const one = i => G.casRaceTurn({
    now: () => Date.now(), sleep: () => sleep(3),
    idle: async () => (idleAfter && done ? "idle" : null),
    take: async () => { await sleep(1); if (brokenLock) throw new Error("x"); const next = G.casRaceLockTake(card, i, Date.now()); if (!next) return false; card = next; return true; },
    free: async () => { if (card && card.id === i) card = null; },
    run: async () => { const k = ++txns; active++; max = Math.max(max, active); await sleep(k === 1 && slow ? slow : 5); active--; if (failFirst && k === 1) throw new Error("x"); done = true; return "own"; },
  }, must, waitMs).catch(() => "err");
  const out = await Promise.all(Array.from({ length: n }, (_, i) => one("u" + i)));
  return { out, txns, max, card };
}
T("8 個人同時催：一次只有一個進交易，做完沒事的其餘不用做；第一個失敗、很慢都不拖垮別人", async () => {
  let r = await herd({}); assert.deepStrictEqual([r.txns, r.max, r.card], [1, 1, null]); assert.strictEqual(r.out.filter(x => x === "idle").length, 7);
  r = await herd({ must: true }); assert.deepStrictEqual([r.txns, r.max], [8, 1], "押、丟每個人都要做到，一個一個來");
  r = await herd({ failFirst: true }); assert.deepStrictEqual([r.txns, r.max], [2, 1]); assert.strictEqual(r.out.filter(x => x === "err").length, 1); assert.strictEqual(r.card, null, "失敗也要還牌");
  r = await herd({ slow: 80, waitMs: 20 }); assert.deepStrictEqual([r.txns, r.max], [1, 1], "催的等太久就算了，不搶"); assert.strictEqual(r.out.filter(x => x === null).length, 7);
  r = await herd({ slow: 80, waitMs: 20, must: true }); assert.strictEqual(r.txns, 8, "押、丟等太久也要做");
  r = await herd({ brokenLock: true }); assert.ok(r.out.every(x => x !== "err"), "牌子壞了照舊做");
});
T("號碼牌：別人的沒過期拿不到，過期接手", () => {
  assert.deepStrictEqual(plain(G.casRaceLockTake(null, "a", 100)), { id: "a", t: 100 });
  assert.strictEqual(G.casRaceLockTake({ id: "b", t: 100 }, "a", 100 + G.RACE_LOCK_MS - 1), undefined);
  assert.strictEqual(G.casRaceLockTake({ id: "b", t: 100 }, "a", 100 + G.RACE_LOCK_MS).id, "a");
});
T("別版收的注要退：只讀用得到的錢包也退得到；少讀了整筆失敗、不吃掉", () => {
  const set = () => { const w = make({ seed: 4 }); w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21)); assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p: w.state.odds.two.findIndex(m => m > 0), amt: 1000 }, at(0, 23)).ok); w.state.rules = 99; return w; };
  const w = set(), t = at(0, 24), all = w.ctx.wallets, before = all.a.chips, need = G.casRaceNeed(w.state, "b", "tick", t);
  assert.deepStrictEqual(plain(need), ["a"]); assert.strictEqual(G.casRaceIdle(w.state, "a", "a", t), false, "有東西要退，不能只讀");
  w.ctx.wallets = Object.fromEntries(need.map(id => [id, all[id]])); w.go("b", { act: "tick" }, t);
  assert.strictEqual(all.a.chips, before + 1000);
  const x = set(); x.ctx.wallets = { b: x.ctx.wallets.b };
  assert.throws(() => x.go("b", { act: "tick" }, at(0, 24)), /少了錢包/);
});
T("只動場子的那條路：不用錢包和莊家，場子不往前走；別版的場子不動", () => {
  const w = make({ seed: 2 }); w.go("a", { act: "look" }, at(0, 1));
  const before = plain([w.state.race, w.state.frozen, w.state.bets, w.state.run]);
  assert.ok(G.casRaceRoomLight(w.state, "b", "乙", { act: "yell", race: w.state.race, p: 0, i: 0 }, at(0, 41)).ok);
  assert.strictEqual(w.state.who.b.name, "乙"); assert.deepStrictEqual(plain([w.state.race, w.state.frozen, w.state.bets, w.state.run]), before);
  w.state.rules = 99; assert.strictEqual(G.casRaceRoomLight(w.state, "c", "丙", { act: "yell" }, at(0, 42)).ok, false); assert.ok(!w.state.who.c);
});
T("喊加油走只動場子的那條路：喊得到，別的都沒變", () => {
  const w = make({ seed: 2 }); w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 41));
  const before = plain([w.state.odds, w.state.run, w.state.bets]);
  assert.ok(G.casRaceRoomLight(w.state, "a", "a", { act: "yell", race: w.state.race, p: 1, i: 0 }, at(0, 44)).ok);
  assert.strictEqual(w.state.say.filter(y => y.part === "yell").length, 1); assert.deepStrictEqual(plain([w.state.odds, w.state.run, w.state.bets]), before);
});
T("喊加油：同一個喊重送只算一次；沒收的場子一個字都不動；第一場還沒開回不收", () => {
  const w = make({ seed: 2 }); w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 41));
  const d = { act: "yell", race: w.state.race, p: 1, i: 0, nonce: "y1" }, yell = (x, s) => G.casRaceRoomLight(w.state, "b", "乙", x, at(0, s));
  assert.ok(yell(d, 44).ok); const after = JSON.stringify(w.state), again = yell(d, 45);
  assert.ok(again.ok && again.again); assert.strictEqual(JSON.stringify(w.state), after); assert.strictEqual(w.state.say.filter(y => y.part === "yell").length, 1);
  assert.strictEqual(yell({ ...d, nonce: "y2" }, 46).ok, false); assert.strictEqual(JSON.stringify(w.state), after);
  const x = G.casRaceRoomNew(); assert.strictEqual(G.casRaceRoomLight(x, "b", "乙", d, at(0, 41)).ok, false); assert.strictEqual(JSON.stringify(x), JSON.stringify(G.casRaceRoomNew()));
});
T("場子落後時鐘：到了下一步、下一段還沒人催算落後，催過就不算", () => {
  const w = make({ seed: 2 }); w.go("a", { act: "look" }, at(0, 1));
  const lags = s => G.casRaceLags(w.state, at(0, s));
  assert.strictEqual(lags(2), false); assert.strictEqual(lags(21), true); w.go("a", { act: "tick" }, at(0, 21)); assert.strictEqual(lags(22), false);
  assert.strictEqual(lags(41), true); w.go("a", { act: "tick" }, at(0, 41)); assert.strictEqual(lags(42), false);
  assert.strictEqual(lags(64), true, "下一段到了"); assert.strictEqual(lags(70), true, "到了結算還沒結"); w.go("a", { act: "tick" }, at(0, 76)); assert.strictEqual(lags(77), false);
  assert.strictEqual(lags(91), true, "下一場了");
});
T("只讀用得到的錢包跑一整天，錢跟全部都讀一樣", () => {
  for (let seed = 1; seed <= 12; seed++) {
    const run = lean => {
      const w = make({ seed }), step = w.go;
      for (let k = 0; k < 6; k++) {
        const s = k * 80;
        const acts = [["a", 1, { act: "look" }], ["b", 2, { act: "look" }], ["a", 3, { act: "cheer", p: 1 }], ["a", 21, { act: "tick" }], ["b", 25, { act: "bet", k: "two", p: seed % 5, amt: 3000 }], ["a", 30, { act: "bet", k: "first", p: k % 5, amt: 2000 }], ["b", 45, { act: "tick" }], ["b", k % 2 ? 70 : 100, { act: "tick" }]];
        for (const [u, sec, d] of acts) {
          const t = at(0, s + sec), need = G.casRaceNeed(w.state, u, d.act, t), all = w.ctx.wallets;
          if (lean) w.ctx.wallets = Object.fromEntries(need.map(id => [id, all[id]]));
          step(u, d.act === "bet" ? { ...d, race: w.state.race } : d, t);
          w.ctx.wallets = all;
        }
      }
      return JSON.stringify([w.ctx.wallets.a.chips, w.ctx.wallets.b.chips, w.ctx.house.bankroll]);
    };
    assert.strictEqual(run(true), run(false), "seed " + seed);
  }
});
T("跑的時候丟：沒押的人能丟，落在下一段開頭；押的人那一注賠率跟著改，期望不變；重送只算一次、只扣一次", () => {
  let checked = 0;
  const key = G.pillowKeyOf({ 尺寸: "標準", 材質: "絨毛", 填充: "軟綿綿" }, null);
  for (let seed = 1; seed <= 40; seed++) {
    const w = running(seed, 1000), P = { pillows: { [key]: 2 }, hall: [], weekly: { slots: [] } };
    w.ctx.save = P;
    w.go("b", { act: "tick" }, at(0, 43));
    const before = hitP(w), bet = w.state.bets[0], m = bet.m;
    const d = { act: "throw", race: w.race, k: "pillow", p: w.p, key, nonce: "t" }, r = w.go("b", d, at(0, 43.1));
    if (!r.ok) { assert.strictEqual(r.reason, "這隻現在丟不得。"); assert.strictEqual(P.pillows[key], 2); assert.strictEqual(bet.m, m); continue; }
    checked++;
    assert.strictEqual(r.beat, w.state.run.beats.length);
    assert.ok(Math.abs(hitP(w) * bet.x - before * m) < 1e-9, "沒捨過的賠率，期望不變");
    assert.ok(hitP(w) * bet.m <= before * m + 0.001 && hitP(w) * (bet.m + 0.1) > before * m - 1e-9, "付錢用的只少掉捨掉的那一點：" + before * m + " → " + hitP(w) * bet.m);
    assert.ok(Math.abs(bet.m * 10 - Math.round(bet.m * 10)) < 1e-9, "賠率要是一位小數 " + bet.m);
    assert.ok(bet.m < m, "幫牠，賠率要降"); assert.strictEqual(bet.m0, m); assert.strictEqual(P.pillows[key], 1);
    assert.deepStrictEqual(w.go("b", d, at(0, 43.2)).beat, r.beat); assert.strictEqual(P.pillows[key], 1);
    assert.strictEqual(w.state.things.filter(t => t.beat != null).length, 1);
    assert.strictEqual(w.ctx.house.hold.n, Math.max(0, ...G.casRaceNet(w.state.bets)));
    assert.strictEqual(w.go("c", { act: "throw", race: w.race, k: "pillow", p: w.p, key }, at(0, 43.3)).reason, "這條跑道剛剛有人丟抱枕了。");
  }
  assert.ok(checked > 15, "收下的太少 " + checked);
});
T("跑的時候丟不進去：押了的人、跑完了、結算步、上一場、起跑線的香蕉皮", () => {
  const w = running(), d = { act: "throw", race: w.race, k: "banana", p: w.other };
  w.go("b", { act: "tick" }, at(0, 40.5)); w.state.run.pos[0] = 0;
  assert.strictEqual(w.go("b", { ...d, p: 0 }, at(0, 40.5)).reason, "牠還在起跑線，踩不到。");
  assert.strictEqual(w.go("a", d, at(0, 43)).reason, "你押了，這場不能丟。");
  assert.strictEqual(w.go("b", { ...d, race: w.race - 1 }, at(0, 43)).reason, "這一場已經過了。");
  const end = startOf(0) + (40 + w.state.sec.run) * 1000; // 跑那一步的尾巴
  w.go("b", { act: "tick" }, end - 100);
  assert.ok(w.state.run.order); assert.strictEqual(w.go("b", d, end - 50).reason, "來不及丟了。");
  assert.strictEqual(w.go("b", d, at(0, 76)).code, "late");
  assert.strictEqual(w.state.things.length, 0);
});
T("丟東西的台詞：旅客沒寫那一格就用舊的那一格；寫了就用他的", () => {
  for (const kind of G.RACE_SAY_LIVE) {
    assert.ok(C.say.p[kind] > 0 && G.RACE_SAY_KINDS.includes(G.RACE_SAY_BACK[kind]), kind);
    for (const own of [false, true]) {
      const n = plain(NPCS[0]); if (own) n.casino.race[kind] = ["丟到了喔", "看我的"]; else delete n.casino.race[kind];
      const w = make({ npcs: [n] }); w.state.race = 1; w.state.cond = G.casRaceCond(lcg(1)); w.state.npcs[n.id] = { name: n.name };
      let text = null;
      for (let k = 1; k < 60 && !text; k++) { w.state.race = k; if (G.casRaceSay(w.state, w.ctx, n.id, kind, 0)) text = w.state.say[0].text; }
      assert.strictEqual(["丟到了喔", "看我的"].includes(text), own, kind + " " + text);
    }
  }
});
T("跑到一半的機率跟真的抽出來一樣（含已經到的、還沒落下的東西）", () => {
  const r = lcg(31);
  for (let k = 0; k < 6; k++) {
    const c = { ...G.casRaceCond(r), up: null, things: [] }, run = G.casRaceRunNew(c), N = 8000, got = [0, 0, 0, 0, 0];
    for (let n = 0; n <= k % 4 && !run.order; n++) G.casRaceRunSeg(c, run, [], r);
    if (run.order) continue;
    const live = [{ p: k % 5, d: k % 2 ? 1 : -1, beat: run.beats.length }].filter(t => t.d > 0 || run.pos[t.p] > 0), P = G.casRaceProbsAt(c, run, live);
    for (let n = 0; n < N; n++) { const x = plain(run); let first = true; while (!x.order) { G.casRaceRunSeg(c, x, first ? live : [], r); first = false; } got[x.order[0]]++; }
    got.forEach((n, p) => assert.ok(Math.abs(n / N - P.first[p]) < 0.02, `場 ${k} 跑道 ${p}：算 ${P.first[p]}、跑 ${n / N}`));
  }
});
T("只改秒數（沒加規則版本）：換版那一下只給 casRaceNeed 列的錢包也結得掉，不能卡住", () => {
  const w = make({ seed: 4 }), all = w.ctx.wallets;
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p: w.state.odds.two.findIndex(m => m > 0), amt: 1000 }, at(0, 23)).ok);
  const old = C.runBase, t = at(0, 25);
  try {
    C.runBase = old + 4;
    const need = G.casRaceNeed(w.state, "b", "tick", t);
    assert.ok(need.includes("a"), "押的人要列出來");
    w.ctx.wallets = Object.fromEntries(need.map(u => [u, all[u]]));
    w.go("b", { act: "tick" }, t);
    assert.ok(w.state.tt === G.casRaceTableVer() && !w.state.bets.some(b => !b.npc), "舊場結掉、換到新表");
  } finally { C.runBase = old; }
});
T("場上的場次號碼比時鐘算的大很多（改過號碼算法又退回）：只給 casRaceNeed 列的錢包也結得掉", () => {
  const w = make({ seed: 4 }), all = w.ctx.wallets;
  w.go("a", { act: "look" }, at(0, 1)); w.go("a", { act: "tick" }, at(0, 21));
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "two", p: w.state.odds.two.findIndex(m => m > 0), amt: 1000 }, at(0, 23)).ok);
  w.state.race += 2e9;
  const t = at(1, 1) /* 場次照場上狀態走（決定 0306）：號碼多大都等這一場走完 */, need = G.casRaceNeed(w.state, "b", "tick", t);
  w.ctx.wallets = Object.fromEntries(need.map(u => [u, all[u]]));
  w.go("b", { act: "tick" }, t);
  assert.ok(!w.state.bets.some(b => !b.npc), "舊場結掉了"); assert.strictEqual(G.casRaceInplay(w.state), 0);
});
T("別版規則收的注（上線、退版那一刻）：沒結算的整場退回，不抽；今天賠多少不歸零", () => {
  const w = make({ npcs: NPCS, seed: 3 });
  for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(0, 0));
  w.go("a", { act: "tick" }, at(0, 21));
  const chips = () => w.ctx.wallets.a.chips, before = chips(), world = JSON.stringify(w.ctx.house.npcCas);
  assert.ok(w.go("a", { act: "bet", race: w.state.race, k: "first", p: 0, amt: 1000 }, at(0, 25)).ok);
  assert.ok(chips() < before);
  w.state.rules = 99; w.state.race += 5e6; w.state.start = at(0, 0); w.state.lost = { day: DAY, n: 12345 };
  const odd = w.state.race;
  w.go("a", { act: "tick" }, at(0, 26));
  assert.strictEqual(chips(), before, "館友退回");
  assert.strictEqual(w.ctx.house.hold, null); assert.strictEqual(w.state.rules, G.CAS_RACE_RULES);
  assert.strictEqual(w.state.race, Math.max(odd + 1, Math.floor(at(0, 26) / 1000))); assert.deepStrictEqual(w.state.lost, { day: DAY, n: 12345 });
  assert.ok(!w.state.bets.some(b => !b.npc));
  assert.strictEqual((G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 27)).lastNet || {}).back, true, "看得到退注那句");
  assert.strictEqual(G.casRaceRoomMine(w.state, w.ctx.house, DAY, "a", w.ctx.wallets.a, null, at(0, 26) + 700000).lastNet, null, "十分鐘以後不再提");
  // 別版記的開始時間不能黏著：隔天結算的要算隔天、歸零
  w.state.start = at(0, 0); w.state.rules = 99;
  const next = at(0, 0) + 86400000 + 1000; // 隔天同一個時間那一場
  w.go("a", { act: "tick" }, next);
  assert.strictEqual(w.state.start, next);
  w.go("a", { act: "tick" }, w.state.start + (w.state.sec.cheer + 1) * 1000); w.go("a", { act: "tick" }, w.state.start + (w.state.sec.cheer + w.state.sec.bet + w.state.sec.run + 1) * 1000);
  assert.ok(w.state.settled); assert.strictEqual(w.state.lost.day, G.taipeiDay(w.state.start)); assert.ok(w.state.lost.day !== DAY); assert.strictEqual(w.state.lost.n, 0);
});
T("改賠率：出範圍就不收；旅客的注照改、不擋", () => {
  const P = (x, y) => ({ first: [x, y, 0, 0, 0], two: [x, y, 0, 0, 0] }), cap = { one: 100000, hall: 300000 }, bet = (o = {}) => ({ uid: "a", k: "first", p: 0, amt: 1000, m: 2, ...o });
  const ms = (...a) => plain(G.casRaceReprice(...a)).map(n => n.m);
  assert.deepStrictEqual(ms([bet()], P(0.4, 0.2), P(0.5, 0.2), cap), [1.6]);
  assert.deepStrictEqual(ms([bet()], P(0.4, 0.2), P(0.43, 0.2), cap), [1.8], "1.86 往下捨成 1.8，不能進位");
  assert.deepStrictEqual(ms([bet({ npc: true })], P(0.4, 0.2), P(0.43, 0.2), cap), [1.8], "旅客的也一樣");
  assert.strictEqual(G.casRaceReprice([bet()], P(0.2, 0.2), P(0.5, 0.2), cap), null, "低於 1 不收");
  assert.strictEqual(G.casRaceReprice([bet({ m: 15 })], P(0.4, 0.2), P(0.2, 0.2), cap), null, "高過最高倍數不收");
  assert.strictEqual(G.casRaceReprice([bet({ amt: 60000 })], P(0.4, 0.2), P(0.2, 0.2), cap), null, "超過一人上限不收");
  assert.strictEqual(G.casRaceReprice([bet()], P(0, 1), P(0.1, 0.9), cap), null, "已經沒機會的注不能被救回來");
  assert.deepStrictEqual(ms([bet({ npc: true })], P(0.2, 0.2), P(0.5, 0.2), cap), [1]);
  assert.deepStrictEqual(ms([bet({ m: 3 })], P(0.4, 0.2), P(0.4, 0.3), cap), [3], "跟這一注無關的不動");
  assert.deepStrictEqual(ms([bet()], P(0.4, 0.2), P(0.4000001, 0.2), cap), [2], "幾乎沒影響的一丟不掉 0.1");
});
T("連丟很多次：期望不超過原本，也不比原本少超過一次往下捨的量", () => {
  const r = lcg(77), cap = { one: 1e12, hall: 1e12 };
  for (let k = 0; k < 300; k++) {
    let p = 0.1 + r() / 2; const m = Math.floor(0.96 / p * 10) / 10, start = p * m, bets = [{ uid: "a", k: "first", p: 0, amt: 1000, m }];
    for (let n = 0; n < 20; n++) {
      const q = Math.min(0.9, Math.max(0.05, p * (0.8 + r() * 0.4))), next = G.casRaceReprice(bets, { first: [p], two: [p] }, { first: [q], two: [q] }, cap);
      if (!next) continue;
      Object.assign(bets[0], next[0]); p = q;
      assert.ok(p * bets[0].m <= start + 0.001 * p, "超過原本 " + p * bets[0].m + " > " + start);
      assert.ok(p * (bets[0].m + 0.1) > start - 1e-9, "少太多 " + p * bets[0].m + " < " + start);
    }
  }
});
T("跑的時候的話：很接近的那句講得出來；丟東西的那句有位子", () => {
  let close = 0, said = 0, got = 0, spoke = 0;
  for (let n = 0; n < 200; n++) {
    const w = make({ npcs: NPCS, seed: n + 1 });
    for (const x of NPCS) G.casRaceNpcSit(w.state, w.ctx, x, "a", at(n, 0));
    for (const s of [1, 21, 25, 41]) w.go("a", { act: "tick" }, at(n, s));
    const thrown = w.state.run && !w.state.run.order && w.go("b", { act: "throw", race: w.state.race, k: "banana", p: w.state.votes["npc:v-jie"].p }, at(n, 43)).ok;
    for (let s = 44.5; s < 40 + w.state.sec.run; s += 3.4) w.go("a", { act: "tick" }, startOf(n) + s * 1000);
    w.go("a", { act: "tick" }, at(n, 76));
    const run = w.state.say.filter(y => y.part === "run");
    assert.ok(run.length <= C.say.run);
    if (w.state.run.close) { close++; if (run.some(y => y.kind === "close")) said++; }
    if (thrown) { got++; if (run.some(y => G.RACE_SAY_LIVE.includes(y.kind))) spoke++; }
  }
  assert.ok(close > 20 && said / close > 0.6, "很接近 " + said + "／" + close);
  assert.ok(got > 50 && spoke / got > 0.5, "丟東西 " + spoke + "／" + got);
});
T("跑的時候亂丟很多場：錢守恆，每一次收下的每一注期望都沒變多", () => {
  const rnd = lcg(5), pick = n => Math.floor(rnd() * n);
  let ok = 0, no = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const w = running(seed, 100 + pick(20000), { npcs: NPCS }), before = money(w);
    for (let s = 40.2; s < 66; s += 1.1) {
      w.go("c", { act: "tick" }, at(0, s));
      if (w.state.settled || w.state.run.order) continue;
      const P0 = hitP(w), mine = w.state.bets.find(b => b.uid === "a"), was = mine.x === undefined ? mine.m : mine.x;
      const r = w.go(["b", "c"][pick(2)], { act: "throw", race: w.race, k: "banana", p: pick(5) }, at(0, s + 0.01));
      if (r.ok) { ok++; const a = w.state.bets.find(b => b.uid === "a"), x = a.x === undefined ? a.m : a.x; assert.ok(Math.abs(hitP(w) * x - P0 * was) < 1e-9 && hitP(w) * a.m <= P0 * was + 0.001); } else no++;
    }
    w.go("c", { act: "tick" }, at(0, 76));
    assert.strictEqual(money(w), before, "守恆 " + seed);
    assert.ok(w.state.bets.every(b => Math.abs(b.m * 10 - Math.round(b.m * 10)) < 1e-9));
  }
  assert.ok(ok > 40 && no > 0, ok + "／" + no);
});

const run = async () => {
for (const [name, fn] of tests) { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 6).join("\n    ")); } }
console.log(fail ? `佩佩賽跑那一場：${fail} 項沒過` : `佩佩賽跑那一場：${pass} 項都過`);
};
run().then(() => process.exit(fail ? 1 : 0));
