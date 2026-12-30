// ================================================================
//  地下大機關的動作（樣子在 board_machine.js，規則在 docs/規劃/玩法/地下大機關.md）。這裡只演，不碰規則
//    playLever(o)   .pull()  往右扳，到底彈壹下，把手變暗；.back() 彈回來；.rest(拉過沒) 直接擺好
//    playHang(o)    .drop({ hit })  先震壹下，繩子抽上去，框掉下來，落地彈壹下、揚灰、鏡頭震壹下
//                   .warn(要不要)  拉了、還沒掉：影子變紅，跟牠要打的紅線不壹樣（虛線的框、沒有斜線）
//                   .thin(要不要)  後面站著牠或佩佩：框和繩子變淡，看得到是誰
//                   .rest(掉了沒)  直接擺好；.free() 收掉
//    playShelf(o)   .fall([左右, 前後], { books, hit })  木楔彈掉，先慢後快倒下去，書撒到後面幾格；fallRow(st, list, dir) 壹座接壹座；.thin(要不要) 後面站著誰就變淡
//    playCart(o)    .roll([左右, 前後], 幾格, { bump, hit })  直直滑過去，輪子照走的距離轉；撞到東西就停住往前頓壹下。往前後推的先把車身轉過去
//                   .face(前後嗎)  直接擺成那個方向
//    playDeck(o)    .turn({ riders, last, hit })  先往回頓壹下，再順時針轉四分之壹圈；上面的跟著轉，臉不轉。貼著地板轉，不浮起來：鋪在地上的布要壹直蓋在上面
//    o：{ st 畫布, view 地圖, snd(名字), g 機關（board_machine.js 的 make…() 做的，放在 view.world 裡） }
//  每個動作都回傳 Promise，演完才算完。hit 是框碰到地板的那壹刻：疼、扣不安都等到那時候才演。
//  …At 是純算的，測試直接跑。
// ================================================================
import { BackSide, Mesh, MeshBasicMaterial, Vector3 } from "three";
import { canvasOf, linear, plane, texOf } from "./gl_kit.js";

export const PULL_SEC = 0.25, DROP = { shake: 0.2, fall: 0.35, back: 0.15 }; // 秒
const DROP_SEC = DROP.shake + DROP.fall + DROP.back, clamp = v => Math.max(0, Math.min(1, v)), DEG = Math.PI / 180;

// 拉桿在第幾成的時候扳到哪：0 左邊、1 右邊，中間會超過壹點再回來
export function pullAt(t) { t = clamp(t); if (t < 0.62) return 1.1 * (t / 0.62) ** 2; const u = (t - 0.62) / 0.38; return 1 + 0.1 * Math.cos(u * Math.PI * 1.5) * (1 - u); }
// 畫框在第幾秒的時候：up 離地多高（1 吊著、0 在地上）、tilt 歪幾度、rope 繩子抽走幾成、down 碰到地板了沒
export function hangAt(sec) {
  const a = DROP.shake, b = a + DROP.fall, s = Math.max(0, Math.min(DROP_SEC, sec));
  if (s < a) { const u = s / a; return { up: 1 - 0.02 * Math.sin(u * Math.PI * 4) * u, tilt: 1.6 * Math.sin(u * Math.PI * 6) * (0.4 + 0.6 * u), rope: 0, down: false }; }
  if (s < b) { const u = (s - a) / DROP.fall; return { up: 1 - u * u, tilt: 1.5 * Math.sin(u * Math.PI), rope: clamp(u * 1.4), down: false }; }
  const u = (s - b) / DROP.back; return { up: 0.06 * Math.sin(u * Math.PI), tilt: 0.7 * Math.sin(u * Math.PI * 2) * (1 - u), rope: 1, down: true };
}

export function playLever({ st, g, snd = () => {} }) {
  const m = g.userData.m;
  return {
    rest(used) { m.set(used ? 1 : 0); st.kick(); },
    async pull() { snd("box-lock"); await st.run(PULL_SEC, (e, t) => m.set(pullAt(t)), linear); m.set(1); },
    async back() { await st.run(0.3, e => m.set(1 - e)); m.set(0); }, // 還可以再拉：自己彈回去
  };
}

