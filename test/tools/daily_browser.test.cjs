// 每天的瀏覽器檢查（tools/check/daily_browser.cjs）：什麼時候跑、哪裡算壞、通報寫什麼、同一個問題不重開。不連 GitHub。
const assert = require("assert"), fs = require("fs"), path = require("path");
const D = require("../../tools/check/daily_browser.cjs");
let n = 0;
const test = (name, fn) => { fn(); n++; console.log("✓ " + name); };
const at = hm => Date.parse(`2026-12-28T${hm}:00+08:00`);

const P = (screen, what, sizes = ["phone"]) => ({ screen, what, sizes, jobs: [] });
test("05:00 到 07:00、、今天沒看過、main 有新合併才跑；手動按的一定跑", () => {
  assert.strictEqual(D.due(at("04:59"), {}, "a").go, false);
  assert.strictEqual(D.due(at("05:00"), {}, "a").go, true);
  assert.strictEqual(D.due(at("06:00"), { day: "2026-12-28" }, "b").go, false);
  const same = D.due(at("06:00"), { day: "2026-12-27", sha: "a" }, "a");
  assert.ok(!same.go && same.note, "沒有新合併：跳過，記下今天看過了");
  assert.strictEqual(D.due(at("03:00"), { sha: "a" }, "a", true).go, true);
  assert.strictEqual(D.due(at("07:00"), {}, "a").go, false, "不拖到白天");
  assert.ok(D.inTime(at("06:59")) && !D.inTime(at("07:00")) && D.inTime(at("12:00"), true));
  assert.deepStrictEqual(D.order({ history: [{ missed: ["mid"] }] }), ["mid", "reach", "ui"], "昨天沒跑到的先跑");
  assert.deepStrictEqual(D.order({}), D.KINDS);
});

test("有人在排、或已經兩組在跑，就讓人先", () => {
  assert.ok(D.myTurn([]) && D.myTurn([{ status: "in_progress" }]));
  assert.ok(!D.myTurn([{ status: "queued" }]) && !D.myTurn([{ status: "pending" }]));
  assert.ok(!D.myTurn([{ status: "in_progress" }, { status: "in_progress" }]));
});

test("版面和要登入的：讀出哪個畫面、哪個大小，不抄畫面上的字", () => {
  const ui = "# 1（3 個畫面）｜結束碼 1｜9 秒\n畫面版面檢查\n\n✗ lobby（大廳）@phone\n   按鈕被切：button「祕密的字」：實際 9×9\n\n1 個新問題";
  const l = D.problems("ui", [], [ui], 0);
  assert.deepStrictEqual(l.map(p => [p.screen, p.what, p.sizes]), [["lobby", "按鈕被切", ["phone"]]]);
  assert.ok(!JSON.stringify(l).includes("祕密的字"));
  assert.strictEqual(D.retryScreens("ui", l), "lobby");
  const mid = "# 換道具、換帽子｜結束碼 1｜9 秒\n✗ 某句畫面上的字\n✗ 沒走到：銀行";
  const m = D.problems("mid", [], [mid], 0);
  assert.deepStrictEqual(m.map(p => p.screen + p.what), ["銀行沒走到"]);
  assert.strictEqual(D.retryScreens("mid", m), "換道具,換帽子");
  const whole = D.problems("mid", [], ["# 借佩佩｜結束碼 2｜9 秒\n✗ 超過 800 秒"], 0);
  assert.deepStrictEqual(whole.map(p => p.screen + p.what), ["借佩佩檢查沒過"]);
});

test("超時、少一份：寫成沒跑完，只重跑那一份的畫面", () => {
  const jobs = [{ name: "1（1 個畫面）", cmd: ["a", "--screens", "lobby"] }, { name: "4（2 個畫面）", cmd: ["a", "--screens", "bank:首頁,title"] }, { name: "立體動畫3", cmd: ["b"] }];
  const parts = D.partsOf(jobs), ok = "# 1（1 個畫面）｜結束碼 0｜1 秒";
  const late = D.problems("ui", [], [ok, "# 4（2 個畫面）｜結束碼 null｜1440 秒\n✗ 24 分鐘還沒量完，先停"], 2, ["立體動畫3"]);
  assert.deepStrictEqual(late.map(p => p.screen + p.what), ["其中一份沒跑完", "立體動畫3沒跑完"]);
  assert.strictEqual(D.retryScreens("ui", late, parts), "bank:首頁,title,立體動畫");
  const cell = D.problems("ui", [], ["# 4（2 個畫面）｜結束碼 1｜9 秒\n✗ 沒測到 1 格（超過 180 秒沒量完）：\n   title@phone（卡在：開畫面）"], 0);
  assert.deepStrictEqual(cell.map(p => [p.screen, p.what, p.sizes]), [["title", "沒跑完", ["phone"]]]);
});

