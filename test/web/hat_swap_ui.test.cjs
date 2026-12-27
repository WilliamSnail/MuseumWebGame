// 圖鑑換帽子的鈕（web/src/panels/ui_hatswap.js、cellar/crate_keep.js，決定 0231）：總開關沒開沒有鈕；正在地下的認得出來；換了帽子，上次的隊伍跟著改
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: () => any(), construct: () => any() }); // 載入畫面的檔
global.document = any(); global.window = global.window || any(); global.matchMedia = () => ({ matches: false, addEventListener() {} });
const box = {}; global.localStorage = { getItem: k => (k in box ? box[k] : null), setItem: (k, v) => { box[k] = String(v); }, removeItem: k => { delete box[k]; } };
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all(["web/src/panels/ui_hatswap.js", "web/src/rooms/cellar/crate_keep.js", "web/src/core/ui_core.js", "shared/core/config.js", "shared/core/logic.js", "shared/social/hatcraft.js", "shared/social/hatswap.js", "web/src/panels/hatswap_3d.js"].map(f => import("../../" + f))).then(([S, B, C, K, L, H, W, X]) => {
  C.setSave(L.newSave()); C.SAVE.profiles.challenge = L.newProfile("challenge"); C.useProfile("challenge");
  const P = C.P, make = hat => L.finishMake(P, { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: hat, 姿勢: "站著" }, { natural: 20 }).key, a = make("棒球帽");
  K.NUM.hats.open = false; T("總開關關著：沒有「換帽子」的鈕", () => assert.strictEqual(S.hatSwapButton(a, () => {}), null));
  K.NUM.hats.open = true;
  T("打開了才有；收藏裡沒有的那種沒有", () => { assert.ok(S.hatSwapButton(a, () => {})); assert.strictEqual(S.hatSwapButton("沒有這隻", () => {}), null); });
  T("走到壹半的那場：帶下去的不能換；算過的、昨天的不算", () => {
    const run = { id: "r1", sc: "x", crew: [{ key: a }], s: { units: [] } };
    assert.deepStrictEqual(B.keysBelow(), []); B.keepRun(run); assert.deepStrictEqual(B.keysBelow(), [a]);
    assert.strictEqual(W.swapList(P, a, { busy: B.keysBelow() }).ok, false);
    const k = Object.keys(box).find(x => x.startsWith("pm4_crate_run")); box[k] = JSON.stringify(Object.assign({}, run, { day: "2000-01-01" })); assert.deepStrictEqual(B.keysBelow(), []);
    B.keepRun(run); P.cellar = Object.assign({}, P.cellar, { paid: ["r1"] }); assert.deepStrictEqual(B.keysBelow(), []);
  });
  T("手作坊：同壹個樣子好幾種稀有度，先開最高、而且現在能換的；都不能換就最高的", () => {
    const k = ["普通", "稀有", "傳說級稀有"].map(r => { const x = L.pepeKey({ 稀有度: r, 心情: "傷心", 顏色: "綠", 帽子: "棒球帽", 姿勢: "站著" }); P.pepes[x] = { n: 1 }; return x; }), was = P.injured;
    assert.strictEqual(S.swapFirst(k), k[2]); P.injured = { [k[2]]: "2099-01-01" }; assert.strictEqual(S.swapFirst(k), k[1]);
    P.injured = Object.fromEntries(k.map(x => [x, "2099-01-01"])); assert.strictEqual(S.swapFirst(k), k[2]); P.injured = was; k.forEach(x => { delete P.pepes[x]; });
  });
  T("換了帽子：上次帶下去的隊伍跟著改，不會重複；沒帶過的不動", () => {
    H.hatAdd(P, "皇冠"); const r = W.swapHat(P, a, "皇冠", { busy: B.keysBelow() }); assert.ok(r.ok, r.reason); assert.ok(r.whole);
    box.pm4_crate_team = JSON.stringify([a, "別隻", r.key]); B.teamFollow(a, r.key); assert.deepStrictEqual(JSON.parse(box.pm4_crate_team), [r.key, "別隻"]);
    B.teamFollow("沒帶過", "x"); assert.deepStrictEqual(JSON.parse(box.pm4_crate_team), [r.key, "別隻"]);
  });
  T("換帽子的動畫：最多 1.5 秒；拿下來的更短；新的等舊的走了才掉下來；身上的整張轉一圈", () => {
    for (const off of [false, true]) for (const on of [false, true]) for (const turn of [false, true]) for (const home of [false, true]) { if (off && on && turn) continue; const p = X.hatPlan({ off, on, turn, home }); assert.ok(p.sec <= 1.5, JSON.stringify([off, on, turn, p])); assert.deepStrictEqual([p.off !== null, p.on !== null, p.turn !== null], [off, on, turn]); if (off || on || turn) assert.ok(p.land > 0 && p.land <= p.leave && p.leave < p.sec); }
    const both = X.hatPlan({ off: true, on: true }), bare = X.hatPlan({ off: true }); assert.ok(bare.sec < both.sec); assert.ok(both.on > both.off + 0.2); assert.ok(X.hatPlan({ off: true, turn: true }).turn > 0.3);
  });
  console.log(`hat_swap_ui.test：${n} 過，0 沒過`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
