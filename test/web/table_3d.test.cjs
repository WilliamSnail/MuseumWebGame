// 多人的立體牌桌（web/src/rooms/casino/blackjack_table_3d.js、casino_chip_moves.js）：真的跑那支程式，只有網頁元件和顯示卡是假的。
// 同桌 21 點 12-23 上線時漏了四件：有人離桌牌留在桌上、每次重畫整張桌子重做、沒有自己的位子會出錯、平面的底色蓋住立體按鍵。這裡都要擋住。
const { test } = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), { registerHooks } = require("node:module");
const ROOT = path.join(__dirname, "..", ".."), DIR = "../../web/src/rooms/casino/";

// ---------- 假的網頁元件：只認立體桌會用到的選法 ----------
const fits = (el, one) => { const tag = /^[a-z*]+/.exec(one), cls = [...one.matchAll(/\.([\w-]+)/g)].map(m => m[1]); return (!tag || tag[0] === "*" || tag[0] === el.tag) && cls.every(c => el.classList.contains(c)); };
function match(el, sel) {
  return sel.split(",").some(one => { const p = one.trim().replace(/\s*>\s*/g, " >").split(/\s+/), up = (e, i) => { if (i < 0) return true; const only = p[i + 1].startsWith(">"); for (let x = e.parent; x; x = x.parent) { if (fits(x, p[i].replace(">", "")) && up(x, i - 1)) return true; if (only) return false; } return false; }; return fits(el, p[p.length - 1].replace(">", "")) && up(el, p.length - 2); });
}
class El {
  constructor(tag, cls, box, kids = [], data = {}, text = "") { Object.assign(this, { tag, className: cls, box, dataset: data, text, parent: null, children: [], style: {}, disabled: false }); this.append(...kids); }
  get classList() { const all = () => this.className.split(/\s+/).filter(Boolean), set = l => { this.className = l.join(" "); }; return { contains: c => all().includes(c), add: (...c) => set([...new Set([...all(), ...c])]), remove: (...c) => set(all().filter(x => !c.includes(x))), toggle: (c, on) => set(on ? [...new Set([...all(), c])] : all().filter(x => x !== c)) }; }
  append(...l) { l.filter(Boolean).forEach(x => { x.parent = this; this.children.push(x); }); } prepend(x) { x.remove(); x.parent = this; this.children.unshift(x); } remove() { if (this.parent) this.parent.children = this.parent.children.filter(x => x !== this); this.parent = null; }
  get all() { return this.children.flatMap(x => [x, ...x.all]); } querySelectorAll(s) { return this.all.filter(x => match(x, s)); } querySelector(s) { return this.querySelectorAll(s)[0] || null; } closest(s) { for (let x = this; x; x = x.parent) if (match(x, s)) return x; return null; }
  contains(x) { return x === this || this.all.includes(x); } get isConnected() { let x = this; while (x.parent) x = x.parent; return x === page; } get textContent() { return this.text + this.children.map(x => x.textContent).join(""); } getAttribute() { return null; } setAttribute() {} addEventListener() {}
  getBoundingClientRect() { const [x, y, w, h] = this.box; return { left: x, top: y, width: w, height: h }; } get offsetWidth() { return this.box[2]; } get clientWidth() { return this.box[2]; } get clientHeight() { return this.box[3]; }
  getContext() { return new Proxy({}, { get: (_, k) => k === "createRadialGradient" ? () => ({ addColorStop() {} }) : k === "measureText" ? () => ({ width: 10 }) : () => {}, set: () => true }); }
}
const page = new El("body", "", [0, 0, 900, 480]);
// ---------- 假的顯示卡：時間自己往前推 ----------
let jobs = [], scene = null; // stage.seen：最後壹次畫的時候，還有幾枚籌碼在飛
const stage = { canvas: new El("canvas", "gl-table", [0, 0, 900, 480]), ren: { clear() {}, render: s => { scene = s; } }, view: null, w: 0, h: 0, size(w, h) { stage.w = w; stage.h = h; }, kick() { stage.seen = scene ? flying() : 0; }, wake() {}, live() {}, stopJobs() { jobs = []; }, run: (sec, fn) => ({ then(done) { jobs.push({ sec, fn, done, t: 0 }); return { then() {} }; } }) };
const pass = sec => { for (let left = sec; left > 0; left -= 0.05) for (const j of [...jobs]) { if (!jobs.includes(j)) continue; j.t = Math.min(1, j.t + 0.05 / j.sec); j.fn(j.t, j.t); if (j.t >= 1) { jobs = jobs.filter(x => x !== j); j.done(); } } };
Object.assign(globalThis, { innerWidth: 1366, fakeStage: () => stage, getComputedStyle: () => ({ fontFamily: "serif", getPropertyValue: () => "70" }), document: { hidden: false, createElement: t => new El(t, "", [0, 0, 1, 1]), addEventListener() {} }, ResizeObserver: class { observe() {} disconnect() {} }, MutationObserver: class { constructor(fn) { globalThis.changed = fn; } observe() {} disconnect() {} } });
registerHooks({ load(url, ctx, next) { const r = next(url, ctx); return url.endsWith("/fx/gl_stage.js") ? { ...r, source: String(r.source).replace('newStage("table")', "globalThis.fakeStage()") } : r; } });

