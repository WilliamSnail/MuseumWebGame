// 找 NPC 一起下地下收藏庫（決定 0149）：node test/coop/coop_npc.test.cjs（npm test 也會跑）
// 誰邀得動、答應率、禮物的錢（守恆）、座位、他的數字和帶的佩佩、趟結束後的理智和「壹起下去」紀錄。他在地圖上怎麼走、怎麼打：test/cellar/。
const assert = require("assert");
const { load } = require("../load_shared.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { const G = load({ __realMoney: true }); try { fn(G); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 4).join("\n    ")); } };
const J = x => JSON.parse(JSON.stringify(x));
const D = "2026-11-21", DATE = "2026-11-08", SEC = "test-secret";
const mkHouse = G => G.casHouseFix(G.casHouseNew(), D).house;
// 找一個「有旅客在館」的時間
function findNow(G, house) {
  const list = G.NPC_ROSTER, counters = G.npcCounters(house.npcc), t0 = G.npcDayStartMs(D);
  for (let m = 0; m < 1440; m += 5) { const l = G.npcCoopInvitable(house, D, t0 + m * 60000, SEC, list, counters, "u1"); if (l.length) return { now: t0 + m * 60000, list: l }; }
  return null;
}

T("名單：cellar 欄位的才邀得動，劇情角色（t-）一個都沒有", G => {
  const ok = G.NPC_ROSTER.filter(n => G.npcCoopOk(n, D)).map(n => n.id).sort();
  const dir = require("path").join(__dirname, "../../content/npc"), want = require("fs").readdirSync(dir).map(f => JSON.parse(require("fs").readFileSync(require("path").join(dir, f), "utf8"))).filter(n => n.kind !== "trace" && n.cellar && (!n.cellar.from || n.cellar.from <= D)).map(n => n.id).sort(); // 照旅客檔算，加人不用改這裡
  assert.ok(want.length > 0); assert.strictEqual(ok.join(), want.join()); assert.ok(!ok.includes("c-first"), "沒有人見過他，不能陪人下去（決定 0217）"); assert.ok(ok.every(id => !id.startsWith("t-")));
  assert.ok(["v-lantern", "v-ke", "c-guardday"].every(id => ok.includes(id)) && !ok.includes("v-scale") && !ok.includes("c-postman") && !ok.includes("v-qian"));
});
T("邀得動的人：在館裡、理智夠、今天陪的趟數沒滿；理智低、陪滿的不在名單", G => {
  const house = mkHouse(G), f = findNow(G, house); assert.ok(f, "一天裡總有人在");
  assert.ok(f.list.every(x => G.npcCoopOk(G.NPC_ROSTER.find(n => n.id === x.id), D)));
  const id = f.list[0].id, list = G.NPC_ROSTER, counters = G.npcCounters(house.npcc);
  house.npcw = { san: { [id]: G.NUM.casino.coopNpc.minSan - 1 } };
  assert.ok(!G.npcCoopInvitable(house, D, f.now, SEC, list, counters, "u1").some(x => x.id === id), "理智低不邀");
  house.npcw.san[id] = 70; const n = G.NPC_ROSTER.find(x => x.id === id);
  for (let i = 0; i < G.NUM.casino.coopNpc.perDay; i++) { G.npcCoopAccept(house, D, n, "p" + i, "u1", f.now); G.npcCoopFree(house, id); }
  assert.ok(!G.npcCoopInvitable(house, D, f.now, SEC, list, counters, "u1").some(x => x.id === id), "今天陪滿了不邀");
});
T("答應率：base ＋ route.cellar × routeP ＋ 禮物 giftP，夾 5～95", G => {
  const C = G.NUM.casino.coopNpc, n = G.NPC_ROSTER.find(x => x.id === "v-lantern");
  assert.strictEqual(G.npcCoopChance(n, false), Math.min(95, C.baseP + n.route.cellar * C.routeP));
  assert.strictEqual(G.npcCoopChance(n, true), Math.min(95, C.baseP + n.route.cellar * C.routeP + C.giftP));
  assert.ok(G.npcCoopChance({ route: {} }, false) >= 5);
});
T("禮物：玩家 → 已知世界，守恆，來源 npcGift", G => {
  const house = mkHouse(G), w = G.casWalletFix(G.casWalletNew(), D); w.chips = 100000;
  const snap = () => G.casBookSnap([w], house, 0, D), op = G.casBookOpening(snap());
  const got = G.npcCoopGift(w, house);
  assert.strictEqual(got, G.NUM.casino.coopNpc.gift); assert.strictEqual(w.chips, 100000 - got);
  assert.strictEqual(house.led.world.npcGift, got); assert.strictEqual(G.casBookGap(snap(), op), 0);
});
T("拒絕後同一位館友要等；被問次數會讓種子不同", G => {
  const house = mkHouse(G); G.npcCoopCool(house, D, "u1", "v-ke", 1000);
  assert.ok(G.npcCoopCoolLeft(house, D, "u1", "v-ke", 1000) > 0); assert.strictEqual(G.npcCoopCoolLeft(house, D, "u2", "v-ke", 1000), 0);
  assert.strictEqual(G.npcCoopCoolLeft(house, D, "u1", "v-ke", 1000 + G.NUM.casino.coopNpc.coolMs + 1), 0);
  assert.notStrictEqual(G.npcCoopRoll(SEC, D, "u1", "v-ke", 0), G.npcCoopRoll(SEC, D, "u1", "v-ke", 1));
});
T("隊伍：NPC 掛在 npcs、人加 NPC 不超過 4、最多 maxNpc、只有地下的隊伍能帶、請走", G => {
  const p = G.newParty({ pid: "p1", kind: "board", leader: "a", leaderNick: "甲", now: 1 }), info = { npc: "v-ke", name: "老柯", role: "carry", style: "careful" }, max = G.NUM.casino.coopNpc.maxNpc;
  assert.ok(G.partyNpcAdd(p, "a", info, max).ok); assert.ok(!G.partyNpcAdd(p, "a", info, max).ok, "不重複");
  assert.ok(!G.partyNpcAdd(p, "a", { npc: "v-photo", name: "阿岸" }, 1).ok, "超過 maxNpc");
  assert.ok(G.partyNpcRemove(p, "v-ke").ok); assert.ok(!G.partyNpcRemove(p, "v-ke").ok);
  const q = G.newParty({ pid: "p2", kind: "fusion", leader: "a", leaderNick: "甲", now: 1 }); assert.ok(!G.partyNpcAdd(q, "a", info, max).ok, "壹起融合不能帶旅客");
  assert.deepStrictEqual(J(G.fixParty({ pid: "x", kind: "board", members: {}, phase: "lobby" }).npcs), {});
});

// ---------- 他的數字、帶的佩佩 ----------
T("旅客的 P 是現做的：理智是他現在的、專長那一項高、帶一隻稀有的俄國8+9，同一位每次都一樣", G => {
  for (const [role, sk, n] of [["carry", "手工藝", 90], ["lead", "偵查", 60], ["calm", "說服", 70]]) { const P = G.coopNpcP({ npc: "v-ke", role }, 1, 61.6, DATE); assert.strictEqual(P.skills[sk], n); assert.strictEqual(P.sanity, 62); assert.strictEqual(P.insp, 0); assert.deepStrictEqual(Object.keys(P.pepes), [G.coopNpcKey("v-ke")]); }
  const seen = new Set(G.NPC_ROSTER.map(n => G.coopNpcKey(n.id))); assert.strictEqual(seen.size, 2, "兩隻其中壹隻"); seen.forEach(k => { const p = G.fromKey(k); assert.strictEqual(p.稀有度 + p.心情, "稀有俄國8+9"); });
});
T("趟結束後：NPC 的理智寫回、記壹次壹起下去（全館同壹份）、從隊裡拿掉；等級照 ties", G => {
  const house = mkHouse(G), C = G.NUM.casino.coopNpc;
  house.npcCoop = { day: D, by: { "v-ke": { n: 1, ask: 1 } }, at: { "v-ke": { pid: "p", host: "a", since: 1, until: 99999999999999 } }, cool: {} };
  assert.strictEqual(G.npcCoopDone(house, D, "v-ke", 61.6), 1);
  assert.strictEqual(G.nwSan(house, "v-ke"), 62); assert.ok(!house.npcCoop.at["v-ke"]);
  assert.strictEqual(G.npcTieLevel(house, "v-ke"), 0);
  for (let i = 1; i < C.ties[0]; i++) G.npcCoopDone(house, D, "v-ke", 70);
  assert.strictEqual(G.npcTieLevel(house, "v-ke"), 1); assert.strictEqual(house.npcTies["v-ke"].n, C.ties[0]);
});
T("每日任務 withNpc：40 分、靠「做過了」；P.cellar.coopNpc 是今天才算", G => {
  const P = G.newProfile("challenge"); G.ensureDay(P, "2026-11-23");
  assert.ok(G.STORY_TASKS.withNpc && G.STORY_TASKS.withNpc.act && G.STORY_TASKS.withNpc.pts === 40);
  G.storyAct(P, "withNpc", "2026-11-23"); assert.ok(G.storyState(P).acts["2026-11-23"].withNpc);
});
// ---------- 審查修正（11-21） ----------
T("審查 1：旅客也佔座位——3 位旅客＋1 真人，第 2 位館友加不進來", G => {
  const p = G.newParty({ pid: "p1", kind: "board", leader: "a", leaderNick: "甲", now: 1 });
  ["v-ke", "v-photo", "v-poet"].forEach(id => assert.ok(G.partyNpcAdd(p, "a", { npc: id, name: id }, 3).ok));
  assert.ok(!G.partyJoin(p, "b", "乙", 2).ok, "座位滿了，旅客也算");
  G.partyNpcRemove(p, "v-poet"); assert.ok(G.partyJoin(p, "b", "乙", 3).ok);
});
T("審查 1、3 備援：出發時人加旅客超過 4，canStartParty 擋下並說原因", G => {
  const p = G.newParty({ pid: "p1", kind: "board", leader: "a", leaderNick: "甲", now: 1 });
  G.partyJoin(p, "b", "乙", 2); Object.values(p.members).forEach(m => { m.ready = true; m.pick = ["k"]; });
  p.npcs = { "v-ke": { name: "a" }, "v-photo": { name: "b" }, "v-poet": { name: "c" } }; // 繞過 partyNpcAdd 的壞資料
  assert.ok(!G.canStartParty(p, "a").ok && /座位/.test(G.canStartParty(p, "a").reason));
  delete p.npcs["v-poet"]; assert.ok(G.canStartParty(p, "a").ok);
});
T("三位常客邀去地下大多會答應（翊文 12-25）：跟牌桌同一格，送禮、好感度都不影響；別的旅客照舊", G => {
  const S = G.NUM.casino.npcCas, C = G.NUM.casino.coopNpc;
  for (const id of ["v-jie", "v-wei", "v-bin"]) { const n = G.NPC_ROSTER.find(x => x.id === id); assert.strictEqual(G.npcCoopChance(n, false), S.surePct, id); assert.strictEqual(G.npcCoopChance(n, true, -50), S.surePct, id); }
  const o = G.NPC_ROSTER.find(x => x.id === "v-ke"); assert.strictEqual(G.npcCoopChance(o, false), Math.max(5, Math.min(95, Math.round(C.baseP + (o.route.cellar || 0) * C.routeP))));
});
T("三位常客邀下地下被拒絕也能馬上再邀：不記冷卻，以前記著的也不算；別的旅客照舊要等", G => {
  const house = mkHouse(G), t = 1e12;
  G.npcCoopCool(house, D, "u1", "v-jie", t); assert.strictEqual(G.npcCoopCoolLeft(house, D, "u1", "v-jie", t + 1), 0); house.npcCoop.cool["u1|v-wei"] = t + 9e9; assert.strictEqual(G.npcCoopCoolLeft(house, D, "u1", "v-wei", t), 0);
  G.npcCoopCool(house, D, "u1", "v-ke", t); assert.strictEqual(G.npcCoopCoolLeft(house, D, "u1", "v-ke", t), G.NUM.casino.coopNpc.coolMs);
});
T("審查 2：出發時確認他還留給這一隊——被別隊請走就不行；沒人留（被清掉）就重新留給這一隊", G => {
  const house = mkHouse(G), n = G.NPC_ROSTER.find(x => x.id === "v-ke"), t = 1e12, C = G.NUM.casino.coopNpc;
  G.npcCoopAccept(house, D, n, "pA", "u1", t);
  assert.ok(G.npcCoopHold(house, D, "v-ke", "pA", "u1", t + 3600000), "過期了、但還沒別隊拿走：自己的，重新計時");
  G.npcCoopGiftMark(house, D, "v-ke"); G.npcCoopHold(house, D, "v-ke", "pA", "u1", t + 3600000); assert.ok(G.npcCoopGifted(house, D, "v-ke"), "帶過心意：重新計時不能弄丟");
  assert.strictEqual(house.npcCoop.at["v-ke"].until, t + 3600000 + C.stayMin * 60000);
  G.npcCoopFree(house, "v-ke"); G.npcCoopAccept(house, D, n, "pB", "u2", t + 4000000);
  assert.ok(!G.npcCoopHold(house, D, "v-ke", "pA", "u1", t + 4000001), "別隊已經請走");
  assert.strictEqual(house.npcCoop.at["v-ke"].pid, "pB", "不動別隊的");
  G.npcCoopFree(house, "v-ke"); assert.ok(G.npcCoopHold(house, D, "v-ke", "pA", "u1", t + 5000000)); assert.strictEqual(house.npcCoop.at["v-ke"].pid, "pA");
});
T("審查 4：旅客這一趟受傷的佩佩，每一步重做 P 時還是受傷（不能上場）", G => {
  const info = { npc: "v-ke", role: "carry" }, key = G.coopNpcKey("v-ke");
  assert.ok(!G.coopNpcP(info, 1, 70, DATE).injured[key], "沒傷");
  assert.ok(G.coopNpcP(info, 1, 70, DATE, [key]).injured[key], "有傷");
});

T("退回：沒出發就走了（請走、解散）趟數退壹不低於 0、不動別隊的；昨天留的不退今天的", G => {
  const house = mkHouse(G), n = G.NPC_ROSTER.find(x => x.id === "v-ke"), t = G.npcDayStartMs(D) + 3600000;
  G.npcCoopAccept(house, D, n, "pA", "u1", t); assert.strictEqual(house.npcCoop.by["v-ke"].n, 1);
  assert.ok(!G.npcCoopRefund(house, D, "v-ke", "pB"), "別隊的不退"); assert.strictEqual(house.npcCoop.by["v-ke"].n, 1);
  assert.ok(G.npcCoopRefund(house, D, "v-ke", "pA")); assert.strictEqual(house.npcCoop.by["v-ke"].n, 0); assert.ok(!house.npcCoop.at["v-ke"]);
  assert.ok(!G.npcCoopRefund(house, D, "v-ke", "pA"), "已經放走，不會退兩次"); assert.strictEqual(house.npcCoop.by["v-ke"].n, 0);
  G.npcCoopAccept(house, D, n, "pA", "u1", G.npcDayStartMs(D) - 1000); G.npcCoopAccept(house, D, n, "pA", "u1", t); house.npcCoop.at["v-ke"].since = G.npcDayStartMs(D) - 1000;
  const n0 = house.npcCoop.by["v-ke"].n; G.npcCoopRefund(house, D, "v-ke"); assert.strictEqual(house.npcCoop.by["v-ke"].n, n0, "昨天留的不退");
});
console.log(fail ? `找 NPC 下地下：${fail} 項沒過` : `找 NPC 下地下：${pass} 項都過`); process.exit(fail ? 1 : 0);
