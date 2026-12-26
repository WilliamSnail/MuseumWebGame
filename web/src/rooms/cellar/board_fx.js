// ================================================================
//  地下重造（決定 0207）的特效：把規則的事件 ev 照順序演出來。圖用現成的 cellar_fight/fx-*（壹條多格），碎片和水花是 three.js 的點。
//  規矩（規劃第五節）：壹個特效最多 1.2 秒、同時最多三個、演完就停；不寫無限循環。
//    play(ev, s)   照順序演完才回來（數字、橫幅交給 on.pop、on.banner、on.san）
//    dice(roll)    真的滾兩顆十面骰（十位、個位），停下來那面就是規則擲出來的數字
// ================================================================
import { AmbientLight, BufferAttribute, BufferGeometry, DirectionalLight, DoubleSide, EdgesGeometry, LineBasicMaterial, LineSegments, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, OrthographicCamera, Points, PointsMaterial, Quaternion, Scene, Vector3 } from "three";
import { bdTile } from "../../../../shared/cellar/board.js";
import { SLOW_ROUNDS } from "../../../../shared/cellar/crew.js";
import { CAP_ACT } from "./board_caps.js";
import { HAT_ACT } from "./board_hats.js";
import { makeHits } from "./board_hits.js";
import { ITEM_ART } from "./board_icons.js";
import { canvasOf, dotTex, easeOut, freeAll, linear, loadImg, paperCanvas, seeded, standee, texOf } from "./gl_kit.js";

// 現成的特效圖：幾格、多大、演幾秒、離地多高
const SHEETS = {
  push: { n: 7, size: 1.5, sec: 0.5, up: 0.55 }, calm: { n: 6, size: 1.3, sec: 0.8, up: 0.45 }, see: { n: 6, size: 1.35, sec: 0.7, up: 0.6 }, brave: { n: 12, size: 1.1, sec: 0.9, up: 0.75 },
  guard: { n: 6, size: 1.3, sec: 0.7, up: 0.55 }, san: { n: 6, size: 1.7, sec: 0.6, up: 0.7 }, stamp: { n: 6, size: 1.2, sec: 0.9, up: 0.75 }, grow: { n: 6, size: 1.4, sec: 0.7, up: 0.5 },
};
const HOLD = ms => new Promise(r => setTimeout(r, ms));

