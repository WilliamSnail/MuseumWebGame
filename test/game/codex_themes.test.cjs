// 圖鑑主題頁（shared/core/codex_themes.js）
const assert = require("assert"), { load } = require("../load_shared.cjs");
const G = load(), J = x => JSON.parse(JSON.stringify(x));
let pass = 0; const T = (name, fn) => { fn(); pass++; };
const fresh = keys => { const P = G.newProfile("challenge"); keys.forEach(k => { P.pepes[k] = { n: 1 }; }); return P; };
const key = (l, r) => G.pepeKey(Object.assign({}, G.lookPages()[0].looks[0], l, { 稀有度: r || "普通" }));
const page = id => G.CODEX_THEMES.find(t => t.id === id), keys = (id, r) => page(id).looks.map(l => key(l, r));
T("10 頁，每頁 8 種不重複，都是牆上有的長相", () => {
  const wall = new Set(G.lookPages().flatMap(p => p.looks.map(G.lookKey)));
  assert.strictEqual(G.CODEX_THEMES.length, 10);
  G.CODEX_THEMES.forEach(t => { const ks = t.looks.map(G.lookKey); assert.strictEqual(new Set(ks).size, 8, t.id); ks.forEach(k => assert.ok(wall.has(k), t.id + " " + k)); });
});
T("舊收藏直接算；湊滿才領得到、只領一次；重讀存檔不重發", () => {
  const P = fresh(keys("open").slice(1)); assert.strictEqual(G.themePages(P)[0].n, 7); assert.ok(!G.themeClaim(P, "open").ok);
  P.pepes[keys("open")[0]] = { n: 1 }; const insp = P.insp, r = G.themeClaim(P, "open");
  assert.ok(r.ok); assert.strictEqual(P.insp, insp + 6); assert.strictEqual(r.events[0].cloth, G.NUM.hats.open ? 1 : 0); assert.strictEqual(r.events[0].done, 1);
  const Q = G.fixProfile(J(P), "challenge"); assert.ok(!G.themeClaim(Q, "open").ok); assert.ok(G.themePages(Q)[0].claimed);
});
T("要稀有的頁：只有普通的不算；自由模式領不到", () => {
  const P = fresh(keys("shine")); const s = G.themePages(P).find(p => p.id === "shine"); assert.strictEqual(s.n, 0); assert.ok(s.looks.every(l => l.plain));
  assert.strictEqual(G.themePages(fresh(keys("shine", "稀有"))).find(p => p.id === "shine").n, 8);
  const F = G.newProfile("free"); keys("open").forEach(k => { F.pepes[k] = { n: 1 }; }); assert.ok(!G.themeClaim(F, "open").ok);
});
console.log(`圖鑑主題頁：${pass} passed`);
