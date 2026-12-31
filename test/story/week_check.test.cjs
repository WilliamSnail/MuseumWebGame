// 每週劇情的內容檢查（tools/content/day/week_check.cjs）擋得住壞的內容：node test/story/week_check.test.cjs（npm test 也會跑）
// 做法：拿真的備用週當底，複製成一個正式週（2026-W47），每一項改壞一個地方，看檢查有沒有擋下來。
const assert = require("assert");
const path = require("path");
const { checkContent, rarityErrors, shownRarityErrors, readWeeks, readJSON, LEDGER, SETTINGS } = require("../../tools/content/day/week_check.cjs");
let pass = 0, fail = 0;
const T = (name, fn) => { try { fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.message); } };
const clone = o => JSON.parse(JSON.stringify(o));
const base = readWeeks();
const ledger0 = readJSON(LEDGER), settings0 = readJSON(SETTINGS);
const TODAY = "2026-11-22"; // W47 的週日

const G0 = require("../load_shared.cjs").load(); // 只載入壹次：load() 每次重建（約 20 毫秒），放在 sixTasks 裡會叫兩千多次（12-21）
const SIX_FROM = G0.NUM.story.pts.from;
// 新制的壹天：6 個種類不重複、不用指到書和房間、積分 170、有籌碼的 2 個、心情獎勵不超過壹天的預算
const sixTasks = n => [["show", {}], ["cellar", { floor: 1 }], ["casino", {}], ["visit", {}], ["make", {}], ["fuse", {}]].map(([kind, extra], i) => Object.assign({ id: "d" + n + "x" + i, kind, reward: G0.NUM.story.pts.reward[G0.STORY_TASKS[kind].pts] }, extra)); // 獎勵照積分表給，才不超過壹天的預算
// 備用週「常青1」複製成正式週 2026-W47：補上 week、start、每天的 date，劇情線換成這週的 id，帳本也補上
function regular() {
  const files = clone(base.files), out = {};
  Object.keys(files).filter(k => k.startsWith("備用/")).forEach(k => { out[k] = files[k]; });
  const wk = clone(files["備用/常青1/week.json"]);
  wk.week = "2026-W47"; wk.start = "2026-11-16";
  wk.lines = [{ id: "w47-lost", name: "失物招領・續", kind: "week" }, { id: "w47-door", name: "小門・續", kind: "floor" }, { id: "main-s1", name: "第壹季　帳對不上", kind: "main" }];
  out["2026-W47/week.json"] = wk;
  for (let n = 1; n <= 7; n++) {
    const d = clone(files[`備用/常青1/d${n}.json`]);
    d.date = `2026-11-${15 + n}`;
    d.books.forEach(b => { b.line = b.line === "lost" ? "w47-lost" : "w47-door"; });
    d.adds.forEach(r => { r.line = r.line === "lost" ? "w47-lost" : "w47-door"; });
    if (d.date >= SIX_FROM) d.daily = sixTasks(n); // 11-21 起每天 6 個每日任務（NUM.story.pts.from）；複製的備用週只有 3 個
    out[`2026-W47/d${n}.json`] = d;
  }
  wk.anomaly.room.line = "w47-lost";
  const ledger = clone(ledger0);
  ledger.lines.push({ id: "w47-lost", name: "失物招領・續", kind: "week", start: "2026-W47", status: "進行中", summary: "測試用" },
    { id: "w47-door", name: "小門・續", kind: "floor", start: "2026-W47", status: "進行中", summary: "測試用" });
  ledger.weeks["2026-W47"] = { use: "2026-W47", main: "第壹章　多壹隻", news: ["測試用的元素"] };
  return { files: out, ledger, settings: clone(settings0), today: TODAY };
}
const run = c => checkContent(c);
const has = (r, re) => r.errors.some(e => re.test(e));
const expectErr = (mutate, re) => { const c = regular(); mutate(c); const r = run(c); assert.ok(has(r, re), `應該擋下（${re}），結果：\n${r.errors.slice(0, 5).join("\n") || "沒擋"}`); };

