// 環境音表 AMB（web/src/fx/fx_amb.js，12-05 從 fx_sound.js 拆出來）：node test/web/fx_amb.test.cjs（npm test 也會跑）
// AMB 用的合成工具都是 fx_sound 閉包傳進來的（makeAmb(k)）。這裡用假的 AudioContext 和假的工具把每一項叫一次：
// 表裡用到了沒傳進來的名字，就會在這裡 ReferenceError（聲音 AI 聽不到，至少擋住「壹進房間就壞掉」）。
const path = require("path"), { pathToFileURL } = require("url");
const FILE = path.join(__dirname, "..", "..", "web", "src", "fx", "fx_amb.js");
const SOUND = path.join(__dirname, "..", "..", "web", "src", "fx", "fx_sound.js");
let pass = 0, fail = 0;
const deep = () => new Proxy(function () {}, {
  get(t, k) { if (k === Symbol.toPrimitive) return () => 1; if (k === "then") return undefined; if (["currentTime", "value", "length", "sampleRate"].includes(k)) return 1; return deep(); },
  apply() { return deep(); }, set() { return true; },
});
(async () => {
  globalThis.window = globalThis.window || globalThis;
  globalThis.document = globalThis.document || { body: { classList: { contains: () => false } }, hidden: false };
  const { makeAmb } = await import(pathToFileURL(FILE).href);
  // fx_sound 傳進去的名字，跟 fx_amb 解構的名字要一樣
  const src = require("fs").readFileSync(SOUND, "utf8"), m = src.match(/const AMB = makeAmb\(\{ ([^}]*) \}\)/);
  if (!m) { fail++; console.log("FAIL fx_sound.js 找不到 makeAmb({ … })"); }
  const passed = m ? m[1].split(",").map(s => s.trim().split(":")[0]) : [];
  const k = Object.fromEntries(passed.map(n => [n, () => deep()]));
  k.want = { amb: null, heart: null, tinnitus: false, unease: 0, mix: null, dread: null, night: null };
  k.lastSfxAt = () => 0;
  const AMB = makeAmb(k), bad = [];
  for (const [n, f] of Object.entries(AMB)) {
    try { const r = f(deep(), deep(), deep()); if (typeof r === "function") r(); }
    catch (e) { if (e instanceof ReferenceError) bad.push(`${n}：${e.message}`); }
  }
  if (bad.length) { fail++; console.log("FAIL AMB 用到沒傳進來的名字：\n  " + bad.join("\n  ")); } else pass++;
  if (Object.keys(AMB).length < 10) { fail++; console.log("FAIL AMB 項目太少：" + Object.keys(AMB).length); } else pass++;
  console.log(`${pass} passed, ${fail} failed（環境音表 AMB）`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error("FAIL", e); process.exit(1); });
