// ================================================================
//  換帽子的動畫（three.js，12-24，帽子第 8 步）：畫面中間那隻佩佩，舊帽子彈走、新帽子掉下來戴好。
//    hatPlay(框, 牠的長相, 換成哪頂, { live, land, home })   帽子已經換好、存好了才叫，這裡只演。點壹下、按任何鍵就結束
//      live()：還是最新的那次嗎，不是就馬上收；land()：戴好（拿下來）的那壹下；home()：演完縮回哪裡（圖鑑說明牌的圖、或選中的格子），沒有就原地淡掉
//  帽子和紙板用地下場上那壹套（rooms/cellar/board_caps.js、board_hats.js、gl_kit.js），什麼時候演、排隊、收掉用 core/ui_got.js 的 flyShow。
//  圍巾、領結、項鍊、耳環畫在身上，沒有立體的：整張轉壹圈，轉回來就換好了。
//  鏡頭是平的看過去，帽子往上飛就會看到裡面，所以頂端壹直往前斜壹點（TIP），越高斜越多。
// ================================================================
import { Group } from "three";
import { ART } from "../core/art.js";
import { FIT, IMG, itemHTML } from "../core/ui_core.js";
import { easeIn, easeOut, freeAll, hop, linear } from "../fx/gl_stage.js";
import { overlayScene, sparks } from "../fx/gl_props.js";
import { capName, capSpot, capTex, makeCap } from "../rooms/cellar/board_caps.js";
import { alive, dropHat, hatName, puffHat, sway } from "../rooms/cellar/board_hats.js";
import { loadImg, paperCanvas, standee, texOf } from "../rooms/cellar/gl_kit.js";

const OFF = 0.34, TURN = 0.36, DROP = 0.24, LAND = 0.42, LOOK = 0.3, OUT = 0.16, FLY = 0.26, DOTS = 12, TIP = 0.2, SIT = 1, THERE = 0.75; // 秒：彈走、轉壹圈、掉下來、壓壹下彈回來、停著看、原地淡掉、縮回去（THERE：到位了，剩下的換成卡片上那隻）
const c01 = v => Math.max(0, Math.min(1, v));

// 演哪幾段、各從第幾秒開始。on、off：有沒有立體的帽子；turn：身上那種，要整張轉
export function hatPlan({ off, on, turn, home }) {
  const p = { off: null, turn: null, on: null }; let t = 0.16;
  if (off) { p.off = t; t += OFF; } if (turn) { p.turn = t; t += TURN; } if (on) { p.on = Math.max(0.2, t - (off ? 0.04 : 0)); t = p.on + DROP + LAND; }
  p.land = on ? p.on + DROP : turn ? p.turn + TURN : p.off + OFF * 0.5; p.leave = t + (on ? 0.04 : LOOK); /* 壓壹下的時候就看得到了，不用再等那麼久 */ p.sec = p.leave + (home ? FLY : OUT); return p;
}
const itemOf = (pick, hat) => ({ kind: "pepe", key: "", pick: Object.assign({}, pick, { 帽子: hat }) });
// 帽子高的，圖會把整隻縮小壹點（art.js）。這裡身體都用沒戴帽子的那張，才不會換到壹半變大變小；帽子的位置、大小照同樣的比例放回來
const topOf = pick => 186 - ART.headTop(pick, { custom: IMG, fit: FIT });
function spotOf(pick, it) { const p = capSpot(it), b = topOf(itemOf(pick, "沒有").pick), k = b > 1 ? topOf(it.pick) / b : 1; /* 倒立：頭在地上，不會縮 */ return { x: 100 + (p.x - 100) / k, y: 186 - (186 - p.y) / k, s: p.s / k }; }
async function dressed(pick, hat) {
  const it = itemOf(pick, hat), cap = capName(it), name = cap || hatName(it), [img, h] = await Promise.all([loadImg(itemHTML(name ? itemOf(pick, "沒有") : it, { noBg: true })), name ? (cap ? capTex(name).then(tex => ({ tex })) : puffHat(name)) : null]);
  return { name, img, h, body: hat === "沒有" || !!name, spot: name ? spotOf(pick, it) : null }; // body：身上沒有畫東西
}

