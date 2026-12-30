// npm run ui:check（tools/check/ui_check.cjs）的測試：不開瀏覽器，只確認清單、量測程式、報告整理沒壞，而且有寫進 AGENTS.md。
// 真的開瀏覽器要跑 npm run ui:check（太慢，不放進 npm test）。
const assert = require("assert"), fs = require("fs"), path = require("path");
const U = require("../../tools/check/ui_check.cjs");
const ROOT = path.join(__dirname, "..", "..");

assert.ok(U.SCREENS.length >= 15, "主要畫面要列齊");
assert.strictEqual(new Set(U.SCREENS.map(s => s.id)).size, U.SCREENS.length, "畫面 id 不能重複");
for (const must of ["lobby", "today", "casino", "bank", "fusion2", "crate", "origin"]) assert.ok(U.SCREENS.some(s => s.id === must || s.id.startsWith(must + ":")), "少了畫面 " + must);
// 要登入的畫面標 needLogin，其他的都要是 debug_boot 認得的（網址 # 後面的畫面名稱）
const NAV = fs.readFileSync(path.join(ROOT, "web/src/core/ui_core.js"), "utf8").match(/NAV_ROOMS = \[(.*?)\];/)[1];
const known = new Set([...NAV.matchAll(/\["(\w+)"/g)].map(m => m[1]).concat(["lobbypaper", "today", "tasks", "fusion2", "shop", "signin", "calendar", "pass", "title", "office", "vote", "cellarlock", "crate", "commission", "hats", "reveal", "bundle"]));
for (const s of U.SCREENS) assert.ok(known.has(s.id.split(":")[0]), `畫面 ${s.id} 不是 debug_boot 認得的名字`);
// 每個房間、銀行和賭場的每個頁籤都要列進 SCREENS（12-20 投資首頁漏列，沒量到）
const ids = U.SCREENS.map(s => s.id), hasScreen = p => ids.some(id => id === p || id.startsWith(p + ":"));
const ROOM_AS = { fusion: "fusion2", cellar: "crate" }; // 這兩個房間的畫面名字跟導覽列不一樣
for (const m of NAV.matchAll(/\["(\w+)"/g)) assert.ok(hasScreen(ROOM_AS[m[1]] || m[1]), `房間 ${m[1]} 沒列進 ui:check 的 SCREENS`);
const DBG = fs.readFileSync(path.join(ROOT, "web/src/core/debug_boot.js"), "utf8");
const tabsOf = (file, alias, room, skip) => {
  const keys = [...fs.readFileSync(path.join(ROOT, file), "utf8").match(/const TABS = \[(.*?)\];/)[1].matchAll(/\["(\w+)"/g)].map(m => m[1]).filter(k => !skip.includes(k));
  const map = Object.entries(Function("return " + DBG.match(new RegExp(`const ${alias} = (\\{.*?\\});`))[1])());
  for (const k of keys) {
    const names = map.filter(([, v]) => v === k).map(([n]) => n);
    assert.ok(names.length, `${room} 的頁籤 ${k} 在 debug_boot.js 的 ${alias} 沒有中文名，網址 #${room}:… 打不開`);
    assert.ok(names.some(n => hasScreen(`${room}:${n}`)) || (k === keys[0] && ids.includes(room)), `${room} 的頁籤 ${k}（${names.join("／")}）沒列進 ui:check 的 SCREENS`);
  }
  return keys.length;
};
assert.ok(tabsOf("web/src/rooms/bank/ui_bank.js", "BANK_ALIAS", "bank", ["auction"]) >= 10, "銀行頁籤讀不到"); // 拍賣按了是去畫廊，不是銀行的頁
assert.ok(tabsOf("web/src/rooms/casino/ui_casino.js", "CAS_ALIAS", "casino", []) >= 4, "賭場頁籤讀不到");
// 舊問題：數字變了還是同壹條；沒量到、打不開的畫面不算修好
const pk = (id, size, kind, text) => ({ r: { scr: { id }, size }, kind, text });
const kA = U.problemKey(pk("bank:股票", "phone", "按鈕太高", "button.buy：高 48px"));
assert.strictEqual(kA, U.problemKey(pk("bank:股票", "phone", "按鈕太高", "button.buy：高 50px")), "量到的數字變了還是同壹個舊問題");
const sp = U.splitKnown([pk("bank:股票", "phone", "按鈕太高", "button.buy：高 48px"), pk("lobby", "phone", "字變直排", "h2.t：4 個字排成 4 行")],
  { [kA]: "舊的", "bank:股票@phone｜按鈕太高｜button.sell": "修好了", "gallery@phone｜按鈕被切｜button.x": "這次沒量" }, [{ scr: { id: "bank:股票" }, size: "phone" }, { scr: { id: "lobby" }, size: "phone" }]);
assert.deepStrictEqual([sp.fresh.length, sp.old.length, sp.fixed], [1, 1, ["bank:股票@phone｜按鈕太高｜button.sell"]]);
assert.deepStrictEqual(U.splitKnown([pk("bank:股票", "phone", "錯誤", "timeout")], { [kA]: "舊的" }, [{ scr: { id: "bank:股票" }, size: "phone", error: "timeout" }]).fixed, []);
assert.strictEqual(U.problemKey(pk("lobby", "phone", "字被疊住", "span.a 被 div.b 蓋住 40%")), U.problemKey(pk("lobby", "phone", "字被疊住", "span.a 被 div.c 蓋住 55%")));
assert.strictEqual(U.problemKey(pk("lobby", "phone", "超出視窗", "頁面出現橫向捲軸（內容寬 500）")), U.problemKey(pk("lobby", "phone", "超出視窗", "頁面出現橫向捲軸（內容寬 512）")));
assert.strictEqual(U.problemKey(pk("bank:股票:sell", "phone", "按鈕太高", "button.go「賣出 8 股」：高 48px")), U.problemKey(pk("bank:股票:sell", "phone", "按鈕太高", "button.go「賣出 12 股」：高 48px")), "按鈕字裡的股數變了還是同壹條");
assert.strictEqual(U.problemKey(pk("hall", "phone", "標題列太高", "標題列下緣在 511px，超過")), U.problemKey(pk("hall", "phone", "標題列太高", "標題列下緣在 498px，超過")));
// 清單每條要寫原因，畫面要還在 SCREENS 裡
const KN = JSON.parse(fs.readFileSync(U.KNOWN_FILE, "utf8"));
for (const [k, why] of Object.entries(KN.known)) {
  assert.ok(typeof why === "string" && why.trim().length >= 4, `ui_check_known.json 的 ${k} 要寫原因`);
  const [scrSize] = k.split("｜"), [id, size] = scrSize.split("@");
  assert.ok(ids.includes(id) && U.SIZES[size], `ui_check_known.json 的 ${k}：畫面或尺寸不在清單裡，刪掉這條`);
}
assert.deepStrictEqual(Object.keys(U.SIZES).sort(), ["desktop", "laptop", "phone", "small"]);
assert.deepStrictEqual([U.SIZES.phone.w, U.SIZES.phone.h, U.SIZES.desktop.w, U.SIZES.desktop.h], [375, 740, 1440, 960]);
// 量測程式要是合法的 JS（在瀏覽器才會真的跑）
assert.doesNotThrow(() => new Function("return " + U.MEASURE));
// 報告整理
const scr = { id: "lobby", name: "大廳" };
const ps = U.summarize([
  { scr, size: "phone", m: { over: [{ el: "div.a", right: 400, left: 10, w: 390, fixed: false }], clipped: [{ el: "button.b", w: 100, h: 30, vw: 50, vh: 30 }], vertical: [{ el: "h2.t", chars: 4, lines: 4 }], hscroll: true, scrollW: 400 } },
  { scr, size: "desktop", m: { over: [], clipped: [], vertical: [], hscroll: false } },
  { scr, size: "phone", error: "boom" }]);
assert.deepStrictEqual(ps.map(p => p.kind), ["超出視窗", "按鈕被切", "字變直排", "錯誤"]);
assert.deepStrictEqual(U.summarize([{ scr, size: "phone", m: { over: [], clipped: [], vertical: [], small: [{ el: "button.go", w: 60, h: 28 }], hscroll: false } }]).map(p => p.kind), ["按鈕太小"], "手機上最重要的畫面，按鈕太小要報");
assert.ok(U.TAP_SCREENS.test("pass") && U.TAP_SCREENS.test("tasks:full") && !U.TAP_SCREENS.test("gallery"));
// 股票代號被切掉要報，而且跟按鈕分得出來（12-22 翊文：「美股的代號在新界面看不到了」）
assert.deepStrictEqual(U.summarize([{ scr, size: "desktop", m: { over: [], clipped: [{ el: "span.bank-code", must: true, w: 33, h: 14, vw: 0, vh: 14 }], vertical: [], hscroll: false } }]).map(p => p.kind), ["重要的字被切"], "代號被切也要報");
assert(U.MEASURE.includes(".bank-code"), "量測要看股票代號");
assert.deepStrictEqual(U.summarize([{ scr, size: "phone", m: { over: [], clipped: [], vertical: [], hscroll: true, scrollW: 500 } }]).map(p => p.kind), ["超出視窗"], "只有橫向捲軸也要報");
assert.deepStrictEqual(U.summarize([{ scr, size: "laptop", m: { over: [], clipped: [], vertical: [], faded: [{ el: "button.main-act" }], hscroll: false } }]).map(p => p.kind), ["主要按鈕被淡掉"], "黏住的主要按鈕被淡掉要報");
// 主要按鈕（.main-act）放寬到 52，別的照 42；壹個面板兩組主要按鈕要報（12-24）
assert.deepStrictEqual(U.summarize([{ scr, size: "desktop", m: { over: [], clipped: [], vertical: [], mains: [{ el: "div.bank-panel", n: 2 }], hscroll: false } }]).map(p => p.kind), ["主要按鈕太多"], "壹個面板兩組主要按鈕要報");
assert.ok(U.TALL_MAX === 42 && U.TALL_MAIN === 52 && /contains\("main-act"\) \? window.__TALL_MAIN/.test(U.MEASURE), "只有 .main-act 才用 52");
// 畫面、大小打錯要說，不能默默少量（12-23）
assert.strictEqual(U.argIssue(["--screens", "lobby,bank:首頁", "--sizes", "p375"], ["lobby", "bank:首頁"], ["p375"]), "");
assert.ok(/沒有「bank」這個畫面（有：bank:首頁）/.test(U.argIssue(["--screens", "lobby,bank"], ["lobby", "bank:首頁"], ["p375"])));
assert.ok(/沒有「1024x698」這種大小/.test(U.argIssue(["--sizes", "1024x698"], ["lobby"], ["p375"])));
assert.ok(U.argIssue(["--help"], ["lobby"], ["p375"]), "--help 只印說明，不能跑起整套");
// 每個房間都要在畫面檢查的清單裡（12-23：委託櫃台一直沒列，小手機標題列太高沒人抓到）。不列的寫原因
{
  const SKIP = { cellar: "只轉到地下的入口（crate），那邊有量" };
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []);
  const rooms = new Set(walk(path.join(ROOT, "web/src")).flatMap(f => [...fs.readFileSync(f, "utf8").matchAll(/^\s*SCREENS\.(\w+)\s*=[^=]/gm)].map(m => m[1])));
  const listed = new Set([...U.SCREENS, ...require(path.join(ROOT, "tools/check/ui_reach.cjs")).SCREENS].map(s => s.id.split(":")[0]));
  assert.ok(rooms.size > 10, "找不到房間，SCREENS 的寫法改了嗎");
  assert.deepStrictEqual([...rooms].filter(r => !listed.has(r) && !SKIP[r]), [], "這幾個房間沒有畫面檢查：加進 tools/check/ui_check.cjs 的 SCREENS");
  assert.deepStrictEqual(Object.keys(SKIP).filter(r => listed.has(r) || !rooms.has(r)), [], "這幾個已經列了或沒有了，從 SKIP 拿掉");
}
// 跳出來的面板（PANELS.名字 = open…）也要有人量（12-25：每週劇情、榜單、館友、帳號、兌換所買完一直沒列）。量過＝網址打得開的，或 ui_states.cjs 裡有打開它。不列的寫原因
{
  const SKIP = { admin: "館長室，只有翊文看得到", giftTo: "玩到一半那支有走（ui_reach_mid.cjs 的「送佩佩」）", mail: "lobby+信箱，按大廳的信封打開" };
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith(".js") ? [path.join(d, e.name)] : []);
  const panels = new Set(walk(path.join(ROOT, "web/src")).flatMap(f => [...fs.readFileSync(f, "utf8").matchAll(/^PANELS\.(\w+) = open\w+/gm)].map(m => m[1])));
  const all = [...U.SCREENS, ...require(path.join(ROOT, "tools/check/ui_reach.cjs")).SCREENS], has = n => all.some(s => s.id.split(":")[0] === n || String(s.js || "").includes(`PANELS.${n}(`));
  assert.ok(panels.size > 10, "找不到面板，PANELS 的寫法改了嗎");
  assert.deepStrictEqual([...panels].filter(n => !has(n) && !SKIP[n]), [], "這幾張面板沒有人量：加進 tools/check/ui_states.cjs 的 STATES");
  assert.deepStrictEqual(Object.keys(SKIP).filter(n => !panels.has(n)), [], "這幾個已經沒有了，從 SKIP 拿掉");
}
// 有寫進 package.json 和 AGENTS.md（改畫面的人要看得到）
assert.strictEqual(JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8")).scripts["ui:check"], "node tools/check/ui_check.cjs");
assert.ok(/改了畫面，上線前一定要跑 `npm run ui:check` 和 `ui:reach`/.test(fs.readFileSync(path.join(ROOT, "AGENTS.md"), "utf8")), "AGENTS.md 要寫上線前一定要跑 ui:check 和 ui:reach");
// 等畫面真的開了才量、才照（12-23：任務板照到開場、賭場照到大廳）
(async () => {
  let n = 0; const later = { evaluate: async () => ++n >= 3 }, never = { evaluate: async () => false };
  assert.strictEqual(await U.waitDrawn(later, 5, 1), true); assert.strictEqual(n, 3, "開好就不再等");
  assert.strictEqual(await U.waitDrawn(never, 3, 1), false, "等不到要說，不能當成開好");
  assert.ok(/waitDrawn\(B\)/.test(fs.readFileSync(path.join(ROOT, "tools/dev/shot/shot.cjs"), "utf8")), "照圖也要等");
  { // 走樓梯的過場蓋著整頁（12-25）：等它收掉才量，收不掉要算沒過
    const R = require("../../tools/check/ui_reach.cjs"), WALK = /crate-walk'\)$/, page = gone => { const log = []; let n = 0; return { log, run: async c => { if (WALK.test(c.trim())) { log.push("看過場"); return ++n <= gone; } if (c === R.PROBE) { log.push("量"); return { n: 0 }; } log.push("等畫面穩定"); return true; } }; };
    const plain = page(0), late = page(2);
    await R.look(plain, "d1920"); assert.deepStrictEqual(plain.log, ["看過場", "量"], "沒有過場就直接量，不多等");
    await R.look(late, "d1920"); assert.deepStrictEqual(late.log, ["看過場", "看過場", "看過場", "等畫面穩定", "量"], "收掉、再等穩定，才量");
    await assert.rejects(U.walkOff(async () => true, 5, 1), /過場等了 .* 秒還沒收/, "等不到要丟錯，不能當成過");
  }
  { // 整頁偶爾沒開起來：重開一次就好的算過，兩次都沒開才丟錯
    const page = failFirst => { let opens = 0; return { opens: () => opens, send: async (m, p) => { if (p.url !== "about:blank") opens++; }, evaluate: async () => opens > failFirst }; };
    const ok = page(1); await U.openDrawn(ok, "http://x/?uichk=1#a", 1, 2, 1); assert.strictEqual(ok.opens(), 2, "第壹次沒開要重開");
    const bad = page(9); await assert.rejects(U.openDrawn(bad, "http://x/?uichk=1#a", 1, 2, 1), /畫面沒有開/); assert.strictEqual(bad.opens(), 2, "最多重開一次");
  }
  { // 一格卡住（瀏覽器一直不回）：過了時限記成沒測到、換一個瀏覽器接著量；連三格就停
    let opened = 0, closed = 0; const open = async () => { opened++; return { pending: () => "Page.captureScreenshot", close: () => closed++ }; };
    const look = hang => async (B, c) => { if (hang.includes(c)) return new Promise(() => {}); if (c.n === 9) throw new Error("打不開"); return { ok: 1 }; };
    const c = [1, 2, 3, 4, 5, 6].map(n => ({ n }));
    let r = await U.eachCell(c, open, look([c[1]]), 30);
    assert.deepStrictEqual([r.done.length, r.stuck.map(x => x.n + x.at), opened, closed], [5, ["2Page.captureScreenshot"], 3, 3], "兩次都卡才算沒測到");
    let first = true; r = await U.eachCell(c, open, async (B, x) => (x === c[1] && first ? (first = false, new Promise(() => {})) : { ok: 1 }), 30);
    assert.deepStrictEqual([r.done.length, r.stuck.length, r.again.map(x => x.n)], [6, 0, [2]], "重量一次就好的算量到，但要記下來");
    r = await U.eachCell(c, open, look(c.slice(0, 3)), 30);
    assert.deepStrictEqual([r.done.length, r.stuck.length], [0, 6], "連三格卡住，後面也算沒測到");
    r = await U.eachCell([{ n: 9 }], open, look([]), 30); assert.strictEqual(r.done[0].error, "打不開");
  }
  console.log("ui:check 的測試都過了");
})().catch(err => { console.error(err); process.exit(1); });