const HIGH = 6; // 晃的時候，當作綁在這麼高的地方
// 變淡、變回來：後面站著牠或佩佩，看得到是誰（掛畫間的框、排架間的書架）
function paler(st, parts, light = 0.58, line = false) { // line：描的線留著
  const mats = new Map(); parts.forEach(o => o.traverse(q => { if (q.isMesh && !mats.has(q.material)) mats.set(q.material, [q.material.transparent, q.material.depthWrite]); })); let pale = false;
  return on => { on = !!on; if (on === pale) return; pale = on; mats.forEach(([see, deep], q) => { q.visible = line || !(on && q.side === BackSide); /* 描的線先藏起來：好幾層疊著就不透了 */ q.transparent = on || see; q.opacity = on ? light : 1; q.depthWrite = !on && deep; q.needsUpdate = true; }); st.kick(); };
}
export function playHang({ st, view, g, snd = () => {} }) {
  const m = g.userData.m, { frame, ropes, shade, high } = m; let down = false, red = "";
  const edge = (fill, line) => texOf(canvasOf(256, 256, c => { c.fillStyle = fill; c.fillRect(6, 6, 244, 244); c.lineCap = "round"; [["#1a0505", 16], [line, 9]].forEach(([k, w]) => { c.strokeStyle = k; c.lineWidth = w; c.setLineDash(w > 10 ? [] : [22, 17]); c.strokeRect(12, 12, 232, 232); }); })), pics = { red: edge("#ffd25755", "#ffd257"), gold: edge("#ffd2571f", "#ffd257") }; // red：要掉了，金色填得深（不用紅的：像牠要打那裡，延伸劇情世界 12-25）。gold：拉得到，會掉在這裡（dim：用得了，還沒有人站過去）
  const hot = new Mesh(plane, new MeshBasicMaterial({ map: pics.red, transparent: true, depthWrite: false })); hot.rotation.x = -Math.PI / 2; hot.scale.set(2, 2, 1); hot.position.y = 0.03; hot.renderOrder = 2; hot.visible = false; g.add(hot);
  const pose = s => { const p = hangAt(s); frame.position.set(0, high * p.up + 0.075, 0); frame.rotation.set(p.tilt * 0.6 * DEG, 0, p.tilt * DEG); const go = p.rope * p.rope * 5; ropes.position.set(go * m.lean, high + 0.075 + go, 0); /* 照著繩子斜的方向抽走 */ ropes.rotation.z = 0; ropes.visible = p.rope < 1; shade.visible = !p.down; hot.visible = !!red && !p.down; return p; };
  // 吊著的時候很慢地晃，左右不到壹度。影子不動：那是要砸到的地方
  const idle = (t, k) => { if (down || !m.live) return; const a = k * 0.8 * DEG * Math.sin(t * 0.9), b = k * 0.5 * DEG * Math.sin(t * 0.7 + 1); frame.rotation.set(b, 0, a); frame.position.set(a * HIGH, high + 0.075, -b * HIGH); ropes.position.copy(frame.position); ropes.rotation.set(b, 0, a); if (red && red !== "dim") hot.material.opacity = 0.75 + 0.25 * k * Math.sin(t * 5); };
  const rest = on => { down = !!on; red = down ? "" : red; m.live = !down; pose(down ? DROP_SEC : 0); st.kick(); };
  const pale = paler(st, [frame, ropes], 0.72, true), thin = on => { on = !!on && !down; pale(on); [frame, ropes].forEach(o => o.traverse(q => { if (q.isMesh) q.renderOrder = on ? -1 : 0; })); }; // 變淡的時候先畫框、再畫立牌：牠整隻在框和繩子前面（牠是暗色的小畫，隔著壹層就看不到）
  view.alive.add(idle); rest(false);
  return {
    rest, thin, warn(how) { red = down ? "" : how === true ? "red" : how || ""; hot.visible = !!red; const pic = pics[red === "dim" ? "gold" : red]; if (red && hot.material.map !== pic) { hot.material.map = pic; hot.material.needsUpdate = true; } hot.material.opacity = red === "dim" ? 0.5 : 1; st.kick(); },
    async drop({ hit = () => {} } = {}) {
      if (down) return; thin(false); m.live = false; let fell = false, gone = false; const jobs = [], x0 = frame.position.x, z0 = frame.position.z; snd("box-lock");
      await st.run(DROP_SEC, (e, t) => {
        const s = t * DROP_SEC, p = pose(s), k = Math.max(0, 1 - s / DROP.shake); if (k) { frame.position.x = x0 * k; frame.position.z = z0 * k; ropes.position.x += x0 * k; ropes.position.z = z0 * k; } /* 從晃到壹半的地方接下去，不會跳壹下 */ if (p.rope && !gone) { gone = true; snd("swing"); }
        if (p.down && !fell) { fell = true; snd("fall"); hit(); jobs.push(view.shake(0.13, 0.32)); for (const [x, y] of [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]]) jobs.push(view.burst(g.localToWorld(new Vector3(x * 0.95, 0, y * 0.95)), { n: 9, color: "#e0cfae", up: 1.2, speed: 1.3, size: 0.24, sec: 0.6 })); }
      }, linear);
      rest(true); await Promise.all(jobs);
    },
    free() { view.alive.delete(idle); Object.values(pics).forEach(p => p.dispose()); hot.material.dispose(); g.remove(hot); },
  };
}