export function makeFx({ st, view, on, plane, easeIn, hop }) {
  const sheets = new Map(), rnd = seeded(77); let live = 0;
  async function sheet(id, pos, k = 1) {
    const d = SHEETS[id]; if (!d || live >= 3) return; const img = await loadImg(`/cellar_fight/fx-${id}.webp`); if (!img) return;
    if (!sheets.has(id)) sheets.set(id, texOf(canvasOf(img.width, img.height, g => g.drawImage(img, 0, 0))));
    const t = sheets.get(id).clone(); t.repeat.set(1 / d.n, 1); t.needsUpdate = true; const asp = img.width / d.n / img.height, m = new Mesh(plane, new MeshBasicMaterial({ map: t, transparent: true, depthTest: false, side: DoubleSide }));
    m.scale.set(d.size * k * Math.min(1, asp), d.size * k * Math.min(1, asp) / asp, 1); m.rotation.x = -0.72; m.position.copy(pos); m.position.y += d.up; m.renderOrder = 9; view.props.add(m); live++;
    await st.run(d.sec, (e, p) => { t.offset.x = Math.min(d.n - 1, Math.floor(p * d.n)) / d.n; m.material.opacity = p > 0.8 ? (1 - p) * 5 : 1; }, linear); live--; freeAll(m);
  }
  // 壹把碎片：灰塵、水花、紙屑
  function burst(pos, { n = 16, color = "#d9c49a", speed = 2, up = 2.4, size = 0.13, sec = 0.6 } = {}) {
    const p = new Float32Array(n * 3), v = []; for (let i = 0; i < n; i++) { const a = rnd() * 6.28, r = (0.35 + rnd() * 0.65) * speed; v.push([Math.cos(a) * r, up * (0.5 + rnd() * 0.6), Math.sin(a) * r * 0.8]); p.set([pos.x, pos.y + 0.12, pos.z], i * 3); }
    const g = new BufferGeometry(); g.setAttribute("position", new BufferAttribute(p, 3)); const m = new Points(g, new PointsMaterial({ map: dotTex(), color, size: size * (st.h / 8), sizeAttenuation: false, transparent: true, depthWrite: false })); m.frustumCulled = false; m.renderOrder = 8; view.props.add(m);
    return st.run(sec, (e, t) => { for (let i = 0; i < n; i++) { const T = t * sec; p[i * 3] = pos.x + v[i][0] * T; p[i * 3 + 1] = Math.max(pos.y + 0.03, pos.y + 0.12 + v[i][1] * T - 6 * T * T); p[i * 3 + 2] = pos.z + v[i][2] * T; } g.attributes.position.needsUpdate = true; m.material.opacity = 1 - t * t; }, linear).then(() => freeAll(m));
  }
  const ring = (p, big = 0.5) => { if (view.water) { view.water.drop(p.x, p.z, big); st.run(1.1, (x, t) => view.water.age(t), linear); } }; // 水面的漣漪
  const hits = makeHits({ st, view, plane, burst });
  const piece = id => view.pieces.get(id), body = id => piece(id) && piece(id).userData.body, posOf = id => (piece(id) ? piece(id).position.clone() : new Vector3());
  // 帽子的特效：跟別的算在壹起，同時最多三個
  const who0 = id => { const u = view.s.units.find(v => v.id === id); return (u && u.hat) || {}; };
  const lookOf = id => { const u = view.s.units.find(v => v.id === id); return (u && u.look && u.look.帽子) || ""; };
  const act = async (k, e) => { const from = piece(e.id), to = piece(e.to); if (live >= 3 || !from || (e.to && !to)) return; live++; try { await (CAP_ACT[k] || HAT_ACT[k])({ st, props: view.props, from, to, view, hat: lookOf(e.id) }); } finally { live--; } };
  const capOf = g => (g && g.userData.cap ? g.userData.cap.userData.cap : null); // 立體的帽子（board_caps.js）
  const slide = async (id, to, sec, arc = 0.22) => { const g = piece(id); if (!g) return; const a = g.position.clone(), lead = g.userData.id.startsWith("you"), cap = capOf(g), way = Math.sign(to.x - a.x), S = view.s, u = S.units.find(v => v.id === id), slow = !!(cap && u && u.hat && u.hat.slow && S.round <= SLOW_ROUNDS); await st.run(sec, (e, t) => { g.position.lerpVectors(a, to, e); g.position.y = a.y + (to.y - a.y) * (to.y > a.y ? Math.min(1, t * 1.7) : t * t) + hop(t) * arc; if (cap) cap.walk(t, way, slow); if (slow) g.userData.body.rotation.z = 0.12 * Math.sin(t * Math.PI * 4); if (lead) view.light(); }, easeOut); g.position.copy(to); };
  const lunge = (id, dx, dz, n = 0.34, sec = 0.2) => { const b = body(id); return b ? st.run(sec, (e, t) => { b.position.x = dx * n * hop(t); b.position.z = dz * n * hop(t); b.rotation.z = -dx * 0.18 * hop(t); }, linear) : null; };
  const flinch = (id, color = "#ff9d8c") => { const g = piece(id); if (!g) return null; const m = g.userData.pic.material, b = g.userData.body; m.emissive.set(color); return st.run(0.26, (e, t) => { b.position.x = Math.sin(t * 30) * 0.07 * (1 - t); m.emissiveIntensity = 0.36 + 0.7 * (1 - t); }, linear).then(() => { m.emissive.set("#ffffff"); }); };
  // 被打到：閃白、往反方向退壹小步、壓扁壹下，再彈回來
  const knock = (id, from) => { const g = piece(id); if (!g) return null; const m = g.userData.pic.material, b = g.userData.body, cap = capOf(g), dx = g.position.x - from.x, dz = g.position.z - from.z, l = Math.hypot(dx, dz) || 1, x0 = b.position.x; m.emissive.set("#ffffff"); return st.run(0.42, (e, t) => { const k = t < 0.3 ? t / 0.3 : 1 - (t - 0.3) / 0.7; b.position.x = x0 + dx / l * 0.3 * k; b.position.z = dz / l * 0.3 * k; b.scale.set(1 + 0.16 * k, 1 - 0.24 * k, 1); if (cap) cap.jolt(t); m.emissiveIntensity = t < 0.35 ? 1.5 : 0.36 + (1 - t) * 0.5; }, linear).then(() => { b.position.x = x0; b.position.z = 0; b.scale.set(1, 1, 1); m.emissiveIntensity = 0.36; }); };
  const dir = (a, b) => { const p = posOf(a), q = posOf(b), x = q.x - p.x, z = q.z - p.z, l = Math.hypot(x, z) || 1; return [x / l, z / l]; };
  // 戴立體帽子的，字放在帽子上面，不然看不到帽子在演
  const pop = (id, text, cls) => { const g = piece(id); if (g && on.pop) on.pop(text, view.at(0, 0, g.userData.k * (g.userData.cap ? 1.5 : 0.95), g.position), cls); };

  // 撿、遞、還：那樣東西真的從這裡飛到那裡（平面版沒有 hands，就只跳字）
  const thingName = (s, id) => (s.things.find(t => t.id === id) || {}).name || "東西";
  async function fly(id, a, b, sec = 0.36) { const H = view.hands, m = H && a && b ? H.pic(id) : null; if (!m) return; view.props.add(m); m.position.copy(a); await st.run(sec, (k, x) => { m.position.lerpVectors(a, b, x); m.position.y += hop(x) * 0.6; m.scale.setScalar(0.54 + 0.2 * hop(x)); }, linear); freeAll(m); }
  // 接住：跳壹下、落地壓扁壹點，冒壹把金光（翊文 12-24：「遞給，交給他等等的也可以做相應的動畫吧」）
  const catchIt = id => { const b = body(id); if (!b) return null; const y0 = b.position.y; burst(posOf(id), { n: 12, color: "#ffd36a", up: 2.6, speed: 0.9, size: 0.1, sec: 0.55 }); return st.run(0.36, (e, t) => { const k = t < 0.7 ? hop(t / 0.7) : 0, q = t < 0.7 ? 0 : hop((t - 0.7) / 0.3); b.position.y = y0 + 0.24 * k; b.scale.set(1 + 0.1 * q, 1 - 0.14 * q, 1); }, linear).then(() => { b.position.y = y0; b.scale.setScalar(1); }); };
  // 看懂：周圍暗下來，放大鏡從看的那隻飛過去、繞牠壹圈，停住的時候牠亮起來（翊文 12-24：「看懂了的特效也不明顯」）
  let glass = null;
  const lens = () => { glass = glass || texOf(canvasOf(160, 160, c => { c.translate(66, 66); c.rotate(0.78); c.lineCap = "round"; c.strokeStyle = "#5a3413"; c.lineWidth = 19; c.beginPath(); c.moveTo(52, 0); c.lineTo(92, 0); c.stroke(); c.strokeStyle = "#a8692c"; c.lineWidth = 11; c.stroke(); const f = c.createRadialGradient(-14, -14, 4, 0, 0, 46); f.addColorStop(0, "#fffbe0cc"); f.addColorStop(0.55, "#ffe9a855"); f.addColorStop(1, "#ffd36a33"); c.fillStyle = f; c.beginPath(); c.arc(0, 0, 45, 0, 6.3); c.fill(); c.strokeStyle = "#6b4413"; c.lineWidth = 15; c.stroke(); c.strokeStyle = "#ffd36a"; c.lineWidth = 9; c.stroke(); })); const m = new Mesh(plane, new MeshBasicMaterial({ map: glass, transparent: true, depthTest: false, side: DoubleSide })); m.rotation.x = -0.72; m.renderOrder = 10; return m; };
  async function studied(e) {
    const g = piece(e.id), up = g.userData.k * 0.5, to = posOf(e.id), from = e.by && piece(e.by) ? posOf(e.by) : to.clone().add(new Vector3(0.6, 0, 0.6)), m = lens(), big = 1.15 + g.userData.k * 0.45, mat = g.userData.pic.material, R = 0.32 * g.userData.k; to.y += up; from.y += 0.5;
    on.focus && on.focus(view.at(0, 0, up, g.position)); on.snd && on.snd("see"); view.props.add(m);
    await st.run(0.34, (k, t) => { m.position.lerpVectors(from, to, k); m.position.x += R * k; m.position.y += hop(t) * 0.5; m.scale.setScalar(big * (0.45 + 0.55 * k)); }, easeOut);
    await st.run(0.72, (k, t) => { const a = t * 6.283; m.position.set(to.x + Math.cos(a) * R, to.y + Math.sin(a) * R * 0.7, to.z); }, linear);
    mat.emissive.set("#ffd36a"); on.snd && on.snd("got"); const rest = [burst(posOf(e.id), { n: 26, color: "#ffd36a", up: 3, speed: 1.7, size: 0.12, sec: 0.7 }), sheet("see", posOf(e.id), 1.5)]; pop(e.id, "看懂了", "gold");
    const x0 = m.position.x; await st.run(0.42, (k, t) => { mat.emissiveIntensity = 0.36 + 1.3 * (1 - t); m.position.x = x0 + (to.x - x0) * k; m.scale.setScalar(big * (1 + 0.5 * k)); m.material.opacity = 1 - t * t; }, easeOut);
    mat.emissive.set("#ffffff"); mat.emissiveIntensity = 0.36; freeAll(m); on.focus && on.focus(null); await Promise.all(rest);
  }
  const stoop = id => { const b = body(id); return b ? st.run(0.18, (e, t) => { b.scale.set(1 + 0.1 * hop(t), 1 - 0.2 * hop(t), 1); }, linear) : null; }; // 彎腰撿
  const propOf = async (item, size) => { const a = ITEM_ART[item], img = await loadImg("/" + a[0]), m = standee(texOf(paperCanvas(img, { i: a[1], n: a[2] })), size, { glow: 0.5 }); m.rotation.x = -0.42; m.castShadow = false; return m; };
  async function toss(item, p, q, spin = 0) { const m = await propOf(item, 0.62); view.props.add(m); await st.run(0.42, (k, x) => { m.position.set(p.x + (q.x - p.x) * x, p.y + 0.6 + (q.y - p.y - 0.3) * x + hop(x) * 1.1, p.z + (q.z - p.z) * x); m.rotation.z = spin * x; }, linear); freeAll(m); }
  // 多走幾步的：在你頭上左右晃三下，還能走的每壹隻跳壹下、寫多幾步
  async function ringBell(e) {
    const m = await propOf("bell", 0.8), p = posOf(e.id); view.props.add(m); m.position.set(p.x, p.y + 1.15, p.z + 0.2); on.snd && on.snd("bell"); await st.run(0.75, (k, x) => { m.rotation.z = Math.sin(x * Math.PI * 6) * 0.5 * (1 - x * 0.6); m.material.opacity = x > 0.8 ? (1 - x) * 5 : 1; }, linear); freeAll(m);
    const l = e.all || []; l.forEach(id => pop(id, `＋${e.n} 步`, "good")); await Promise.all(l.map(id => { const b = body(id), y0 = b ? b.position.y : 0; return b ? st.run(0.3, (k, t) => { b.position.y = y0 + 0.2 * hop(t); }, linear).then(() => { b.position.y = y0; }) : null; }));
  }
  // 道具：水桶、小夜燈丟過去；熱可可、小抄、舊傘在那隻身上亮壹下；拉人的飛過去把牠拉過來（拉的那壹段是 slide）；影子的照出壹團影子
  async function useItem(e) {
    if (e.item === "bell") { await ringBell(e); return; } on.snd && on.snd("item"); if (e.item === "glove") { await toss("glove", posOf(e.id), posOf(e.to)); return; }
    if (e.item === "torch") { on.snd && on.snd("lampOn"); const m = await propOf("torch", 0.7), p = posOf(e.id), q = view.spot(e.x, e.y); view.props.add(m); m.position.set(p.x, p.y + 1, p.z + 0.2); m.rotation.z = q.x < p.x ? 0.5 : -0.5; view.shade(); st.kick(); await st.run(0.55, (k, x) => { m.material.opacity = x > 0.75 ? (1 - x) * 4 : 1; }, linear); freeAll(m); return; }
    if (e.x != null) {
      const q = view.spot(e.x, e.y); await toss(e.item, posOf(e.id), q, e.item === "bucket" ? -2.4 : 0);
      if (e.item === "bucket") { on.snd && on.snd("wet"); view.rebuild(); ring(q, 1); await burst(q, { n: 34, color: "#bfeaf7", up: 3.2, speed: 2, size: 0.13, sec: 0.6 }); }
      else { on.snd && on.snd("lampOn"); view.moreLamps(); view.sync({ reach: false }); view.hush(); await sheet("brave", q, 0.9); } return;
    }
    const id = e.to || e.id; if (e.item === "cocoa") { on.snd && on.snd("cocoa"); pop(id, "體力 ＋" + e.n, "good"); await sheet("calm", posOf(id)); } else if (e.item === "crib") { pop(id, "下次 ＋30%", "gold"); await sheet("see", posOf(id), 0.9); } else if (e.item === "umbrella") { on.snd && on.snd("block"); pop(id, "擋著了", "good"); await sheet("guard", posOf(id)); }
  }
  // 寶箱：開了才知道是哪壹種。好的裡面有道具，就讓它浮起來，再飛到開的人那邊
  async function unbox(e, ev, s) {
    const b = view.box && view.box(e.thing); if (!b || b.opened) return; const n = b.next || {}, t = s.things.find(x => x.id === e.thing), f = ev.find(x => x.t === "found"), a = f && ITEM_ART[f.item], y = f && s.units.find(u => u.kind === "you" && u.owner === f.who); b.next = null;
    const pic = a ? standee(texOf(paperCanvas(await loadImg("/" + a[0]), { i: a[1], n: a[2] })), 0.5, { glow: 0.9 }) : null; if (pic) { pic.rotation.x = -0.42; pic.castShadow = false; pic.renderOrder = 8; }
    await b.open({ st, kind: t.chest, gold: n.gold, pic, burst, then: n.then, snd: k => on.snd && on.snd("box-" + k) });
    if (pic) { const p = pic.getWorldPosition(new Vector3()), q = y && piece(y.id) ? posOf(y.id) : p.clone(); view.props.add(pic); pic.position.copy(p); q.y += 0.45; await st.run(0.36, (k, x) => { pic.position.lerpVectors(p, q, x); pic.position.y += hop(x) * 0.4; pic.scale.setScalar(0.52 - 0.3 * x); }, linear); freeAll(pic); if (y) catchIt(y.id); }
  }
  // from：剛剛出手的是從哪裡來的，被打到的往反方向退
  // gap(e)：每個事件前面問壹次要不要停（board_pace.js）。{ t: "who" } 是換壹位旅客：他的棋子跳壹下
  async function play(ev, s, gap) {
    view.set(s); const later = []; let n = 0, from = null, chain = null; const nm = id => (s.units.find(u => u.id === id) || {}).name || "";
    for (const e of ev) {
      if (st.wake) st.wake(); if (e.t === "who") n = 0; /* 整回合接成壹串：六十件的上限每位分開算 */ if (n++ > 60) break; const g = e.id && piece(e.id);
      if (e.t === "who") { const hop = g ? lunge(e.id, 0, -1, 0.16, 0.34) : null; if (gap) await gap(e); await hop; continue; } if (gap) await gap(e); if (st.wake) st.wake();
      if (e.t === "move" && g) { on.snd && on.snd("step"); await slide(e.id, view.spot(e.x, e.y), Math.min(0.42, 0.16 + g.position.distanceTo(view.spot(e.x, e.y)) * 0.06)); if (bdTile(s, e.x, e.y) === "~") { on.snd && on.snd("wade"); later.push(burst(posOf(e.id), { n: 9, color: "#bfeaf7", up: 1.7, speed: 0.9, size: 0.09, sec: 0.45 })); ring(posOf(e.id), 0.55); } }
      else if (e.t === "mode" && e.mode === "turn") { on.banner && on.banner(e.byUs ? "先動手，牠還沒反應過來" : "牠發現你們了", "turn"); view.shake(0.06, 0.3); await HOLD(520); }
      else if (e.t === "push" || e.t === "shove") { const [dx, dz] = dir(e.id, e.to); on.snd && on.snd(e.t); const who = s.units.find(u => u.id === e.id); if (e.big) later.push(act("big", { id: e.id, to: e.to })); if (who && who.hat && who.hat.later && s.round >= who.hat.ready) later.push(act("ready", { id: e.id })); /* 明年壹定帽：真的推多了才演 */ later.push(lunge(e.id, dx, dz, e.big ? 0.55 : 0.38, 0.24)); await HOLD(95); later.push(sheet("push", posOf(e.to), e.big ? 1.35 : 1)); if (e.t === "shove") later.push(burst(posOf(e.to), { n: 10 })); }
      else if (e.t === "slide" && g && e.by) { on.snd && on.snd("swing"); await slide(e.id, view.spot(e.x, e.y), 0.46, 0.3); pop(e.id, "過來了", "good"); later.push(burst(posOf(e.id), { n: 8, up: 1.4, speed: 0.9, size: 0.09, sec: 0.4 })); await HOLD(120); }
      else if (e.t === "slide" && g) await slide(e.id, view.spot(e.x, e.y), 0.24, 0.05);
      else if (e.t === "lure") { pop(e.id, "看著影子", "good"); await HOLD(260); }
      else if (e.t === "shade") { if (!e.seen) { const f = view.s.units.find(u => u.side === "foe" && !u.gone && !u.quiet); if (f) pop(f.id, "沒看到影子", "foe"); } on.snd && on.snd("hush"); await view.unshade(); }
      else if (e.t === "dizzy" && g) { pop(e.id, "轉暈了", "good"); } else if (e.t === "jam" && g) { on.snd && on.snd("hush"); pop(e.id, "擋下來了", "good"); later.push(sheet("calm", posOf(e.id))); await HOLD(260); }
      else if (e.t === "drape" && g) { on.snd && on.snd("hush"); pop(e.id, "蓋住了", "good"); later.push(sheet("calm", posOf(e.id))); await HOLD(260); }
      else if (e.t === "machine") { if (view.machine) { if (e.k === "tip") { chain = new Set(e.list.slice(1).flatMap(f => f.cells.map(String))); later.push(lunge(e.by, e.dir[0], e.dir[1], 0.42, 0.26)); await HOLD(110); } const m = view.machine.play(e, s); later.push(m.end); await (e.k === "pull" ? m.end : m.hit); if (e.k !== "pull") from = null; if (e.k === "tip") e.list.flatMap(f => f.cells).forEach(([x, y]) => { const u = s.units.find(v => v.x === x && v.y === y && piece(v.id)); if (u) later.push(slide(u.id, view.spot(x, y), 0.2, 0.3)); }); /* 書倒進來：站在那裡的被頂到書上 */ } } // 疼、扣不安排在後面，等碰到才演
      else if (e.t === "frame" && g) { if (e.off) continue; /* 還沒亮招：什麼都沒發生 */ on.snd && on.snd("hush"); pop(e.id, "框住了", "good"); later.push(sheet("calm", posOf(e.id))); await (e.at ? view.framed(e.at) : HOLD(260)); }
      else if (e.t === "fall") { later.push(burst(posOf(e.id), { n: 20 }), view.shake(0.1, 0.3)); on.snd && on.snd("fall"); }
      else if (e.t === "wet" && g) { on.snd && on.snd("wet"); later.push(burst(posOf(e.id), { n: 26, color: "#bfeaf7", up: 3.4, speed: 1.6, size: 0.12, sec: 0.7 })); g.userData.pic.material.color.set("#9fc4e6"); ring(posOf(e.id), 1); await HOLD(140); }
      else if (e.t === "hurt") { const who = s.units.find(u => u.id === e.id) || {}, us = who.side === "us", row = !us && e.why === "machine" && !!chain && chain.has(who.x + "," + who.y); /* 被連著倒的那座壓到：字大壹號、震得重 */ on.snd && on.snd(us ? "ouch" : "hit"); const k = us && from ? knock(e.id, from) : flinch(e.id, us ? "#ff6a55" : "#ffe3a0"); later.push(k); if (us) await HOLD(110); pop(e.id, (row ? "連著倒 −" : "−") + e.n, us ? "us" : row ? "foe row" : "foe"); if (us) view.shake(0.07, 0.24); if (row) later.push(view.shake(0.17, 0.42)); await HOLD(210); }
      else if (e.t === "block") { on.snd && on.snd("block"); pop(e.id, "擋住了", "good"); later.push(sheet("guard", posOf(e.id))); await HOLD(180); }
      else if (e.t === "squat") { pop(e.id, "撐住了", "good"); await HOLD(180); }
      else if (e.t === "calm" && g) { view.face && view.face(e.id, 2); on.snd && on.snd("calm"); pop(e.id, "安靜了", "gold"); later.push(sheet("stamp", posOf(e.id))); await HOLD(420); if (!s.over) { const m = g.userData.pic.material; await st.run(0.45, x => { m.opacity = 1 - x; g.userData.base.scale.setScalar(1 - x * 0.98); }); } }
      else if (e.t === "down" && g) { on.snd && on.snd("down"); const b = g.userData.body; await st.run(0.32, x => { b.rotation.z = 1.25 * x; b.position.x = 0.34 * x; b.position.y = 0.12 * x; }, easeIn); pop(e.id, "蹲著不動了", "us"); }
      else if (e.t === "up" && g) { on.snd && on.snd("up"); if (e.by && e.by !== e.id && body(e.by)) { const [dx, dz] = dir(e.by, e.id); later.push(lunge(e.by, dx, dz, 0.3, 0.3)); } const b = g.userData.body; await st.run(0.3, x => { b.rotation.z = 1.25 * (1 - x); b.position.x = 0.34 * (1 - x); }); later.push(catchIt(e.id), sheet("calm", posOf(e.id), 0.8)); }
      else if (e.t === "see") await unbox(e, ev, s);
      else if (e.t === "known" && g) await studied(e);
      else if (e.t === "hush") { on.snd && on.snd("hush"); await sheet("calm", posOf(e.to)); pop(e.to, "慢下來了", "good"); }
      else if (e.t === "heard") { on.snd && on.snd("hush"); pop(e.id, "牠在聽", "gold"); later.push(sheet("calm", posOf(e.id))); await HOLD(260); }
      else if (e.t === "deaf") { on.snd && on.snd("error"); pop(e.id, "沒聽進去", "us"); await HOLD(700); }
      else if (e.t === "cheer") { on.snd && on.snd("cheer"); later.push(lunge(e.id, 0, -1, 0.12, 0.3)); if (who0(e.id).encore) await act("encore", e); else await sheet("brave", posOf(e.to)); pop(e.to, "再來壹次", "good"); }
      else if (e.t === "trick" && e.k === "lamp") { later.push(act("lamp", { id: e.id })); await HOLD(220); await useItem({ item: "nightlight", id: e.id, x: e.x, y: e.y }); }
      else if (e.t === "trick" && e.k === "seeds") { on.snd && on.snd("give"); const [dx, dz] = dir(e.id, e.to); later.push(act("seeds", e)); await lunge(e.id, dx, dz, 0.3, 0.26); await HOLD(260); pop(e.to, "停下來吃瓜子", "good"); await sheet("calm", posOf(e.to)); }
      else if (e.t === "trick" && e.k === "ask") { on.snd && on.snd("flip"); pop(e.id, "真的嗎？", "gold"); await act("ask", e); pop(e.to, "……", "foe"); }
      else if (e.t === "trick" && e.k === "auto") { on.snd && on.snd("push"); const [dx, dz] = dir(e.id, e.to); pop(e.id, "自己動了", "gold"); if (capOf(g)) { later.push(act("auto", e)); await HOLD(330); } else { later.push(lunge(e.id, dx, dz, 0.3, 0.24)); await HOLD(140); } }
      else if (e.t === "trick" && { blurt: 1, bulk: 1, peak: 1 }[e.k]) pop(e.id, { blurt: "先講再說", bulk: "省了壹次", peak: "山還在" }[e.k], "gold"), later.push(act(e.k, { id: e.id })); // 不用停下來等
      else if (e.t === "trick" && e.k === "sorry") { pop(e.id, "對不起，我會改進", "good"); later.push(act("sorry", { id: e.id })); await HOLD(420); }
      else if (e.t === "trick" && e.k === "notyet") { pop(e.id, "明年壹定", "us"); later.push(act("notyet", { id: e.id })); await HOLD(300); }
      else if (e.t === "trick" && e.k === "quake") { on.banner && on.banner("山蹲下來了", "bad"); later.push(act("quake", { id: e.id })); view.shake(0.14, 0.5); await HOLD(420); }
      else if (e.t === "trick") { on.snd && on.snd(e.k === "cap" ? "block" : "cheer"); if (e.k === "rally") { on.banner && on.banner(`全隊鼓勁：這回合推多 ${e.n}`, "good"); await act("rally", { id: e.id }); } else { pop(e.to || e.id, "擋著了", "good"); await act("cap", { id: e.id, to: e.to }); } }
      else if (e.t === "san") { on.snd && on.snd("san"); on.san && on.san(e); const y = s.units.find(u => u.kind === "you" && u.owner === e.who); if (y) { later.push(sheet("san", posOf(y.id))); pop(y.id, (e.why === "burn" ? "頭帶好燙，" : "") + "理智 −" + e.n, "san"); } later.push(st.run(0.5, (x, t) => view.dimTo(1 - 0.45 * hop(t)), linear).then(() => { view.dimTo(1); view.light(); })); await HOLD(260); }
      else if (e.t === "hit") { on.snd && on.snd("swing"); const l = e.cells.filter(p => bdTile(s, p[0], p[1]) !== "#"), c = l.map(p => view.spot(p[0], p[1])); from = posOf(e.id); const off = view.strike ? await view.strike(l, e.k !== "stare") : null; await hits.play(e, c.length ? c : [from]); if (off) later.push(off()); await HOLD(40); }
      else if (e.t === "spawn") { const m = view.add(s.units.find(u => u.id === e.id)); m.position.copy(view.spot(e.x, e.y)); if (m) { on.snd && on.snd("spawn"); later.push(burst(m.position, { n: 14 })); await st.run(0.34, x => m.scale.setScalar(0.2 + 0.8 * x)); m.scale.setScalar(1); pop(e.id, "又多了壹個", "foe"); } }
      else if (e.t === "grow") { pop(e.id, "更不安了 ＋" + e.n, "foe"); await sheet("grow", posOf(e.id)); }
      else if (e.t === "steal") { on.banner && on.banner(`${nm(e.from)}的招被拿走壹次`, "bad"); await HOLD(320); }
      else if (e.t === "mark") { pop(e.to, "被記了壹筆", "san"); later.push(sheet("stamp", posOf(e.to), 0.8)); await HOLD(320); }
      else if (e.t === "ink") { on.snd && on.snd("stamp"); await sheet("stamp", posOf(e.to), 0.9); }
      else if (e.t === "got") { on.snd && on.snd("got"); on.got && on.got(e); const H = view.hands; if (H) { await stoop(e.id); const a = H.off(e.thing); await fly(e.thing, a, H.at(e.id), 0.3); H.sync(); later.push(catchIt(e.id)); } pop(e.id, `拿到「${thingName(s, e.thing)}」`, "gold"); await HOLD(240); }
      else if (e.t === "give") { on.snd && on.snd("give"); const [dx, dz] = dir(e.id, e.to); later.push(lunge(e.id, dx, dz, 0.3, 0.26)); const H = view.hands; if (H) { H.off(e.thing); await fly(e.thing, H.at(e.id), H.at(e.to), 0.42); H.sync(); on.snd && on.snd("got"); later.push(catchIt(e.to)); } pop(e.to, `接住「${thingName(s, e.thing)}」`, "good"); await HOLD(200); }
      else if (e.t === "drop") { pop(e.id, "掉在地上", "us"); await HOLD(160); }
      else if (e.t === "used") { const [dx, dz] = dir(e.id, e.to); const H = view.hands; if (H) { H.off(e.thing); later.push(lunge(e.id, dx, dz, 0.4, 0.3)); await fly(e.thing, H.at(e.id), H.at(e.to), 0.46); on.snd && on.snd("stamp"); later.push(catchIt(e.to)); } else { on.snd && on.snd("stamp"); await lunge(e.id, dx, dz, 0.4, 0.3); } view.face && view.face(e.to, 2); await sheet("stamp", posOf(e.to), 1.3); await HOLD(450); }
      else if (e.t === "refuse") { // 還給牠，牠沒有收：飛到牠面前，又推回來
        const [dx, dz] = dir(e.id, e.to), H = view.hands; on.snd && on.snd("give"); later.push(lunge(e.id, dx, dz, 0.3, 0.26)); if (H) { const a = H.at(e.id), b = a.clone().lerp(H.at(e.to), 0.7); H.off(e.thing); await fly(e.thing, a, b, 0.3); later.push(flinch(e.to)); on.snd && on.snd("no"); pop(e.to, "沒有收下", "us"); await fly(e.thing, b, a, 0.3); H.sync(); } else pop(e.to, "沒有收下", "us"); await HOLD(160);
      }
      else if (e.t === "item") await useItem(e);
      else if (e.t === "dark") { on.banner && on.banner("燈暗了壹點", "bad"); await st.run(0.5, x => view.dimTo(1 - 0.35 * x)); view.light(); }
      else if (e.t === "roll") { const u = e.again && s.units.find(v => v.side === "us" && v.owner === e.who && !v.down && v.hat && v.hat.reroll && v.left.reroll < v.hat.reroll); if (u) { pop(u.id, "再擲壹次", "gold"); await act("reroll", { id: u.id }); } if (on.roll) await on.roll(e); }
    }
    await Promise.all(later.filter(Boolean)); if (view.unface) view.unface(); view.sync();
  }

  // ---------- 骰子 ----------
  let D = null;
  function diceKit() {
    if (D) return D; const sc = new Scene(), cam = new OrthographicCamera(-3, 3, 3, -3, 0.1, 30); cam.position.set(0, 0, 10); sc.add(new AmbientLight("#ffffff", 1.5)); const l = new DirectionalLight("#ffe7c0", 2.4); l.position.set(-3, 5, 8); sc.add(l);
    const veil = new Mesh(plane, new MeshBasicMaterial({ color: "#07050a", transparent: true, opacity: 0, depthWrite: false })); veil.position.z = -5; veil.scale.set(60, 60, 1); sc.add(veil);
    const atlas = (tens, c1, c2) => texOf(canvasOf(640, 256, g => { for (let i = 0; i < 10; i++) { const x = (i % 5) * 128, y = Math.floor(i / 5) * 128; g.fillStyle = i % 2 ? c1 : c2; g.fillRect(x, y, 128, 128); g.fillStyle = "#fff3d2"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `bold ${tens ? 33 : 44}px Georgia, serif`; g.fillText(tens ? i + "0" : String(i), x + 64, y + 70); if (!tens && (i === 6 || i === 9)) g.fillRect(x + 52, y + 91, 24, 4); } }));
    const make = (tens, c1, c2) => { const o = d10(); const m = new Mesh(o.geo, new MeshLambertMaterial({ map: atlas(tens, c1, c2) })); m.userData.faces = o.faces; m.add(new LineSegments(o.edges, new LineBasicMaterial({ color: "#f0cf8a" }))); sc.add(m); return m; };
    D = { sc, cam, veil, a: make(true, "#4b2a63", "#5d3679"), b: make(false, "#7a2d2d", "#913a36") }; return D;
  }
  // 停下來時那壹面正對鏡頭、字是正的
  const rest = (m, k) => { const f = m.userData.faces[k], z = f.n, y = f.up.clone().addScaledVector(z, -f.up.dot(z)).normalize(), x = y.clone().cross(z), q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z)); return q.invert(); };
  async function dice(roll, ok) {
    const K = diceKit(), asp = st.w / st.h; K.cam.left = -3 * Math.min(1, asp) * 1.15; K.cam.right = -K.cam.left; K.cam.top = K.cam.right / asp; K.cam.bottom = -K.cam.top; K.cam.updateProjectionMatrix();
    const v = roll % 100, set = [[K.a, Math.floor(v / 10), -0.95, 1], [K.b, v % 10, 0.95, -1]].map(([m, k, x, side]) => ({ m, x, side, q: rest(m, k), ax: new Vector3(0.6 * side, 1, 0.35).normalize() })), spin = new Quaternion();
    set.forEach(d => { d.m.scale.setScalar(0.92); d.m.visible = true; d.m.material.emissive && d.m.material.emissive.set("#000000"); }); view.over = ren => { ren.clearDepth(); ren.render(K.sc, K.cam); };
    on.snd && on.snd("dice");
    await st.run(1.05, (e, t) => { K.veil.material.opacity = Math.min(0.62, t * 3); const b = 1 - e; set.forEach(d => { spin.setFromAxisAngle(d.ax, d.side * b * b * 17); d.m.quaternion.copy(spin).multiply(d.q); d.m.position.set(d.x + d.side * -3.2 * b * b, Math.abs(Math.cos(t * 8.2)) * 2.3 * b * b, 0); }); }, easeOut);
    set.forEach(d => { d.m.quaternion.copy(d.q); d.m.position.set(d.x, 0, 0); d.m.material.emissive.set(ok ? "#1f7a45" : "#7a1f1a"); }); on.snd && on.snd(ok ? "ok" : "no");
    await st.run(0.3, (e, t) => set.forEach(d => { d.m.scale.setScalar(0.92 + 0.16 * hop(t)); }), linear);
    return async () => { await st.run(0.25, e => { K.veil.material.opacity = 0.62 * (1 - e); set.forEach(d => d.m.scale.setScalar(0.92 * (1 - e) + 0.001)); }); view.over = null; st.kick(); };
  }
  const enter = () => view.s.units.filter(u => u.side === "us" && !u.gone && u.hat && u.hat.slow && capOf(piece(u.id))).forEach(u => act("heavy", { id: u.id })); // 大肥魚帽：進場晃兩下
  return { play, dice, enter, sheet, burst, free() { hits.free(); sheets.forEach(t => t.dispose()); sheets.clear(); if (D) { freeAll(D.sc); D = null; } } };
}

