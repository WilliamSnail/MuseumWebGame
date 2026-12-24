// 帽子的共用零件（web/src/core/ui_hat.js）：吊牌三種樣子都有字、每一頂一列、不夠帽布按不下去並寫去哪裡拿、不能修的不給修
const assert = require("assert"), fs = require("fs"), path = require("path"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
class El {
  constructor(tag) { Object.assign(this, { tag, nodeType: 1, kids: [], at: {}, on: {}, className: "", style: {} }); }
  setAttribute(k, v) { this.at[k] = String(v); } getAttribute(k) { return this.at[k]; } addEventListener(k, f) { this.on[k] = f; } append(...k) { this.kids.push(...k); } replaceChildren(...k) { this.kids = k; } focus() {} querySelectorAll() { return [new El("i"), new El("i")]; } remove() {}
  get firstElementChild() { return Object.assign(new El("svg"), { getBBox: () => ({ x: 0, y: 0, width: 50, height: 30 }), outerHTML: "<svg/>" }); }
  get text() { return this.kids.map(k => k.text).join(""); }
  all(cls) { return this.kids.flatMap(k => (k.kids ? [...(k.className.split(" ").includes(cls) ? [k] : []), ...k.all(cls)] : [])); }
}
const doc = { createElement: t => new El(t), createTextNode: s => ({ nodeType: 3, text: s }), body: new El("body") };
let n = 0; const T = (name, f) => { f(); n++; console.log("  ✓ " + name); };
Promise.all([import("../../web/src/core/ui_hat.js"), import("../../web/src/panels/ui_pass_hats.js"), import("../../web/src/rooms/cellar/crate_got.js")]).then(([H, B, C]) => {
  global.document = doc; // 載完再給假的 document，不然別的檔會以為在瀏覽器裡
  T("吊牌：平常、30% 以下、0%，都有數字或字（不只靠顏色）", () => {
    assert.deepStrictEqual([100, 31, 30, 1, 0].map(H.hatState), ["ok", "ok", "low", "low", "out"]); assert.strictEqual(H.HAT_LOW, require("../../shared/core/config.js").NUM.hats.low, "快壞了的數字只寫在 config");
    assert.strictEqual(H.hatTag(45).text, "45%"); assert.strictEqual(H.hatTag(30).text, "30%快壞了"); assert.strictEqual(H.hatTag(0).text, "壞了");
    assert.strictEqual(H.hatTag(20, { short: true }).at["aria-label"], "耐久度 20%，快壞了", "只寫數字的時候，念出來還是要有快壞了");
  });
  const rows = [{ name: "皇冠", pct: 100 }, { name: "皇冠", pct: 45, who: "開心的綠佩佩", onOff() {} }, { name: "皇冠", pct: 0 }];
  T("同一種有三頂就是三列，滿的不出現修好", () => {
    const r = H.hatRows(rows, { cloth: 5 }).all("hatrow"); assert.strictEqual(r.length, 3);
    assert.deepStrictEqual(r.map(x => x.all("hatfix").length), [0, 1, 1]); assert.ok(r[1].text.includes("開心的綠佩佩戴著") && r[1].all("hatoff").length === 1 && r[2].text.includes("沒有本事"));
  });
  T("帽布不夠：按不下去，寫去哪裡拿；鴨舌帽不能修", () => {
    const box = H.hatRows(rows, { cloth: 0 }); assert.ok(box.all("hatfix").every(b => "disabled" in b.at)); assert.ok(box.all("hatnote")[0].text.includes(H.HAT_FROM));
    const cap = H.hatRows([{ name: "神山帽", pct: 20, noFix: "再做到那件事就補滿" }], { cloth: 0 }); assert.ok(!cap.all("hatfix").length && !cap.all("hatnote").length && cap.text.includes("不能修"));
  });
  T("壞了兩頂：一顆鈕一起修，帽布算兩頂的", () => {
    const b = H.hatFix({ n: 2, cloth: 5 }); assert.ok(b.text.includes("修好 2 頂") && b.text.includes("帽布 2，你有 5") && !("disabled" in b.at)); assert.ok("disabled" in H.hatFix({ n: 2, cloth: 1 }).at);
  });
  T("修理用帽布還是帽扣：平常是帽布；帽布不夠才寫用帽扣修好；列表要自己選，選了才換", () => {
    let paid = []; const on = p => paid.push(p), a = H.hatFix({ cloth: 3, button: 3, onClick: on }), b = H.hatFix({ cloth: 0, button: 2, onClick: on }); a.on.click(); b.on.click();
    assert.deepStrictEqual(paid, ["cloth", "button"]); assert.ok(a.text.includes("帽布 1，你有 3") && b.text.includes("用帽扣修好") && b.text.includes("帽扣 1，你有 2"));
    const r = H.hatRows([{ name: "皇冠", pct: 40, onFix: on }], { cloth: 0, button: 2, make: 50 }); assert.ok("disabled" in r.all("hatfix")[0].at && r.text.includes(H.HAT_USE_CLASP) && r.text.includes("不到 50%，不能拿來做新的"));
    r.all("hatpay")[0].kids.filter(k => k.tag === "button")[1].on.click(); const f = r.all("hatfix")[0]; assert.ok(!("disabled" in f.at)); f.on.click(); assert.strictEqual(paid[2], "button");
    assert.strictEqual(H.hatRows([{ name: "皇冠", pct: 40 }], { cloth: 3, button: 0 }).all("hatpay").length, 0, "沒有帽扣就不放開關");
  });
  T("剩最後壹次：不寫 %，不說能修；手作坊先寫要帽布、只能再用壹次；帽布不夠寫去哪裡拿", () => {
    for (const o of [{}, { right: true }, { stack: true }]) assert.strictEqual(H.hatTag(0, { last: true, ...o }).text, "剩最後壹次");
    const w = H.hatWorn([{ name: "神山帽", to: 0, last: true }]).text; assert.ok(w.includes("剩最後壹次→壞了") && w.includes("不能修") && !/%|undefined|修好/.test(w), w); assert.ok(!H.hatWorn([{ name: "神山帽", from: 20, to: 0, noFix: true }]).text.includes("修好"));
    const r = H.hatRows([{ name: "神山帽", pct: 45, again: 1, noFix: "再拿" }, { name: "神山帽", pct: 0, last: true, noFix: "再拿" }], { cloth: 3, make: 50 }).all("hatrow");
    assert.ok(r[0].text.includes("花帽布 1，還能做最後壹隻") && !r[0].text.includes("不能拿來做新的")); assert.ok(r[1].text.includes("不能拿來做新的") && !/%|壞了。/.test(r[1].text));
    const a = H.hatOnce({ pct: 45, cost: 1, cloth: 1 }), b = H.hatOnce({ pct: 45, cost: 1, cloth: 0 }); assert.ok(a.text.includes("要帽布 1") && a.text.includes("只能再用壹次") && a.text.includes("45%→剩最後壹次") && !a.text.includes(H.HAT_FROM)); assert.ok(b.text.includes(H.HAT_FROM));
  });
  T("剛好 50% 的鴨舌帽也要花帽布（翊文 12-24）：能不能再做照規則給的，畫面不自己比", () => { assert.ok(H.hatRows([{ name: "神山帽", pct: 50, again: 1, noFix: "再拿" }], { cloth: 3, make: 50 }).text.includes("花帽布 1，還能做最後壹隻")); assert.ok(!H.hatRows([{ name: "神山帽", pct: 0, noFix: "再拿" }], { cloth: 3, make: 50 }).text.includes("最後壹隻")); });
  T("帽布不夠那句排在清單前面；背包用的不寫「在手上」、不重複去哪裡拿", () => {
    const bad = [{ name: "皇冠", pct: 40 }, { name: "皇冠", pct: 100 }], a = H.hatRows(bad, { cloth: 0, button: 2, make: 50 }), b = H.hatRows(bad, { cloth: 0, button: 0, make: 50, bag: true });
    assert.deepStrictEqual(a.kids.map(k => k.className.split(" ")[0]), ["hatpay", "hatnote", "hatrow", "hatrow"]); assert.ok(a.text.includes("在手上。不到 50%"));
    assert.ok(!b.text.includes("在手上") && !b.text.includes(H.HAT_FROM) && b.text.includes("帽布不夠") && b.text.includes("不到 50%"));
  });
  T("結算：沒磨到就不畫；磨到的寫前後", () => { assert.strictEqual(H.hatWorn([]), null); assert.ok(H.hatWorn([{ name: "皇冠", from: 95, to: 85 }]).text.includes("95%→85%")); });
  T("結算最上面那行：寫出是哪幾頂；鴨舌帽不能修，寫去哪裡看怎麼再拿（手機要捲才看得到下面的清單）", () => {
    const x = (name, to, noFix) => ({ name, from: 20, to, noFix }), say = l => { const e = C.brokeSay(l); return e && e.text; }, WHERE = "手作坊、選隊員的時候都能修，壹頂帽布 1，補滿。"; // 能修的才說去哪裡修
    assert.strictEqual(say(undefined), null); assert.strictEqual(say([x("皇冠", 10)]), null); assert.strictEqual(say([x("巫師帽", 0), x("皇冠", 5)]), "巫師帽壞了，修好才有本事。" + WHERE);
    assert.strictEqual(say([x("巫師帽", 0), x("皇冠", 0)]), "巫師帽、皇冠壞了，修好才有本事。" + WHERE); const CAP = "神山帽壞了，不能修。怎麼再拿，看館友證的背包。"; assert.strictEqual(say([x("神山帽", 0, true)]), CAP);
    assert.strictEqual(say([x("神山帽", 0, true), x("皇冠", 0)]), "皇冠壞了，修好才有本事。" + WHERE + CAP); assert.strictEqual(say([x("皇冠", 0), x("皇冠", 0)]), "皇冠壞了，修好才有本事。" + WHERE);
  });
  T("走壹半就上去：沒有結果卡，用提示說磨到哪頂、壞了哪頂；兩條離開的路都有說", () => {
    const x = (name, to) => ({ name, from: 20, to }); assert.strictEqual(C.leftSay(undefined), ""); assert.strictEqual(C.leftSay([x("巫師帽", 75)]), "巫師帽磨到 75%"); assert.strictEqual(C.leftSay([x("巫師帽", 10), x("皇冠", 0)]), "皇冠壞了，巫師帽磨到 10%");
    assert.strictEqual(read("web/src/rooms/cellar/board_ui.js").split('settle("left"); close(); leftNote(got);').length - 1, 2);
  });
  T("走壹半就上去：沒有結果卡，用提示說磨到哪頂、壞了哪頂；兩條離開的路都有說", () => {
    const x = (name, to) => ({ name, from: 20, to }); assert.strictEqual(C.leftSay(undefined), ""); assert.strictEqual(C.leftSay([x("巫師帽", 75)]), "巫師帽磨到 75%"); assert.strictEqual(C.leftSay([x("巫師帽", 10), x("皇冠", 0)]), "皇冠壞了，巫師帽磨到 10%");
    assert.strictEqual(read("web/src/rooms/cellar/board_ui.js").split('settle("left"); close(); leftNote(got);').length - 1, 2);
  });
  T("字級用房間的，房間沒定就用自己的（視窗接在 body 上，沒有房間的字級）", () => {
    const css = read("web/src/css/core/hat.css"); for (const k of ["tiny", "small", "body", "head"]) assert.ok(css.includes(`--hat-${k}: var(--type-${k}, `)); assert.ok(!/(font|font-size):[^;]*var\(--(type|serif2)/.test(css));
  });
  T("兩隻都有名字：沒挑留哪個就不能換，換一頂要重挑", () => {
    const ui = read("web/src/core/ui_hat.js"); for (const t of ["if (!pick || pick.why || (pick.names && keep == null)) return;", "pick = x; keep = null;", "go.disabled = !pick || wait || !!pick.why"]) assert.ok(ui.includes(t), t);
  });
  T("背包：沒打開什麼都不畫；壞的排前面；多的收起來；修好傳用哪壹種；沒有帽子寫去哪裡造", () => {
    const o = { redraw() {}, toCraft() {} }, rows = [100, 0, 45, 100, 100, 100, 100, 30].map((d, i) => ({ id: i + 1, hat: "皇冠", d, on: null, never: false })), base = { cloth: 2, clasp: 1, make: 50, mend: 1, worn: 0, wornOut: 0, fix: [], can: true };
    assert.strictEqual(B.hatsPane(undefined, o), null); assert.strictEqual(B.hatsPane(null, o), null);
    let got = null; const p = B.hatsPane({ ...base, rows }, { ...o, onMend: (r, pay) => { got = [r.id, pay]; } });
    assert.strictEqual(p.all("hatrow").length, B.HATS_FOLD); assert.ok(p.all("hatrow")[0].text.includes("壞了") && p.all("ph-more")[0].text === "再看 2 頂"); p.all("hatfix")[0].on.click(); assert.deepStrictEqual(got, [2, "cloth"]);
    const cap = { id: 9, hat: "神山帽", d: 45, on: null, never: true }, caps = B.hatsPane({ ...base, rows: [{ ...cap, id: 8, again: { cloth: 1, ok: true } }, { ...cap, d: 0, last: true }, rows[1]] }, o).all("hatrow");
    assert.ok(caps[0].text.includes("壞了") && caps[1].text.includes(H.HAT_LAST) && caps[2].text.includes("還能做最後壹隻") && !caps[1].all("hatfix").length);
    const none = B.hatsPane({ ...base, cloth: 0, clasp: 0, rows: [] }, o); assert.ok(none.text.includes("手上沒有帽子") && none.text.includes(H.HAT_FROM) && !none.all("hatrow").length && !none.all("ph-more").length);
    const fresh = B.hatsPane({ ...base, rows: [], can: false }, o).text; assert.ok(fresh.includes("先在手作坊解開壹種") && !none.text.includes("先在手作坊"), "只有棒球帽的人還造不了");
    const on = (wornOut, fix) => B.hatsPane({ ...base, rows, worn: 5, wornOut, fix }, o).text; assert.ok(on(2, ["皇冠", "毛帽"]).includes("其中 2 頂壞了。皇冠、毛帽：手作坊、選隊員的時候都能修")); assert.ok(on(5, ["皇冠", "毛帽", "巫師帽", "紳士帽"]).includes("巫師帽等 4 種：")); assert.ok(on(1, []).includes("其中 1 頂壞了。") && !on(1, []).includes("都能修"), "壞的是鴨舌帽：不說能修");
  });
  console.log(`hat_ui.test：${n} 過，0 沒過`);
}).catch(e => { console.error(e); process.exit(1); });