// ---------- 書架 ----------
export const SHELF = { sec: 0.45, late: 0.12, spill: 0.28 }; // 壹座倒下來、下壹座晚多久開始、書撒到下壹格
export const leanAt = t => clamp(t) ** 2.4; // 先慢後快
export function playShelf({ st, view, g, snd = () => {} }) {
  const m = g.userData.m, room = g.parent, chips = m.wedge.children.map(o => ({ o, p: o.position.clone() })); let down = false; const pale = paler(st, [g], 0.72) /* 太淡就看不出是書架：書的顏色和外框要留著 */, thin = on => pale(on && !down);
  const home = () => chips.forEach(({ o, p }) => { o.position.copy(p); o.rotation.set(0, 0, 0); });
  // 兩塊紅木楔往前面兩邊彈出去，掉到地上就不見
  const kick = () => st.run(0.42, (e, t) => { m.wedge.visible = t < 1; chips.forEach(({ o, p }, i) => { const q = i ? 1 : -1; o.position.set(p.x + q * 0.55 * t, Math.max(0.05, p.y + 1.5 * t - 2.1 * t * t), p.z + 0.5 * t); o.rotation.set(t * 7, 0, -q * t * 9); }); }, linear).then(home);
  return {
    thin, rest(on, dir) { down = !!on; if (down) pale(false); m.set(down ? 1 : 0, dir); st.kick(); },
    // dir：[左右, 前後]。books：倒出來的書（makeBooks），照遠近排好、已經放在它要去的那格
    async fall(dir, { books = [], hit = () => {} } = {}) {
      if (down) return; down = true; pale(false); snd("box-lock"); const out = kick(), [x, z] = dir; books.forEach(b => { b.visible = false; });
      await st.run(SHELF.sec, (e, t) => { const fly = m.wedge.visible; m.set(leanAt(t), dir); m.wedge.visible = fly; }, linear);
      m.set(1, dir); snd("fall"); hit(); const near = g.position.clone().add(new Vector3(x, 0, z)), jobs = [out, view.shake(0.1, 0.28)];
      for (const q of [-1, 0, 1]) jobs.push(view.burst(room.localToWorld(new Vector3(near.x + x * 0.4 + z * q * 0.4, 0.1, near.z + z * 0.4 + x * q * 0.4)), { n: 9, color: q ? "#cdb893" : "#a5713f", up: 1.5, speed: 1.3, size: 0.2, sec: 0.6 }));
      books.forEach((b, i) => { const to = b.position.clone(), from = i ? books[i - 1].position.clone() : near; b.visible = true; b.scale.setScalar(0.01); jobs.push(st.run(SHELF.spill + i * 0.12, (e, t) => { const k = clamp((t * (SHELF.spill + i * 0.12) - i * 0.12) / SHELF.spill), s = 0.55 + 0.45 * k; b.visible = k > 0; b.position.lerpVectors(from, to, k); b.position.y = to.y + 0.3 * Math.sin(Math.PI * k); b.scale.set(s, Math.max(0.05, k), s); }, linear).then(() => { b.position.copy(to); b.scale.setScalar(1); b.visible = true; })); });
      await Promise.all(jobs);
    },
  };
}
// 骨牌：list 是照順序倒的 [{ play, books, hit }]，前壹座倒平以後，下壹座再晚壹點點開始
export async function fallRow(st, list, dir) { const all = []; for (const { play, ...o } of list) { let land; const hit = new Promise(r => { land = r; }); all.push(play.fall(dir, { ...o, hit() { if (o.hit) o.hit(); land(); } }).then(land)); await hit; if (all.length < list.length) await st.run(SHELF.late, () => {}, linear); } await Promise.all(all); }