T("真的內容（content/）：都過", () => {
  const r = run({ files: base.files, bad: base.bad, ledger: ledger0, settings: settings0, today: G0.taipeiDay(Date.now()) });
  assert.deepStrictEqual(r.errors, []);
});
T("複製出來的正式週也過（底是好的，下面才看得出擋了什麼）", () => {
  const r = run(regular());
  assert.deepStrictEqual(r.errors, []);
});
T("格式：週的名字、start 不是週一、date 對不上", () => {
  expectErr(c => { c.files["2026-W47/week.json"].start = "2026-11-17"; }, /start 要是這週的週一 2026-11-16/);
  expectErr(c => { c.files["2026-W47/d3.json"].date = "2026-11-19"; }, /date 要是 2026-11-18/);
  expectErr(c => { c.files["2026-W47/d2.json"].day = 3; }, /day 要是 2/);
  expectErr(c => { c.files["2026-W47/d8.json"] = {}; }, /看不懂這個檔/);
});
T("還沒到的天先寫好：擋（不破梗，第六節）", () => {
  expectErr(c => { c.today = "2026-11-17"; }, /還沒到/);
  const c = regular(); c.today = "2026-11-21"; // 週六：週日的檔是明天的，04:30 寫好可以
  assert.ok(!has(run(c), /還沒到/));
});
T("字數、畫面用「壹」、禁用字、英文字母", () => {
  expectErr(c => { c.files["2026-W47/week.json"].title = "這是壹個非常非常非常非常長的標題喔"; }, /太長了/);
  expectErr(c => { c.files["2026-W47/d1.json"].books[0].pages[0] = "警衛看了一眼。\n沒事。"; }, /用「壹」/);
  expectErr(c => { c.files["2026-W47/d1.json"].board = "總統來參觀了；書架多了 2 本書。"; }, /禁用字「總統」/);
  expectErr(c => { c.files["2026-W47/d2.json"].show.works[0].lines[0] = "牠喝著 Starbucks。"; }, /英文字母/);
  expectErr(c => { c.files["2026-W47/d2.json"].show.works[0].lines[0] = "地震的時候牠躲起來了。"; }, /禁用字「地震」/);
  expectErr(c => { c.files["2026-W47/d1.json"].books[0].pages[1] = "他寫下[[壹個字|explode]]。\n然後走了。"; }, /動作「explode」不存在/);
});
T("今天的現實世界 real：最多 3 則、50 字、照新聞的禁用字；備用的一天不能寫", () => {
  const good = regular(); good.files["2026-W47/d2.json"].real = ["台北市立美術館有壹個光影展。", "宜蘭海邊有壹場風箏節。"];
  assert.deepStrictEqual(run(good).errors, []);
  expectErr(c => { c.files["2026-W47/d2.json"].real = "台北有展覽"; }, /real.*陣列/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["壹", "貳", "參", "肆"]; }, /最多 3 則/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["壹".repeat(51)]; }, /太長了/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = [""]; }, /要有字/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = [3]; }, /要有字/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["總統出席了開幕。"]; }, /禁用字「總統」/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["現場發生車禍。"]; }, /禁用字「車禍」/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["在 Taipei 有展覽。"]; }, /英文字母/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["今天有一場展覽。"]; }, /用「壹」/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["展覽網址 http://x.tw"]; }, /英文字母|連結/);
  expectErr(c => { c.files["2026-W47/d2.json"].real = ["壹樣的", "壹樣的"]; }, /重複/);
  expectErr(c => { c.files["備用/一天/插曲1.json"].real = ["台北有展覽。"]; }, /備用的一天不能寫 real/);
});
T("世界股市新聞 market：3～5 則、字數、遊戲內 id、真名和預測和數字都擋；備用的一天不能寫", () => {
  const it = (title, line, tone = "up", ref = ["handbrain"]) => ({ title, line, tone, ref });
  const ok = () => [it("掌心晶片鋪傳出訂單", "島上傳出新壹批單。"), it("夜光街發涼", "攤位傳出擔心。", "down", ["nightindex"]), it("電話行照常", "壹切照舊。", "flat", "linetower")];
  const good = regular(); good.files["2026-W47/d2.json"].market = ok();
  assert.ok(!has(run(good), /market/), "好的要過：" + run(good).errors.join(" / "));
  const bad = (m, re) => expectErr(c => { c.files["2026-W47/d2.json"].market = m; }, re);
  bad("x", /market.*陣列/);
  bad(ok().slice(0, 2), /3～5 則/);
  bad(ok().concat(ok()), /3～5 則/);
  bad(ok().map((x, i) => i ? x : it("壹".repeat(15), "壹")), /太長了/);
  bad(ok().map((x, i) => i ? x : it("好", "壹".repeat(G0.WORLD_NEWS.line + 1))), /太長了/); // 上限讀 WORLD_NEWS（12-19 從 40 放到 120）
  bad(ok().map((x, i) => i ? x : it("好", "壹", "sideways")), /tone/);
  bad(ok().map((x, i) => i ? x : it("好", "壹", "up", ["NVDA"])), /不是遊戲裡的館外股票 id/);
  bad(ok().map((x, i) => i ? x : it("輝達新晶片", "壹")), /不能寫的字「輝達」/);
  bad(ok().map((x, i) => i ? x : it("好", "台積電漲了")), /禁用字「台積電」/);
  bad(ok().map((x, i) => i ? x : it("好", "島上鑄晶坊明天會漲")), /不能寫的字「明天會」/);
  bad(ok().map((x, i) => i ? x : it("好", "漲了 3 個百分點")), /數字/);
  bad(ok().map((x, i) => i ? x : it("好", "漲了二%")), /數字/);
  bad(ok().map((x, i) => i ? x : it("好", "NVDA 大漲")), /英文字母/);
  bad(ok().map((x, i) => i ? x : { title: "好", line: "壹", tone: "up", url: "x" }), /不認得的欄位/);
  const dup = ok(); dup[1] = dup[0]; bad(dup, /重複/);
  const nameOk = regular(); nameOk.files["2026-W47/d2.json"].market = ok().map((x, i) => i ? x : it("銀蘋果工坊排隊", "壹群人在排。", "up", ["silverapple"]));
  assert.ok(!has(run(nameOk), /market/), "遊戲裡的名字（銀蘋果）不能被當成真名擋掉");
  expectErr(c => { c.files["備用/一天/插曲1.json"].market = ok(); }, /備用的一天不能寫 market/);
});
T("拚經濟的政策卡 policy：剛好 3 張、字數、真名政黨指控成敗數字都擋、不重複；備用的一天不能寫（決定 0200）", () => {
  const pc = (title, line, more = {}) => Object.assign({ title, line }, more);
  const ok = () => [pc("觀光補助加碼", "外地來的人變多，館裡跟著撥壹筆", { fx: "tourism" }), pc("老館換屋頂", "館裡也想修壹修", { market: "arts" }), pc("科技園區擴建", "新廠房要人，預算跟著追加")];
  const good = regular(); good.files["2026-W47/d2.json"].policy = ok();
  assert.ok(!has(run(good), /policy/), "好的要過：" + run(good).errors.join(" / "));
  const bad = (m, re) => expectErr(c => { c.files["2026-W47/d2.json"].policy = m; }, re);
  bad("x", /policy.*剛好 3 張/);
  bad(ok().slice(0, 2), /剛好 3 張/);
  bad(ok().map((x, i) => i ? x : pc("壹".repeat(15), "壹")), /title 要是/);
  bad(ok().map((x, i) => i ? x : pc("好", "總統說要撥款")), /不能寫的字「總統」/);
  bad(ok().map((x, i) => i ? x : pc("好", "傳出弊案")), /不能寫的字「弊案」/);
  bad(ok().map((x, i) => i ? x : pc("好", "撥了 3 億")), /數字/);
  bad(ok().map((x, i) => i ? x : pc("好", "壹", { fx: "moon" })), /fx 要是/);
  bad(ok().map((x, i) => i ? x : pc("好", "壹", { url: "x" })), /不認得的欄位/);
  const dup = ok(); dup[1] = Object.assign({}, dup[0]); bad(dup, /不重複/);
  expectErr(c => { c.files["備用/一天/插曲1.json"].policy = ok(); }, /備用的一天不能寫 policy/);
});
T("任務：種類要存在、每日任務做得完、不放一定要掉理智的", () => {
  expectErr(c => { c.files["2026-W47/d1.json"].daily[0].kind = "visitFriend"; }, /沒有「visitFriend」這種任務/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily[0] = { id: "d1a", kind: "view", exhibit: "strange", reward: { insp: 2 } }; }, /一定要掉理智/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily[1].need = { 顏色: "黑" }; }, /一開始就有的選項/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily[1].need = { 稀有度: "傳說級稀有" }; }, /不要指定稀有度/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily.pop(); }, /daily 要剛好 3 個/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily = [{ id: "x1", kind: "cellar", floor: 2, reward: { insp: 1 } }, { id: "x2", kind: "fuse", n: 2, reward: { insp: 1 } }, { id: "x3", kind: "show", reward: { insp: 1 } }]; }, /分鐘，太多了/);
  expectErr(c => { c.files["2026-W47/week.json"].weekly[0] = { id: "w1", kind: "show", reward: { insp: 2 } }; }, /不能當每週任務/);
  expectErr(c => { c.files["2026-W47/d4.json"].daily[0].book = "9z"; }, /book「9z」不是這週/);
});
T("獎勵：不超過預算、東西要存在、週章不能自己寫", () => {
  expectErr(c => { c.files["2026-W47/d1.json"].daily.forEach(t => { t.reward = { insp: 10 }; }); }, /超過預算：insp/);
  expectErr(c => { c.files["2026-W47/week.json"].weekly.forEach(t => { t.reward = { insp: 10, items: ["firstAid"] }; }); }, /超過預算/);
  expectErr(c => { c.files["2026-W47/d1.json"].dailyBonus = { items: ["傳說的金冠"] }; }, /沒有「傳說的金冠」這種東西/);
  expectErr(c => { c.files["2026-W47/d1.json"].dailyBonus = { stamps: 3 }; }, /週章由遊戲自己給/);
});
T("書：掛在存在的劇情線上、解開的條件指到存在的房間或任務", () => {
  expectErr(c => { c.files["2026-W47/d1.json"].books[0].line = "nope"; }, /line「nope」不在 lines 裡/);
  expectErr(c => { c.files["2026-W47/d1.json"].books[1].unlock = { type: "find", room: "backdoor" }; }, /不是這週到這天為止的房間/); // 那間第 3 天才出現
  expectErr(c => { c.files["2026-W47/d1.json"].books[1].unlock = { type: "task", task: "d5a" }; }, /不是這週到這天為止的任務/);
  expectErr(c => { c.files["2026-W47/d2.json"].books[0].ending = true; }, /ending 只能放在週日/);
});
T("週日收尾：沒有 ending 的書就擋（或寫 continues）", () => {
  expectErr(c => { delete c.files["2026-W47/d7.json"].books[0].ending; c.files["2026-W47/d7.json"].books[0].unlock = { type: "now" }; }, /週日要有一本 ending/);
  const c = regular(); delete c.files["2026-W47/d7.json"].books[0].ending; c.files["2026-W47/d7.json"].books[0].unlock = { type: "now" }; c.files["2026-W47/week.json"].continues = "2026-W48";
  assert.ok(!has(run(c), /週日要有/));
});
T("結局要讀的本數：新玩家讀得到才行", () => {
  expectErr(c => { c.files["2026-W47/week.json"].ending.need.read = 11; }, /新玩家打不開結局/);
});
T("今日特展：畫法、效果、理智檢定成功要不扣", () => {
  expectErr(c => { c.files["2026-W47/d1.json"].show.works[0].art = "pepe"; }, /art 只能是/);
  expectErr(c => { c.files["2026-W47/d1.json"].show.works[0].fx = ["explode"]; }, /fx「explode」不存在/);
  expectErr(c => { c.files["2026-W47/d1.json"].show.works[0].pick = { 顏色: "螢光" }; }, /不是手作坊的選項/);
  expectErr(c => { c.files["2026-W47/d2.json"].show.works[3].san = "1/1D4"; }, /成功要不扣/);
  expectErr(c => { c.files["2026-W47/d2.json"].show.works[3].san = "0/1D20"; }, /失敗最多扣/);
  expectErr(c => { c.files["2026-W47/d1.json"].show.works = c.files["2026-W47/d1.json"].show.works.slice(0, 2); }, /works 要 3～5 幅/);
});
T("房間：強度門檻照樓層、下一步的字照規矩", () => {
  expectErr(c => { c.files["2026-W47/d3.json"].adds[0].choices[1].check.target = 20; }, /B1 的強度門檻要在 11～13/);
  expectErr(c => { c.files["2026-W47/d3.json"].adds[0].hint = "門後面有壹本登記簿"; }, /寫成「去 B1 …」/);
  expectErr(c => { c.files["2026-W47/d3.json"].adds[0].floor = 9; }, /floor 要是 1～5/);
});
T("兌換所上架 shop（決定 0032）：照週號輪流可以不寫；寫了只能挑已經畫好的、不重複、不超過上限", () => {
  const ok = regular(); ok.files["2026-W47/week.json"].shop = ["hat-rain", "hat-muff"];
  assert.deepStrictEqual(run(ok).errors, []);
  expectErr(c => { c.files["2026-W47/week.json"].shop = ["傳說的金冠"]; }, /不是兌換所賣的限定頭飾/);
  expectErr(c => { c.files["2026-W47/week.json"].shop = ["stand-velvet"]; }, /不是兌換所賣的限定頭飾/); // 簽到的東西不賣
  expectErr(c => { c.files["2026-W47/week.json"].shop = ["hat-rain", "hat-rain"]; }, /有重複的 id/);
  expectErr(c => { c.files["2026-W47/week.json"].shop = ["hat-rain", "hat-chef", "hat-muff", "hat-miner", "hat-bow"]; }, /最多指定 4 件/);
  expectErr(c => { c.files["2026-W47/week.json"].shop = "hat-rain"; }, /要寫成 id 的陣列/);
  expectErr(c => { c.files["2026-W47/week.json"].shop = []; }, /要寫成 id 的陣列/);
});
T("房間獎勵的技能成長（決定 0032）：只有房間可以、技能要存在、不能有不用挑戰的選項、一週有上限", () => {
  // 底：把一間房間的 none 選項拿掉，獎勵寫技能成長
  const room = c => { const r = c.files["2026-W47/d3.json"].adds[0]; r.choices = r.choices.filter(x => x.check.type !== "none"); r.reward = { skill: "偵查" }; return r; };
  const ok = regular(); room(ok);
  assert.deepStrictEqual(run(ok).errors, []);
  const anomalyOk = regular(); { const r = anomalyOk.files["2026-W47/week.json"].anomaly.room; r.choices = r.choices.filter(x => x.check.type !== "none"); r.reward = { insp: 2, skill: "鑑賞" }; }
  assert.deepStrictEqual(run(anomalyOk).errors, [], "本週異狀的房間也可以");
  expectErr(c => { room(c).reward = { skill: "打字" }; }, /沒有「打字」這個技能/);
  expectErr(c => { const r = c.files["2026-W47/d3.json"].adds[0]; r.reward = { skill: "偵查" }; r.choices[0].check = { type: "none" }; }, /不能有 check.type none/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily[0].reward = { skill: "偵查" }; }, /技能成長只能放在房間/);
  expectErr(c => { c.files["2026-W47/d1.json"].dailyBonus = { skill: "偵查" }; }, /技能成長只能放在房間/);
  expectErr(c => { c.files["2026-W47/week.json"].weeklyBonus = { skill: "偵查" }; }, /技能成長只能放在房間/);
  // 一天最多一間（預算）；一週最多 NUM.shop.weekSkillRooms 間
  const copy = (c, n, id) => { const r = clone(c.files["2026-W47/d3.json"].adds[0]); r.id = id; c.files[`2026-W47/d${n}.json`].adds.push(r); return r; };
  expectErr(c => { room(c); copy(c, 3, "extra-a"); }, /超過預算：skills/);
  expectErr(c => { room(c); copy(c, 5, "extra-b"); copy(c, 6, "extra-c"); }, /間房間給技能成長，最多/);
});
T("id 一週裡不能重複", () => {
  expectErr(c => { c.files["2026-W47/d2.json"].books[0].id = "1a"; }, /id「1a」這週用過了/);
});
T("帳本：每條線都要在帳本裡、名字一樣；每週要寫主線推到哪", () => {
  expectErr(c => { c.ledger.lines = c.ledger.lines.filter(l => l.id !== "w47-lost"); }, /不在帳本裡/);
  expectErr(c => { c.ledger.lines.find(l => l.id === "w47-door").name = "別的名字"; }, /名字跟帳本不一樣/);
  expectErr(c => { delete c.ledger.weeks["2026-W47"].main; }, /主線推到哪/);
  expectErr(c => { c.files["2026-W47/week.json"].lines.push({ id: "lost", name: "失物招領", kind: "week" }); }, /在 備用\/常青1 用過了/);
});
T("帳本：到期還沒收的伏筆只是警告", () => {
  const c = regular(); c.today = "2026-11-30";
  c.ledger.foreshadow.find(f => f.id === "f-backdoor").closed = false; // 真的帳本 W48 d6 已經收了，這裡自己設成還沒收
  const r = run(c);
  assert.ok(r.warnings.some(w => /f-backdoor/.test(w) && /到期了還沒收/.test(w)), r.warnings.join("\n"));
  c.ledger.foreshadow.find(f => f.id === "f-backdoor").closed = true;
  assert.ok(!run(c).warnings.some(w => /f-backdoor/.test(w)));
});
T("備用週不放主線；備用的一天不加房間、不放 side 以外的線", () => {
  expectErr(c => { c.files["備用/常青1/week.json"].lines.push({ id: "main-s1", name: "第壹季　帳對不上", kind: "main" }); }, /備用週不放主線/);
  expectErr(c => { c.files["備用/一天/插曲1.json"].lines[0].kind = "week"; }, /只放 kind side/);
  expectErr(c => { c.files["備用/一天/插曲2.json"].adds = clone(c.files["2026-W47/d3.json"].adds); }, /備用的一天不加房間/);
});
T("排程設定：pause 要是 true／false", () => {
  expectErr(c => { c.settings.pause = "yes"; }, /pause 要是 true 或 false/);
  expectErr(c => { c.settings.pauseWeeks = ["下週"]; }, /pauseWeeks/);
});
// ---------- 季節線、主旨（決定 0037） ----------
const WINTER = "season-2026-winter";
// W47 宣告季節線、d2 放一本；帳本的冬天那條線，第 2 章改到 W47
function withSeason(c, o = {}) {
  c.files["2026-W47/week.json"].lines.push({ id: WINTER, name: "冬天的明信片", kind: "season" });
  if (o.book !== false) { const d = c.files["2026-W47/d2.json"]; d.books = d.books.slice(0, 1).concat([{ id: "sea1", line: WINTER, title: "明信片", spine: "明信片", unlock: { type: "now" }, pages: ["壹", "貳"] }]); }
  const s = c.ledger.seasonal.lines.find(l => l.id === WINTER);
  s.chapters = [{ week: "2026-W47", title: "測試的章", tell: ["壹"], ties: ["f-page"], written: o.book === false ? null : "2026-W47/sea1" }];
  c.ledger.weeks["2026-W47"].ties = ["f-page"];
  return c;
}
const warned = (c, re) => run(c).warnings.some(w => re.test(w));
T("季節線：種類合法、跨週用同一個 id；名字和種類要跟帳本一樣", () => {
  const c = withSeason(regular()), r = run(c);
  assert.deepStrictEqual(r.errors, []);
  assert.ok(!warned(c, /還沒放書/));
  assert.ok(!warned(c, /written/));
  expectErr(k => { withSeason(k); k.files["2026-W47/week.json"].lines.find(l => l.id === WINTER).name = "別的名字"; }, /名字跟帳本不一樣/);
  expectErr(k => { withSeason(k); k.ledger.lines.find(l => l.id === WINTER).kind = "week"; }, /種類跟帳本不一樣/);
  expectErr(k => { withSeason(k); k.ledger.seasonal.lines.find(l => l.id === WINTER).name = "別的名字"; }, /要跟帳本的 lines 一樣/);
  expectErr(k => { k.files["備用/常青1/week.json"].lines.push({ id: WINTER, name: "冬天的明信片", kind: "season" }); }, /備用週不放主線、季節/);
});
T("季節線：這週帳本有章卻沒放書：週日才警告，不擋", () => {
  const sun = withSeason(regular(), { book: false });
  const r = run(sun);
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /到週日還沒放書/.test(w)), r.warnings.join("\n"));
  const mid = withSeason(regular(), { book: false });
  mid.today = "2026-11-18"; // 週三，只寫到 d3
  [4, 5, 6, 7].forEach(n => delete mid.files[`2026-W47/d${n}.json`]);
  assert.ok(!warned(mid, /2026-W47 有季節線的章/), "週三還不用警告");
  const nofolder = regular();
  nofolder.ledger.seasonal.lines.find(l => l.id === WINTER).chapters = [{ week: "2026-W48", title: "用備用週那週", tell: ["壹"], ties: ["f-page"], written: null }];
  nofolder.today = "2026-11-30";
  assert.ok(warned(nofolder, /2026-W48 有季節線的章/), "那週用備用週也要提醒");
});
T("季節線：放了書帳本沒標 written、章在別的季：警告", () => {
  const c = withSeason(regular());
  c.ledger.seasonal.lines.find(l => l.id === WINTER).chapters[0].written = null;
  assert.ok(warned(c, /written 還沒標/));
  const d = withSeason(regular());
  d.ledger.seasonal.lines.find(l => l.id === WINTER).chapters.push({ week: "2027-W20", title: "夏天的章", tell: ["壹"], ties: ["x"], written: null });
  assert.ok(warned(d, /不在冬天/));
  const e = regular();
  e.ledger.seasonal.lines.find(l => l.id === WINTER).chapters = [{ week: "2027-W05", title: "跨在換季那週", tell: ["壹"], ties: ["x"], written: null }];
  assert.ok(!warned(e, /不在冬天/), "週一還是冬天");
  e.ledger.seasonal.lines[1].chapters = [{ week: "2027-W05", title: "除夕", tell: ["壹"], ties: ["x"], written: null }];
  assert.ok(!warned(e, /不在春天/), "除夕那週已經過立春：放春天也可以");
});
T("季節線的書不算進結局要讀的本數", () => {
  const c = withSeason(regular());
  // 常青1 不用走到 B2 以下就讀得到的是 9 本；加一本季節線也不會變 10
  c.files["2026-W47/week.json"].ending.need.read = 10;
  assert.ok(has(run(c), /新玩家打不開結局/));
});
T("主旨：帳本沒有 main.theme 就擋；沒有 ties 只警告", () => {
  expectErr(c => { delete c.ledger.main.theme; }, /main\.theme/);
  expectErr(c => { c.ledger.main.theme = "  "; }, /main\.theme/);
  const a = regular();
  assert.deepStrictEqual(run(a).errors, []);
  assert.ok(warned(a, /2026-W47.*沒有 ties/), "這週沒寫 ties");
  a.ledger.weeks["2026-W47"].ties = ["f-page"];
  assert.ok(!warned(a, /2026-W47：帳本的 weeks 裡沒有 ties/));
  const b = withSeason(regular());
  delete b.ledger.seasonal.lines.find(l => l.id === WINTER).chapters[0].ties;
  const r = run(b);
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /沒有 ties：季節線是副劇情/.test(w)));
  expectErr(c => { c.ledger.weeks["2026-W47"].main = ""; }, /主線推到哪/);
});
T("故事線：沒寫本週疑點、梗、鉤子只警告；每日任務都不碰故事也警告", () => {
  const a = regular();
  assert.ok(warned(a, /2026-W47.*沒有 question/) && warned(a, /沒有 motifs/) && warned(a, /沒有 hooks/));
  Object.assign(a.ledger.weeks["2026-W47"], { question: "箱子是誰的？", motifs: ["很小的字"], hooks: ["d1：空的欄位 → d2"] });
  assert.ok(!warned(a, /沒有 question|沒有 motifs|沒有 hooks/));
  assert.deepStrictEqual(run(a).errors, []);
  const b = regular();
  b.files["2026-W47/d3.json"].daily = [{ id: "x1", kind: "show", reward: { mood: 5 } }, { id: "x2", kind: "make", reward: { insp: 2 } }, { id: "x3", kind: "view", exhibit: "portrait", reward: { insp: 2 } }];
  const r = run(b);
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /d3.*沒有直接碰這週的故事/.test(w)));
  b.files["2026-W47/d3.json"].daily[0] = { id: "x1", kind: "read", book: b.files["2026-W47/d3.json"].books[0].id, reward: { insp: 2 } };
  assert.ok(!run(b).warnings.some(w => /d3.*沒有直接碰這週的故事/.test(w)));
});
T("舊帳本沒有 seasonal 照常", () => {
  const c = regular();
  delete c.ledger.seasonal;
  c.ledger.lines = c.ledger.lines.filter(l => l.kind !== "season");
  assert.deepStrictEqual(run(c).errors, []);
});
T("新聞的界線：館內選舉、投票、兩岸可以寫；真實的政黨、人名擋", () => {
  const ok = regular();
  ok.files["2026-W47/d1.json"].board = "展品們投票選館長，選票不夠；書架多了 2 本書。";
  ok.files["2026-W47/d1.json"].books[0].pages[0] = "館內選舉開始了。\n兩岸的展廳都寄了信。";
  assert.ok(!has(run(ok), /禁用字/), run(ok).errors.join("\n"));
  expectErr(c => { c.files["2026-W47/d1.json"].board = "民進黨來參觀了；書架多了 2 本書。"; }, /禁用字「民進黨」/);
  expectErr(c => { c.files["2026-W47/d1.json"].board = "國民黨來參觀了；書架多了 2 本書。"; }, /禁用字「國民黨」/);
  expectErr(c => { c.files["2026-W47/d1.json"].board = "賴清德來參觀了；書架多了 2 本書。"; }, /禁用字「賴清德」/);
});
// ---------- 今日特展的新畫（works[].svg） ----------
const DRAW = "<svg viewBox='0 0 240 300'><rect width='240' height='300' fill='#222'/></svg>";
const withSvg = (c, svg) => { const w = c.files["2026-W47/d1.json"].show.works[1]; delete w.art; delete w.variant; w.svg = svg; return c; };
T("新畫：用 svg 畫的過得了；跟舊畫混著；art 和 svg 只能寫一個", () => {
  assert.deepStrictEqual(run(withSvg(regular(), DRAW)).errors, []);
  assert.deepStrictEqual(run(withSvg(regular(), [DRAW.slice(0, 30), DRAW.slice(30)])).errors, [], "字串的陣列也可以");
  expectErr(c => { withSvg(c, DRAW); c.files["2026-W47/d1.json"].show.works[1].art = "portrait"; }, /art 和 svg 只能寫一個/);
  expectErr(c => { delete c.files["2026-W47/d1.json"].show.works[1].svg; }, /art 只能是/);
});
T("新畫：擋 script、foreignObject、image、on 事件、外部網址、style、太大、沒有 viewBox", () => {
  const X = s => "<svg viewBox='0 0 1 1'>" + s + "</svg>";
  expectErr(c => withSvg(c, X("<script>alert(1)</script>")), /不准用 <script>/);
  expectErr(c => withSvg(c, X("<foreignObject/>")), /不准用 <foreignObject>/);
  expectErr(c => withSvg(c, X("<image href='a.png'/>")), /不准用 <image>/);
  expectErr(c => withSvg(c, X("<a href='#b'/>")), /不准用 <a>/);
  expectErr(c => withSvg(c, X("<rect onclick='x()'/>")), /不准用事件屬性 onclick/);
  expectErr(c => withSvg(c, X("<use href='https://x.y/z#a'/>")), /不能連到外面/);
  expectErr(c => withSvg(c, X("<rect fill='url(http://x.y/z)'/>")), /不能連到外面/);
  expectErr(c => withSvg(c, X("<rect style='fill:red'/>")), /不准用 style/);
  expectErr(c => withSvg(c, X("<rect/>".repeat(3000))), /太大了/);
  expectErr(c => withSvg(c, "<svg><rect/></svg>"), /要有 viewBox/);
});
T("新畫：畫裡的字也算遊戲文字（壹、禁用字、英文字母）", () => {
  const X = s => "<svg viewBox='0 0 1 1'><text>" + s + "</text></svg>";
  assert.deepStrictEqual(run(withSvg(regular(), X("待領壹張"))).errors, []);
  expectErr(c => withSvg(c, X("待領一張")), /用「壹」/);
  expectErr(c => withSvg(c, X("民進黨")), /禁用字「民進黨」/);
  expectErr(c => withSvg(c, X("Pepe")), /英文字母/);
});
T("新畫：正式週那天一幅新畫都沒有：警告（不擋）；11-09 已經上線的不算", () => {
  const c = regular();
  const r = run(c);
  assert.deepStrictEqual(r.errors, []);
  assert.ok(r.warnings.some(w => /2026-W47\/d2\.json\.show：今天的特展沒有新畫/.test(w)), r.warnings.join("\n"));
  assert.ok(!r.warnings.some(w => /2026-W47\/d1\.json\.show：今天的特展沒有新畫/.test(w)), "d1 複製的那幅有新畫");
});
T("禁用字：戰爭、宗教這些拿掉了；中共、解放軍留著", () => {
  const ok = regular();
  ok.files["2026-W47/d1.json"].books[0].pages[0] = "展品們的戰爭，用抱枕打。\n宗教、軍隊、飛彈都是紙糊的。";
  assert.ok(!has(run(ok), /禁用字/), run(ok).errors.join("\n"));
  expectErr(c => { c.files["2026-W47/d1.json"].board = "中共來參觀了；書架多了 2 本書。"; }, /禁用字「中共」/);
  expectErr(c => { c.files["2026-W47/d1.json"].board = "解放軍來參觀了；書架多了 2 本書。"; }, /禁用字「解放軍」/);
});
// ---------- 限時活動（決定 0041） ----------
const EV1 = { id: "e1", kind: "coopBoost", date: "2026-11-18", from: "20:00", to: "22:00", title: "招領夜", words: "邀館友壹起下去翻箱底。" };
const withEvents = (...evs) => { const c = regular(); c.files["2026-W47/week.json"].events = evs.map(clone); return c; };
T("活動：寫對的過；沒有 events 的週照常（舊週）", () => {
  assert.deepStrictEqual(run(withEvents(EV1, Object.assign({}, EV1, { id: "e2", kind: "trialBoost", date: "2026-11-21", from: "14:00", to: "16:00" }))).errors, []);
  assert.deepStrictEqual(run(regular()).errors, []);
});
T("活動：日期不在這週、日期壞掉、時間格式、from 晚於 to、早於 05:00、太短太長", () => {
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { date: "2026-11-23" })]; }, /這週之內/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { date: "2026-11-08" })]; }, /這週之內/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { date: "明天" })]; }, /date/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { from: "8pm" })]; }, /from 要寫成/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { to: "26:00" })]; }, /to 要寫成/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { from: "22:00", to: "20:00" })]; }, /晚於 from/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { from: "03:00", to: "06:00" })]; }, /早於 05:00/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { from: "20:00", to: "20:10" })]; }, /太短/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { from: "06:00", to: "23:00" })]; }, /太長/);
});
T("活動：kind 不認得、id 重複、同一天重疊、一週太多場、不是陣列、備用週不能寫", () => {
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { kind: "doubleXp" })]; }, /kind 只能是/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [EV1, Object.assign({}, EV1, { from: "10:00", to: "11:00" })]; }, /id「e1」重複/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [EV1, Object.assign({}, EV1, { id: "e2", from: "21:00", to: "23:00" })]; }, /重疊/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [1, 2, 3, 4].map(i => Object.assign({}, EV1, { id: "e" + i, from: `1${i}:00`, to: `1${i}:30` })); }, /一週最多/);
  expectErr(c => { c.files["2026-W47/week.json"].events = EV1; }, /要寫成陣列/);
  expectErr(c => { c.files["備用/常青1/week.json"].events = [EV1]; }, /備用週不寫 events/);
});
T("活動：名字、文字長度、畫面用「壹」、禁用字、英文字母", () => {
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { title: "這個名字太長了太長了太長了太長了太長了" })]; }, /title 太長/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { words: "字".repeat(80) })]; }, /words 太長/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { words: "一起下去翻箱底。" })]; }, /用「壹」/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { title: "總統來參觀" })]; }, /禁用字「總統」/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { words: "Come and see" })]; }, /英文字母/);
  expectErr(c => { c.files["2026-W47/week.json"].events = [Object.assign({}, EV1, { title: "" })]; }, /title 要有字/);
});
// ---------- 賭場的每週收藏（決定 0042） ----------
const CAS = () => regular().files["2026-W47/week.json"].casino;
const casW = mutate => { const c = regular(); mutate(c.files["2026-W47/week.json"].casino, c); return c; };
T("賭場收藏：寫對的過；沒有 casino 的舊週照常；複製的備用週帶著 casino 也過", () => {
  assert.ok(CAS() && CAS().items.length >= 3);
  const c = regular(); delete c.files["2026-W47/week.json"].casino;
  assert.deepStrictEqual(run(c).errors, []);
  assert.ok(!run(regular()).errors.length);
});
T("賭場收藏：件數 3～5、條件要認得、n 的範圍、meal 要指是哪樣、id 不重複", () => {
  expectErr(c => { c.files["2026-W47/week.json"].casino.items = c.files["2026-W47/week.json"].casino.items.slice(0, 2); }, /要 3～5 件/);
  expectErr(c => { const it = c.files["2026-W47/week.json"].casino.items; while (it.length < 6) it.push(Object.assign(clone(it[0]), { id: "z" + it.length })); }, /要 3～5 件/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = { type: "lottery", n: 1 }; }, /when.type 只能是/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = { type: "wins", n: 0 }; }, /when.n 要是/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = { type: "wins", n: 999 }; }, /when.n 要是/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = { type: "meal", n: 1 }; }, /when.meal/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = { type: "meal", meal: "ticket1", n: 1 }; }, /when.meal/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].when = "贏三手"; }, /when 要寫成/);
  expectErr(c => { const it = c.files["2026-W47/week.json"].casino.items; it[1].id = it[0].id; }, /用過了/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].id = "壞 id"; }, /id 只能用/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].reward = { insp: 50 }; }, /不認得「reward」/);
});
T("賭場收藏：字數、「壹」、英文字母、禁用字", () => {
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].name = "名字長到超過十二個字的收藏品"; }, /name.*太長/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].desc = "字".repeat(60); }, /desc.*太長/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].desc = "一條圍巾。"; }, /用「壹」/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].name = "Casino"; }, /英文字母/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.items[0].desc = "掛在炸彈旁邊。"; }, /禁用字/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.title = ""; }, /要有字/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.intro = "字".repeat(70); }, /intro.*太長/);
});
T("賭場收藏：集滿的獎勵要有稱號、紀念品、小故事；不能自己寫靈感、週章；故事頁數和字數", () => {
  expectErr(c => { delete c.files["2026-W47/week.json"].casino.reward; }, /reward.*要寫成/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.insp = 50; }, /不認得「insp」/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.stamps = 5; }, /不認得「stamps」/);
  expectErr(c => { delete c.files["2026-W47/week.json"].casino.reward.souvenir; }, /souvenir.*要寫成/);
  expectErr(c => { delete c.files["2026-W47/week.json"].casino.reward.story; }, /story.*要寫成/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.story.pages = []; }, /要 1～3 頁/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.story.pages = ["壹", "壹", "壹", "壹"]; }, /要 1～3 頁/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.story.pages = ["字".repeat(130)]; }, /pages\[0\].*太長/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.title = "名字長到超過十二個字的稱號稱號"; }, /reward.title.*太長/);
  expectErr(c => { c.files["2026-W47/week.json"].casino.reward.souvenir.name = ""; }, /souvenir.name/);
});
T("賭場收藏：每天加一件或多一段話；加碼的 id 不能跟這週的重複；備用的一天不能放", () => {
  const ok = regular(); ok.files["2026-W47/d3.json"].casino = { note: "今天多壹段話。", item: { id: "extra3", name: "加碼的收藏", desc: "第 3 天多的壹件。", when: { type: "hands", n: 4 } } };
  assert.deepStrictEqual(run(ok).errors, []);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = { note: "字".repeat(60) }; }, /note.*太長/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = { item: { id: c.files["2026-W47/week.json"].casino.items[0].id, name: "重複", desc: "重複的 id。", when: { type: "hands", n: 4 } } }; }, /用過了/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = { item: { id: "x", name: "壞條件", desc: "條件壞掉。", when: { type: "wins", n: 99 } } }; }, /when.n/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = {}; }, /item 或 note/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = { note: "一段話。" }; }, /用「壹」/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = { note: "好", bonus: 1 }; }, /不認得「bonus」/);
  expectErr(c => { c.files["2026-W47/d3.json"].casino = 5; }, /要寫成/);
  expectErr(c => { delete c.files["2026-W47/week.json"].casino; c.files["2026-W47/d3.json"].casino = { note: "沒有主段。" }; }, /week.json 沒有 casino/);
  const spare = Object.keys(base.files).find(k => /^備用\/一天\//.test(k));
  expectErr(c => { c.files[spare].casino = { note: "備用的一天不放。" }; }, /備用的一天不放賭場/);
});
T("賭場收藏：帳本的 weeks 沒寫 casino 只警告（不擋）", () => {
  const c = regular(); const r = run(c);
  assert.ok(r.warnings.some(w => /沒有 casino/.test(w)));
  c.ledger.weeks["2026-W47"].casino = ["接 w47-lost：賭場的招領櫃檯"];
  assert.ok(!run(c).warnings.some(w => /沒有 casino/.test(w)));
  const none = regular(); delete none.files["2026-W47/week.json"].casino;
  assert.ok(!run(none).warnings.some(w => /沒有 casino/.test(w)), "這週沒有收藏就不提醒");
});
T("賭場收藏：casino.line 要在這週的 lines 裡；沒寫 line 的正式週只警告；賭場活動 casinoBoost 認得", () => {
  expectErr(c => { c.files["2026-W47/week.json"].casino.line = "不存在的線"; }, /不在這週的 lines/);
  const c = regular(); const r = run(c);
  assert.ok(r.warnings.some(w => /沒有 line/.test(w)));
  c.files["2026-W47/week.json"].casino.line = "w47-lost";
  assert.ok(!run(c).warnings.some(w => /沒有 line/.test(w)));
  assert.deepStrictEqual(run(c).errors, []);
  c.files["2026-W47/week.json"].events = [{ id: "cn", kind: "casinoBoost", date: "2026-11-18", from: "20:00", to: "22:00", title: "招領櫃檯夜", words: "賭場多開壹個小窗口。" }];
  assert.deepStrictEqual(run(c).errors, []);
});
// ---------- 線索和看懂（shared/story/clues.js） ----------
const withClues = c => {
  c.files["2026-W47/d1.json"].books[0].clue = "c-hand-one";

  c.files["2026-W47/d2.json"].show.works[0].clue = "c-work-two";
  c.files["2026-W47/d2.json"].understand = [{ id: "u-first", layer: "物", need: ["c-hand-one", "c-work-two"], from: "招領箱的帳", text: "他沒有離開。", hint: "還有壹條在畫廊" }];
  return c;
};
T("線索和看懂：寫對的過；備用週、舊內容不受影響", () => {
  assert.deepStrictEqual(run(withClues(regular())).errors, []);
});
T("線索：id 格式、重複、放錯地方、備用週都擋", () => {
  expectErr(c => { c.files["2026-W47/d1.json"].books[0].clue = "線索壹"; }, /clue「線索壹」寫法不對/);
  expectErr(c => { c.files["2026-W47/d1.json"].books[0].clue = "C-Big"; }, /寫法不對/);
  expectErr(c => { withClues(c); c.files["2026-W47/d3.json"].books[0].clue = "c-hand-one"; }, /已經用在/);
  expectErr(c => { c.files["2026-W47/d1.json"].daily[0].clue = "c-daily"; }, /每日任務的 clue 遊戲還不會算/);
  expectErr(c => { c.files["2026-W47/d1.json"].casino = { note: "賭場今天很安靜。", clue: "c-casino" }; }, /賭場的 clue 遊戲還不會算/);
  expectErr(c => { c.files["備用/常青1/d1.json"].books[0].clue = "c-spare"; }, /備用週不能寫 clue/);
  expectErr(c => { const k = Object.keys(c.files).find(x => x.startsWith("備用/一天/")); c.files[k].books[0].clue = "c-spare"; }, /備用的一天不能寫 clue/);
});
T("看懂：id、need、text、from、hint 的格式", () => {
  const u = c => c.files["2026-W47/d2.json"].understand[0];
  expectErr(c => { withClues(c); u(c).id = "壹"; }, /id「壹」寫法不對/);
  expectErr(c => { withClues(c); u(c).id = "book1"; }, /寫法不對/);
  expectErr(c => { withClues(c); u(c).need = []; }, /need/);
  expectErr(c => { withClues(c); delete u(c).need; }, /need/);
  expectErr(c => { withClues(c); u(c).need = ["c-hand-one", "c-hand-one"]; }, /有重複的線索/);
  expectErr(c => { withClues(c); delete u(c).hint; }, /hint/);
  expectErr(c => { withClues(c); delete u(c).from; }, /from/);
  expectErr(c => { withClues(c); u(c).text = "他沒有離開。".repeat(20); }, /太長/);
  expectErr(c => { withClues(c); u(c).text = "你看懂了：他沒有離開。"; }, /不用寫「你看懂了：」/);
  expectErr(c => { withClues(c); u(c).text = "那是一個人。"; }, /用「壹」/);
  expectErr(c => { withClues(c); u(c).text = "總統來了。"; }, /禁用字/);
  expectErr(c => { withClues(c); u(c).hint = "look here"; }, /英文字母/);
  expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand.push(clone(u(c)), clone(u(c))); }, /壹天最多/);
  expectErr(c => { withClues(c); c.files["2026-W47/d3.json"].understand = [clone(u(c))]; }, /已經用在/);
});
T("看懂：need 的線索要在同一天或更早，找不到、還沒出現都擋", () => {
  expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand[0].need = ["c-nowhere"]; }, /線索「c-nowhere」找不到/);
  expectErr(c => { withClues(c); delete c.files["2026-W47/d2.json"].understand[0].layer; }, /layer 要寫/);
  expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand[0].layer = "別的"; }, /layer 要寫/);
  expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand[0].who = ""; }, /who 要是/);
  { // 讀懂的理智檢定（11-22）
    const okSan = c => { withClues(c); Object.assign(c.files["2026-W47/d2.json"].understand[0], { san: "0/1D4", successAside: "(你把手背到身後)", failAside: "(你的手指也在動)" }); return c; };
    assert.deepStrictEqual(run(okSan(regular())).errors, [], "寫對的 san 要過");
    expectErr(c => { okSan(c); c.files["2026-W47/d2.json"].understand[0].san = "1/1D4"; }, /0\/失敗的擲法/);
    expectErr(c => { okSan(c); c.files["2026-W47/d2.json"].understand[0].san = "0/2D6"; }, /失敗最多扣/);
    expectErr(c => { okSan(c); delete c.files["2026-W47/d2.json"].understand[0].failAside; }, /successAside、failAside/);
    expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand[0].successAside = "(只有旁白)"; }, /有旁白但沒有 san/);
    assert.deepStrictEqual(run((c => { okSan(c); c.files["2026-W47/d2.json"].understand[0].sanFloor = 1; return c; })(regular())).errors, [], "sanFloor 1 要過（12-18）");
    expectErr(c => { okSan(c); c.files["2026-W47/d2.json"].understand[0].sanFloor = 0.5; }, /sanFloor/);
    expectErr(c => { withClues(c); c.files["2026-W47/d2.json"].understand[0].sanFloor = 1; }, /有 sanFloor 但沒有 san/);
  }
  expectErr(c => { withClues(c); c.files["2026-W47/d1.json"].understand = [clone(c.files["2026-W47/d2.json"].understand[0])]; delete c.files["2026-W47/d2.json"].understand; }, /要到 .* 才出現，還沒到/);
  const c = withClues(regular()); // 同一天也可以
  c.files["2026-W47/d2.json"].books[0].clue = "c-same-day"; c.files["2026-W47/d2.json"].understand[0].need = ["c-hand-one", "c-same-day"];
  assert.deepStrictEqual(run(c).errors, []);
});
T("帳本 mysteries：closeBy 過了還沒收要警告，收了就不警告，答案不印出來", () => {
  const c = regular();
  c.ledger.mysteries = { list: [{ id: "m-test", q: "測試", closeBy: "2026-W46", status: "open", truth: "測試用的謎底不能出現在輸出", clues: [] }, { id: "m-done", q: "收了", closeBy: "2026-W46", status: "closed" }, { id: "m-later", q: "還沒到", closeBy: "2027-W20", status: "open" }] };
  const r = run(c);
  assert.ok(r.warnings.some(w => /m-test.*到期了還沒收/.test(w)));
  assert.ok(!r.warnings.some(w => /m-done|m-later/.test(w)));
  assert.ok(!JSON.stringify(r).includes("測試用的謎底"));
});

