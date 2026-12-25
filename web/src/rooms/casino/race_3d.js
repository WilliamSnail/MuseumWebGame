// ================================================================
//  佩佩賽跑的立體跑道（three.js，12-26，翊文：「立體風格」，決定 0265）：五隻佩佩在博物館的走廊上跳著跑，疊在別人頭上被載走。
//    await makeRace({ host 放畫布的框, caps 五隻戴的帽子 })   沒有顯示卡、載不好回 null，畫面檔就用平面的
//      .set(view)              直接擺好，不演
//      .play(view)             照 view.runs 壹隻壹隻演，演完才 resolve；最後壹定跟 view.cells 壹樣
//      .throwAt(k, at, uid)    把 "pillow"／"banana" 丟到第幾格，飛過去落地才 resolve
//      .free()                 離開：把畫布還回去
//  跑到哪、踩到什麼都是伺服器算好的，這裡只演。view 的格式在 docs/規劃/多人/佩佩賽跑規劃.md 第六節；格子 0～L，走到 L 就是衝線。
//  佩佩和帽子用地下那壹套（rooms/cellar/board_caps.js、board_hats.js、gl_kit.js），小東西在 race_props.js。畫布跟 21 點、餐車輪流用（glTable）。只能用 import() 載入。
// ================================================================
import { DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, Vector3 } from "three";
import { itemHTML } from "../../core/ui_core.js";
import { stillMotion } from "../../core/ui_dom.js";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { easeIn, easeOut, freeAll, glTable, gpuOk, hop, linear } from "../../fx/gl_stage.js";
import { capName, capSpot, capTex, makeCap } from "../cellar/board_caps.js";
import { alive, dropHat, hatName, puffHat } from "../cellar/board_hats.js";
import { loadImg, paperCanvas, standee, texOf } from "../cellar/gl_kit.js";
import { makeBanana, makeConfetti, makeCushion, makeHall, makeRibbon } from "./race_props.js";

const WHO = [["紅", "生氣", "棒球帽"], ["黃", "開心", "黃雨帽"], ["綠", "開心", "廚師帽"], ["黑", "俄國8+9", "紳士帽"], ["虹彩", "開心", "皇冠"]]; // 編號 0～4：顏色、心情、沒給帽子時戴哪頂
const K = 1.32, UP = 0.72 * K, BACK = -0.08, FOV = 26, SIDE = -0.26, HIGH = 0.3; // 佩佩的紙板多大（身體大約六成五）；疊壹層高多少、往後退多少（下面那頂帽子才看得到）；鏡頭從左邊壹點、上面壹點看
const HOP = 0.27, READY = 0.22, HIT = 0.55, REST = 0.26; // 秒：跳壹格、蹲壹下、踩到東西、落地晃壹晃
const c01 = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t;

async function makeActor([color, mood, own], hat) {
  const it = { kind: "pepe", key: "", pick: { 稀有度: "普通", 心情: mood, 顏色: color, 帽子: hat || own, 姿勢: "站著" } }, cap = capName(it), name = cap || hatName(it);
  const [img, h] = await Promise.all([loadImg(itemHTML(it, { noBg: true, noHat: !!name })), name ? (cap ? capTex(name).then(tex => ({ tex })) : puffHat(name)) : null]);
  const g = new Group(), body = new Group(), tex = texOf(paperCanvas(img, { size: 384, edge: 2 })), pic = standee(tex, K, { glow: 0.42 }); pic.position.y = K / 2; body.add(pic); g.add(body);
  let c = null; if (h) { const o = makeCap({ tex: h.tex, geo: h.body && h, up: (h.up === undefined ? 18 : h.up) * 0.3, turn: h.turn, alive: alive(name), spot: capSpot(it), k: K, pic }); body.add(o); /* 這裡的鏡頭比地下低，照地下的高度會浮在頭上 */ c = o.userData.cap; }
  return { g, body, pic, cap: c, free() { freeAll(g); tex.dispose(); if (h) dropHat(h); } };
}