// ---------- 擺壹張德州桌 ----------
const SPOT = { me: [330, 330], u1: [330, 40], u2: [80, 120], u3: [650, 120] };
const card = (name, x, y, w) => new El("div", "cas-card" + (name ? "" : " back"), [x, y, w, w * 1.4], [], {}, name);
const hand = (names, x, y, w) => new El("div", "cas-hand", [x, y, w * 2.2, w * 1.4], names.map((n, i) => card(n, x + i * w * 1.1, y, w)));
const heap = (chips, x, y, w = 60, data = {}) => new El("span", "seats-heap", [x, y, w, 46], [], { chips, ...data });
const seat = (uid, { cards = ["", ""], bet = [], chips = "0:5", cls = "" } = {}) => { const [x, y] = SPOT[uid], w = uid === "me" ? 60 : 40; return new El("div", "cas-seat " + (uid === "me" ? "me " : "") + cls, [x, y, 220, 100], [cards && hand(cards, x, y, w), chips != null && heap(chips, x + 140, y), new El("div", "seats-plate", [x, y + 60, 140, 40]), new El("span", "blackjack-ring", [x + 150, y + 60, 34, 34], bet.map(c => new El("i", "blackjack-disc c" + c, [0, 0, 9, 9])))].filter(Boolean), { uid }); };
const board = (names = []) => new El("div", "hd-board", [300, 190, 260, 70], [hand(names, 300, 190, 46)]);
const table = (seats, { round = "1.0", pot = "", more = [] } = {}) => { page.children = []; const el = new El("div", "seats cas-felt", [0, 0, 900, 480], [new El("div", "seats-felt", [20, 20, 860, 400]), new El("div", "seats-area", [0, 0, 900, 420], [...seats, board(more), heap(pot, 200, 190, 90, { heap: "pot" })])], { round }); page.append(el); return el; };
let V; const fresh = async () => { V = V || await import(DIR + "blackjack_table_3d.js"); V.tableDrawn(null); jobs = []; scene = null; };
const part = i => scene.children.filter(x => x.isGroup)[i], fixed = () => part(0), cards = () => part(2).children.length, flying = () => part(3).children.length; // 桌子本身、（圈和籌碼堆）、牌、在飛的籌碼
const many = g => g.children.reduce((n, m) => n + m.count, 0), heapsNow = () => part(1).children.filter(x => x.userData.chips).map(many); // 每堆幾枚

