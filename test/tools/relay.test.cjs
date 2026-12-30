// PR 貼標籤送 Homelab-testbed（tools/dev/relay.cjs）：用假的 GitHub 和假的測試跑一遍。不連任何地方。
const assert = require("assert"), fs = require("fs"), path = require("path");
const { spawn } = require("../../tools/dev/child.cjs"), tmp = require("../tmp_dir.cjs");
const R = require("../../tools/dev/relay.cjs"), { line } = require("../../tools/dev/relay_ssh.cjs");
const SHA = "a".repeat(40), SHA2 = "b".repeat(40);
function hub(o = {}) {
  const s = { pr: { state: "open", labels: [{ name: R.LABEL }], head: { sha: SHA, repo: { full_name: R.REPO } }, user: { login: "yuga" } }, actor: "yuga", comments: [], removed: 0, ...o };
  s.api = async (method, url, body) => {
    const u = url.replace(`/repos/${R.REPO}`, "").split("?")[0];
    if (u === "/user") return { login: "owner" };
    let m;
    if ((m = /^\/collaborators\/([^/]+)\/permission$/.exec(u))) { if (m[1] === "stranger") return { permission: "read" }; return { permission: "write" }; }
    if (/^\/pulls\/\d+$/.test(u)) return s.pr;
    if (/\/events$/.test(u)) return [{ id: s.asked || 1, event: "labeled", label: { name: R.LABEL }, actor: { login: s.actor } }];
    if (/\/comments$/.test(u) && method === "GET") return s.comments;
    if (/\/comments$/.test(u)) { s.comments.push({ id: s.comments.length + 1, user: { login: "owner" }, body: body.body }); return {}; }
    if (/\/comments\/\d+$/.test(u)) { s.comments.find(c => c.id === +u.split("/").pop()).body = body.body; return {}; }
    if (method === "DELETE") { s.removed++; return null; }
    throw new Error("沒想到的網址 " + u);
  };
  return s;
}
const LIST = `const STEPS = [\n  ["經濟檢查", ["test/a.test.cjs"]],\n  ["別的", ["test/b.test.cjs", "test/c.test.cjs"]],\n];`;
const deps = (s, o = {}) => Object.assign({ api: s.api, ran: [], fetchPr: async () => s.pr.head.sha, mainList: () => LIST, run: async function (sha) { this.ran.push(sha); return { code: 0, output: "" }; } }, o);
let pass = 0;
const T = async (name, f) => { await f(); pass++; };
(async () => {
  await T("過：留一則、拿掉標籤；再測改同一則", async () => {
    const s = hub(), d = deps(s);
    assert.strictEqual(await R.one(1, d), "pass"); assert.strictEqual(s.comments.length, 1); assert.ok(/aaaaaaaaa.*通過/.test(s.comments[0].body)); assert.strictEqual(s.removed, 1);
    d.run = async () => ({ code: 1, output: "✗ 經濟檢查：壞了 @someone\n✗ 我亂編的 @everyone：x\n✗ 沒過：npm test" });
    assert.strictEqual(await R.one(1, d), "fail"); assert.strictEqual(s.comments.length, 1, "同一個 PR 只留一則");
    const b = s.comments[0].body; assert.ok(/沒過/.test(b) && /test\/a\.test\.cjs/.test(b) && /1 項是 main 的清單沒有的/.test(b), b); assert.ok(!b.includes("@"), "PR 印的字不能進留言");
  });
  await T("名字裡有冒號的也對得到檔；真的清單每一項都對得到", () => {
    const list = fs.readFileSync(path.join(__dirname, "../run_all.cjs"), "utf8"), got = R.failedFiles("✗ 自動分派測試：沒測到不能說過了、同一份不測兩次（12-28）：Error: x\n✗ 沒過：npm test\n", list);
    assert.deepStrictEqual(got, { files: ["test/tools/send.test.cjs"], more: 0, unknown: 0 });
    let n = 0; for (const m of list.matchAll(/^  \["([^"\\]+)", \["([^"]+)"/gm)) { n++; const r = R.failedFiles(`✗ ${m[1]}：壞了`, list); assert.ok(r.unknown === 0 && r.files.includes(m[2]), m[1]); }
    assert.ok(n > 100, "清單只對到 " + n + " 項");
  });
  await T("別人寫的同樣開頭的留言不去改", async () => { const s = hub({ comments: [{ id: 9, user: { login: "stranger" }, body: R.MARK }] }); await R.one(1, deps(s)); assert.strictEqual(s.comments.length, 2); });
  await T("分叉、外人開的、外人貼的：都不跑", async () => {
    for (const s of [hub({ actor: "stranger" }), hub(), hub()]) {
      if (s.actor !== "stranger") s.pr.user.login = "stranger";
      const d = deps(s); assert.strictEqual(await R.one(1, d), "refuse"); assert.deepStrictEqual(d.ran, []); assert.ok(/這次沒送/.test(s.comments[0].body));
    }
    const s = hub(), d = deps(s); s.pr.head.repo = { full_name: "x/y" }; assert.strictEqual(await R.one(1, d), "refuse"); assert.deepStrictEqual(d.ran, []);
  });
  await T("沒有標籤、關掉的：不理", async () => { const s = hub(); s.pr.labels = []; assert.strictEqual(await R.one(1, deps(s)), "skip"); assert.strictEqual(s.comments.length, 0); });
  await T("抓的時候又推了新的：重查，跑新的", async () => {
    const s = hub(), d = deps(s); let first = true;
    d.fetchPr = async () => { if (first) { first = false; s.pr.head.sha = SHA2; } return SHA2; };
    assert.strictEqual(await R.one(1, d), "pass"); assert.deepStrictEqual(d.ran, [SHA2]);
  });
  await T("斷線、記憶體不夠、併不起來：寫「沒測到」，不寫沒過", async () => {
    for (const code of [3, 4, 5, 6, 7, 255]) { const s = hub(); assert.strictEqual(await R.one(1, deps(s, { run: async () => ({ code, output: "✗ 經濟檢查：x" }) })), "unmeasured"); const b = s.comments[0].body; assert.ok(/這次沒測到/.test(b) && !/沒過/.test(b), b); }
  });
  await T("跑的時候又貼一次標籤：留著、再跑；沒跑到就回 1 的不算沒過；留言沒寫成不重跑", async () => {
    const s = hub(), d = deps(s);
    d.run = async () => { s.asked = 2; return { code: 0, output: "" }; };
    assert.strictEqual(await R.one(1, d), "again"); assert.strictEqual(s.removed, 0);
    const s2 = hub(); assert.strictEqual(await R.one(1, deps(s2, { run: async () => ({ code: 1, output: "Error: 出事了" }) })), "unmeasured"); assert.ok(/這次沒測到/.test(s2.comments[0].body));
    const s3 = hub(), real = s3.api; let broken = true, runs = 0; const d3 = deps(s3, { run: async () => { runs++; return { code: 0, output: "" }; } });
    d3.api = async (m, u, b) => { if (broken && m === "POST") throw new Error("斷了"); return real(m, u, b); };
    await assert.rejects(R.one(1, d3)); broken = false; assert.strictEqual(await R.one(1, d3), "pass"); assert.strictEqual(runs, 1);
  });
  await T("金鑰檔格式不對：只印固定的句子", async () => {
    const dir = tmp.tmpDir("relay-test-"), put = (n, v) => fs.writeFileSync(path.join(dir, n), v);
    put("token", "fake_abc123\n"); assert.strictEqual(R.setting(dir, "token"), "fake_abc123");
    put("token", "fake_abc\nsecondline"); assert.throws(() => R.setting(dir, "token"), e => /token/.test(e.message) && !/fake_abc|secondline/.test(e.message));
  });
  await T("中文從中間切開也認得；排隊不算時間；排太久不算測過、標籤留著", async () => {
    const child = code => spawn(process.execPath, ["-e", code], { stdio: ["ignore", "pipe", "pipe"] });
    const split = "const b=Buffer.from('✗ 沒過：npm test\\n');process.stdout.write(b.subarray(0,5));setTimeout(()=>{process.stdout.write(b.subarray(5));process.exitCode=1},100)";
    let r = await R.watch(child(split)); assert.strictEqual(r.code, 1); assert.ok(/^✗ 沒過：npm test/m.test(r.output), r.output);
    r = await R.watch(child("setTimeout(()=>{console.log('▶ npm test')},100);setTimeout(()=>{},900)"), { queue: 600, run: 5000 }); assert.strictEqual(r.code, 0, "開始跑以後不看排隊的時限");
    r = await R.watch(child("setTimeout(()=>{},9000)"), { queue: 200, run: 9000 }); assert.strictEqual(r.code, R.QUEUED_OUT);
    r = await R.watch(child("console.log('▶ npm test');setTimeout(()=>{},9000)"), { queue: 9000, run: 200 }); assert.strictEqual(r.code, 6, "跑太久：沒測到");
    const s = hub(); assert.strictEqual(await R.one(1, deps(s, { run: async () => ({ code: R.QUEUED_OUT, output: "" }) })), "later"); assert.deepStrictEqual([s.comments.length, s.removed], [0, 0]);
  });
  await T("看一次：只拿 PR；看不到只說一次、好了再說一次", async () => {
    let up = true; const said = [], look = R.looker(async (m, u) => { assert.ok(u.includes("labels=testbed"), u); if (!up) throw new Error("斷了"); return [{ number: 5, pull_request: {} }, { number: 6 }]; }, t => said.push(t));
    assert.deepStrictEqual(await look(), [5]); assert.deepStrictEqual(said, [], "沒事不印");
    up = false; assert.deepStrictEqual(await look(), []); await look(); assert.strictEqual(said.length, 1); up = true; await look(); await look(); assert.strictEqual(said.length, 2);
  });
  await T("半夜那段不開新的；假 ssh 只拿指令", async () => {
    assert.strictEqual(R.quietMs(Date.parse("2026-12-28T19:00:00Z")), 0); assert.ok(R.quietMs(Date.parse("2026-12-28T19:30:00Z")) > 0); assert.strictEqual(R.quietMs(Date.parse("2026-12-28T20:30:00Z")), 0);
    assert.strictEqual(line(["-o", "BatchMode=yes", "yuga", "git-receive-pack 'mw'"]), "git-receive-pack 'mw'");
  });
  console.log(`轉送（PR 貼標籤送 Homelab-testbed）：${pass} 組過了`);
})().catch(e => { console.log(e.stack); process.exit(1); });