test("第二次沒跑完：不算壞、也不算過了", () => {
  const j = D.judge([P("title", "字太淡"), P("其中一份", "沒跑完")], [P("其中一份", "沒跑完")]);
  assert.deepStrictEqual([j.broken, j.flaky], [[], []]);
  assert.deepStrictEqual(j.unfinished.map(p => p.screen), ["其中一份", "title"]);
  const results = [{ kind: "ui", id: 1, url: "u", broken: [], unfinished: j.unfinished, flaky: [] }];
  const body = D.issueText(results, "abc", "").body;
  assert.ok(body.includes("沒跑完（超過時間") && !body.includes("兩次都沒過") && D.red(results), body);
});

test("少了一份、點擊檢查一格都沒量到：算沒跑完，認不出是哪一份就整組重跑", () => {
  const l = D.problems("ui", [], ["# 大標誌｜結束碼 0｜1 秒"], 1);
  assert.strictEqual(l[0].screen, "整組");
  assert.strictEqual(D.retryScreens("ui", l), "");
  assert.strictEqual(D.problems("reach", [], [], 0).length, 1);
});

test("兩次都有才算壞，只有一次記成不穩", () => {
  const j = D.judge([P("a", "點不到"), P("b", "字疊字")], [P("a", "點不到"), P("c", "出錯")]);
  assert.deepStrictEqual(j.broken.map(p => p.screen), ["a"]);
  assert.deepStrictEqual(j.flaky.map(p => p.screen), ["b", "c"]);
});

test("寫過的問題不再整篇寫一次；新的才列，附版本和看照片的指令", () => {
  const results = [{ kind: "ui", id: 12, url: "u", broken: [P("lobby", "按鈕被切")], flaky: [] }];
  const a = D.issueText(results, "abc123", "");
  assert.ok(a.fresh && a.body.includes("abc123") && a.body.includes("lobby｜按鈕被切") && a.body.includes("phone") && a.body.includes("npm run cloud -- see 12 --photos"), a.body);
  const b = D.issueText(results, "def456", a.body);
  assert.ok(!b.fresh && b.body.includes("def456") && !b.body.includes("lobby"), b.body);
});

test("流程檔：三種依序跑、有寫入 issue 的權限、browser-check 收得下 parallel", () => {
  const read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
  const w = read(".github/workflows/browser-daily.yml");
  for (const n of [1, 2, 3]) assert.ok(w.includes(`daily_browser.cjs run \${{ needs.plan.outputs.k${n} }}`) && w.includes(`k${n}: \${{ steps.p.outputs.k${n} }}`), "第 " + n + " 種");
  assert.ok(/issues: write/.test(w) && /actions: write/.test(w));
  assert.ok(/max-parallel: \$\{\{ fromJSON\(inputs\.parallel/.test(read(".github/workflows/browser-check.yml")));
});
console.log(`daily_browser ok（${n} 項）`);

// 有沒過、沒跑到就要紅；只有不穩、全過是綠的。紅的那次紀錄也要存
{
  const assert = require("assert"), fs = require("fs"), path = require("path"), { red } = require("../../tools/check/daily_browser.cjs");
  assert.ok(red([{ broken: [{ screen: "a" }], flaky: [] }]) && red([{ missed: true, broken: [], flaky: [] }]));
  assert.ok(!red([{ broken: [], flaky: [{ screen: "a" }] }, { broken: [] }]));
  const y = fs.readFileSync(path.join(__dirname, "../../.github/workflows/browser-daily.yml"), "utf8").replace(/\r/g, "");
  assert.ok(/daily_browser\.cjs report[^\n]*\n {6}- uses: actions\/upload-artifact@v4\n {8}if: always\(\)/.test(y));
}
