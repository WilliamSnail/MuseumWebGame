// 公告的小程式（tools/content/discord/announce_remote.cjs）對假的接收端：真的開程式跑，只連 127.0.0.1。Node 20 也要過
const assert = require("assert"), fs = require("fs"), path = require("path");
const { spawn } = require("../../tools/dev/child.cjs");
const { tmpDir } = require("../tmp_dir.cjs");
const { startReceiver } = require("../../tools/content/discord/announce_receiver.cjs");
const PROG = path.join(__dirname, "..", "..", "tools", "content", "discord", "announce_remote.cjs");
const KEY = "fake-key-for-tests-only-000000";
const tmp = tmpDir("announce-");
// 台灣時間的 "YYYY-MM-DD HH:MM"
const at = min => new Date(Date.now() + 8 * 3600e3 + min * 60000).toISOString().slice(0, 16).replace("T", " ");
const write = (f, s) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, s); return f; };

let box, gone, seq = 0; // gone：沒有人在聽的網址（不能用 1 號埠，fetch 直接拒絕）
// 每一項一套自己的資料夾
function place({ key = KEY, data = null } = {}) {
  const d = path.join(tmp, "p" + ++seq);
  const p = { dir: d, state: path.join(d, "state"), data: path.join(d, "data"), keyFile: write(path.join(d, "key"), key + "\n") };
  write(path.join(p.data, "content", "schedule", "announce.json"), typeof data === "string" ? data : JSON.stringify(data || { "公告": [] }));
  write(path.join(p.state, "pulled"), "");
  return p;
}
function run(p, args, { input = "", url = box.url } = {}) {
  return new Promise(done => {
    const c = spawn(process.execPath, [PROG, ...args], { env: Object.assign({}, process.env, { ANNOUNCE_STATE: p.state, ANNOUNCE_DATA: p.data, ANNOUNCE_KEY_FILE: p.keyFile, ANNOUNCE_URL: url }) });
    let out = "";
    c.stdout.on("data", d => { out += d; }); c.stderr.on("data", d => { out += d; });
    c.on("close", code => { assert.ok(!out.includes(KEY), "輸出不能有鑰匙：" + out); done({ code, out }); });
    c.stdin.end(input);
  });
}
const preview = async (p, text) => { const r = await run(p, ["預覽"], { input: text }); assert.strictEqual(r.code, 0, r.out); return /編號：(\S+?)（/.exec(r.out)[1]; };
const posted = () => box.sent.length;

const tests = [];
const T = (name, fn) => tests.push([name, fn]);

T("預覽不發；發送只發預覽的那份；改了字是新編號，舊編號還是舊的那份；同編號發兩次只發一次", async () => {
  const p = place(), before = posted(), a = await preview(p, "第一版");
  assert.strictEqual(posted(), before);
  const b = await preview(p, "第二版");
  assert.notStrictEqual(a, b);
  assert.strictEqual((await run(p, ["發送", a])).code, 0);
  assert.strictEqual((await run(p, ["發送", a])).code, 0);
  assert.strictEqual(posted(), before + 1);
  assert.ok(box.sent[before].content.startsWith("第一版"));
});
T("兩個同時跑也只發一次", async () => {
  const p = place(), before = posted(), a = await preview(p, "同時");
  const rs = await Promise.all([run(p, ["發送", a]), run(p, ["發送", a])]);
  assert.deepStrictEqual(rs.map(r => r.code), [0, 0]);
  assert.strictEqual(posted(), before + 1);
});
T("Discord 逾時：結束碼 3，再跑一次不重發", async () => {
  const p = place(), a = await preview(p, "逾時的"), before = posted();
  box.fail = "timeout";
  assert.strictEqual((await run(p, ["發送", a])).code, 3);
  box.fail = "";
  assert.strictEqual((await run(p, ["發送", a])).code, 3);
  assert.strictEqual(posted(), before);
});
T("送出去以後斷線：結束碼 3；再送同一個編號回「發了」，只發一次", async () => {
  const p = place(), a = await preview(p, "斷線的"), before = posted();
  box.fail = "drop";
  assert.strictEqual((await run(p, ["發送", a])).code, 3);
  box.fail = "";
  assert.strictEqual((await run(p, ["發送", a])).code, 0);
  assert.strictEqual(posted(), before + 1);
});
T("錯的鑰匙、沒有鑰匙檔、不是 https、沒預覽過、接收端沒開：都沒發", async () => {
  const bad = place({ key: "wrong-key-000000000000000000" }), a = await preview(bad, "x"), before = posted();
  assert.strictEqual((await run(bad, ["發送", a])).code, 2);
  const p = place(), b = await preview(p, "y");
  fs.unlinkSync(p.keyFile);
  assert.strictEqual((await run(p, ["發送", b])).code, 1);
  const q = place(), c = await preview(q, "z");
  assert.strictEqual((await run(q, ["發送", c], { url: "http://example.com/" })).code, 1);
  assert.strictEqual((await run(q, ["發送", "20260101-0000000000"])).code, 2);
  assert.strictEqual((await run(q, ["發送", c], { url: gone })).code, 2);
  assert.strictEqual(posted(), before);
});
T("太長、空的：不給編號", async () => {
  const p = place();
  assert.strictEqual((await run(p, ["預覽"], { input: "字".repeat(2000) })).code, 2);
  assert.strictEqual((await run(p, ["預覽"], { input: "  " })).code, 2);
});
T("更正、撤回、看狀態", async () => {
  const p = place(), a = await preview(p, "原本的"), b = await preview(p, "改好的");
  await run(p, ["發送", a]);
  assert.strictEqual((await run(p, ["更正", a, b])).code, 0);
  const s = await run(p, ["看狀態", a]);
  assert.ok(s.out.includes("改好的") && s.out.includes("改過"), s.out);
  assert.strictEqual((await run(p, ["撤回", a])).code, 0);
  assert.ok((await run(p, ["看狀態"])).out.includes("還沒換手"));
});
T("留下來的鎖（程式沒了、或太舊）不會永遠卡住", async () => {
  const p = place(), a = await preview(p, "鎖");
  write(path.join(p.state, "lock"), "999999999");
  assert.strictEqual((await run(p, ["發送", a])).code, 0);
  const f = write(path.join(p.state, "lock"), String(process.pid));
  const old = (Date.now() - 3600e3) / 1000;
  fs.utimesSync(f, old, old);
  assert.strictEqual((await run(p, ["發送", a])).code, 0);
  assert.ok(!fs.existsSync(f));
});

