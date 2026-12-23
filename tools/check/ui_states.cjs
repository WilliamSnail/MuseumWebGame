// 「玩到一半」的畫面清單（給 ui_reach 量按鈕）：要加新狀態，就在 STATES 加一行 { id（網址 # 後面）, q（網址參數）, as（名字）, js（畫好以後先跑的那一段） }。
// 不用登入、不用模擬器：靠假伺服器（web/src/core/mock_net.js；?mock&play=1 是 mock/play_mock.js 的 21 點、轉盤、大禮包、餐車，?mock&holdem=… 是德州）。
// js 裡要按的東西一律用下面的 tap／byText／until：等不到就 throw，不可以默默量到別的畫面。最後用 until 寫一句「真的到了這個狀態」的條件。
const J = JSON.stringify;
const HELP = `const Z = ms => new Promise(r => setTimeout(r, ms));
  const seen = e => e.getBoundingClientRect().width > 0 && !e.disabled;
  const until = async (f, what) => { for (let i = 0; i < 60; i++) { const v = f(); if (v) return v; await Z(200); } throw new Error("等了 12 秒還沒有 " + what); };
  const tap = async (q, what) => { (await until(() => [...document.querySelectorAll(q)].find(seen), what || q)).click(); await Z(300); };
  const byText = async (q, re, what) => { (await until(() => [...document.querySelectorAll(q)].find(e => seen(e) && re.test(e.textContent.trim())), what || String(re))).click(); await Z(300); };
  const has = (q, re) => [...document.querySelectorAll(q)].some(e => e.getBoundingClientRect().width > 0 && (!re || re.test(e.textContent)));
  const type = async (q, v) => { const e = await until(() => [...document.querySelectorAll(q)].find(seen), q); e.value = String(v); e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); await Z(300); };`;
const run = (...lines) => `(async () => { ${HELP}\n${lines.join("\n")} })()`;
const ok = (cond, what) => `await until(() => ${cond}, ${J(what)});`;

// 打怪：開好時可能還在演上一回合的結算，按「跳過」，等到出招的鈕回來
const FOUGHT = run(`await Z(1500);`, `if ([...document.querySelectorAll(".nb-coop button")].some(b => seen(b) && /^跳過/.test(b.textContent.trim()))) await byText(".nb-coop button", /^跳過/);`, ok(`has(".nb-coop button", /推/) && !has(".nb-coop button", /^跳過/)`, "出招的鈕"));

// ---------- 賭場 ----------
const DEAL = [`await type("input[aria-label='下注的籌碼']", 1000);`, `await byText("button", /^發牌/);`];
const MINE = ok(`has("button", /^停牌/)`, "輪到我（停牌鈕）");
const WHEEL = [`await byText(".bj button", /^轉盤/);`, `await tap(".wh-colors .sb-opt", "顏色的押法");`, ok(`has(".sb-opt.on")`, "押下去了")];
const PLAY = "mock&play=1";
const SHOW = q => `document.querySelector(${J(q)}).scrollIntoView({ block: "center" });`; // 捲到這個狀態看得到的地方（照圖用）

// ---------- 銀行 ----------
const TAB = t => `await byText("[role=tab], .bank-tabs button, button", ${t}, "分頁");`;
const MODAL = (re, what) => ok(`has(".mini-layer, [aria-modal=true], .nb-layer", ${re})`, what);
const FUND = [`await byText("button", /佩佩館藏成長基金/);`, `await type(".bk-in, input[inputmode=numeric]", 1000000);`];

