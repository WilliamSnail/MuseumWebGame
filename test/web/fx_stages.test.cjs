// 分段配樂（web/src/fx/fx_stages.js）：換段都對在拍子上、檔案夠長、停得掉。聲音好不好聽測不出來，要人聽
const assert = require("assert"), fs = require("fs"), path = require("path"), { pathToFileURL } = require("url");
let pass = 0, fail = 0;
const T = async (name, fn) => { try { await fn(); pass++; } catch (e) { fail++; console.log("FAIL", name, "\n   ", e.stack.split("\n").slice(0, 3).join("\n    ")); } };
const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6, (m || "") + " " + a + " 不是 " + b);
// 假的聲音環境：只記什麼時候開始、什麼時候停
function fake() {
  const log = []; const par = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
  return { currentTime: 0, log, createGain: () => ({ gain: par(), connect() {}, disconnect() {} }), createBufferSource() { const s = { buffer: null, connect() {}, start(t) { log.push({ id: s.buffer.id, t }); }, stop(t) { s.end = t; if (t == null) log.push({ stop: s.buffer.id }); } }; return s; } };
}
(async () => {
  const S = await import(pathToFileURL(path.join(__dirname, "../../web/src/fx/fx_stages.js")).href), song = S.BOARD_SONG, B = song.beat;
  await T("往上：下壹拍就換；往下：等小節結束，慢慢換", () => { const u = S.stagePlan(10.3 * B, 0, song, true), d = S.stagePlan(10.3 * B, 0, song, false); near(u.at, 11 * B); near(d.at, 12 * B); assert.ok(u.fadeIn < 0.1 && d.fadeIn > 4); });
  await T("快到拍子的時候，留得下準備的時間", () => { for (let i = 0; i < 400; i++) { const now = i * 0.037, p = S.stagePlan(now, 0, song, i % 2); assert.ok(p.at >= now + 0.119); near((p.at / B) % 1 > 0.5 ? 1 - ((p.at / B) % 1) : (p.at / B) % 1, 0, "沒對在拍子上"); } });
  await T("每壹段都有檔案，長度夠放完整段再多壹拍", () => { const list = fs.readFileSync(path.join(__dirname, "../../shared/game/sfx_files.js"), "utf8"); for (const p of song.parts) { assert.ok(list.includes('"' + p.id + '"'), p.id); const kb = fs.statSync(path.join(__dirname, "../../web/public/sfx", p.id + ".mp3")).size, sec = kb * 8 / 96000; assert.ok(sec >= (p.beats + 1) * B - 0.05, p.id + " 只有 " + sec.toFixed(2) + " 秒"); assert.strictEqual(p.beats % song.bar, 0); } });
  await T("換段：舊的停、新的在拍子上開始；同壹段叫好幾次只放壹次；stop 全部停", async () => { const c = fake(), M = S.makeStages(c, {}, async id => ({ id })), wait = () => new Promise(r => setTimeout(r, 5)); M.set(1); M.set(1); await wait(); assert.strictEqual(c.log.length, 1); const t0 = c.log[0].t; c.currentTime = 7.4; M.set(2); await wait(); const n = c.log.find(x => x.id === "board-found"); near(((n.t - t0) / B) % 1 > 0.5 ? 1 : 0, ((n.t - t0) / B) % 1 > 0.5 ? 1 : 0); assert.ok(Math.abs((n.t - t0) / B - Math.round((n.t - t0) / B)) < 1e-6); M.stop(); assert.ok(c.log.some(x => x.stop === "board-quiet") && c.log.some(x => x.stop === "board-found")); });
  await T("還在下載就又換了：只放最後要的那壹段", async () => { const c = fake(), M = S.makeStages(c, {}, id => new Promise(r => setTimeout(() => r({ id }), id === "board-found" ? 30 : 1))); M.set(2); M.set(4); await new Promise(r => setTimeout(r, 50)); assert.deepStrictEqual(c.log.map(x => x.id), ["board-last"]); M.stop(); });
  console.log("分段配樂：" + pass + " passed, " + fail + " failed"); process.exit(fail ? 1 : 0);
})();