const item = (id, min, text = "定時 " + id) => ({ id, at: at(min), lines: [text] });
T("定時：還沒換手什麼都不發；換手後只發那之後的，重開再看不重發", async () => {
  const none = place({ data: { "外部接手時間": "", "公告": [item("a", -2)] } }), before = posted();
  assert.strictEqual((await run(none, ["定時"])).code, 0);
  assert.strictEqual(posted(), before);
  const p = place({ data: { "外部接手時間": at(-10), "公告": [item("太早", -30), item("剛好", -2), item("還沒", 60)] } });
  assert.strictEqual((await run(p, ["定時"])).code, 0);
  assert.strictEqual((await run(p, ["定時"])).code, 0);
  assert.strictEqual(posted(), before + 1);
  assert.ok(box.sent[before].content.startsWith("定時 剛好"));
});
T("定時：關機錯過的，期限內開機補發；太久的不補", async () => {
  const p = place({ data: { "外部接手時間": at(-2000), "公告": [item("太久", -500), item("補得到", -60)] } }), before = posted();
  const r = await run(p, ["定時"]);
  assert.strictEqual(posted(), before + 1, r.out);
  assert.ok(box.sent[before].content.startsWith("定時 補得到"));
});
T("定時：連不上、不確定都下次用同一個編號再問，不重發", async () => {
  const p = place({ data: { "外部接手時間": at(-10), "公告": [item("重試", -2)] } }), before = posted();
  assert.strictEqual((await run(p, ["定時"], { url: gone })).code, 2);
  box.fail = "500";
  assert.strictEqual((await run(p, ["定時"])).code, 3);
  box.fail = "";
  assert.strictEqual((await run(p, ["定時"])).code, 3, "入口記著不確定，每次都照實回");
  assert.strictEqual(posted(), before);
  const lost = place({ data: { "外部接手時間": at(-10), "公告": [item("沒送到", -2)] } });
  write(path.join(lost.state, "sent.json"), JSON.stringify({ ["t-沒送到"]: { state: "unsure" } }));
  assert.strictEqual((await run(lost, ["定時"])).code, 0, "記成不確定、其實入口沒收到的：補送");
  assert.strictEqual(posted(), before + 1);
});
T("資料壞了：照上一次好的，印一行", async () => {
  const p = place({ data: { "外部接手時間": at(-10), "公告": [item("好的", 60)] } });
  await run(p, ["定時"]);
  write(path.join(p.data, "content", "schedule", "announce.json"), "{ 壞掉");
  const r = await run(p, ["定時"]);
  assert.strictEqual(r.code, 0, r.out);
  assert.ok(r.out.includes("照上一次好的"), r.out);
});
T("鑰匙檔前後有空白、換行也認得；英文子指令", async () => {
  const p = place({ key: "  " + KEY + "\r\n\r" }), before = posted();
  const a = /編號：(\S+?)（/.exec((await run(p, ["preview"], { input: "英文指令" })).out)[1];
  assert.strictEqual((await run(p, ["send", a])).code, 0);
  assert.strictEqual(posted(), before + 1);
});
T("預覽：全文前後有記號；控制字元、稿裡有鑰匙、稿被改過都不發；一樣的字會提醒", async () => {
  const p = place(), before = posted();
  assert.strictEqual((await run(p, ["預覽"], { input: "正常\u202e反過來" })).code, 2);
  assert.strictEqual((await run(p, ["預覽"], { input: "不小心貼了 " + KEY })).code, 2);
  const r = await run(p, ["預覽"], { input: "記號 👨\u200d👩" });
  assert.ok(r.code === 0 && r.out.includes("全文開始") && r.out.includes("全文結束"), r.out);
  const a = /編號：(\S+?)（/.exec(r.out)[1];
  await run(p, ["send", a]);
  const old = "20200101-" + a.slice(9), all = JSON.parse(fs.readFileSync(path.join(p.state, "sent.json"), "utf8"));
  write(path.join(p.state, "sent.json"), JSON.stringify({ [old]: all[a] }));
  assert.ok((await run(p, ["預覽"], { input: "記號 👨\u200d👩" })).out.includes("注意"));
  write(path.join(p.state, "drafts", a + ".json"), JSON.stringify({ text: "偷改的" }));
  assert.strictEqual((await run(p, ["send", a])).code, 2);
  assert.strictEqual(posted(), before + 1);
});
T("更正用過的稿不能再當新公告發；稿讀不到回 1；紀錄寫不進還是說發了", async () => {
  const p = place(), a = await preview(p, "原稿"), b = await preview(p, "更正稿"), before = posted();
  await run(p, ["send", a]);
  await run(p, ["edit", a, b]);
  assert.strictEqual((await run(p, ["send", b])).code, 2);
  assert.strictEqual((await run(p, ["預覽", "--file", path.join(p.dir, "沒這個檔")])).code, 1);
  const c = await preview(p, "寫不進"), q = path.join(p.state, "sent.json");
  fs.rmSync(q); fs.mkdirSync(q);
  const r = await run(p, ["send", c]);
  assert.ok(r.code === 0 && r.out.includes("發了") && r.out.includes("寫不進"), r.out);
  assert.strictEqual(posted(), before + 3);
});
T("定時：接手到交回之間才發", async () => {
  const p = place({ data: { "外部接手時間": at(-100), "外部交回時間": at(-10), "公告": [item("中間", -30), item("交回後", -2)] } }), before = posted();
  assert.strictEqual((await run(p, ["tick"])).code, 0);
  assert.strictEqual(posted(), before + 1);
  assert.ok(box.sent[before].content.startsWith("定時 中間"));
});
T("定時：沒有 pulled 或超過 24 小時就不發、結束碼 2；還沒換手不管", async () => {
  const p = place({ data: { "外部接手時間": at(-10), "公告": [item("舊資料", -2)] } }), f = path.join(p.state, "pulled"), before = posted();
  const old = (Date.now() - 25 * 3600e3) / 1000;
  fs.utimesSync(f, old, old);
  assert.strictEqual((await run(p, ["tick"])).code, 2);
  fs.unlinkSync(f);
  assert.strictEqual((await run(p, ["tick"])).code, 2);
  assert.strictEqual(posted(), before);
  const none = place();
  fs.unlinkSync(path.join(none.state, "pulled"));
  assert.strictEqual((await run(none, ["tick"])).code, 0);
  write(f, "");
  assert.strictEqual((await run(p, ["tick"])).code, 0);
  assert.strictEqual(posted(), before + 1);
});
T("活動的編號入口收得下", () => {
  const { timedId } = require("../../tools/content/discord/announce_remote.cjs");
  assert.strictEqual(timedId({ id: "event-2027-W01/雙倍夜" }), "t-event-2027-W01-雙倍夜");
});

(async () => {
  box = await startReceiver({ key: KEY });
  const off = await startReceiver({ key: KEY });
  gone = off.url;
  await off.close();
  let pass = 0;
  try {
    for (const [name, fn] of tests) { await fn(); pass++; console.log("✓ " + name); }
    console.log(`announce_remote ok（${pass} 項，Node ${process.versions.node}）`);
  } catch (e) { console.error("✗ " + (e.stack || e.message)); process.exitCode = 1; }
  await box.close();
})();
