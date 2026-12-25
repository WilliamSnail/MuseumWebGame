// 上面那排房間圖示的立體小物件樣圖（乙第二版）：先算給翊文挑，遊戲還沒用。props_bake.cjs --page nav.models.js 畫。
//   每樣佔滿格子、外形各自不同（縮到 40 像素要認得出）；光和鏡頭同壹套。
async (T, { mat, add, push, rect, box }) => {
  const { Group, Mesh, Shape, Path, CylinderGeometry, SphereGeometry, TorusGeometry, CircleGeometry, PlaneGeometry, MeshStandardMaterial, MeshBasicMaterial, ShadowMaterial, CanvasTexture } = T;
  const H = Math.PI / 2;
  const tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d")); const t = new CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; };
  const paint = (color, o = {}) => new MeshStandardMaterial({ color, roughness: 0.6, ...o });
  // 照相：稍微從右上往下看。see＝畫面寬幾單位，y＝看的高度
  const shot = (g, { see = 2.3, y = 0, up = 0.32, side = 0.22, floor = null, rim = 1.6 } = {}) => {
    if (floor != null) add(g, new CircleGeometry(1.2, 48), new ShadowMaterial({ opacity: 0.4 }), 0, floor, 0, -H);
    const d = 9;
    return { obj: g, layers: { "": g }, w: 384, h: 384, rim, cam: { at: [0, y, 0], from: [d * Math.sin(side) * Math.cos(up), y + d * Math.sin(up), d * Math.cos(side) * Math.cos(up)], see } };
  };
  const arch = (w, h) => { const s = new Shape(), a = w / 2; s.moveTo(-a, 0); s.lineTo(a, 0); s.lineTo(a, h - a); s.absarc(0, h - a, a, 0, Math.PI, false); s.lineTo(-a, 0); return s; };

  // ---------- 大廳：石頭拱門，兩扇木門開壹條縫、裡面透出燈光 ----------
  function lobby() {
    const g = new Group(), stone = mat("clay", { color: "#cdbf9f", repeat: [3, 3] }), stone2 = mat("clay", { color: "#a8987a", repeat: [2, 2] }), brass = mat("brass");
    const frame = arch(1.66, 1.86), hole = new Path(); hole.moveTo(-0.57, 0); hole.lineTo(-0.57, 1.03); hole.absarc(0, 1.03, 0.57, Math.PI, 0, true); hole.lineTo(0.57, 0); hole.lineTo(-0.57, 0); frame.holes.push(hole);
    add(g, push(frame, 0.44, 0.05), stone, 0, -0.9, 0);
    for (let i = 0; i <= 6; i++) { const a = Math.PI * i / 6; add(g, box(0.035, 0.27, 0.06, 0.01), stone2, Math.cos(a) * 0.7, 0.13 + Math.sin(a) * 0.7, 0.22, 0, 0, a - H); }
    add(g, box(0.22, 0.34, 0.12, 0.04), stone2, 0, 0.86, 0.22);
    add(g, push(arch(1.14, 1.6), 0.04, 0), new MeshBasicMaterial({ color: "#ffd27a" }), 0, -0.9, -0.2);
    for (const k of [-1, 1]) {
      const door = new Group(), wood = mat("wood", { color: "#5aa57e", repeat: [1, 2] }), s = new Shape();
      s.moveTo(0, 0); s.lineTo(0.56, 0); s.lineTo(0.56, 1.59); s.quadraticCurveTo(0.02, 1.56, 0, 1.03); s.lineTo(0, 0);
      add(door, push(s, 0.09, 0.02), wood);
      for (const y of [0.34, 0.86]) { add(door, box(0.36, 0.38, 0.05, 0.02), wood, 0.3, y, 0.05); add(door, box(0.56, 0.05, 0.03, 0.01), brass, 0.28, y + 0.28, 0.06); }
      add(door, new SphereGeometry(0.062, 24, 16), brass, 0.47, 0.62, 0.11);
      door.position.set(k * 0.57, -0.9, 0); door.scale.x = -k; door.rotation.y = k * 0.3; g.add(door);
    }
    add(g, box(1.86, 0.13, 0.66, 0.03), stone, 0, -0.96, 0.08);
    return shot(g, { see: 2.36, y: -0.05, floor: -1.03 });
  }

  // ---------- 任務：木頭寫字板，壹疊紙、黃銅夾子、壹個大大的綠勾 ----------
  function today() {
    const g = new Group(), wood = mat("wood", { color: "#a9672f", repeat: [1, 1] }), brass = mat("brass"), paper = mat("linen", { color: "#fff6df" });
    add(g, box(1.5, 1.86, 0.14, 0.05), wood, 0, -0.04, 0);
    for (let i = 0; i < 4; i++) add(g, box(1.24, 1.54, 0.028, 0.006), paper, (i - 3) * -0.012, -0.12 + (3 - i) * 0.014, 0.09 + i * 0.03, 0, 0, (i - 3) * 0.012);
    const sheet = tex(256, 320, c => { c.strokeStyle = "#8a7458"; c.lineWidth = 15; c.lineCap = "round"; for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(34, 62 + i * 46); c.lineTo(i === 2 ? 150 : 220, 62 + i * 46); c.stroke(); } });
    add(g, new PlaneGeometry(1.2, 1.5), paint("#fff", { map: sheet, transparent: true }), 0, -0.12, 0.2);
    const tick = new Shape(); [[-0.46, 0.02], [-0.28, 0.2], [-0.1, 0.02], [0.38, 0.52], [0.56, 0.34], [-0.1, -0.34]].forEach(([x, y], i) => tick[i ? "lineTo" : "moveTo"](x, y));
    add(g, push(tick, 0.16, 0.035), mat("enamel", { color: "#2f9a57" }), 0.06, -0.48, 0.3);
    add(g, box(0.72, 0.24, 0.16, 0.05), brass, 0, 0.8, 0.2); add(g, new TorusGeometry(0.15, 0.045, 14, 40, Math.PI), brass, 0, 0.92, 0.18);
    for (const x of [-0.24, 0.24]) add(g, new SphereGeometry(0.045, 16, 12), mat("brass", { color: "#8a6420" }), x, 0.8, 0.29);
    g.rotation.z = -0.05;
    return shot(g, { see: 2.32, up: 0.2 });
  }

  // ---------- 手作坊：鐵砧放在樹樁上，壹支鎚子舉在上面 ----------
  function workshop() {
    const g = new Group(), iron = mat("brass", { color: "#b4bfd2", rough: 0.34 }), wood = mat("wood", { color: "#8a5a32", repeat: [3, 1] }), top = mat("wood", { color: "#d2a066", repeat: [0.3, 0.3] });
    add(g, new CylinderGeometry(0.5, 0.58, 0.46, 40), wood, 0.05, -0.74, 0); add(g, new CylinderGeometry(0.47, 0.47, 0.02, 40), top, 0.05, -0.5, 0);
    for (const r of [0.14, 0.27, 0.39]) add(g, new TorusGeometry(r, 0.008, 6, 48), wood, 0.05, -0.488, 0, H);
    add(g, new TorusGeometry(0.555, 0.028, 8, 48), mat("brass", { color: "#5d626d", rough: 0.5 }), 0.05, -0.82, 0, H);
    const s = new Shape(); s.moveTo(-0.34, -0.48); s.lineTo(0.46, -0.48); s.lineTo(0.4, -0.34); s.quadraticCurveTo(0.2, -0.28, 0.2, -0.12); s.quadraticCurveTo(0.22, 0.02, 0.44, 0.04); s.lineTo(0.78, 0.06); s.lineTo(0.78, 0.3); s.lineTo(-0.42, 0.3); s.quadraticCurveTo(-0.78, 0.3, -1.04, 0.22); s.quadraticCurveTo(-0.74, 0.02, -0.36, 0.04); s.quadraticCurveTo(-0.12, 0.02, -0.12, -0.14); s.quadraticCurveTo(-0.12, -0.3, -0.3, -0.34); s.lineTo(-0.34, -0.48);
    add(g, push(s, 0.44, 0.04), iron, 0.06, 0, 0); add(g, box(1.12, 0.05, 0.4, 0.015), mat("brass", { color: "#c8d0dc", rough: 0.2 }), 0.24, 0.32, 0);
    const hammer = new Group();
    add(hammer, new CylinderGeometry(0.065, 0.085, 1.02, 20), mat("wood", { color: "#d0995a", repeat: [1, 2] }), 0, -0.34, 0);
    add(hammer, box(0.6, 0.3, 0.3, 0.05), mat("brass", { color: "#6c7483", rough: 0.34 }), 0, 0.24, 0);
    for (const x of [-0.3, 0.3]) add(hammer, box(0.06, 0.33, 0.33, 0.02), iron, x, 0.24, 0);
    add(hammer, new CylinderGeometry(0.09, 0.09, 0.14, 20), mat("leather", { color: "#7a2c20" }), 0, -0.8, 0);
    hammer.position.set(0.02, 0.66, 0.12); hammer.rotation.z = 0.95; g.add(hammer);
    return shot(g, { see: 2.32, y: -0.03, floor: -0.97, up: 0.26, side: 0.16, rim: 2.6 });
  }

  // ---------- 地下：地板上的木頭活板門掀開，下面透出黃光 ----------
  function cellar() {
    const g = new Group(), stone = mat("clay", { color: "#8d8478", repeat: [2, 2] }), wood = mat("wood", { color: "#9a6234", repeat: [1, 2] }), iron = mat("brass", { color: "#4a4e57", rough: 0.45 }), brass = mat("brass");
    for (const [w, d, x, z] of [[1.9, 0.28, 0, -0.62], [1.9, 0.28, 0, 0.62], [0.28, 0.96, -0.81, 0], [0.28, 0.96, 0.81, 0]]) add(g, box(w, 0.3, d, 0.05), stone, x, -0.62, z);
    add(g, new PlaneGeometry(1.34, 0.96), new MeshBasicMaterial({ map: tex(128, 96, c => { const v = c.createLinearGradient(0, 0, 0, 96); v.addColorStop(0, "#3a1c0a"); v.addColorStop(1, "#ffc04a"); c.fillStyle = v; c.fillRect(0, 0, 128, 96); }) }), 0, -0.62, 0, -H);
    for (let i = 0; i < 3; i++) add(g, box(0.86, 0.09, 0.2, 0.02), mat("clay", { color: ["#d9a85a", "#a87a40", "#6b4a26"][i] }), 0, -0.52 - i * 0.04, 0.34 - i * 0.26);
    const lid = new Group();
    for (let i = 0; i < 4; i++) add(lid, box(0.33, 1.14, 0.13, 0.025), wood, -0.51 + i * 0.34, 0.57, 0);
    for (const y of [0.24, 0.9]) { add(lid, box(1.4, 0.13, 0.05, 0.015), iron, 0, y, 0.09); for (const x of [-0.6, -0.2, 0.2, 0.6]) add(lid, new SphereGeometry(0.04, 14, 10), brass, x, y, 0.125); }
    add(lid, new TorusGeometry(0.17, 0.045, 14, 36), brass, 0, 0.56, 0.16); add(lid, new SphereGeometry(0.07, 16, 12), brass, 0, 0.73, 0.1);
    lid.position.set(0, -0.44, -0.5); lid.rotation.x = -0.32; g.add(lid);
    return shot(g, { see: 2.42, y: -0.06, floor: -0.78, up: 0.5, side: 0.3 });
  }

  // ---------- 銅牌：黃銅外圈、琺瑯面，圖案是既有的標誌（翊文選過的，不另外畫圖案）。賭場、銀行這種有標誌的用 ----------
  function medal(face, color) {
    const g = new Group(), brass = mat("brass"), back = mat("brass", { color: "#a87d2a", rough: 0.4 });
    add(g, new CylinderGeometry(0.98, 0.98, 0.22, 96), back, 0, 0, 0, H);
    add(g, new CylinderGeometry(0.86, 0.86, 0.02, 96), mat("enamel", { color }), 0, 0, 0.115, H);
    add(g, new TorusGeometry(0.9, 0.085, 20, 96), brass, 0, 0, 0.11); add(g, new TorusGeometry(0.79, 0.018, 8, 96), brass, 0, 0, 0.135);
    for (let i = 0; i < 48; i++) { const a = i * Math.PI / 24; add(g, box(0.05, 0.06, 0.2, 0.01), brass, Math.cos(a) * 0.985, Math.sin(a) * 0.985, 0, 0, 0, a); }
    add(g, new CircleGeometry(0.77, 64), new MeshStandardMaterial({ map: face, transparent: true, metalness: 0.55, roughness: 0.32, envMap: null }), 0, 0, 0.14);
    return shot(g, { see: 2.3, up: 0.14, side: 0.2 });
  }

  // ---------- 賭場：Hamachi Casino 的圓章（翊文 12-25：「用 Hamachi Casino 的 logo 就好」），直接用遊戲那壹份畫法，只取中間的圓章 ----------
  const { markEl } = await import("/src/rooms/casino/casino_mark.js");
  function casino() {
    const k = 4, all = markEl("", false, k);
    return medal(tex(1024, 1024, c => c.drawImage(all, (512 - 114) * k, (116 - 114) * k, 228 * k, 228 * k, 12, 12, 1000, 1000)), "#17603f");
  }

  return { "nav/lobby": lobby, "nav/today": today, "nav/workshop": workshop, "nav/cellar": cellar, "nav/casino": casino };
}
