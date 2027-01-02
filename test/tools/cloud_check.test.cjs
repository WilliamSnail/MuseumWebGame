// 瀏覽器檢查在 GitHub 上分份跑（tools/check/cloud_check.cjs，12-23）：不能漏畫面、少一份要算沒過、輸入不能塞指令
const assert = require("assert"), fs = require("fs"), path = require("path");
const { plan, deal, sum, limit, listOf, minutes, LONG, SLOWEST, STOP_MIN, TOP, CAS } = require("../../tools/check/cloud_check.cjs"), R = require("../../tools/check/ui_reach.cjs"), U = require("../../tools/check/ui_check.cjs");
{ const before = Object.keys(R.SIZES).join(); require("../../tools/check/ui_reach_live.cjs"); assert.strictEqual(Object.keys(R.SIZES).join(), before, "玩到一半那支多的大小放自己的表：寫進共用的表，平常每個畫面都會多量一種（12-24）"); }
const got = p => p.flatMap(j => j.cmd[j.cmd.indexOf("--screens") + 1].split(",")).sort(), ids = l => [...new Set(l.map(s => s.id))].sort();
const cas = l => l.filter(x => x.startsWith("casino")).length; // 賭場的樣子
assert.deepStrictEqual(got(plan("reach")), R.SCREENS.filter(s => !s.named).map(R.keyOf).sort(), "點擊檢查的每種樣子都有分到，而且只分到一次");
{ const all = got(plan("reach")), l = R.SCREENS.filter(s => !s.named).map(R.keyOf); assert.strictEqual(new Set(l).size, l.length, "同一種樣子不要排兩次：會量兩遍，分台只算一遍，那台就超過時間"); assert.deepStrictEqual(R.SCREENS.filter(s => s.named).map(R.keyOf).filter(k => all.includes(k)), [], "寫了點名才量的，全部跑的時候不要量"); }
{ const N = R.SCREENS.filter(s => s.named).map(R.keyOf); const g = got(plan("reach", N.join(","))); assert.deepStrictEqual(N.filter(k => g.filter(x => x === k).length !== 1), [], "點名才量的，點名就量得到，而且只量一次"); }
{ // 帽子打開那天會忘記拿掉 named：總開關打開了，帽子的畫面要嘛平常就量，要嘛 named 寫成為什麼點名才量（12-24）
  const left = (open, l) => (open ? l.filter(x => x.named === true && /:hat|:worn/.test(x.id)).map(R.keyOf) : []), { NUM } = require("../../shared/core/config.js");
  assert.deepStrictEqual([left(true, [{ id: "pass:hats", named: true }, { id: "crate:wornout", named: true }, { id: "pass:hats0" }, { id: "pass:hats1", named: "少見" }, { id: "lobby", named: true }]).length, left(false, [{ id: "pass:hats", named: true }]).length], [2, 0], "這條檢查自己抓得到");
  assert.deepStrictEqual(left(NUM.hats.open, R.SCREENS), [], "帽子打開了：重要的拿掉 named，少見的 named 寫原因（ui_check.cjs、ui_reach.cjs）"); assert.deepStrictEqual(left(NUM.hats.open, U.SCREENS), [], "版面檢查也是");
  { const k = l => new Set(l.map(R.keyOf)), a = k(R.SCREENS.filter(x => x.named)); assert.deepStrictEqual([...k(R.SCREENS.filter(x => !x.named))].filter(x => a.has(x)), [], "同一種樣子，不能一份點名才量、一份平常就量"); }
  for (const id of ["pass:hats", "fusion2:hats", "workshop:hats:皇冠", "workshop:hats0:毛帽", "codex:hats:open", "crate:hatpick", "crate:hatson"]) assert.ok(R.SCREENS.some(x => x.id === id && !x.named), id + " 平常就要量到");
}
{ const p = plan("reach").map(j => j.cmd[j.cmd.indexOf("--screens") + 1].split(",")); const slow = Math.max(...p.map(minutes)), avg = p.map(minutes).reduce((a, b) => a + b) / p.length;
  assert.ok(Math.max(...p.map(cas)) <= CAS, "賭場的樣子很多：要拆到好幾台，不然那台每次都超過時間（12-24）");
  assert.ok(LONG * SLOWEST <= STOP_MIN, `一台上限 ${LONG} 分鐘，遇到慢的機器（${SLOWEST} 倍）要 ${(LONG * SLOWEST).toFixed(1)} 分鐘，超過 ${STOP_MIN} 會被停掉：把 LONG 調低，不要加機器`);
  assert.ok(slow <= LONG, `最慢的那台估 ${slow.toFixed(1)} 分鐘，超過 ${LONG}（平均 ${avg.toFixed(1)}，開了 ${p.length} 台、最多 ${TOP} 台）：平均也快到上限，先看倍數是不是過時（reach_same.cjs --heavy），真的滿了再刪，從 ui_reach.cjs 的 SAME 上面那行開始看；平均還很低，才是分得不平均`); assert.ok(plan("reach").every(j => j.cmd.includes("--exact")), "只跑分到的那一種，不要連同一個畫面的其他樣子一起跑"); }