// ---------- Yuga Bot 交代的任務（giver、says、done） ----------
const giver = (extra, day = 3, idx = 0) => c => { Object.assign(c.files[`2026-W47/d${day}.json`].daily[idx], { giver: "yuga", says: "R，我剛想到壹件事。B2 那邊你幫我數壹下。" }, extra || {}); };
T("Yuga 交代的任務：寫對的過（R 可以寫，done 選填）", () => {
  const c = regular(); giver({ done: "R。我就知道。" })(c);
  const r = run(c); assert.deepStrictEqual(r.errors, []);
});
T("交代人：id 要在名單裡", () => expectErr(giver({ giver: "boss" }), /不在帳本 taskGivers/));
T("交代人：別位可以交（不用寫 R）", () => { const c = regular(); giver({ giver: "postman", says: "這封信只寫了名字。你替我送壹隻佩佩過去。" })(c); const r = run(c); assert.ok(!r.errors.some(e => /giver/.test(e)), r.errors.join("; ")); });
T("交代人：別位不能寫 R", () => expectErr(giver({ giver: "clerk", says: "R，幫我記壹下。" }), /英文字母/));
T("交代人：不能寫贏輸賺賠", () => expectErr(giver({ giver: "yuga", says: "R，去打壹手，贏了算你的。" }), /不能寫「贏」/));
T("交代人：壹天可以三個、同壹位最多兩個", () => { const c = regular(); const d = c.files["2026-W47/d3.json"].daily; ["postman","clerk","number"].forEach((g, i) => Object.assign(d[i], { giver: g, says: "你去看壹眼。" })); assert.ok(!run(c).errors.some(e => /交代人|giver/.test(e))); d[2].giver = "postman"; d[1].giver = "postman"; assert.ok(run(c).errors.some(e => /最多 2 個/.test(e))); });
T("Yuga 交代的任務：says 必填", () => expectErr(giver({ says: undefined }), /says.*要有字/));
T("Yuga 交代的任務：says 太長（超過 40 字）", () => expectErr(giver({ says: "壹".repeat(41) }), /says.*太長/));
T("Yuga 交代的任務：done 太長", () => expectErr(giver({ done: "壹".repeat(41) }), /done.*太長/));
T("Yuga 交代的任務：says 的「一」要寫「壹」", () => expectErr(giver({ says: "R，我想到一件事。" }), /says.*壹/));
T("Yuga 交代的任務：done 的「一」要寫「壹」", () => expectErr(giver({ done: "R，一下就好。" }), /done.*壹/));
T("Yuga 交代的任務：禁用字", () => expectErr(giver({ says: "R，總統來過。" }), /says.*禁用字/));
T("Yuga 交代的任務：R 以外的英文字母擋", () => expectErr(giver({ says: "R，叫 Pepe 來。" }), /says.*英文字母/));
T("交代人：同壹位壹天最多 2 個", () => expectErr(c => { giver()(c); giver({}, 3, 1)(c); giver({}, 3, 2)(c); }, /最多 2 個/));
T("Yuga 交代的任務：只有 says／done 沒有 giver 會擋", () => expectErr(c => { c.files["2026-W47/d3.json"].daily[0].says = "R，測試。"; }, /要寫 giver/));
T("Yuga 交代的任務：備用週不能放", () => {
  const c = regular(); Object.assign(c.files["備用/常青1/d2.json"].daily[0], { giver: "yuga", says: "R，測試。" });
  assert.ok(has(run(c), /備用週、備用的壹天不能有交代人/));
});

