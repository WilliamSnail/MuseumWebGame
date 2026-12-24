// props_bake.cjs 在頁面裡跑的那壹段：借遊戲自己的 three.js 和立體材料庫，把每樣東西畫成去背的圖。
async only => {
  const T = await import(/from "([^"]*\/deps\/three\.js[^"]*)"/.exec(await (await fetch("/src/fx/gl_stage.js")).text())[1]), { mat, matsReady, roomLight } = await import("/src/fx/gl_mats.js");
  await matsReady();
  const { Group, Mesh, Shape, Path, ExtrudeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, LatheGeometry, Vector2 } = T;
  const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const push = (s, d, b = 0.02) => { const e = new ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 40 }); e.translate(0, 0, -(d - b * 2) / 2); return e; };
  const rect = (w, h, r = 0.02) => { const s = new Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; };
  const box = (w, h, d, b = 0.02) => push(rect(w - b * 2, h - b * 2), d, b);

  // ---------- 三種金屬 ----------
  const METAL = { gold: { color: "#f3bd48", rough: 0.24, wood: "#7d5638", cloth: "#7a1c2a" }, silver: { color: "#a6c2f0", rough: 0.24, wood: "#54453c", cloth: "#22365e" }, copper: { color: "#9c6c4c", rough: 0.48, wood: "#5f4a3a", cloth: "#2e4a3c" } };

  // ---------- 打開的寶箱：蓋子往後翻，佩佩蹲在裡面。後面那層＝蓋子、內襯、金幣；前面那層＝前面的板子 ----------
  function chest(k) {
    const c = METAL[k], back = new Group(), front = new Group(), W = 2.5, H = 1.26, D = 1.36, t = 0.1;
    const wood = mat("wood", { color: c.wood, repeat: [0.5, 1.1] }), woodV = mat("wood", { color: c.wood, repeat: [0.8, 1] }), metal = mat("brass", { color: c.color, rough: c.rough, metalness: 0.8 }), cloth = mat("velvet", { color: c.cloth, repeat: [0.23, 0.23], side: T.DoubleSide }), hole = mat("dark", { color: "#140a06" });
    const nail = (g, x, y, z, r = 0.034) => add(g, new SphereGeometry(r, 14, 10), metal, x, y, z);
    // 箱身
    add(front, box(W, H, t), wood, 0, H / 2, D / 2);
    add(back, box(W, H, t), wood, 0, H / 2, -D / 2); [-1, 1].forEach(s => add(back, box(D, H, t), woodV, s * (W / 2 - t / 2), H / 2, 0, 0, Math.PI / 2));
    add(back, box(W - t, t, D), cloth, 0, 0.64, 0); add(back, box(W - t * 2, H, 0.02, 0.004), cloth, 0, H / 2, -D / 2 + t * 0.7); [-1, 1].forEach(s => add(back, box(D - t, H, 0.02, 0.004), cloth, s * (W / 2 - t * 1.2), H / 2, 0, 0, Math.PI / 2));
    // 前面的銅條：上下兩條、左右兩條、四個包角、鎖
    const zf = D / 2 + t / 2 + 0.012;
    add(front, box(W + 0.05, 0.15, 0.17), metal, 0, H - 0.06, D / 2 + 0.01); add(front, box(W + 0.05, 0.13, 0.17), metal, 0, 0.065, D / 2 + 0.01);
    [-1, 1].forEach(s => {
      add(front, box(0.17, H - 0.1, 0.05), metal, s * (W / 2 - 0.07), H / 2, zf); add(front, box(0.14, H - 0.1, 0.045), metal, s * 0.72, H / 2, zf);
      [0.36, 0.62, 0.9].forEach(y => { nail(front, s * (W / 2 - 0.07), y, zf + 0.03); nail(front, s * 0.72, y, zf + 0.03); });
      const e = new Shape(); e.moveTo(0, 0); e.lineTo(0.42, 0); e.quadraticCurveTo(0.36, 0.34, 0, 0.42); e.closePath(); const m = add(front, push(e, 0.07), metal, s * (W / 2 + 0.03), 0, zf + 0.02); m.rotation.y = s > 0 ? Math.PI : 0; nail(front, s * (W / 2 - 0.1), 0.13, zf + 0.07, 0.042);
      add(back, box(D + 0.1, 0.15, 0.05), metal, s * (W / 2 + 0.005), H - 0.06, 0, 0, Math.PI / 2);
    });
    [-1.0, -0.46, 0.46, 1.0].forEach(x => nail(front, x, H - 0.06, zf + 0.055));
    const p = new Shape(); p.moveTo(-0.23, 0.22); p.lineTo(0.23, 0.22); p.lineTo(0.23, -0.1); p.quadraticCurveTo(0.21, -0.31, 0, -0.38); p.quadraticCurveTo(-0.21, -0.31, -0.23, -0.1); p.closePath();
    add(front, push(p, 0.1, 0.03), metal, 0, 0.88, zf + 0.06); add(front, new CylinderGeometry(0.062, 0.062, 0.03, 24), hole, 0, 0.88, zf + 0.12, Math.PI / 2); add(front, box(0.055, 0.17, 0.03, 0.006), hole, 0, 0.79, zf + 0.12); [[-0.16, 1.02], [0.16, 1.02]].forEach(([x, y]) => nail(front, x, y, zf + 0.12, 0.026));
    // 蓋子：半圓的筒，往後翻
    const lid = new Group(), R = D / 2 + t / 2, half = (r0, r1) => { const s = new Shape(); s.absarc(0, 0, r1, 0, Math.PI, false); s.lineTo(-r0, 0); const q = 30; for (let i = 0; i <= q; i++) { const a = Math.PI * (1 - i / q); s.lineTo(Math.cos(a) * r0, Math.sin(a) * r0); } s.closePath(); return s; };
    const ring = (r0, r1, w, x, m) => add(lid, push(half(r0, r1), w, 0.012), m, x, 0, R, 0, Math.PI / 2);
    ring(R - 0.08, R, W, 0, wood); ring(R - 0.1, R - 0.075, W - 0.1, 0, cloth); [-1, 1].forEach(s => { ring(0.01, R - 0.05, 0.05, s * (W / 2 - 0.05), cloth); ring(R - 0.13, R + 0.045, 0.17, s * (W / 2 - 0.06), metal); ring(R - 0.075, R + 0.03, 0.14, s * 0.72, metal); for (let i = 1; i < 6; i++) { const a = Math.PI * i / 6; add(lid, new SphereGeometry(0.034, 12, 8), metal, s * (W / 2 + 0.03), Math.sin(a) * (R - 0.04), R + Math.cos(a) * (R - 0.04)); } });
    add(lid, box(W + 0.05, 0.11, 0.1), metal, 0, 0.02, R * 2 - 0.03); lid.position.set(0, H + 0.02, -D / 2 - t / 2); lid.rotation.x = -2.12; back.add(lid);
    // 金幣：兩邊各壹小堆，壹兩枚靠在前面的板子上
    const coin = new CylinderGeometry(0.15, 0.15, 0.035, 36), edge = new TorusGeometry(0.15, 0.018, 8, 36), one = (g, x, y, z, a, b) => { const o = new Group(); add(o, coin, metal); add(o, edge, metal, 0, 0, 0, Math.PI / 2); o.position.set(x, y, z); o.rotation.set(a, 0, b); g.add(o); };
    let n = 7; const rnd = () => (n = (n * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 64; i++) { const s = i % 2 ? 1 : -1, u = rnd(), h = 1 - u; one(back, s * (0.5 + 0.55 * rnd()), H - 0.22 + 0.32 * h * rnd(), (rnd() - 0.5) * 0.95, (rnd() - 0.5) * 1.2 + 0.35, (rnd() - 0.5) * 1.1); }
    const obj = new Group(); obj.add(back, front); return { obj, layers: { back, front }, w: 420, h: 460, cam: { at: [0, 1.35, 0], from: [0, 3.1, 8.2], see: 2.9 } };
  }

  // ---------- 小東西：斜斜放著的壹件，單獨壹層 ----------
  function small() {
    const g = new Group(), body = mat("enamel", { color: "#4c7a66", rough: 0.35 }), metal = mat("brass", { color: "#d9b25a", rough: 0.25 }), rubber = mat("leather", { color: "#33302c", repeat: [6, 2] }), lathe = pts => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 64);
    const tube = new Group(); add(tube, lathe([[0, -1.5], [0.2, -1.5], [0.27, -1.44], [0.27, -1.24], [0.25, -1.2]]), metal); add(tube, lathe([[0.25, -1.2], [0.25, 0.42]]), body); for (let i = 0; i < 9; i++) add(tube, new TorusGeometry(0.25, 0.026, 10, 48), rubber, 0, -1.02 + i * 0.1, 0, Math.PI / 2);
    add(tube, lathe([[0.25, 0.4], [0.3, 0.44], [0.3, 0.54], [0.26, 0.58], [0.34, 0.74], [0.5, 1.02], [0.5, 1.1]]), body); add(tube, lathe([[0.49, 1.06], [0.57, 1.08], [0.58, 1.3], [0.54, 1.34], [0.47, 1.34], [0.45, 1.24]]), metal); add(tube, new TorusGeometry(0.3, 0.03, 10, 48), metal, 0, 0.49, 0, Math.PI / 2);
    const cup = lathe([[0.02, 1.02], [0.2, 1.06], [0.38, 1.17], [0.46, 1.28]]); add(tube, cup, new T.MeshStandardMaterial({ color: "#ffe9a8", emissive: "#ffcf6a", emissiveIntensity: 0.75, metalness: 0.4, roughness: 0.3, side: T.DoubleSide })); add(tube, new SphereGeometry(0.11, 24, 16), new T.MeshBasicMaterial({ color: "#fffdf0" }), 0, 1.13, 0);
    add(tube, box(0.13, 0.32, 0.08, 0.03), metal, 0, 0.18, 0.26); add(tube, new SphereGeometry(0.05, 16, 12), new T.MeshStandardMaterial({ color: "#b3262e", roughness: 0.3 }), 0, 0.23, 0.31);
    add(tube, new TorusGeometry(0.1, 0.022, 10, 32), metal, 0, -1.58, 0); tube.rotation.set(0.62, 0, -0.86, "ZXY"); g.add(tube);
    return { obj: g, layers: { "": g }, w: 256, h: 256, cam: { at: [0.02, -0.05, 0], from: [0, 0.3, 9], see: 2.72 } };
  }
  // ---------- 手作坊放帽子的矮圓台：木頭的，邊上壹圈細銅線。鏡頭跟 rooms/workshop/hat_show_3d.js 的壹樣高（EYE），帽子放上去才對得起來 ----------
  function plinth() {
    const g = new Group(), wood = mat("wood", { color: "#b98a55", repeat: [3, 0.4] }), top = mat("wood", { color: "#c4935c", repeat: [0.22, 0.22] }), metal = mat("brass", { color: "#e0b04a", rough: 0.28 }), pts = [[0.93, -0.2], [0.99, -0.18], [0.99, -0.14], [0.94, -0.12], [0.93, -0.07], [0.97, -0.05], [0.985, -0.02], [0.97, 0]];
    add(g, new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 96), wood); add(g, new CylinderGeometry(0.97, 0.97, 0.002, 96), top); add(g, new TorusGeometry(0.945, 0.016, 10, 96), metal, 0, -0.095, 0, Math.PI / 2); add(g, new TorusGeometry(0.86, 0.008, 8, 96), metal, 0, 0.002, 0, Math.PI / 2);
    return { obj: g, layers: { "": g }, w: 432, h: 100, cam: { at: [0, -0.095, 0], from: [0, -0.095 + 9 * Math.sin(0.12), 9 * Math.cos(0.12)], see: 2.02 } };
  }
  const MAKE = { "gallery/chest-gold": () => chest("gold"), "gallery/chest-silver": () => chest("silver"), "gallery/chest-copper": () => chest("copper"), "workshop/hat-plinth": plinth, "cellar_board/prop-new": small };
  const X2 = await import("/src/fx/things_codex.js"); X2.DECOS.forEach(id => { MAKE[id.startsWith("mood-") && X2.makeDeco(id).layers[""] ? "gallery/frame-" + id : "gallery/" + id] = () => { const o = X2.makeDeco(id); o.still(); return Object.assign(o, { obj: o.g }); }; }); // 圖鑑的裝飾：造型在 web/src/fx/things_codex.js

  // ---------- 照相：左上來的光，畫兩倍大再縮小，邊才不會鋸齒 ----------
  const X = 3, out = {}, canvas = document.createElement("canvas"), ren = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.15; ren.setClearColor(0, 0);
  for (const name in MAKE) {
    if (only && !only.includes(name)) continue;
    const o = MAKE[name](), sc = new T.Scene(), r = o.w / o.h, cam = new T.PerspectiveCamera(20, r, 0.1, 60), sun = new T.DirectionalLight("#fff1d6", 3.4), fill = new T.DirectionalLight("#ffc98a", 1), d = new T.Vector3(...o.cam.from).distanceTo(new T.Vector3(...o.cam.at));
    sc.environment = roomLight(); sc.environmentIntensity = 0.75; sun.position.set(-4, 7, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; fill.position.set(5, 2, 5); sc.add(sun, fill, new T.HemisphereLight("#fff0d8", "#3a2018", 0.7), o.obj);
    cam.fov = (Math.atan(o.cam.see / r / 2 / d) * 360) / Math.PI; cam.position.set(...o.cam.from); cam.lookAt(...o.cam.at); cam.updateProjectionMatrix(); ren.setSize(o.w * X, o.h * X, false);
    for (const k in o.layers) {
      for (const j in o.layers) o.layers[j].visible = j === k; ren.render(sc, cam);
      let from = canvas; const c = document.createElement("canvas"); c.width = o.w; c.height = o.h; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(from, 0, 0, o.w, o.h);
      out[name + (k ? "-" + k : "")] = await new Promise(ok => c.toBlob(b => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.readAsDataURL(b); }, "image/webp", 0.86));
    }
  }
  ren.dispose(); return JSON.stringify(out);
}