assert.deepStrictEqual(got(plan("reach", "lobby")), R.SCREENS.filter(s => s.id === "lobby").map(R.keyOf).sort(), "指名畫面＝它的每種樣子都量"); assert.throws(() => plan("reach", "沒有這個"), /沒有這個畫面/);
{ const W = [3, 3, 2, 2, 2], sums = deal(W, 2, x => x).map(l => l.reduce((a, b) => a + b)); assert.deepStrictEqual(sums, [6, 6], "放完要再換：只用「重的先放」會分成 7 和 5（12-24）");
  const two = l => l.filter(x => x === 3).length < 2; assert.ok(deal([3, 3, 2, 2, 2], 2, x => x, two).every(two), "不行的放法不換（賭場不要擠在同一台）"); }
{ const { same, heavies } = require("../../tools/check/reach_same.cjs"), l = same([{ id: "甲", size: "p375", ms: 180000, keys: ["買", "賣"] }, { id: "乙", size: "p375", ms: 270000, keys: ["買"] }, { id: "乙", size: "d1707", ms: 270000, keys: ["買"], hit: ["買 ← 圖"] }]);
  assert.deepStrictEqual(l.map(o => [o.id, o.min, o.only, o.like, o.pct, o.bad.length]), [["乙", 3, [], "甲", 1, 1], ["甲", 1, ["賣"], "乙", .5, 0]], "哪幾種樣子重複（reach_same.cjs）：多餘的排前面，只有它抓到的問題要列出來");
  // 倍數對照：平常的畫面一種 1 分鐘、抱枕室一種 3 分鐘＝3 倍；同一種樣子量兩遍的只算一次
  const h = heavies([{ id: "lobby", size: "p375", ms: 180000 }, { id: "pillow+下注", size: "p375", ms: 540000 }, { id: "pillow+下注", size: "p375", ms: 540000 }]);
  assert.deepStrictEqual(h.map(o => [o.name.includes("pillow"), Math.round(o.real), o.n]), [[true, 3, 1], [false, 1, 1]], "表上的倍數跟量到的對照（--heavy）"); }
{ // 全部量完自己提醒倍數過時：表上的倍數跟量到的差很多要說；只有一兩種、差不到兩成的不說
  const { stale } = require("../../tools/check/reach_same.cjs"), { HEAVY } = require("../../tools/check/cloud_check.cjs"), x = HEAVY.find(([re]) => re.test("pillow+下注"))[1], mk = k => ["lobby", "roll", "book", ...["甲", "乙", "丙"].map(n => "pillow+" + n)].map(id => ({ id, size: "p375", ms: 180000 * (/pillow/.test(id) ? x * k : 1) }));
  assert.deepStrictEqual([stale(mk(1.6)).length, stale(mk(.5)).length, stale(mk(1.1)).length, stale(mk(1.6).slice(0, 5)).length], [1, 1, 0, 0], "倍數差兩成以上要提醒"); assert.ok(/還有空位/.test(stale(mk(.5))[0]) && /超過時間/.test(stale(mk(1.6))[0])); }
{ // 同一頁量兩次的不量，接手的那種一定要在，不然就沒人量了
  const has = R.SCREENS.filter(s => !s.named).map(R.keyOf); for (const [a, b] of Object.entries(R.SAME)) { assert.ok(!has.includes(a), a + " 不用再量"); assert.ok(has.includes(b), a + " 靠 " + b + " 量，那個不見了：把 " + a + " 從 SAME 拿掉"); } }