// 坐在頭上：地下的高度是給從上面看的鏡頭用的，平的看會浮起來。這裡照形狀量出中間那段最低的地方，貼著頭頂放（不用每頂調）。耳罩、髮夾本來就掛在旁邊，不動；倒立的帽子放在地上，也不動
function sit(o, x) {
  const seat = o.children[0], cap = o.userData.cap, up = x.h.up === undefined ? 18 : x.h.up, p = cap.hat.children[1].geometry.attributes.position, a = cap.hat.rotation.y; let low = 99;
  seat.rotation.x = TIP; seat.position.z = 1; if (!up || x.spot.x !== 100) return;
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 24) low = Math.min(low, p.getY(i) * Math.cos(TIP) - (p.getZ(i) * Math.cos(a) - p.getX(i) * Math.sin(a)) * Math.sin(TIP));
  seat.position.y += (SIT - low - up) * seat.scale.y;
}

// 縮到哪：圖的腳底對腳底。帽子高的那張圖會縮小壹點，要乘回來
function goalOf(el, K, W, H, small) { const r = el.getBoundingClientRect(), u = r.height / 200; return { x: r.left + r.width / 2 - W / 2, y: H * 0.52 - r.bottom + 14 * u * (1 - small), s: r.height / K * small }; }

export async function hatPlay(host, pick, to, { live = () => true, land = () => {}, home = () => null } = {}) {
  const [a, b] = await Promise.all([dressed(pick, pick.帽子), dressed(pick, to)]), drop = () => [a, b].forEach(x => x.h && dropHat(x.h));
  if (!live() || !host.isConnected || document.querySelector(".gl-over") || !a.img || !b.img) { drop(); return; }
  const W = host.clientWidth, H = host.clientHeight, K = Math.min(270, W * 0.56, H * 0.44), S = overlayScene(host, W / 2, H * 0.52, { ambient: 1.1, sun: 1.5 }); if (!S) { drop(); return; }
  host.classList.add("hat");
  const { scene, st } = S, turn = !(a.body && b.body), el = home(), fig = el && el.querySelector(".f-breathe"), plan = hatPlan({ off: a.name, on: b.name, turn, home: el }), small = b.name && topOf(itemOf(pick, "沒有").pick) > 1 ? topOf(itemOf(pick, to).pick) / topOf(itemOf(pick, "沒有").pick) : 1; let goal = null, told = false;
  const all = new Group(), card = new Group(), texs = [a, b].map(x => texOf(paperCanvas(x.img, { size: 512, edge: 2.4 }))), pic = standee(texs[0], K, { glow: 0.42 }); card.add(pic); card.position.y = K / 2; all.add(card); all.position.y = -K / 2; scene.add(all);
  const wear = x => { if (!x.name) return null; const o = makeCap({ tex: x.h.tex, geo: x.h.body && x.h, up: x.h.up, turn: x.h.turn, alive: alive(x.name), spot: x.spot, k: K, pic }); o.position.set(0, 0, 0); sit(o, x); card.add(o); return { o, seat: o.children[0].position, c: o.userData.cap, turn: o.userData.cap.hat.rotation.y }; };
  pic.position.set(0, 0, 0); const old = wear(a), now = wear(b), dots = sparks(DOTS); scene.add(dots.mesh); if (now) now.o.visible = false;
  const lift = (q, y) => { q.c.hat.position.y = y; q.c.hat.rotation.x = y / 420; }; // 越高越往前斜
  const pose = t => {
    const come = easeOut(c01(t / 0.16)); let sx = 1, sy = 1; const go = c01((t - plan.leave) / (el ? FLY : OUT)); host.style.opacity = String(el ? come * (1 - c01((go - THERE) / (1 - THERE))) : come * (1 - go)); host.style.setProperty("--dim", String(1 - go));
    if (!told && t >= plan.land) { told = true; land(); } if (fig && go >= THERE) fig.style.visibility = "";
    if (old) { const k = c01((t - plan.off) / OFF), h = old.c.hat; old.o.visible = k < 1; lift(old, 92 * easeOut(k)); h.position.x = 74 * k; h.rotation.y = old.turn + Math.PI * easeOut(k); h.rotation.z = -0.3 * k; h.scale.setScalar(Math.max(0.001, 1 - easeIn(c01((k - 0.45) / 0.55)))); sy += 0.05 * hop(c01(k * 2)); }
    if (plan.turn !== null) { const k = easeOut(c01((t - plan.turn) / TURN)); card.rotation.y = k * Math.PI * 2; const m = k < 0.25 ? texs[0] : texs[1]; if (pic.material.map !== m) { pic.material.map = pic.material.emissiveMap = m; } pic.scale.x = k > 0.25 && k < 0.75 ? -K : K; } // 背對的時候左右反過來，字和臉才不會跳壹下
    if (now) {
      const k = c01((t - plan.on) / DROP), q = c01((t - plan.on - DROP) / LAND), h = now.c.hat; now.o.visible = t >= plan.on;
      const shake = Math.sin(q * Math.PI * 3) * (1 - q), press = q > 0 ? Math.cos(q * Math.PI * 2.5) * (1 - q) ** 2 : 0; sy -= 0.13 * press; sx += 0.09 * press;
      lift(now, k < 1 ? 78 * (1 - easeIn(k)) : 9 * Math.max(0, shake)); h.rotation.y = now.turn - 1.5 * (1 - easeOut(k)); h.rotation.z = 0.1 * shake; h.scale.setScalar(0.5 + 0.5 * easeOut(c01(k * 2)));
      for (let i = 0; i < DOTS; i++) { const u = c01((t - plan.on - DROP) / 0.5), w = Math.PI * (0.06 + 0.88 * i / (DOTS - 1)), r = K * (0.18 + (i % 2 ? 0.38 : 0.28) * easeOut(u)); dots.put(i, now.seat.x + Math.cos(w) * r, now.seat.y - K * 0.05 + Math.sin(w) * r * 0.8, 40, u > 0 && u < 1 ? K * 0.07 * Math.sin(u * Math.PI) : 0, i % 2 ? "#fff1b8" : "#ffc247"); } dots.done();
    } else { const q = c01((t - (old ? plan.off + 0.1 : 0)) / 0.5); if (old) { const p = Math.sin(q * Math.PI * 3) * (1 - q); sy += 0.05 * p; sx -= 0.03 * p; } }
    all.scale.set(sx * (0.82 + 0.18 * come), sy * (0.82 + 0.18 * come), 1); sway(t, 1);
    if (el && go > 0) { goal = goal || goalOf(el, K, W, H, small); const g = c01(go / THERE), m = g * g * (3 - 2 * g), s = 1 + (goal.s - 1) * m; all.position.set(goal.x * m, -K / 2 + (goal.y + K / 2) * m, 0); all.scale.set(sx * s, sy * s, s); }
  };
  const skip = () => { st.rush = true; host.style.visibility = "hidden"; }, EV = ["pointerdown", "keydown"]; EV.forEach(e => document.addEventListener(e, skip, true));
  try { if (fig) fig.style.visibility = "hidden"; /* 說明牌上的那隻先不露出來，縮回去才接得上 */ pose(0); S.show(host); const view = st.view; await st.run(plan.sec, (_, k) => { if (!live()) skip(); if (!S.gone() && st.view === view) pose(k * plan.sec); }, linear); }
  finally { if (fig) fig.style.visibility = ""; EV.forEach(e => document.removeEventListener(e, skip, true)); st.rush = false; sway(0, 0); S.end(); freeAll(all); texs.forEach(x => x.dispose()); drop(); }
}