test("有人離桌：他的牌和手邊的籌碼都收走，下的注進底池", async () => {
  await fresh(); V.tableDrawn(table([seat("me", { cards: ["♠A", "♦A"] }), seat("u1", { bet: [0, 0] }), seat("u2", { bet: [1] })], { pot: "0:3" })); assert.strictEqual(cards(), 6);
  V.tableDrawn(table([seat("me", { cards: ["♠A", "♦A"] }), seat("u2", { bet: [1] })], { pot: "0:5" })); assert.ok(flying() >= 7, "他的 5 枚加下的 2 枚要動起來"); pass(3);
  assert.strictEqual(cards(), 4, "他的兩張牌要收掉"); assert.strictEqual(flying(), 0, "飛完要收乾淨"); assert.strictEqual(stage.seen, 0, "收掉以後要再畫壹次，不然畫面停在還沒收的那壹格（12-23 離桌的籌碼壹直留在桌上）"); assert.strictEqual(jobs.length, 0, "停著不能還在畫");
});
test("重畫的時候桌子不重做：大小沒變就留著，外框換新的也壹樣", async () => {
  await fresh(); const all = () => [seat("me", { cards: ["♠A", "♦A"] }), seat("u1")]; V.tableDrawn(table(all())); const cloth = fixed().children[0]; assert.ok(cloth);
  for (let i = 0; i < 5; i++) V.tableDrawn(table(all(), { round: "1." + i })); assert.ok(fixed().children[0] === cloth, "桌子重做了"); // 不能用 strictEqual：不壹樣的時候會想把整個立體物件印出來，卡住
});
test("沒有自己的位子：不出錯，坐下以後照樣畫", async () => {
  await fresh(); assert.doesNotThrow(() => V.tableDrawn(table([seat("u1")]))); assert.ok(!scene, "不知道牌要多大，先不要畫"); assert.doesNotThrow(() => V.tableDrawn(table([seat("u1"), seat("me", { cards: ["♠A", "♦A"] })]))); assert.strictEqual(cards(), 4);
});
test("立體按鍵上面沒有平面的底色：給按鈕上底色的樣式，要寫明是平面的才有（:not(.gl)）", () => {
  const dir = path.join(ROOT, "web/src/css/rooms/casino"); for (const f of fs.readdirSync(dir).filter(x => x.endsWith(".css"))) {
    const css = fs.readFileSync(path.join(dir, f), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
    for (const [, sel, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const one of sel.split(",")) if (/\.seats/.test(one) && /\.btn/.test(one) && !/:not\(\.gl\)/.test(one)) { const bg = /background(?:-color|-image)?:\s*([^;]+)/.exec(body); assert.ok(!bg || /^(none|transparent|#0000)\b/.test(bg[1].trim()), `${f}：${one.trim()} 有底色，會蓋住立體的按鍵`); }
  }
});
test("收底池：換輪才收，收到之前底池不先變多；贏家收走以後底池是空的", async () => {
  await fresh(); const me = o => seat("me", { cards: ["♠A", "♦A"], ...o }), pot = () => { const g = part(1).children.filter(x => x.userData.chips); return many(g[g.length - 1]); };
  V.tableDrawn(table([me({ bet: [0, 0] }), seat("u1", { bet: [0, 0] })], { round: "1.0", pot: "0:3" })); assert.strictEqual(pot(), 3);
  V.tableDrawn(table([me(), seat("u1")], { round: "1.1", pot: "0:7", more: ["♣8", "♥A", "♠3"] })); assert.strictEqual(flying(), 4); assert.strictEqual(pot(), 3, "還沒到，不先變多"); pass(0.1); V.tableDrawn(table([me(), seat("u1")], { round: "1.1", pot: "0:7", more: ["♣8", "♥A", "♠3"] })); assert.strictEqual(pot(), 3, "半路重畫也壹樣"); pass(3); assert.strictEqual(pot(), 7);
  V.tableDrawn(table([me({ chips: "0:9", cls: "win" }), seat("u1")], { round: "1.1", pot: "0:7", more: ["♣8", "♥A", "♠3"] })); assert.strictEqual(flying(), 7); assert.ok(heapsNow().includes(5), "贏家手邊的先不變多"); pass(3); assert.strictEqual(pot(), 0); assert.ok(heapsNow().includes(9)); assert.strictEqual(flying(), 0);
});
test("跳過、切到別的分頁：直接放好，不演", async () => {
  await fresh(); V.tableDrawn(table([seat("me", { bet: [0] }), seat("u1", { bet: [0] })], { round: "1.0", pot: "0:3" })); V.tableDrawn(table([seat("me"), seat("u1")], { round: "1.1", pot: "0:5" }), true); assert.strictEqual(flying(), 0); assert.ok(heapsNow().includes(5)); assert.strictEqual(jobs.length, 0);
  V.tableDrawn(table([seat("me", { bet: [0] }), seat("u1", { bet: [0] })], { round: "1.1", pot: "0:5" })); assert.strictEqual(flying(), 2); assert.strictEqual(stage.canvas.dataset.fly, "2"); V.tableDrawn(table([seat("me", { bet: [0] }), seat("u1", { bet: [0] })], { round: "1.1", pot: "0:5" }), true); assert.strictEqual(flying(), 0, "演到壹半跳過：馬上放好"); assert.strictEqual(stage.canvas.dataset.fly, "0");
});
test("收底池的時候桌子大小剛好變了（手機網址列收起來）：直接放好，不會卡住", async () => {
  await fresh(); V.tableDrawn(table([seat("me", { bet: [0] }), seat("u1", { bet: [0] })], { round: "1.0", pot: "0:3" })); const t = table([seat("me"), seat("u1")], { round: "1.1", pot: "0:5" }); t.box = [0, 0, 900, 540]; V.tableDrawn(t); assert.strictEqual(flying(), 0); assert.ok(heapsNow().includes(5)); assert.strictEqual(cards(), 4);
});
test("拉桿拉了，要帶的籌碼變高，桌子不用重畫", async () => {
  await fresh(); const mine = heap("1:4", 470, 330), s = new El("span", "seats-slide", [200, 440, 400, 30], [], { at: "0" }), t = table([seat("me", { cards: null, chips: null })]); t.querySelector(".me").append(mine); t.append(s); V.tableDrawn(t); assert.ok(heapsNow().includes(4)); const props = part(1).children.length;
  mine.dataset.chips = "1:9"; s.dataset.at = "0.8"; globalThis.changed([{ type: "attributes", attributeName: "data-chips", target: mine }, { type: "attributes", attributeName: "data-at", target: s }]); assert.ok(heapsNow().includes(9)); pass(1); assert.strictEqual(part(1).children.length, props); assert.strictEqual(jobs.length, 0);
});

// ---------- 比前後差在哪 ----------
const snap = (o = {}) => ({ on: true, round: "1.0", seats: ["me", "u-a", "u-b"], heaps: new Map([["pot", [[0, 3]]]]), bets: new Map(), win: [], ...o });
test("下注：只演多出來的那幾枚；同壹輪再加注不會先收走", async () => {
  const { chipMoves } = await import(DIR + "casino_chip_moves.js"); assert.deepStrictEqual(chipMoves(snap({ bets: new Map([["me", [0]]]) }), snap({ bets: new Map([["me", [0, 1, 1]]]) })), [{ kind: "bet", who: "me", chips: [1, 1], keep: 1 }]);
  assert.deepStrictEqual(chipMoves(snap({ bets: new Map([["me", [0, 1]]]) }), snap()), [], "加注拉到壹半又取消，不能算收進底池"); assert.deepStrictEqual(chipMoves(null, snap()), []);
});
test("最後壹個跟注完直接攤牌：先收進底池，再給贏家；平分就都給", async () => {
  const { chipMoves } = await import(DIR + "casino_chip_moves.js"), l = chipMoves(snap({ bets: new Map([["me", [0, 1]]]) }), snap({ win: ["me", "u-a"], heaps: new Map([["pot", []]]) })); assert.deepStrictEqual(l.map(x => x.kind), ["pot", "win"]); assert.deepStrictEqual(l[1].to, ["me", "u-a"]); assert.deepStrictEqual(l[1].chips, [[0, 4], [1, 1]]);
  assert.deepStrictEqual(chipMoves(snap({ win: ["me"], heaps: new Map([["pot", []]]) }), snap({ win: ["me"], heaps: new Map([["pot", []]]) })), [], "結算中重畫不會再演壹次");
});
test("坐下開桌：四疊盲注收走。21 點的桌子不歸這裡管", async () => {
  const { chipMoves } = await import(DIR + "casino_chip_moves.js"), lv = new Map([["lv0", [[0, 3]]], ["lv1", [[1, 6]]], ["me", [[1, 5]]]]); assert.deepStrictEqual(chipMoves(snap({ heaps: lv, seats: ["me"] }), snap({ seats: ["me"], heaps: new Map([["pot", []], ["me", [[1, 5]]]]) })).map(x => x.key), ["lv0", "lv1"]);
  assert.deepStrictEqual(chipMoves(snap({ on: false, bets: new Map([["me", [0]]]) }), snap({ on: false })), []);
});
test("籌碼堆忘了標是哪壹堆：還是每堆都看得到", async () => {
  await fresh(); const t = table([seat("me")]); [100, 200, 300].forEach((x, i) => t.append(heap("0:" + (i + 6), x, 100))); V.tableDrawn(t); for (const n of [6, 7, 8]) assert.ok(heapsNow().includes(n));
});
test("材質編好的程式：沒有人用了也留著，不會每次重畫都重編", async () => {
  const { keepPrograms } = await import("../../web/src/fx/gl_stage.js"); let drawn = 0; const a = { usedTimes: 1 }, b = { usedTimes: 2 }, ren = { info: { programs: null }, render() { drawn++; } };
  keepPrograms(ren); ren.render("場景", "鏡頭"); ren.info.programs = [a]; ren.render(); ren.render(); ren.info.programs.push(b); ren.render();
  assert.strictEqual(drawn, 4); assert.strictEqual(a.usedTimes, 2, "只多算壹次，不會越加越多"); assert.strictEqual(b.usedTimes, 3);
  assert.ok(--a.usedTimes > 0, "桌上的東西拆掉重做，three.js 減到 0 才會丟掉編好的");
});
test("three.js 還是用 usedTimes 決定要不要丟（升級後改了，上面那個就沒有用了）", () => {
  const src = fs.readFileSync(path.join(__dirname, "../../node_modules/three/src/renderers/webgl/WebGLPrograms.js"), "utf8"); assert.match(src, /if \( -- program\.usedTimes === 0 \)/); assert.match(src, /programs: programs/);
});
test("滑鼠在桌子上移動：桌子不跟著晃（翊文 12-24）", async () => {
  await fresh(); const t = table([seat("me")]), heard = []; const was = t.addEventListener; t.addEventListener = (on, fn) => { heard.push(on); if (was) was.call(t, on, fn); }; V.tableDrawn(t);
  assert.ok(heard.includes("input"), "拉桿還是要聽"); assert.ok(!heard.some(x => /^(pointer|mouse)move$/.test(x)), "桌子聽了滑鼠移動：" + heard.join("、"));
});
test("錢包的數字更新：只寫狀態列，不會印到桌上的籌碼堆（12-24 正式版）", () => {
  const src = fs.readFileSync(path.join(ROOT, "web/src/core/ui_core.js"), "utf8"), fn = /export (function drawChips\(\) \{[\s\S]*?\n\})/.exec(src); assert.ok(fn, "找不到 drawChips");
  const pile = heap("1:4", 100, 100), other = new El("span", "", [0, 0, 1, 1]), all = [pile, other]; let wrote = 0; for (const e of all) Object.defineProperty(e, "textContent", { set() { wrote++; } });
  new Function("UI", "$", "$$", "num", "casNum", "numBrief", "casExact", fn[1] + "; drawChips();")({ chips: 49890000, net: true }, () => null, () => all, String, String, String, String);
  assert.strictEqual(wrote, 0, "狀態列不在畫面上的時候，什麼都不該寫：桌上的籌碼堆也用 data-chips");
});
test("重新整理進賭場：「上次那壹手還沒打完」最後才說，桌上才看得到（12-24）", () => {
  const src = fs.readFileSync(path.join(ROOT, "web/src/rooms/casino/ui_casino.js"), "utf8"), at = s => { const i = src.indexOf(s); assert.ok(i > 0, "找不到：" + s); return i; };
  assert.ok(at("上次那壹手還沒打完") > at("say([pick(CAS_TEXT.hello)") && at("上次那壹手還沒打完") > at("say([yl.text])"), "桌上只看得到最後說的那句");
});
