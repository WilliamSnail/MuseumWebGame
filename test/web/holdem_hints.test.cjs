// 德州桌上的說明字（web/src/rooms/casino/holdem_hints.js）：每個狀態都要說得出「為什麼、要做什麼」，金額跟按鈕壹樣。
const { test } = require("node:test"), assert = require("node:assert");
const mod = import("../../web/src/rooms/casino/holdem_hints.js"), mock = import("../../web/src/core/mock/holdem_mock.js"), show = import("../../web/src/rooms/casino/holdem_show.js");
const ME = "me", at = async (mode, edit) => { const v = (await mock).holdemAnswer(mode, { act: "tick" }, ME).view; if (edit) edit(v, v.seats.find(s => s.me)); return v; };
const hint = async (mode, edit, left = 24) => (await mod).holdemHint(await at(mode, edit), left);
const L = o => Object.assign({ check: false, call: 20000, minTo: 80000, maxTo: 400000, canRaise: true, fold: true }, o);

test("輪到我：剩 10 秒內先說時間到會怎樣，會離座才寫離座", async () => {
  assert.deepEqual(await hint("play", (v, me) => { me.timeouts = 0; }, 10), { text: "時間到會自動蓋牌", warn: true, rebuy: false }); assert.equal((await hint("play", null, 3)).text, "時間到會自動蓋牌，還會離座");
  assert.equal((await hint("check", null, 9)).text, "時間到會自動過牌"); assert.deepEqual(await hint("play"), { text: "阿福加到 4 萬，再放 2 萬才能跟　再超時 1 次會離座", warn: true, rebuy: false }, "超時過：原因照寫");
});
test("問「確定嗎」的時候剩 10 秒，也說時間到會怎樣", async () => {
  const { timeUp } = await mod; assert.equal(timeUp(await at("play"), 11), null); assert.equal(timeUp(await at("play"), 5).text, "時間到會自動蓋牌，還會離座"); assert.equal(timeUp(await at("folded"), 5), null, "沒有輪到我");
});
test("輪到我：誰加注、要再放多少（讀 legal.call，不自己減）", async () => {
  assert.equal((await hint("play", (v, me) => { me.timeouts = 0; })).text, "阿福加到 4 萬，再放 2 萬才能跟");
  assert.equal((await hint("play", (v, me) => { me.timeouts = 0; v.legal = L({ call: 7000 }); })).text, "阿福加到 4 萬，再放 7,000 才能跟", "被上限壓低的");
  assert.equal((await hint("play", (v, me) => { me.timeouts = 0; v.log[2].a = "allin"; })).text, "阿福全下 4 萬，再放 2 萬才能跟");
  assert.equal((await hint("play", (v, me) => { me.timeouts = 0; v.log = []; })).text, "再放 2 萬才能跟", "找不到是誰");
  assert.equal((await hint("play", (v, me) => { me.timeouts = 0; v.seats[1].nick = "名字很長的館友老K"; })).text, "名字很長的館…加到 4 萬，再放 2 萬才能跟"); assert.equal((await hint("callall")).text, "要再放 2 萬，你只剩 1.5 萬也能跟　輸贏照你放的算"); assert.equal((await hint("callall", (v, me) => { me.timeouts = 1; })).text, "要再放 2 萬，你只剩 1.5 萬也能跟　再超時 1 次會離座", "手機只放得下兩行"); assert.equal((await hint("callall", (v, me) => { me.stack = v.legal.call = 20000; })).text, "跟這壹注要放下全部籌碼", "剛好夠");
});
test("翻牌前：大盲、小盲、可以過牌", async () => {
  const pre = (last, call) => (v, me) => { me.last = last; v.legal = L({ call }); };
  assert.equal((await hint("bb", pre(null, 10000))).text, "大盲是 1 萬，再放 1 萬才能跟"); assert.equal((await hint("bb", pre({ a: "sb", amt: 5000 }, 5000))).text, "你是小盲，先放了 5,000，再放 5,000 才能跟");
  assert.equal((await hint("bb")).text, "你是大盲，先放了 1 萬　沒人加注，過牌不用放籌碼"); assert.equal((await hint("check")).text, "這輪還沒人下注，過牌不用放籌碼"); assert.equal((await hint("bb", (v, me) => { me.timeouts = 1; })).text, "沒人加注，過牌不用放籌碼　再超時 1 次會離座", "超時過：手機只放得下兩行");
  assert.equal((await hint("bb", v => { v.legal = null; v.toAct = "u-fu"; })).text, "你是大盲，先放了 1 萬　大小盲每手換人");
});
test("沒有輪到我：蓋牌了、超時被蓋、全下了、最近的動作", async () => {
  assert.equal((await hint("folded")).text, "你蓋牌了，這手放的 6 萬不退，等這手打完"); assert.equal((await hint("folded", (v, me) => { me.put = 0; })).text, "你蓋牌了，等這手打完"); assert.equal((await hint("folded", v => { v.log[v.log.length - 1].to = true; })).text, "時間到，幫你蓋牌了。下壹手照常玩");
  assert.equal((await hint("allin")).text, "你全下了，這手打完就知道輸贏"); assert.equal((await hint("other")).text, "小雨 蓋牌　›　老K 跟注 4 萬");
});
test("籌碼不到兩個大盲：說要補，也給補的鈕；打牌當中、夠的時候不給", async () => {
  const { tooShort } = await mod; assert.deepEqual(await hint("short"), { text: "桌上的籌碼不到 2 萬，再帶壹些才能玩", warn: false, rebuy: true }); assert.equal((await hint("short", (v, me) => { me.stack = 0; })).text, "桌上的籌碼用完了，再帶壹些才能玩");
  for (const [mode, yes] of [["short", true], ["lose", true], ["allin", false], ["over", false], ["play", false], ["wait", false]]) assert.equal(tooShort(await at(mode)), yes, mode);
  assert.equal((await hint("short", (v, me) => { me.stack = 20000; })).rebuy, false, "剛好兩個大盲就能玩");
});
test("到壹天的上限：剩不到兩個大盲就算（跟伺服器壹樣）；還能玩的不寫", async () => {
  const cap = n => (v, me) => { me.stack = 500000; v.pairLeft = n; }; assert.match((await hint("short", cap(19999))).text, /今天輸贏到上限了/); assert.equal((await hint("short", cap(20000))).text, "你這手先不玩，等下壹手。");
  assert.match((await hint("wait", v => { v.pairLeft = 0; })).text, /邀人/, "只有我壹個人：先叫他邀人");
});
test("攤牌演到壹半：跟著翻開的張數說到哪了，不說誰贏", async () => {
  const { showView } = await show, { holdemHint, holdemStage } = await mod, v = await at("over"), x = n => showView(v, { from: 3, board: n, up: true });
  assert.equal(holdemHint(x(3), 0).text, "沒人再下注，直接翻牌。點桌子可跳過"); assert.equal(holdemHint(showView(v, { from: 5, board: 5, up: true }), 0).text, "點壹下桌子可以跳過");
  assert.deepEqual([3, 4, 5].map(n => holdemStage(x(n))), [["翻牌・剩 3 人", "再翻 2 張"], ["轉牌・剩 3 人", "再翻 1 張"], ["攤牌・剩 3 人", ""]]);
  assert.deepEqual(holdemStage(await at("bb")), ["翻牌前・剩 3 人", "再翻 3 張"]); assert.equal(holdemStage(await at("bb"), true)[0], "翻牌前・3 人", "手機"); assert.equal(holdemStage(await at("play"), true)[0], "轉牌・剩 3 人"); assert.deepEqual(holdemStage(await at("play", v => { v.board.push(30); })), ["河牌・剩 3 人", "最後壹輪"]); assert.equal(holdemStage(v), null);
});
test("結算：淨贏多少、每個池子給誰、輸給什麼牌、沒份、退回來的", async () => {
  const { potLines, winLine } = await mod, over = await at("over"), lose = await at("lose"), win = await at("win");
  assert.equal(winLine(over), "淨贏 14 萬・三條"); assert.deepEqual(potLines(over), ["主池 20 萬給你", "邊池 30 萬給阿福（超過你放的）", "賭場抽 2.5 萬"]); assert.deepEqual(potLines(over, true), ["主池 20 萬給你", "賭場抽 2.5 萬", "邊池 30 萬給阿福（超過你放的）"], "手機：短的排同壹行");
  assert.equal(winLine(lose), "淨輸 38 萬・三條"); assert.deepEqual(potLines(lose), ["主池 126.34 萬給阿福（順子）", "邊池 2392 萬給阿福（超過你放的）", "賭場抽 3 萬"]);
  assert.deepEqual(potLines(lose, true), ["主池 126.34 萬給阿福（順子）", "邊池 2392 萬給阿福（超過你放的）"], "手機：下面還有補籌碼的鈕，抽水先不寫");
  assert.equal(winLine(win), "淨贏 11.1 萬"); assert.deepEqual(potLines(win), ["大家都蓋牌，底池 18 萬給你", "多放的 23 萬退你", "賭場抽 9,000"]); for (const v of [over, lose, win]) assert.equal(Object.values(v.res.net).reduce((a, n) => a + n, 0), -v.res.rake, "假牌局的輸贏加起來要剛好是抽掉的");
  over.res.names[ME] = undefined; delete over.res.names[ME]; assert.equal(potLines(over)[1], "邊池 30 萬給阿福（壹對）", "我早就蓋牌了：不寫超過你放的");
  over.res.back = { uid: "u-fu", amt: 5 }; assert.ok(!potLines(over).join().includes("退"), "別人退的不寫"); over.res.back = { uid: ME, amt: 50000 }; assert.equal(potLines(over, true).length, 3, "手機放不下：不寫抽水");
});
test("贏家全下以後離桌：名字看 res.nicks；手機的輸贏不留空格", async () => {
  const { potLines, netShort } = await mod, v = await at("lose"); v.seats = v.seats.filter(s => s.uid !== "u-fu"); v.res.nicks = { "u-fu": "阿福" }; assert.match(potLines(v)[0], /給阿福/);
  assert.deepEqual([-12340000, 160000, 123000000, 0].map(netShort), ["-1234萬", "+16萬", "+1.23億", "0"]); assert.deepEqual([-12345678, -123400, 1000000, -9999].map(netShort), ["-1234萬", "-12.3萬", "+100萬", "-9,999"]); const { small } = await mod;
  assert.deepEqual([523400, 12345600, 85500, 1234567890].map(small), ["52.3萬", "1234萬", "8.55萬", "12.3億"]); for (let n = 1; n < 1e10; n = n * 1.37 + 1) assert.ok(small(Math.floor(n)).replace(/[^0-9]/g, "").length <= 4, "最多四個數字：" + n);
});
test("沒放籌碼就蓋牌：不寫平分、輸贏；名字裡的職稱先拿掉，不切在括號裡（12-25 實走）", async () => {
  const { winLine, potLines, cutNick } = await mod, v = await at("zero");
  assert.equal(winLine(v), "這手沒放籌碼"); assert.deepEqual(potLines(v, true), ["都蓋牌，底池 1234.5 萬給阿福福"]); assert.deepEqual(potLines(v), ["大家都蓋牌，底池 1234.5 萬給阿福福"]);
  assert.deepEqual(["老K", "阿福（館友）", "阿福福（很長的職稱）", "（只有括號的名字）", "名字很長的館友老K", ""].map(cutNick), ["老K", "阿福（館友）", "阿福福", "（只有括號的…", "名字很長的館…", ""]);
});
test("沒送出去：寫再按哪壹顆，跟畫面上的鈕同名；換壹次輪到我就不算同壹次", async () => {
  const { notSent, turnSpot } = await mod, v = await at("play"), all = await at("callall");
  assert.equal(notSent(v, "allin", "allin"), "沒送出去，再按壹次「確定全下」"); assert.equal(notSent(v, "fold", "fold"), "沒送出去，再按壹次「確定蓋牌」"); assert.equal(notSent(v, "fold", ""), "沒送出去，再按壹次「蓋牌」");
  assert.equal(notSent(v, "call", ""), "沒送出去，再按壹次「跟注」"); assert.equal(notSent(all, "call", ""), "沒送出去，再按壹次「全下跟注」"); assert.equal(notSent(v, "raise", "raise"), "沒送出去，再按壹次「加注」");
  assert.equal(turnSpot(Object.assign({}, v, { now: v.now + 5000 })), turnSpot(v)); assert.notEqual(turnSpot(Object.assign({}, v, { at: "12.6" })), turnSpot(v), "又有人加注、輪回我"); assert.equal(turnSpot(await at("other")), "", "沒輪到我"); assert.equal(turnSpot(null), "");
});
test("坐著兩個人以上開不了：說等誰補籌碼；都夠就是旅客今天不能再打（12-25 實走：只寫「有人」不知道是誰）", async () => {
  const wait = edit => hint("busy", (v, me) => { v.waitWhy = null; v.seats.forEach(s => { s.stack = 900000; }); edit(v, v.seats.filter(s => s !== me)); });
  assert.equal((await wait((v, o) => { o[0].stack = 8000; o[0].nick = "阿福"; })).text, "等阿福補籌碼，補好就開下壹手。"); assert.equal((await wait((v, o) => { o[0].stack = 0; o[1].stack = 19999; })).text, "等 2 個人補籌碼，補好就開下壹手。");
  assert.equal((await wait(() => {})).text, "同桌的旅客今天不能再打了，邀別人來坐。"); assert.match((await hint("busy")).text, /別桌/);
});
