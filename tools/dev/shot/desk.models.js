// 德州賭神版：道具擺在桌上的樣子（美術統籌拍法，12-27）。重拍：node tools/dev/shot/props_bake.cjs --page desk.models.js
//   存到 web/public/casino/desk-道具.webp；戒指、手錶每壹款都拍
async (T, { mat, add, push, rect, box }) => {
  const X = await import("/src/rooms/casino/holdem_things_3d.js"), { Group, Box3, Vector3, ShadowMaterial, PlaneGeometry } = T, H = Math.PI / 2, UP = 0.72;
  const POSE = {
    choco: [-H, 0, 0.32, 0.16], us: [0, -0.42, 0, 0], west: [0, -0.34, 0, 0], swap: [-H, 0, -0.2, 0], regret: [-H, 0, 0.2, 0], ink: [0, -0.3, 0, 0], radio: [0, -0.42, 0, 0],
    "ring-jade": [-0.5, -0.5, 0, 0], "ring-ruby": [-0.5, -0.5, 0, 0], "ring-gear": [-0.75, -0.3, 0, 0] };
  const shotOf = (g, see, wait) => { const a = new Box3().setFromObject(g), m = a.getCenter(new Vector3()), d = 14; m.y *= 0.8; m.x += see * 0.05; return { obj: g, wait, layers: { "": g }, w: 288, h: 288, cam: { at: m.toArray(), from: [m.x, m.y + d * Math.sin(UP), m.z + d * Math.cos(UP)], see } }; };
  const floor = (g, s = 9) => { const f = add(g, new PlaneGeometry(s, s), new ShadowMaterial({ opacity: 0.55, color: "#1a0a04" }), 0, 0, 0, -H); f.castShadow = false; };
  const make = {};
  for (const id of X.ITEM_IDS) make[id] = () => {
    const it = X.makeItem(id), p = POSE[id] || [-0.5, -0.5, 0, 0], one = it.g, turn = new Group(), g = new Group();
    one.rotation.set(0, 0, 0); one.position.set(0, 0, 0); if (it.parts.spin) it.parts.spin.rotation.set(0, 0, 0);
    turn.add(one); turn.rotation.set(p[0], p[1], p[2]); g.add(turn); g.updateMatrixWorld(true);
    const b = new Box3().setFromObject(turn, true), c = b.getCenter(new Vector3()); turn.position.set(-c.x, -b.min.y + 0.01, -c.z); g.updateMatrixWorld(true);
    const s = b.getSize(new Vector3()), see = Math.max(s.x, s.z * Math.sin(UP) + s.y * Math.cos(UP)) * 1.42; const o = shotOf(g, see, it.parts.wait); floor(g); return o; };
  const out = {}; for (const k in make) out["casino/desk-" + k] = make[k];
  return out;
}