const mark = l => l.filter(x => x.name === "大標誌").length, noMark = l => l.filter(x => !["大標誌", "畫面交換", "畫面交換:換房", "減少動態", "檔案沒載到", "放著不動", "拚經濟電腦", "拚經濟手機", "換頁卡不卡"].includes(x.name) && !/^立體動畫\d$/.test(x.name)); // 賭場等待的大標誌是另外一支，跟著版面檢查跑
assert.deepStrictEqual(got(noMark(plan("ui"))), ids(U.SCREENS.filter(s => !s.needLogin)), "版面檢查也是");
assert.deepStrictEqual(plan("ui", "畫面交換").map(x => [x.cmd[0], x.cmd[x.cmd.indexOf("--only") + 1]]), [["tools/check/swap_check.cjs", "看畫"], ["tools/check/swap_check.cjs", "換房"]], "指名畫面交換＝兩份都跑"); assert.ok(plan("ui").some(x => x.name === "畫面交換"));
assert.deepStrictEqual(plan("ui", "立體動畫:展廳亮燈").map(x => x.cmd.join(" ")), ["tools/check/fx_shot.cjs --out cloud_out/fx --only 展廳亮燈"], "指名壹種，只跑那種"); { const l = plan("ui").filter(x => /^立體動畫/.test(x.name)).map(x => x.cmd[x.cmd.indexOf("--only") + 1].split(",")); assert.deepStrictEqual(l.flat().sort(), Object.keys(require("../../tools/check/fx_shot.cjs").CASES).sort(), "拆成幾份，每一種剛好量一次"); assert.ok(l.length === 9 && plan("ui").filter(x => /個畫面/.test(x.name)).length >= 3, "拆出來的不搶量畫面的機器"); }
assert.deepStrictEqual([mark(plan("ui")), plan("ui").length <= require("../../tools/check/cloud_check.cjs").SLOTS + 6 /* 立體動畫拆成九份、畫面交換兩份，位子不夠就排一下 */, mark(plan("ui", "lobby")), plan("ui", "大標誌").length, mark(plan("ui", "大標誌")), mark(plan("reach"))], [1, true, 0, 1, 1, 0], "大標誌：全部跑的時候帶到，指名才單獨跑");
assert.ok(plan("mid").length <= limit, `一起跑的走法超過 ${limit} 台：併進別組，或放進 ASKED（指名才跑）`); assert.strictEqual(plan("mid", "帽子甲").length, 1, "指名的走法叫得到");
assert.deepStrictEqual(plan("mid", "腳本:bj_think").map(j => j.script), ["bj_think"], "指名的實測腳本"); assert.throws(() => plan("mid", "腳本:lib"), /walk/, "共用零件不能當腳本跑"); assert.throws(() => plan("mid", "腳本:bj_think,德州"), /混/);
{ const { SLOTS, slotted } = require("../../tools/check/cloud_check.cjs"), read = f => fs.readFileSync(path.join(__dirname, "../../.github/workflows", f), "utf8");
  for (const n of [0, 1, 7, 512]) assert.ok(slotted(plan("reach"), n).every(j => j.slot >= 0 && j.slot < SLOTS));
  assert.strictEqual(new Set(slotted(plan("reach"), 3).map(j => j.slot)).size, plan("reach").length, "單獨跑一組時每台各有位子");
  assert.ok(SLOTS <= 15 && /group: browser-slot-\$\{\{ matrix\.job\.slot \}\}\s+queue: max/.test(read("browser-check.yml").replace(/\r/g, "")), "部署和 CI 要留得到機器");
  assert.ok(/types: \[closed\]/.test(read("browser-cancel.yml")) && /merged/.test(read("browser-cancel.yml"))); }
// 空的位子先派（01-02：照編號綁死，量 3 分鐘排 20 分鐘）
{ const { SLOTS, DAILY, slotted, busySlots } = require("../../tools/check/cloud_check.cjs"), of = l => l.map(j => j.slot), three = [{}, {}, {}];
  const busy = busySlots(["1（9 種樣子） 〔0〕", "版面 / 大標誌 〔1〕", "版面 / 大標誌 〔1〕", "分工", "iPhone 〔mac〕"]); assert.deepStrictEqual([busy[0], busy[1], busy[2], busy.length], [1, 2, 0, SLOTS]);
  assert.ok(of(slotted(three, 0, false, busy)).every(s => s > 1), "有空的就不排到有人的後面");
  const full = Array(SLOTS).fill(2); full[7] = 0; full[9] = 1; assert.deepStrictEqual(of(slotted(three, 0, false, full)), [7, 7, 9], "排最少的");
  assert.notStrictEqual(slotted([{}], 1)[0].slot, slotted([{}], 2)[0].slot, "兩組同時分工、都看到全空：照編號錯開");
  assert.ok(of(slotted(Array(20).fill({}), 3, true)).every(s => s >= SLOTS - DAILY), "每天那次只用後面幾個，PR 一定有位子"); }