// ---------- 推車 ----------
export const CART = { cell: 0.12, slow: 0.15, nod: 0.22, turn: 0.14 };
// 要滑 n 格的車，第幾秒滑到幾格。撞到東西的（bump）不減速，直接停
export const cartSec = (n, bump) => (bump ? n * CART.cell : Math.max(0, n - CART.slow / CART.cell / 2) * CART.cell + CART.slow);
export function cartAt(sec, n, bump) { const all = cartSec(n, bump), s = Math.max(0, Math.min(all, sec)), v = 1 / CART.cell; if (bump) return s * v; const a = all - CART.slow; if (s <= a) return s * v; const u = s - a; return a * v + v * u - v * u * u / 2 / CART.slow; }
export function playCart({ st, view, g, snd = () => {} }) {
  const m = g.userData.m, room = g.parent, R = 0.125; let base = 0, was = null, busy = false, yaw = 0; const LONG = -Math.PI / 2; // 往前後滑的時候，車身轉四分之壹圈：長邊和輪子對著走的方向
  const idle = (t, k) => { if (busy) { was = null; return; } if (was !== null) base += Math.max(0, Math.min(0.2, t - was)) * 0.7 * k; was = t; m.spin(base); }; // 停著的時候輪子慢慢轉
  view.alive.add(idle);
  return {
    face(deep) { yaw = deep ? LONG : 0; g.rotation.set(0, yaw, 0); },
    // dir：[左右, 前後]，n：滑幾格，bump：最後撞到東西。hit 是撞到（或停下來）的那壹刻
    async roll([x, z], n, { bump = false, hit = () => {} } = {}) {
      busy = true; const a = g.position.clone(), b0 = base, way = x || z, sec = cartSec(n, bump), y0 = yaw; yaw = z ? LONG : 0; if (y0 !== yaw) await st.run(CART.turn, e => { g.rotation.y = y0 + (yaw - y0) * e; }); g.rotation.y = yaw; snd("swing");
      await st.run(sec, (e, t) => { const d = cartAt(t * sec, n, bump); g.position.set(a.x + x * d, a.y, a.z + z * d); base = b0 - way * d / R; m.spin(base); }, linear);
      g.position.set(a.x + x * n, a.y, a.z + z * n); hit(); if (bump) snd("fall"); const jobs = [];
      if (bump) { const p = room.localToWorld(new Vector3(g.position.x + x * 0.5, 0.2, g.position.z + z * 0.5)); jobs.push(view.shake(0.07, 0.22), view.burst(p, { n: 9, up: 1.2, speed: 1.1, sec: 0.45 })); }
      const n0 = bump ? 0.2 : 0.06; await st.run(CART.nod, (e, t) => { const k = n0 * Math.sin(Math.PI * t) * (1 - t * 0.4); g.rotation.set(z * k, yaw, -x * k); }, linear); // 車身往前頓壹下
      g.rotation.set(0, yaw, 0); await Promise.all(jobs); busy = false;
    },
    free() { view.alive.delete(idle); },
  };
}

// ---------- 方木台 ----------
export const DECK_SEC = 0.6;
// 第幾成的時候，轉了幾成（0～1；開頭往回壹點點）
export function deckAt(t) { t = clamp(t); const back = 0.04; if (t < 0.18) return -back * Math.sin(t / 0.18 * Math.PI / 2); const u = (t - 0.18) / 0.82; return -back + (1 + back) * u * u * (3 - 2 * u); }
export function playDeck({ st, view, g, snd = () => {} }) {
  const m = g.userData.m; let times = 0; // 轉過幾次：木紋的方向也留著，不會跳回去
  return {
    rest(n = 0) { times = n; m.set(n); m.dim(n >= 2); st.kick(); },
    // riders：站在上面的（佩佩、牠、燈、地上的東西），畫面上的位置跟著轉，臉不轉。last：這是最後壹次，箭頭變暗
    async turn({ riders = [], last = false, hit = () => {} } = {}) {
      const c = g.getWorldPosition(new Vector3()), four = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]].map(([x, z]) => g.localToWorld(new Vector3(x, 0, z)));
      const from = riders.map(o => { const p = o.position, q = four.reduce((a, b) => (Math.hypot(b.x - p.x, b.z - p.z) < Math.hypot(a.x - p.x, a.z - p.z) ? b : a)); return { x: q.x - c.x, z: q.z - c.z, y: p.y, dx: p.x - q.x, dz: p.z - q.z }; }); // 燈站在格子旁邊壹點：格子轉，差的那壹點不轉，停下來才不會跳
      snd("box-lock");
      await st.run(DECK_SEC, (e, t) => { const turn = deckAt(t), a = -turn * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a); m.set(times + turn); riders.forEach((o, i) => { const { x, z, y, dx, dz } = from[i]; o.position.set(c.x + x * cs + z * sn + dx, y, c.z - x * sn + z * cs + dz); }); if (riders.length && view.light) view.light(); }, linear); riders.forEach((o, i) => { o.position.y = from[i].y; });
      times++; m.set(times); if (last) m.dim(true); snd("fall"); hit();
      await Promise.all([view.shake(0.05, 0.18)].concat([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => view.burst(g.localToWorld(new Vector3(x, 0, z)), { n: 5, up: 0.8, speed: 0.8, size: 0.11, sec: 0.4 }))));
    },
  };
}
