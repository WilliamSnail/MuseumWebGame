// 手作坊「還沒拿到」的帽子（web/src/rooms/workshop/workshop_miss.js，決定 0284）：哪幾種列、只寫別處已經寫出來的拿法、這週有的排前面
const assert = require("assert");
const any = () => new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "length" ? 0 : k === Symbol.iterator ? [][Symbol.iterator] : any()), set: () => true, apply: () => any(), construct: () => any() }); // 載入畫面的檔要有 document：給一個什麼都收的
global.document = any(); global.window = global.window || any(); global.matchMedia = () => ({ matches: false, addEventListener() {} });
// ui_story.js 要打包工具才載得進來：換成「這週劇情沒有指定」，兌換所照平常的輪法
const STORY = [...require("fs").readFileSync(require("path").join(__dirname, "../../web/src/panels/ui_story.js"), "utf8").matchAll(/^export (?:async )?(?:function|const|let) (\w+)/gm)].map(m => m[1]);
require("node:module").registerHooks({ load: (url, ctx, next) => (url.endsWith("/panels/ui_story.js") ? { format: "module", shortCircuit: true, source: STORY.map(x => `export const ${x} = () => null;`).join("") } : next(url, ctx)) });
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all(["web/src/rooms/workshop/workshop_miss.js", "web/src/core/ui_core.js", "shared/core/config.js", "shared/core/logic.js", "shared/social/caps.js", "shared/core/shop.js", "shared/social/signin.js"].map(f => import("../../" + f))).then(([M, C, K, L, A, H, G]) => {
  C.setSave(L.newSave()); C.SAVE.profiles.challenge = L.newProfile("challenge"); C.useProfile("challenge");
  const P = C.P, all = K.LIMITED_ITEMS.filter(x => x.cat === "帽子"), kind = x => L.optOf("帽子", x.opt).limited, of = k => all.filter(x => kind(x) === k), names = all.map(x => x.opt);
  T("新玩家：鴨舌帽、簽到、兌換所、地下守門的都列；主題展、每週特展的不列", () => {
    for (const k of ["deed", "signin", "shop", "foe"]) { assert.ok(of(k).length, k); of(k).forEach(x => assert.ok(M.missOf(x.opt), x.opt)); }
    for (const k of ["show", "week"]) { assert.ok(of(k).length, k); of(k).forEach(x => assert.strictEqual(M.missOf(x.opt), null, x.opt)); }
    assert.strictEqual(M.missOf("皇冠"), null, "不是限定的"); assert.strictEqual(M.missOf("沒有"), null);
  });
  T("鴨舌帽：怎麼拿跟館友證「背包」同壹句，做到幾次也壹樣", () => {
    A.capNote(P, "sea"); const it = of("deed").find(x => x.deed === "sea"), m = M.missOf(it.opt); assert.deepStrictEqual([m.n, m.need], [1, K.NUM.caps.sea]);
    of("deed").forEach(x => assert.strictEqual(M.missOf(x.opt).how, A.capHow(x.id), x.opt));
  });
  T("兌換所、地下守門：沒有寫怎麼拿的，只寫是哪壹種，不多說", () => [...of("shop"), ...of("foe")].forEach(x => { const m = M.missOf(x.opt); assert.strictEqual(m.how, "", x.opt); assert.strictEqual(m.n, null); assert.ok(m.word.endsWith("限定")); assert.ok(!m.note || m.now, "沒有上架的不說哪壹週"); }));
  T("這週有：跟兌換所、簽到卡同壹份，八週都對，排在最前面", () => {
    for (let i = 0; i < 8; i++) {
      L.setNowClock(() => Date.parse("2026-12-28T10:00:00+08:00") + i * 7 * 864e5); const day = L.todayStr(), now = names.filter(x => (M.missOf(x) || {}).now).sort(), sign = G.weeklyItem(L.weekIndex(day));
      const want = H.shopOnSale(null, day).concat(sign ? sign.id : []).map(id => all.find(x => x.id === id)).filter(Boolean).map(x => x.opt).sort(); assert.deepStrictEqual(now, want, day);
      assert.deepStrictEqual(M.missSort(names).slice(0, now.length).sort(), now, day);
    }
    L.setNowClock(null);
  });
  T("拿到了就不在這壹組；全部拿到就空的", () => {
    const a = of("shop")[0].opt, was = M.missSort(names).length; P.unlocked.帽子.push(a); assert.strictEqual(M.missOf(a), null); assert.strictEqual(M.missSort(names).length, was - 1);
    names.forEach(x => { if (!P.unlocked.帽子.includes(x)) P.unlocked.帽子.push(x); }); assert.deepStrictEqual(M.missSort(names), []);
  });
  console.log(`hat_miss.test：${n} 過，0 沒過`); process.exit(0);
}).catch(e => { console.error(e); process.exit(1); });
