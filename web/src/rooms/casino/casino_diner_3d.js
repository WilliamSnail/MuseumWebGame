// ================================================================
//  餐車的立體檯面和刷卡（three.js，12-25，翊文：「有一些立體的部分，然後買了的時候可以用做卡片刷卡的立體動畫」「刷卡應該用感應的就好了」）
//    dinerStage(框)  回傳檯面；沒有顯示卡、載不好回 null，畫面檔就用平面的。整個遊戲只有壹份，畫在牌桌那張畫布上（glTable，跟 21 點輪流用）
//      .move(框)            賭場整頁重畫、框換成新的：把畫布搬過去，不重做。正在刷也不會斷
//      .show(id)            托盤上直接放好那壹樣，null 是空的，不演
//      .pay(id, 價錢, ok, paid)   刷卡。ok 是 Promise<boolean>（伺服器回了沒）：卡靠上去停著等，true 才亮綠燈、食物落到托盤；false（或出錯）把卡收回去，托盤不變。paid 是付好的那壹刻叫壹次（放錢幣聲）
//      排場照價錢分三級（casPayLevel，數字在 NUM.casino.payShow，12-27）：0 平常；1 黑金卡在旁邊轉兩圈，光束裡放下東西；2 黑金卡拋起來、灑金粉，付好了燈暗下來，只照托盤，東西在絨布墊上轉壹圈
//      .skip()              馬上到最後的樣子；伺服器還沒回，就停在等的樣子，回了直接給結果
//      .at("tray")          托盤上方在框裡的哪壹點 [x, y]
//      .end()               離開餐車：把畫布還回去
//  卡從下面拿出來，靠在按鍵上感應，不經過螢幕前面（拋的時候在刷卡機左邊），付完就收走，所以「付好了」和金額壹直看得到。
//  聲音：這裡有感應到的那壹聲「嗶」（銀行的按鍵聲）、黑金卡劃過空氣、最貴的壹聲低鐘，付好的錢幣聲、倒酒聲在畫面檔（ui_casino_diner.js）。
//  買到什麼、扣多少是伺服器決定的，這裡只演。造型在 fx/things_diner.js。只能用 import() 載入。
// ================================================================
import { ACESFilmicToneMapping, Box3, DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, SpotLight, Vector3 } from "three";
import { casNum, casPayLevel } from "../../../../shared/casino/core.js";
import { easeIn, easeOut, glTable, gpuOk, linear } from "../../fx/gl_stage.js";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { CARD_W, LEAN, PAD_H, cardReady, makeBeam, makeBlackCard, makeCard, makeGlitter, makePad, makeFood, makeReader, makeStall, makeTray, makeWave } from "../../fx/things_diner.js";
import { makeIcon } from "./holdem_things_3d.js";
import { keyBeep } from "../../fx/bank_sfx.js";
import { snd, stillMotion } from "../../core/ui_dom.js";

const FAR = 16, TILT = 0.24, SLOW = 1.4, FAST = 0.66; // 鏡頭多遠、往下看多少；當天第壹次、之後，全部演完幾秒（不算等伺服器）
const SAY = { ask: "請感應", wait: "請稍候", ok: "付好了", no: "沒付成" };
const CARD = 0.9, SPOT = -0.335; // 卡縮多少、靠在機身的哪裡（按鍵那壹塊，上面就是螢幕）
const SHOW = [null, { air: 1.2, land: 0.16, end: 1.05 }, { air: 1.85, land: 0.12, end: 1.85 }]; // 黑金卡：在空中幾秒、貼上去幾秒、付好了以後幾秒
const sm = t => t * t * (3 - 2 * t), mix = (a, b, t) => a + (b - a) * t;
const c01 = v => Math.max(0, Math.min(1, v));
let me = null, made = null, seenDay = "";

// 牌桌道具（id 是 "tk-choco"）：道具那套模型，縮到跟食物差不多大、底放在 y＝0
function makeThing(k) {
  const made = makeIcon(k), m = made && made.g; if (!m) return null;
  const size = new Box3().setFromObject(m).getSize(new Vector3()); m.scale.multiplyScalar(0.8 / Math.max(size.x, size.y));
  const b = new Box3().setFromObject(m), c = b.getCenter(new Vector3()), g = new Group(); m.position.x -= c.x; m.position.y -= b.min.y; m.position.z -= c.z; g.add(m); return g;
}