// 重跑過了的不算沒量完；打錯的大小先擋
{ const d = require("../tmp_dir.cjs").tmpDir("cloudchk_"); fs.writeFileSync(path.join(d, "a.txt"), "# 大標誌｜結束碼 0｜9 秒\n⚠ 重跑：大標誌 超過 9 分鐘停住了，換新的瀏覽器整份重跑一次\n都對");
  assert.deepStrictEqual([sum("ui", d, 1).unfinished, sum("ui", d, 1).ok], [[], true]); }
assert.throws(() => plan("ui", "lobby", "p375"), /可以填：phone、desktop/); assert.throws(() => plan("reach", "lobby", "phone"), /可以填/);
assert.deepStrictEqual(plan("ui", "圖書館:拉著翻").map(j => j.name).sort(), ["圖書館:拉著翻", "圖書館:拉著翻:手機"]);
assert.ok(!plan("ui").some(j => j.name.startsWith("圖書館:拉著翻")), "指名才跑的不會跟著全部一起跑");
assert.ok(plan("reach").length <= TOP, "不要把 GitHub 的位子佔滿，別人的檢查會排隊");
{ const p = plan("reach", "lobby,signin", "p375"), n = R.SCREENS.filter(s => ["lobby", "signin"].includes(s.id)).length; assert.deepStrictEqual([got(p).length, p.length, plan("reach", "signin").length], [n, Math.ceil(n / 10), 1], "指名畫面又指名大小（PR）：一台約十種樣子"); const q = plan("reach", "lobby,signin"); assert.strictEqual(q.length, Math.min(limit, Math.ceil(got(q).length / 2)), "沒指名大小：一台至少兩種（最多 limit 台）"); } assert.deepStrictEqual(plan("bank", "一直更新").map(j => j.name), ["一直更新"], "銀行可以只重跑一份"); assert.throws(() => plan("bank", "沒有這份"), /沒有這一份/); assert.ok(plan("reach", "lobby", "p375")[0].cmd.join(" ").includes("--sizes p375"));
assert.deepStrictEqual(deal([1, 2, 3, 4, 5], 2), [[1, 3, 5], [2, 4]]); assert.deepStrictEqual(deal([1], 9), [[1]]);
for (const bad of ["lobby;rm -rf", "$(x)", "a b", "`x`", "a\nb", "a|b", "a>b"]) assert.throws(() => plan("reach", bad), /只能寫名字/, bad);
assert.deepStrictEqual(got(plan("reach", "bank:外匯:pos?fxa=big")), ["bank:外匯:pos?fxa=big"], "名字裡有 ? 的畫面也要指名得到（12-24：補量時兩個畫面量不到）");
assert.ok(plan("reach", "lobby")[0].cmd.includes("--whole") && !plan("reach").some(j => j.cmd.includes("--whole")), "指名畫面才存整張照片");
assert.throws(() => plan("別的"), /其中一個/);
{ const d = require("../tmp_dir.cjs").tmpDir("cloudchk_"), w = (n, t) => fs.writeFileSync(path.join(d, n), t);
  w("a.txt", "# 1｜結束碼 0｜9 秒\n都過了"); w("0.json", JSON.stringify([{ id: "lobby", size: "p375", hit: [], lost: [], n: 3 }]));
  assert.strictEqual(sum("reach", d, 1).ok, true); assert.strictEqual(sum("reach", d, 2).ok, false, "少一份就不能說沒問題");
  assert.deepStrictEqual([sum("reach", d, 1).less, sum("reach", d, 3).less], [0, 2], "少幾份說得出來"); w("a.txt", "# 1｜結束碼 null｜1020 秒\n.....\n✗ 17 分鐘還沒量完，先停，留下量到的。這一份：casino"); { const r = sum("reach", d, 1); assert.deepStrictEqual([r.ok, r.less, r.rows.length], [false, 1, 1], "量到一半的：算不完整，量到的留著"); assert.ok(r.lines.join("\n").includes("這一份：casino")); } w("a.txt", "# 1｜結束碼 0｜9 秒\n都過了");
  w("0.json", JSON.stringify([{ id: "lobby", size: "p375", hit: ["甲 ← 乙"], lost: [], n: 3 }])); assert.strictEqual(sum("reach", d, 1).ok, false, "有點不到的要算沒過"); assert.deepStrictEqual(sum("ui", d, 1).screens, [], "版面的畫面名字看印出來的行");
  w("0.json", "[]"); assert.strictEqual(sum("reach", d, 1).ok, false, "一次都沒量到不能算過");
  w("a.txt", "# 1｜結束碼 1｜9 秒\n✗ 壞了"); const r = sum("ui", d, 1); assert.ok(!r.ok && r.lines.join("\n").includes("✗ 壞了")); w("a.txt", "# 1｜結束碼 0｜9 秒\n⚠ 幾乎沒有字：a"); assert.ok(sum("ui", d, 1).lines.join("\n").includes("⚠ 幾乎沒有字"), "警告也要看得到"); fs.rmSync(d, { recursive: true, force: true }); }
{ // 版面和點擊在同一次流程裡（12-28）：結果照種類分開拿；份數對不上是不完整，不是沒過
  const y = fs.readFileSync(path.join(__dirname, "../../.github/workflows/browser-check.yml"), "utf8");
  assert.ok(/name: out-\$\{\{ env\.KIND \}\}-\$\{\{ strategy\.job-index \}\}/.test(y) && /pattern: out-\$\{\{ env\.KIND \}\}-\*/.test(y), "上傳、下載都要帶種類");
  const d = require("../tmp_dir.cjs").tmpDir("cloudmix_"), put = (n, t) => fs.writeFileSync(path.join(d, n), t);
  for (let i = 0; i < 4; i++) put(i + ".txt", `# ${i + 1}（3 個畫面）｜結束碼 0｜9 秒\n沒有發現新問題`);
  const more = sum("ui", d, 3); assert.ok(!more.ok && more.less > 0 && more.lines.join("").includes("分成 3 份，回來 4 份"), "多出來的要算不完整");
  assert.ok(sum("ui", d, 5).less > 0 && sum("ui", d, 4).less === 0 && sum("ui", d, 4).ok);
  fs.rmSync(d, { recursive: true, force: true });
}
{ // 貼標籤量畫面（12-28）：留言的那一段照跑一次。沒量完不能寫成過；傳來的怪字丟掉；同一個 PR 只留一則
  const y = fs.readFileSync(path.join(__dirname, "../../.github/workflows/ui-check-label.yml"), "utf8").replace(/\r/g, "");
  assert.ok(!/^\s*pull_request_target:/m.test(y) && !/actions\/checkout/.test(y.split("\n  reply:\n")[1]) && y.split("actions/checkout").length === 2 && /head\.repo\.full_name == github\.repository/.test(y));
  const code = y.split("          script: |\n")[1].replace(/^ {12}/gm, ""), run = new (Object.getPrototypeOf(async () => {}).constructor)("github", "context", "process", code);
  const go = async (env, comments) => { const said = []; const issues = { listComments: 0, createComment: async a => said.push(["new", a.body]), updateComment: async a => said.push(["edit", a.body]), removeLabel: async a => said.push(["unlabel", a.name]) };
    await run({ rest: { issues }, paginate: async () => comments }, { payload: { pull_request: { number: 1 } }, repo: { owner: "o", repo: "r" }, serverUrl: "https://x", runId: 9 }, { env }); return said; };
  (async () => {
    let r = await go({ UI: "pass", REACH: "", SHA: "abcdef0123" }, []); assert.ok(r[0][0] === "new" && /版面：過/.test(r[0][1]) && /點擊：沒量完/.test(r[0][1]) && r[1][1] === "ui-check", r[0][1]);
    r = await go({ UI: "fail", UI_SCREENS: "lobby,@someone [x](y),bank:股票", REACH: "incomplete", SHA: "a" }, [{ id: 5, user: { login: "github-actions[bot]" }, body: "<!-- ui-check -->\n舊的" }]);
    assert.ok(r[0][0] === "edit" && r[0][1].includes("`lobby`、`bank:股票`") && !r[0][1].includes("@someone") && /點擊：沒量完/.test(r[0][1]), r[0][1]);
    r = await go({ UI_RUN: "false", REACH_RUN: "true", REACH: "pass", REACH_PICK: "casino,casino:德州", SHA: "a" }, []); assert.ok(/版面：沒有要量的/.test(r[0][1]) && /點擊：過。量了 2 個：`casino`、`casino:德州`/.test(r[0][1]), r[0][1]);
    r = await go({ UI_RUN: "true", UI: "pass", UI_PICK: "", SHA: "a" }, []); assert.ok(/版面：過。量了全部/.test(r[0][1]), r[0][1]);
  })().catch(e => { console.error(e); process.exit(1); });
}
{ // 撥時鐘（12-24）：會改整台電腦的時間，只能在 GitHub 的機器跑；指名才跑；它不量按鈕，不能說成「沒有量到」
  const W = require("../../tools/check/clock_walk.cjs"), at = W.TIMES.map(t => t.at);
  assert.ok(W.canSet({ GITHUB_ACTIONS: "true" }) === (process.platform === "win32") && !W.canSet({}), "自己的電腦上要拒絕"); assert.ok(at.every(t => /^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(t)) && String(at) === String([...at].sort()), "時間只能往後撥，不然登入會過期");
  assert.ok(W.BAD.test("還有 undefined 天") && W.BAD.test("NaN 萬") && !W.BAD.test("今天的心情 Nano"));
  assert.strictEqual(plan("mid", "撥時鐘年底,撥時鐘年初").length, 2, "分兩台機器"); assert.ok(!plan("mid").some(j => j.name.includes("撥時鐘")), "全部一起跑的時候不帶它");
  const d = require("../tmp_dir.cjs").tmpDir("cloudclk_"); fs.writeFileSync(path.join(d, "撥時鐘年底.txt"), "# 撥時鐘年底｜結束碼 0｜900 秒\n✓ 撥時鐘：4 個時間、12 個房間都走過，沒有問題（850 秒）"); fs.writeFileSync(path.join(d, "0_lobby.text"), "大廳");
  const r = sum("mid", d, 1); assert.ok(r.ok && r.lines.join("").includes("✓ 撥時鐘"), r.lines.join("\n")); fs.rmSync(d, { recursive: true, force: true }); }
{ const y = fs.readFileSync(path.join(__dirname, "../../.github/workflows/browser-check.yml"), "utf8"); assert.ok(!/secrets\./.test(y) && /contents: read/.test(y), "這條流程不用金鑰"); assert.ok(!/run:.*\$\{\{\s*(inputs|matrix)/.test(y), "輸入不直接放進指令，走環境變數"); }
{ const j = R.judgeRows([{ id: "crate", size: "p360", n: 3, boom: ["TypeError: x is undefined（crate_ui.js:118）"] }], {}); assert.ok(j.fresh.length === 1 && /程式出錯/.test(j.fresh[0].key), "頁面程式出錯要算沒過（12-24：整張卡片畫壞了，按鈕還按得到，檢查說沒問題）"); }
{ const T = require("../../tools/check/ui_turn.cjs"), row = turn => R.judgeRows([{ id: "pass", size: "p360", n: 3, turn }], {}).fresh; assert.ok(T.SIZES.every(z => R.SIZES[z]) && R.SCREENS.some(x => x.id === T.SCREEN), "換頁檢查量的大小、畫面要真的有"); assert.ok(row(["看全部・賭場：開頭離頁籤 -315"]).length === 1, "館友證換頁沒從頭看要算沒過"); assert.strictEqual(row([]).length, 0); }
{ const s = R.slow([{ id: "casino", ms: 9000 }, { id: "casino", ms: 8000 }, { id: "lobby", ms: 2000 }]); assert.ok(/casino 17 秒、lobby 2 秒/.test(s), s); assert.strictEqual(R.slow([{ id: "a" }]), "", "舊的資料沒有時間：不印"); }
(async () => { // 一片黑的重開一次：第二次好了要留記號，兩次都黑、別的錯都照樣算沒過
  let n = 0, kept = 0; const keep = () => { kept++; }, dark = "一個能按的東西都沒有：畫面沒有畫出來";
  assert.deepStrictEqual(await R.twice(async () => { if (!n++) throw new Error(dark); return { n: 3 }; }, keep), { n: 3, redo: 1 }); assert.deepStrictEqual([n, kept], [2, 1]);
  n = 0; await assert.rejects(R.twice(async () => { n++; throw new Error(dark); }, keep), /沒有畫出來/); assert.strictEqual(n, 2, "只重開一次");
  n = 0; await assert.rejects(R.twice(async () => { n++; throw new Error("連不上"); }, keep), /連不上/); assert.strictEqual(n, 1, "別的錯不重開");
  assert.deepStrictEqual([require("../../tools/check/cloud_check.cjs").odd(["reach", "--screens", "crate", "--dry"]), require("../../tools/check/cloud_check.cjs").odd(["ui", "--photos", "x"])], [["--dry"], []], "不認得的選項要擋");
  assert.deepStrictEqual(R.sameKind(["p360", "t1024", "d820", "t820", "d1366"]), [["p360", "t820"], ["t1024"], ["d820", "d1366"]], "平板橫拿不跟手機共用一個開著的網頁");
  { // iPhone：挑哪一支、量到的有沒有問題
    const I = require("../../tools/check/iphone_shot.cjs"), d = (name, udid) => ({ name, udid, isAvailable: true }), got = I.pick({ devices: { "com.apple.CoreSimulator.SimRuntime.iOS-26-2": [d("iPhone 17e", "舊")], "com.apple.CoreSimulator.SimRuntime.iOS-26-5": [d("iPhone 17e", "新"), d("iPhone 17 Pro", "x"), d("iPhone 17 Pro Max", "大")] } });
    assert.deepStrictEqual(got.map(p => p.udid), ["新", "大"], "挑最新系統的小手機和大手機");
    const good = { drawn: true, room: "codex", vh: 699, bar: { bottom: 699, miss: [] }, wide: 0, side: 0, back: 0, gl: "GPU", canvas: 0 };
    assert.deepStrictEqual(I.judge(good), []);
    for (const [bad, re] of [[{ bar: { bottom: 740, miss: [] } }, /看得到的範圍外面/], [{ bar: { bottom: 699, miss: ["任務"] } }, /按不到：任務/], [{ side: 9 }, /歪了/], [{ back: 40 }, /捲回最上面/], [{ gl: false }, /開不了立體/], [{ room: "title" }, /停在標題/], [{ need3d: true }, /沒有畫出來/], [{ drawn: false, nofile: "館門打不開" }, /館門打不開/]]) assert.ok(I.judge({ ...good, ...bad }).some(x => re.test(x)), String(re));
  }
  console.log("cloud_check ok");
})().catch(e => { console.error(e); process.exit(1); });

// 卡住的那一份換新的瀏覽器重跑一次；沒量完跟量到問題分開說（01-02：一份停住 24 分鐘，整次算沒過）
{ const C = require("../../tools/check/cloud_check.cjs");
  assert.ok(C.again(true, C.PLAY_MIN, C.PLAY_MIN) && !C.again(false, 1, C.PLAY_MIN) && !C.again(true, C.STOP_MIN, C.STOP_MIN), "超過時限、時間還夠才重跑");
  assert.ok(plan("ui", "大標誌").every(j => j.stop === C.PLAY_MIN) && C.PLAY_MIN * 2 <= C.JOB_MIN, "看動畫的要重跑得下");
  assert.deepStrictEqual([{ ok: true }, { less: 0, found: true }, { less: 1, found: false }, { less: 1, found: true }].map(C.verdict), ["pass", "fail", "incomplete", "both"]);
  assert.ok(/不是量到問題.*畫面交換:換房/.test(C.verdictLines({ less: 1, found: false, unfinished: ["畫面交換:換房"] })[0]));
  const dir = require("../tmp_dir.cjs").tmpDir("cut_");
  fs.writeFileSync(path.join(dir, "a.txt"), "# 大標誌｜結束碼 0｜9 秒\n都過了\n"); fs.writeFileSync(path.join(dir, "b.txt"), "# 畫面交換:換房｜結束碼 null｜540 秒\n✗ 9 分鐘還沒量完，先停\n");
  let r = C.sum("ui", dir, 2); assert.deepStrictEqual([r.ok, r.found, C.verdict(r), r.unfinished], [false, false, "incomplete", ["畫面交換:換房"]]);
  fs.writeFileSync(path.join(dir, "a.txt"), "# 大標誌｜結束碼 1｜9 秒\n✗ 手機：淡出中\n"); r = C.sum("ui", dir, 2); assert.strictEqual(C.verdict(r), "both"); }
