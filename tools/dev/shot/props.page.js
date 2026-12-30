// props_bake.cjs 在頁面裡跑的那壹段：借遊戲自己的 three.js 和立體材料庫，把每樣東西畫成去背的圖。
async (only, extra) => {
  const T = await import(/from "([^"]*\/deps\/three\.js[^"]*)"/.exec(await (await fetch("/src/fx/gl_stage.js")).text())[1]), { mat, matsReady, roomLight } = await import("/src/fx/gl_mats.js");
  await matsReady();
  const { Group, Mesh, Shape, Path, ExtrudeGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, LatheGeometry, Vector2 } = T;
  const add = (g, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const push = (s, d, b = 0.02) => { const e = new ExtrudeGeometry(s, { depth: d - b * 2, bevelEnabled: b > 0, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 40 }); e.translate(0, 0, -(d - b * 2) / 2); return e; };
  const rect = (w, h, r = 0.02) => { const s = new Shape(), a = w / 2, b = h / 2; s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b); return s; };
  const box = (w, h, d, b = 0.02) => push(rect(w - b * 2, h - b * 2), d, b);

  // ---------- 手作坊放帽子的矮圓台：木頭的，邊上壹圈細銅線。鏡頭跟 rooms/workshop/hat_show_3d.js 的壹樣高（EYE），帽子放上去才對得起來 ----------
  function plinth() {
    const g = new Group(), wood = mat("wood", { color: "#b98a55", repeat: [3, 0.4] }), top = mat("wood", { color: "#c4935c", repeat: [0.22, 0.22] }), metal = mat("brass", { color: "#e0b04a", rough: 0.28 }), pts = [[0.93, -0.2], [0.99, -0.18], [0.99, -0.14], [0.94, -0.12], [0.93, -0.07], [0.97, -0.05], [0.985, -0.02], [0.97, 0]];
    add(g, new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 96), wood); add(g, new CylinderGeometry(0.97, 0.97, 0.002, 96), top); add(g, new TorusGeometry(0.945, 0.016, 10, 96), metal, 0, -0.095, 0, Math.PI / 2); add(g, new TorusGeometry(0.86, 0.008, 8, 96), metal, 0, 0.002, 0, Math.PI / 2);
    return { obj: g, layers: { "": g }, w: 432, h: 100, cam: { at: [0, -0.095, 0], from: [0, -0.095 + 9 * Math.sin(0.12), 9 * Math.cos(0.12)], see: 2.02 } };
  }
  const MAKE = { "workshop/hat-plinth": plinth };
  const X1 = await import("/src/fx/things_chest.js"); ["gold", "silver", "copper"].forEach(k => { MAKE["gallery/chest-" + k] = () => { const o = X1.makePrize("chest-" + k); o.obj.position.set(0, 0, 0); o.still(); return o; }; }); // 寶箱展台：造型在 web/src/fx/things_chest.js
  const X2 = await import("/src/fx/things_codex.js"); X2.DECOS.forEach(id => { MAKE[id.startsWith("mood-") && X2.makeDeco(id).layers[""] ? "gallery/frame-" + id : "gallery/" + id] = () => { const o = X2.makeDeco(id); o.still(); return Object.assign(o, { obj: o.g }); }; }); // 圖鑑的裝飾：造型在 web/src/fx/things_codex.js
  // 餐車的小圖（菜單用）：造型在 web/src/fx/things_diner.js。照東西多大自己抓遠近
  const X3 = await import("/src/fx/things_diner.js"), small = make => () => { const g = make(), b = new T.Box3().setFromObject(g), s = b.getSize(new T.Vector3()), m = b.getCenter(new T.Vector3()), tilt = 0.32, see = Math.max(s.x, s.y * Math.cos(tilt) + s.z * Math.sin(tilt)) * 1.06; return { obj: g, layers: { "": g }, w: 192, h: 192, cam: { at: m.toArray(), from: [m.x, m.y + 16 * Math.sin(tilt), m.z + 16 * Math.cos(tilt)], see } }; };
  X3.FOODS.forEach(id => { MAKE["diner/m-" + id] = small(() => X3.makeFood(id)); }); MAKE["diner/m-reader"] = small(() => { const r = X3.makeReader(); r.say("付好了", "", "ok"); r.lamps(4); return r.g; });

  // 德州牌桌道具的小圖：造型在 web/src/rooms/casino/holdem_things_3d.js。離中心最遠的點剛好碰到圖邊：放進圓圈每樣都壹樣滿
  const X4 = await import("/src/rooms/casino/holdem_things_3d.js"); const one = (id, more) => () => { const it = X4.makeIcon(id), g = it.g, v = new T.Vector3(); g.updateMatrixWorld(true); const m = new T.Box3().setFromObject(g, true).getCenter(new T.Vector3()); let far = 0; g.traverse(o => { const p = o.geometry && o.geometry.attributes.position; if (p) for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); far = Math.max(far, Math.hypot(v.x - m.x, v.y - m.y)); } }); return { obj: g, wait: it.parts.wait, layers: { "": g }, w: 144, h: 144, cam: { at: m.toArray(), from: [m.x, m.y + 1.2, m.z + 15.9], see: far * 2.06 }, ...(more && more(g)) }; }; X4.ITEM_IDS.forEach(id => { MAKE["casino/item-" + id] = one(id); MAKE["casino/turn-" + id] = one(id, g => { const y = g.rotation.y; return { w: 120, h: 120, frames: 32, turn(k) { g.rotation.y = y - 0.62 * Math.cos(k * Math.PI); } }; }); }); // turn-：小卡裡慢慢轉的，32 格排成壹長條，從左轉到右（來回播）
  delete MAKE["casino/turn-meta-on"];

  if (extra) { for (const k in MAKE) delete MAKE[k]; Object.assign(MAKE, await extra(T, { mat, add, push, rect, box })); } // --page 另外給的模型：只畫那壹份

  // ---------- 照相：左上來的光，畫兩倍大再縮小，邊才不會鋸齒 ----------
  const X = 3, out = {}, canvas = document.createElement("canvas"), ren = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap; ren.toneMapping = T.ACESFilmicToneMapping; ren.toneMappingExposure = 1.15; ren.setClearColor(0, 0);
  for (const name in MAKE) {
    if (only && !only.includes(name)) continue;
    const o = MAKE[name](); if (o.wait) await o.wait; /* 臉的圖要等 */ const sc = new T.Scene(), r = o.w / o.h, cam = new T.PerspectiveCamera(20, r, 0.1, 60), sun = new T.DirectionalLight("#fff1d6", 3.4), fill = new T.DirectionalLight("#ffc98a", 1), d = new T.Vector3(...o.cam.from).distanceTo(new T.Vector3(...o.cam.at));
    sc.environment = roomLight(); sc.environmentIntensity = 0.75; sun.position.set(-4, 7, 6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; fill.position.set(5, 2, 5); if (o.rim) { const back = new T.DirectionalLight("#ffe2b0", o.rim); back.position.set(4, 3, -5); sc.add(back); } sc.add(sun, fill, new T.HemisphereLight("#fff0d8", "#3a2018", 0.7), o.obj);
    cam.fov = (Math.atan(o.cam.see / r / 2 / d) * 360) / Math.PI; cam.position.set(...o.cam.from); cam.lookAt(...o.cam.at); cam.updateProjectionMatrix(); ren.setSize(o.w * X, o.h * X, false);
    for (const k in o.layers) {
      for (const j in o.layers) o.layers[j].visible = j === k; ren.render(sc, cam);
      let from = canvas; const c = document.createElement("canvas"); c.width = o.w * (o.frames || 1); c.height = o.h; const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; for (let i = 0; i < (o.frames || 1); i++) { if (o.turn) { o.turn(i / (o.frames - 1)); ren.render(sc, cam); } g.drawImage(from, i * o.w, 0, o.w, o.h); }
      out[name + (k ? "-" + k : "")] = await new Promise(ok => c.toBlob(b => { const f = new FileReader(); f.onload = () => ok(f.result.split(",")[1]); f.readAsDataURL(b); }, "image/webp", 0.86));
    }
  }
  ren.dispose(); return JSON.stringify(out);
}
