// ================================================================
//  餐車的立體檯面和刷卡（three.js，12-25，翊文：「有一些立體的部分，然後買了的時候可以用做卡片刷卡的立體動畫」「刷卡應該用感應的就好了」）
//    dinerStage(框)  回傳檯面；沒有顯示卡、載不好回 null，畫面檔就用平面的。整個遊戲只有壹份，畫在牌桌那張畫布上（glTable，跟 21 點輪流用）
//      .move(框)            賭場整頁重畫、框換成新的：把畫布搬過去，不重做。正在刷也不會斷
//      .show(id)            托盤上直接放好那壹樣，null 是空的，不演
//      .pay(id, 價錢, ok)   刷卡。ok 是 Promise<boolean>（伺服器回了沒）：卡靠上去停著等，true 才亮綠燈、食物落到托盤；false（或出錯）把卡收回去，托盤不變
//      .skip()              馬上到最後的樣子；伺服器還沒回，就停在等的樣子，回了直接給結果
//      .at("tray")          托盤上方在框裡的哪壹點 [x, y]
//      .end()               離開餐車：把畫布還回去
//  卡從下面拿出來，靠在按鍵上感應，不經過螢幕前面，付完就收走，所以「付好了」和金額壹直看得到。
//  聲音：這裡只有感應到的那壹聲「嗶」（銀行的按鍵聲），付好的錢幣聲、倒酒聲在畫面檔（ui_casino_diner.js）。
//  買到什麼、扣多少是伺服器決定的，這裡只演。造型在 fx/things_diner.js。只能用 import() 載入。
// ================================================================
import { ACESFilmicToneMapping, Box3, DirectionalLight, Group, HemisphereLight, PerspectiveCamera, Scene, Vector3 } from "three";
import { casNum } from "../../../../shared/casino/core.js";
import { easeIn, easeOut, glTable, gpuOk, linear } from "../../fx/gl_stage.js";
import { matsReady, roomLight } from "../../fx/gl_mats.js";
import { CARD_W, LEAN, cardReady, makeCard, makeFood, makeReader, makeStall, makeTray, makeWave } from "../../fx/things_diner.js";
import { makeIcon } from "./holdem_things_3d.js";
import { keyBeep } from "../../fx/bank_sfx.js";
import { stillMotion } from "../../core/ui_dom.js";