export async function makeRace({ host, caps = [], hold = 0 }) { // hold：照相用，演到第幾秒就停住
  if (!gpuOk()) return null;
  let actors; try { [actors] = await Promise.all([Promise.all(WHO.map((w, i) => makeActor(w, caps[i]))), matsReady()]); } catch (e) { return null; }
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(FOV, 1, 0.5, 90), sun = new DirectionalLight("#ffe9c8", 2.3), look = { x: 1, y: 1, w: 5, h: 3 };
  scene.environment = roomLight(); scene.environmentIntensity = 0.5; scene.add(new HemisphereLight("#fff1dc", "#5a3a2a", 1.5), sun, sun.target);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 6, bottom: -3, near: 0.5, far: 24 }); sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  let L = 0, hall = null, ribbon = null, cells = [], clock = 0, turn = 0, gone = false; const things = new Map(), bits = makeConfetti(70);
  actors.forEach(a => scene.add(a.g)); scene.add(bits.mesh);
  const view = { draw(ren) { ren.render(scene, cam); } }, mine = () => !gone && st.view === view && !st.lost;

  // ---------- 演壹段 ----------
  const run = async (my, sec, fn) => {
    if (my !== turn) return; if (stillMotion() || document.hidden || !mine()) { fn(1); clock += sec; return; }
    const t0 = clock; await st.run(sec, (_, t) => { if (my !== turn) return; const k = hold ? Math.min(t, c01((hold - t0) / sec)) : t; clock = t0 + k * sec; fn(k); }, linear); if (hold && clock >= hold - 1e-6) await new Promise(() => {}); };

  // ---------- 鏡頭 ----------
  function aim() {
    const asp = Math.max(0.5, st.w / st.h), H = Math.max(look.h, look.w / asp), d = H / 2 / Math.tan(FOV * Math.PI / 360);
    cam.aspect = asp; cam.position.set(look.x + SIDE * d, look.y + HIGH * d, d); cam.lookAt(look.x, look.y, 0); cam.updateProjectionMatrix();
    sun.target.position.set(look.x, 0, 0); sun.position.set(look.x - 4, 8, 7);
    const yaw = Math.atan2(SIDE, 1) * 0.6; actors.forEach(a => { a.g.rotation.y = yaw; });
  }
  // 要看到哪幾格、疊幾層。太散的時候看前面那幾隻，後面的可以出畫面
  function want(from, to, n) { const w = Math.min(11.5, Math.max(4.6, to - from + 2.4)), a = Math.max(from, to + 1.2 - w), h = Math.max(2.5, n * UP + 1.25); return { x: Math.max(1.2, (a + to) / 2), y: h / 2 - 0.42, w, h }; }
  const all = () => { const on = cells.map((c, i) => (c.length ? i : -1)).filter(i => i >= 0); return want(on[0] || 0, on.at(-1) || 0, Math.max(1, ...cells.map(c => c.length))); };
  const glide = (a, b, t) => { const k = t * t * (3 - 2 * t); for (const q in b) look[q] = mix(a[q], b[q], k); aim(); };

  // ---------- 擺 ----------
  const calm = a => { a.body.rotation.set(0, 0, 0); a.body.scale.set(1, 1, 1); a.body.position.set(0, 0, 0); if (a.cap) a.cap.rest(); };
  const put = (id, x, y, z) => actors[id].g.position.set(x, y, z), seat = (id, i, j) => put(id, i, j * UP, j * BACK);
  function drop(at) { const m = things.get(at); if (m) { freeAll(m); things.delete(at); } }
  function lay({ at, d }) { drop(at); const m = d > 0 ? makeCushion() : makeBanana(); m.position.set(at, 0, 0); things.set(at, m); scene.add(m); return m; }
  function set(v) {
    turn++; if (v.L !== L) { L = v.L; [hall, ribbon].forEach(o => o && freeAll(o)); hall = makeHall(L); ribbon = makeRibbon(); ribbon.position.x = L - 0.72; /* 前面那根柱子才不會擋到贏的那隻 */ scene.add(hall, ribbon); }
    cells = v.cells.map(c => c.slice()); while (cells.length <= L) cells.push([]); actors.forEach(calm); cells.forEach((c, i) => c.forEach((id, j) => seat(id, i, j)));
    [...things.keys()].filter(at => !v.things.some(t => t.at === at)).forEach(drop); v.things.forEach(t => { const m = things.get(t.at); if (!m || m.userData.d !== t.d) lay(t); });
    ribbon.userData.cut(cells[L].length ? 1 : 0); bits.set(0); Object.assign(look, all()); aim(); st.kick();
  }

  // ---------- 跑 ----------
  // 整疊壹起搬：ids 由下往上，lean 往前倒多少，越上面晃越多
  const pile = (ids, x, y, z, lean) => ids.forEach((id, k) => { put(id, x - lean * 0.07 * k, y + k * UP, z + k * BACK); actors[id].body.rotation.z = -lean * (0.07 + 0.045 * k); });
  const press = (id, k) => { actors[id].body.scale.set(1 + 0.16 * k, 1 - 0.22 * k, 1); };
  async function leap(my, ids, a, b, high, sec) {
    await run(my, sec, t => { const e = mix(t, easeOut(t), 0.25), up = Math.max(a.y, b.y) + high - mix(a.y, b.y, e); pile(ids, mix(a.x, b.x, e), mix(a.y, b.y, e) + up * hop(t), mix(a.z, b.z, e), Math.cos(t * Math.PI)); const c = actors[ids.at(-1)].cap; press(ids[0], 0.5 * (c01(1 - t * 5) + c01(t * 6 - 5)) - 0.35 * hop(t)); if (c) c.walk(t, 1); });
  }
  const wobble = (my, ids, x, y, sec = REST) => run(my, sec, t => { const w = Math.sin(t * Math.PI * 3) * (1 - t); pile(ids, x, y, (y / UP) * BACK, w * 0.8); press(ids[0], 0.5 * Math.cos(t * Math.PI * 2.5) * (1 - t) ** 2); if (t >= 1) ids.forEach(id => calm(actors[id])); });

  async function one(my, r) {
    const at = cells.findIndex(c => c.includes(r.p)); if (at < 0) return; const j = cells[at].indexOf(r.p), ids = cells[at].splice(j), stop = r.hit ? r.hit.at : r.to, from = { ...look }, near = { ...want(at, Math.max(stop, r.to), Math.max(ids.length + (cells[Math.min(L, stop)] || []).length, j + ids.length)) };
    await run(my, READY, t => { glide(from, near, t); press(r.p, easeIn(t) * 0.6); ids.slice(1).forEach((id, k) => put(id, at, (j + k + 1) * UP - 0.2 * easeIn(t) * 0.6, (j + k + 1) * BACK)); });
    let p = { x: at, y: j * UP, z: j * BACK };
    for (let i = at + 1; i <= stop; i++) { const n = cells[i].length, end = i === stop, q = end ? { x: i, y: n * UP, z: n * BACK } : { x: i, y: 0, z: n ? 0.62 : 0 }; if (i === L) burst(my); await leap(my, ids, p, q, end && n ? 0.45 : 0.42, end && n ? HOP * 1.4 : HOP); p = q; } // 路上有別隻：從前面繞過去；最後壹格才跳到頭上
    if (r.hit && things.has(r.hit.at)) {
      const m = things.get(r.hit.at), q = r.to, n = cells[q].length;
      if (r.hit.d > 0) { await run(my, HIT * 0.35, t => { m.scale.y = 1 - 0.6 * hop(t); pile(ids, p.x, p.y - 0.1 * hop(t), p.z, 0); press(ids[0], hop(t)); }); const s = { x: q, y: n * UP, z: n * BACK }; await leap(my, ids, p, s, 1.1, HIT); p = s; }
      else { const under = cells[q]; await run(my, HIT * 1.3, t => { const e = easeOut(c01((t - 0.25) / 0.75)), tip = c01(t / 0.25) * (1 - easeIn(c01((t - 0.7) / 0.3))); pile(ids, mix(p.x + 0.22 * c01(t / 0.25), q, e), 0.12 * tip, 0.3 * tip, -tip * 1.5); m.position.x = r.hit.at + 0.9 * e; m.position.y = 0.5 * hop(e); m.rotation.y = 9 * e; under.forEach((id, k) => put(id, q, mix(k, k + ids.length, easeOut(c01((t - 0.55) / 0.35))) * UP, (k + ids.length) * BACK)); }); cells[q] = ids.concat(under); p = { x: q, y: 0, z: 0 }; } // 退回去的插到最下面
      drop(r.hit.at);
    }
    if (!(r.hit && r.hit.d < 0)) cells[r.to] = cells[r.to].concat(ids);
    await wobble(my, ids, p.x, p.y); if (my === turn) cells.forEach((c, i) => c.forEach((id, k) => seat(id, i, k)));
  }
  // 衝線：彩帶斷開、紙片撒下來。跟跳的動作同時演，不等它
  function burst(my) { if (stillMotion() || !mine()) { ribbon.userData.cut(1); return; } bits.at(L, 1.5); const t0 = clock + HOP * 0.45; st.run(3, () => { if (my !== turn) return; const s = clock - t0; if (s > 0) { ribbon.userData.cut(c01(s / 0.5)); bits.set(s); } }, linear); }

  async function play(v) {
    const my = ++turn; actors.forEach(calm); for (const r of v.runs || []) { await one(my, r); if (my !== turn) return; }
    if (cells[L].length) { const ids = cells[L], a = { ...look }, b = want(L - 2, L, ids.length); await run(my, 1.5, t => { glide(a, b, c01(t * 2.5)); ids.forEach((id, k) => { put(id, L, k * UP + 0.32 * Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t * 0.5), k * BACK); actors[id].body.rotation.z = 0.12 * Math.sin(t * Math.PI * 6 + k); }); }); }
    else { const a = { ...look }, b = all(); await run(my, 0.35, t => glide(a, b, t)); }
    if (my === turn) set(v);
  }
  async function throwAt(k, at, uid) {
    const m = lay({ at, d: k === "pillow" ? 1 : -1 }), my = turn, side = String(uid || "").split("").reduce((n, c) => n + c.charCodeAt(0), 0) % 2 ? 1 : -1, x0 = look.x + side * 3.2;
    await run(my, 0.62, t => { m.position.set(mix(x0, at, t), mix(1.6, 0, easeIn(t)) + 1.1 * hop(t), mix(4.2, 0, t)); m.rotation.set(t * 6.283, t * 6.283 * side, 0); });
    await run(my, 0.26, t => { m.position.y = 0.16 * hop(t); m.scale.set(1 + 0.15 * hop(t), 1 - 0.3 * hop(t), 1 + 0.15 * hop(t)); }); if (things.get(at) === m) { m.position.set(at, 0, 0); m.rotation.set(0, 0, 0); m.scale.setScalar(1); st.kick(); }
  }

  // ---------- 畫布 ----------
  const fit = () => { const w = host.clientWidth, h = host.clientHeight; if (!w || !h || !mine()) return; if (st.w !== w || st.h !== h) st.size(w, h); aim(); st.kick(); }, eye = new ResizeObserver(fit);
  function free() { if (gone) return; const had = st.view === view; gone = true; turn++; eye.disconnect(); host.classList.remove("gl"); if (had) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } actors.forEach(a => a.free()); things.forEach(m => freeAll(m)); [hall, ribbon, bits.mesh].forEach(o => o && freeAll(o)); sun.dispose(); }
  st.stopJobs(); st.view = view; st.onLost = free; host.prepend(st.canvas); host.classList.add("gl"); eye.observe(host); fit();
  // spot：第幾格的上面第幾層在框裡的哪壹點，頭像和泡泡要靠過去用的
  return { set, play, throwAt, free, canvas: st.canvas, spot(i, n = 0) { const v = new Vector3(i, n * UP + K * 0.8, 0).project(cam); return [(v.x + 1) / 2 * st.w, (1 - v.y) / 2 * st.h]; }, peek: () => ({ cells: cells.map(c => c.slice()), at: actors.map(a => a.g.position.toArray()), things: [...things.keys()], clock, calls: st.calls, mem: { ...st.ren.info.memory } }) };
}