T("館內股的 NPC 劇情日（week.json.npc）：對的過；店不對、日期不在這週、多寫欄位（想自己寫大小）、備用週都擋", () => {
  const ok = c => { c.files["2026-W47/week.json"].npc = { store: "food", date: "2026-11-18", name: "賣傘的老闆的餐車日" }; };
  const c = regular(); ok(c); assert.deepStrictEqual(run(c).errors, [], "對的 npc 要過");
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc.store = "bank"; }, /store 要是/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc.date = "2026-11-25"; }, /date 要是這週內的日期/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc.date = "壞"; }, /date 要是這週內的日期/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc.b = 0.9; }, /不認得「b」/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc.name = "這是壹個" + "非常".repeat(20) + "長的活動名字"; }, /太長了/);
  expectErr(c => { c.files["2026-W47/week.json"].npc = [{ store: "food" }]; }, /要寫成 \{ store, date, name \}/);
  expectErr(c => { c.files["備用/常青1/week.json"].npc = { store: "food", date: "2026-11-18", name: "x" }; }, /備用週不寫 npc/);
});

T("帳本 revealBeats：真的帳本過；格式錯、不是揭露週、破梗、露臉、地方太少都擋（docs/規劃/舊的/劇情揭露節奏.md）", () => {
  const first = k => k.ledger.revealBeats.list[0];
  assert.ok(ledger0.revealBeats.list.length >= 15, "帳本要有揭露節奏");
  expectErr(c => { first(c).id = "x1"; }, /id 要是 b01/);
  expectErr(c => { c.ledger.revealBeats.list[1].id = "b01"; }, /重複/);
  expectErr(c => { first(c).week = "2026-W48"; }, /不是揭露週/);
  expectErr(c => { c.ledger.revealBeats.list.find(b => b.id === "b02").week = "2026-W47"; }, /已經有壹筆/);
  expectErr(c => { first(c).mystery = "m-nope"; }, /不在 mysteries 裡/);
  { const c = regular(), b = c.ledger.revealBeats.list.find(x => x.id === "b02"); b.week = "2026-W47"; b.status = "skipped"; assert.ok(!has(run(c), /已經有壹筆|不是揭露週/), "跳過的揭露不佔揭露週（11-28 決定 0166）"); }
  expectErr(c => { c.ledger.revealBeats.list.find(b => b.week === "2026-W49").week = "2026-W51"; c.ledger.revealBeats.list.find(b => b.id === "b02").mystery = "m-count"; }, /不早於|照週的順序/);
  expectErr(c => { first(c).detail = "短"; }, /8～120 字/);
  expectErr(c => { first(c).detail = "差的那壹隻不是東西，是在數的那個人，牆上寫著。"; }, /破梗/);
  expectErr(c => { first(c).detail = "B1 牆上的記號旁邊，有壹張很清楚的臉在看著它。"; }, /不露臉|不能寫「臉」/);
  expectErr(c => { first(c).buildsOn = []; }, /buildsOn/);
  expectErr(c => { first(c).channels = first(c).channels.slice(0, 2); }, /至少要三種/);
  expectErr(c => { first(c).channels = [{ where: "公佈欄", clue: true }, { where: "賭場收藏" }, { where: "每週任務旁白" }]; }, /不能放 clue/);
  expectErr(c => { first(c).channels.forEach(x => { delete x.clue; }); }, /至少壹個要能放 clue/);
  expectErr(c => { first(c).channels[0].where = "大廳"; }, /不認得/);
  expectErr(c => { first(c).status = "done"; }, /status 要是/);
  expectErr(c => { first(c).status = "revealed"; first(c).revealedOn = "2026-11-25"; first(c).clues = ["c-x"]; }, /那壹週裡的日期/);
  expectErr(c => { first(c).status = "revealed"; first(c).revealedOn = "2026-11-18"; first(c).clues = []; }, /clues 要填/);
  expectErr(c => { c.ledger.revealBeats.list.find(b => b.concrete).safe = ""; }, /safe/);
  expectErr(c => { c.ledger.revealBeats = { list: "x" }; }, /revealBeats 要是/);
  const ok = regular(); first(ok).status = "revealed"; first(ok).revealedOn = "2026-11-18"; first(ok).clues = ["c-tally"];
  assert.deepStrictEqual(run(ok).errors, [], "放了的揭露填好日期和 clue 就過");
});

