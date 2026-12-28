// 自動分派測試（tools/dev/send.cjs）：三個地方用假的。重點：絕對不能沒測到卻說過了
const assert = require("assert"), fs = require("fs");
const S = require("../../tools/dev/send.cjs"), tmp = require("../tmp_dir.cjs");
const deps = (o = {}) => Object.assign({ dir: tmp.tmpDir("send-test-"), every: 10, ran: [], say: () => {}, estimate: async () => 100, run: async function (p) { this.ran.push(p); return "pass"; } }, o);
let pass = 0;
const T = async (name, f) => { await f(); pass++; };
(async () => {
  await T("只有明確的過了字樣才算過", () => {
    const v = S.verdict;
    assert.strictEqual(v("box", "test", 0, "✓ 都過了（npm test）"), "pass");
    for (const [code, text] of [[0, ""], [0, "送到 Homelab-testbed"], [3, "✓ 都過了（x）"], [4, "✗ 沒過：npm test"], [6, ""], [255, "✓ 都過了（x）"], [1, "Error: 出事"], [7, ""]]) assert.strictEqual(v("box", "test", code, text), "unmeasured", `${code} ${text}`);
    assert.strictEqual(v("box", "test", 1, "✗ 沒過：npm test"), "fail");
    assert.strictEqual(v("box", "look", 0, "✗ 新的 1 件，要處理：\n✓ 都過了（node x）"), "fail", "ui_reach 有新的時結束碼是 0");
    assert.strictEqual(v("box", "look", 0, "沒有新的問題\n✓ 都過了（node x）"), "pass");
    assert.strictEqual(v("box", "look", 0, "✓ 都過了（node x）"), "unmeasured", "沒量完就結束的");
    assert.strictEqual(v("desk", "test", 0, "全部通過（9 秒）\n✓ built in 3s"), "pass"); assert.strictEqual(v("desk", "test", 0, ""), "unmeasured"); assert.strictEqual(v("desk", "test", 255, "全部通過（"), "unmeasured");
    assert.strictEqual(v("cloud", "ui", 0, "✓ 都過了"), "pass"); assert.strictEqual(v("cloud", "ui", 1, "✗ 有沒過的"), "fail"); assert.strictEqual(v("cloud", "ui", 1, "✗ 這次不完整"), "unmeasured"); assert.strictEqual(v("cloud", "ui", 0, ""), "unmeasured");
  });
  await T("要跑哪幾項", () => {
    assert.deepStrictEqual(S.plan(["docs/a.md"], []), ["test"]); assert.deepStrictEqual(S.plan(["web/src/a.js"], []), ["test", "ui", "reach"]); assert.deepStrictEqual(S.plan(["web/src/a.js"], ["lobby"]), ["test", "look"]);
  });
  await T("挑地方：Homelab-testbed 忙一點點不換，忙很多才換；關著不送", () => {
    assert.deepStrictEqual(S.order(["box", "desk"], { box: 280, desk: 240 }), ["box", "desk"]); assert.deepStrictEqual(S.order(["box", "desk"], { box: 500, desk: 240 }), ["desk", "box"]); assert.deepStrictEqual(S.order(["box", "desk"], { box: null, desk: 240 }), ["desk"]);
  });
  await T("同一份過了不再跑；沒過可以重跑", async () => {
    const d = deps(); assert.strictEqual((await S.one("test", "k", d)).status, "pass"); const again = await S.one("test", "k", d); assert.ok(again.saved); assert.deepStrictEqual(d.ran, ["box"]);
    const f = deps({ run: async function (p) { this.ran.push(p); return this.ran.length === 1 ? "fail" : "pass"; } }); assert.strictEqual((await S.one("test", "k", f)).status, "fail"); const r = await S.one("test", "k", f); assert.deepStrictEqual([r.status, !!r.saved], ["pass", false]);
  });
  await T("兩個同時送同一份：只跑一次", async () => {
    let n = 0; const d = deps({ run: async () => { n++; await new Promise(r => setTimeout(r, 80)); return "pass"; } });
    const [a, b] = await Promise.all([S.one("test", "k", d), S.one("test", "k", d)]); assert.strictEqual(n, 1); assert.ok(a.status === "pass" && b.status === "pass" && (a.saved || b.saved));
  });
  await T("斷線、記憶體不夠：換下一個；全都沒測到就是沒測到，不記", async () => {
    const d = deps({ run: async function (p) { this.ran.push(p); return p === "box" ? "unmeasured" : "pass"; } }); const r = await S.one("test", "k", d); assert.deepStrictEqual([r.status, r.where, d.ran], ["pass", "desk", ["box", "desk"]]);
    const e = deps({ run: async () => "unmeasured" }); assert.strictEqual((await S.one("test", "k", e)).status, "unmeasured"); assert.deepStrictEqual(fs.readdirSync(e.dir), []);
    const none = deps({ estimate: async () => null }); assert.strictEqual((await S.one("test", "k", none)).status, "unmeasured"); assert.deepStrictEqual(none.ran, []);
    const boom = deps({ run: async () => { throw new Error("x"); } }); await assert.rejects(S.one("test", "k", boom)); assert.deepStrictEqual(fs.readdirSync(boom.dir), []);
  });
  await T("跑的人不在了：不算正在跑", () => { const dir = tmp.tmpDir("send-test-"); fs.writeFileSync(`${dir}/k.json`, JSON.stringify({ status: "running", pid: 99999999 })); assert.ok(S.claim(dir, "k").mine); });
  await T("畫面沒打開不算過；改套件、內容也要量畫面", () => {
    for (const w of ["⚠ 幾乎沒有字（可能沒打開）：x", "⚠ 畫面上有「登入」字樣", "跳過（要登入）：x"]) assert.strictEqual(S.verdict("box", "look", 0, w + "\n沒有發現新問題\n✓ 都過了（node x）"), "unmeasured", w);
    for (const f of ["content/a.js", "package-lock.json", "vite.config.js"]) assert.deepStrictEqual(S.plan([f], []), ["test", "ui", "reach"], f);
    assert.deepStrictEqual(S.plan(["package.json", "tools/a.cjs"], []), ["test"], "加一行指令不用量畫面");
  });
  await T("手上的提交換了、改到一半、沒併 main：桌機和 GitHub 的結果不算", () => {
    const git = (head, dirty, anc) => (...a) => ({ status: a[0] === "merge-base" && !anc ? 1 : 0, stdout: a[0] === "rev-parse" ? head : a[0] === "status" ? dirty : "" });
    const pin = { sha: "a", main: "m" };
    assert.ok(S.sameAsPinned(git("a", "", true), pin)); assert.ok(!S.sameAsPinned(git("b", "", true), pin)); assert.ok(!S.sameAsPinned(git("a", " M x", true), pin)); assert.ok(!S.sameAsPinned(git("a", "", false), pin));
  });
  await T("壞掉的記錄不會永遠等；只刪自己的", async () => {
    const dir = tmp.tmpDir("send-test-"), f = dir + "/k.json"; fs.writeFileSync(f, ""); const old = new Date(Date.now() - 60000); fs.utimesSync(f, old, old); assert.ok(S.claim(dir, "k").mine);
    const d = deps({ run: async function () { fs.writeFileSync(this.dir + "/z.json", JSON.stringify({ status: "running", pid: process.pid, id: "別人的" })); return "unmeasured"; } }); d.estimate = async p => (p === "box" ? 1 : null);
    await S.one("test", "z", d); assert.ok(fs.existsSync(d.dir + "/z.json"), "別人的記錄不能刪");
  });
  await T("估時間算進等記憶體；短表分開寫等和跑", () => {
    assert.strictEqual(S.boxSeconds("0 5000"), 100); assert.strictEqual(S.boxSeconds("2 5000"), 300); assert.strictEqual(S.boxSeconds("0 1000"), 300); assert.strictEqual(S.boxSeconds("0 0"), 100);
    assert.deepStrictEqual(S.order(["box", "desk"], { box: S.boxSeconds("0 0100"), desk: 240 }), ["desk", "box"], "要長很久就先給桌機");
    assert.deepStrictEqual(S.boxTimes("x\n⏱ 等 130 秒、跑 110 秒\n"), { waited: 130, ran: 110 });
    assert.ok(/240 秒（等 130、跑 110）/.test(S.table([{ item: "test", status: "pass", where: "box", seconds: 240, times: { waited: 130, ran: 110 } }])));
  });
  await T("短表：先看要寫不算放行", () => { const t = S.table([{ item: "look", status: "pass", where: "box", seconds: 9 }]); assert.ok(/先看」不算放行/.test(t) && /看 GitHub 的 test/.test(t)); });
  console.log(`自動分派測試：${pass} 組過了`);
})().catch(e => { console.log(e.stack); process.exit(1); });