// 十面骰：上下兩個尖角、中間十個點，每面壹個箏形
function d10() {
  const h = (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5)), eq = i => new Vector3(Math.cos(i * Math.PI / 5), (i % 2 ? 1 : -1) * h, Math.sin(i * Math.PI / 5)), pos = [], uv = [], faces = [];
  for (let k = 0; k < 10; k++) {
    const top = k % 2 === 0, T = new Vector3(0, top ? 1 : -1, 0), a = eq(k - 1), m = eq(k), b = eq(k + 1), c = new Vector3().add(T).add(a).add(m).add(b).multiplyScalar(0.25), up = T.clone().sub(m).normalize(); let n = b.clone().sub(a).cross(T.clone().sub(m)).normalize(); if (n.dot(c) < 0) n = n.negate();
    const right = up.clone().addScaledVector(n, -up.dot(n)).normalize().cross(n), u0 = (k % 5) / 5, v0 = 1 - (Math.floor(k / 5) + 1) / 2, mid = T.clone().add(m).multiplyScalar(0.5), uvOf = p => { const d = p.clone().sub(mid); return [u0 + (0.5 + d.dot(right) * 0.42) / 5, v0 + (0.42 + d.dot(up) * 0.42) / 2]; };
    for (let t of [[T, a, m], [T, m, b]]) { const N = t[1].clone().sub(t[0]).cross(t[2].clone().sub(t[0])); if (N.dot(n) < 0) t = [t[0], t[2], t[1]]; t.forEach(p => { pos.push(p.x, p.y, p.z); uv.push(...uvOf(p)); }); }
    faces.push({ n, up });
  }
  const geo = new BufferGeometry(); geo.setAttribute("position", new BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute("uv", new BufferAttribute(new Float32Array(uv), 2)); geo.computeVertexNormals(); return { geo, faces, edges: new EdgesGeometry(geo, 12) };
}