T("帳本 加開的揭露（extra）和子主旨 subthemes／world.layers：真的帳本過；格式錯、重複、對不上都擋", () => {
  const B = c => c.ledger.revealBeats.list, X = c => B(c).find(b => b.id === "b24"), S = c => c.ledger.main.subthemes.list[0];
  assert.deepStrictEqual(run(regular()).errors, [], "真的帳本過");
  expectErr(c => { X(c).extra = false; }, /已經有壹筆/);
  expectErr(c => { X(c).extra = "yes"; }, /extra 只能是 true/);
  expectErr(c => { B(c).find(b => b.id === "b25").extra = undefined; }, /不是揭露週/);
  expectErr(c => { const x = B(c).find(b => b.id === "b27"); x.status = "planned"; c.today = "2026-12-14"; c.due = true; }, /已經過了，還是 planned/);
  expectErr(c => { const b = B(c).find(b => b.id === "b25"); b.week = "2026-W47"; }, /已經有壹筆 m-world 的加開|要照週的順序/);
  expectErr(c => { const x = B(c).find(b => b.id === "b27"); x.mystery = "m-world"; x.status = "planned"; }, /已經有壹筆 m-world 的加開/); // 同週不同謎可以各壹筆（b25 m-world、b27 m-capital），同壹個謎不行
  expectErr(c => { B(c).find(b => b.id === "b02").mystery = "m-world"; }, /不早於/); // 正常的揭露不能放在收線週
  expectErr(c => { X(c).week = "2026-W50"; }, /不早於|照週的順序/); // 加開的也不能晚過收線週
  expectErr(c => { S(c).id = "x"; }, /id 要是 st-/);
  expectErr(c => { c.ledger.main.subthemes.list[1].id = S(c).id; }, /重複/);
  expectErr(c => { S(c).deeper = ["只有壹個問題？"]; }, /2～3 個問句/);
  expectErr(c => { S(c).sides = { 壹邊: ["a"] }; }, /兩邊以上/);
  expectErr(c => { S(c).ties.mysteries = ["m-nope"]; }, /不在 mysteries 裡/);
  expectErr(c => { S(c).seasons.main = [5]; }, /1～4 的整數/);
  expectErr(c => { c.ledger.world.layers[0].id = "層"; }, /L0、L1/);
  expectErr(c => { delete c.ledger.world.layers[1].reveal["3"]; }, /第 1～4 季/);
  expectErr(c => { c.ledger.weeks["2026-W46"].subthemes = { main: "st-nope", side: [] }; }, /不在 main.subthemes 裡/);
  expectErr(c => { c.ledger.weeks["2026-W46"].subthemes = { main: "st-trace", side: ["st-trace"] }; }, /不能跟 main 同壹條/);
  expectErr(c => { c.ledger.weeks["2026-W46"].subthemes = { main: "st-trace", side: ["st-price", "st-name"] }; }, /最多 1 條/);
  expectErr(c => { c.ledger.weeks["2026-W46"].subthemes = { main: "st-trace", side: [], touched: { d9: ["st-trace"] } }; }, /d1～d7/);
  const w = regular(); w.ledger.weeks["2026-W47"] = Object.assign({}, w.ledger.weeks["2026-W46"], { subthemes: { main: "st-trace", side: [] } });
  assert.ok(run(w).warnings.some(x => /連續兩週主打同壹條/.test(x)), "連續兩週同壹條主打要警告");
});