const FAR = 16, TILT = 0.24, SLOW = 1.4, FAST = 0.66; // 鏡頭多遠、往下看多少；當天第壹次、之後，全部演完幾秒（不算等伺服器）
const SAY = { ask: "請感應", wait: "請稍候", ok: "付好了", no: "沒付成" };
const CARD = 0.9, SPOT = -0.335; // 卡縮多少、靠在機身的哪裡（按鍵那壹塊，上面就是螢幕）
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
  const st = glTable(), scene = new Scene(), cam = new PerspectiveCamera(10, 1, 1, 60), sun = new DirectionalLight("#ffedca", 3), stall = makeStall(), tray = makeTray(), reader = makeReader(), card = makeCard();
  scene.environment = roomLight(); scene.environmentIntensity = 0.6; scene.add(new HemisphereLight("#fff0d8", "#4a2c1c", 1), sun, sun.target, stall.g, tray, reader.g, card);
  sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -5, right: 5, top: 4, bottom: -4, near: 0.1, far: 24 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02;
  const glowT = stall.spot(2.6, 0.5), glowR = stall.spot(2.4, 0.3), ring = makeWave(); card.visible = ring.visible = false; reader.o.add(ring); ring.position.set(0, SPOT, 0.15);
  const foods = new Map(), P = { w: 0, h: 0, tray: 0, k: 1 }; // P：照框的大小排好的位置
  let on = null, turn = 0, busy = false, hurry = null, line = Promise.resolve(), host = null;
  const food = id => { if (!id) return null; if (!foods.has(id)) { const g = id.startsWith("tk-") ? makeThing(id.slice(3)) : makeFood(id); if (g) { g.visible = false; scene.add(g); } foods.set(id, g); } return foods.get(id); }; // 做過的留著，買幾次都不會變多
  const put = (g, up = 0, s = 1) => { g.visible = s > 0.01; g.position.set(P.tray, 0.1 * P.k + up, 0.1); g.scale.setScalar(1.15 * P.k * Math.max(0.01, s)); g.rotation.set(0, 0.12, 0); };
  const view = { draw(ren) { const old = ren.toneMapping, ex = ren.toneMappingExposure; ren.toneMapping = ACESFilmicToneMapping; ren.toneMappingExposure = 1.1; ren.render(scene, cam); ren.toneMapping = old; ren.toneMappingExposure = ex; } }; // 別張桌子沒有用這個調色，畫完還回去

  // ---------- 照框的大小排：有黑板的（框.board，畫面檔說的；沒說就看長寬比）左邊四成是黑板，東西放右邊；手機最右邊留給「買到什麼」的牌子 ----------
  function lay(W, H) {
    const wide = host && host.board !== undefined ? host.board : W / H > 2.7, see = wide ? 2.42 : 2.16, w = see * W / H, x0 = -w / 2 + (wide ? w * 0.41 : 0), fw = w / 2 - x0, k = Math.min(wide ? 1.12 : 1, fw / 4.35);
    cam.fov = Math.atan(see / 2 / FAR) * 360 / Math.PI; cam.aspect = W / H; const cy = wide ? 0.96 : 0.84; cam.position.set(0, cy + FAR * Math.sin(TILT), FAR * Math.cos(TILT)); cam.lookAt(0, cy, 0); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    Object.assign(P, { w: W, h: H, k, tray: x0 + fw * 0.235 });
    tray.position.set(P.tray, 0, 0.1); tray.scale.setScalar(k); reader.g.position.set(x0 + fw * (wide ? 0.72 : 0.585), 0, 0.1); reader.g.scale.setScalar(k); reader.g.updateMatrixWorld(true);
    card.scale.setScalar(k * CARD);
    const top = cy + see / 2, s = wide ? 1 : 0.82; stall.roof.position.set(0, top - 0.32 * s + 0.15, 0.85); /* 棚子在食物前面：掉下來的時候從後面出來 */ stall.roof.scale.set(s, s, 1); stall.lights.position.set(0, top - 0.5 * s, 0.3); stall.lights.scale.set(s, s, 1);
    glowT.position.set(P.tray, 0.65, -0.8); glowR.position.set(reader.g.position.x, 0.8, -0.9); sun.position.set(-3 + x0 / 2, 6, 5);
    foods.forEach(g => { if (g && g.visible) put(g); }); st.size(W, H);
  }
  // 卡的位置：near 是靠多近（1 貼著感應、0 在前面壹點），out 是收在畫面下面多少（1 整張看不到）
  const pose = (near, out, bob = 0) => { card.visible = out < 0.995; card.position.set(0, SPOT, 0.17 + 0.22 * (1 - near) + bob); reader.o.localToWorld(card.position); card.position.x += 0.35 * out * P.k; card.position.y -= 1.7 * out * P.k; card.position.z += 0.5 * out; card.rotation.set(LEAN + 0.3 * out, -0.3 * out, -0.14 * out); };
  // 感應的圈：從卡的下面往外散開壹圈
  const wave = t => { ring.visible = t > 0 && t < 1; ring.scale.setScalar(0.75 + 0.65 * t); ring.material.opacity = 0.6 * (1 - t); };
  const seenY = (o, x, y, z) => { o.updateWorldMatrix(true, false); return (1 - o.localToWorld(new Vector3(x, y, z)).project(cam).y) / 2 * P.h; };
  const only = id => { foods.forEach((g, k) => { if (g) g.visible = k === id; }); const g = food(id); if (g) put(g); on = g ? id : null; };
  const rest = () => { card.visible = ring.visible = false; reader.lamps(1, "#7fd0ff"); };
  const mine = () => st.view === view && !st.lost && st.canvas.isConnected;
  const quick = () => document.hidden || stillMotion() || !mine();
  // 演壹段。跳過、分頁藏起來、畫布被別桌拿走，都馬上結束，不會卡住
  const act = (sec, f, my) => (my.fast || quick() ? (f(1), Promise.resolve()) : Promise.race([st.run(sec, t => { if (turn === my.n && !my.fast) f(t); }, linear), my.cut]).then(() => { if (turn === my.n) f(1); }));

  async function play(my, id, price, ok) {
    my.n = ++turn; const day = new Date().toDateString(), T = day === seenDay ? FAST : SLOW, money = typeof price === "number" ? casNum(price) : String(price);
    busy = true; document.addEventListener("visibilitychange", hidden);
    let back = null; const reply = Promise.resolve(ok).then(v => { back = v !== false && !!v; }, () => { back = false; });
    try {
      reader.say(SAY.ask, money, "wait"); reader.lamps(1, "#ffcf5a");
      await act(T * 0.32, t => pose(0, 1 - easeOut(t)), my); await act(T * 0.12, t => pose(easeIn(t), 0), my); // 拿上來、靠上去
      if (!my.fast) keyBeep(); reader.say(SAY.wait, money, "wait");
      for (let i = 1; back === null; i++) { if (my.fast || quick()) { st.kick(); await reply; break; } reader.lamps(1 + (i >> 1) % 4, "#ffcf5a"); await Promise.race([act(0.14, t => { pose(1, 0, Math.sin((i + t) * 0.9) * 0.008); wave(((i + t) / 5) % 1); }, my), reply]); } // 等伺服器：卡靠著不動，圈往外散，燈輪流亮
      const g = back ? food(id) : null, old = on && on !== id ? foods.get(on) : null;
      if (back) { seenDay = day; reader.say(SAY.ok, money, "ok"); reader.lamps(4); } else { reader.say(SAY.no, "", "no"); reader.lamps(4, "#ff6a55"); }
      await act(T * 0.5, t => {
        wave(t / 0.5); pose(1 - c01((t - 0.15) / 0.3), easeIn(c01((t - 0.2) / 0.6)));
        if (!g) return; if (old) { const s = 1 - c01(t / 0.25); put(old, 0, s); }
        const f = c01((t - 0.12) / 0.5), b = c01((t - 0.62) / 0.38), q = Math.sin(b * Math.PI) * (1 - b) * 0.12; if (f <= 0) { if (on === id) put(g, 0, 1 - c01(t / 0.12)); else g.visible = false; return; } put(g, 1.5 * (1 - easeIn(f))); if (b > 0) { g.scale.y *= 1 - q; g.scale.x *= 1 + q * 0.5; }
      }, my);
      if (back) only(id); rest(); if (!back) reader.lamps(4, "#ff6a55"); else reader.lamps(4); st.kick(); return back;
    } finally { busy = false; if (hurry === my.rush) hurry = null; document.removeEventListener("visibilitychange", hidden); }
  }
  const hidden = () => { if (document.hidden && hurry) hurry(); };

  const fit = () => { if (!host || st.view !== view) return; const W = host.clientWidth, H = host.clientHeight; if (!W || !H) return; if (W !== P.w || H !== P.h || st.w !== W || st.h !== H) lay(W, H); else st.kick(); };
  const eye = new ResizeObserver(fit);
  const it = {
    canvas: st.canvas, st,
    show(id) { if (busy) return; if (id !== on) { only(id); st.kick(); } },
    pay(id, price, ok) { if (hurry) hurry(); const my = { fast: false }, go = () => play(my, id, price, ok); my.cut = new Promise(done => { my.rush = () => { my.fast = true; done(); st.kick(); }; }); hurry = my.rush; return (line = line.then(go, go)); }, // 上壹次還在演：直接演完再換這次
    skip() { if (hurry) hurry(); },
    move(el) {
      if (host !== el) { if (host) { eye.unobserve(host); host.classList.remove("gl"); } host = el; eye.observe(el); }
      if (st.view !== view) { st.stopJobs(); st.view = view; st.onLost = lost; }
      if (st.canvas.parentNode !== el) el.prepend(st.canvas); el.classList.add("gl"); fit();
    },
    at(what) { const v = new Vector3(what === "tray" ? P.tray : reader.g.position.x, 1.18 * P.k, 0.1).project(cam); return [(v.x + 1) / 2 * P.w, (1 - v.y) / 2 * P.h]; },
    end() { if (hurry) hurry(); if (host) { eye.unobserve(host); host.classList.remove("gl"); host = null; } if (st.view === view) { st.stopJobs(); st.view = null; st.onLost = null; st.canvas.remove(); } reader.say("歡迎"); rest(); },
    // 檢查用：現在演到哪、有幾樣食物的造型、卡的上緣在螢幕下緣的下面幾點（負的就是蓋到了）
    peek: () => ({ on, busy, foods: foods.size, card: card.visible, gap: seenY(card, 0, CARD_W * 0.315, 0) - seenY(reader.o, 0, 0.0065, 0.118), mem: { ...st.ren.info.memory } }),
  };
  const lost = () => { if (hurry) hurry(); eye.disconnect(); if (host) host.classList.remove("gl"); st.canvas.remove(); me = null; };
  rest(); return it;
}
