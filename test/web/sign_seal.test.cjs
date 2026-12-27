// 簽到的印章（web/src/panels/sign_seal.js、fx/seal_3d.js）：不能演就直接蓋；聲音跟著印子，只響一次；獎勵早就存好
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
(async () => {
  global.location = { hash: "", search: "" }; global.matchMedia = () => ({ matches: true }); global.window = global.window || globalThis; const cls = { contains: () => false };
  global.document = { hidden: false, body: { classList: cls }, documentElement: { classList: cls, dataset: {} }, createElement: () => ({ getContext: () => null }), querySelector: () => null, querySelectorAll: () => [], addEventListener() {} };
  const { sealDown, sealSoon } = await import("../../web/src/panels/sign_seal.js"); let n = 0;
  assert.equal(await sealSoon(), null, "沒有顯示卡：不載"); await sealDown(null, () => n++); await sealDown({}, () => n++); assert.equal(n, 2, "不能演：馬上蓋，各一次");
  const how = read("web/src/panels/sign_seal.js"), fx = read("web/src/fx/seal_3d.js"), ui = read("web/src/panels/ui_signin.js");
  assert.ok(/if \(told\) return;/.test(how) && /setTimeout\(tell, \d+\)/.test(how) && /\.then\(\(\) => \{ clearTimeout\(guard\); tell\(\); host\.remove\(\); \}\)/.test(how), "演壞了、分頁切走，印子和聲音也會出來，只響一次");
  assert.ok(!/from "[^"]*(three|seal_3d)/.test(how + ui), "three.js 打開簽到才載"); assert.ok(+fx.match(/SEAL_SEC = ([\d.]+)/)[1] <= 1.2, "不能拖");
  const sign = ui.slice(ui.indexOf("const doSign"), ui.indexOf("簽到日曆 ------")); assert.ok(sign.indexOf("persistNow()") > 0 && sign.indexOf("persistNow()") < sign.indexOf("sealDown("), "先存檔才演");
  assert.equal((ui.match(/snd\("stamp"\)/g) || []).length, 2, "簽到、補簽各一次，都在按到的那一下"); assert.equal((ui.match(/sealDown\(m\.surface/g) || []).length, 2);
  console.log("sign_seal ok");
})().catch(e => { console.error(e); process.exit(1); });