T("預告的活動（week.json.fest）：對的過；最多 2 個、店不對、日期不在這週、多寫欄位（想自己寫機率）、同店同天、跟劇情日同店同天、備用週都擋", () => {
  const ok = c => { c.files["2026-W47/week.json"].fest = [{ store: "food", date: "2026-11-18", name: "夜市週" }, { store: "bj", date: "2026-11-19", name: "牌桌夜" }]; };
  const c = regular(); ok(c); assert.deepStrictEqual(run(c).errors, [], "對的 fest 要過");
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].fest.push({ store: "job", date: "2026-11-20", name: "x" }); }, /最多 2 個/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].fest[0].store = "bank"; }, /store 要是/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].fest[0].date = "2026-11-25"; }, /date 要是這週內/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].fest[0].p = 0.9; }, /不認得「p」/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].fest[1] = { store: "food", date: "2026-11-18", name: "又一個" }; }, /同一家店同一天/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].npc = { store: "bj", date: "2026-11-19", name: "劇情日" }; }, /跟劇情日/);
  expectErr(c => { c.files["備用/常青1/week.json"].fest = [{ store: "food", date: "2026-11-18", name: "x" }]; }, /備用週不寫 fest/);
});

T("世界事件（week.json 的 sanEvents、unrest、moodEvent）：對的過；id 不存在、文化部、劇情角色、日期不在這週、數字太大或 0、多寫欄位（想寫理由）、同對象同天、太多筆、備用週都擋", () => {
  const W = c => c.files["2026-W47/week.json"], ok = c => { W(c).sanEvents = [{ date: "2026-11-18", npc: "c-bus", n: -5 }]; W(c).unrest = [{ date: "2026-11-19", unit: "g-island", n: 8 }]; W(c).moodEvent = [{ date: "2026-11-20", n: -10 }]; };
  const c = regular(); ok(c); assert.deepStrictEqual(run(c).errors, [], "對的要過");
  expectErr(c => { ok(c); W(c).sanEvents[0].npc = "v-nobody"; }, /npc 要是旅客或委託人/); expectErr(c => { ok(c); W(c).sanEvents[0].npc = "t-yuga"; }, /npc 要是旅客或委託人/);
  expectErr(c => { ok(c); W(c).unrest[0].unit = "u-culture"; }, /unit 要是頂層集團/); expectErr(c => { ok(c); W(c).unrest[0].unit = "g-zz"; }, /unit 要是頂層集團/);
  expectErr(c => { ok(c); W(c).sanEvents[0].date = "2026-11-25"; }, /date 要是這週內/); expectErr(c => { ok(c); W(c).sanEvents[0].n = 11; }, /n 要是/); expectErr(c => { ok(c); W(c).unrest[0].n = 0; }, /n 要是/); expectErr(c => { ok(c); W(c).moodEvent[0].n = 30; }, /n 要是/);
  expectErr(c => { ok(c); W(c).sanEvents[0].note = "因為某某事件"; }, /不認得「note」/); expectErr(c => { ok(c); W(c).sanEvents.push({ date: "2026-11-18", npc: "c-bus", n: 1 }); }, /同一個對象同一天/);
  expectErr(c => { ok(c); W(c).moodEvent = [1, 2, 3, 4].map(d => ({ date: "2026-11-1" + (5 + d), n: 1 })); }, /最多 3 個/); expectErr(c => { c.files["備用/常青1/week.json"].unrest = [{ date: "2026-11-18", unit: "g-island", n: 1 }]; }, /備用週不寫 unrest/);
});

