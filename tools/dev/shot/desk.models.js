// 德州賭神版：道具擺在桌上的樣子（美術統籌拍法，12-27）。重拍：node tools/dev/shot/props_bake.cjs --page desk.models.js
//   存到 web/public/casino/desk-道具.webp；戒指、手錶每壹款都拍
async (T, { mat, add, push, rect, box }) => {
  const X = await import("/src/rooms/casino/holdem_things_3d.js"), { Group, Box3, Vector3, ShadowMaterial, PlaneGeometry } = T, H = Math.PI / 2, UP = 0.72;
  const POSE = {
    choco: [-H, 0, 0.32, 0.16], us: [0, -0.42, 0, 0], west: [0, -0.34, 0, 0], swap: [-H, 0, -0.2, 0], regret: [-H, 0, 0.2, 0], ink: [0, -0.3, 0, 0], radio: [0, -0.42, 0, 0], meta: [0, -0.42, 0, 0], "meta-on": [0, -0.42, 0, 0],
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
  // 出場曲鈕上的黑膠唱片（翊文 12-27）：黑盤、幾圈紋路、酒紅的圓標、金色軸心
  make.vinyl = () => {
    const g = new Group(), disc = new Group(), put = (geo, o, y) => { const m = new T.Mesh(geo, new T.MeshStandardMaterial(o)); m.position.y = y; m.castShadow = true; disc.add(m); return m; };
    put(new T.CylinderGeometry(1, 1, 0.09, 64), { color: "#15100f", roughness: 0.28, metalness: 0.45 }, 0);
    for (const r of [0.56, 0.68, 0.8, 0.92]) put(new T.TorusGeometry(r, 0.008, 8, 80), { color: "#5a5250", roughness: 0.3, metalness: 0.7 }, 0.047).rotation.x = H;
    put(new T.CylinderGeometry(0.42, 0.42, 0.02, 48), { color: "#a5283a", roughness: 0.55 }, 0.055);
    put(new T.TorusGeometry(0.42, 0.028, 10, 64), { color: "#e0b84c", roughness: 0.3, metalness: 0.9 }, 0.066).rotation.x = H;
    put(new T.TorusGeometry(0.99, 0.022, 10, 90), { color: "#e0b84c", roughness: 0.3, metalness: 0.9 }, 0.045).rotation.x = H;
    put(new T.SphereGeometry(0.08, 20, 12), { color: "#f2d488", roughness: 0.25, metalness: 0.9 }, 0.075);
    disc.rotation.set(0.62, 0, -0.18); g.add(disc); g.updateMatrixWorld(true);
    const b = new Box3().setFromObject(disc, true), c = b.getCenter(new Vector3()); disc.position.set(-c.x, -b.min.y + 0.01, -c.z); g.updateMatrixWorld(true);
    const s = b.getSize(new Vector3()), o = shotOf(g, Math.max(s.x, s.z * Math.sin(UP) + s.y * Math.cos(UP)) * 1.42); floor(g); return o; };
  const out = {}; for (const k in make) out["casino/desk-" + k] = make[k];
  // 道具列換格：元宇宙眼鏡離開桌面、翻到側面最薄的時候換成後悔眼鏡，再放回桌上。頭尾兩格跟 desk-meta、desk-regret 對得上
  out["casino/flip-meta"] = () => {
    const [a, b] = ["meta", "regret"].map(k => make[k]()), g = new Group(), s = a.cam.see / b.cam.see, [pa, pb] = [a, b].map(o => { const p = new Group(); p.add(o.obj); g.add(p); return p; });
    const turn = k => { const first = k < 0.5, q = Math.sin(Math.PI * k), z = first ? 1 : s, [o, p] = first ? [a, pa] : [b, pb], body = o.obj.children[0]; pa.visible = first; pb.visible = !first; // 兩副的鏡頭遠近不同：後悔那副縮放、挪到同壹個位置
      p.scale.set(z * (1 - 0.9 * q ** 3), z, z); p.position.set(a.cam.at[0] - o.cam.at[0] * p.scale.x, a.cam.at[1] - o.cam.at[1] * z, a.cam.at[2] - o.cam.at[2] * z); body.userData.y = body.userData.y || body.position.y; body.position.y = body.userData.y + 0.45 * q / z; };
    turn(0); return { obj: g, layers: { "": g }, w: 144, h: 144, frames: 14, turn, cam: a.cam }; };
  return out;
}