const STATES = [
  { id: "casino:德州", q: "mock&holdem=play", as: "casino:德州+輪到我", js: run(ok(`has("button", /^蓋牌/) && has("button", /^加注/)`, "輪到我的下注鈕")) },
  { id: "casino:德州", q: "mock&holdem=play", as: "casino:德州+按了加注", js: run(`await byText("button", /^加注/);`, ok(`has("input[type=range]")`, "加注的拉桿")) },
  { id: "casino:德州", q: "mock&holdem=other", as: "casino:德州+別人的回合", js: run(ok(`has(".nb-casino", /老K/) && !has("button", /^蓋牌/)`, "別人的回合")) },
  { id: "casino:德州", q: "mock&holdem=over", as: "casino:德州+攤牌", js: run(ok(`has(".nb-casino", /三條/)`, "攤牌的牌型")) },
  { id: "casino", q: PLAY, as: "casino:21點+輪到我", js: run(...DEAL, MINE) },
  { id: "casino", q: PLAY, as: "casino:21點+結算", js: run(...DEAL, MINE, `await byText("button", /^停牌/);`, ok(`has(".cas-result")`, "21 點結果")) },
  { id: "casino", q: PLAY, as: "casino:轉盤+下注中", js: run(...WHEEL, SHOW(".sb-bar")) },
  { id: "casino", q: PLAY, as: "casino:轉盤+轉完", js: run(...WHEEL, `await byText(".sb-go button", /^轉/, "轉的鈕");`, `await Z(9000);`, ok(`has(".sb-res")`, "轉盤結果"), SHOW(".sb-res")) },
  { id: "casino:餐車", q: PLAY, as: "casino:餐車+按了買", js: run(`await byText("button", /^買/);`, ok(`has(".cas-chips", /999/)`, "扣了錢")) },
  { id: "casino:大禮包", q: PLAY, as: "casino:大禮包+開完", js: run(`await byText("button", /^開壹包/);`, ok(`has(".cas-packs li")`, "剛剛開到的"), SHOW(".cas-packs")) },
  // ---------- 銀行：確認窗、掛單、申購 ----------
  { id: "bank:股票", q: "mock", as: "bank:股票+買進確認", js: run(`await type(".bank-sv-n", 10);`, `await byText("button", /^▲ 買進/);`, MODAL("/確認買進/", "買進確認窗")) },
  { id: "bank:股票:sell", q: "mock", as: "bank:股票+賣出確認", js: run(`await byText("button", /^賣出 [0-9,.]+ 股$/);`, MODAL("/確認賣出/", "賣出確認窗")) },
  { id: "bank:股票", q: "mock", as: "bank:股票+掛單", js: run(TAB("/^掛單/"), ok(`has("button", /^限價買/)`, "掛單的表單")) },
  { id: "bank:基金", q: "mock", as: "bank:基金+申購小視窗", js: run(...FUND, `await byText("button", /^申購 /, "申購 金額");`, MODAL("/確認/", "申購小視窗")) },
  // ---------- 大廳：邀請卡 ----------
  { id: "lobby", q: "mock", as: "lobby+邀請卡", js: run(`const u = await import("/src/panels/ui_party.js"); u.inviteCard({ t: "invited", iid: "mock-inv", kind: "board", from: { id: "u-fu", nick: "阿福" }, expires: Date.now() + 90000 });`, ok(`has(".inv-card", /阿福/)`, "邀請卡")) },
  // ---------- 打怪、地圖、地下 ----------
  { id: "fight:p2", as: "fight+第二階段", js: FOUGHT },
  { id: "fight:solo", as: "fight+壹個人", js: FOUGHT },
  { id: "route", as: "route+選了壹個點", js: run(`await tap(".nb-coop [class*=node]:not([disabled]), .nb-coop [class*=route] button", "能走的點");`, ok(`has(".nb-coop button", /走這裡/)`, "走這裡")) },
  { id: "crate:board", as: "crate:board+結果卡", js: run(`const B = await until(() => window.__board && !window.__board.busy && window.__board, "棋盤");`, `await Z(2500);`, `const s = JSON.parse(JSON.stringify(B.s)); s.over = "win"; s.how = "find"; B.s = s; B.finish();`, ok(`has(".crate-res")`, "結果卡")) },
];

module.exports = { STATES };
