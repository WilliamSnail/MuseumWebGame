// ================================================================
//  轉台轉之前的預告：先淡淡演壹次（還沒接規則；規劃 docs/規劃/玩法/地下大機關.md〈轉台〉；美術統籌 12-25 挑的）
//  分身順著木台滑到新的那格、停住、淡掉，再重來；原本的人淡到只看得出位子。紅格子由外面用 view.sync 的 preview.danger 給
//    makeDeckLook({ st, view, onStep }) → { show(look, still), hide(), again() 照現在的樣子再叫壹次 onStep, free() }
//      look ＝ { at: [x, y] 左上角, moves: [{ id, side: "us"／"foe", from, to }] }。still：停在轉完的樣子不動（照圖用）
//      onStep(where, v)  每畫壹次叫壹次：where(id) 回那隻的分身現在站的地方（Vector3），v 分身多清楚（0～1），頭上的字跟著走用；收掉的時候叫 onStep(null)
//    只在預告的時候動，收掉就停，不會壹直畫
// ================================================================
import { DoubleSide, Group, Matrix4, Mesh, MeshBasicMaterial } from "three";
import { canvasOf, freeAll, linear, plane, texOf } from "./gl_kit.js";

const US = "#ffd257", FOE = "#ff8a70", INK = "#1c0d06", GO = 0.8, HOLD = 1.2, BACK = 0.4, ALL = GO + HOLD + BACK; // 滑過去、停住、淡回去各幾秒
const FAINT = 0.09; // 原本的人剩多淡：腳下的底座還在，看得出位子就好
const board = (draw, px, order) => { const m = new Mesh(plane, new MeshBasicMaterial({ map: texOf(canvasOf(px, px, draw)), transparent: true, depthWrite: false, side: DoubleSide })); m.renderOrder = order; m.rotation.x = -Math.PI / 2; return m; };
// 在四格的哪個角：順時針 0 左上、1 右上、2 右下、3 左下
const corner = ([x, y], [ax, ay]) => (y === ay ? (x === ax ? 0 : 1) : x === ax ? 3 : 2);
// 順時針的弧線箭頭：畫在木台外面那壹圈，站在上面的才不會蓋住它
function sweep(g, from, color) {
  const a = (from * 90 - 135) * Math.PI / 180, r = 214, end = a + 1.08;
  const head = grow => { g.save(); g.translate(256 + Math.cos(end) * r, 256 + Math.sin(end) * r); g.rotate(end + Math.PI / 2 + 0.1); g.beginPath(); g.moveTo(-8 - grow, -34 - grow * 1.3); g.lineTo(42 + grow * 1.6, 0); g.lineTo(-8 - grow, 34 + grow * 1.3); g.closePath(); g.fill(); g.restore(); };
  g.lineCap = "round"; [[INK, 38, 8], [color, 23, 0]].forEach(([c, w, grow]) => { g.strokeStyle = g.fillStyle = c; g.lineWidth = w; g.beginPath(); g.arc(256, 256, r, a + 0.3, end); g.stroke(); head(grow); });
}
const foot = color => g => [[INK, 22], [color, 12]].forEach(([c, w]) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.arc(64, 64, 50, 0, 7); g.stroke(); }); // 分身腳下的圈
// 分身：身體連帽子另外做壹個。材質是自己的，才能單獨變淡；形狀和圖跟本人共用，收掉的時候不能放掉
function twin(body, glow) {
  const g = new Group(), mats = [], inv = new Matrix4(); body.updateWorldMatrix(true, true); inv.copy(body.matrixWorld).invert();
  const own = m => { const c = m.clone(); c.transparent = true; if (c.emissiveIntensity != null) c.emissiveIntensity = Math.max(glow, c.emissiveIntensity); mats.push([c, m.opacity]); return c; };
  body.traverse(o => { if (!o.isMesh || !o.visible) return; const m = new Mesh(o.geometry, Array.isArray(o.material) ? o.material.map(own) : own(o.material)); m.matrixAutoUpdate = false; m.matrix.multiplyMatrices(inv, o.matrixWorld); m.renderOrder = o.renderOrder + 8; g.add(m); });
  return { g, fade(v) { mats.forEach(([m, was]) => { m.opacity = was * v; }); }, free() { mats.forEach(([m]) => m.dispose()); } };
}

export function makeDeckLook({ st, view, onStep = () => {} }) {
  const root = new Group(); let on = 0, crew = [], arrows = null, last = [0, 1]; view.props.add(root);
  // 本人多清楚：0 只看得出位子、1 照舊。帽子先藏起來，收掉預告才戴回去
  const dim = v => crew.forEach(({ pic, hats, op, test }) => { pic.material.opacity = op * (FAINT + (1 - FAINT) * v); pic.material.alphaTest = v === 1 ? test : 0.004; pic.material.depthWrite = pic.castShadow = v === 1; /* 變淡了就不能再擋住後面的分身 */ hats.forEach(o => { o.visible = v === 1; }); });
  function place(turn, v) {
    last = [turn, v];    const cs = Math.cos(turn * Math.PI / 2), sn = Math.sin(turn * Math.PI / 2);
    crew.forEach(({ t, ring, mid, x, z }) => { t.g.position.set(mid.x + x * cs - z * sn, mid.y, mid.z + x * sn + z * cs); ring.position.copy(t.g.position); ring.position.y += 0.06; t.fade(v); ring.material.opacity = v; });
    onStep(id => { const c = crew.find(q => q.id === id); return c ? c.t.g.position.clone() : null; }, v);
  }
  function hide() {
    on++; if (!arrows) return; dim(1); crew.forEach(c => { c.t.free(); root.remove(c.t.g); freeAll(c.ring); }); crew = []; freeAll(arrows); arrows = null; onStep(null); st.kick();
  }
  async function show(look, still = false) {
    hide(); const me = on, [ax, ay] = look.at, mid = view.spot(ax, ay).add(view.spot(ax + 1, ay + 1)).multiplyScalar(0.5);
    arrows = board(g => look.moves.forEach(m => sweep(g, corner(m.from, look.at), m.side === "foe" ? FOE : US)), 512, 6); arrows.position.copy(mid); arrows.position.y += 0.05; arrows.scale.set(3, 3, 1); root.add(arrows);
    crew = look.moves.flatMap(m => {
      const g = view.pieces.get(m.id); if (!g) return []; const { body, pic } = g.userData, foe = m.side === "foe", t = twin(body, foe ? 0.42 : 0.8), /* 牠多半是白的，太亮會糊成壹片 */ ring = board(foot(foe ? FOE : US), 128, 7), p = view.spot(...m.from), hats = [];
      body.traverse(o => { if (o.isMesh && o.visible && o !== pic) hats.push(o); }); ring.scale.setScalar(foe ? 0.98 : 0.8); root.add(t.g, ring);
      return [{ id: m.id, t, ring, pic, hats, op: pic.material.opacity, test: pic.material.alphaTest, mid, x: p.x - mid.x, z: p.z - mid.z }];
    });
    dim(0); if (still) { place(1, 1); st.kick(); return; }
    while (on === me) await st.run(ALL, (e, k) => { if (on !== me) return; const sec = k * ALL, u = Math.min(1, sec / GO), back = Math.max(0, (sec - GO - HOLD) / BACK); dim(back * 0.999); place(u * u * (3 - 2 * u), 1 - back); }, linear);
  }
  return { show, hide, again: () => arrows && place(...last), free() { hide(); view.props.remove(root); } };
}
