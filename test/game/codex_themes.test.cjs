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
T("十頁全領：進賭場拿到稱號「策展助理」，只拿一次", () => {
  const P = fresh(G.CODEX_THEMES.flatMap(t => keys(t.id, t.rare ? "稀有" : "普通"))), w = G.casWalletNew();
  G.CODEX_THEMES.slice(1).forEach(t => assert.ok(G.themeClaim(P, t.id).ok, t.id));
  assert.ok(!G.casThemeAch(w, P, "2026-12-25").some(a => a.id === "curator_aide"));
  G.themeClaim(P, "open"); assert.ok(G.casThemeAch(w, P, "2026-12-25").some(a => a.id === "curator_aide")); assert.strictEqual(G.casThemeAch(w, P, "2026-12-26").length, 0);
});
T("從《圖鑑之外》或換完帽子回來：停在主題頁也先給牆；自己按「主題」照樣過得去", () => {
  assert.strictEqual(G.codexViewOf("theme", {}), "theme");
  assert.strictEqual(G.codexViewOf("theme", { beyond: true }), "all");
  assert.strictEqual(G.codexViewOf("theme", { at: "普通|開心|紅|沒有|站著|沒有|沒有" }), "all");
  assert.strictEqual(G.codexViewOf(undefined, {}), "all");
  const params = { tab: "pepe", beyond: true }; delete params.beyond; delete params.at; // 按鈕做的事
  assert.strictEqual(G.codexViewOf("theme", params), "theme");
});
T("自由模式：湊滿也沒有領獎鈕、領不到", () => {
  const P = fresh(G.CODEX_THEMES.flatMap(t => keys(t.id, t.rare ? "稀有" : "普通")));
  assert.ok(G.themePages(P).every(p => p.full && p.ready));
  P.mode = "free"; assert.ok(G.isFree(P));
  assert.ok(G.themePages(P).every(p => p.full && !p.ready));
  assert.ok(!G.themeClaim(P, G.CODEX_THEMES[0].id).ok);
});
console.log(`圖鑑主題頁：${pass} passed`);
