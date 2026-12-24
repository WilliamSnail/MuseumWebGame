// 展廳主題成立的燈（web/src/rooms/hall/hall_lights.js、fx/lights_3d.js）：該演才演、不拖太久、不擋按鈕、收乾淨
const fs = require("fs"), path = require("path"), assert = require("assert"), read = f => fs.readFileSync(path.join(__dirname, "..", "..", f), "utf8");
const how = read("web/src/rooms/hall/hall_lights.js"), fx = read("web/src/fx/lights_3d.js"), ui = read("web/src/rooms/hall/hall_ui.js"), fxcss = read("web/src/css/fx/fx.css");
const turn = how.match(/export const themeTurn = ([^\n]+);\n/)[1], run = (before, after, old = []) => new Function("before", "after", "shown", `let due = null; (${turn})(before, after); return due;`)(before, after, new Set(old));
assert.equal(run(null, "hats"), "hats", "成立了要演"); assert.equal(run("hats", "rainbow"), "rainbow", "換成別的主題也演");
assert.equal(run("hats", "hats"), null, "本來就成立：不演"); assert.equal(run("hats", null), null, "主題沒了：不演"); assert.equal(run(null, "hats", ["hats"]), null, "這次進來演過了：不演");
const step = new Function("n", "return " + fx.match(/lampStep = n => ([^;]+);/)[1]), [, d, h, b] = fx.match(/DIM = ([\d.]+), HOLD = ([\d.]+), BACK = ([\d.]+)/).map(Number);
for (let n = 1; n <= 12; n++) assert.ok(d + n * step(n) + h + b <= 3, `${n} 座展台不能超過 3 秒`);
assert.ok(how.includes('import("../../fx/lights_3d.js")') && !/from "[^"]*(three|lights_3d)/.test(how + ui), "three.js 要演才載");
assert.ok(/covered\(\)/.test(how) && /UI\.screen !== "hall"/.test(how), "大格子開著等它關；離開展廳就算了"); assert.ok(/!wall\.isConnected\) \{ S\.end\(\)/.test(fx) && /linear\); S\.end\(\)/.test(fx), "牆重畫、演完都要收");
assert.equal((ui.match(/themeTurn\(old\.theme, hallScore\(P\)\.theme\)/g) || []).length, 2, "在展廳放、從別的地方擺過來，兩條路都要"); assert.ok(/\.gl-over \{[^}]*pointer-events: none/.test(fxcss), "不擋按鈕");
assert.ok(/if \(due\) later\(soon, \d+\);/.test(how), "每次重畫都要重新排：重畫會取消 later");
assert.ok(/if \(shut === true\) \{ later\(soon, 350\)/.test(how) && /await matsReady\(\); const o = find\(\)/.test(fx), "大格子關掉會再重畫：等它畫完，要亮的那一刻才找牆");
console.log("hall_lights ok");