T("劇情經濟事件（week.json.econ）：對的過；種類不認得、日期不在這週、等級超過、多寫欄位（想自己寫比例）、同種兩個、動錢的超過每週上限、備用週都擋", () => {
  const ok = c => { c.files["2026-W47/week.json"].econ = [{ kind: "foreign", date: "2026-11-18", level: 2, name: "外面來的客人" }, { kind: "audit", date: "2026-11-20", level: 1, name: "對帳日" }]; };
  const c = regular(); ok(c); assert.deepStrictEqual(run(c).errors, [], "對的 econ 要過");
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ[0].kind = "printMoney"; }, /kind 要是/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ[0].date = "2026-11-25"; }, /date 要是這週內/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ[0].level = 9; }, /level 要是 1～3/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ[0].pct = 90; }, /不認得「pct」/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ.push({ kind: "foreign", date: "2026-11-19", level: 1, name: "又" }); }, /同種的事件壹週只能壹個/);
  expectErr(c => { ok(c); c.files["2026-W47/week.json"].econ.push({ kind: "bondWindow", date: "2026-11-19", level: 1, name: "窗" }, { kind: "artFreeze", date: "2026-11-21", level: 3, name: "凍" }); }, /壹週最多 2 個/);
  expectErr(c => { c.files["備用/常青1/week.json"].econ = [{ kind: "audit", date: "2026-11-18", level: 1, name: "x" }]; }, /備用週不寫 econ/);
});

