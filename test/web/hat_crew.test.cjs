// 地下的隊員掛吊牌（web/src/rooms/cellar/crate_hats.js，決定 0231）：總開關沒開、試玩都沒有；滿的不掛；壞了的才有「修好」，修了真的扣素材
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: () => any(), construct: () => any() }); // 載入畫面的檔要有 document：給一個什麼都收的
global.document = any(); global.window = global.window || any(); global.matchMedia = () => ({ matches: false, addEventListener() {} });
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all(["web/src/rooms/cellar/crate_hats.js", "web/src/core/ui_core.js", "shared/core/config.js", "shared/core/logic.js", "shared/social/hatcraft.js"].map(f => import("../../" + f))).then(([S, C, K, L, H]) => {
  C.setSave(L.newSave()); C.SAVE.profiles.challenge = L.newProfile("challenge"); C.useProfile("challenge");
  const P = C.P, bag = P.story.bag;
  K.NUM.hats.open = false; T("總開關關著：沒有吊牌，兩個畫面照舊", () => assert.strictEqual(S.crateHats(false), null));
  K.NUM.hats.open = true;
  const make = (hat, d) => { const it = L.finishMake(P, { 稀有度: "普通", 心情: "開心", 顏色: "綠", 帽子: hat, 姿勢: "站著" }, { natural: 20, hat: H.hatAdd(P, hat).id }); P.hats.list.filter(x => x.on === it.key).forEach(x => { x.d = d; }); return it.key; };
  const full = make("皇冠", 100), low = make("紳士帽", 20), out = make("巫師帽", 0), t = S.crateHats(false), name = k => k;
  T("試玩：沒有吊牌", () => assert.strictEqual(S.crateHats(true), null));
  T("滿的不掛，其他的掛；空位不會壞掉", () => { assert.strictEqual(t.tag(full), null); assert.ok(t.tag(low)); assert.ok(t.tag(out)); assert.strictEqual(t.tag(null), null); assert.strictEqual(t.say("沒有這隻"), null); });
  T("快壞了、壞了才有那句話", () => { assert.strictEqual(t.say(full), null); assert.ok(t.say(low)); assert.ok(t.say(out)); });
  T("隊裡沒有壞的：沒有「修好」那條", () => { assert.strictEqual(t.fix([full, low], name, () => {}), null); assert.ok(t.fix([full, out], name, () => {})); });
  T("修好：扣 1 個帽布，回到滿的", () => { bag[H.HAT_MATS.cloth] = 2; const r = H.mendHats(P, [H.hatOf(P, out)], "cloth"); assert.ok(r.ok, r.reason); assert.strictEqual(H.hatHave(P).cloth, 1); assert.strictEqual(H.hatOf(P, out).d, 100); assert.strictEqual(t.fix([out], name, () => {}), null); });
  T("九頂的剩最後壹次：吊牌和那句話都寫字，不寫 1%（12-24）", () => {
    const cap = L.allOpts("帽子").find(H.isCapMat), key = make(cap, 1), row = P.hats.list.find(x => x.on === key), said = [], was = global.document;
    global.document = { createElement: () => any(), createTextNode: s => { said.push(String(s)); return any(); } };
    const say = f => { said.length = 0; f(); return said.join(""); };
    try {
      assert.ok(say(() => t.tag(low)).includes("20%"), "這條自己抓得到字"); assert.strictEqual(say(() => t.tag(key)), "1%", "沒有記 last 的照舊寫 %");
      row.last = 1; assert.strictEqual(say(() => t.tag(key)), "剩最後壹次"); assert.strictEqual(say(() => t.say(key)), "帽子剩最後壹次");
    } finally { global.document = was; }
  });
  console.log(`hat_crew.test：${n} 過，0 沒過`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
