// 背景資料回來只換有變的地方（web/src/core/quiet_patch.js）：資料壹變，按鈕全部換新；外框（會捲的）留著
const assert = require("assert");
(async () => {
  const { shell, seal, patch, stamp, quietDraw } = await import("../../web/src/core/quiet_patch.js");
  // 夠用的假元素
  class N { constructor(tag, at) { this.nodeType = tag ? 1 : 3; this.tagName = tag; this.attributes = Object.entries(at || {}).map(([name, value]) => ({ name, value: String(value) })); this.childNodes = []; this.parentNode = null; this.className = (at && at.class) || ""; this.scrollTop = 0; this.scrollLeft = 0; this.open = false; }
    get nextSibling() { const c = this.parentNode && this.parentNode.childNodes; return (c && c[c.indexOf(this) + 1]) || null; }
    remove() { const c = this.parentNode.childNodes; c.splice(c.indexOf(this), 1); this.parentNode = null; }
    insertBefore(n, ref) { if (n.parentNode) n.remove(); const c = this.childNodes, i = ref ? c.indexOf(ref) : c.length; assert(i >= 0, "參考的位置要在裡面"); c.splice(i, 0, n); n.parentNode = this; }
    all() { return this.childNodes.flatMap(k => (k.nodeType === 1 ? [k, ...k.all()] : [])); }
    querySelectorAll(s) { return s === "*" ? this.all() : this.all().filter(x => x.tagName === s); }
    contains(n) { for (let x = n; x; x = x.parentNode) if (x === this) return true; return false; } }
  const el = (tag, at, ...kids) => { const e = new N(tag, at); kids.flat().forEach(k => { let n = k; if (!(k instanceof N)) { n = new N(null); n.nodeValue = String(k); } e.insertBefore(n, null); }); return e; };
  const text = n => (n.nodeType === 3 ? n.nodeValue : n.childNodes.map(text).join(""));
  // 銀行的樣子：標題、主區（外框）裡有清單欄（外框）和卡片、右欄
  const page = d => { const root = shell(el("section", { class: "screen " + (d.enter || "") + "bank " + (d.tab || "stock") }, el("header", {}, "淨值 ", d.net),
    shell(el("main", { class: "stage" }, shell(el("div", { class: "col" }, d.rows.map(x => el("button", { class: "row" }, x))), "list"), el("div", { class: "card" }, "卡 ", d.card)), "stage"), el("aside", {}, "帳戶")), "bank"); return seal(root, stamp(d.hidden)); };
  const base = { net: 1, rows: ["甲", "乙"], card: 5, hidden: { cash: 100 } };
  const cols = r => { const stage = r.childNodes.find(x => x.__shell === "stage"); return { stage, list: stage.childNodes.find(x => x.__shell === "list"), card: stage.childNodes[stage.childNodes.length - 1] }; };
  { const o = page(base), kids = o.all(), r = patch(o, page(base)); assert.deepStrictEqual([r.same, r.swapped], [true, 0]); assert(o.all().every((x, i) => x === kids[i]), "沒變就壹個元素都不動"); }
  { const o = page(base), a = cols(o), row = a.list.childNodes[0], r = patch(o, page({ ...base, card: 6 })); assert.strictEqual(r.swapped, 1, "只有卡片長得不壹樣、資料壹樣：只換卡片"); assert(cols(o).list.childNodes[0] === row); assert.strictEqual(text(cols(o).card), "卡 6"); }
  { const o = page(base), a = cols(o), row = a.list.childNodes[0]; a.list.scrollTop = 240; patch(o, page({ ...base, hidden: { cash: 90 } })); const b = cols(o); assert(b.list === a.list && b.stage === a.stage, "外框是同壹個，捲動不會斷"); assert.strictEqual(b.list.scrollTop, 240); assert(b.list.childNodes[0] !== row, "手上的錢變了，畫面看不出來，按鈕也要換新的"); }
  { const o = page(base); patch(o, page({ ...base, rows: ["新", "甲", "乙"], hidden: { cash: 100, n: 3 } })); assert.strictEqual(text(o), "淨值 1新甲乙卡 5帳戶", "多壹列，順序對"); patch(o, page({ ...base, rows: ["乙"], hidden: { cash: 100, n: 1 } })); assert.strictEqual(text(o), "淨值 1乙卡 5帳戶", "少兩列"); patch(o, page({ ...base, rows: [], hidden: 0 })); patch(o, page(base)); assert.strictEqual(text(o), "淨值 1甲乙卡 5帳戶", "清空再回來"); }
  { const o = page(base); assert.strictEqual(patch(o, page({ ...base, tab: "loan" })), null, "換了頁籤：最外面對不上，交給整頁換"); }
  { const o = page({ ...base, enter: "enter " }); assert.strictEqual(patch(o, page(base)).swapped, 0, "進場動畫的 class 不算有變"); }
  { const o = page(base), mood = el("div", { class: "mood" }, "光"); o.insertBefore(mood, null); patch(o, page({ ...base, net: 2 })); assert(o.childNodes.includes(mood), "別的程式放進來的東西留著"); assert.strictEqual(text(o), "淨值 2甲乙卡 5帳戶光"); }
  { const o = page(base), c = cols(o).card; c.attributes[0].value = "card sy"; c.childNodes[1].nodeValue = "9"; assert.strictEqual(patch(o, page(base)).swapped, 0, "畫好以後才改的（玩家按了加減），不算有變"); }
  { const mk = open => { const d = el("details", {}, "細節"); d.open = open; return seal(shell(el("section", {}, el("div", {}, d, open ? "" : "變了")), "x"), open); }, o = mk(true); patch(o, mk(false)); assert.strictEqual(o.querySelectorAll("details")[0].open, true, "點開的還是開著"); }
  // 鍵盤焦點：認哪壹顆，不認第幾個；價錢變了還認得；直接放在外框底下的也要還
  { const doc = global.document, focus = n => { global.document = { activeElement: n }; }; N.prototype.focus = function () { focus(this); }; N.prototype.getAttribute = function (k) { const a = this.attributes.find(x => x.name === k); return a ? a.value : null; };
    Object.defineProperty(N.prototype, "textContent", { configurable: true, get() { return text(this); } });
    const mk = (rows, d) => seal(shell(el("div", {}, el("ul", {}, rows.map(x => el("li", {}, el("button", {}, x)))), el("button", {}, "頁籤")), "x"), d), btn = (o, s) => o.querySelectorAll("button").find(b => text(b).startsWith(s)), on = () => text(global.document.activeElement);
    const o = mk(["甲 5", "乙 6", "丙 7"], 1); focus(btn(o, "丙")); patch(o, mk(["新 1", "甲 5", "乙 6", "丙 9"], 2)); assert.strictEqual(on(), "丙 9", "前面多壹項、價錢變了，焦點還在丙"); assert(o.contains(global.document.activeElement));
    focus(btn(o, "丙")); const was = global.document.activeElement; patch(o, mk(["甲 5"], 3)); assert(global.document.activeElement === was, "丙不見了就不還，不要還到別顆");
    focus(btn(o, "頁籤")); patch(o, mk(["甲 5"], 4)); assert(o.contains(global.document.activeElement) && on() === "頁籤", "直接放在外框底下的也還得回去");
    // 「取消」這種每壹筆都有的鈕：不能還到別筆（按 Enter 就取消錯單，12-23 審查找到）
    const pend = (rows, d) => seal(shell(el("div", {}, rows.map(([t, id]) => el("p", {}, el("b", {}, t), el("button", id ? { "data-id": id } : {}, "取消")))), "x"), d), at = (o, k) => o.querySelectorAll("button")[k];
    const lost = (a, b, k, why) => { const p = pend(a, 1), f = at(p, k); focus(f); patch(p, pend(b, 2)); assert(global.document.activeElement === f, why); };
    lost([["申購 100"], ["申購 300"]], [["申購 300"]], 0, "兩筆剩壹筆"); lost([["申購 100", "a"]], [["申購 300", "b"]], 0, "唯壹的那筆換成別筆：有單號就認得出來"); lost([["申購"]], [["贖回"]], 0, "沒單號的，旁邊的字變了"); lost([["申購 100", "a"]], [["申購 100", "b"]], 0, "字都壹樣，單號不同"); lost([["申購 100"], ["申購 100"]], [["申購 100"]], 1, "兩筆長得壹模壹樣");
    { const p = pend([["現價 5", "a"], ["現價 6", "b"]], 1); focus(at(p, 1)); patch(p, pend([["現價 7", "b"]], 2)); assert(at(p, 0) === global.document.activeElement, "有單號的：換了位置、價錢變了，還是認得"); }
    // 好幾顆同樣字的頁籤：顆數和旁邊的字都沒變才照順序還；旁邊連數字都要壹樣
    const two = (a, b, d) => seal(shell(el("div", {}, [a, b].filter(Boolean).map(t => el("p", {}, el("b", {}, t), el("button", {}, "經濟"), el("i", {}, String(d))))), "x"), d), pick = (a, b, k, side) => { const p = two(...a, 1), f = at(p, k); focus(f); const n = seal(shell(el("div", {}, b.map(t => el("p", {}, el("b", {}, t), el("button", { class: "新" }, "經濟"), el("i", {}, side)))), "x"), 2); patch(p, n); return global.document.activeElement === f ? "掉了" : at(p, k) === global.document.activeElement ? "還了" : "還錯顆"; };
    assert.strictEqual(pick(["側欄", "頁內"], ["側欄", "頁內"], 1, "1"), "還了", "兩顆同字、旁邊沒變"); assert.strictEqual(pick(["側欄", "頁內"], ["頁內", "側欄"], 1, "1"), "掉了", "換了順序"); assert.strictEqual(pick(["側欄", "頁內"], ["側欄", "頁內"], 1, "2"), "掉了", "旁邊的數字變了"); assert.strictEqual(pick(["側欄", "側欄"], ["側欄", "側欄"], 1, "1"), "掉了", "旁邊也壹模壹樣");
    global.document = doc; }
  // 外框自己的樣子變了：照名字配，捲動位置不會跑到別塊
  { const mk = (cls, x, d) => seal(shell(el("section", {}, x ? el("div", {}, "通知") : [], shell(el("div", { class: cls }, "清單"), "list"), el("div", { class: "card" }, "卡")), "p"), d), o = mk("a", true, 1); o.childNodes[1].scrollTop = 240; patch(o, mk("b", false, 2)); assert.deepStrictEqual(o.childNodes.map(n => n.scrollTop), [240, 0]); }
  // 先讀完捲動位置才動手換：壹邊拆壹邊讀，瀏覽器每拆壹層就重新排版，銀行壹次更新要 90 毫秒（12-23）
  { const o = page(base); let wrote = false, late = 0, reads = 0; for (const n of [o, ...o.all()]) { let y = n.scrollTop; Object.defineProperty(n, "scrollTop", { configurable: true, get() { reads++; if (wrote) late++; return y; }, set(v) { y = v; } }); const rm = n.remove; n.remove = function () { wrote = true; return rm.call(this); }; }
    patch(o, page({ ...base, hidden: { cash: 1 } })); assert(wrote && reads > 0, "有讀也有換"); assert.strictEqual(late, 0, "開始換了以後不能再讀舊畫面的位置"); }
  // 亂數做壹千組樹，連續換：內容要跟新的壹模壹樣
  { let s = 7; const R = n => (s = (s * 48271) % 2147483647) % n, tree = dep => shell(el("div", { class: "c" + R(2) }, Array.from({ length: R(5) }, () => (dep && R(3) === 0 ? tree(dep - 1) : R(4) === 0 ? "字" + R(3) : el("p", {}, "塊" + R(4))))), "n" + R(3)), show = n => (n.nodeType === 3 ? n.nodeValue : `<${n.attributes.map(a => a.value)}>` + n.childNodes.map(show).join("") + "</>");
    for (let k = 0; k < 1000; k++) { const top = () => seal(shell(el("main", {}, tree(2), tree(2), "尾"), "top"), R(3)); const o = top(); for (let j = 0; j < 4; j++) { const seed = s, want = show(top()); s = seed; patch(o, top()); assert.strictEqual(show(o), want, `第 ${k} 組第 ${j} 次`); } } }
  { const o = page(base); assert.strictEqual(patch(o, page(base)).swapped, 0); o.__sig = null; assert.strictEqual(patch(o, page(base)), null, "沒記過樣子的就整頁換"); }
  assert.notStrictEqual(stamp({ a: new Set([1]) }), stamp({ a: new Set([1, 2]) }), "Set 的內容要算"); assert.notStrictEqual(stamp(new Map([["a", 1]])), stamp(new Map([["a", 2]])), "Map 也是");
  assert.notStrictEqual(stamp([NaN]), stamp([null])); assert.notStrictEqual(stamp([undefined]), stamp([null])); { const loop = {}; loop.me = loop; assert.notStrictEqual(stamp(loop), stamp(loop), "寫不出來就每次都當成有變"); }
  // 背景重畫一次：按著、打字中都先不畫；畫得了才換，對不上就整頁換
  { const doc = global.document, win = global.window; let built = 0, mounted = 0, blur = null, again = 0; global.window = { scrollY: 0, scrollTo() {} }; global.document = { activeElement: null };
    const room = el("div", {}, page(base)), run = (o = {}) => quietDraw(room, Object.assign({ pressing: () => false, again: () => { again++; }, build: () => { built++; return page({ ...base, net: 9 }); }, mount: n => { mounted++; room.childNodes[0].remove(); room.insertBefore(n, null); } }, o)); Object.defineProperty(N.prototype, "firstElementChild", { configurable: true, get() { return this.childNodes.find(k => k.nodeType === 1) || null; } });
    assert.strictEqual(quietDraw(null, { pressing: () => false }), null); assert.strictEqual(run({ pressing: () => true }), null, "手指按著：先不畫"); assert.strictEqual(built, 0);
    const box = new N("INPUT"); room.childNodes[0].insertBefore(box, null); box.addEventListener = (n, f) => { blur = n === "blur" && f; }; global.document = { activeElement: box }; assert.strictEqual(run(), null, "打字中：先不畫"); assert.strictEqual(built, 0); blur(); assert.strictEqual(again, 1, "離開輸入框再畫"); global.document = { activeElement: null };
    const r = run(); assert(r.patched && r.patched.swapped > 0 && mounted === 0 && /淨值 9/.test(text(room)), "只換有變的"); const full = run({ build: () => page({ ...base, tab: "loan" }) }); assert.strictEqual(full.patched, null); assert.strictEqual(mounted, 1, "換了頁籤：整頁換"); global.document = doc; global.window = win; }
  console.log("quiet_patch ok");
})().catch(e => { console.error(e); process.exit(1); });
