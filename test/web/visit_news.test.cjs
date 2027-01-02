// 伺服器剛送來的通知要不要跳（web/src/rooms/visit_news.js）：進館以後剛寄到的會跳，跟哪一種大廳沒有關係；舊的不跳：node test/web/visit_news.test.cjs
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  const { makeNews, newsFresh } = await import("../../web/src/rooms/visit_news.js"), T0 = 1e12;
  const setup = o => { const L = { cards: [], notes: [], shut: [], refresh: 0, went: [] }, S = Object.assign({ now: T0, since: T0 - 600000, inside: true }, o);
    const say = makeNews({ now: () => S.now, since: () => S.since, inside: () => S.inside, refresh: () => L.refresh++, bell() {}, note: (...a) => L.notes.push(a), card: c => { L.cards.push(c); return () => L.shut.push(c); },
      toBank: () => L.went.push("bank"), toAuction: () => L.went.push("auction"), toMail: () => L.went.push("mail"), toHall: f => L.went.push(f) }); return { L, S, say: (m, ago = 1000) => say(Object.assign({ at: S.now - ago, from: "阿福", text: "字" }, m)) }; };
  const ADV = { t: "mail_new", kind: "advisor" }, SOLD = { t: "mail_new", kind: "auction" }, OUT = { ...SOLD, out: true }, GIFT = { t: "mail_new", kind: "gift" }, CALL = { t: "hall_call", fromId: "u-fu" }, LIKE = { t: "hall_news", what: "like" }, NOTE = { t: "hall_news", what: "note" }, VISIT = { t: "hall_news", what: "visit", insp: 2 };

  // 進館以後，剛寄到的每一種都會跳；有按鈕的用提示卡、而且有框開著要先藏（wait）；按了去對的地方
  let x = setup(); for (const m of [ADV, SOLD, GIFT, CALL]) x.say(m); assert.equal(x.L.cards.length, 4); assert.ok(x.L.cards.every(c => c.wait === true && c.who === "阿福" && c.actions.length === 2), "打牌、在地下的時候先藏著");
  x.L.cards.forEach(c => c.actions[0].run()); assert.deepEqual(x.L.went, ["bank", "mail", "mail", { id: "u-fu", nick: "阿福" }]); assert.equal(x.L.cards[0].sub, "字");
  for (const m of [LIKE, NOTE, VISIT]) x.say(m); assert.equal(x.L.notes.length, 3); assert.match(x.L.notes[2][0], /來參觀.*靈感 \+2/); assert.equal(x.L.refresh, 7, "信箱、訪客都重讀");

  // 不跳：30 秒以前的、登入以前累積的、還沒進館（標題、黑房間）、看不懂的
  x = setup(); for (const m of [ADV, SOLD, GIFT, CALL, LIKE]) x.say(m, 30000); assert.deepEqual([x.L.cards.length, x.L.notes.length], [0, 0], "30 秒以前的");
  x = setup({ since: T0 - 500 }); for (const m of [ADV, GIFT, LIKE]) for (let i = 0; i < 5; i++) x.say(m); assert.deepEqual([x.L.cards.length, x.L.notes.length], [0, 0], "剛登入，登入以前的一次送來也不跳"); assert.equal(x.L.refresh, 15); x.say(GIFT, 100); assert.equal(x.L.cards.length, 1, "登入以後的照跳");
  x = setup({ inside: false }); for (const m of [ADV, GIFT, LIKE]) x.say(m); assert.deepEqual([x.L.cards.length, x.L.notes.length], [0, 0]); x = setup(); for (const m of [null, {}, { t: "save_changed" }, { ...CALL, fromId: "<b>" }]) x.say(m); assert.equal(x.L.cards.length, 0); assert.equal(newsFresh({}, T0, 0), false, "沒寫時間的");

  // 同一種只留最新一張；被超過的馬上跳、不用卡（在哪裡都要來得及再喊），舊的不跳
  x = setup(); for (let i = 0; i < 6; i++) x.say(GIFT); x.say(ADV); assert.deepEqual([x.L.cards.length, x.L.shut.length], [7, 5]); assert.equal(x.L.shut[0], x.L.cards[0]);
  x = setup({ inside: false }); x.say(OUT); x.say(OUT, 30000); assert.equal(x.L.notes.length, 1); assert.equal(x.L.notes[0][3].label, "去看拍賣"); assert.equal(x.L.notes[0][3].short, "拍賣：你被超過了", "手機牌桌放不下長句子"); x.L.notes[0][3].run(); assert.deepEqual(x.L.went, ["auction"]);

  // 快收標的提醒：在哪裡都跳、去看拍賣；自己的畫有人喊價：提示卡，去看拍賣（12-25）
  x = setup({ inside: false }); x.say({ ...SOLD, soon: true }); x.say({ ...SOLD, soon: true }, 30000); assert.equal(x.L.notes.length, 1); assert.equal(x.L.notes[0][3].short, "拍賣：快收標了"); x.L.notes[0][3].run(); assert.deepEqual(x.L.went, ["auction"]);
  x = setup(); x.say({ ...SOLD, sell: true }); x.say(SOLD); assert.deepEqual([x.L.cards.length, x.L.shut.length], [2, 0], "跟收標的信各留各的"); x.L.cards.forEach(c => c.actions[0].run()); assert.deepEqual(x.L.went, ["auction", "mail"]);

  // 接法：會換房間的鈕先關框（12-24 還款專員那顆漏了，人到了銀行，信箱還蓋著）；進館了沒不能去問大廳
  const V = read("web/src/rooms/ui_visit.js"), at = V.indexOf("export const onNews = makeNews("), wire = V.slice(at, V.indexOf("NET.on(\"message\"", at)); assert.ok(at > 0 && /NET\.on\("message", m => \{ if \(UI\.net\) onNews\(m\); \}\)/.test(V));
  assert.ok(/const leaveTo = \(room, params\) => \{ closeBoards\(\); go\(room, params\); \};/.test(V) && /toBank: \(\) => leaveTo\("bank"\), toAuction: \(\) => leaveTo\("gallery", \{ tab: "auction" \}\)/.test(wire) && /const visitFriend = f => \{ closeBoards\(\);/.test(V), "先關框再換房間");
  assert.ok(/const NO_NEWS = \["title", "ending", "darkroom"\];/.test(V) && /inside: \(\) => canGiftHere\(\) && !NO_NEWS\.includes\(UI\.screen\)/.test(wire), "在地下收到的也要跳（先藏著），不能用 HIDE_CHROME");
  assert.ok(!/told|lobby/i.test(wire), "要不要跳，不能看大廳畫了什麼"); assert.ok(/NET\.on\("login", \(\) => \{ since = nowMs\(\); \}\)/.test(V));

  // 兩則一起來、放不下（手機賭場留 86）：有按鈕的先放，只有字的等；放得下就都放，沒有寫高度的畫面照舊都放
  const { fitToasts } = await import("../../web/src/fx/fx_misc.js"), like = { h: 32 }, lost = h => ({ h, act: true });
  assert.deepEqual(fitToasts([like, lost(67)], 86), [false, true], "後來的有按鈕：先來的小提示讓開"); assert.deepEqual(fitToasts([lost(67), like], 86), [true, false]); assert.deepEqual(fitToasts([lost(46), like], 86), [true, true], "兩行的放得下");
  assert.deepEqual(fitToasts([lost(48), lost(67)], 86), [true, false], "都有按鈕：先來的先看"); assert.deepEqual(fitToasts([lost(120)], 86), [true], "再高也至少放一則"); assert.deepEqual([fitToasts([like, lost(67), like], 0), fitToasts([], 86)], [[true, true, true], []]);
  assert.ok(/--toast-room: 86px/.test(read("web/src/css/rooms/casino/casino.css")) && /\.fx-toast\.is-wait, \.fx-toast-short \{ display: none; \}/.test(read("web/src/css/fx/fx.css")));
  // 提示挪位置：沒蓋到就是 0；蓋到就挪到最近的空位（先往上）；整個畫面都蓋滿就留在原位
  const { toastShift } = await import("../../web/src/fx/fx_misc.js"), box = { left: 0, right: 100, top: 500, bottom: 540 }, b = (top, bottom) => ({ left: 0, right: 100, top, bottom });
  assert.equal(toastShift(box, [b(100, 140)], 600), 0); assert.equal(toastShift(box, [b(520, 560)], 600), -20); assert.equal(toastShift(box, [b(0, 600)], 600), 0, "哪裡都一樣就留在原位"); assert.equal(toastShift(box, [b(0, 500), { ...b(500, 600), k: 4 }], 600) < 0, true, "躲不掉就蓋看的，不蓋按的");
  // 後來才畫出來的鈕被蓋住要再挪（21 點發完牌才有「停牌」）；挑位置時就在的鈕不算，滑頁面不跳
  const { lateCovered } = await import("../../web/src/fx/fx_misc.js"), key = (top, bottom) => ({ getBoundingClientRect: () => ({ left: 0, right: 100, top, bottom, width: 100, height: bottom - top }) }), late = key(520, 560), old = key(520, 560);
  assert.equal(lateCovered(box, [late], new Set()), true); assert.equal(lateCovered(box, [old], new Set([old])), false); assert.equal(lateCovered(box, [key(100, 140)], new Set()), false);
  console.log("visit_news ok");
})().catch(e => { console.error(e); process.exit(1); });
