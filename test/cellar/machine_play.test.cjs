// 地下大機關的動作：頭尾停在對的地方、時間對、落地只報一次（畫面用假的，不開瀏覽器）
const assert = require("node:assert"), path = require("path"), { pathToFileURL } = require("url");
const at = f => import(pathToFileURL(path.join(__dirname, "..", "..", f)).href); let n = 0; const ok = async (t, f) => { await f(); n++; console.log("  ✓ " + t); };
global.document = global.document || { createElement: () => ({ getContext: () => new Proxy({}, { get: (o, k) => (k in o ? o[k] : k === "createLinearGradient" || k === "createRadialGradient" ? () => ({ addColorStop() {} }) : () => {}) }) }), addEventListener() {} };
(async () => {
  const P = await at("web/src/rooms/cellar/machine_play.js"), M = await at("web/src/rooms/cellar/board_machine.js"), { DROP } = P, end = DROP.shake + DROP.fall + DROP.back;
  await ok("拉桿：從左邊到右邊，中間超過一點再回來", () => { assert.equal(P.pullAt(0), 0); assert.ok(Math.abs(P.pullAt(1) - 1) < 1e-9); let top = 0; for (let i = 0; i <= 100; i++) top = Math.max(top, P.pullAt(i / 100)); assert.ok(top > 1.05 && top < 1.2, String(top)); });
  await ok("畫框：震的時候幾乎不動、掉的時候只往下、碰地的那刻剛好到地板、彈一小下、最後躺平", () => {
    assert.deepEqual([P.hangAt(0).up, P.hangAt(end).rope], [1, 1]); for (let s = 0; s < DROP.shake; s += 0.01) assert.ok(P.hangAt(s).up > 0.97 && P.hangAt(s).rope === 0);
    let was = 2; for (let s = DROP.shake; s < DROP.shake + DROP.fall; s += 0.01) { const u = P.hangAt(s).up; assert.ok(u <= was + 1e-9 && u > -1e-9); was = u; }
    assert.ok(P.hangAt(DROP.shake + DROP.fall - 1e-6).up < 1e-4); assert.ok(P.hangAt(DROP.shake + DROP.fall + 1e-6).down); const last = P.hangAt(end); assert.ok(Math.abs(last.up) < 1e-9 && Math.abs(last.tilt) < 1e-9 && last.down);
  });
  const log = [], st = { kick() {}, run: (sec, fn) => { log.push(["run", sec]); for (let i = 1; i <= 60; i++) fn(i / 60, i / 60); return Promise.resolve(); } }, view = { alive: new Set(), shake: () => { log.push(["shake"]); return Promise.resolve(); }, burst: p => { log.push(["burst", p.x, p.z]); return Promise.resolve(); } };
  await ok("演一次：只碰地一次、揚灰八把、繩子和影子收掉，再叫一次不會再掉", async () => {
    const g = M.makeHang(), h = P.playHang({ st, view, g, snd: k => log.push(["snd", k]) }), m = g.userData.m; let hits = 0; h.warn(true); await h.drop({ hit: () => hits++ }); await h.drop({ hit: () => hits++ });
    assert.equal(hits, 1); assert.equal(log.filter(x => x[0] === "burst").length, 8); assert.equal(log.filter(x => x[0] === "shake").length, 1); assert.deepEqual(log.filter(x => x[0] === "snd").map(x => x[1]), ["box-lock", "swing", "fall"]);
    assert.ok(!m.ropes.visible && !m.shade.visible); assert.ok(Math.abs(m.frame.position.y - 0.075) < 1e-9); assert.equal(view.alive.size, 1); h.free(); assert.equal(view.alive.size, 0);
  });
  await ok("吊著的時候慢慢晃：左右不到一度，掉下來以後不晃", async () => {
    const g = M.makeHang(), h = P.playHang({ st, view, g }), f = g.userData.m.frame, idle = [...view.alive][0]; let top = 0; for (let t = 0; t < 60; t += 0.1) { idle(t, 1); top = Math.max(top, Math.abs(f.rotation.z), Math.abs(f.rotation.x)); }
    assert.ok(top > 0.005 && top < Math.PI / 180, String(top)); await h.drop(); const z = f.rotation.z; idle(3, 1); assert.equal(f.rotation.z, z); h.free();
  });
  await ok("拉桿：扳完停在右邊，把手變暗；直接擺好的樣子跟扳完一樣", async () => {
    const a = M.makeLever(), b = M.makeLever(), c = g => { const o = []; g.traverse(m => m.isMesh && o.push(m.material.color.getHex(), m.material.emissiveIntensity || 0)); return o; }; const fresh = c(a); await P.playLever({ st, g: a }).pull(); P.playLever({ st, g: b }).rest(true); assert.deepEqual(c(a), c(b)); assert.notDeepEqual(c(a), fresh);
  });
  await ok("聲音的名字都在地下的聲音表裡", () => { const src = require("fs").readFileSync(path.join(__dirname, "../../web/src/rooms/cellar/board_ui.js"), "utf8"); for (const k of new Set(log.filter(x => x[0] === "snd").map(x => x[1]))) assert.ok(new RegExp(`["\\s{]${k}"?: `).test(src), k); });
  console.log(`machine_play.test：${n} 過，0 沒過`);
})().catch(e => { console.error(e); process.exit(1); });