export async function dinerStage(host) {
  if (!gpuOk()) return null;
  try { await (made || (made = Promise.all([matsReady(), cardReady()]))); if (!me) me = build(); me.move(host); return me; } catch (e) { made = null; me = null; return null; }
}

function build() {
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(10, 1, 1, 60), sun = new DirectionalLight("#ffedca", 3), stall = makeStall(), tray = makeTray(), reader = makeReader(), plain = makeCard(), black = makeBlackCard(), beam = makeBeam(), pad = makePad(), gold = makeGlitter(), sky = new HemisphereLight("#fff0d8", "#4a2c1c", 1), spot = new SpotLight("#ffe3ad", 0, 0, 0.5, 0.7, 0); let card = plain; // spot 壹直都在、平常是 0：臨時多壹盞燈，全部的材質要重編
  scene.environment = roomLight(); scene.environmentIntensity = 0.6; scene.add(sky, sun, sun.target, spot, spot.target, stall.g, tray, reader.g, plain, black.g, beam.g, pad, gold.mesh); black.g.visible = false; black.shine(0);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 0.1, far: 24 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  const glowT = stall.spot(2.6, 0.5), glowR = stall.spot(2.4, 0.3), ring = makeWave(); card.visible = ring.visible = false; reader.o.add(ring); ring.position.set(0, SPOT, 0.15);
  const foods = new Map(), P = { w: 0, h: 0, tray: 0, k: 1 }; // P：照框的大小排好的位置
  let on = null, turn = 0, busy = false, hurry = null, line = Promise.resolve(), host = null;
  const food = id => { if (!id) return null; if (!foods.has(id)) { const g = id.startsWith("tk-") ? makeThing(id.slice(3)) : makeFood(id); if (g) { g.visible = false; scene.add(g); } foods.set(id, g); } return foods.get(id); }; // 做過的留著，買幾次都不會變多
  const put = (g, up = 0, s = 1) => { g.visible = s > 0.01; g.position.set(P.tray, (0.1 + (pad.visible ? PAD_H : 0)) * P.k + up, 0.1); g.scale.setScalar(1.15 * P.k * Math.max(0.01, s)); g.rotation.set(0, 0.12, 0); };
  const view = { draw(ren) { const old = ren.toneMapping, ex = ren.toneMappingExposure; ren.toneMapping = ACESFilmicToneMapping; ren.toneMappingExposure = 1.1; ren.render(scene, cam); ren.toneMapping = old; ren.toneMappingExposure = ex; } }; // 別張桌子沒有用這個調色，畫完還回去

  // ---------- 照框的大小排：有黑板的（框.board，畫面檔說的；沒說就看長寬比）左邊四成是黑板，東西放右邊；手機最右邊留給「買到什麼」的牌子 ----------
  function lay(W, H) {
    const wide = host && host.board !== undefined ? host.board : W / H > 2.7, see = wide ? 2.42 : 2.16, w = see * W / H, x0 = -w / 2 + (wide ? w * 0.41 : 0), fw = w / 2 - x0, k = Math.min(wide ? 1.12 : 1, fw / 4.35);
    cam.fov = Math.atan(see / 2 / FAR) * 360 / Math.PI; cam.aspect = W / H; const cy = wide ? 0.96 : 0.84; cam.position.set(0, cy + FAR * Math.sin(TILT), FAR * Math.cos(TILT)); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    Object.assign(P, { w: W, h: H, k, side: wide ? -1.22 : -1.02, tray: x0 + fw * 0.235 });
    tray.position.set(P.tray, 0, 0.1); tray.scale.setScalar(k); reader.g.position.set(x0 + fw * (wide ? 0.72 : 0.585), 0, 0.1); reader.g.scale.setScalar(k); reader.g.updateMatrixWorld(true);
    [plain, black.g].forEach(c => c.scale.setScalar(k * CARD)); beam.g.position.set(P.tray, 0.08 * k, 0.1); beam.g.scale.setScalar(k); pad.position.set(P.tray, 0.08 * k, 0.1); pad.scale.setScalar(k); gold.size(Math.max(3, H * 0.016) * Math.min(globalThis.devicePixelRatio || 1, 2)); spot.position.set(P.tray, 1.72 * k, 0.9); // 在棚子下面，不照到布
     spot.target.position.set(P.tray, 0.3, 0.1); spot.target.updateMatrixWorld();
    const top = cy + see / 2, s = wide ? 1 : 0.82; stall.roof.position.set(0, top - 0.32 * s + 0.15, 0.85); /* 棚子在食物前面：掉下來的時候從後面出來 */ stall.roof.scale.set(s, s, 1); stall.lights.position.set(0, top - 0.5 * s, 0.3); stall.lights.scale.set(s, s, 1);
    glowT.position.set(P.tray, 0.65, -0.8); glowR.position.set(reader.g.position.x, 0.8, -0.9); sun.position.set(-3 + x0 / 2, 6, 5);
    foods.forEach(g => { if (g && g.visible) put(g); }); st.size(W, H);
  }
  // 卡的位置：near 是靠多近（1 貼著感應、0 在前面壹點），out 是收在畫面下面多少（1 整張看不到）
  const pose = (near, out, bob = 0) => { card.visible = out < 0.995; card.position.set(0, SPOT, 0.17 + 0.22 * (1 - near) + bob); reader.o.localToWorld(card.position); card.position.x += 0.35 * out * P.k; card.position.y -= 1.7 * out * P.k; card.position.z += 0.5 * out; card.rotation.set(LEAN + 0.3 * out, -0.3 * out, -0.14 * out); };
  // 黑金卡在空中：站在刷卡機左邊，不擋螢幕。x、y 是離刷卡機中間、檯面多遠
  const air = (x, y, rx, ry, rz) => { card.visible = true; card.position.set(reader.g.position.x + x * P.k, y * P.k, 1.05); card.rotation.set(rx, ry, rz); };
  const spin = q => Math.PI * 2 * q;
  // 從空中滑到感應的地方：先往下、再往右，才不會從螢幕前面過
  function glide(q, y0, rx, ry) { const e = sm(q), a = { x: P.side * P.k + reader.g.position.x, y: y0 * P.k, z: 1.05 }; pose(0, 0); const { x, y, z } = card.position, side = sm(c01((q - 0.42) / 0.58)); card.position.set(mix(a.x, x, side), mix(a.y, y, sm(c01(q / 0.68))), mix(a.z, z, side)); card.rotation.set(mix(rx, LEAN, e), mix(ry, 0, e), mix(-0.12, 0, e)); }
  // 貴重：拿上來、轉兩圈（看得到背面）、滑下去
  function twirl(t) { const up = easeOut(c01(t / 0.28)), turn = sm(c01((t - 0.08) / 0.62)); black.shine(c01((t - 0.55) / 0.35)); if (t < 0.72) air(P.side, -0.5 + 1.52 * up + 0.05 * Math.sin(turn * Math.PI), -0.12, spin(2 * turn), -0.12); else glide((t - 0.72) / 0.28, 1.02, -0.12, 0); }
  // 最貴：沉壹下、拋上去，到頂慢下來轉，落下來貼上
  function toss(t) {
    const up = easeOut(c01(t / 0.16)), dip = Math.sin(Math.PI * c01((t - 0.14) / 0.1)), q = c01((t - 0.22) / 0.52), high = 1 - Math.abs(2 * q - 1) ** 2.6, turns = 3 * (q + 0.42 * Math.sin(spin(q)) / 6.283); // 中間轉得慢
    black.shine(c01((q - 0.3) / 0.4)); gold.mesh.position.set(reader.g.position.x + P.side * P.k, 1.32 * P.k, 0.95); gold.set(c01((t - 0.42) / 0.5));
    if (t < 0.74) air(P.side, -0.5 + 1.3 * up - 0.12 * dip + 0.5 * high, -0.12 - spin(turns), 0.25 * high, -0.12); else glide((t - 0.74) / 0.26, 0.8, -0.12, 0);
  }
  // 燈暗多少（0 平常、1 只剩照托盤的）
  const bulbs = stall.lights.userData.glow, dim = v => { sun.intensity = 3 - 2.35 * v; sky.intensity = 1 - 0.72 * v; scene.environmentIntensity = 0.6 - 0.38 * v; bulbs.opacity = 0.55 * (1 - 0.75 * v); glowR.material.opacity = 0.3 * (1 - v); spot.intensity = 5.5 * v; };
  const plainAgain = () => { dim(0); beam.set(0); gold.set(0); black.shine(0); black.g.visible = false; card = plain; };
  // 感應的圈：從卡的下面往外散開壹圈
  const wave = t => { ring.visible = t > 0 && t < 1; ring.scale.setScalar(0.75 + 0.65 * t); ring.material.opacity = 0.6 * (1 - t); };
  const seenY = (o, x, y, z) => { o.updateWorldMatrix(true, false); return (1 - o.localToWorld(new Vector3(x, y, z)).project(cam).y) / 2 * P.h; };
  const only = (id, lv = 0) => { pad.visible = lv > 1 && !!food(id); pad.scale.setScalar(P.k || 1); foods.forEach((g, k) => { if (g) g.visible = k === id; }); const g = food(id); if (g) put(g); on = g ? id : null; };
  const rest = () => { card.visible = ring.visible = false; reader.lamps(1, "#7fd0ff"); };
  const mine = () => st.view === view && !st.lost && st.canvas.isConnected;
  const quick = () => document.hidden || stillMotion() || !mine();
  // 演壹段。跳過、分頁藏起來、畫布被別桌拿走，都馬上結束，不會卡住
  const act = (sec, f, my) => (my.fast || quick() ? (f(1), Promise.resolve()) : Promise.race([st.run(sec, t => { if (turn === my.n && !my.fast) f(t); }, linear), my.cut]).then(() => { if (turn === my.n) f(1); }));

  async function play(my, id, price, ok, paid) {
    const lv = casPayLevel(price), far = SHOW[lv]; my.n = ++turn; const day = new Date().toDateString(), T = day === seenDay ? FAST : SLOW, money = typeof price === "number" ? casNum(price) : String(price);
    busy = true; document.addEventListener("visibilitychange", hidden);
    let back = null; const reply = Promise.resolve(ok).then(v => { back = v !== false && !!v; }, () => { back = false; });
    try {
      reader.say(SAY.ask, money, "wait"); reader.lamps(1, "#ffcf5a"); if (lv) { plain.visible = false; card = black.g; }
      if (lv) { if (!my.fast && !quick()) snd("cardSwish", lv); await act(far.air, lv > 1 ? toss : twirl, my); await act(far.land, t => pose(easeIn(t), 0), my); }
      else await act(T * 0.32, t => pose(0, 1 - easeOut(t)), my).then(() => act(T * 0.12, t => pose(easeIn(t), 0), my)); // 拿上來、靠上去
      if (!my.fast) keyBeep(); reader.say(SAY.wait, money, "wait");
      for (let i = 1; back === null; i++) { if (my.fast || quick()) { st.kick(); await reply; break; } reader.lamps(1 + (i >> 1) % 4, "#ffcf5a"); await Promise.race([act(0.14, t => { pose(1, 0, Math.sin((i + t) * 0.9) * 0.008); wave(((i + t) / 5) % 1); }, my), reply]); } // 等伺服器：卡靠著不動，圈往外散，燈輪流亮
      const g = back ? food(id) : null, old = on && on !== id ? foods.get(on) : null;
      if (back) { seenDay = day; reader.say(SAY.ok, money, ["ok", "rich", "gold"][lv]); reader.lamps(4, lv ? "#ffd35a" : undefined); if (paid) paid(); if (lv > 1 && !my.fast && !quick()) snd("cardBell"); } else { reader.say(SAY.no, "", "no"); reader.lamps(4, "#ff6a55"); }
      if (back && lv) await act(far.end, t => {
        const s = t * far.end; wave(s / 0.4); pose(1 - c01((s - 0.12) / 0.25), easeIn(c01((s - 0.16) / 0.42))); // 卡收走
        if (old || on === id) { const q = 1 - c01(s / 0.2), it = old || g; if (q > 0) { put(it, 0, q); if (pad.visible) pad.scale.setScalar(P.k * Math.max(0.01, q)); return; } if (old) old.visible = false; }
        if (lv > 1) { pad.visible = !!g; pad.scale.setScalar(P.k * Math.max(0.01, easeOut(c01((s - 0.2) / 0.2)))); dim(sm(c01(s / 0.3)) * (1 - sm(c01((t - 0.86) / 0.14)))); } else pad.visible = false;
        beam.set((lv > 1 ? 0.5 : 0.36) * sm(c01((s - 0.15) / 0.2)) * (1 - sm(c01((t - 0.8) / 0.2)))); if (!g) return;
        const f = c01((s - 0.28) / 0.5); if (f <= 0) { g.visible = false; return; } put(g, 0.95 * P.k * (1 - sm(f)), Math.min(1, 0.6 + f)); if (lv > 1) g.rotation.y += spin(sm(c01((s - 0.5) / (far.end - 0.6))));
      }, my);
      else await act(T * 0.5, t => {
        wave(t / 0.5); pose(1 - c01((t - 0.15) / 0.3), easeIn(c01((t - 0.2) / 0.6)));
        if (!g) return; if (old) { const s = 1 - c01(t / 0.25); put(old, 0, s); }
        const f = c01((t - 0.12) / 0.5), b = c01((t - 0.62) / 0.38), q = Math.sin(b * Math.PI) * (1 - b) * 0.12; if (f <= 0) { if (on === id) put(g, 0, 1 - c01(t / 0.12)); else g.visible = false; return; } put(g, 1.5 * (1 - easeIn(f))); if (b > 0) { g.scale.y *= 1 - q; g.scale.x *= 1 + q * 0.5; }
      }, my);
      if (back) only(id, lv); rest(); plainAgain(); if (!back) reader.lamps(4, "#ff6a55"); else reader.lamps(4, lv ? "#ffd35a" : undefined); st.kick(); return back;
    } finally { busy = false; plainAgain(); if (hurry === my.rush) hurry = null; document.removeEventListener("visibilitychange", hidden); }
  }
  const hidden = () => { if (document.hidden && hurry) hurry(); };

  const flat = (o, w, h, y0 = 0, z = 0) => { o.updateWorldMatrix(true, false); const p = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => o.localToWorld(new Vector3(a * w / 2, y0 + b * h / 2, z)).project(cam)), xs = p.map(v => (v.x + 1) / 2 * P.w), ys = p.map(v => (1 - v.y) / 2 * P.h); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; };
  function reach() { if (!card.visible) return { cover: 0, top: 0 }; const c = flat(card, CARD_W, CARD_W * 0.63), q = flat(reader.o, 0.82, 0.487, 0.25, 0.118), w = Math.min(c[2], q[2]) - Math.max(c[0], q[0]), h = Math.min(c[3], q[3]) - Math.max(c[1], q[1]); return { cover: w > 0 && h > 0 ? w * h / ((q[2] - q[0]) * (q[3] - q[1])) : 0, top: c[1] }; }
  const fit = () => { if (!host || st.view !== view) return; const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; if (W !== P.w || H !== P.h || st.w !== W || st.h !== H) lay(W, H); else st.kick(); };
  const eye = new ResizeObserver(fit);
  const it = {
    canvas: st.canvas, st,
    show(id) { if (busy) return; if (id !== on) { only(id); st.kick(); } },
    pay(id, price, ok, paid) { if (hurry) hurry(); const my = { fast: false }, go = () => play(my, id, price, ok, paid); my.cut = new Promise(done => { my.rush = () => { my.fast = true; done(); st.kick(); }; }); hurry = my.rush; return (line = line.then(go, go)); }, // 上壹次還在演：直接演完再換這次
    skip() { if (hurry) hurry(); },
    move(el) {
      if (host !== el) { if (host) { eye.unobserve(host); host.classList.remove("gl"); } host = el; eye.observe(el); }
      if (st.view !== view) { st.stopJobs(); st.view = view; st.onLost = lost; }
      if (st.canvas.parentNode !== el) el.prepend(st.canvas); el.classList.add("gl"); fit();
    },
    at(what) { const v = new Vector3(what === "tray" ? P.tray : reader.g.position.x, 1.18 * P.k, 0.1).project(cam); return [(v.x + 1) / 2 * P.w, (1 - v.y) / 2 * P.h]; },
    end() { if (hurry) hurry(); if (host) { eye.unobserve(host); host.classList.remove("gl"); host = null; } if (st.view === view) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } reader.say("歡迎"); rest(); },
    // 檢查用：現在演到哪、有幾樣食物的造型、卡的上緣在螢幕下緣的下面幾點（負的就是蓋到了）
    // cover：卡蓋到螢幕幾成；top：卡最高到框的哪裡（負的是出框）
    peek: () => ({ on, busy, black: black.g.visible, dim: spot.intensity, pad: pad.visible, ...reach(), foods: foods.size, card: card.visible, gap: seenY(card, 0, CARD_W * 0.315, 0) - seenY(reader.o, 0, 0.0065, 0.118), mem: { ...st.ren.info.memory } }),
  };
  const lost = () => { if (hurry) hurry(); eye.disconnect(); if (host) host.classList.remove("gl"); st.canvas.remove(); me = null; };
  rest(); return it;
}