T("帳本 main.units（兩週壹段）、world.mapPlan、weeks.<週>.unit：真的帳本過；格式錯、不連續、對不上都擋", () => {
  const U = c => c.ledger.main.units, P = c => c.ledger.world.mapPlan.list;
  { const c = regular(); assert.deepStrictEqual(run(c).errors, [], "真的帳本要過"); }
  expectErr(c => { U(c)[1].weeks = ["2026-W49", "2026-W51"]; }, /連續的兩週/);
  expectErr(c => { U(c)[2].weeks = ["2026-W52", "2026-W53"]; U(c)[2].beatWeek = "2026-W52"; U(c)[2].echoWeek = "2026-W53"; }, /不能空週或重疊|要接在上壹段/);
  expectErr(c => { U(c)[0].beatWeek = "2026-W48"; }, /beatWeek 要是第 1 週/);
  expectErr(c => { U(c)[0].beats.push("b99"); }, /不在 revealBeats/);
  expectErr(c => { U(c)[0].beats.push("b02"); }, /不在這壹段/);
  expectErr(c => { U(c)[1].closes.push("m-you"); }, /不在這壹段/);
  expectErr(c => { U(c)[0].groups.main.push("g-nope"); }, /不在 content\/world\/units/);
  expectErr(c => { U(c)[0].town.push("v-nope"); }, /不在 content\/npc/);
  expectErr(c => { U(c)[0].map.push("m-nope"); }, /不在 world.mapPlan/);
  expectErr(c => { U(c)[0].layers.push("L9"); }, /不在 world.layers/);
  expectErr(c => { U(c)[0].subthemes["2026-W47"].side = ["st-count"]; }, /side 不等於 main|id 在 main.subthemes/);
  expectErr(c => { U(c)[0].title = "第一段"; }, /用「壹」/);
  expectErr(c => { U(c)[0].tell = []; }, /tell 要是/);
  expectErr(c => { P(c)[0].date = "2027-03-01"; }, /date 要是這壹段/);
  expectErr(c => { P(c)[0].x = 120; }, /x 要是 0～100/);
  expectErr(c => { P(c)[1].id = P(c)[0].id; }, /重複/);
  expectErr(c => { c.ledger.weeks["2026-W46"].unit = "u1"; }, /不在任何壹段/);
  { const c = regular(); c.ledger.weeks["2026-W47"] = Object.assign({}, c.ledger.weeks["2026-W47"] || {}, { unit: "u2", unitRole: "beat" }); const r = run(c); assert.ok(r.errors.some(e => /unit 要是 u1/.test(e)), r.errors.slice(0, 3).join("\n")); }
  { const c = regular(); c.ledger.weeks["2026-W47"] = Object.assign({}, c.ledger.weeks["2026-W47"] || {}, { unit: "u1", unitRole: "echo" }); const r = run(c); assert.ok(r.errors.some(e => /unitRole 要是 beat/.test(e))); }
  { const c = regular(); delete c.ledger.main.units; assert.deepStrictEqual(run(c).errors, [], "沒有 main.units 的舊帳本照常"); }
});
T("館外地圖資料 content/map/館外.json：對的過；後面的、破梗、格式錯都擋", () => {
  const good = () => ({ version: 1, spots: [{ id: "m-alley", name: "巷口", layer: "L1", from: "2026-11-16", x: 30, y: 78, icon: "lamp", line: "路燈下有人在數街。", need: "c-small-map", source: "2026-W47/b24" }] });
  // 寫到 11-22 了：計畫在那之前的點都要在地圖上（沒放會擋「地圖落後」，下面最後壹條）
  const withMap = (mut) => { const c = regular(); c.map = good(); c.ledger.world.mapPlan.list.filter(p => p.date <= "2026-11-22" && p.id !== "m-alley").forEach(p => c.map.spots.push({ id: p.id, name: p.name, layer: p.layer === "L0" ? "L1" : p.layer, from: p.date, x: p.x, y: p.y, icon: "pin", line: "路燈下有人在數街。", source: "2026-W47/b24" })); if (mut) mut(c); return c; };
  assert.deepStrictEqual(run(withMap()).errors, [], "對的地圖資料要過");
  expectErr(c => { c.map = good(); }, /地圖落後/);
  expectErr(c => { c.map = good(); c.map.spots[0].from = "2027-03-01"; }, /不能先寫/);
  expectErr(c => { c.map = good(); c.map.spots[0].line = "整本帳只是壹頁，別的館也在對帳"; c.ledger.mysteries.list[0].truth = "整本帳只是壹頁，別的館也在對帳。"; }, /破梗/);
  expectErr(c => { c.map = good(); c.map.spots[0].need = "小地圖"; }, /need 要是線索 id/);
  expectErr(c => { c.map = good(); c.map.spots[0].npc = ["c-umbrella"]; }, /不認得「npc」/);
  expectErr(c => { c.map = good(); c.map.spots[0].line = "第一個小正字。"; }, /用「壹」/);
  expectErr(c => { c.map = good(); c.map.spots[0].layer = "L9"; }, /layer 要是/);
  expectErr(c => { c.map = good(); c.map.spots[0].source = "2026-W47/b99"; }, /不在 revealBeats/);
  expectErr(c => { c.map = good(); c.map.spots.push(c.map.spots[0]); }, /重複/);
  expectErr(c => { c.map = good(); c.map.spots[0].extra = 1; }, /不認得「extra」/);
});

T("幕（12-18）：格式、id 不重複、最後壹個選項不能 again、書的 unlock scene 要找得到", () => {
  const sc = () => ({ id: "s-test", title: "壹", until: "2026-11-25", plate: "blank", dream: true, beats: [{ text: "甲 {name}", show: "glass" }, { ask: [{ label: "不說", again: "又敲了壹次。", max: 3 }, { label: "說" }] }] });
  const ok = c => { c.files["2026-W47/d2.json"].scene = sc(); return c; };
  assert.deepStrictEqual(run(ok(regular())).errors, [], "寫對的幕要過");
  const withBook = c => { ok(c); c.files["2026-W47/d2.json"].books[0].unlock = { type: "scene", scene: "s-test" }; return c; };
  assert.deepStrictEqual(run(withBook(regular())).errors, [], "書等這壹幕要過");
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].books[0].unlock = { type: "scene", scene: "s-nope" }; }, /不是這週到這天為止的幕/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.id = "壞"; }, /s- 開頭/);
  expectErr(c => { ok(c); c.files["2026-W47/d3.json"].scene = sc(); }, /已經用在/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.beats[1].ask[1].again = "x"; }, /最後壹個選項不能寫 again/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.until = "2026-12-31"; }, /until/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.plate = "gone"; }, /plate 只能是/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.dream = "yes"; }, /dream 只能寫 true/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.beats[0].show = "sky"; }, /show 只能是/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.beats[0].text = "一句"; }, /用「壹」/);
  expectErr(c => { ok(c); c.files["2026-W47/d2.json"].scene.beats.push({ ask: [{ label: "好" }, { label: "不好" }], record: true }, { ask: [{ label: "好" }, { label: "不好" }], record: true }); }, /record 的問題壹幕最多壹個/);
});

// 稀有的特展畫（Issue 1722）
const rareDay = (date, rarity, id = "x" + date, extra = {}) => ({ date, show: { works: [Object.assign({ id, art: "portrait", rarity }, extra)] } });
const rareFiles = (...days) => Object.fromEntries(days.map((d, i) => [`2026-W${50 + i}/d1.json`, d]));
const rare = (days, held = 60) => rarityErrors(rareFiles(...days), held).map(x => x.msg).join("；");
T("珍藏 14 天內最多 1 幅、孤品 60 天內最多 1 幅", () => {
  assert.strictEqual(rare([rareDay("2027-01-05", 2), rareDay("2027-01-19", 2)]), "", "剛好 14 天可以");
  assert.match(rare([rareDay("2027-01-05", 2), rareDay("2027-01-18", 2)]), /14 天內珍藏最多 1 幅/);
  assert.match(rare([rareDay("2027-01-05", 2, "a"), rareDay("2027-01-05", 2, "b")]), /14 天內/);
  assert.strictEqual(rare([rareDay("2027-01-05", 3), rareDay("2027-03-06", 3)]), "", "剛好 60 天可以");
  assert.match(rare([rareDay("2027-01-05", 3), rareDay("2027-03-05", 3)]), /60 天內孤品最多 1 幅/);
  assert.strictEqual(rare([rareDay("2027-01-05", 2), rareDay("2027-01-06", 3)]), "", "兩級分開算");
  assert.strictEqual(rare([rareDay("2027-01-05", 1), rareDay("2027-01-06", 1)]), "", "少見不限");
});
T("孤品要先調持有上限；分版的畫、備用不能放；rarity 寫錯擋下", () => {
  assert.match(rare([rareDay("2027-01-05", 3)], 40), /heldPct 要先調到 60/);
  assert.match(rare([rareDay("2027-01-05", 2, "a", { vote: "write" })]), /分版/);
  assert.match(rarityErrors({ "備用/常青1/d1.json": rareDay(undefined, 2) }, 60)[0].msg, /備用/);
  expectErr(c => { c.files["2026-W47/d1.json"].show.works[0].rarity = 4; }, /rarity 要是 0～3/);
  expectErr(c => { const w = c.files["2026-W47/d1.json"].show.works; w[0].rarity = 2; w[1].rarity = 2; }, /14 天內珍藏最多 1 幅/);
});
T("展過的畫不能改稀有度（明天以後的可以）", () => {
  const before = rareFiles(rareDay("2027-01-05", 2, "a"), rareDay("2027-02-05", 0, "b"));
  const after = rareFiles(rareDay("2027-01-05", 0, "a"), rareDay("2027-02-05", 2, "b"));
  const E = shownRarityErrors(before, after, "2027-01-05");
  assert.strictEqual(E.length, 1); assert.match(E[0], /「a」.*從 珍藏 改成 尋常/);
  assert.deepStrictEqual(shownRarityErrors(before, before, "2027-03-01"), []);
  // 沒寫 rarity 的畫，改畫框也會變少見
  const plain = rareFiles(rareDay("2027-01-05", undefined, "c")), gold = rareFiles(rareDay("2027-01-05", undefined, "c", { frame: "gold" }));
  assert.match(shownRarityErrors(plain, gold, "2027-01-05")[0], /從 尋常 改成 少見/);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
